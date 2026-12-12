import { ASSESSMENT_FEATURE_ORDER } from '../types';
import type { AssessmentFeature, AssessmentFeatureScores } from '../types';
import {
  CAREER_MAPPING_APPLICABILITY_VALUES,
  CAREER_MAPPING_REVIEW_STATUSES,
  CAREER_MODULE_IDS,
  getCareerProfileModuleMappings,
  isCareerModuleMappingEligibleForScoring,
  validateCareerModuleMapping,
} from './careerMappingModel';
import type {
  CareerMappingApplicability,
  CareerMappingReviewStatus,
  CareerModuleFeatureMap,
  CareerModuleId,
} from './careerMappingModel';
import type { CareerProfile } from './careerProfiles';

export const COVERAGE_AWARE_CAREER_MATCHING_WEIGHTS: Readonly<Record<CareerModuleId, number>> = {
  interest: 40,
  aptitude: 30,
  personality: 10,
  adaptability: 10,
  softSkills: 10,
};

const RIASEC_HEXAGON_ORDER = ['R', 'I', 'A', 'S', 'E', 'C'] as const;
type RiasecCode = typeof RIASEC_HEXAGON_ORDER[number];

const RIASEC_FEATURE_BY_CODE: Readonly<Record<RiasecCode, CareerModuleFeatureMap['interest']>> = {
  R: 'interest_realistic',
  I: 'interest_investigative',
  A: 'interest_artistic',
  S: 'interest_social',
  E: 'interest_enterprising',
  C: 'interest_conventional',
};

const RIASEC_CODE_BY_FEATURE: Readonly<Record<CareerModuleFeatureMap['interest'], RiasecCode>> = {
  interest_realistic: 'R',
  interest_investigative: 'I',
  interest_artistic: 'A',
  interest_social: 'S',
  interest_enterprising: 'E',
  interest_conventional: 'C',
};

export type CareerEvidenceGapCode =
  | 'missing_mapping'
  | 'invalid_mapping'
  | 'unknown_applicability'
  | 'conflicting_applicability'
  | 'provisional_mapping'
  | 'review_required'
  | 'missing_student_score'
  | 'invalid_student_score'
  | 'interest_mapping_inconsistent';

export type CareerModuleEvidenceStatus =
  | 'scored'
  | 'approved_not_applicable'
  | 'missing_mapping'
  | 'invalid_mapping'
  | 'unknown'
  | 'conflicting'
  | 'provisional'
  | 'reviewed_not_approved'
  | 'missing_student_score'
  | 'invalid_student_score'
  | 'interest_mapping_inconsistent';

export type CareerRecommendationGroup = 'well_supported' | 'additional_possibility';

export interface CareerEvidenceGap {
  module: CareerModuleId;
  code: CareerEvidenceGapCode;
  message: string;
  features: readonly AssessmentFeature[];
}

export interface CareerModuleEvidenceState {
  module: CareerModuleId;
  baseWeight: number;
  status: CareerModuleEvidenceStatus;
  applicability: CareerMappingApplicability | null;
  reviewStatus: CareerMappingReviewStatus | null;
  mappingValid: boolean;
  drivers: readonly AssessmentFeature[];
  scoreFeatures: readonly AssessmentFeature[];
  moduleScore: number | null;
  validationIssues: readonly string[];
  evidenceGap: CareerEvidenceGap | null;
}

export interface CareerProfileEvidenceEvaluation {
  careerId: string;
  careerName: string;
  matchScore: number | null;
  evidenceCoverage: number | null;
  scoredModuleCount: number;
  /** Approved, validated applicable weight, including modules without a student score. */
  applicableBaseWeight: number;
  scoredBaseWeight: number;
  coverageDenominatorWeight: number;
  moduleEvidenceStates: Readonly<Record<CareerModuleId, CareerModuleEvidenceState>>;
  evidenceGaps: readonly CareerEvidenceGap[];
}

export interface CoverageAwareCareerRecommendation extends CareerProfileEvidenceEvaluation {
  rank: number;
  recommendationGroup: CareerRecommendationGroup;
}

