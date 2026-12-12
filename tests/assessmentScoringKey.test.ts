import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ASSESSMENT_FEATURE_ORDER,
  ASSESSMENT_SCORING_KEY_SCHEMA_VERSION,
  ASSESSMENT_TEST_IDS,
  ASSESSMENT_VECTOR_SCHEMA_VERSION,
  Question,
  TestId,
} from '../src/types';
import { validateAssessmentScoringKey } from '../src/lib/assessmentScoringKey';

const expectation = {
  keyVersion: 'synthetic-key-v1',
  questionBankVersion: 'synthetic-bank-v1',
};

const categoryFixtures: Record<TestId, { category: string; count: number }[]> = {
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

const featuresByCategory: Record<TestId, Record<string, string>> = {
  interest: {
    Realistic: 'interest_realistic',
    Investigative: 'interest_investigative',
    Artistic: 'interest_artistic',
    Social: 'interest_social',
    Enterprising: 'interest_enterprising',
    Conventional: 'interest_conventional',
  },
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
  adaptability: {
    Change: 'adaptability_change',
    'Learning agility': 'adaptability_learning_agility',
    Resilience: 'adaptability_resilience',
    Uncertainty: 'adaptability_uncertainty',
    Initiative: 'adaptability_initiative',
  },
  'soft-skills': {
    Communication: 'soft_communication',
    Teamwork: 'soft_teamwork',
    'Decision-making': 'soft_decision_making',
    Responsibility: 'soft_responsibility',
    Leadership: 'soft_leadership',
  },
};

function makeSyntheticQuestionBank(): Question[] {
  return ASSESSMENT_TEST_IDS.flatMap(testId => {
    let questionId = 0;
    return categoryFixtures[testId].flatMap(({ category, count }) =>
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

function makeSyntheticScoringKey(questionBank: Question[]): Record<string, unknown> {
  return {
    schemaVersion: ASSESSMENT_SCORING_KEY_SCHEMA_VERSION,
    keyVersion: expectation.keyVersion,
    questionBankVersion: expectation.questionBankVersion,
    featureSchemaVersion: ASSESSMENT_VECTOR_SCHEMA_VERSION,
    status: 'draft',
    review: null,
    items: questionBank.map(question => {
      const base = {
        testId: question.testId,
        questionId: question.id,
        category: question.category,
        optionCount: question.options.length,
        status: 'scored',
        rationale: 'Synthetic schema fixture only.',
        evidenceRefs: ['synthetic-fixture://not-evidence'],
      };
      const targetFeature = featuresByCategory[question.testId][question.category || ''];

      if (question.testId === 'skills') {
        return { ...base, method: 'correct_option', targetFeature, correctOptionIndex: 0 };
      }
      if (question.testId === 'personality') {
        return { ...base, method: 'likert', targetFeature, optionValues: [1, 2, 3, 4] };
      }
      return {
        ...base,
        method: 'option_contributions',
        scoredFeatures: [targetFeature],
        optionScores: question.options.map((_, optionIndex) => ({
          optionIndex,
          values: [optionIndex / question.options.length],
        })),
      };
    }),
  };
}

function approveSyntheticKey(key: Record<string, unknown>): Record<string, unknown> {
  return {
    ...key,
    status: 'approved',
    review: {
      reviewerRole: 'Synthetic fixture reviewer',
      reviewedAt: '2026-01-01T00:00:00.000Z',
      evidenceRefs: ['synthetic-fixture://review'],
    },
  };
}

function assertHasIssue(result: { valid: boolean; issues: { code: string }[] }, code: string) {
  assert.equal(result.valid, false);
  assert.ok(result.issues.some(issue => issue.code === code), `Expected validation issue: ${code}`);
}

test('validates complete synthetic key coverage while draft status blocks scoring', () => {
  const result = validateAssessmentScoringKey(
    makeSyntheticScoringKey(makeSyntheticQuestionBank()),
    makeSyntheticQuestionBank(),
    expectation,
  );

  assert.equal(result.valid, true);
  if (result.valid) {
    assert.equal(result.value.key.items.length, 150);
    assert.equal(result.value.readyForScoring, false);
    assert.ok(result.value.blockers.some(blocker => blocker.includes('approval is required')));
    assert.equal(Object.keys(result.value.featureItemCounts).length, ASSESSMENT_FEATURE_ORDER.length);
  }
});

test('readiness requires approved review metadata and complete feature coverage', () => {
  const questionBank = makeSyntheticQuestionBank();
  const result = validateAssessmentScoringKey(
    approveSyntheticKey(makeSyntheticScoringKey(questionBank)),
    questionBank,
    expectation,
  );

  assert.equal(result.valid, true);
  if (result.valid) {
    assert.equal(result.value.readyForScoring, true);
    assert.deepEqual(result.value.blockers, []);
  }
});

test('explicitly blocked items prevent readiness without making the key structurally invalid', () => {
  const questionBank = makeSyntheticQuestionBank();
  const key = approveSyntheticKey(makeSyntheticScoringKey(questionBank));
  const items = key.items as Record<string, unknown>[];
  items[0] = {
    testId: 'interest',
    questionId: 1,
    category: 'Realistic',
    optionCount: 4,
    status: 'blocked',
    blockedReason: 'Synthetic fixture blocker.',
  };

  const result = validateAssessmentScoringKey({ ...key, items }, questionBank, expectation);
  assert.equal(result.valid, true);
  if (result.valid) {
    assert.equal(result.value.readyForScoring, false);
    assert.ok(result.value.blockers.some(blocker => blocker.includes('interest/1 is blocked')));
  }
});

test('rejects mismatched category mappings and unkeyed questions', async t => {
  const questionBank = makeSyntheticQuestionBank();
  const key = makeSyntheticScoringKey(questionBank);
  const items = key.items as Record<string, unknown>[];

  await t.test('aptitude feature must match its category', () => {
    const invalidItems = items.map((item, index) =>
      index === 30 ? { ...item, targetFeature: 'aptitude_verbal' } : item,
    );
    assertHasIssue(
      validateAssessmentScoringKey({ ...key, items: invalidItems }, questionBank, expectation),
      'feature_category_mismatch',
    );
  });

  await t.test('every bank question needs a key entry', () => {
    assertHasIssue(
      validateAssessmentScoringKey({ ...key, items: items.slice(1) }, questionBank, expectation),
      'missing_item_key',
    );
  });
});

test('rejects malformed option coverage, scores, evidence, and version bindings', async t => {
  const questionBank = makeSyntheticQuestionBank();
  const key = makeSyntheticScoringKey(questionBank);
  const items = key.items as Record<string, unknown>[];

  await t.test('duplicate contribution option index', () => {
    const firstItem = items[0];
    const optionScores = firstItem.optionScores as Record<string, unknown>[];
    const invalidItems = items.map((item, index) => index === 0
      ? { ...item, optionScores: [optionScores[0], { ...optionScores[1], optionIndex: 0 }, ...optionScores.slice(2)] }
      : item);
    assertHasIssue(
      validateAssessmentScoringKey({ ...key, items: invalidItems }, questionBank, expectation),
      'duplicate_option_score',
    );
  });

  await t.test('out-of-range normalized contribution', () => {
    const firstItem = items[0];
    const optionScores = firstItem.optionScores as Record<string, unknown>[];
    const invalidItems = items.map((item, index) => index === 0
      ? {
        ...item,
        optionScores: optionScores.map((option, optionIndex) => optionIndex === 0
          ? { ...option, values: [1.01] }
          : option),
      }
      : item);
    assertHasIssue(
      validateAssessmentScoringKey({ ...key, items: invalidItems }, questionBank, expectation),
      'invalid_contribution',
    );
  });

  await t.test('scored item evidence is required', () => {
    const invalidItems = items.map((item, index) =>
      index === 0 ? { ...item, evidenceRefs: [] } : item,
    );
    assertHasIssue(
      validateAssessmentScoringKey({ ...key, items: invalidItems }, questionBank, expectation),
      'invalid_item_evidence',
    );
  });

  await t.test('question-bank version must match expected version', () => {
    assertHasIssue(
      validateAssessmentScoringKey({ ...key, questionBankVersion: 'unapproved-version' }, questionBank, expectation),
      'question_bank_version_mismatch',
    );
  });
});
