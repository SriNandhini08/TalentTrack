import {
  ASSESSMENT_FEATURE_ORDER,
  AssessmentFeature,
  AssessmentFeatureScore,
  AssessmentScoringKeyItem,
  AssessmentScoringKeyStatus,
  Question,
  AssessmentScoreStatus,
  RiasecDimension,
  RiasecScoreProjection,
  RiasecScores,
  TestId,
} from '../types';
import { getRiasecV2QuestionIdentity } from './riasecScoring';
import {
  AssessmentScoringKeyValidationResult,
  requireReadyAssessmentScoringKey,
} from './assessmentScoringKey';

const QUESTION_COUNT = 30;
const RIASEC_OPPORTUNITIES = 20;
const SCORING_KEY_VERSION = 'talenttrack-v2-150-staging-option-a';
const QUESTION_BANK_VERSION = 'talenttrack-v2-150-draft';
const MINIMUM_VALID_ANSWERS: Record<TestId, number> = {
  interest: 24,
  skills: 4,
  personality: 5,
  adaptability: 5,
  'soft-skills': 5,
};

const RIASEC_FEATURES: Record<RiasecDimension, AssessmentFeature> = {
  Realistic: 'interest_realistic',
  Investigative: 'interest_investigative',
  Artistic: 'interest_artistic',
  Social: 'interest_social',
  Enterprising: 'interest_enterprising',
  Conventional: 'interest_conventional',
};

const RIASEC_DIMENSIONS = Object.keys(RIASEC_FEATURES) as RiasecDimension[];

export interface AssessmentScoringResult {
  riasecRawScores: RiasecScores;
  riasecScores: Partial<Record<RiasecDimension, number>>;
  riasecAnsweredCount: number;
  riasecUnansweredCount: number;
  riasecInvalidCount: number;
  riasecTopDimensions: RiasecDimension[];
  featureScores: Record<AssessmentFeature, AssessmentFeatureScore>;
  scoringKeyStatus: AssessmentScoringKeyStatus;
  scoringKeyVersion: string;
  questionBankVersion: string;
}

export function rankRiasecDimensions(scores: RiasecScores): RiasecDimension[] {
  return RIASEC_DIMENSIONS
    .map(dimension => ({ dimension, score: scores[dimension] }))
    .sort((left, right) =>
      right.score - left.score
      || RIASEC_DIMENSIONS.indexOf(left.dimension) - RIASEC_DIMENSIONS.indexOf(right.dimension),
    )
    .slice(0, 3)
    .map(item => item.dimension);
}

export type AssessmentScoringErrorCode =
  | 'invalid_answers'
  | 'missing_answer_array'
  | 'too_many_answers'
  | 'insufficient_interest_answers'
  | 'missing_scoring_item';

export class AssessmentScoringError extends Error {
  constructor(
    public readonly code: AssessmentScoringErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'AssessmentScoringError';
  }
}

interface FeatureAccumulator {
  answeredCount: number;
  unansweredCount: number;
  invalidCount: number;
  rawScore: number;
  floor: number;
  ceiling: number;
}

type ResponseState =
  | { kind: 'answered'; optionIndex: number; likertValue?: number }
  | { kind: 'unanswered' }
  | { kind: 'invalid' };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function scoredFeatures(item: AssessmentScoringKeyItem): readonly AssessmentFeature[] {
  if (item.status === 'blocked') return [];
  if (item.method === 'correct_option' || item.method === 'likert') return [item.targetFeature];
  return item.scoredFeatures;
}

function optionContribution(
  item: AssessmentScoringKeyItem,
  optionIndex: number,
  feature: AssessmentFeature,
): number {
  if (item.status !== 'scored' || item.method !== 'option_contributions') {
    throw new AssessmentScoringError('missing_scoring_item', 'The scoring key does not define option contributions for a response.');
  }
  const featureIndex = item.scoredFeatures.indexOf(feature);
  const option = item.optionScores.find(candidate => candidate.optionIndex === optionIndex);
  if (featureIndex < 0 || !option || option.values[featureIndex] === undefined) {
    throw new AssessmentScoringError('missing_scoring_item', 'The scoring key is missing a feature or option contribution.');
  }
  return option.values[featureIndex];
}

