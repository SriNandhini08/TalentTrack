import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { persistAssessmentCursor } from '../src/lib/assessmentCursorNavigation';
import {
  createLocalAssessmentDraft,
  loadLocalAssessmentDraft,
  persistInitialLocalAssessmentDraft,
  resolveLocalAssessmentDraftCursor,
  saveLocalAssessmentDraft,
} from '../src/lib/localAssessmentDraft';

test('successful navigation persists before committing the cursor', () => {
  const events: string[] = [];
  const navigated = persistAssessmentCursor(
    () => true,
    () => {
      events.push('persist');
      return true;
    },
    () => events.push('commit'),
  );

  assert.equal(navigated, true);
  assert.deepEqual(events, ['persist', 'commit']);
});

test('forward, backward, direct navigation, and immediate restore retain exact cursor', () => {
  const storage = new Map<string, string>();
  const adapter = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => { storage.set(key, value); },
    removeItem: (key: string) => { storage.delete(key); },
  };
  const draft = createLocalAssessmentDraft('attempt-cursor-steps');
  persistInitialLocalAssessmentDraft(draft, () => {}, adapter);
  let cursor = 0;
  const navigateTo = (position: number, questionId: number) => persistAssessmentCursor(
    () => true,
    () => {
      draft.currentModule = 'skills';
      draft.currentQuestionPosition = position;
      draft.currentQuestionId = questionId;
      saveLocalAssessmentDraft(draft, adapter);
      return true;
    },
    () => { cursor = position; },
  );
  const restore = () => {
    const loaded = loadLocalAssessmentDraft(adapter);
    assert.equal(loaded.status, 'restored');
    if (loaded.status === 'restored') {
      assert.equal(loaded.draft.currentModule, 'skills');
      assert.equal(loaded.draft.currentQuestionPosition, cursor);
      assert.equal(loaded.draft.currentQuestionId, cursor + 1);
    }
  };

  assert.equal(navigateTo(1, 2), true);
  restore();
  assert.equal(navigateTo(0, 1), true);
  restore();
  assert.equal(navigateTo(6, 7), true);
  restore();
});

test('failed navigation persistence returns false and does not commit', () => {
  let committed = false;
  const navigated = persistAssessmentCursor(
    () => true,
    () => false,
    () => { committed = true; },
  );

  assert.equal(navigated, false);
  assert.equal(committed, false);
});

test('superseded navigation returns false and does not commit its stale cursor', () => {
  let generation = 1;
  let committed = false;
  const navigated = persistAssessmentCursor(
    () => generation === 1,
    () => {
      generation = 2;
      return true;
    },
    () => { committed = true; },
  );

  assert.equal(navigated, false);
  assert.equal(committed, false);
});

test('rapid consecutive navigation restores only the latest committed cursor', () => {
  const storage = new Map<string, string>();
  const adapter = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => { storage.set(key, value); },
    removeItem: (key: string) => { storage.delete(key); },
  };
  const draft = createLocalAssessmentDraft('attempt-cursor');
  persistInitialLocalAssessmentDraft(draft, () => {}, adapter);
  let generation = 0;
  let cursor = 0;
  const goTo = (position: number, questionId: number) => {
    const operation = ++generation;
    return persistAssessmentCursor(
      () => operation === generation,
      () => {
        draft.currentQuestionPosition = position;
        draft.currentQuestionId = questionId;
        saveLocalAssessmentDraft(draft, adapter);
        return true;
      },
      () => { cursor = position; },
    );
  };

  assert.equal(goTo(1, 2), true);
  assert.equal(goTo(4, 5), true);
  assert.equal(goTo(2, 3), true);
  const restored = loadLocalAssessmentDraft(adapter);

  assert.equal(cursor, 2);
  assert.equal(restored.status, 'restored');
  if (restored.status === 'restored') {
    assert.equal(restored.draft.currentQuestionPosition, 2);
    assert.equal(restored.draft.currentQuestionId, 3);
  }
});

test('explicit cursor recovery preserves answers and persists the selected matching question', () => {
  const storage = new Map<string, string>();
  const adapter = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => { storage.set(key, value); },
    removeItem: (key: string) => { storage.delete(key); },
  };
  const questions = [{ id: 11 }, { id: 25 }, { id: 48 }];
  const draft = createLocalAssessmentDraft('attempt-cursor-recovery');
  draft.answers.skills = [2, 1];
  draft.currentQuestionId = 11;
  draft.currentQuestionPosition = 2;
  persistInitialLocalAssessmentDraft(draft, () => {}, adapter);
  const before = loadLocalAssessmentDraft(adapter);
  assert.deepEqual(resolveLocalAssessmentDraftCursor(11, 2, questions), {
    status: 'inconsistent',
  });

  let recoveryRequired = true;
  let cursor = 0;
  const selectedPosition = 1;
  const selected = questions[selectedPosition];
  assert.ok(selected);
  const recovered = persistAssessmentCursor(
    () => true,
    () => {
      draft.currentQuestionId = selected.id;
      draft.currentQuestionPosition = selectedPosition;
      saveLocalAssessmentDraft(draft, adapter);
      return true;
    },
    () => {
      cursor = selectedPosition;
      recoveryRequired = false;
    },
  );
  const after = loadLocalAssessmentDraft(adapter);

  assert.equal(recovered, true);
  assert.equal(recoveryRequired, false);
  assert.equal(cursor, selectedPosition);
  assert.equal(after.status, 'restored');
  if (before.status === 'restored' && after.status === 'restored') {
    assert.deepEqual(after.draft.answers.skills, before.draft.answers.skills);
    assert.deepEqual(resolveLocalAssessmentDraftCursor(
      after.draft.currentQuestionId,
      after.draft.currentQuestionPosition,
      questions,
    ), { status: 'valid', position: selectedPosition });
  }
});

test('assessment requires an explicit persisted choice for an inconsistent local cursor', () => {
  const source = readFileSync(new URL('../src/pages/Assessment.tsx', import.meta.url), 'utf8');

  assert.match(source, /resolveLocalAssessmentDraftCursor\(/);
  assert.match(source, /if \(requiresCursorRecovery\) \{\s*setCursorRecoveryRequired\(true\)/);
  assert.match(source, /The saved question location is missing or inconsistent/);
  assert.match(source, /if \(!target \|\| !goTo\(cursorRecoveryIndex\)\) return;/);
});
