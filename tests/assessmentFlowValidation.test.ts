import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getRiasecV2QuestionIdentity } from '../src/lib/riasecScoring';
import {
  AssessmentAnswerValidationError,
  validateLocalAssessmentAnswers,
} from '../src/lib/assessmentAnswerValidation';
import { isLocalDevelopmentAccess } from '../src/lib/assessmentRuntimeMode';
import { restoreLocalAssessmentAnswers } from '../src/lib/assessmentStageLoader';
import {
  getAssessmentModuleQuestionCoverageIssues,
  answersFromRows,
  getInvalidAssessmentResponseQuestionIds,
  ResponseRow,
} from '../src/server/assessmentRoutes';
import type { AssessmentAnswers, Question, TestId } from '../src/types';

const TEST_IDS: readonly TestId[] = ['interest', 'skills', 'personality', 'adaptability', 'soft-skills'];

const questionBank: Question[] = TEST_IDS.flatMap(testId =>
  Array.from({ length: 30 }, (_, index) => {
    const id = TEST_IDS.indexOf(testId) * 30 + index + 1;
    const question: Question = {
      id,
      testId,
      text: `Synthetic ${testId} question ${index + 1}`,
      options: Array.from({ length: testId === 'personality' ? 5 : 4 }, (_, optionIndex) => `Option ${optionIndex}`),
    };
    if (testId !== 'interest') return question;
    const identity = getRiasecV2QuestionIdentity(id);
    return { ...question, questionKey: identity.questionId, optionIds: identity.optionIds };
  }),
);

function completeSyntheticAnswers(): AssessmentAnswers {
  return {
    interest: questionBank
      .filter(question => question.testId === 'interest')
      .map(question => ({
        questionId: question.questionKey!,
        optionId: question.optionIds![0],
      })),
    skills: Array.from({ length: 30 }, () => 0),
    personality: Array.from({ length: 30 }, () => 3),
    adaptability: Array.from({ length: 30 }, () => 0),
    'soft-skills': Array.from({ length: 30 }, () => 0),
  };
}

function withUnknownAnswer(
  answers: AssessmentAnswers,
  module: 'skills' | 'adaptability',
  index: number,
  value: unknown,
): Record<string, unknown> {
  const input: Record<string, unknown> = {
    ...answers,
    [module]: [...answers[module]],
  };
  const moduleAnswers = input[module];
  if (Array.isArray(moduleAnswers)) moduleAnswers[index] = value;
  return input;
}

function assertValidationCode(
  run: () => void,
  code: AssessmentAnswerValidationError['code'],
): void {
  assert.throws(run, (error: unknown) =>
    error instanceof AssessmentAnswerValidationError && error.code === code);
}

test('accepts a complete synthetic 150-response local assessment', () => {
  assert.equal(questionBank.length, 150);
  assert.doesNotThrow(() => validateLocalAssessmentAnswers(completeSyntheticAnswers(), questionBank));
});

test('rejects local prediction with fewer than 24 valid distinct RIASEC answers', () => {
  const answers = completeSyntheticAnswers();
  answers.interest = answers.interest.slice(0, 23);
  assertValidationCode(
    () => validateLocalAssessmentAnswers(answers, questionBank),
    'insufficient_interest_answers',
  );
});

test('rejects duplicate or unknown RIASEC identities', () => {
  const duplicateAnswers = completeSyntheticAnswers();
  duplicateAnswers.interest[1] = duplicateAnswers.interest[0];
  assertValidationCode(
    () => validateLocalAssessmentAnswers(duplicateAnswers, questionBank),
    'invalid_riasec_answers',
  );

  const unknownOptionAnswers = completeSyntheticAnswers();
  unknownOptionAnswers.interest[0] = {
    ...unknownOptionAnswers.interest[0],
    optionId: 'RIA001_UNKNOWN',
  };
  assertValidationCode(
    () => validateLocalAssessmentAnswers(unknownOptionAnswers, questionBank),
    'invalid_riasec_answers',
  );
});

test('rejects missing module responses and out-of-range personality values', () => {
  const missingInterestAnswer = completeSyntheticAnswers();
  missingInterestAnswer.interest.pop();
  assertValidationCode(
    () => validateLocalAssessmentAnswers(missingInterestAnswer, questionBank),
    'missing_assessment_answers',
  );

  const missingModuleAnswers = completeSyntheticAnswers();
  missingModuleAnswers.adaptability = [];
  assertValidationCode(
    () => validateLocalAssessmentAnswers(missingModuleAnswers, questionBank),
    'missing_assessment_answers',
  );

  const invalidPersonalityAnswers = completeSyntheticAnswers();
  invalidPersonalityAnswers.personality[0] = 0;
  assertValidationCode(
    () => validateLocalAssessmentAnswers(invalidPersonalityAnswers, questionBank),
    'invalid_module_answers',
  );
});