export interface CoverageAwareCareerRecommendationResult {
  recommendations: readonly CoverageAwareCareerRecommendation[];
  wellSupported: readonly CoverageAwareCareerRecommendation[];
  additionalPossibilities: readonly CoverageAwareCareerRecommendation[];
}

interface InternalEvaluation {
  evaluation: CareerProfileEvidenceEvaluation;
  unroundedMatchScore: number | null;
  coverageNumeratorWeight: number;
  coverageDenominatorWeight: number;
  recommendationGroup: CareerRecommendationGroup | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAssessmentFeature(value: unknown): value is AssessmentFeature {
  return typeof value === 'string' && ASSESSMENT_FEATURE_ORDER.some(feature => feature === value);
}

function isApplicability(value: unknown): value is CareerMappingApplicability {
  return CAREER_MAPPING_APPLICABILITY_VALUES.some(candidate => candidate === value);
}

function isReviewStatus(value: unknown): value is CareerMappingReviewStatus {
  return CAREER_MAPPING_REVIEW_STATUSES.some(candidate => candidate === value);
}

function isValidScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
}

function getMeasuredScore(scores: AssessmentFeatureScores, feature: AssessmentFeature): number {
  const result = scores[feature];
  if (!result || result.scoreStatus !== 'measured' || !isValidScore(result.score)) {
    throw new Error(`A valid measured score for ${feature} is required after module validation.`);
  }
  return result.score;
}

function isRiasecCode(value: string): value is RiasecCode {
  return RIASEC_HEXAGON_ORDER.some(code => code === value);
}

function makeGap(
  module: CareerModuleId,
  code: CareerEvidenceGapCode,
  message: string,
  features: readonly AssessmentFeature[] = [],
): CareerEvidenceGap {
  return { module, code, message, features };
}

function getMappingDrivers(mapping: Record<string, unknown>): AssessmentFeature[] {
  if (!Array.isArray(mapping.drivers)) return [];
  return mapping.drivers.filter(isAssessmentFeature);
}

function getRiasecScoreGap(
  scores: AssessmentFeatureScores,
  features: readonly AssessmentFeature[],
): { status: 'missing_student_score' | 'invalid_student_score'; features: AssessmentFeature[] } | null {
  const missing: AssessmentFeature[] = [];
  const invalid: AssessmentFeature[] = [];

  for (const feature of features) {
    const result = scores[feature];
    if (!result || result.scoreStatus === 'missing') {
      missing.push(feature);
    } else if (result.scoreStatus !== 'measured' || !isValidScore(result.score)) {
      invalid.push(feature);
    }
  }

  if (invalid.length > 0) return { status: 'invalid_student_score', features: invalid };
  if (missing.length > 0) return { status: 'missing_student_score', features: missing };
  return null;
}

function getPossibleTopThreeOrders(scores: ReadonlyMap<RiasecCode, number>): RiasecCode[][] {
  const topValues = [...scores.values()].sort((left, right) => right - left).slice(0, 3);
  const orders: RiasecCode[][] = [];

  function choose(position: number, current: RiasecCode[]) {
    if (position === 3) {
      orders.push(current);
      return;
    }
    const targetScore = topValues[position];
    for (const code of RIASEC_HEXAGON_ORDER) {
      if (scores.get(code) === targetScore && !current.includes(code)) {
        choose(position + 1, [...current, code]);
      }
    }
  }

  choose(0, []);
  return orders;
}

function hexagonDistance(first: RiasecCode, second: RiasecCode): number {
  const direct = Math.abs(
    RIASEC_HEXAGON_ORDER.indexOf(first) - RIASEC_HEXAGON_ORDER.indexOf(second),
  );
  return Math.min(direct, RIASEC_HEXAGON_ORDER.length - direct);
}

function hollandLetterSimilarity(first: RiasecCode, second: RiasecCode): number {
  return Math.max(0, (1 - hexagonDistance(first, second) / 3) * 100);
}

