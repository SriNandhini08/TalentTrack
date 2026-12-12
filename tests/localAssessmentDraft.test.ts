import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearActiveLocalAssessmentDraft,
  clearActiveLocalAssessmentDraftForAttempt,
  createLocalAssessmentDraft,
  getLocalAssessmentDraftKey,
  loadLocalAssessmentDraft,
  LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY,
  LOCAL_ASSESSMENT_DRAFT_PREFIX,
  persistInitialLocalAssessmentDraft,
  resolveLocalAssessmentDraftCursor,
  saveLocalAssessmentDraft,
  startNewLocalAssessmentAttempt,
} from '../src/lib/localAssessmentDraft';

class MemoryStorage {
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

function loadTimestampDraft(createdAt: unknown, updatedAt: unknown) {
  const storage = new MemoryStorage();
  const draft = createLocalAssessmentDraft('attempt-timestamps');
  const storedDraft: Record<string, unknown> = { ...draft, createdAt, updatedAt };
  storage.setItem(getLocalAssessmentDraftKey(draft.assessmentAttemptId), JSON.stringify(storedDraft));
  storage.setItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY, JSON.stringify(draft.assessmentAttemptId));
  return loadLocalAssessmentDraft(storage);
}

test('durable draft saves one answer and restores the exact attempt and question position', () => {
  const storage = new MemoryStorage();
  const draft = createLocalAssessmentDraft('attempt-1', {
    stage: 'class10',
    class12Subjects: [],
  }, '2026-12-01T10:00:00.000Z');
  draft.answers.interest = [{ questionId: 'riasec_r01', optionId: 'r01_o4' }];
  draft.currentModule = 'interest';
  draft.currentQuestionId = 101;
  draft.currentQuestionPosition = 4;

  persistInitialLocalAssessmentDraft(draft, () => {}, storage);
  const restored = loadLocalAssessmentDraft(storage);

  assert.equal(restored.status, 'restored');
  if (restored.status !== 'restored') return;
  assert.equal(restored.draft.assessmentAttemptId, 'attempt-1');
  assert.equal(restored.draft.currentModule, 'interest');
  assert.equal(restored.draft.currentQuestionId, 101);
  assert.equal(restored.draft.currentQuestionPosition, 4);
  assert.deepEqual(restored.draft.answers.interest, [{ questionId: 'riasec_r01', optionId: 'r01_o4' }]);
  assert.equal(storage.getItem(getLocalAssessmentDraftKey('attempt-1')) === null, false);
});

test('draft restores answers from all five modules and the latest changed answer', () => {
  const storage = new MemoryStorage();
  const draft = createLocalAssessmentDraft('attempt-2');
  draft.answers = {
    interest: [{ questionId: 'riasec_r01', optionId: 'r01_o3' }],
    skills: [0, 1, 2],
    personality: [5, 4, 3],
    adaptability: [1, 2, 3],
    'soft-skills': [4, 3, 2],
  };
  draft.currentModule = 'soft-skills';
  draft.currentQuestionId = 150;
  draft.currentQuestionPosition = 29;
  persistInitialLocalAssessmentDraft(draft, () => {}, storage);

  draft.answers['soft-skills'][0] = 1;
  draft.updatedAt = new Date(Date.parse(draft.createdAt) + 60_000).toISOString();
  saveLocalAssessmentDraft(draft, storage);

  const restored = loadLocalAssessmentDraft(storage);
  assert.equal(restored.status, 'restored');
  if (restored.status !== 'restored') return;
  assert.deepEqual(restored.draft.answers.skills, [0, 1, 2]);
  assert.deepEqual(restored.draft.answers.personality, [5, 4, 3]);
  assert.deepEqual(restored.draft.answers.adaptability, [1, 2, 3]);
  assert.deepEqual(restored.draft.answers['soft-skills'], [1, 3, 2]);
  assert.equal(restored.draft.assessmentAttemptId, 'attempt-2');
});

