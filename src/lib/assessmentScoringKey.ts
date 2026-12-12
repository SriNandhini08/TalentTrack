import {
  ASSESSMENT_FEATURE_ORDER,
  ASSESSMENT_SCORING_KEY_SCHEMA_VERSION,
  ASSESSMENT_TEST_IDS,
  ASSESSMENT_VECTOR_SCHEMA_VERSION,
  AssessmentFeature,
  AssessmentScoringKey,
  AssessmentScoringKeyItem,
  TestId,
} from '../types';
import {
  AssessmentQuestionBankEntry,
  AssessmentValidationIssue,
  AssessmentValidationResult,
  validateAssessmentQuestionBank,
} from './assessmentFeatureSchema';

const KEY_FIELDS = [
  'schemaVersion',
  'keyVersion',
  'questionBankVersion',
  'featureSchemaVersion',
  'status',
  'review',
  'items',
];

const ITEM_FIELDS = ['testId', 'questionId', 'category', 'optionCount', 'status'];
const MAX_NORMALIZED_CONTRIBUTION = 1;
const LIKERT_MIN = 1;
const LIKERT_MAX = 5;

const FEATURES_BY_MODULE: Record<TestId, readonly AssessmentFeature[]> = {
  interest: [
    'interest_realistic',
    'interest_investigative',
    'interest_artistic',
    'interest_social',
    'interest_enterprising',
    'interest_conventional',
  ],
  skills: [
    'aptitude_logical',
    'aptitude_numerical',
    'aptitude_verbal',
    'aptitude_spatial',
    'aptitude_mechanical',
    'aptitude_problem_solving',
  ],
  personality: [
    'personality_openness',
    'personality_conscientiousness',
    'personality_extraversion',
    'personality_agreeableness',
    'personality_emotional_stability',
  ],
  adaptability: [
    'adaptability_change',
    'adaptability_learning_agility',
    'adaptability_resilience',
    'adaptability_uncertainty',
    'adaptability_initiative',
  ],
  'soft-skills': [
    'soft_communication',
    'soft_teamwork',
    'soft_decision_making',
    'soft_responsibility',
    'soft_leadership',
  ],
};

const DIRECT_CATEGORY_FEATURES: Partial<Record<TestId, Record<string, AssessmentFeature>>> = {
  skills: {
    Logical: 'aptitude_logical',
    Numerical: 'aptitude_numerical',
    Verbal: 'aptitude_verbal',
    Spatial: 'aptitude_spatial',
    Mechanical: 'aptitude_mechanical',
    'Problem-solving': 'aptitude_problem_solving',
  },
  personality: {
    Openness: 'personality_openness',
    Conscientiousness: 'personality_conscientiousness',
    Extraversion: 'personality_extraversion',
    Agreeableness: 'personality_agreeableness',
    'Emotional stability': 'personality_emotional_stability',
  },
};

export interface AssessmentScoringKeyExpectation {
  keyVersion: string;
  questionBankVersion: string;
}

export interface AssessmentScoringKeyValidation {
  key: AssessmentScoringKey;
  readyForScoring: boolean;
  blockers: string[];
  featureItemCounts: Partial<Record<AssessmentFeature, number>>;
}

export type AssessmentScoringKeyValidationResult =
  AssessmentValidationResult<AssessmentScoringKeyValidation>;

export class AssessmentScoringUnavailableError extends Error {
  readonly code = 'scoring_unavailable';

  constructor() {
    super('Assessment scoring is currently unavailable. Please contact an administrator.');
    this.name = 'AssessmentScoringUnavailableError';
  }
}

export function isAssessmentScoringReady(
  validation: AssessmentScoringKeyValidationResult,
): boolean {
  return validation.valid && validation.value.readyForScoring;
}

