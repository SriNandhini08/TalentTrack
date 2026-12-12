import {
  ASSESSMENT_FEATURE_ORDER,
  ASSESSMENT_SUBMISSION_SCHEMA_VERSION,
  ASSESSMENT_TEST_IDS,
  ASSESSMENT_VECTOR_SCHEMA_VERSION,
  AssessmentFeature,
  AssessmentFeatureVector,
  AssessmentResponseRecord,
  Question,
  TestId,
  VersionedAssessmentSubmission,
} from '../types';

const QUESTIONS_PER_TEST = 30;
const FEATURE_MIN = 0;
const FEATURE_MAX = 100;

const EXPECTED_CATEGORY_COUNTS: Record<TestId, Record<string, number>> = {
  interest: {
    Realistic: 5,
    Investigative: 5,
    Artistic: 5,
    Social: 5,
    Enterprising: 5,
    Conventional: 5,
  },
  skills: {
    Logical: 5,
    Numerical: 5,
    Verbal: 5,
    Spatial: 5,
    Mechanical: 5,
    'Problem-solving': 5,
  },
  personality: {
    Openness: 6,
    Conscientiousness: 6,
    Extraversion: 6,
    Agreeableness: 6,
    'Emotional stability': 6,
  },
  adaptability: {
    Change: 6,
    'Learning agility': 6,
    Resilience: 6,
    Uncertainty: 6,
    Initiative: 6,
  },
  'soft-skills': {
    Communication: 6,
    Teamwork: 6,
    'Decision-making': 6,
    Responsibility: 6,
    Leadership: 6,
  },
};

const SUBMISSION_FIELDS = [
  'schemaVersion',
  'studentRef',
  'responseSetId',
  'questionBankVersion',
  'responses',
];

const VECTOR_FIELDS = [
  'schemaVersion',
  'studentRef',
  'responseSetId',
  'questionBankVersion',
  'scoringKeyVersion',
  'engineVersion',
  'featureOrder',
  'values',
];

export interface AssessmentValidationIssue {
  code: string;
  path: string;
  message: string;
}

export type AssessmentValidationResult<T> =
  | { valid: true; value: T; issues: [] }
  | { valid: false; issues: AssessmentValidationIssue[] };

export interface AssessmentSubmissionExpectation {
  studentRef: string;
  responseSetId: string;
  questionBankVersion: string;
}

export interface AssessmentVectorExpectation extends AssessmentSubmissionExpectation {
  scoringKeyVersion: string;
  engineVersion: string;
}