test('draft timestamps accept valid ordered timestamps', () => {
  const restored = loadTimestampDraft(
    '2026-12-01T10:00:00.000Z',
    '2026-12-01T10:01:00.000Z',
  );
  assert.equal(restored.status, 'restored');
});

test('draft timestamps accept equal timestamps', () => {
  const timestamp = '2026-12-01T10:00:00.000Z';
  const restored = loadTimestampDraft(timestamp, timestamp);
  assert.equal(restored.status, 'restored');
});

test('draft timestamps reject an invalid createdAt', () => {
  assert.equal(loadTimestampDraft('not-a-timestamp', '2026-12-01T10:01:00.000Z').status, 'malformed');
});

test('draft timestamps reject an invalid updatedAt', () => {
  assert.equal(loadTimestampDraft('2026-12-01T10:00:00.000Z', 'not-a-timestamp').status, 'malformed');
});

test('draft timestamps reject empty values', () => {
  assert.equal(loadTimestampDraft('', '2026-12-01T10:01:00.000Z').status, 'malformed');
  assert.equal(loadTimestampDraft('2026-12-01T10:00:00.000Z', '').status, 'malformed');
});

test('draft timestamps reject updatedAt earlier than createdAt', () => {
  assert.equal(loadTimestampDraft(
    '2026-12-01T10:01:00.000Z',
    '2026-12-01T10:00:00.000Z',
  ).status, 'malformed');
});

test('draft timestamps accept a valid later update', () => {
  const restored = loadTimestampDraft(
    '2026-12-01T10:00:00.000Z',
    '2026-12-02T10:00:00.000Z',
  );
  assert.equal(restored.status, 'restored');
});

test('draft timestamps accept ISO timezone offsets', () => {
  const restored = loadTimestampDraft(
    '2026-12-01T10:00:00+05:30',
    '2026-12-01T04:31:00Z',
  );
  assert.equal(restored.status, 'restored');
});

test('draft timestamps accept fractional seconds beyond millisecond precision', () => {
  const restored = loadTimestampDraft(
    '2026-12-01T10:00:00.123456789+05:30',
    '2026-12-01T04:30:00.123456790Z',
  );
  assert.equal(restored.status, 'restored');
});

test('draft timestamps compare equal instants with different offsets', () => {
  const restored = loadTimestampDraft(
    '2026-12-01T10:00:00.123+05:30',
    '2026-12-01T04:30:00.123Z',
  );
  assert.equal(restored.status, 'restored');
});

test('draft timestamps reject invalid calendar dates and timezone offsets', () => {
  assert.equal(loadTimestampDraft('2026-02-30T10:00:00Z', '2026-03-01T10:00:00Z').status, 'malformed');
  assert.equal(loadTimestampDraft('2026-12-01T10:00:00+14:01', '2026-12-01T10:01:00Z').status, 'malformed');
  assert.equal(loadTimestampDraft('2026-12-01T10:00:00+05:60', '2026-12-01T10:01:00Z').status, 'malformed');
});

test('draft timestamps reject non-string values', () => {
  assert.equal(loadTimestampDraft(null, '2026-12-01T10:01:00Z').status, 'malformed');
  assert.equal(loadTimestampDraft('2026-12-01T10:00:00Z', 123).status, 'malformed');
});

test('draft timestamps compare ordering across different offsets', () => {
  assert.equal(loadTimestampDraft(
    '2026-12-01T04:30:00Z',
    '2026-12-01T10:29:59+06:00',
  ).status, 'malformed');
});

test('malformed and version-mismatched drafts fail safely without deleting the stored attempt', () => {
  const storage = new MemoryStorage();
  storage.setItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY, '{broken');
  assert.equal(loadLocalAssessmentDraft(storage).status, 'malformed');
  assert.equal(storage.getItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY) !== null, true);

  const mismatched = createLocalAssessmentDraft('attempt-old');
  mismatched.questionBankVersion = 'old-question-bank';
  mismatched.answers.skills = [2];
  storage.setItem(
    getLocalAssessmentDraftKey('attempt-old'),
    JSON.stringify(mismatched),
  );
  storage.setItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY, JSON.stringify('attempt-old'));
  assert.equal(loadLocalAssessmentDraft(storage).status, 'version_mismatch');
  assert.equal(storage.getItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY) !== null, true);
  assert.deepEqual(
    JSON.parse(storage.getItem(getLocalAssessmentDraftKey('attempt-old')) ?? '{}').answers.skills,
    [2],
  );
});