function createFeatureScores(
  accumulators: Record<AssessmentFeature, FeatureAccumulator>,
  minimums: Record<AssessmentFeature, number>,
  riaScoreable: boolean,
): Record<AssessmentFeature, AssessmentFeatureScore> {
  return Object.fromEntries(ASSESSMENT_FEATURE_ORDER.map(feature => {
    const accumulator = accumulators[feature];
    const minimumValidAnswers = minimums[feature];
    const enoughAnswers = feature.startsWith('interest_')
      ? riaScoreable && accumulator.answeredCount > 0
      : accumulator.answeredCount >= minimumValidAnswers;
    let score: number | null = null;

    if (enoughAnswers) {
      if (feature.startsWith('interest_')) {
        score = (accumulator.rawScore / RIASEC_OPPORTUNITIES) * 100;
      } else if (feature.startsWith('aptitude_')) {
        score = (accumulator.rawScore / accumulator.answeredCount) * 100;
      } else if (feature.startsWith('personality_')) {
        score = ((accumulator.rawScore - accumulator.answeredCount) / (accumulator.answeredCount * 4)) * 100;
      } else if (accumulator.ceiling > accumulator.floor) {
        score = ((accumulator.rawScore - accumulator.floor) / (accumulator.ceiling - accumulator.floor)) * 100;
      }
    }

    const scoreStatus: AssessmentScoreStatus = score === null ? 'unavailable' : 'measured';
    return [feature, {
      score: score === null ? null : Math.round(score * 100) / 100,
      scoreStatus,
      ...(feature.startsWith('interest_') ? {
        rawValue: accumulator.rawScore,
        rawValueStatus: riaScoreable ? 'measured' as const : 'unavailable' as const,
      } : {}),
      answeredCount: accumulator.answeredCount,
      unansweredCount: accumulator.unansweredCount,
      invalidCount: accumulator.invalidCount,
    }];
  })) as Record<AssessmentFeature, AssessmentFeatureScore>;
}

function getRiasecResponseStates(input: unknown, questions: readonly Question[]): ResponseState[] {
  if (!Array.isArray(input)) {
    throw new AssessmentScoringError('missing_answer_array', 'RIASEC responses must be an array.');
  }
  if (input.length > questions.length) {
    throw new AssessmentScoringError('too_many_answers', `RIASEC accepts at most ${questions.length} responses.`);
  }

  const questionIdToNumber = new Map<string, number>();
  const identities = new Map<number, ReturnType<typeof getRiasecV2QuestionIdentity>>();
  for (const question of questions) {
    const identity = getRiasecV2QuestionIdentity(question.id);
    identities.set(question.id, identity);
    questionIdToNumber.set(identity.questionId, question.id);
  }

  const states = new Map<number, ResponseState>();
  const duplicates = new Set<number>();
  input.forEach((response, index) => {
    const fallbackQuestionNumber = index + 1;
    if (response === null || response === undefined || response === '') {
      if (!states.has(fallbackQuestionNumber)) states.set(fallbackQuestionNumber, { kind: 'unanswered' });
      return;
    }
    if (!isRecord(response)) {
      states.set(fallbackQuestionNumber, { kind: 'invalid' });
      return;
    }

    const declaredQuestionId = response.questionId;
    const declaredQuestionNumber = typeof declaredQuestionId === 'string'
      ? questionIdToNumber.get(declaredQuestionId)
      : undefined;
    if (declaredQuestionNumber === undefined) {
      states.set(fallbackQuestionNumber, { kind: 'invalid' });
      return;
    }

    const questionNumber = declaredQuestionNumber;
    if (!identities.has(questionNumber)) {
      states.set(fallbackQuestionNumber, { kind: 'invalid' });
      return;
    }
    if (states.has(questionNumber) || duplicates.has(questionNumber)) {
      duplicates.add(questionNumber);
      states.set(questionNumber, { kind: 'invalid' });
      return;
    }

    const optionId = response.optionId;
    if (optionId === null || optionId === undefined || optionId === '') {
      states.set(questionNumber, { kind: 'unanswered' });
      return;
    }
    if (
      Object.keys(response).length !== 2
      || typeof optionId !== 'string'
    ) {
      states.set(questionNumber, { kind: 'invalid' });
      return;
    }

    const optionIndex = identities.get(questionNumber)?.optionIds.indexOf(optionId) ?? -1;
    states.set(questionNumber, optionIndex >= 0
      ? { kind: 'answered', optionIndex }
      : { kind: 'invalid' });
  });

  return questions.map(question => states.get(question.id) || { kind: 'unanswered' });
}

