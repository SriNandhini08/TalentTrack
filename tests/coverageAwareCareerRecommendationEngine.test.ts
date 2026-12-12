import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AssessmentFeature,
  AssessmentFeatureScore,
  AssessmentFeatureScores,
  ASSESSMENT_FEATURE_ORDER,
} from '../src/types';
import type {
  CareerProfileModuleMappings,
} from '../src/lib/careerMappingModel';
import type { CareerProfile } from '../src/lib/careerProfiles';
import {
  evaluateCareerProfileWithCoverage,
  getCoverageAwareCareerRecommendations,
} from '../src/lib/coverageAwareCareerRecommendationEngine';

function makeScores(
  overrides: Partial<Record<AssessmentFeature, Partial<AssessmentFeatureScore>>> = {},
): AssessmentFeatureScores {
  return Object.fromEntries(ASSESSMENT_FEATURE_ORDER.map(feature => [
    feature,
    {
      score: 50,
      scoreStatus: 'measured',
      answeredCount: 1,
      unansweredCount: 0,
      invalidCount: 0,
      ...overrides[feature],
    },
  ])) as AssessmentFeatureScores;
}

function approvedApplicable<Feature extends AssessmentFeature>(
  drivers: readonly [Feature, ...Feature[]],
) {
  return {
    applicability: 'applicable' as const,
    reviewStatus: 'approved' as const,
    drivers,
    sourceReference: 'Synthetic review fixture, section 1',
    reviewRationale: 'Synthetic evidence supports this mapping.',
    reviewer: 'Synthetic reviewer',
  };
}

function approvedNotApplicable<Feature extends AssessmentFeature>() {
  return {
    applicability: 'not_applicable' as const,
    reviewStatus: 'approved' as const,
    drivers: [] as const,
    sourceReference: 'Synthetic review fixture, section 2',
    reviewRationale: 'Synthetic review found no contribution for this fixture.',
    reviewer: 'Synthetic reviewer',
  };
}

function makeMappings(
  overrides: Partial<CareerProfileModuleMappings> = {},
): CareerProfileModuleMappings {
  return {
    interest: approvedApplicable([
      'interest_realistic',
      'interest_investigative',
      'interest_artistic',
    ]),
    aptitude: approvedApplicable(['aptitude_logical']),
    personality: approvedApplicable(['personality_openness']),
    adaptability: approvedApplicable(['adaptability_change']),
    softSkills: approvedApplicable(['soft_communication']),
    ...overrides,
  };
}

function makeProfile(
  id: string,
  options: {
    name?: string;
    hollandCode?: string;
    mappings?: Partial<CareerProfileModuleMappings>;
  } = {},
): CareerProfile {
  return {
    id,
    sourceNumber: 1,
    name: options.name ?? `Synthetic ${id}`,
    cluster: 'science',
    clusterName: 'Synthetic careers',
    hollandCode: options.hollandCode ?? 'R-I-A',
    dominantInterest: 'interest_realistic',
    supportingInterests: ['interest_investigative', 'interest_artistic'],
    aptitudeGates: ['aptitude_logical'],
    personalityDrivers: ['personality_openness'],
    softSkillDrivers: ['soft_communication'],
    adaptabilityDrivers: ['adaptability_change'],
    adaptabilityNote: 'Synthetic test fixture.',
    class10Pathways: ['S1'],
    typicalClass11Subjects: ['Mathematics'],
    postClass12Route: 'Synthetic route',
    entranceQualifications: ['Synthetic qualification'],
    educationRouteFromSource: 'Synthetic source route',
    requiredSkillsFromAssessment: ['Logical'],
    professionalSkillsToExplore: ['Synthetic skill'],
    description: 'Synthetic profile for isolated engine tests.',
    typicalResponsibilities: ['Synthetic responsibility'],
    relatedRoles: ['Synthetic role'],
    developmentActivities: ['Synthetic activity'],
    practicalProjects: ['Synthetic project'],
    mappingRationale: 'Synthetic mapping rationale.',
    mappingReviewNotes: [],
    moduleMappings: makeMappings(options.mappings),
    sourceDocument: 'Synthetic source',
    sourcePage: 1,
    verificationStatus: 'SOURCE_TRANSCRIBED; CURRENT_RULES_UNVERIFIED',
    profileStatus: 'PROVISIONAL',
  };
}