test('unavailable Local Storage and rapid newest-answer writes are handled predictably', () => {
  const unavailable = {
    getItem(): string | null { throw new Error('denied'); },
    setItem(): void { throw new Error('denied'); },
    removeItem(): void { throw new Error('denied'); },
  };
  assert.throws(() => loadLocalAssessmentDraft(unavailable), /unavailable/);

  const storage = new MemoryStorage();
  const draft = createLocalAssessmentDraft('attempt-3');
  draft.answers.skills = [0];
  persistInitialLocalAssessmentDraft(draft, () => {}, storage);
  draft.answers.skills = [2];
  saveLocalAssessmentDraft(draft, storage);
  const restored = loadLocalAssessmentDraft(storage);
  assert.equal(restored.status, 'restored');
  if (restored.status === 'restored') assert.deepEqual(restored.draft.answers.skills, [2]);

  clearActiveLocalAssessmentDraft(storage);
  assert.equal(loadLocalAssessmentDraft(storage).status, 'missing');
  assert.equal(storage.getItem(getLocalAssessmentDraftKey('attempt-3')) !== null, true);
});

test('valid pointer and matching attempt-specific draft restore successfully', () => {
  const storage = new MemoryStorage();
  const draft = createLocalAssessmentDraft('attempt-a');
  draft.currentQuestionId = 12;
  draft.currentQuestionPosition = 11;
  persistInitialLocalAssessmentDraft(draft, () => {}, storage);

  const restored = loadLocalAssessmentDraft(storage);
  assert.equal(restored.status, 'restored');
  if (restored.status === 'restored') {
    assert.equal(restored.draft.assessmentAttemptId, 'attempt-a');
  }
});

test('pointer to a nonexistent draft is rejected without deleting other attempts', () => {
  const storage = new MemoryStorage();
  const other = createLocalAssessmentDraft('attempt-b');
  persistInitialLocalAssessmentDraft(other, () => {}, storage);

  storage.setItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY, JSON.stringify('attempt-missing'));
  const restored = loadLocalAssessmentDraft(storage);
  assert.equal(restored.status, 'malformed');
  assert.equal(restored.status === 'malformed' && /does not exist/.test(restored.message), true);
  assert.notEqual(storage.getItem(getLocalAssessmentDraftKey('attempt-b')), null);
});

test('pointer mismatch with embedded attempt ID and cross-attempt key are rejected safely', () => {
  const storage = new MemoryStorage();
  const draft = createLocalAssessmentDraft('attempt-a');
  storage.setItem(getLocalAssessmentDraftKey('attempt-a'), JSON.stringify(draft));
  storage.setItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY, JSON.stringify('attempt-b'));

  assert.equal(loadLocalAssessmentDraft(storage).status, 'malformed');

  const embeddedMismatch = createLocalAssessmentDraft('attempt-b');
  storage.setItem(getLocalAssessmentDraftKey('attempt-a'), JSON.stringify(embeddedMismatch));
  storage.setItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY, JSON.stringify('attempt-a'));
  assert.equal(loadLocalAssessmentDraft(storage).status, 'malformed');

  storage.setItem(
    getLocalAssessmentDraftKey('attempt-c'),
    JSON.stringify(createLocalAssessmentDraft('attempt-c')),
  );
  assert.notEqual(storage.getItem(getLocalAssessmentDraftKey('attempt-c')), null);
});

test('corrupted pointer cannot crash loading or alter another attempt draft', () => {
  const storage = new MemoryStorage();
  const other = createLocalAssessmentDraft('attempt-b');
  persistInitialLocalAssessmentDraft(other, () => {}, storage);

  storage.setItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY, '{broken');
  assert.equal(loadLocalAssessmentDraft(storage).status, 'malformed');
  assert.notEqual(storage.getItem(getLocalAssessmentDraftKey('attempt-b')), null);
});