export function requireReadyAssessmentScoringKey(
  validation: AssessmentScoringKeyValidationResult,
): AssessmentScoringKey {
  if (!validation.valid || !validation.value.readyForScoring) {
    throw new AssessmentScoringUnavailableError();
  }
  return validation.value.key;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTestId(value: unknown): value is TestId {
  return ASSESSMENT_TEST_IDS.some(testId => testId === value);
}

function isFeature(value: unknown): value is AssessmentFeature {
  return ASSESSMENT_FEATURE_ORDER.some(feature => feature === value);
}

function isNonEmptyStringArray(value: unknown): value is string[] {
  return Array.isArray(value)
    && value.length > 0
    && value.every(item => typeof item === 'string' && item.trim().length > 0);
}

function addIssue(
  issues: AssessmentValidationIssue[],
  code: string,
  path: string,
  message: string,
) {
  issues.push({ code, path, message });
}

function exactFields(
  record: Record<string, unknown>,
  required: readonly string[],
  path: string,
  issues: AssessmentValidationIssue[],
) {
  for (const field of required) {
    if (!Object.prototype.hasOwnProperty.call(record, field)) {
      addIssue(issues, 'missing_field', `${path}.${field}`, 'Required field is missing.');
    }
  }
  for (const field of Object.keys(record)) {
    if (!required.includes(field)) {
      addIssue(issues, 'unexpected_field', `${path}.${field}`, 'Field is not part of this scoring-key schema.');
    }
  }
}

function readNonEmptyString(
  record: Record<string, unknown>,
  field: string,
  path: string,
  issues: AssessmentValidationIssue[],
): string | undefined {
  const value = record[field];
  if (typeof value !== 'string' || value.trim().length === 0) {
    addIssue(issues, 'invalid_string', `${path}.${field}`, 'Expected a non-empty string.');
    return undefined;
  }
  return value;
}

function itemKey(testId: TestId, questionId: number) {
  return `${testId}:${questionId}`;
}

function getQuestionFeature(question: AssessmentQuestionBankEntry) {
  return DIRECT_CATEGORY_FEATURES[question.testId]?.[question.category];
}

function validateReview(
  value: unknown,
  path: string,
  required: boolean,
  issues: AssessmentValidationIssue[],
): AssessmentScoringKey['review'] | undefined {
  if (value === null) {
    if (required) addIssue(issues, 'review_required', path, 'Approved keys require review metadata.');
    return null;
  }
  if (!isRecord(value)) {
    addIssue(issues, 'invalid_review', path, 'Expected review metadata or null.');
    return undefined;
  }

  exactFields(value, ['reviewerRole', 'reviewedAt', 'evidenceRefs'], path, issues);
  const reviewerRole = readNonEmptyString(value, 'reviewerRole', path, issues);
  const reviewedAt = readNonEmptyString(value, 'reviewedAt', path, issues);
  const evidenceRefs = value.evidenceRefs;

  if (reviewedAt && !Number.isFinite(Date.parse(reviewedAt))) {
    addIssue(issues, 'invalid_review_date', `${path}.reviewedAt`, 'Expected a parseable review date.');
  }
  if (!isNonEmptyStringArray(evidenceRefs)) {
    addIssue(issues, 'invalid_review_evidence', `${path}.evidenceRefs`, 'Review evidence references must be a non-empty string array.');
  }

  if (
    !reviewerRole
    || !reviewedAt
    || !Number.isFinite(Date.parse(reviewedAt))
    || !isNonEmptyStringArray(evidenceRefs)
  ) {
    return undefined;
  }

  return {
    reviewerRole,
    reviewedAt,
    evidenceRefs: [...evidenceRefs],
  };
}

function validateItem(
  input: unknown,
  path: string,
  question: AssessmentQuestionBankEntry | undefined,
  featureItemCounts: Partial<Record<AssessmentFeature, number>>,
  blockers: string[],
  issues: AssessmentValidationIssue[],
): AssessmentScoringKeyItem | undefined {
  if (!isRecord(input)) {
    addIssue(issues, 'invalid_item_key', path, 'Expected a scoring-key item object.');
    return undefined;
  }

  const testId = input.testId;
  const questionId = input.questionId;
  if (!isTestId(testId)) {
    addIssue(issues, 'invalid_item_key', `${path}.testId`, 'Unknown assessment module.');
    return undefined;
  }
  if (typeof questionId !== 'number' || !Number.isInteger(questionId) || questionId < 1) {
    addIssue(issues, 'invalid_item_key', `${path}.questionId`, 'Expected a positive integer question ID.');
    return undefined;
  }
  if (!question) {
    addIssue(issues, 'unknown_item_key', path, 'Scoring key references an item outside the question bank.');
    return undefined;
  }

  const category = readNonEmptyString(input, 'category', path, issues);
  const optionCount = input.optionCount;
  const status = input.status;

  if (category !== question.category) {
    addIssue(issues, 'category_mismatch', `${path}.category`, 'Scoring-key category does not match the question bank.');
  }
  if (optionCount !== question.optionCount) {
    addIssue(issues, 'option_count_mismatch', `${path}.optionCount`, 'Scoring-key option count does not match the question bank.');
  }

  if (status === 'blocked') {
    exactFields(input, [...ITEM_FIELDS, 'blockedReason'], path, issues);
    const blockedReason = readNonEmptyString(input, 'blockedReason', path, issues);
    blockers.push(`${testId}/${questionId} is blocked${blockedReason ? `: ${blockedReason}` : '.'}`);
    if (!category || !blockedReason || optionCount !== question.optionCount || category !== question.category) return undefined;
    return { testId, questionId, category, optionCount, status, blockedReason };
  }

  if (status !== 'scored') {
    addIssue(issues, 'invalid_item_status', `${path}.status`, 'Expected scored or blocked.');
    return undefined;
  }

  const method = input.method;
  const scoredFields = [...ITEM_FIELDS, 'method', 'rationale', 'evidenceRefs'];
  const rationale = readNonEmptyString(input, 'rationale', path, issues);
  const evidenceRefs = input.evidenceRefs;
  if (!isNonEmptyStringArray(evidenceRefs)) {
    addIssue(issues, 'invalid_item_evidence', `${path}.evidenceRefs`, 'Scored items require non-empty evidence references.');
  }

  if (
    !category
    || !rationale
    || optionCount !== question.optionCount
    || !isNonEmptyStringArray(evidenceRefs)
  ) return undefined;

  const cleanEvidenceRefs = [...evidenceRefs];

  if (method === 'correct_option') {
    exactFields(input, [...scoredFields, 'targetFeature', 'correctOptionIndex'], path, issues);
    const targetFeature = input.targetFeature;
    const correctOptionIndex = input.correctOptionIndex;
    const categoryFeature = getQuestionFeature(question);

    if (testId !== 'skills' || categoryFeature === undefined) {
      addIssue(issues, 'method_not_allowed', `${path}.method`, 'Correct-option scoring is only valid for aptitude items with a known category mapping.');
    }
    if (!isFeature(targetFeature) || targetFeature !== categoryFeature) {
      addIssue(issues, 'feature_category_mismatch', `${path}.targetFeature`, 'Aptitude feature must match the item category.');
    }
    if (
      typeof correctOptionIndex !== 'number'
      || !Number.isInteger(correctOptionIndex)
      || correctOptionIndex < 0
      || correctOptionIndex >= question.optionCount
    ) {
      addIssue(issues, 'correct_option_out_of_range', `${path}.correctOptionIndex`, 'Correct option index is outside the question’s option range.');
    }

    if (
      testId !== 'skills'
      || !isFeature(targetFeature)
      || targetFeature !== categoryFeature
      || typeof correctOptionIndex !== 'number'
      || !Number.isInteger(correctOptionIndex)
      || correctOptionIndex < 0
      || correctOptionIndex >= question.optionCount
    ) {
      return undefined;
    }

    featureItemCounts[targetFeature] = (featureItemCounts[targetFeature] || 0) + 1;
    return {
      testId,
      questionId,
      category,
      optionCount,
      status,
      rationale,
      evidenceRefs: cleanEvidenceRefs,
      method,
      targetFeature,
      correctOptionIndex,
    };
  }

  if (method === 'likert') {
    exactFields(input, [...scoredFields, 'targetFeature', 'optionValues'], path, issues);
    const targetFeature = input.targetFeature;
    const optionValues = input.optionValues;
    const categoryFeature = getQuestionFeature(question);
    let valuesAreValid = Array.isArray(optionValues) && optionValues.length === question.optionCount;

    if (testId !== 'personality' || categoryFeature === undefined) {
      addIssue(issues, 'method_not_allowed', `${path}.method`, 'Likert scoring is only valid for personality items with a known category mapping.');
    }
    if (!isFeature(targetFeature) || targetFeature !== categoryFeature) {
      addIssue(issues, 'feature_category_mismatch', `${path}.targetFeature`, 'Personality feature must match the item category.');
    }
    if (!Array.isArray(optionValues) || optionValues.length !== question.optionCount) {
      addIssue(issues, 'option_values_mismatch', `${path}.optionValues`, 'Every response option must have one Likert score.');
      valuesAreValid = false;
    } else {
      for (let index = 0; index < optionValues.length; index += 1) {
        const score = optionValues[index];
        if (typeof score !== 'number' || !Number.isFinite(score) || score < LIKERT_MIN || score > LIKERT_MAX) {
          addIssue(issues, 'invalid_likert_score', `${path}.optionValues[${index}]`, `Expected a finite value from ${LIKERT_MIN} to ${LIKERT_MAX}.`);
          valuesAreValid = false;
        }
      }

      const increasing = optionValues.every((score, index) => index === 0 || score > optionValues[index - 1]);
      const decreasing = optionValues.every((score, index) => index === 0 || score < optionValues[index - 1]);
      if (!increasing && !decreasing) {
        addIssue(issues, 'non_monotonic_likert', `${path}.optionValues`, 'Likert option scores must be strictly monotonic.');
        valuesAreValid = false;
      }
    }

    if (
      testId !== 'personality'
      || !isFeature(targetFeature)
      || targetFeature !== categoryFeature
      || !valuesAreValid
      || !Array.isArray(optionValues)
    ) {
      return undefined;
    }

    featureItemCounts[targetFeature] = (featureItemCounts[targetFeature] || 0) + 1;
    return {
      testId,
      questionId,
      category,
      optionCount,
      status,
      rationale,
      evidenceRefs: cleanEvidenceRefs,
      method,
      targetFeature,
      optionValues: [...optionValues],
    };
  }

  if (method === 'option_contributions') {
    exactFields(input, [...scoredFields, 'scoredFeatures', 'optionScores'], path, issues);
    const scoredFeaturesValue = input.scoredFeatures;
    const optionScoresValue = input.optionScores;

    if (!['interest', 'adaptability', 'soft-skills'].includes(testId)) {
      addIssue(issues, 'method_not_allowed', `${path}.method`, 'Option contributions are only valid for interest, adaptability, and soft-skill items.');
    }
    if (!Array.isArray(scoredFeaturesValue) || scoredFeaturesValue.length === 0) {
      addIssue(issues, 'invalid_scored_features', `${path}.scoredFeatures`, 'Declare at least one feature scored by this item.');
    }

    const scoredFeatures: AssessmentFeature[] = [];
    if (Array.isArray(scoredFeaturesValue)) {
      scoredFeaturesValue.forEach((feature, index) => {
        if (!isFeature(feature) || !FEATURES_BY_MODULE[testId].includes(feature)) {
          addIssue(issues, 'invalid_scored_feature', `${path}.scoredFeatures[${index}]`, 'Feature is not valid for this assessment module.');
        } else if (scoredFeatures.includes(feature)) {
          addIssue(issues, 'duplicate_scored_feature', `${path}.scoredFeatures[${index}]`, 'Feature may appear only once per item.');
        } else {
          scoredFeatures.push(feature);
        }
      });
    }

    const optionScores: { optionIndex: number; values: number[] }[] = [];
    const seenOptionIndexes = new Set<number>();
    if (!Array.isArray(optionScoresValue) || optionScoresValue.length !== question.optionCount) {
      addIssue(issues, 'option_score_count_mismatch', `${path}.optionScores`, 'Every answer option must have a contribution entry.');
    } else {
      optionScoresValue.forEach((rawOption, optionNumber) => {
        const optionPath = `${path}.optionScores[${optionNumber}]`;
        if (!isRecord(rawOption)) {
          addIssue(issues, 'invalid_option_score', optionPath, 'Expected an option contribution object.');
          return;
        }
        exactFields(rawOption, ['optionIndex', 'values'], optionPath, issues);
        const optionIndex = rawOption.optionIndex;
        const valuesValue = rawOption.values;
        if (
          typeof optionIndex !== 'number'
          || !Number.isInteger(optionIndex)
          || optionIndex < 0
          || optionIndex >= question.optionCount
        ) {
          addIssue(issues, 'option_index_out_of_range', `${optionPath}.optionIndex`, 'Option index is outside the question’s option range.');
          return;
        }
        if (seenOptionIndexes.has(optionIndex)) {
          addIssue(issues, 'duplicate_option_score', `${optionPath}.optionIndex`, 'Option index has more than one contribution entry.');
          return;
        }
        seenOptionIndexes.add(optionIndex);

        if (!Array.isArray(valuesValue) || valuesValue.length !== scoredFeatures.length) {
          addIssue(issues, 'contribution_count_mismatch', `${optionPath}.values`, 'Contribution count must match the declared feature list.');
          return;
        }

        const values: number[] = [];
        valuesValue.forEach((score, scoreIndex) => {
          if (
            typeof score !== 'number'
            || !Number.isFinite(score)
            || score < 0
            || score > MAX_NORMALIZED_CONTRIBUTION
          ) {
            addIssue(issues, 'invalid_contribution', `${optionPath}.values[${scoreIndex}]`, `Expected a finite normalized contribution from 0 to ${MAX_NORMALIZED_CONTRIBUTION}.`);
          } else {
            values.push(score);
          }
        });

        if (values.length === scoredFeatures.length) optionScores.push({ optionIndex, values });
      });
    }

    if (seenOptionIndexes.size !== question.optionCount) {
      addIssue(issues, 'option_coverage_mismatch', `${path}.optionScores`, 'Each valid option index must appear exactly once.');
    }

    if (
      !['interest', 'adaptability', 'soft-skills'].includes(testId)
      || scoredFeatures.length === 0
      || !Array.isArray(optionScoresValue)
      || optionScores.length !== question.optionCount
      || seenOptionIndexes.size !== question.optionCount
    ) {
      return undefined;
    }

    for (const feature of scoredFeatures) {
      featureItemCounts[feature] = (featureItemCounts[feature] || 0) + 1;
    }

    optionScores.sort((left, right) => left.optionIndex - right.optionIndex);
    return {
      testId,
      questionId,
      category,
      optionCount,
      status,
      rationale,
      evidenceRefs: cleanEvidenceRefs,
      method,
      scoredFeatures,
      optionScores,
    };
  }

  addIssue(issues, 'unknown_scoring_method', `${path}.method`, 'Unknown scoring method.');
  return undefined;
}

export function validateAssessmentScoringKey(
  input: unknown,
  questionBank: unknown,
  expected: AssessmentScoringKeyExpectation,
): AssessmentValidationResult<AssessmentScoringKeyValidation> {
  const bankResult = validateAssessmentQuestionBank(questionBank);
  if (!bankResult.valid) return { valid: false, issues: bankResult.issues };

  const issues: AssessmentValidationIssue[] = [];
  if (!isRecord(input)) {
    addIssue(issues, 'invalid_object', 'scoringKey', 'Expected a scoring-key object.');
    return { valid: false, issues };
  }

  exactFields(input, KEY_FIELDS, 'scoringKey', issues);
  const keyVersion = readNonEmptyString(input, 'keyVersion', 'scoringKey', issues);
  const questionBankVersion = readNonEmptyString(input, 'questionBankVersion', 'scoringKey', issues);
  const status = input.status;

  if (input.schemaVersion !== ASSESSMENT_SCORING_KEY_SCHEMA_VERSION) {
    addIssue(issues, 'schema_version_mismatch', 'scoringKey.schemaVersion', 'Unsupported scoring-key schema version.');
  }
  if (input.featureSchemaVersion !== ASSESSMENT_VECTOR_SCHEMA_VERSION) {
    addIssue(issues, 'feature_schema_version_mismatch', 'scoringKey.featureSchemaVersion', 'Scoring key targets a different feature schema.');
  }
  if (keyVersion && keyVersion !== expected.keyVersion) {
    addIssue(issues, 'key_version_mismatch', 'scoringKey.keyVersion', 'Scoring-key version does not match the expected version.');
  }
  if (questionBankVersion && questionBankVersion !== expected.questionBankVersion) {
    addIssue(issues, 'question_bank_version_mismatch', 'scoringKey.questionBankVersion', 'Question-bank version does not match the expected version.');
  }
  if (status !== 'draft' && status !== 'provisional' && status !== 'approved') {
    addIssue(issues, 'invalid_key_status', 'scoringKey.status', 'Expected draft, provisional, or approved.');
  }

  const review = validateReview(input.review, 'scoringKey.review', status === 'approved', issues);
  const rawItems = input.items;
  if (!Array.isArray(rawItems)) {
    addIssue(issues, 'invalid_array', 'scoringKey.items', 'Expected a scoring-key item array.');
    return { valid: false, issues };
  }

  const questions = bankResult.value;
  const questionsByKey = new Map(questions.map(question => [itemKey(question.testId, question.questionId), question]));
  const parsedItems = new Map<string, AssessmentScoringKeyItem>();
  const featureItemCounts: Partial<Record<AssessmentFeature, number>> = {};
  const blockers: string[] = [];

  rawItems.forEach((rawItem, index) => {
    const path = `scoringKey.items[${index}]`;
    if (!isRecord(rawItem) || !isTestId(rawItem.testId) || typeof rawItem.questionId !== 'number' || !Number.isInteger(rawItem.questionId)) {
      validateItem(rawItem, path, undefined, featureItemCounts, blockers, issues);
      return;
    }

    const key = itemKey(rawItem.testId, rawItem.questionId);
    if (parsedItems.has(key)) {
      addIssue(issues, 'duplicate_item_key', path, 'Question has more than one scoring-key entry.');
      return;
    }

    const validatedItem = validateItem(
      rawItem,
      path,
      questionsByKey.get(key),
      featureItemCounts,
      blockers,
      issues,
    );
    if (validatedItem) parsedItems.set(key, validatedItem);
  });

  for (const question of questions) {
    const key = itemKey(question.testId, question.questionId);
    if (!parsedItems.has(key)) {
      addIssue(issues, 'missing_item_key', `scoringKey.items.${key}`, 'Every question must have one scored or explicitly blocked key entry.');
    }
  }

  for (const feature of ASSESSMENT_FEATURE_ORDER) {
    if (!featureItemCounts[feature]) blockers.push(`${feature} has no mapped items.`);
  }

  if (status !== 'approved') blockers.unshift(`Key status is ${String(status)}; approval is required.`);
  if (status === 'approved' && !review) blockers.push('Approved key has no valid review record.');

  if (
    issues.length > 0
    || !keyVersion
    || !questionBankVersion
    || (status !== 'draft' && status !== 'provisional' && status !== 'approved')
    || review === undefined
  ) {
    return { valid: false, issues };
  }

  const canonicalItems = questions
    .map(question => parsedItems.get(itemKey(question.testId, question.questionId)))
    .filter((item): item is AssessmentScoringKeyItem => item !== undefined);
  const key: AssessmentScoringKey = {
    schemaVersion: ASSESSMENT_SCORING_KEY_SCHEMA_VERSION,
    keyVersion,
    questionBankVersion,
    featureSchemaVersion: ASSESSMENT_VECTOR_SCHEMA_VERSION,
    status,
    review,
    items: canonicalItems,
  };

  return {
    valid: true,
    issues: [],
    value: {
      key,
      readyForScoring: blockers.length === 0,
      blockers,
      featureItemCounts,
    },
  };
}