test('validates every Adaptability answer against its question option count', () => {
  const answers = completeSyntheticAnswers();
  answers.adaptability = Array.from({ length: 30 }, (_, index) => index % 4);
  assert.doesNotThrow(() => validateLocalAssessmentAnswers(answers, questionBank));

  const invalidCases: Array<{ value: unknown; category: string }> = [
    { value: 4, category: 'out_of_range' },
    { value: -1, category: 'negative_index' },
    { value: '2', category: 'invalid_type' },
    { value: Number.NaN, category: 'non_finite' },
    { value: Number.POSITIVE_INFINITY, category: 'non_finite' },
    { value: 1.5, category: 'non_integer' },
  ];
  for (const invalidCase of invalidCases) {
    const invalidAnswers = withUnknownAnswer(completeSyntheticAnswers(), 'adaptability', 7, invalidCase.value);
    assert.throws(
      () => validateLocalAssessmentAnswers(invalidAnswers, questionBank),
      (error: unknown) => error instanceof AssessmentAnswerValidationError
        && error.code === 'invalid_module_answers'
        && error.issues.some(issue =>
          issue.module === 'adaptability'
          && issue.questionId === 98
          && issue.category === invalidCase.category),
    );
  }
});

test('distinguishes missing Adaptability answers from explicitly invalid values, including sparse holes', () => {
  const nullAnswer = withUnknownAnswer(completeSyntheticAnswers(), 'adaptability', 4, null);
  assert.throws(
    () => validateLocalAssessmentAnswers(nullAnswer, questionBank),
    (error: unknown) => error instanceof AssessmentAnswerValidationError
      && error.code === 'invalid_module_answers'
      && error.issues.some(issue =>
        issue.module === 'adaptability'
        && issue.questionId === 95
        && issue.category === 'invalid_type'),
  );

  const sparseAnswers = completeSyntheticAnswers();
  delete sparseAnswers.adaptability[5];
  assert.throws(
    () => validateLocalAssessmentAnswers(sparseAnswers, questionBank),
    (error: unknown) => error instanceof AssessmentAnswerValidationError
      && error.issues.some(issue =>
        issue.module === 'adaptability'
        && issue.questionId === 96
        && issue.category === 'missing_answer'),
  );

  const undefinedAnswer = withUnknownAnswer(completeSyntheticAnswers(), 'adaptability', 6, undefined);
  assert.throws(
    () => validateLocalAssessmentAnswers(undefinedAnswer, questionBank),
    (error: unknown) => error instanceof AssessmentAnswerValidationError
      && error.issues.some(issue =>
        issue.module === 'adaptability'
        && issue.questionId === 97
        && issue.category === 'invalid_type'),
  );
});

test('validates option boundaries independently for every indexed module', () => {
  const answers = completeSyntheticAnswers();
  answers.skills = Array.from({ length: 30 }, (_, index) => index % 4);
  answers.adaptability = Array.from({ length: 30 }, (_, index) => index % 4);
  answers['soft-skills'] = Array.from({ length: 30 }, (_, index) => index % 4);
  answers.personality = Array.from({ length: 30 }, (_, index) => (index % 5) + 1);
  assert.doesNotThrow(() => validateLocalAssessmentAnswers(answers, questionBank));

  for (const [module, invalidValue, expectedQuestionId] of [
    ['skills', 4, 31],
    ['adaptability', -1, 91],
    ['soft-skills', 2.5, 121],
    ['personality', 0, 61],
  ] as const) {
    const invalidAnswers = {
      ...answers,
      [module]: [...answers[module]],
    };
    const moduleAnswers = invalidAnswers[module];
    if (Array.isArray(moduleAnswers)) moduleAnswers[0] = invalidValue;
    assert.throws(
      () => validateLocalAssessmentAnswers(invalidAnswers, questionBank),
      (error: unknown) => error instanceof AssessmentAnswerValidationError
        && error.issues.some(issue =>
          issue.module === module
          && issue.questionId === expectedQuestionId
          && issue.category !== 'missing_answer'),
    );
  }
});