test('rapid navigation cursor writes restore only the latest position', () => {
  const storage = new MemoryStorage();
  const draft = createLocalAssessmentDraft('attempt-navigation');

  draft.currentQuestionId = 2;
  draft.currentQuestionPosition = 1;
  persistInitialLocalAssessmentDraft(draft, () => {}, storage);

  draft.currentQuestionId = 8;
  draft.currentQuestionPosition = 7;
  saveLocalAssessmentDraft(draft, storage);

  draft.currentQuestionId = 3;
  draft.currentQuestionPosition = 2;
  saveLocalAssessmentDraft(draft, storage);

  const restored = loadLocalAssessmentDraft(storage);
  assert.equal(restored.status, 'restored');
  if (restored.status === 'restored') {
    assert.equal(restored.draft.assessmentAttemptId, 'attempt-navigation');
    assert.equal(restored.draft.currentQuestionId, 3);
    assert.equal(restored.draft.currentQuestionPosition, 2);
  }
});

test('navigation save failure leaves the active attempt draft unchanged', () => {
  const storage = new MemoryStorage();
  const draft = createLocalAssessmentDraft('attempt-navigation-failure');
  draft.currentQuestionId = 4;
  draft.currentQuestionPosition = 3;
  persistInitialLocalAssessmentDraft(draft, () => {}, storage);

  const denied = {
    getItem: (key: string) => storage.getItem(key),
    setItem(): void {
      throw new Error('denied');
    },
    removeItem: (key: string) => storage.removeItem(key),
  };
  assert.throws(() => saveLocalAssessmentDraft({
    ...draft,
    currentQuestionId: 5,
    currentQuestionPosition: 4,
  }, denied), /unavailable/);

  const restored = loadLocalAssessmentDraft(storage);
  assert.equal(restored.status, 'restored');
  if (restored.status === 'restored') {
    assert.equal(restored.draft.currentQuestionId, 4);
    assert.equal(restored.draft.currentQuestionPosition, 3);
  }
});

test('a stale session cannot replace another attempt pointer or either attempt draft', () => {
  const storage = new MemoryStorage();
  const activeDraft = createLocalAssessmentDraft('attempt-active-pointer');
  activeDraft.answers.skills = [2, 1];
  persistInitialLocalAssessmentDraft(activeDraft, () => {}, storage);
  const staleDraft = createLocalAssessmentDraft('attempt-stale-session');
  staleDraft.answers.skills = [0];
  storage.setItem(getLocalAssessmentDraftKey(staleDraft.assessmentAttemptId), JSON.stringify(staleDraft));
  const before = [...storage.values.entries()];
  staleDraft.answers.skills = [3];

  assert.throws(
    () => saveLocalAssessmentDraft(staleDraft, storage),
    /does not match the active assessment/,
  );
  assert.deepEqual([...storage.values.entries()], before);
  const active = loadLocalAssessmentDraft(storage);
  assert.equal(active.status, 'restored');
  if (active.status === 'restored') {
    assert.equal(active.draft.assessmentAttemptId, 'attempt-active-pointer');
    assert.deepEqual(active.draft.answers.skills, [2, 1]);
  }
});

test('ordinary writes require an active pointer while initial persistence may claim a missing one', () => {
  const storage = new MemoryStorage();
  const draft = createLocalAssessmentDraft('attempt-initial-only');

  assert.throws(
    () => saveLocalAssessmentDraft(draft, storage),
    /Initial persistence is required/,
  );
  assert.equal(storage.values.size, 0);

  persistInitialLocalAssessmentDraft(draft, () => {}, storage);
  draft.answers.skills = [1];
  saveLocalAssessmentDraft(draft, storage);
  assert.equal(loadLocalAssessmentDraft(storage).status, 'restored');
});

