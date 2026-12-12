import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { parse } from 'csv-parse/sync';
import {
  ASSESSMENT_FEATURE_ORDER,
  ASSESSMENT_SUBMISSION_SCHEMA_VERSION,
  ASSESSMENT_TEST_IDS,
  ASSESSMENT_VECTOR_SCHEMA_VERSION,
  AssessmentFeatureVector,
  AssessmentResponseRecord,
  Question,
  TestId,
  VersionedAssessmentSubmission,
} from '../src/types';
import {
  AssessmentSubmissionExpectation,
  AssessmentVectorExpectation,
  validateAssessmentFeatureVector,
  validateAssessmentSubmission,
} from '../src/lib/assessmentFeatureSchema';

const submissionExpectation: AssessmentSubmissionExpectation = {
  studentRef: 'student-ref-test',
  responseSetId: 'response-set-test',
  questionBankVersion: 'question-bank-test-v1',
};

const vectorExpectation: AssessmentVectorExpectation = {
  ...submissionExpectation,
  scoringKeyVersion: 'scoring-key-test-v1',
  engineVersion: 'engine-test-v1',
};

const CATEGORY_FIXTURES: Record<TestId, { category: string; count: number }[]> = {
  interest: [
    { category: 'Realistic', count: 5 },
    { category: 'Investigative', count: 5 },
    { category: 'Artistic', count: 5 },
    { category: 'Social', count: 5 },
    { category: 'Enterprising', count: 5 },
    { category: 'Conventional', count: 5 },
  ],
  skills: [
    { category: 'Logical', count: 5 },
    { category: 'Numerical', count: 5 },
    { category: 'Verbal', count: 5 },
    { category: 'Spatial', count: 5 },
    { category: 'Mechanical', count: 5 },
    { category: 'Problem-solving', count: 5 },
  ],
  personality: [
    { category: 'Openness', count: 6 },
    { category: 'Conscientiousness', count: 6 },
    { category: 'Extraversion', count: 6 },
    { category: 'Agreeableness', count: 6 },
    { category: 'Emotional stability', count: 6 },
  ],
  adaptability: [
    { category: 'Change', count: 6 },
    { category: 'Learning agility', count: 6 },
    { category: 'Resilience', count: 6 },
    { category: 'Uncertainty', count: 6 },
    { category: 'Initiative', count: 6 },
  ],
  'soft-skills': [
    { category: 'Communication', count: 6 },
    { category: 'Teamwork', count: 6 },
    { category: 'Decision-making', count: 6 },
    { category: 'Responsibility', count: 6 },
    { category: 'Leadership', count: 6 },
  ],
};