function hasConsistentApprovedInterestEvidence(
  profile: CareerProfile,
  drivers: readonly AssessmentFeature[],
): drivers is readonly CareerModuleFeatureMap['interest'][] {
  if (!/^[RIASEC]-[RIASEC]-[RIASEC]$/.test(profile.hollandCode)) return false;
  const hollandLetters = profile.hollandCode.split('-');
  if (new Set(hollandLetters).size !== 3 || drivers.length !== 3) return false;
  return drivers.every((driver, index) => {
    const mappedCode = Object.entries(RIASEC_CODE_BY_FEATURE)
      .find(([feature]) => feature === driver)?.[1];
    return mappedCode !== undefined && mappedCode === hollandLetters[index];
  });
}

function calculateInterestModuleScore(
  scores: AssessmentFeatureScores,
  hollandCode: string,
): number {
  const riasecScores = new Map<RiasecCode, number>();
  for (const code of RIASEC_HEXAGON_ORDER) {
    riasecScores.set(code, getMeasuredScore(scores, RIASEC_FEATURE_BY_CODE[code]));
  }

  const orders = getPossibleTopThreeOrders(riasecScores);
  const careerCodes = hollandCode.split('-').map(letter => {
    if (!isRiasecCode(letter)) {
      throw new Error('A valid Holland code is required after Interest mapping validation.');
    }
    return letter;
  });
  let scoreTotal = 0;
  for (const order of orders) {
    order.forEach((code, index) => {
      scoreTotal += hollandLetterSimilarity(code, careerCodes[index]) / 3 / orders.length;
    });
  }
  return scoreTotal;
}