test('initial persistence cannot replace another or malformed active pointers', () => {
  const storage = new MemoryStorage();
  const activeDraft = createLocalAssessmentDraft('attempt-current');
  activeDraft.answers.skills = [2];
  persistInitialLocalAssessmentDraft(activeDraft, () => {}, storage);
  const before = [...storage.values.entries()];

  assert.throws(
    () => persistInitialLocalAssessmentDraft(
      createLocalAssessmentDraft('attempt-new'),
      () => {},
      storage,
    ),
    /active assessment draft already exists/,
  );
  assert.deepEqual([...storage.values.entries()], before);

  storage.setItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY, '{broken');
  const malformedBefore = [...storage.values.entries()];
  assert.throws(
    () => persistInitialLocalAssessmentDraft(
      createLocalAssessmentDraft('attempt-after-corruption'),
      () => {},
      storage,
    ),
    /active draft pointer is corrupted/,
  );
  assert.deepEqual([...storage.values.entries()], malformedBefore);
});

test('a new attempt can be created after scoped completion cleanup without deleting the old draft', () => {
  const storage = new MemoryStorage();
  const completedDraft = createLocalAssessmentDraft('attempt-completed-history');
  completedDraft.answers.skills = [1, 2];
  persistInitialLocalAssessmentDraft(completedDraft, () => {}, storage);

  assert.deepEqual(clearActiveLocalAssessmentDraftForAttempt(completedDraft.assessmentAttemptId, storage), {
    status: 'cleared',
  });
  const nextDraft = startNewLocalAssessmentAttempt(
    { status: 'no_draft' },
    'attempt-next',
    { stage: 'unspecified', class12Subjects: [] },
    () => {},
    storage,
  );

  assert.equal(nextDraft.assessmentAttemptId, 'attempt-next');
  assert.equal(storage.getItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY), JSON.stringify('attempt-next'));
  assert.notEqual(storage.getItem(getLocalAssessmentDraftKey(completedDraft.assessmentAttemptId)), null);
  assert.deepEqual(
    JSON.parse(storage.getItem(getLocalAssessmentDraftKey(completedDraft.assessmentAttemptId)) ?? '{}').answers.skills,
    [1, 2],
  );
});

test('malformed, version-mismatched, and unreadable active drafts block writes without changing storage', () => {
  const malformedStorage = new MemoryStorage();
  malformedStorage.setItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY, '{broken');
  const malformedCandidate = createLocalAssessmentDraft('attempt-malformed-pointer');
  const malformedBefore = [...malformedStorage.values.entries()];
  assert.throws(
    () => saveLocalAssessmentDraft(malformedCandidate, malformedStorage),
    /active draft pointer is corrupted/,
  );
  assert.deepEqual([...malformedStorage.values.entries()], malformedBefore);

  const mismatchedStorage = new MemoryStorage();
  const oldDraft = createLocalAssessmentDraft('attempt-version-mismatch');
  oldDraft.questionBankVersion = 'old-question-bank';
  mismatchedStorage.setItem(getLocalAssessmentDraftKey(oldDraft.assessmentAttemptId), JSON.stringify(oldDraft));
  mismatchedStorage.setItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY, JSON.stringify(oldDraft.assessmentAttemptId));
  const mismatchBefore = [...mismatchedStorage.values.entries()];
  assert.throws(
    () => saveLocalAssessmentDraft(createLocalAssessmentDraft(oldDraft.assessmentAttemptId), mismatchedStorage),
    /different assessment content or scoring versions/,
  );
  assert.deepEqual([...mismatchedStorage.values.entries()], mismatchBefore);

  const unreadableStorage = {
    getItem(): string | null { throw new Error('denied'); },
    setItem(): void { throw new Error('write should not be reached'); },
    removeItem(): void { throw new Error('remove should not be reached'); },
  };
  assert.throws(
    () => saveLocalAssessmentDraft(createLocalAssessmentDraft('attempt-unreadable-pointer'), unreadableStorage),
    /unavailable/,
  );
});

test('draft cursor accepts a question ID and position only when they identify the same question', () => {
  const questions = [{ id: 101 }, { id: 205 }, { id: 309 }];
  assert.deepEqual(resolveLocalAssessmentDraftCursor(205, 1, questions), {
    status: 'valid',
    position: 1,
  });
});

