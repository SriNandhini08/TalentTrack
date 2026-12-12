import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  getElapsedMilliseconds,
  parseAssessmentServerTiming,
  recordAssessmentDuration,
  setAssessmentPerformanceReporter,
} from '../src/lib/assessmentPerformance';

test('duration recording uses monotonic elapsed values without changing the operation result', async () => {
  const events: Array<{ event: string; durationMs?: number; outcome?: string }> = [];
  setAssessmentPerformanceReporter(event => events.push(event));
  try {
    assert.equal(getElapsedMilliseconds(100.25, 117.75), 17.5);
    assert.equal(getElapsedMilliseconds(117.75, 100.25), 0);
    assert.equal(recordAssessmentDuration('timing_test', 100, { outcome: 'success' }, 125), 25);
    assert.deepEqual(events, [{
      event: 'timing_test',
      outcome: 'success',
      durationMs: 25,
    }]);
  } finally {
    setAssessmentPerformanceReporter(null);
  }
});

test('Server-Timing parsing tolerates missing and malformed headers', () => {
  assert.deepEqual(parseAssessmentServerTiming(null), {});
  assert.deepEqual(parseAssessmentServerTiming(''), {});
  assert.deepEqual(parseAssessmentServerTiming(
    'auth;dur=1.5, malformed, db;dur=NaN, pool;dur=-1, handler;dur=3.25, private;dur=9',
  ), {
    auth: 1.5,
    handler: 3.25,
  });
});

test('conflict and stage-transition timing are wired into their user flows', () => {
  const assessmentSource = readFileSync(new URL('../src/pages/Assessment.tsx', import.meta.url), 'utf8');
  const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');

  assert.match(assessmentSource, /recordAssessmentDuration\('answer_conflict_reconciliation'/);
  assert.match(assessmentSource, /markAssessmentStageTransitionStarted\(\)/);
  assert.match(assessmentSource, /markAssessmentStageReady\(stageReady \? 'ready' : 'failed'\)/);
  assert.match(appSource, /return '\/assessment\/personality'/);
});