function makeSyntheticQuestionBankForValidationTests(): Question[] {
  return ASSESSMENT_TEST_IDS.flatMap(testId => {
    let questionId = 0;
    return CATEGORY_FIXTURES[testId].flatMap(({ category, count }) =>
      Array.from({ length: count }, () => {
        questionId += 1;
        return {
          id: questionId,
          testId,
          text: `Synthetic structural fixture ${testId} ${questionId}`,
          options: ['Option A', 'Option B', 'Option C', 'Option D'],
          category,
        };
      }),
    );
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTestId(value: unknown): value is TestId {
  return ASSESSMENT_TEST_IDS.some(testId => testId === value);
}

function loadProjectQuestionBank(): Question[] {
  const parsedRows: unknown = parse(
    readFileSync(new URL('../data/questions.csv', import.meta.url)),
    { columns: true, skip_empty_lines: true },
  );
  if (!Array.isArray(parsedRows)) throw new Error('Question CSV did not parse into rows.');

  return parsedRows.map((row: unknown, index) => {
    if (!isRecord(row)) throw new Error(`Question CSV row ${index + 1} is not an object.`);

    const id = Number(row.id);
    const testId = row.testId;
    const text = row.text;
    const options = row.options;
    const category = row.category;
    if (
      !Number.isInteger(id)
      || !isTestId(testId)
      || typeof text !== 'string'
      || typeof options !== 'string'
      || typeof category !== 'string'
    ) {
      throw new Error(`Question CSV row ${index + 1} is missing required fields.`);
    }

    return {
      id,
      testId,
      text,
      options: options.split(';'),
      category,
    };
  });
}

function makeValidSubmission(): VersionedAssessmentSubmission {
  const responses: AssessmentResponseRecord[] = makeSyntheticQuestionBankForValidationTests().map(question => ({
    testId: question.testId,
    questionId: question.id,
    optionIndex: 0,
  }));

  return {
    schemaVersion: ASSESSMENT_SUBMISSION_SCHEMA_VERSION,
    ...submissionExpectation,
    responses,
  };
}

function makeValidVector(): AssessmentFeatureVector {
  return {
    schemaVersion: ASSESSMENT_VECTOR_SCHEMA_VERSION,
    ...vectorExpectation,
    featureOrder: ASSESSMENT_FEATURE_ORDER,
    values: ASSESSMENT_FEATURE_ORDER.map((_, index) => index * 3),
  };
}

function assertHasIssue(result: { valid: boolean; issues: { code: string }[] }, code: string) {
  assert.equal(result.valid, false);
  assert.ok(result.issues.some(issue => issue.code === code), `Expected validation issue: ${code}`);
}

test('accepts a complete versioned response set using the trusted question bank', () => {
  const result = validateAssessmentSubmission(
    makeValidSubmission(),
    makeSyntheticQuestionBankForValidationTests(),
    submissionExpectation,
  );

  assert.equal(result.valid, true);
  if (result.valid) {
    assert.equal(result.value.responses.length, 150);
    assert.deepEqual(result.value.responses, makeValidSubmission().responses);
  }
});

test('accepts the existing CSV question-bank structure without scoring its answers', () => {
  const result = validateAssessmentSubmission(
    makeValidSubmission(),
    loadProjectQuestionBank(),
    submissionExpectation,
  );

  assert.equal(result.valid, true);
  if (result.valid) assert.equal(result.value.responses.length, 150);
});

test('rejects missing, duplicate, unknown, and out-of-range responses', async t => {
  const questionBank = makeSyntheticQuestionBankForValidationTests();
  const submission = makeValidSubmission();

  await t.test('missing item response', () => {
    assertHasIssue(
      validateAssessmentSubmission(
        { ...submission, responses: submission.responses.slice(1) },
        questionBank,
        submissionExpectation,
      ),
      'missing_response',
    );
  });

  await t.test('duplicate item response', () => {
    assertHasIssue(
      validateAssessmentSubmission(
        { ...submission, responses: [...submission.responses, submission.responses[0]] },
        questionBank,
        submissionExpectation,
      ),
      'duplicate_response',
    );
  });

  await t.test('unknown question', () => {
    const responses = submission.responses.map((response, index) =>
      index === 0 ? { ...response, questionId: 99 } : response,
    );
    assertHasIssue(
      validateAssessmentSubmission({ ...submission, responses }, questionBank, submissionExpectation),
      'unknown_question',
    );
  });

  await t.test('invalid option index', () => {
    const responses = submission.responses.map((response, index) =>
      index === 0 ? { ...response, optionIndex: 4 } : response,
    );
    assertHasIssue(
      validateAssessmentSubmission({ ...submission, responses }, questionBank, submissionExpectation),
      'option_index_out_of_range',
    );
  });
});

test('rejects incomplete question banks and version, student, or attempt mismatches', async t => {
  const questionBank = makeSyntheticQuestionBankForValidationTests();
  const submission = makeValidSubmission();

  await t.test('incomplete module question bank', () => {
    assertHasIssue(
      validateAssessmentSubmission(submission, questionBank.slice(1), submissionExpectation),
      'question_count_mismatch',
    );
  });

  await t.test('unknown category', () => {
    const invalidBank = questionBank.map((question, index) =>
      index === 0 ? { ...question, category: 'Unmapped Category' } : question,
    );
    assertHasIssue(
      validateAssessmentSubmission(submission, invalidBank, submissionExpectation),
      'unknown_question_category',
    );
  });

  await t.test('incorrect category distribution', () => {
    const invalidBank = questionBank.map((question, index) =>
      index === 0 ? { ...question, category: 'Investigative' } : question,
    );
    assertHasIssue(
      validateAssessmentSubmission(submission, invalidBank, submissionExpectation),
      'category_count_mismatch',
    );
  });

  await t.test('cross-student response set', () => {
    assertHasIssue(
      validateAssessmentSubmission(
        { ...submission, studentRef: 'another-student' },
        questionBank,
        submissionExpectation,
      ),
      'student_mismatch',
    );
  });

  await t.test('cross-attempt response set', () => {
    assertHasIssue(
      validateAssessmentSubmission(
        { ...submission, responseSetId: 'another-attempt' },
        questionBank,
        submissionExpectation,
      ),
      'response_set_mismatch',
    );
  });

  await t.test('unknown question-bank version', () => {
    assertHasIssue(
      validateAssessmentSubmission(
        { ...submission, questionBankVersion: 'unapproved-version' },
        questionBank,
        submissionExpectation,
      ),
      'question_bank_version_mismatch',
    );
  });
});

test('accepts a correctly versioned 27-feature vector and validates it deterministically', () => {
  const vector = makeValidVector();
  const first = validateAssessmentFeatureVector(vector, vectorExpectation);
  const second = validateAssessmentFeatureVector(vector, vectorExpectation);

  assert.equal(first.valid, true);
  assert.deepEqual(first, second);
  if (first.valid) {
    assert.deepEqual(first.value.featureOrder, ASSESSMENT_FEATURE_ORDER);
    assert.equal(first.value.values.length, 27);
    assert.deepEqual(first.value.values, vector.values);
  }
});

test('rejects incorrect feature names, order, count, and unexpected fields', async t => {
  const vector = makeValidVector();

  await t.test('missing feature', () => {
    assertHasIssue(
      validateAssessmentFeatureVector(
        { ...vector, featureOrder: vector.featureOrder.slice(1), values: vector.values.slice(1) },
        vectorExpectation,
      ),
      'feature_count_mismatch',
    );
  });

  await t.test('out-of-order feature', () => {
    const featureOrder = [...vector.featureOrder];
    [featureOrder[0], featureOrder[1]] = [featureOrder[1], featureOrder[0]];
    assertHasIssue(
      validateAssessmentFeatureVector({ ...vector, featureOrder }, vectorExpectation),
      'feature_order_mismatch',
    );
  });

  await t.test('duplicate feature', () => {
    const featureOrder = [...vector.featureOrder];
    featureOrder[1] = featureOrder[0];
    assertHasIssue(
      validateAssessmentFeatureVector({ ...vector, featureOrder }, vectorExpectation),
      'feature_order_mismatch',
    );
  });

  await t.test('unexpected field', () => {
    assertHasIssue(
      validateAssessmentFeatureVector({ ...vector, extraFeature: 42 }, vectorExpectation),
      'unexpected_field',
    );
  });
});

test('rejects non-finite, non-numeric, and out-of-range feature values', async t => {
  const vector = makeValidVector();
  const invalidValues: unknown[] = [NaN, Infinity, -Infinity, null, '42', -0.01, 100.01];

  for (const invalidValue of invalidValues) {
    await t.test(`rejects ${String(invalidValue)}`, () => {
      const values = [invalidValue, ...vector.values.slice(1)];
      assertHasIssue(
        validateAssessmentFeatureVector({ ...vector, values }, vectorExpectation),
        'invalid_feature_value',
      );
    });
  }
});

test('rejects vector metadata for the wrong student, attempt, or versions', async t => {
  const vector = makeValidVector();

  await t.test('wrong student', () => {
    assertHasIssue(
      validateAssessmentFeatureVector({ ...vector, studentRef: 'another-student' }, vectorExpectation),
      'student_mismatch',
    );
  });

  await t.test('wrong response set', () => {
    assertHasIssue(
      validateAssessmentFeatureVector({ ...vector, responseSetId: 'another-attempt' }, vectorExpectation),
      'response_set_mismatch',
    );
  });

  await t.test('wrong scoring-key version', () => {
    assertHasIssue(
      validateAssessmentFeatureVector({ ...vector, scoringKeyVersion: 'unapproved-version' }, vectorExpectation),
      'scoring_key_version_mismatch',
    );
  });
});

test('rejects a vector with the wrong schema version', () => {
  const vector = makeValidVector();
  assertHasIssue(
    validateAssessmentFeatureVector({ ...vector, schemaVersion: 'unknown-schema' }, vectorExpectation),
    'schema_version_mismatch',
  );
});