function makeCareerScores(): AssessmentFeatureScores {
  return makeScores({
    interest_realistic: { score: 100 },
    interest_investigative: { score: 90 },
    interest_artistic: { score: 80 },
    interest_social: { score: 20 },
    interest_enterprising: { score: 10 },
    interest_conventional: { score: 0 },
    aptitude_logical: { score: 70 },
    personality_openness: { score: 60 },
    adaptability_change: { score: 50 },
    soft_communication: { score: 40 },
  });
}

test('all five approved applicable modules produce the weighted match and complete coverage', () => {
  const result = evaluateCareerProfileWithCoverage(makeProfile('all-modules'), makeCareerScores());
  assert.equal(result.matchScore, 76);
  assert.equal(result.evidenceCoverage, 100);
  assert.equal(result.scoredModuleCount, 5);
  assert.equal(result.applicableBaseWeight, 100);
  assert.equal(result.scoredBaseWeight, 100);
  assert.equal(result.coverageDenominatorWeight, 100);
  assert.deepEqual(result.evidenceGaps, []);
});

test('an approved not-applicable module is excluded from match and coverage denominator', () => {
  const profile = makeProfile('one-not-applicable', {
    mappings: { adaptability: approvedNotApplicable() },
  });
  const result = evaluateCareerProfileWithCoverage(profile, makeCareerScores());
  assert.equal(result.matchScore, 78.89);
  assert.equal(result.evidenceCoverage, 100);
  assert.equal(result.applicableBaseWeight, 90);
  assert.equal(result.scoredBaseWeight, 90);
  assert.equal(result.coverageDenominatorWeight, 90);
  assert.equal(result.moduleEvidenceStates.adaptability.status, 'approved_not_applicable');
  assert.equal(result.moduleEvidenceStates.adaptability.evidenceGap, null);
});

test('unknown mappings remain gaps and lower coverage without affecting the match', () => {
  const profile = makeProfile('unknown-soft-skill', {
    mappings: {
      softSkills: {
        applicability: 'unknown',
        reviewStatus: 'provisional',
        drivers: ['soft_communication'],
      },
    },
  });
  const result = evaluateCareerProfileWithCoverage(profile, makeCareerScores());
  assert.equal(result.matchScore, 80);
  assert.equal(result.evidenceCoverage, 90);
  assert.equal(result.moduleEvidenceStates.softSkills.status, 'unknown');
  assert.equal(result.evidenceGaps[0].code, 'unknown_applicability');
});

test('conflicting mappings remain gaps even when the conflict record was approved', () => {
  const profile = makeProfile('conflicting-personality', {
    mappings: {
      personality: {
        applicability: 'conflicting',
        reviewStatus: 'approved',
        drivers: ['personality_openness'],
        sourceReference: 'Synthetic conflicting sources',
        reviewRationale: 'Synthetic sources disagree.',
        reviewer: 'Synthetic reviewer',
      },
    },
  });
  const result = evaluateCareerProfileWithCoverage(profile, makeCareerScores());
  assert.equal(result.evidenceCoverage, 90);
  assert.equal(result.moduleEvidenceStates.personality.status, 'conflicting');
  assert.equal(result.evidenceGaps.some(gap => gap.code === 'conflicting_applicability'), true);
});

test('provisional applicable mappings do not contribute to match', () => {
  const profile = makeProfile('provisional-aptitude', {
    mappings: {
      aptitude: {
        applicability: 'applicable',
        reviewStatus: 'provisional',
        drivers: ['aptitude_logical'],
      },
    },
  });
  const result = evaluateCareerProfileWithCoverage(profile, makeCareerScores());
  assert.equal(result.scoredModuleCount, 4);
  assert.equal(result.evidenceCoverage, 70);
  assert.equal(result.moduleEvidenceStates.aptitude.status, 'provisional');
});

test('reviewed but not approved mappings do not contribute to match', () => {
  const profile = makeProfile('reviewed-aptitude', {
    mappings: {
      aptitude: {
        applicability: 'applicable',
        reviewStatus: 'reviewed',
        drivers: ['aptitude_logical'],
      },
    },
  });
  const result = evaluateCareerProfileWithCoverage(profile, makeCareerScores());
  assert.equal(result.scoredModuleCount, 4);
  assert.equal(result.evidenceCoverage, 70);
  assert.equal(result.moduleEvidenceStates.aptitude.status, 'reviewed_not_approved');
});

