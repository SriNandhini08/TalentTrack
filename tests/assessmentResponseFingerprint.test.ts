import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assessmentResponseFingerprintsMatch,
  createAssessmentResponseFingerprint,
} from '../src/server/assessmentResponseFingerprint';

const response = {
  requestId: 'b9a2c83f-95f2-4ed8-bc89-87ba93c672fb',
  attemptId: 'd6d83453-63e2-46c0-a272-26b81e39f961',
  moduleCode: 'skills',
  questionId: 7,
  expectedRevision: 2,
  optionIndex: 3,
};

test('response request fingerprints are stable and bind the selected answer', () => {
  const first = createAssessmentResponseFingerprint('test-secret', response);
  const retry = createAssessmentResponseFingerprint('test-secret', response);
  const changedAnswer = createAssessmentResponseFingerprint('test-secret', {
    ...response,
    optionIndex: 4,
  });

  assert.equal(first, retry);
  assert.notEqual(first, changedAnswer);
  assert.equal(assessmentResponseFingerprintsMatch(first, retry), true);
  assert.equal(assessmentResponseFingerprintsMatch(first, changedAnswer), false);
  assert.equal(assessmentResponseFingerprintsMatch('not-a-fingerprint', retry), false);
});
