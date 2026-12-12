import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  AssessmentAnswerSaveQueue,
  clearAssessmentAnswerOutbox,
  SaveAssessmentAnswer,
} from '../src/lib/assessmentAnswerSaveQueue';
import { setAssessmentPerformanceReporter } from '../src/lib/assessmentPerformance';

class MemoryStorage {
  private readonly values = new Map<string, string>();

  get length(): number {
    return this.values.size;
  }

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null;
  }
}

function requestId(index: number): string {
  return `70000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
}

function createQueue(
  storage: MemoryStorage,
  saveAnswer: SaveAssessmentAnswer,
): AssessmentAnswerSaveQueue {
  let nextId = 1;
  return new AssessmentAnswerSaveQueue(saveAnswer, storage, () => requestId(nextId++));
}

const baseInput = {
  attemptId: 'staging-attempt',
  moduleCode: 'interest' as const,
  questionId: 7,
  expectedRevision: 0,
};

test('rapid answer changes serialize saves and persist only the newest queued answer', async () => {
  const storage = new MemoryStorage();
  const calls: Array<{ answer: number; revision: number }> = [];
  let releaseFirst!: (revision: number) => void;
  const queue = createQueue(storage, async (_attempt, _module, _question, answer, expectedRevision) => {
    calls.push({ answer, revision: expectedRevision });
    if (calls.length === 1) return new Promise<number>(resolve => { releaseFirst = resolve; });
    return expectedRevision + 1;
  });

  const first = queue.save({ ...baseInput, answer: 0 });
  while (calls.length === 0) await new Promise(resolve => setImmediate(resolve));
  const second = queue.save({ ...baseInput, answer: 1 });
  const newest = queue.save({ ...baseInput, answer: 2 });
  assert.deepEqual(queue.getPendingAnswers(baseInput.attemptId, baseInput.moduleCode), [
    { questionId: baseInput.questionId, answer: 2 },
  ]);

  releaseFirst(1);
  const saved = await Promise.all([first, second, newest]);
  assert.deepEqual(calls, [{ answer: 0, revision: 0 }, { answer: 2, revision: 1 }]);
  assert.deepEqual(saved[2], { answer: 2, revision: 2 });
  assert.equal(queue.hasPending(baseInput.attemptId, baseInput.moduleCode), false);
  assert.equal(storage.length, 0);
});

test('queue records selection-to-insertion and time waiting behind an active save', async () => {
  const storage = new MemoryStorage();
  const events: Array<{ event: string; durationMs?: number }> = [];
  setAssessmentPerformanceReporter(event => events.push(event));
  let releaseFirst!: (revision: number) => void;
  let calls = 0;
  const queue = createQueue(storage, async (_attempt, _module, _question, _answer, revision) => {
    calls += 1;
    if (calls === 1) return new Promise<number>(resolve => { releaseFirst = resolve; });
    return revision + 1;
  });

  try {
    const first = queue.save({ ...baseInput, answer: 0 });
    while (calls === 0) await new Promise(resolve => setImmediate(resolve));
    const secondSelectionStartedAt = performance.now() - 12;
    const second = queue.save({
      ...baseInput,
      answer: 1,
      selectionStartedAt: secondSelectionStartedAt,
    });
    await new Promise(resolve => setTimeout(resolve, 20));
    releaseFirst(1);
    await Promise.all([first, second]);

    const insertion = events.find(event => event.event === 'answer_selection_to_queue');
    const queueWaits = events.filter(event => event.event === 'answer_queue_wait');
    assert.ok(insertion && (insertion.durationMs ?? 0) >= 12);
    assert.ok(queueWaits.some(event => (event.durationMs ?? 0) >= 10));
  } finally {
    setAssessmentPerformanceReporter(null);
  }
});

test('duplicate submissions share the active save request', async () => {
  const storage = new MemoryStorage();
  let calls = 0;
  let release!: (revision: number) => void;
  const queue = createQueue(storage, async () => {
    calls += 1;
    return new Promise<number>(resolve => { release = resolve; });
  });

  const first = queue.save({ ...baseInput, answer: 3 });
  const duplicate = queue.save({ ...baseInput, answer: 3 });
  while (calls === 0) await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 1);
  release(1);
  assert.deepEqual(await Promise.all([first, duplicate]), [
    { answer: 3, revision: 1 },
    { answer: 3, revision: 1 },
  ]);
  assert.equal(calls, 1);
});

test('a failed network save is retained and retried with the identical idempotency request', async () => {
  const storage = new MemoryStorage();
  const calls: Array<{ answer: number; revision: number; requestId: string }> = [];
  const queue = createQueue(storage, async (_attempt, _module, _question, answer, revision, id) => {
    calls.push({ answer, revision, requestId: id });
    if (calls.length === 1) throw Object.assign(new Error('network unavailable'), { status: 0 });
    return revision + 1;
  });

  await assert.rejects(queue.save({ ...baseInput, answer: 4 }), /network unavailable/);
  assert.deepEqual(queue.getPendingAnswers(baseInput.attemptId, baseInput.moduleCode), [
    { questionId: baseInput.questionId, answer: 4 },
  ]);
  assert.deepEqual(await queue.retry(baseInput.attemptId, baseInput.moduleCode, baseInput.questionId), {
    answer: 4,
    revision: 1,
  });
  assert.equal(calls[0].requestId, calls[1].requestId);
  assert.equal(calls[0].revision, calls[1].revision);
});

test('a refresh resumes a pending idempotent answer from tab storage', async () => {
  const storage = new MemoryStorage();
  const firstCalls: string[] = [];
  const firstQueue = createQueue(storage, async (_attempt, _module, _question, _answer, _revision, id) => {
    firstCalls.push(id);
    throw Object.assign(new Error('response lost'), { status: 0 });
  });
  await assert.rejects(firstQueue.save({ ...baseInput, answer: 1 }), /response lost/);

  const resumedCalls: string[] = [];
  const resumedQueue = createQueue(storage, async (_attempt, _module, _question, answer, revision, id) => {
    resumedCalls.push(id);
    return revision + 1;
  });
  const results = await resumedQueue.resume(baseInput.attemptId, baseInput.moduleCode);
  assert.deepEqual(results, [{
    questionId: baseInput.questionId,
    status: 'saved',
    answer: 1,
    revision: 1,
  }]);
  assert.deepEqual(resumedCalls, firstCalls);
  assert.equal(storage.length, 0);
});

test('resume can recover valid pending answers without sending invalid option indexes', async () => {
  const storage = new MemoryStorage();
  const firstQueue = createQueue(storage, async () => {
    throw Object.assign(new Error('network unavailable'), { status: 0 });
  });
  await assert.rejects(firstQueue.save({ ...baseInput, questionId: 7, answer: 1 }), /network unavailable/);
  await assert.rejects(firstQueue.save({ ...baseInput, questionId: 8, answer: 7 }), /network unavailable/);

  const resumedQuestions: number[] = [];
  const resumedQueue = createQueue(storage, async (_attempt, _module, questionId, _answer, revision) => {
    resumedQuestions.push(questionId);
    return revision + 1;
  });

  const results = await resumedQueue.resume(baseInput.attemptId, baseInput.moduleCode, [7]);

  assert.deepEqual(resumedQuestions, [7]);
  assert.deepEqual(results.map(result => result.questionId), [7]);
  assert.deepEqual(resumedQueue.getPendingAnswers(baseInput.attemptId, baseInput.moduleCode), [
    { questionId: 8, answer: 7 },
  ]);
});

test('an explicit corrected selection replaces a pending answer rejected as invalid', async () => {
  const storage = new MemoryStorage();
  const answersSent: number[] = [];
  const queue = createQueue(storage, async (_attempt, _module, _question, answer, revision) => {
    answersSent.push(answer);
    if (answer === 9) {
      throw Object.assign(new Error('invalid option'), {
        status: 400,
        code: 'invalid_assessment_response',
      });
    }
    return revision + 1;
  });

  await assert.rejects(queue.save({ ...baseInput, answer: 9 }), /invalid option/);
  assert.deepEqual(await queue.save({ ...baseInput, answer: 2 }), { answer: 2, revision: 1 });

  assert.deepEqual(answersSent, [9, 2]);
  assert.equal(queue.hasPending(baseInput.attemptId, baseInput.moduleCode), false);
});

test('a pending save continues independently of the assessment component lifecycle', async () => {
  const storage = new MemoryStorage();
  let release!: (revision: number) => void;
  const queue = createQueue(storage, async (_attempt, _module, _question, _answer, revision) =>
    new Promise<number>(resolve => { release = () => resolve(revision + 1); }));
  const pending = queue.save({ ...baseInput, answer: 3 });
  while (!queue.hasPending(baseInput.attemptId, baseInput.moduleCode, baseInput.questionId)) {
    await new Promise(resolve => setImmediate(resolve));
  }

  release(1);
  assert.deepEqual(await pending, { answer: 3, revision: 1 });
  assert.equal(queue.hasPending(baseInput.attemptId, baseInput.moduleCode), false);
});

test('permanent client errors are not retried on remount but can be explicitly retried', async () => {
  const storage = new MemoryStorage();
  let calls = 0;
  const queue = createQueue(storage, async (_attempt, _module, _question, _answer, revision) => {
    calls += 1;
    if (calls === 1) throw Object.assign(new Error('invalid response'), { status: 400 });
    return revision + 1;
  });
  await assert.rejects(queue.save({ ...baseInput, answer: 1 }), /invalid response/);

  const resumed = await queue.resume(baseInput.attemptId, baseInput.moduleCode);
  assert.equal(resumed[0]?.status, 'failed');
  assert.equal(calls, 1);

  const retried = await queue.retry(baseInput.attemptId, baseInput.moduleCode, baseInput.questionId);
  assert.deepEqual(retried, { answer: 1, revision: 1 });
  assert.equal(calls, 2);
});

test('a 409 stays persisted and cannot be blindly retried after remount', async () => {
  const storage = new MemoryStorage();
  const calls: Array<{ revision: number; requestId: string }> = [];
  const conflict = Object.assign(new Error('stale revision'), {
    status: 409,
    code: 'assessment_response_conflict',
    reason: 'stale_revision',
  });
  const firstQueue = createQueue(storage, async (_attempt, _module, _question, _answer, revision, id) => {
    calls.push({ revision, requestId: id });
    throw conflict;
  });
  await assert.rejects(firstQueue.save({ ...baseInput, answer: 2 }), /stale revision/);

  const resumedQueue = createQueue(storage, async (_attempt, _module, _question, _answer, revision, id) => {
    calls.push({ revision, requestId: id });
    return revision + 1;
  });
  const resumed = await resumedQueue.resume(baseInput.attemptId, baseInput.moduleCode);
  assert.equal(resumed[0]?.status, 'failed');
  if (resumed[0]?.status === 'failed') {
    assert.equal((resumed[0].error as { reason?: string }).reason, 'stale_revision');
  }
  await assert.rejects(
    resumedQueue.retry(baseInput.attemptId, baseInput.moduleCode, baseInput.questionId),
    (error: unknown) => (error as { status?: number }).status === 409,
  );
  assert.equal(calls.length, 1);
  assert.deepEqual(resumedQueue.getPendingAnswers(baseInput.attemptId, baseInput.moduleCode), [
    { questionId: baseInput.questionId, answer: 2 },
  ]);
});

test('a matching authorized snapshot acknowledges a potentially committed answer without another write', async () => {
  const storage = new MemoryStorage();
  let calls = 0;
  const queue = createQueue(storage, async () => {
    calls += 1;
    throw Object.assign(new Error('response lost after commit'), {
      status: 409,
      code: 'assessment_response_conflict',
      reason: 'stale_revision',
    });
  });
  await assert.rejects(queue.save({ ...baseInput, answer: 1 }));

  assert.equal(queue.confirmServerAnswer(
    baseInput.attemptId,
    baseInput.moduleCode,
    baseInput.questionId,
    1,
    1,
    1,
  ), true);
  assert.equal(queue.hasPending(baseInput.attemptId, baseInput.moduleCode), false);
  assert.equal(calls, 1);
});

test('choosing the server value clears only the explicitly confirmed pending answer', async () => {
  const storage = new MemoryStorage();
  const queue = createQueue(storage, async () => {
    throw Object.assign(new Error('stale revision'), {
      status: 409,
      code: 'assessment_response_conflict',
      reason: 'stale_revision',
    });
  });
  await assert.rejects(queue.save({ ...baseInput, answer: 4 }));

  assert.equal(queue.acceptServerAnswer(
    baseInput.attemptId,
    baseInput.moduleCode,
    baseInput.questionId,
    4,
  ), true);
  assert.equal(queue.hasPending(baseInput.attemptId, baseInput.moduleCode), false);
});

test('a conflicting server value preserves local data until explicit rebasing with a new request ID', async () => {
  const storage = new MemoryStorage();
  const calls: Array<{ answer: number; revision: number; requestId: string }> = [];
  const queue = createQueue(storage, async (_attempt, _module, _question, answer, revision, id) => {
    calls.push({ answer, revision, requestId: id });
    if (calls.length === 1) {
      throw Object.assign(new Error('stale revision'), {
        status: 409,
        code: 'assessment_response_conflict',
        reason: 'stale_revision',
      });
    }
    return revision + 1;
  });
  await assert.rejects(queue.save({ ...baseInput, answer: 3 }));
  assert.equal(queue.confirmServerAnswer(
    baseInput.attemptId,
    baseInput.moduleCode,
    baseInput.questionId,
    3,
    1,
    1,
  ), false);
  assert.deepEqual(queue.getPendingAnswers(baseInput.attemptId, baseInput.moduleCode), [
    { questionId: baseInput.questionId, answer: 3 },
  ]);

  assert.deepEqual(await queue.saveAfterConflict(
    baseInput.attemptId,
    baseInput.moduleCode,
    baseInput.questionId,
    3,
    1,
  ), { answer: 3, revision: 2 });
  assert.equal(calls[0].revision, 0);
  assert.equal(calls[1].revision, 1);
  assert.notEqual(calls[0].requestId, calls[1].requestId);
  assert.equal(queue.hasPending(baseInput.attemptId, baseInput.moduleCode), false);
});

test('identical question IDs in separate modules retain independent pending saves', async () => {
  const storage = new MemoryStorage();
  const calls: Array<{ moduleCode: string; answer: number; revision: number }> = [];
  const queue = createQueue(storage, async (_attempt, moduleCode, _question, answer, revision) => {
    calls.push({ moduleCode, answer, revision });
    return revision + 1;
  });
  const [interest, skills] = await Promise.all([
    queue.save({ ...baseInput, answer: 1 }),
    queue.save({ ...baseInput, moduleCode: 'skills', answer: 2, expectedRevision: 4 }),
  ]);

  assert.deepEqual(interest, { answer: 1, revision: 1 });
  assert.deepEqual(skills, { answer: 2, revision: 5 });
  assert.deepEqual(calls, [
    { moduleCode: 'interest', answer: 1, revision: 0 },
    { moduleCode: 'skills', answer: 2, revision: 4 },
  ]);
});

test('logging out clears tab-scoped unsaved response data', async () => {
  const storage = new MemoryStorage();
  const queue = createQueue(storage, async (_attempt, _module, _question, _answer, revision) => revision + 1);
  await queue.save({ ...baseInput, answer: 2 });
  assert.equal(storage.length, 0);

  storage.setItem('talenttrack_assessment_answer_outbox:one', 'pending');
  storage.setItem('unrelated-key', 'keep');
  clearAssessmentAnswerOutbox(storage);
  assert.equal(storage.getItem('talenttrack_assessment_answer_outbox:one'), null);
  assert.equal(storage.getItem('unrelated-key'), 'keep');
});

test('logout invalidates in-flight queue state so a late response cannot restore tab data', async () => {
  const storage = new MemoryStorage();
  let release!: (revision: number) => void;
  const queue = createQueue(storage, async (_attempt, _module, _question, _answer, revision) =>
    new Promise<number>(resolve => { release = () => resolve(revision + 1); }));
  const pending = queue.save({ ...baseInput, answer: 2 });
  while (storage.length === 0) await new Promise(resolve => setImmediate(resolve));

  clearAssessmentAnswerOutbox(storage);
  assert.equal(queue.hasPending(baseInput.attemptId, baseInput.moduleCode), false);
  release(1);
  await pending;
  assert.equal(storage.length, 0);
});

test('assessment save failures remain in-page instead of forcing a full-page reload', () => {
  const source = readFileSync(new URL('../src/pages/Assessment.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /(?:window|document|location)\.location\.reload\s*\(/);
});

test('navigation and stage completion remain blocked while answer writes are pending', () => {
  const source = readFileSync(new URL('../src/pages/Assessment.tsx', import.meta.url), 'utf8');
  const finish = source.slice(source.indexOf('const finish = async'), source.indexOf('const goTo ='));
  const goNext = source.slice(source.indexOf('const goNext ='), source.indexOf('const shell ='));

  assert.match(finish, /getAnswerSaveQueue\(\)\.hasPending\(attemptId, stageTestId\)/);
  assert.match(goNext, /pendingQuestionIds\.some/);
  assert.match(source, /disabled=\{!selectedIsValid\s*\|\|\s*invalidQuestionIds\.includes\(question\.id\)\s*\|\|\s*savingAnswer\s*\|\|\s*hasPendingSave\}/);
});
