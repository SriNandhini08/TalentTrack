import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'csv-parse/sync';
import {
  AssessmentFeature,
  AssessmentScoringKey,
  Question,
  TestId,
} from '../src/types';
import {
  AssessmentScoringError,
  ASSESSMENT_SCORING_KEY_EXPECTATION,
  rankRiasecDimensions,
  scoreAssessmentAnswers,
} from '../src/lib/assessmentScoring';
import { getRiasecV2QuestionIdentity } from '../src/lib/riasecScoring';
import { validateAssessmentScoringKey } from '../src/lib/assessmentScoringKey';
import { getCareerRecommendations } from '../src/lib/careerRecommendations';

const questionRows = parse(
  readFileSync(new URL('../data/questions.csv', import.meta.url)),
  { columns: true, skip_empty_lines: true },
) as Record<string, string>[];

const questionBank: Question[] = questionRows.map(row => ({
  id: Number(row.id),
  testId: row.testId as TestId,
  text: row.text,
  options: row.options.split(';'),
  category: row.category,
}));

const rawScoringKey: unknown = JSON.parse(
  readFileSync(new URL('../data/scoring-key-v2.json', import.meta.url), 'utf8'),
);
const draftScoringKey = {
  ...(rawScoringKey as Record<string, unknown>),
  status: 'draft',
};
const draftScoringKeyValidation = validateAssessmentScoringKey(
  draftScoringKey,
  questionBank,
  ASSESSMENT_SCORING_KEY_EXPECTATION,
);
if (!draftScoringKeyValidation.valid) {
  throw new Error(draftScoringKeyValidation.issues.map(issue => issue.message).join('; '));
}
const approvedTestKey = {
  ...(rawScoringKey as Record<string, unknown>),
  status: 'approved',
  review: {
    reviewerRole: 'Synthetic test fixture',
    reviewedAt: '2026-01-01T00:00:00.000Z',
    evidenceRefs: ['synthetic-test-fixture'],
  },
};
const scoringKeyValidation = validateAssessmentScoringKey(
  approvedTestKey,
  questionBank,
  ASSESSMENT_SCORING_KEY_EXPECTATION,
);
if (!scoringKeyValidation.valid || !scoringKeyValidation.value.readyForScoring) {
  throw new Error('Synthetic approved scoring-key fixture must be ready for scoring.');
}
const scoringKey: AssessmentScoringKey = scoringKeyValidation.value.key;

function getFeatureItems(feature: AssessmentFeature) {
  return scoringKey.items.filter(item => item.status === 'scored' && (
    item.method === 'correct_option' || item.method === 'likert'
      ? item.targetFeature === feature
      : item.scoredFeatures.includes(feature)
  ));
}

function makeCompleteAnswers() {
  const skills: unknown[] = Array.from({ length: 30 }, () => 0);
  for (const item of scoringKey.items) {
    if (item.status === 'scored' && item.testId === 'skills' && item.method === 'correct_option') {
      skills[item.questionId - 1] = item.correctOptionIndex;
    }
  }
  const adaptability: unknown[] = Array.from({ length: 30 }, () => 0);
  const softSkills: unknown[] = Array.from({ length: 30 }, () => 0);
  for (const item of scoringKey.items) {
    if (item.status !== 'scored' || item.method !== 'option_contributions') continue;
    const maxOption = item.optionScores.reduce((best, option) =>
      option.values[0] > best.values[0] ? option : best,
    item.optionScores[0]);
    if (item.testId === 'adaptability') adaptability[item.questionId - 1] = maxOption.optionIndex;
    if (item.testId === 'soft-skills') softSkills[item.questionId - 1] = maxOption.optionIndex;
  }

  const personality: unknown[] = Array.from({ length: 30 }, () => 3);
  return {
    interest: Array.from({ length: 30 }, (_, index) => {
      const identity = getRiasecV2QuestionIdentity(index + 1);
      return { questionId: identity.questionId, optionId: identity.optionIds[0] };
    }),
    skills,
    personality,
    adaptability,
    'soft-skills': softSkills,
  };
}