test('missing student scores exclude only the affected module and remain in coverage denominator', () => {
  const scores = makeCareerScores();
  scores.aptitude_logical.score = null;
  scores.aptitude_logical.scoreStatus = 'missing';
  const result = evaluateCareerProfileWithCoverage(makeProfile('missing-aptitude-score'), scores);
  assert.equal(result.scoredModuleCount, 4);
  assert.equal(result.evidenceCoverage, 70);
  assert.equal(result.applicableBaseWeight, 100);
  assert.equal(result.moduleEvidenceStates.aptitude.status, 'missing_student_score');
  assert.deepEqual(result.moduleEvidenceStates.aptitude.evidenceGap?.features, ['aptitude_logical']);
});

test('invalid score status excludes a numerically valid score', () => {
  const scores = makeCareerScores();
  scores.personality_openness.scoreStatus = 'invalid';
  const result = evaluateCareerProfileWithCoverage(makeProfile('invalid-score-status'), scores);
  assert.equal(result.scoredModuleCount, 4);
  assert.equal(result.evidenceCoverage, 90);
  assert.equal(result.moduleEvidenceStates.personality.status, 'invalid_student_score');
});

test('invalid driver mappings are rejected by Phase 1 validation and remain evidence gaps', () => {
  const mappings = makeMappings();
  const invalidAptitude = {
    applicability: 'applicable',
    reviewStatus: 'approved',
    drivers: ['interest_realistic'],
    sourceReference: 'Synthetic invalid mapping',
    reviewRationale: 'Synthetic invalid module driver.',
    reviewer: 'Synthetic reviewer',
  };
  const profile = makeProfile('invalid-driver', {
    mappings: {
      ...mappings,
      aptitude: invalidAptitude as unknown as CareerProfileModuleMappings['aptitude'],
    },
  });
  const result = evaluateCareerProfileWithCoverage(profile, makeCareerScores());
  assert.equal(result.moduleEvidenceStates.aptitude.status, 'invalid_mapping');
  assert.equal(result.moduleEvidenceStates.aptitude.mappingValid, false);
  assert.match(result.moduleEvidenceStates.aptitude.validationIssues.join(' '), /does not belong/i);
  assert.equal(result.evidenceCoverage, 70);
});

test('an invalid approved not-applicable mapping is not removed from coverage denominator', () => {
  const invalidNotApplicable = {
    applicability: 'not_applicable',
    reviewStatus: 'approved',
    drivers: ['soft_communication'],
    sourceReference: 'Synthetic invalid mapping',
    reviewRationale: 'Synthetic invalid not-applicable mapping.',
    reviewer: 'Synthetic reviewer',
  };
  const profile = makeProfile('invalid-not-applicable', {
    mappings: {
      softSkills: invalidNotApplicable as unknown as CareerProfileModuleMappings['softSkills'],
    },
  });
  const result = evaluateCareerProfileWithCoverage(profile, makeCareerScores());
  assert.equal(result.coverageDenominatorWeight, 100);
  assert.equal(result.moduleEvidenceStates.softSkills.status, 'invalid_mapping');
});

test('a missing module mapping remains a coverage gap instead of becoming not applicable', () => {
  const profile = makeProfile('missing-module-metadata');
  const partialMappings: Partial<CareerProfileModuleMappings> = { ...profile.moduleMappings };
  delete partialMappings.softSkills;
  profile.moduleMappings = partialMappings as unknown as CareerProfileModuleMappings;
  const result = evaluateCareerProfileWithCoverage(profile, makeCareerScores());
  assert.equal(result.moduleEvidenceStates.softSkills.status, 'missing_mapping');
  assert.equal(result.coverageDenominatorWeight, 100);
  assert.equal(result.evidenceCoverage, 90);
});

test('legacy profiles without metadata use the unknown provisional adapter', () => {
  const profile = makeProfile('synthetic-legacy-profile');
  profile.moduleMappings = undefined;
  const result = evaluateCareerProfileWithCoverage(profile, makeCareerScores());
  assert.equal(result.matchScore, null);
  assert.equal(result.evidenceCoverage, 0);
  assert.ok(Object.values(result.moduleEvidenceStates)
    .every(state => state.status === 'unknown' && state.reviewStatus === 'provisional'));
  assert.ok(result.evidenceGaps.every(gap => gap.code === 'unknown_applicability'));
});

