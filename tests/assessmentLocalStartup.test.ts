import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createLocalAssessmentDraft,
  getLocalAssessmentDraftKey,
  inspectLocalAssessmentStartup,
  LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY,
  LOCAL_ASSESSMENT_DRAFT_START_FAILED,
  LocalAssessmentDraftStorage,
  persistInitialLocalAssessmentDraft,
  startNewLocalAssessmentAttempt,
} from '../src/lib/localAssessmentDraft';

class MemoryStorage implements LocalAssessmentDraftStorage {
  readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}

const educationContext = {
  stage: 'class12' as const,
  class12Subjects: ['Biology'],
  vocationalQualification: true,
};

test('startup reports no_draft only when no active pointer exists', () => {
  const storage = new MemoryStorage();

  assert.deepEqual(inspectLocalAssessmentStartup(storage), { status: 'no_draft' });
  assert.deepEqual(inspectLocalAssessmentStartup(storage), { status: 'no_draft' });
  assert.equal(storage.values.size, 0);
});

test('startup restores the existing attempt, cursor, answers, and education context', () => {
  const storage = new MemoryStorage();
  const draft = createLocalAssessmentDraft('attempt-startup-restore', educationContext);
  draft.currentModule = 'skills';
  draft.currentQuestionId = 18;
  draft.currentQuestionPosition = 7;
  draft.answers.skills = [2, 1, 0];
  persistInitialLocalAssessmentDraft(draft, () => {}, storage);

  const startup = inspectLocalAssessmentStartup(storage);

  assert.equal(startup.status, 'restored');
  if (startup.status !== 'restored') return;
  assert.equal(startup.draft.assessmentAttemptId, draft.assessmentAttemptId);
  assert.equal(startup.draft.currentModule, 'skills');
  assert.equal(startup.draft.currentQuestionId, 18);
  assert.equal(startup.draft.currentQuestionPosition, 7);
  assert.deepEqual(startup.draft.answers.skills, [2, 1, 0]);
  assert.deepEqual(startup.draft.educationContext, educationContext);
  assert.ok(startup.draft.questionBankVersion.length > 0);
  assert.ok(startup.draft.scoringKeyVersion.length > 0);
});

test('a valid unfinished draft cannot be replaced by starting a new attempt', () => {
  const storage = new MemoryStorage();
  const draft = createLocalAssessmentDraft('attempt-preserve-existing', educationContext);
  draft.answers.skills = [2, 1];
  persistInitialLocalAssessmentDraft(draft, () => {}, storage);
  const before = [...storage.values.entries()];
  const startup = inspectLocalAssessmentStartup(storage);

  assert.throws(
    () => startNewLocalAssessmentAttempt(startup, 'attempt-replacement', educationContext, () => {}, storage),
    /no saved draft exists/,
  );
  assert.deepEqual([...storage.values.entries()], before);
});

test('malformed active drafts require recovery and preserve all stored values', () => {
  const storage = new MemoryStorage();
  const attempt = createLocalAssessmentDraft('attempt-malformed');
  attempt.answers.skills = [2, 0];
  storage.setItem(getLocalAssessmentDraftKey(attempt.assessmentAttemptId), JSON.stringify(attempt));
  storage.setItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY, '{broken');
  const before = [...storage.values.entries()];

  const startup = inspectLocalAssessmentStartup(storage);

  assert.equal(startup.status, 'recovery_required');
  assert.deepEqual([...storage.values.entries()], before);
  assert.throws(
    () => startNewLocalAssessmentAttempt(startup, 'attempt-replacement', educationContext, () => {}, storage),
    /no saved draft exists/,
  );
  assert.deepEqual([...storage.values.entries()], before);
});

test('an empty but present active pointer is malformed rather than confirmed no_draft', () => {
  const storage = new MemoryStorage();
  storage.setItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY, '');

  assert.equal(inspectLocalAssessmentStartup(storage).status, 'recovery_required');
  assert.equal(storage.getItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY), '');
});

test('question-bank or scoring-key mismatches block startup without changing the saved attempt', () => {
  const storage = new MemoryStorage();
  const draft = createLocalAssessmentDraft('attempt-old-version', educationContext);
  draft.questionBankVersion = 'old-question-bank';
  draft.answers.skills = [1, 2];
  storage.setItem(getLocalAssessmentDraftKey(draft.assessmentAttemptId), JSON.stringify(draft));
  storage.setItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY, JSON.stringify(draft.assessmentAttemptId));
  const before = [...storage.values.entries()];

  const startup = inspectLocalAssessmentStartup(storage);

  assert.equal(startup.status, 'version_mismatch');
  assert.deepEqual([...storage.values.entries()], before);
  assert.throws(
    () => startNewLocalAssessmentAttempt(startup, 'attempt-replacement', educationContext, () => {}, storage),
    /no saved draft exists/,
  );
  assert.deepEqual([...storage.values.entries()], before);
});

test('unavailable storage is distinct from malformed data and blocks new attempts', () => {
  const unavailableStorage: LocalAssessmentDraftStorage = {
    getItem(): string | null { throw new Error('denied'); },
    setItem(): void { throw new Error('denied'); },
    removeItem(): void { throw new Error('denied'); },
  };
  const startup = inspectLocalAssessmentStartup(unavailableStorage);

  assert.equal(startup.status, 'storage_error');
  assert.throws(
    () => startNewLocalAssessmentAttempt(startup, 'attempt-no-storage', educationContext, () => {}, unavailableStorage),
    /no saved draft exists/,
  );
});