function makeInterestContributionAnswers(feature: AssessmentFeature, contribution: number) {
  const answers = makeCompleteAnswers();
  for (const item of scoringKey.items) {
    if (
      item.testId !== 'interest'
      || item.status !== 'scored'
      || item.method !== 'option_contributions'
    ) continue;
    const featureIndex = item.scoredFeatures.indexOf(feature);
    if (featureIndex < 0) continue;
    const option = item.optionScores.find(candidate => candidate.values[featureIndex] === contribution);
    if (!option) throw new Error(`Missing synthetic contribution ${contribution} for ${feature}.`);
    const identity = getRiasecV2QuestionIdentity(item.questionId);
    answers.interest[item.questionId - 1] = {
      questionId: identity.questionId,
      optionId: identity.optionIds[option.optionIndex],
    };
  }
  return answers;
}

test('V2 workbook scoring key validates as draft and covers all question items', () => {
  assert.equal(draftScoringKeyValidation.valid, true);
  if (!draftScoringKeyValidation.valid) return;
  assert.equal(draftScoringKeyValidation.value.key.status, 'draft');
  assert.equal(draftScoringKeyValidation.value.key.items.length, 150);
  assert.equal(draftScoringKeyValidation.value.readyForScoring, false);
  assert.match(draftScoringKeyValidation.value.blockers[0], /draft/i);
});

test('Holland top-three ranks normalized scores with deterministic canonical ties', () => {
  const result = scoreAssessmentAnswers(makeCompleteAnswers(), questionBank, scoringKeyValidation);
  assert.deepEqual(result.riasecTopDimensions, [
    'Realistic',
    'Investigative',
    'Artistic',
  ]);

  assert.deepEqual(rankRiasecDimensions({
    Realistic: 80,
    Investigative: 80,
    Artistic: 70,
    Social: 70,
    Enterprising: 70,
    Conventional: 60,
  }), ['Realistic', 'Investigative', 'Artistic']);

  assert.deepEqual(rankRiasecDimensions({
    Realistic: 90,
    Investigative: 85,
    Artistic: 75,
    Social: 75,
    Enterprising: 75,
    Conventional: 50,
  }), ['Realistic', 'Investigative', 'Artistic']);
});

test('scores all 27 workbook dimensions using their module-specific formulas', () => {
  const result = scoreAssessmentAnswers(makeCompleteAnswers(), questionBank, scoringKeyValidation);
  assert.equal(Object.keys(result.featureScores).length, 27);
  assert.equal(result.scoringKeyStatus, 'approved');
  assert.equal(result.riasecAnsweredCount, 30);
  assert.deepEqual(result.riasecRawScores, {
    Realistic: 5,
    Investigative: 5,
    Artistic: 5,
    Social: 5,
    Enterprising: 5,
    Conventional: 5,
  });
  assert.deepEqual(result.riasecScores, {
    Realistic: 25,
    Investigative: 25,
    Artistic: 25,
    Social: 25,
    Enterprising: 25,
    Conventional: 25,
  });
  assert.equal(result.featureScores.interest_realistic.answeredCount, 20);
  assert.equal(result.featureScores.interest_realistic.score, 25);

  for (const feature of [
    'aptitude_logical',
    'aptitude_numerical',
    'aptitude_verbal',
    'aptitude_spatial',
    'aptitude_mechanical',
    'aptitude_problem_solving',
  ] as const) {
    assert.equal(result.featureScores[feature].score, 100);
  }
  for (const feature of [
    'personality_openness',
    'personality_conscientiousness',
    'personality_extraversion',
    'personality_agreeableness',
    'personality_emotional_stability',
  ] as const) {
    assert.equal(result.featureScores[feature].score, 50);
  }
  for (const feature of [
    'adaptability_change',
    'adaptability_learning_agility',
    'adaptability_resilience',
    'adaptability_uncertainty',
    'adaptability_initiative',
    'soft_communication',
    'soft_teamwork',
    'soft_decision_making',
    'soft_responsibility',
    'soft_leadership',
  ] as const) {
    assert.equal(result.featureScores[feature].score, 100);
  }
  assert.equal('overallScore' in result, false);
});