test('no scoreable modules have an undefined match and are excluded from recommendations', () => {
  const mappings: CareerProfileModuleMappings = {
    interest: { applicability: 'applicable', reviewStatus: 'provisional', drivers: ['interest_realistic', 'interest_investigative', 'interest_artistic'] },
    aptitude: { applicability: 'applicable', reviewStatus: 'provisional', drivers: ['aptitude_logical'] },
    personality: { applicability: 'applicable', reviewStatus: 'provisional', drivers: ['personality_openness'] },
    adaptability: { applicability: 'applicable', reviewStatus: 'provisional', drivers: ['adaptability_change'] },
    softSkills: { applicability: 'applicable', reviewStatus: 'provisional', drivers: ['soft_communication'] },
  };
  const profile = makeProfile('no-scoreable-modules', { mappings });
  const evaluation = evaluateCareerProfileWithCoverage(profile, makeCareerScores());
  const result = getCoverageAwareCareerRecommendations(makeCareerScores(), [profile]);
  assert.equal(evaluation.matchScore, null);
  assert.equal(evaluation.evidenceCoverage, 0);
  assert.equal(result.recommendations.length, 0);
});

test('zero coverage denominator produces undefined coverage and no recommendation', () => {
  const mappings: CareerProfileModuleMappings = {
    interest: approvedNotApplicable(),
    aptitude: approvedNotApplicable(),
    personality: approvedNotApplicable(),
    adaptability: approvedNotApplicable(),
    softSkills: approvedNotApplicable(),
  };
  const profile = makeProfile('zero-denominator', { mappings });
  const evaluation = evaluateCareerProfileWithCoverage(profile, makeCareerScores());
  const result = getCoverageAwareCareerRecommendations(makeCareerScores(), [profile]);
  assert.equal(evaluation.matchScore, null);
  assert.equal(evaluation.evidenceCoverage, null);
  assert.equal(evaluation.coverageDenominatorWeight, 0);
  assert.equal(result.recommendations.length, 0);
});

test('full coverage is allowed when only one module is applicable and scored', () => {
  const mappings: CareerProfileModuleMappings = {
    interest: approvedNotApplicable(),
    aptitude: approvedApplicable(['aptitude_logical']),
    personality: approvedNotApplicable(),
    adaptability: approvedNotApplicable(),
    softSkills: approvedNotApplicable(),
  };
  const profile = makeProfile('one-scored-module', { mappings });
  const result = evaluateCareerProfileWithCoverage(profile, makeCareerScores());
  const recommendations = getCoverageAwareCareerRecommendations(makeCareerScores(), [profile]);
  assert.equal(result.matchScore, 70);
  assert.equal(result.evidenceCoverage, 100);
  assert.equal(result.scoredModuleCount, 1);
  assert.equal(result.applicableBaseWeight, 30);
  assert.equal(recommendations.wellSupported.length, 1);
});

test('equal raw match scores in Group 2 sort by exact coverage before career ID', () => {
  const higherCoverage = makeProfile('higher-coverage', {
    mappings: {
      personality: {
        applicability: 'applicable',
        reviewStatus: 'approved',
        drivers: ['personality_openness'],
        sourceReference: 'Synthetic source',
        reviewRationale: 'Synthetic review.',
        reviewer: 'Synthetic reviewer',
      },
      adaptability: approvedNotApplicable(),
      softSkills: approvedNotApplicable(),
      interest: approvedNotApplicable(),
    },
  });
  const lowerCoverage = makeProfile('lower-coverage', {
    mappings: {
      personality: {
        applicability: 'applicable',
        reviewStatus: 'approved',
        drivers: ['personality_openness'],
        sourceReference: 'Synthetic source',
        reviewRationale: 'Synthetic review.',
        reviewer: 'Synthetic reviewer',
      },
      adaptability: {
        applicability: 'applicable',
        reviewStatus: 'approved',
        drivers: ['adaptability_change'],
        sourceReference: 'Synthetic source',
        reviewRationale: 'Synthetic review.',
        reviewer: 'Synthetic reviewer',
      },
      softSkills: approvedNotApplicable(),
      interest: approvedNotApplicable(),
    },
  });
  const scores = makeScores({
    aptitude_logical: { score: 75 },
    personality_openness: { score: null, scoreStatus: 'missing' },
    adaptability_change: { score: null, scoreStatus: 'missing' },
  });
  const result = getCoverageAwareCareerRecommendations(scores, [lowerCoverage, higherCoverage]);
  assert.equal(result.additionalPossibilities[0].matchScore, 75);
  assert.equal(result.additionalPossibilities[0].evidenceCoverage, 75);
  assert.equal(result.additionalPossibilities[1].evidenceCoverage, 60);
  assert.equal(result.recommendations[0].careerId, higherCoverage.id);
});