test('preserves valid local Adaptability answers and flags invalid values without mutating the session', () => {
  const answers = completeSyntheticAnswers();
  answers.adaptability[8] = 9;
  const original = [...answers.adaptability];

  assert.throws(() => validateLocalAssessmentAnswers(answers, questionBank));
  assert.deepEqual(answers.adaptability, original);
  const restored = restoreLocalAssessmentAnswers(
    'adaptability',
    questionBank.filter(question => question.testId === 'adaptability'),
    answers,
  );
  const expectedAnswers = [...original];
  delete expectedAnswers[8];
  assert.deepEqual(restored.answers, expectedAnswers);
  assert.ok(restored.issues.some(issue =>
    issue.module === 'adaptability'
    && issue.questionId === 99
    && issue.status === 'invalid'
    && issue.category === 'out_of_range'));

  const processingSource = readFileSync(new URL('../src/pages/Processing.tsx', import.meta.url), 'utf8');
  const assessmentSource = readFileSync(new URL('../src/pages/Assessment.tsx', import.meta.url), 'utf8');
  const finish = assessmentSource.slice(
    assessmentSource.indexOf('const finish = async'),
    assessmentSource.indexOf('const goTo ='),
  );
  const failureHandler = processingSource.slice(
    processingSource.indexOf('} catch (error) {'),
    processingSource.indexOf('} finally {'),
  );
  assert.doesNotMatch(failureHandler, /location\.reload|window\.location|navigate\(/);
  assert.match(processingSource, /navigate\(`\/assessment\/\$\{issue\.module\}`/);
  assert.match(assessmentSource, /disabled={!selectedIsValid/);
  assert.match(finish, /getFirstUnresolvedAssessmentQuestionIndex/);
  assert.match(finish, /goTo\(unresolvedIndex\)/);
  assert.match(assessmentSource, /setInvalidQuestionIds\(current => current\.filter\(questionId => questionId !== question\.id\)\)/);
});

test('rejects invalid values in other indexed modules as well', () => {
  const answers = withUnknownAnswer(completeSyntheticAnswers(), 'skills', 0, Number.NEGATIVE_INFINITY);
  assert.throws(
    () => validateLocalAssessmentAnswers(answers, questionBank),
    (error: unknown) => error instanceof AssessmentAnswerValidationError
      && error.issues.some(issue =>
        issue.module === 'skills'
        && issue.questionId === 31
        && issue.category === 'non_finite'),
  );
});

test('restored invalid server responses remain identified without a -1 answer placeholder', () => {
  const rows: ResponseRow[] = [
    {
      module_code: 'adaptability',
      question_id: 91,
      response_state: 'answered',
      selected_option_index: 4,
      selected_likert_value: null,
      question_key: null,
      option_key: null,
    },
    {
      module_code: 'adaptability',
      question_id: 92,
      response_state: 'invalid',
      selected_option_index: 2,
      selected_likert_value: null,
      question_key: null,
      option_key: null,
    },
  ];

  const restored = answersFromRows(rows, questionBank);

  assert.equal(restored.adaptability[0], undefined);
  assert.equal(restored.adaptability[1], undefined);
  assert.deepEqual(
    getInvalidAssessmentResponseQuestionIds(rows, questionBank),
    { adaptability: [91, 92] },
  );
});

test('module completion coverage rejects missing, duplicate, unknown, and unanswered IDs', () => {
  const expectedQuestionIds = [31, 32, 33];
  const row = (question_id: number, response_state: ResponseRow['response_state'] = 'answered') => ({
    question_id,
    response_state,
  });
  const noIssues = {
    missingQuestionIds: [],
    duplicateQuestionIds: [],
    unknownQuestionIds: [],
    unansweredQuestionIds: [],
  };

  assert.deepEqual(
    getAssessmentModuleQuestionCoverageIssues(expectedQuestionIds, expectedQuestionIds.map(id => row(id))),
    noIssues,
  );
  assert.deepEqual(
    getAssessmentModuleQuestionCoverageIssues(expectedQuestionIds, [row(31), row(33)]),
    { ...noIssues, missingQuestionIds: [32] },
  );
  assert.deepEqual(
    getAssessmentModuleQuestionCoverageIssues(expectedQuestionIds, [row(31), row(32), row(32), row(33)]),
    { ...noIssues, duplicateQuestionIds: [32] },
  );
  assert.deepEqual(
    getAssessmentModuleQuestionCoverageIssues(
      expectedQuestionIds,
      [...expectedQuestionIds.map(id => row(id)), row(99)],
    ),
    { ...noIssues, unknownQuestionIds: [99] },
  );
  assert.deepEqual(
    getAssessmentModuleQuestionCoverageIssues(
      expectedQuestionIds,
      [row(31), row(32, 'unanswered'), row(33)],
    ),
    { ...noIssues, unansweredQuestionIds: [32] },
  );
});

test('keeps ephemeral access local to Vite development, never staging or production', () => {
  assert.equal(isLocalDevelopmentAccess(true, undefined), true);
  assert.equal(isLocalDevelopmentAccess(true, 'development'), true);
  assert.equal(isLocalDevelopmentAccess(true, 'staging'), false);
  assert.equal(isLocalDevelopmentAccess(true, 'production'), false);
  assert.equal(isLocalDevelopmentAccess(false, 'development'), false);
});