test('draft cursor flags a valid question ID with an incorrect position', () => {
  const questions = [{ id: 101 }, { id: 205 }, { id: 309 }];
  assert.deepEqual(resolveLocalAssessmentDraftCursor(101, 2, questions), {
    status: 'inconsistent',
  });
});

test('draft cursor flags an incorrect question ID with a valid position', () => {
  const questions = [{ id: 101 }, { id: 205 }, { id: 309 }];
  assert.deepEqual(resolveLocalAssessmentDraftCursor(999, 1, questions), {
    status: 'inconsistent',
  });
});

test('draft cursor flags two invalid cursor values and reports absent cursor values', () => {
  const questions = [{ id: 101 }, { id: 205 }, { id: 309 }];
  assert.deepEqual(resolveLocalAssessmentDraftCursor(999, 7, questions), {
    status: 'inconsistent',
  });
  assert.deepEqual(resolveLocalAssessmentDraftCursor(null, null, questions), {
    status: 'missing',
  });
});

test('completion pointer cleanup failure preserves the draft and can be retried idempotently', () => {
  const storage = new MemoryStorage();
  const draft = createLocalAssessmentDraft('attempt-completed');
  draft.answers.skills = [1, 2];
  persistInitialLocalAssessmentDraft(draft, () => {}, storage);
  const unavailableRemoval = {
    getItem: (key: string) => storage.getItem(key),
    setItem: (key: string, value: string) => storage.setItem(key, value),
    removeItem(): void { throw new Error('denied'); },
  };

  assert.throws(
    () => clearActiveLocalAssessmentDraftForAttempt('attempt-completed', unavailableRemoval),
    /unavailable/,
  );
  const afterFailure = loadLocalAssessmentDraft(storage);
  assert.equal(afterFailure.status, 'restored');
  if (afterFailure.status === 'restored') {
    assert.deepEqual(afterFailure.draft.answers.skills, [1, 2]);
  }

  assert.deepEqual(clearActiveLocalAssessmentDraftForAttempt('attempt-completed', storage), {
    status: 'cleared',
  });
  assert.deepEqual(clearActiveLocalAssessmentDraftForAttempt('attempt-completed', storage), {
    status: 'missing',
  });
  assert.equal(loadLocalAssessmentDraft(storage).status, 'missing');
  assert.notEqual(storage.getItem(getLocalAssessmentDraftKey('attempt-completed')), null);
});

test('completion cleanup does not clear a different attempt active pointer', () => {
  const storage = new MemoryStorage();
  persistInitialLocalAssessmentDraft(createLocalAssessmentDraft('attempt-active'), () => {}, storage);

  assert.deepEqual(clearActiveLocalAssessmentDraftForAttempt('attempt-completed', storage), {
    status: 'different_attempt',
  });

  const restored = loadLocalAssessmentDraft(storage);
  assert.equal(restored.status, 'restored');
  if (restored.status === 'restored') {
    assert.equal(restored.draft.assessmentAttemptId, 'attempt-active');
  }
});

test('completion cleanup rejects malformed or unreadable pointers without reporting success', () => {
  const malformedStorage = new MemoryStorage();
  malformedStorage.setItem(LOCAL_ASSESSMENT_DRAFT_ACTIVE_KEY, '{broken');
  const malformedBefore = [...malformedStorage.values.entries()];

  assert.throws(
    () => clearActiveLocalAssessmentDraftForAttempt('attempt-completed', malformedStorage),
    /active draft pointer is corrupted.*cleanup was not performed/i,
  );
  assert.deepEqual([...malformedStorage.values.entries()], malformedBefore);

  const unreadableStorage = {
    getItem(): string | null { throw new Error('denied'); },
    setItem(): void { throw new Error('write should not be reached'); },
    removeItem(): void { throw new Error('remove should not be reached'); },
  };
  assert.throws(
    () => clearActiveLocalAssessmentDraftForAttempt('attempt-completed', unreadableStorage),
    /unavailable/,
  );
});