test('exact match and coverage ties sort deterministically by career ID', () => {
  const scores = makeCareerScores();
  const profiles = [makeProfile('career-z'), makeProfile('career-a')];
  const result = getCoverageAwareCareerRecommendations(scores, profiles);
  const reversed = getCoverageAwareCareerRecommendations(scores, [...profiles].reverse());
  assert.deepEqual(result.recommendations.map(item => item.careerId), ['career-a', 'career-z']);
  assert.deepEqual(result.recommendations, reversed.recommendations);
});

test('Group 1 fills before Group 2 even when an additional possibility has a higher match', () => {
  const complete = makeProfile('complete-lower-match', {
    mappings: {
      aptitude: approvedApplicable(['aptitude_logical']),
      interest: approvedNotApplicable(),
      personality: approvedNotApplicable(),
      adaptability: approvedNotApplicable(),
      softSkills: approvedNotApplicable(),
    },
  });
  const incomplete = makeProfile('incomplete-higher-match', {
    mappings: {
      interest: {
        applicability: 'applicable',
        reviewStatus: 'approved',
        drivers: ['interest_realistic', 'interest_investigative', 'interest_artistic'],
        sourceReference: 'Synthetic source',
        reviewRationale: 'Synthetic review.',
        reviewer: 'Synthetic reviewer',
      },
      aptitude: {
        applicability: 'applicable',
        reviewStatus: 'approved',
        drivers: ['aptitude_logical'],
        sourceReference: 'Synthetic source',
        reviewRationale: 'Synthetic review.',
        reviewer: 'Synthetic reviewer',
      },
      personality: approvedNotApplicable(),
      adaptability: approvedNotApplicable(),
      softSkills: {
        applicability: 'unknown',
        reviewStatus: 'provisional',
        drivers: ['soft_communication'],
      },
    },
  });
  const scores = makeScores({
    interest_realistic: { score: 100 },
    interest_investigative: { score: 90 },
    interest_artistic: { score: 80 },
    interest_social: { score: 0 },
    interest_enterprising: { score: 0 },
    interest_conventional: { score: 0 },
    aptitude_logical: { score: 10 },
  });
  const result = getCoverageAwareCareerRecommendations(scores, [incomplete, complete]);
  assert.deepEqual(result.recommendations.map(item => item.careerId), [
    'complete-lower-match',
    'incomplete-higher-match',
  ]);
  assert.equal(result.recommendations[0].recommendationGroup, 'well_supported');
  assert.equal(result.recommendations[1].recommendationGroup, 'additional_possibility');
});

test('reversing career input order does not change recommendation order', () => {
  const profiles = [
    makeProfile('career-c'),
    makeProfile('career-a'),
    makeProfile('career-b'),
  ];
  const scores = makeCareerScores();
  const result = getCoverageAwareCareerRecommendations(scores, profiles);
  const reversed = getCoverageAwareCareerRecommendations(scores, [...profiles].reverse());
  assert.deepEqual(result.recommendations, reversed.recommendations);
});

test('recommendation limit is five total across the ordered groups', () => {
  const profiles = Array.from({ length: 7 }, (_, index) => makeProfile(`career-${index + 1}`));
  const result = getCoverageAwareCareerRecommendations(makeCareerScores(), profiles);
  assert.equal(result.recommendations.length, 5);
  assert.equal(result.wellSupported.length + result.additionalPossibilities.length, 5);
  assert.deepEqual(result.recommendations.map(item => item.rank), [1, 2, 3, 4, 5]);
});

test('fewer than five eligible careers returns only the eligible profiles', () => {
  const eligible = [makeProfile('eligible-a'), makeProfile('eligible-b')];
  const provisional = makeProfile('provisional-only', {
    mappings: {
      interest: { applicability: 'applicable', reviewStatus: 'provisional', drivers: ['interest_realistic', 'interest_investigative', 'interest_artistic'] },
      aptitude: { applicability: 'applicable', reviewStatus: 'provisional', drivers: ['aptitude_logical'] },
      personality: { applicability: 'applicable', reviewStatus: 'provisional', drivers: ['personality_openness'] },
      adaptability: { applicability: 'applicable', reviewStatus: 'provisional', drivers: ['adaptability_change'] },
      softSkills: { applicability: 'applicable', reviewStatus: 'provisional', drivers: ['soft_communication'] },
    },
  });
  const result = getCoverageAwareCareerRecommendations(makeCareerScores(), [...eligible, provisional]);
  assert.deepEqual(result.recommendations.map(item => item.careerId), ['eligible-a', 'eligible-b']);
});