function getIndexedResponseState(value: unknown, optionCount: number): ResponseState {
  if (value === null || value === undefined || value === '') return { kind: 'unanswered' };
  if (
    typeof value !== 'number'
    || !Number.isInteger(value)
    || value < 0
    || value >= optionCount
  ) {
    return { kind: 'invalid' };
  }
  return { kind: 'answered', optionIndex: value };
}

function getLikertResponseState(value: unknown): ResponseState {
  if (value === null || value === undefined || value === '') return { kind: 'unanswered' };
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 5) {
    return { kind: 'invalid' };
  }
  return { kind: 'answered', optionIndex: value - 1, likertValue: value };
}

function assertAnswersObject(value: unknown): asserts value is Record<TestId, unknown> {
  if (!isRecord(value)) {
    throw new AssessmentScoringError('invalid_answers', 'Assessment answers must be an object.');
  }
}

export function scoreAssessmentAnswers(
  input: unknown,
  questionBank: readonly Question[],
  scoringKeyValidation: AssessmentScoringKeyValidationResult,
): AssessmentScoringResult {
  const scoringKey = requireReadyAssessmentScoringKey(scoringKeyValidation);
  assertAnswersObject(input);
  const questionsByTest = new Map<TestId, Question[]>();
  for (const testId of ['interest', 'skills', 'personality', 'adaptability', 'soft-skills'] as const) {
    questionsByTest.set(testId, questionBank.filter(question => question.testId === testId).sort((a, b) => a.id - b.id));
  }

  const keyItems = new Map(scoringKey.items.map(item => [`${item.testId}:${item.questionId}`, item]));
  const accumulators = {} as Record<AssessmentFeature, FeatureAccumulator>;
  const minimums = {} as Record<AssessmentFeature, number>;
  for (const feature of ASSESSMENT_FEATURE_ORDER) {
    accumulators[feature] = {
      answeredCount: 0,
      unansweredCount: 0,
      invalidCount: 0,
      rawScore: 0,
      floor: 0,
      ceiling: 0,
    };
    minimums[feature] = feature.startsWith('interest_')
      ? MINIMUM_VALID_ANSWERS.interest
      : feature.startsWith('aptitude_')
        ? MINIMUM_VALID_ANSWERS.skills
        : feature.startsWith('personality_')
          ? MINIMUM_VALID_ANSWERS.personality
          : feature.startsWith('adaptability_')
            ? MINIMUM_VALID_ANSWERS.adaptability
            : MINIMUM_VALID_ANSWERS['soft-skills'];
  }

  const interestQuestions = questionsByTest.get('interest') || [];
  const interestStates = getRiasecResponseStates(input.interest, interestQuestions);
  const riasecAnsweredCount = interestStates.filter(state => state.kind === 'answered').length;
  const riasecInvalidCount = interestStates.filter(state => state.kind === 'invalid').length;
  const riasecUnansweredCount = interestStates.filter(state => state.kind === 'unanswered').length;
  if (riasecAnsweredCount < MINIMUM_VALID_ANSWERS.interest) {
    throw new AssessmentScoringError(
      'insufficient_interest_answers',
      `At least ${MINIMUM_VALID_ANSWERS.interest} valid RIASEC responses are required; received ${riasecAnsweredCount}.`,
    );
  }

  const riasecRawScores = Object.fromEntries(RIASEC_DIMENSIONS.map(dimension => [
    dimension,
    0,
  ])) as RiasecScores;

  for (const [index, question] of interestQuestions.entries()) {
    const item = keyItems.get(`interest:${question.id}`);
    if (!item) throw new AssessmentScoringError('missing_scoring_item', `Missing scoring item for interest question ${question.id}.`);
    const features = scoredFeatures(item);
    const state = interestStates[index];
    for (const feature of features) {
      const accumulator = accumulators[feature];
      if (state.kind === 'answered') {
        accumulator.answeredCount += 1;
        const contribution = optionContribution(item, state.optionIndex, feature);
        accumulator.rawScore += contribution;
        accumulator.ceiling += 1;
        if (contribution > 0) {
          const dimension = RIASEC_DIMENSIONS.find(candidate => RIASEC_FEATURES[candidate] === feature);
          if (dimension) riasecRawScores[dimension] += contribution;
        }
      } else if (state.kind === 'invalid') {
        accumulator.invalidCount += 1;
      } else {
        accumulator.unansweredCount += 1;
      }
    }
  }

  for (const testId of ['skills', 'personality', 'adaptability', 'soft-skills'] as const) {
    const moduleAnswers = input[testId];
    if (!Array.isArray(moduleAnswers)) {
      throw new AssessmentScoringError('missing_answer_array', `${testId} responses must be an array.`);
    }
    const questions = questionsByTest.get(testId) || [];
    if (moduleAnswers.length > questions.length) {
      throw new AssessmentScoringError('too_many_answers', `${testId} accepts at most ${questions.length} responses.`);
    }

    for (const [index, question] of questions.entries()) {
      const item = keyItems.get(`${testId}:${question.id}`);
      if (!item) throw new AssessmentScoringError('missing_scoring_item', `Missing scoring item for ${testId} question ${question.id}.`);
      const features = scoredFeatures(item);
      const state = testId === 'personality'
        ? getLikertResponseState(moduleAnswers[index])
        : getIndexedResponseState(moduleAnswers[index], question.options.length);

      for (const feature of features) {
        const accumulator = accumulators[feature];
        if (state.kind === 'invalid') {
          accumulator.invalidCount += 1;
          continue;
        }
        if (state.kind === 'unanswered' || item.status === 'blocked') {
          accumulator.unansweredCount += 1;
          continue;
        }

        accumulator.answeredCount += 1;
        if (item.status !== 'scored') continue;

        if (item.method === 'correct_option') {
          accumulator.rawScore += state.optionIndex === item.correctOptionIndex ? 1 : 0;
        } else if (item.method === 'likert') {
          const score = state.likertValue === undefined
            ? item.optionValues[state.optionIndex]
            : item.optionValues[0] === 1
              ? 6 - state.likertValue
              : state.likertValue;
          accumulator.rawScore += score;
          accumulator.floor += 1;
          accumulator.ceiling += 5;
        } else {
          const selectedScore = Math.round(optionContribution(item, state.optionIndex, feature) * 3);
          const values = item.optionScores.map(option =>
            Math.round(option.values[item.scoredFeatures.indexOf(feature)] * 3),
          );
          accumulator.rawScore += selectedScore;
          accumulator.floor += Math.min(...values);
          accumulator.ceiling += Math.max(...values);
        }
      }
    }
  }

  const riaScoreable = riasecAnsweredCount === QUESTION_COUNT
    && riasecInvalidCount === 0
    && riasecUnansweredCount === 0;
  const featureScores = createFeatureScores(accumulators, minimums, riaScoreable);
  const riasecScores: RiasecScoreProjection = {};
  for (const dimension of RIASEC_DIMENSIONS) {
    const score = featureScores[RIASEC_FEATURES[dimension]].score;
    if (score !== null) riasecScores[dimension] = score;
  }
  const hasCompleteRiasecScores = RIASEC_DIMENSIONS.every(dimension =>
    typeof riasecScores[dimension] === 'number',
  );
  const riasecTopDimensions = hasCompleteRiasecScores
    ? rankRiasecDimensions(riasecScores as RiasecScores)
    : [];

  return {
    riasecRawScores,
    riasecScores,
    riasecAnsweredCount,
    riasecUnansweredCount,
    riasecInvalidCount,
    riasecTopDimensions,
    featureScores,
    scoringKeyStatus: scoringKey.status,
    scoringKeyVersion: scoringKey.keyVersion,
    questionBankVersion: scoringKey.questionBankVersion,
  };
}

export const ASSESSMENT_SCORING_KEY_EXPECTATION = {
  keyVersion: SCORING_KEY_VERSION,
  questionBankVersion: QUESTION_BANK_VERSION,
};