export interface AssessmentQuestionBankEntry {
  testId: TestId;
  questionId: number;
  category: string;
  optionCount: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTestId(value: unknown): value is TestId {
  return ASSESSMENT_TEST_IDS.some(testId => testId === value);
}

function isAssessmentFeature(value: unknown): value is AssessmentFeature {
  return ASSESSMENT_FEATURE_ORDER.some(feature => feature === value);
}

function addIssue(
  issues: AssessmentValidationIssue[],
  code: string,
  path: string,
  message: string,
) {
  issues.push({ code, path, message });
}

function checkExactFields(
  value: Record<string, unknown>,
  requiredFields: readonly string[],
  path: string,
  issues: AssessmentValidationIssue[],
) {
  for (const field of requiredFields) {
    if (!Object.prototype.hasOwnProperty.call(value, field)) {
      addIssue(issues, 'missing_field', `${path}.${field}`, 'Required field is missing.');
    }
  }

  for (const field of Object.keys(value)) {
    if (!requiredFields.includes(field)) {
      addIssue(issues, 'unexpected_field', `${path}.${field}`, 'Field is not part of this schema version.');
    }
  }
}

function readNonEmptyString(
  value: Record<string, unknown>,
  field: string,
  path: string,
  issues: AssessmentValidationIssue[],
): string | undefined {
  const fieldValue = value[field];
  if (typeof fieldValue !== 'string' || fieldValue.trim().length === 0) {
    addIssue(issues, 'invalid_string', `${path}.${field}`, 'Expected a non-empty string.');
    return undefined;
  }
  return fieldValue;
}

function responseKey(testId: TestId, questionId: number) {
  return `${testId}:${questionId}`;
}

function buildQuestionIndex(
  questionBank: unknown,
  issues: AssessmentValidationIssue[],
): Map<string, AssessmentQuestionBankEntry> | undefined {
  if (!Array.isArray(questionBank)) {
    addIssue(issues, 'invalid_question_bank', 'questionBank', 'Expected a question array.');
    return undefined;
  }

  const index = new Map<string, AssessmentQuestionBankEntry>();
  const moduleCounts = new Map<TestId, number>(ASSESSMENT_TEST_IDS.map(testId => [testId, 0]));
  const categoryCounts = new Map<TestId, Map<string, number>>(
    ASSESSMENT_TEST_IDS.map(testId => [testId, new Map<string, number>()]),
  );

  for (const [rowIndex, rawQuestion] of questionBank.entries()) {
    const path = `questionBank[${rowIndex}]`;
    if (!isRecord(rawQuestion)) {
      addIssue(issues, 'invalid_question', path, 'Expected a question object.');
      continue;
    }

    const testId = rawQuestion.testId;
    const questionId = rawQuestion.id;
    const category = rawQuestion.category;
    const options = rawQuestion.options;

    if (!isTestId(testId)) {
      addIssue(issues, 'invalid_question', `${path}.testId`, 'Unknown assessment module.');
      continue;
    }
    if (typeof questionId !== 'number' || !Number.isInteger(questionId) || questionId < 1) {
      addIssue(issues, 'invalid_question', `${path}.id`, 'Expected a positive integer question ID.');
      continue;
    }
    if (typeof category !== 'string' || category.trim().length === 0) {
      addIssue(issues, 'invalid_question', `${path}.category`, 'Expected a non-empty question category.');
    } else if (!Object.prototype.hasOwnProperty.call(EXPECTED_CATEGORY_COUNTS[testId], category)) {
      addIssue(issues, 'unknown_question_category', `${path}.category`, 'Category is not part of this question-bank schema.');
    } else {
      const counts = categoryCounts.get(testId);
      if (counts) counts.set(category, (counts.get(category) || 0) + 1);
    }
    if (!Array.isArray(options) || options.length < 2 || !options.every(
      option => typeof option === 'string' && option.trim().length > 0,
    )) {
      addIssue(issues, 'invalid_question', `${path}.options`, 'Expected at least two non-empty answer options.');
      continue;
    }

    const key = responseKey(testId, questionId);
    if (index.has(key)) {
      addIssue(issues, 'duplicate_question', `${path}.id`, 'Question ID is duplicated within its module.');
      continue;
    }

    index.set(key, {
      testId,
      questionId,
      category: typeof category === 'string' ? category : '',
      optionCount: options.length,
    });
    moduleCounts.set(testId, (moduleCounts.get(testId) || 0) + 1);
  }

  for (const testId of ASSESSMENT_TEST_IDS) {
    const count = moduleCounts.get(testId) || 0;
    if (count !== QUESTIONS_PER_TEST) {
      addIssue(
        issues,
        'question_count_mismatch',
        `questionBank.${testId}`,
        `Expected ${QUESTIONS_PER_TEST} questions; received ${count}.`,
      );
    }

    const counts = categoryCounts.get(testId);
    for (const [category, expectedCount] of Object.entries(EXPECTED_CATEGORY_COUNTS[testId])) {
      const actualCount = counts?.get(category) || 0;
      if (actualCount !== expectedCount) {
        addIssue(
          issues,
          'category_count_mismatch',
          `questionBank.${testId}.${category}`,
          `Expected ${expectedCount} questions; received ${actualCount}.`,
        );
      }
    }
  }

  return issues.length === 0 ? index : undefined;
}

export function validateAssessmentQuestionBank(
  input: unknown,
): AssessmentValidationResult<AssessmentQuestionBankEntry[]> {
  const issues: AssessmentValidationIssue[] = [];
  const questionIndex = buildQuestionIndex(input, issues);
  if (!questionIndex) return { valid: false, issues };

  return {
    valid: true,
    issues: [],
    value: [...questionIndex.values()],
  };
}

export function validateAssessmentSubmission(
  input: unknown,
  questionBank: readonly Question[],
  expected: AssessmentSubmissionExpectation,
): AssessmentValidationResult<VersionedAssessmentSubmission> {
  const issues: AssessmentValidationIssue[] = [];
  const questionIndex = buildQuestionIndex(questionBank, issues);

  if (!isRecord(input)) {
    addIssue(issues, 'invalid_object', 'submission', 'Expected an assessment submission object.');
    return { valid: false, issues };
  }

  checkExactFields(input, SUBMISSION_FIELDS, 'submission', issues);

  if (input.schemaVersion !== ASSESSMENT_SUBMISSION_SCHEMA_VERSION) {
    addIssue(issues, 'schema_version_mismatch', 'submission.schemaVersion', 'Unsupported submission schema version.');
  }

  const studentRef = readNonEmptyString(input, 'studentRef', 'submission', issues);
  const responseSetId = readNonEmptyString(input, 'responseSetId', 'submission', issues);
  const questionBankVersion = readNonEmptyString(input, 'questionBankVersion', 'submission', issues);

  if (studentRef && studentRef !== expected.studentRef) {
    addIssue(issues, 'student_mismatch', 'submission.studentRef', 'Submission does not belong to the authorized student.');
  }
  if (responseSetId && responseSetId !== expected.responseSetId) {
    addIssue(issues, 'response_set_mismatch', 'submission.responseSetId', 'Submission belongs to a different assessment attempt.');
  }
  if (questionBankVersion && questionBankVersion !== expected.questionBankVersion) {
    addIssue(issues, 'question_bank_version_mismatch', 'submission.questionBankVersion', 'Question bank version does not match the expected version.');
  }

  if (!questionIndex) {
    return { valid: false, issues };
  }

  const responsesValue = input.responses;
  if (!Array.isArray(responsesValue)) {
    addIssue(issues, 'invalid_array', 'submission.responses', 'Expected an array of item responses.');
    return { valid: false, issues };
  }

  const seen = new Set<string>();
  const responses: AssessmentResponseRecord[] = [];

  responsesValue.forEach((rawResponse, responseIndex) => {
    const path = `submission.responses[${responseIndex}]`;
    if (!isRecord(rawResponse)) {
      addIssue(issues, 'invalid_response', path, 'Expected a response object.');
      return;
    }

    checkExactFields(rawResponse, ['testId', 'questionId', 'optionIndex'], path, issues);
    const testId = rawResponse.testId;
    const questionId = rawResponse.questionId;
    const optionIndex = rawResponse.optionIndex;

    if (!isTestId(testId)) {
      addIssue(issues, 'invalid_response', `${path}.testId`, 'Unknown assessment module.');
      return;
    }
    if (typeof questionId !== 'number' || !Number.isInteger(questionId) || questionId < 1) {
      addIssue(issues, 'invalid_response', `${path}.questionId`, 'Expected a positive integer question ID.');
      return;
    }

    const key = responseKey(testId, questionId);
    const question = questionIndex.get(key);
    if (!question) {
      addIssue(issues, 'unknown_question', `${path}.questionId`, 'Response references a question outside the selected question bank.');
      return;
    }
    if (seen.has(key)) {
      addIssue(issues, 'duplicate_response', path, 'Question has more than one submitted response.');
      return;
    }
    seen.add(key);

    if (typeof optionIndex !== 'number' || !Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= question.optionCount) {
      addIssue(issues, 'option_index_out_of_range', `${path}.optionIndex`, `Expected an integer from 0 to ${question.optionCount - 1}.`);
      return;
    }

    responses.push({ testId, questionId, optionIndex });
  });

  for (const key of questionIndex.keys()) {
    if (!seen.has(key)) {
      addIssue(issues, 'missing_response', `submission.responses.${key}`, 'A required question has no response.');
    }
  }

  if (issues.length > 0 || !studentRef || !responseSetId || !questionBankVersion) {
    return { valid: false, issues };
  }

  return {
    valid: true,
    issues: [],
    value: {
      schemaVersion: ASSESSMENT_SUBMISSION_SCHEMA_VERSION,
      studentRef,
      responseSetId,
      questionBankVersion,
      responses,
    },
  };
}

export function validateAssessmentFeatureVector(
  input: unknown,
  expected: AssessmentVectorExpectation,
): AssessmentValidationResult<AssessmentFeatureVector> {
  const issues: AssessmentValidationIssue[] = [];
  if (!isRecord(input)) {
    addIssue(issues, 'invalid_object', 'vector', 'Expected an assessment feature vector object.');
    return { valid: false, issues };
  }

  checkExactFields(input, VECTOR_FIELDS, 'vector', issues);

  if (input.schemaVersion !== ASSESSMENT_VECTOR_SCHEMA_VERSION) {
    addIssue(issues, 'schema_version_mismatch', 'vector.schemaVersion', 'Unsupported vector schema version.');
  }

  const studentRef = readNonEmptyString(input, 'studentRef', 'vector', issues);
  const responseSetId = readNonEmptyString(input, 'responseSetId', 'vector', issues);
  const questionBankVersion = readNonEmptyString(input, 'questionBankVersion', 'vector', issues);
  const scoringKeyVersion = readNonEmptyString(input, 'scoringKeyVersion', 'vector', issues);
  const engineVersion = readNonEmptyString(input, 'engineVersion', 'vector', issues);

  if (studentRef && studentRef !== expected.studentRef) {
    addIssue(issues, 'student_mismatch', 'vector.studentRef', 'Vector does not belong to the authorized student.');
  }
  if (responseSetId && responseSetId !== expected.responseSetId) {
    addIssue(issues, 'response_set_mismatch', 'vector.responseSetId', 'Vector belongs to a different assessment attempt.');
  }
  if (questionBankVersion && questionBankVersion !== expected.questionBankVersion) {
    addIssue(issues, 'question_bank_version_mismatch', 'vector.questionBankVersion', 'Question bank version does not match the expected version.');
  }
  if (scoringKeyVersion && scoringKeyVersion !== expected.scoringKeyVersion) {
    addIssue(issues, 'scoring_key_version_mismatch', 'vector.scoringKeyVersion', 'Scoring key version does not match the expected version.');
  }
  if (engineVersion && engineVersion !== expected.engineVersion) {
    addIssue(issues, 'engine_version_mismatch', 'vector.engineVersion', 'Engine version does not match the expected version.');
  }

  let featureOrder: AssessmentFeature[] | undefined;
  if (!Array.isArray(input.featureOrder)) {
    addIssue(issues, 'invalid_array', 'vector.featureOrder', 'Expected the ordered feature-name array.');
  } else {
    const validNames = input.featureOrder.every(isAssessmentFeature);
    const inCanonicalOrder = input.featureOrder.length === ASSESSMENT_FEATURE_ORDER.length
      && input.featureOrder.every((feature, index) => feature === ASSESSMENT_FEATURE_ORDER[index]);

    if (!validNames) {
      addIssue(issues, 'invalid_feature_name', 'vector.featureOrder', 'Feature names must be from the canonical 27-feature schema.');
    }
    if (input.featureOrder.length !== ASSESSMENT_FEATURE_ORDER.length) {
      addIssue(issues, 'feature_count_mismatch', 'vector.featureOrder', `Expected ${ASSESSMENT_FEATURE_ORDER.length} features.`);
    }
    if (validNames && !inCanonicalOrder) {
      addIssue(issues, 'feature_order_mismatch', 'vector.featureOrder', 'Feature names must match the canonical order exactly, without duplicates.');
    }
    if (validNames && inCanonicalOrder) {
      featureOrder = [...ASSESSMENT_FEATURE_ORDER];
    }
  }

  let values: number[] | undefined;
  if (!Array.isArray(input.values)) {
    addIssue(issues, 'invalid_array', 'vector.values', 'Expected the numeric feature-value array.');
  } else {
    if (input.values.length !== ASSESSMENT_FEATURE_ORDER.length) {
      addIssue(issues, 'feature_count_mismatch', 'vector.values', `Expected ${ASSESSMENT_FEATURE_ORDER.length} values.`);
    }

    values = [];
    input.values.forEach((value, index) => {
      if (typeof value !== 'number' || !Number.isFinite(value) || value < FEATURE_MIN || value > FEATURE_MAX) {
        addIssue(issues, 'invalid_feature_value', `vector.values[${index}]`, `Expected a finite number from ${FEATURE_MIN} to ${FEATURE_MAX}.`);
      } else {
        values?.push(value);
      }
    });
  }

  if (
    issues.length > 0
    || !studentRef
    || !responseSetId
    || !questionBankVersion
    || !scoringKeyVersion
    || !engineVersion
    || !featureOrder
    || !values
    || values.length !== ASSESSMENT_FEATURE_ORDER.length
  ) {
    return { valid: false, issues };
  }

  return {
    valid: true,
    issues: [],
    value: {
      schemaVersion: ASSESSMENT_VECTOR_SCHEMA_VERSION,
      studentRef,
      responseSetId,
      questionBankVersion,
      scoringKeyVersion,
      engineVersion,
      featureOrder,
      values,
    },
  };
}