test('RIASEC normalization reaches 100 at twenty mapped opportunities and preserves a measured zero', () => {
  const maximum = scoreAssessmentAnswers(
    makeInterestContributionAnswers('interest_realistic', 1),
    questionBank,
    scoringKeyValidation,
  );
  const zero = scoreAssessmentAnswers(
    makeInterestContributionAnswers('interest_realistic', 0),
    questionBank,
    scoringKeyValidation,
  );

  assert.equal(maximum.featureScores.interest_realistic.answeredCount, 20);
  assert.equal(maximum.featureScores.interest_realistic.score, 100);
  assert.equal(maximum.riasecScores.Realistic, 100);
  assert.equal(zero.featureScores.interest_realistic.score, 0);
  assert.equal(zero.featureScores.interest_realistic.scoreStatus, 'measured');
  assert.equal(zero.riasecScores.Realistic, 0);
});

test('incomplete and invalid RIASEC answers retain counts but cannot produce final scores or recommendations', () => {
  const incompleteAnswers = makeCompleteAnswers();
  incompleteAnswers.interest.pop();
  const incomplete = scoreAssessmentAnswers(incompleteAnswers, questionBank, scoringKeyValidation);
  assert.equal(incomplete.riasecAnsweredCount, 29);
  assert.equal(incomplete.riasecUnansweredCount, 1);
  assert.equal(incomplete.riasecInvalidCount, 0);
  assert.deepEqual(incomplete.riasecScores, {});
  assert.deepEqual(incomplete.riasecTopDimensions, []);
  assert.ok(Object.entries(incomplete.featureScores)
    .filter(([feature]) => feature.startsWith('interest_'))
    .every(([, score]) => score.score === null && score.scoreStatus === 'unavailable'));
  assert.equal(getCareerRecommendations(incomplete.featureScores).recommendations.length, 0);

  const invalidAnswers = makeCompleteAnswers();
  invalidAnswers.interest[0] = {
    ...invalidAnswers.interest[0],
    optionId: 'invalid-option-id',
  };
  const invalid = scoreAssessmentAnswers(invalidAnswers, questionBank, scoringKeyValidation);
  assert.equal(invalid.riasecAnsweredCount, 29);
  assert.equal(invalid.riasecUnansweredCount, 0);
  assert.equal(invalid.riasecInvalidCount, 1);
  assert.deepEqual(invalid.riasecScores, {});
  assert.deepEqual(invalid.riasecTopDimensions, []);
  assert.equal(getCareerRecommendations(invalid.featureScores).recommendations.length, 0);
});

test('RIASEC response state validates question identity before classifying blank options', () => {
  const cases: Array<{
    label: string;
    response: { questionId: string; optionId?: string };
    expected: 'answered' | 'unanswered' | 'invalid';
  }> = [
    {
      label: 'unknown question with blank option',
      response: { questionId: 'RIA999', optionId: '' },
      expected: 'invalid',
    },
    {
      label: 'unknown question with nonblank option',
      response: { questionId: 'RIA999', optionId: 'RIA999_A' },
      expected: 'invalid',
    },
    {
      label: 'unknown question with missing option',
      response: { questionId: 'RIA999' },
      expected: 'invalid',
    },
    {
      label: 'recognized question with blank option',
      response: { questionId: 'RIA001', optionId: '' },
      expected: 'unanswered',
    },
    {
      label: 'recognized question with valid option',
      response: { questionId: 'RIA001', optionId: 'RIA001_A' },
      expected: 'answered',
    },
    {
      label: 'recognized question with invalid option',
      response: { questionId: 'RIA001', optionId: 'not-a-valid-option' },
      expected: 'invalid',
    },
  ];

  for (const { label, response, expected } of cases) {
    const answers = makeCompleteAnswers();
    const interest = [response, ...answers.interest.slice(1)];
    const result = scoreAssessmentAnswers(
      { ...answers, interest },
      questionBank,
      scoringKeyValidation,
    );
    const counts = {
      answered: result.riasecAnsweredCount,
      unanswered: result.riasecUnansweredCount,
      invalid: result.riasecInvalidCount,
    };

    assert.deepEqual(
      counts,
      expected === 'answered'
        ? { answered: 30, unanswered: 0, invalid: 0 }
        : expected === 'unanswered'
          ? { answered: 29, unanswered: 1, invalid: 0 }
          : { answered: 29, unanswered: 0, invalid: 1 },
      label,
    );
  }
});