test('no eligible careers returns empty recommendation groups', () => {
  const profile = makeProfile('legacy-like-profile', {
    mappings: {
      interest: { applicability: 'unknown', reviewStatus: 'provisional', drivers: ['interest_realistic', 'interest_investigative', 'interest_artistic'] },
      aptitude: { applicability: 'unknown', reviewStatus: 'provisional', drivers: ['aptitude_logical'] },
      personality: { applicability: 'unknown', reviewStatus: 'provisional', drivers: ['personality_openness'] },
      adaptability: { applicability: 'unknown', reviewStatus: 'provisional', drivers: ['adaptability_change'] },
      softSkills: { applicability: 'unknown', reviewStatus: 'provisional', drivers: ['soft_communication'] },
    },
  });
  const result = getCoverageAwareCareerRecommendations(makeCareerScores(), [profile]);
  assert.deepEqual(result.recommendations, []);
  assert.deepEqual(result.wellSupported, []);
  assert.deepEqual(result.additionalPossibilities, []);
});

test('interest scoring rejects approved drivers inconsistent with the Holland code', () => {
  const profile = makeProfile('inconsistent-interest', {
    mappings: {
      interest: approvedApplicable([
        'interest_realistic',
        'interest_investigative',
        'interest_social',
      ]),
    },
  });
  const result = evaluateCareerProfileWithCoverage(profile, makeCareerScores());
  assert.equal(result.moduleEvidenceStates.interest.status, 'interest_mapping_inconsistent');
  assert.equal(result.moduleEvidenceStates.interest.moduleScore, null);
  assert.equal(
    result.evidenceGaps.some(gap => gap.code === 'interest_mapping_inconsistent'),
    true,
  );
  assert.equal(result.scoredModuleCount, 4);
});

test('interest scoring requires all six measured RIASEC scores', () => {
  const scores = makeCareerScores();
  scores.interest_social.scoreStatus = 'unavailable';
  const result = evaluateCareerProfileWithCoverage(makeProfile('incomplete-riasec'), scores);
  assert.equal(result.moduleEvidenceStates.interest.status, 'invalid_student_score');
  assert.equal(result.moduleEvidenceStates.interest.moduleScore, null);
  assert.equal(result.evidenceCoverage, 60);
});

test('Interest scoring keeps the existing tie-aware top-three RIASEC calculation', () => {
  const scores = makeCareerScores();
  scores.interest_social.score = 80;
  const result = evaluateCareerProfileWithCoverage(makeProfile('tied-riasec-interest'), scores);
  assert.ok(Math.abs((result.moduleEvidenceStates.interest.moduleScore ?? 0) - 94.44444444444444) < 1e-10);
});

test('Fix 1 full-precision ordering is preserved when displayed scores round equally', () => {
  const dentistMappings: CareerProfileModuleMappings = {
    interest: approvedNotApplicable(),
    aptitude: approvedApplicable(['aptitude_logical']),
    personality: approvedNotApplicable(),
    adaptability: approvedNotApplicable(),
    softSkills: approvedNotApplicable(),
  };
  const scientistMappings: CareerProfileModuleMappings = {
    interest: approvedNotApplicable(),
    aptitude: approvedApplicable(['aptitude_numerical']),
    personality: approvedNotApplicable(),
    adaptability: approvedNotApplicable(),
    softSkills: approvedNotApplicable(),
  };
  const dentist = makeProfile('dentist', {
    name: 'Dentist',
    mappings: dentistMappings,
  });
  const agriculturalScientist = makeProfile('agricultural-scientist', {
    name: 'Agricultural Scientist',
    mappings: scientistMappings,
  });
  const scores = makeScores({
    aptitude_logical: { score: 74.50617284 },
    aptitude_numerical: { score: 74.51234568 },
  });
  const result = getCoverageAwareCareerRecommendations(scores, [dentist, agriculturalScientist]);
  assert.deepEqual(result.recommendations.map(item => item.careerId), [
    'agricultural-scientist',
    'dentist',
  ]);
  assert.deepEqual(result.recommendations.map(item => item.matchScore), [74.51, 74.51]);
  assert.deepEqual(result.recommendations.map(item => item.evidenceCoverage), [100, 100]);
});

test('duplicate career IDs are rejected to keep isolated-engine ordering deterministic', () => {
  assert.throws(
    () => getCoverageAwareCareerRecommendations(makeCareerScores(), [
      makeProfile('duplicate'),
      makeProfile('duplicate'),
    ]),
    /Duplicate career ID/,
  );
});
