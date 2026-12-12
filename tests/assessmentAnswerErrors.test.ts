import assert from 'node:assert/strict';
import test from 'node:test';
import { getAssessmentAnswerFailureMessage } from '../src/lib/assessmentAnswerErrors';

test('answer conflict messages preserve each backend 409 reason', () => {
  const staleRevision = getAssessmentAnswerFailureMessage({
    status: 409,
    code: 'assessment_response_conflict',
    reason: 'stale_revision',
  });
  const idempotencyMismatch = getAssessmentAnswerFailureMessage({
    status: 409,
    code: 'assessment_response_conflict',
    reason: 'idempotency_mismatch',
  });
  const moduleNotStarted = getAssessmentAnswerFailureMessage({
    status: 409,
    code: 'module_not_started',
  });
  const previousModuleIncomplete = getAssessmentAnswerFailureMessage({
    status: 409,
    code: 'previous_module_not_completed',
  });

  assert.match(staleRevision, /newer answer version/);
  assert.match(idempotencyMismatch, /request ID was already used/);
  assert.match(moduleNotStarted, /module is not currently open/);
  assert.match(previousModuleIncomplete, /previous assessment module is not complete/);
  assert.notEqual(staleRevision, idempotencyMismatch);
  assert.notEqual(moduleNotStarted, previousModuleIncomplete);
});