function evaluateModule(
  profile: CareerProfile,
  module: CareerModuleId,
  mappingValue: unknown,
  scores: AssessmentFeatureScores,
): CareerModuleEvidenceState {
  const baseWeight = COVERAGE_AWARE_CAREER_MATCHING_WEIGHTS[module];
  if (mappingValue === undefined || mappingValue === null) {
    return {
      module,
      baseWeight,
      status: 'missing_mapping',
      applicability: null,
      reviewStatus: null,
      mappingValid: false,
      drivers: [],
      scoreFeatures: [],
      moduleScore: null,
      validationIssues: [],
      evidenceGap: makeGap(module, 'missing_mapping', 'No mapping metadata is available for this module.'),
    };
  }

  const validationIssues = validateCareerModuleMapping(module, mappingValue);
  if (!isRecord(mappingValue)) {
    return {
      module,
      baseWeight,
      status: 'invalid_mapping',
      applicability: null,
      reviewStatus: null,
      mappingValid: false,
      drivers: [],
      scoreFeatures: [],
      moduleScore: null,
      validationIssues,
      evidenceGap: makeGap(module, 'invalid_mapping', validationIssues.join(' ')),
    };
  }

  const applicability = isApplicability(mappingValue.applicability)
    ? mappingValue.applicability
    : null;
  const reviewStatus = isReviewStatus(mappingValue.reviewStatus)
    ? mappingValue.reviewStatus
    : null;
  const drivers = getMappingDrivers(mappingValue);
  if (validationIssues.length > 0) {
    return {
      module,
      baseWeight,
      status: 'invalid_mapping',
      applicability,
      reviewStatus,
      mappingValid: false,
      drivers,
      scoreFeatures: [],
      moduleScore: null,
      validationIssues,
      evidenceGap: makeGap(
        module,
        'invalid_mapping',
        `Mapping failed Phase 1 validation: ${validationIssues.join(' ')}`,
        drivers,
      ),
    };
  }

  const common = {
    module,
    baseWeight,
    applicability,
    reviewStatus,
    mappingValid: true,
    drivers,
    validationIssues,
  };

  if (applicability === 'not_applicable' && reviewStatus === 'approved') {
    return {
      ...common,
      status: 'approved_not_applicable',
      scoreFeatures: [],
      moduleScore: null,
      evidenceGap: null,
    };
  }

  if (applicability === 'unknown') {
    return {
      ...common,
      status: 'unknown',
      scoreFeatures: [],
      moduleScore: null,
      evidenceGap: makeGap(module, 'unknown_applicability', 'Module applicability is unknown.', drivers),
    };
  }

  if (applicability === 'conflicting') {
    return {
      ...common,
      status: 'conflicting',
      scoreFeatures: [],
      moduleScore: null,
      evidenceGap: makeGap(module, 'conflicting_applicability', 'Module applicability has conflicting evidence.', drivers),
    };
  }

  if (reviewStatus === 'provisional') {
    return {
      ...common,
      status: 'provisional',
      scoreFeatures: [],
      moduleScore: null,
      evidenceGap: makeGap(module, 'provisional_mapping', 'Module mapping is provisional and is not approved for scoring.', drivers),
    };
  }

  if (reviewStatus === 'reviewed') {
    return {
      ...common,
      status: 'reviewed_not_approved',
      scoreFeatures: [],
      moduleScore: null,
      evidenceGap: makeGap(module, 'review_required', 'Module mapping was reviewed but is not approved for scoring.', drivers),
    };
  }

  if (!isCareerModuleMappingEligibleForScoring(module, mappingValue)) {
    return {
      ...common,
      status: 'invalid_mapping',
      mappingValid: false,
      scoreFeatures: [],
      moduleScore: null,
      evidenceGap: makeGap(module, 'invalid_mapping', 'Module mapping is not eligible for scoring.', drivers),
    };
  }

  if (module === 'interest' && !hasConsistentApprovedInterestEvidence(profile, drivers)) {
    return {
      ...common,
      status: 'interest_mapping_inconsistent',
      scoreFeatures: [],
      moduleScore: null,
      evidenceGap: makeGap(
        module,
        'interest_mapping_inconsistent',
        'Approved Interest drivers must be three ordered RIASEC features matching the career Holland code.',
        drivers,
      ),
    };
  }

  const scoreFeatures = module === 'interest'
    ? RIASEC_HEXAGON_ORDER.map(code => RIASEC_FEATURE_BY_CODE[code])
    : drivers;
  const scoreGap = getRiasecScoreGap(scores, scoreFeatures);
  if (scoreGap) {
    return {
      ...common,
      status: scoreGap.status,
      scoreFeatures,
      moduleScore: null,
      evidenceGap: makeGap(
        module,
        scoreGap.status,
        scoreGap.status === 'missing_student_score'
          ? 'One or more required student module scores are missing.'
          : 'One or more required student module scores are invalid or not measured.',
        scoreGap.features,
      ),
    };
  }

  const moduleScore = module === 'interest'
    ? calculateInterestModuleScore(scores, profile.hollandCode)
    : drivers.reduce((total, feature) => total + getMeasuredScore(scores, feature), 0) / drivers.length;

  return {
    ...common,
    status: 'scored',
    scoreFeatures,
    moduleScore,
    evidenceGap: null,
  };
}

