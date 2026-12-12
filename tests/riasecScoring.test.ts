import assert from 'node:assert/strict';
import test from 'node:test';
import { getRiasecV2QuestionIdentity } from '../src/lib/riasecScoring';

test('RIASEC question and option identities are unique and stable', () => {
  const questions = Array.from({ length: 30 }, (_, index) => getRiasecV2QuestionIdentity(index + 1));
  const questionIds = questions.map(question => question.questionId);
  const optionIds = questions.flatMap(question => question.optionIds);

  assert.equal(new Set(questionIds).size, 30);
  assert.equal(new Set(optionIds).size, 120);
});

test('RIASEC identity rejects question numbers outside the bank', () => {
  assert.throws(() => getRiasecV2QuestionIdentity(0), RangeError);
  assert.throws(() => getRiasecV2QuestionIdentity(31), RangeError);
});

test('RIASEC workbook identities use stable RIA001-style IDs', () => {
  assert.equal(getRiasecV2QuestionIdentity(1).questionId, 'RIA001');
  assert.deepEqual(getRiasecV2QuestionIdentity(1).optionIds, [
    'RIA001_A',
    'RIA001_B',
    'RIA001_C',
    'RIA001_D',
  ]);
  assert.equal(getRiasecV2QuestionIdentity(30).questionId, 'RIA030');
});