test('accepts each canonical personality response value from 1 through 5', () => {
  for (const value of [1, 2, 3, 4, 5]) {
    const answers = makeCompleteAnswers();
    answers.personality[0] = value;

    const result = scoreAssessmentAnswers(answers, questionBank, scoringKeyValidation);
    const openness = result.featureScores.personality_openness;
    assert.equal(openness.answeredCount, 6);
    assert.equal(openness.invalidCount, 0);
    assert.notEqual(openness.score, null);
  }
});

test('excludes invalid aptitude responses and applies the four-answer minimum', () => {
  const answers = makeCompleteAnswers();
  const logicalItems = getFeatureItems('aptitude_logical');
  const logicalQuestionIds = logicalItems.map(item => item.questionId);
  const firstItem = logicalItems[0];
  if (firstItem.status !== 'scored' || firstItem.method !== 'correct_option') {
    throw new Error('Expected a scored aptitude item.');
  }
  answers.skills[firstItem.questionId - 1] = firstItem.correctOptionIndex;
  for (const questionId of logicalQuestionIds.slice(1, 4)) {
    const item = scoringKey.items.find(candidate => candidate.testId === 'skills' && candidate.questionId === questionId);
    if (item?.status !== 'scored' || item.method !== 'correct_option') throw new Error('Missing aptitude key item.');
    answers.skills[questionId - 1] = (item.correctOptionIndex + 1) % item.optionCount;
  }
  answers.skills[logicalQuestionIds[4] - 1] = 9;

  const result = scoreAssessmentAnswers(answers, questionBank, scoringKeyValidation);
  const logicalScore = result.featureScores.aptitude_logical;
  assert.equal(logicalScore.answeredCount, 4);
  assert.equal(logicalScore.invalidCount, 1);
  assert.equal(logicalScore.score, 25);
});

test('reverse-codes personality items before normalizing the dimension score', () => {
  const answers = makeCompleteAnswers();
  for (let questionId = 1; questionId <= 5; questionId++) {
    answers.personality[questionId - 1] = 5;
  }
  answers.personality[5] = null;

  const result = scoreAssessmentAnswers(answers, questionBank, scoringKeyValidation);
  const openness = result.featureScores.personality_openness;
  assert.equal(openness.answeredCount, 5);
  assert.equal(openness.unansweredCount, 1);
  assert.equal(openness.score, 80);
});

test('excludes zero personality responses and applies the five-answer minimum', () => {
  const answers = makeCompleteAnswers();
  answers.personality[0] = 0;

  const result = scoreAssessmentAnswers(answers, questionBank, scoringKeyValidation);
  const openness = result.featureScores.personality_openness;
  assert.equal(openness.answeredCount, 5);
  assert.equal(openness.invalidCount, 1);
  assert.notEqual(openness.score, null);

  answers.personality[1] = 0;
  const belowMinimum = scoreAssessmentAnswers(answers, questionBank, scoringKeyValidation);
  const unavailableOpenness = belowMinimum.featureScores.personality_openness;
  assert.equal(unavailableOpenness.answeredCount, 4);
  assert.equal(unavailableOpenness.invalidCount, 2);
  assert.equal(unavailableOpenness.score, null);
});

test('returns unavailable below a dimension minimum and rejects fewer than 24 valid RIASEC answers', () => {
  const answers = makeCompleteAnswers();
  const adaptabilityItems = getFeatureItems('adaptability_change');
  for (const item of adaptabilityItems.slice(4)) {
    if (item.status !== 'scored' || item.method !== 'option_contributions') throw new Error('Expected an adaptability item.');
    answers.adaptability[item.questionId - 1] = null;
  }

  const result = scoreAssessmentAnswers(answers, questionBank, scoringKeyValidation);
  assert.equal(result.featureScores.adaptability_change.answeredCount, 4);
  assert.equal(result.featureScores.adaptability_change.score, null);

  answers.interest = answers.interest.slice(0, 23);
  assert.throws(
    () => scoreAssessmentAnswers(answers, questionBank, scoringKeyValidation),
    (error: unknown) => error instanceof AssessmentScoringError && error.code === 'insufficient_interest_answers',
  );
});