test('loading state cannot start an assessment before the draft check finishes', () => {
  const storage = new MemoryStorage();

  assert.throws(
    () => startNewLocalAssessmentAttempt(
      { status: 'loading' },
      'attempt-too-early',
      educationContext,
      () => {},
      storage,
    ),
    /no saved draft exists/,
  );
  assert.equal(storage.values.size, 0);
});

test('storage failure while reading the attempt draft is not misclassified as corruption', () => {
  const storage = new MemoryStorage();
  const draft = createLocalAssessmentDraft('attempt-read-error');
  persistInitialLocalAssessmentDraft(draft, () => {}, storage);
  const failingRead: LocalAssessmentDraftStorage = {
    getItem(key) {
      if (key === getLocalAssessmentDraftKey(draft.assessmentAttemptId)) throw new Error('denied');
      return storage.getItem(key);
    },
    setItem: (key, value) => storage.setItem(key, value),
    removeItem: key => storage.removeItem(key),
  };

  assert.equal(inspectLocalAssessmentStartup(failingRead).status, 'storage_error');
});

test('a failure checking a saved result retains the valid draft and blocks assessment startup', () => {
  const storage = new MemoryStorage();
  const draft = createLocalAssessmentDraft('attempt-result-read-error');
  persistInitialLocalAssessmentDraft(draft, () => {}, storage);

  const startup = inspectLocalAssessmentStartup(storage, () => {
    throw new Error('result storage denied');
  });

  assert.equal(startup.status, 'storage_error');
  if (startup.status !== 'storage_error') return;
  assert.equal(startup.draft?.assessmentAttemptId, draft.assessmentAttemptId);
  assert.throws(
    () => startNewLocalAssessmentAttempt(startup, 'attempt-replacement', educationContext, () => {}, storage),
    /no saved draft exists/,
  );
});

test('startup distinguishes a completed result for the exact attempt from an unfinished draft', () => {
  const storage = new MemoryStorage();
  const draft = createLocalAssessmentDraft('attempt-completed-startup');
  persistInitialLocalAssessmentDraft(draft, () => {}, storage);

  const completed = inspectLocalAssessmentStartup(storage, saved => ({
    responseSetId: saved.assessmentAttemptId,
  }));
  const unmatched = inspectLocalAssessmentStartup(storage, () => null);

  assert.equal(completed.status, 'completed');
  if (completed.status === 'completed') {
    assert.equal(completed.draft.assessmentAttemptId, 'attempt-completed-startup');
    assert.equal(completed.result.responseSetId, 'attempt-completed-startup');
  }
  assert.equal(unmatched.status, 'restored');
  assert.throws(
    () => startNewLocalAssessmentAttempt(completed, 'attempt-replacement', educationContext, () => {}, storage),
    /no saved draft exists/,
  );
});

test('initial draft is read back before the session activation callback runs', () => {
  const storage = new MemoryStorage();
  const events: string[] = [];
  const draft = startNewLocalAssessmentAttempt(
    inspectLocalAssessmentStartup(storage),
    'attempt-start-success',
    educationContext,
    saved => {
      assert.equal(storage.getItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY), JSON.stringify(saved.assessmentAttemptId));
      assert.notEqual(storage.getItem(getLocalAssessmentDraftKey(saved.assessmentAttemptId)), null);
      events.push('activated');
    },
    storage,
  );

  assert.equal(draft.assessmentAttemptId, 'attempt-start-success');
  assert.deepEqual(draft.educationContext, educationContext);
  assert.equal(draft.currentModule, 'interest');
  assert.equal(draft.currentQuestionPosition, 0);
  assert.equal(draft.currentQuestionId, null);
  assert.ok(draft.questionBankVersion.length > 0);
  assert.ok(draft.scoringKeyVersion.length > 0);
  assert.deepEqual(events, ['activated']);
});

test('failed initial persistence does not activate and retrying the pending ID creates one attempt', () => {
  const storage = new MemoryStorage();
  const failingStorage: LocalAssessmentDraftStorage = {
    getItem: key => storage.getItem(key),
    setItem(): void { throw new Error('quota exceeded'); },
    removeItem: key => storage.removeItem(key),
  };
  const attemptId = 'attempt-start-retry';
  let activated = false;

  assert.throws(
    () => startNewLocalAssessmentAttempt(
      inspectLocalAssessmentStartup(storage),
      attemptId,
      educationContext,
      () => { activated = true; },
      failingStorage,
    ),
    /unavailable/,
  );
  assert.equal(activated, false);
  assert.equal(inspectLocalAssessmentStartup(storage).status, 'no_draft');

  const retryState = inspectLocalAssessmentStartup(storage);
  const retriedDraft = startNewLocalAssessmentAttempt(
    retryState,
    attemptId,
    educationContext,
    () => { activated = true; },
    storage,
  );

  assert.equal(activated, true);
  assert.equal(retriedDraft.assessmentAttemptId, attemptId);
  assert.equal(storage.values.get(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY), JSON.stringify(attemptId));
  assert.equal(storage.values.has(getLocalAssessmentDraftKey(attemptId)), true);
  assert.equal([...storage.values.keys()].filter(key => key.startsWith('talenttrack_assessment_draft:')).length, 1);
});

test('a write that is not durable is rejected before activation', () => {
  const storage = new MemoryStorage();
  const nonDurableStorage: LocalAssessmentDraftStorage = {
    getItem: key => storage.getItem(key),
    setItem(): void {},
    removeItem: key => storage.removeItem(key),
  };
  let activated = false;

  assert.throws(
    () => startNewLocalAssessmentAttempt(
      inspectLocalAssessmentStartup(storage),
      'attempt-start-not-durable',
      educationContext,
      () => { activated = true; },
      nonDurableStorage,
    ),
    new RegExp(LOCAL_ASSESSMENT_DRAFT_START_FAILED),
  );
  assert.equal(activated, false);
});