function evaluateCareerInternals(
  profile: CareerProfile,
  scores: AssessmentFeatureScores,
): InternalEvaluation {
  const mappings = getCareerProfileModuleMappings(profile);
  const moduleEvidenceStates = Object.fromEntries(
    CAREER_MODULE_IDS.map(module => [
      module,
      evaluateModule(profile, module, mappings[module], scores),
    ]),
  ) as Record<CareerModuleId, CareerModuleEvidenceState>;
  const scoredStates = CAREER_MODULE_IDS
    .map(module => moduleEvidenceStates[module])
    .filter(state => state.status === 'scored');
  const scoredBaseWeight = scoredStates.reduce((total, state) => total + state.baseWeight, 0);
  const coverageDenominatorWeight = CAREER_MODULE_IDS
    .map(module => moduleEvidenceStates[module])
    .filter(state => state.status !== 'approved_not_applicable')
    .reduce((total, state) => total + state.baseWeight, 0);
  const applicableBaseWeight = CAREER_MODULE_IDS
    .map(module => moduleEvidenceStates[module])
    .filter(state =>
      state.mappingValid
      && state.applicability === 'applicable'
      && state.reviewStatus === 'approved',
    )
    .reduce((total, state) => total + state.baseWeight, 0);
  const weightedScore = scoredStates.reduce(
    (total, state) => total + state.baseWeight * (state.moduleScore ?? 0),
    0,
  );
  const unroundedMatchScore = scoredBaseWeight > 0 ? weightedScore / scoredBaseWeight : null;
  const coverageNumeratorWeight = scoredBaseWeight;
  const evidenceCoverage = coverageDenominatorWeight > 0
    ? 100 * coverageNumeratorWeight / coverageDenominatorWeight
    : null;
  const evidenceGaps = CAREER_MODULE_IDS
    .map(module => moduleEvidenceStates[module].evidenceGap)
    .filter((gap): gap is CareerEvidenceGap => gap !== null);
  const matchScore = unroundedMatchScore === null
    ? null
    : Math.round(unroundedMatchScore * 100) / 100;

  const evaluation: CareerProfileEvidenceEvaluation = {
    careerId: profile.id,
    careerName: profile.name,
    matchScore,
    evidenceCoverage,
    scoredModuleCount: scoredStates.length,
    applicableBaseWeight,
    scoredBaseWeight,
    coverageDenominatorWeight,
    moduleEvidenceStates,
    evidenceGaps,
  };

  let recommendationGroup: CareerRecommendationGroup | null = null;
  if (unroundedMatchScore !== null && coverageDenominatorWeight > 0) {
    recommendationGroup = coverageNumeratorWeight === coverageDenominatorWeight
      ? 'well_supported'
      : 'additional_possibility';
  }

  return {
    evaluation,
    unroundedMatchScore,
    coverageNumeratorWeight,
    coverageDenominatorWeight,
    recommendationGroup,
  };
}

export function evaluateCareerProfileWithCoverage(
  profile: CareerProfile,
  scores: AssessmentFeatureScores,
): CareerProfileEvidenceEvaluation {
  return evaluateCareerInternals(profile, scores).evaluation;
}

function compareCareerIds(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function compareRankedEvaluations(left: InternalEvaluation, right: InternalEvaluation): number {
  const scoreDifference = (right.unroundedMatchScore ?? 0) - (left.unroundedMatchScore ?? 0);
  if (scoreDifference !== 0) return scoreDifference;

  const coverageDifference = right.coverageNumeratorWeight * left.coverageDenominatorWeight
    - left.coverageNumeratorWeight * right.coverageDenominatorWeight;
  if (coverageDifference !== 0) return coverageDifference;
  return compareCareerIds(left.evaluation.careerId, right.evaluation.careerId);
}

export function getCoverageAwareCareerRecommendations(
  scores: AssessmentFeatureScores,
  profiles: readonly CareerProfile[],
): CoverageAwareCareerRecommendationResult {
  const careerIds = new Set<string>();
  for (const profile of profiles) {
    if (careerIds.has(profile.id)) {
      throw new Error(`Duplicate career ID: ${profile.id}.`);
    }
    careerIds.add(profile.id);
  }

  const evaluated = profiles.map(profile => evaluateCareerInternals(profile, scores));
  const wellSupported = evaluated
    .filter(item => item.recommendationGroup === 'well_supported')
    .sort(compareRankedEvaluations);
  const additionalPossibilities = evaluated
    .filter(item => item.recommendationGroup === 'additional_possibility')
    .sort(compareRankedEvaluations);
  const selected = [...wellSupported, ...additionalPossibilities]
    .filter((item): item is InternalEvaluation & {
      recommendationGroup: CareerRecommendationGroup;
    } => item.recommendationGroup !== null)
    .slice(0, 5);
  const recommendations = selected.map((item, index) => ({
    ...item.evaluation,
    rank: index + 1,
    recommendationGroup: item.recommendationGroup,
  }));
  const selectedWellSupported = recommendations.filter(
    recommendation => recommendation.recommendationGroup === 'well_supported',
  );
  const selectedAdditionalPossibilities = recommendations.filter(
    recommendation => recommendation.recommendationGroup === 'additional_possibility',
  );

  return {
    recommendations,
    wellSupported: selectedWellSupported,
    additionalPossibilities: selectedAdditionalPossibilities,
  };
}
