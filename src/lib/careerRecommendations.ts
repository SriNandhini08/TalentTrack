import {
  ASSESSMENT_FEATURE_ORDER,
  AssessmentFeature,
  AssessmentFeatureScores,
  CareerDriverEvidence,
  CareerGapAnalysis,
  CareerMatch,
  CareerModuleAlignment,
  CareerRecommendationStatus,
  EducationContext,
  RiasecDimension,
  TestId,
} from '../types';
import { getCareerRouteStatus, getPathwayRecommendations } from './careerPathwayMatcher';
import { CAREER_PROFILES, CareerProfile } from './careerProfiles';

export const CAREER_MATCHING_WEIGHTS = {
  interest: 40,
  aptitude: 30,
  personality: 10,
  adaptability: 10,
  softSkills: 10,
} as const;

export const RIASEC_HEXAGON_ORDER = ['R', 'I', 'A', 'S', 'E', 'C'] as const;
type RiasecCode = typeof RIASEC_HEXAGON_ORDER[number];

const RIASEC_DIMENSION_BY_CODE: Readonly<Record<RiasecCode, RiasecDimension>> = {
  R: 'Realistic',
  I: 'Investigative',
  A: 'Artistic',
  S: 'Social',
  E: 'Enterprising',
  C: 'Conventional',
};

const RIASEC_FEATURE_BY_CODE: Readonly<Record<RiasecCode, AssessmentFeature>> = {
  R: 'interest_realistic',
  I: 'interest_investigative',
  A: 'interest_artistic',
  S: 'interest_social',
  E: 'interest_enterprising',
  C: 'interest_conventional',
};

const FEATURE_LABELS: Readonly<Record<AssessmentFeature, string>> = {
  interest_realistic: 'Realistic',
  interest_investigative: 'Investigative',
  interest_artistic: 'Artistic',
  interest_social: 'Social',
  interest_enterprising: 'Enterprising',
  interest_conventional: 'Conventional',
  aptitude_logical: 'Logical',
  aptitude_numerical: 'Numerical',
  aptitude_verbal: 'Verbal',
  aptitude_spatial: 'Spatial',
  aptitude_mechanical: 'Mechanical',
  aptitude_problem_solving: 'Problem-solving',
  personality_openness: 'Openness',
  personality_conscientiousness: 'Conscientiousness',
  personality_extraversion: 'Extraversion',
  personality_agreeableness: 'Agreeableness',
  personality_emotional_stability: 'Emotional stability',
  adaptability_change: 'Change',
  adaptability_learning_agility: 'Learning agility',
  adaptability_resilience: 'Resilience',
  adaptability_uncertainty: 'Uncertainty',
  adaptability_initiative: 'Initiative',
  soft_communication: 'Communication',
  soft_teamwork: 'Teamwork',
  soft_decision_making: 'Decision-making',
  soft_responsibility: 'Responsibility',
  soft_leadership: 'Leadership',
};

const FEATURES_BY_MODULE: Readonly<Record<TestId, readonly AssessmentFeature[]>> = {
  interest: ASSESSMENT_FEATURE_ORDER.filter(feature => feature.startsWith('interest_')),
  skills: ASSESSMENT_FEATURE_ORDER.filter(feature => feature.startsWith('aptitude_')),
  personality: ASSESSMENT_FEATURE_ORDER.filter(feature => feature.startsWith('personality_')),
  adaptability: ASSESSMENT_FEATURE_ORDER.filter(feature => feature.startsWith('adaptability_')),
  'soft-skills': ASSESSMENT_FEATURE_ORDER.filter(feature => feature.startsWith('soft_')),
};

const MODULES: readonly TestId[] = ['interest', 'skills', 'personality', 'adaptability', 'soft-skills'];
const MODULE_WEIGHTS: Readonly<Record<TestId, number>> = {
  interest: CAREER_MATCHING_WEIGHTS.interest,
  skills: CAREER_MATCHING_WEIGHTS.aptitude,
  personality: CAREER_MATCHING_WEIGHTS.personality,
  adaptability: CAREER_MATCHING_WEIGHTS.adaptability,
  'soft-skills': CAREER_MATCHING_WEIGHTS.softSkills,
};

interface CareerInterestOrder {
  codes: readonly string[];
  score: number;
  contributions: ReadonlyMap<AssessmentFeature, number>;
}

interface ModuleScore {
  score: number;
  features: readonly AssessmentFeature[];
}

interface ProfileEvaluation {
  rankedRecommendation?: {
    recommendation: CareerMatch;
    unroundedMatch: number;
  };
  missingFeatures: AssessmentFeature[];
}

export interface CareerProfileValidation {
  valid: boolean;
  issues: string[];
}

export interface CareerRecommendationResult {
  status: CareerRecommendationStatus;
  message: string;
  eligibleCareerCount: number;
  profileCount: number;
  recommendations: CareerMatch[];
  pathwayRecommendations: ReturnType<typeof getPathwayRecommendations>;
}

function isValidScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
}

function getModuleForFeature(feature: AssessmentFeature): TestId {
  if (feature.startsWith('interest_')) return 'interest';
  if (feature.startsWith('aptitude_')) return 'skills';
  if (feature.startsWith('personality_')) return 'personality';
  if (feature.startsWith('adaptability_')) return 'adaptability';
  return 'soft-skills';
}

export function validateCareerProfiles(profiles: readonly CareerProfile[]): CareerProfileValidation {
  const issues: string[] = [];
  const ids = new Set<string>();
  const numbers = new Set<number>();
  const names = new Set<string>();
  const coverage = new Set<AssessmentFeature>();
  const aptitudeGateCounts = new Map<AssessmentFeature, number>();
  const clusterCounts = new Map<string, number>();

  if (profiles.length !== 60) issues.push(`Expected exactly 60 revised profiles; got ${profiles.length}.`);
  for (const profile of profiles) {
    if (ids.has(profile.id)) issues.push(`Duplicate career ID: ${profile.id}.`);
    if (numbers.has(profile.sourceNumber)) issues.push(`Duplicate source career number: ${profile.sourceNumber}.`);
    if (names.has(profile.name.toLowerCase())) issues.push(`Duplicate career name: ${profile.name}.`);
    ids.add(profile.id);
    numbers.add(profile.sourceNumber);
    names.add(profile.name.toLowerCase());
    clusterCounts.set(profile.cluster, (clusterCounts.get(profile.cluster) ?? 0) + 1);

    if (!/^[RIASEC]-[RIASEC]-[RIASEC]$/.test(profile.hollandCode)) {
      issues.push(`${profile.name} must use a three-letter Holland code copied from the source.`);
    }
    if (new Set(profile.hollandCode.split('-')).size !== 3) {
      issues.push(`${profile.name} has repeated letters in its Holland code.`);
    }
    if (
      profile.aptitudeGates.length === 0
      || profile.sourcePage < 6
      || profile.sourcePage > 11
      || profile.profileStatus !== 'PROVISIONAL'
      || !profile.educationRouteFromSource.trim()
      || !profile.mappingRationale.trim()
    ) {
      issues.push(`${profile.name} is missing required source, gate, rationale, or provisional-status data.`);
    }
    for (const feature of [
      ...profile.aptitudeGates,
      ...profile.personalityDrivers,
      ...profile.softSkillDrivers,
      ...profile.adaptabilityDrivers,
      profile.dominantInterest,
      ...profile.supportingInterests,
    ]) {
      coverage.add(feature);
    }
    for (const gate of profile.aptitudeGates) {
      aptitudeGateCounts.set(gate, (aptitudeGateCounts.get(gate) ?? 0) + 1);
    }
    if (profile.adaptabilityDrivers.length === 0
      && !profile.adaptabilityNote.toLowerCase().includes('no individualized')) {
      issues.push(`${profile.name} must not imply unsupported adaptability requirements.`);
    }
  }

  if (numbers.size === 60 && Array.from({ length: 60 }, (_, index) => index + 1).some(number => !numbers.has(number))) {
    issues.push('Revised source career numbers must cover 1 through 60 exactly once.');
  }
  const expectedClusters: Readonly<Record<string, number>> = {
    health: 9,
    engineering: 12,
    science: 3,
    commerce: 11,
    law: 6,
    creative: 7,
    education: 5,
    vocational: 7,
  };
  for (const [cluster, count] of Object.entries(expectedClusters)) {
    if (clusterCounts.get(cluster) !== count) {
      issues.push(`Cluster ${cluster} must have ${count} careers; got ${clusterCounts.get(cluster) ?? 0}.`);
    }
  }
  for (const feature of ASSESSMENT_FEATURE_ORDER) {
    if (!coverage.has(feature)) issues.push(`The revised catalogue does not cover ${feature}.`);
  }
  for (const feature of FEATURES_BY_MODULE.skills) {
    if ((aptitudeGateCounts.get(feature) ?? 0) < 4) {
      issues.push(`Aptitude gate ${feature} is used by fewer than four careers.`);
    }
  }

  return { valid: issues.length === 0, issues };
}

function readRiasecScores(scores: AssessmentFeatureScores): Map<RiasecCode, number> | null {
  const values = new Map<RiasecCode, number>();
  for (const code of RIASEC_HEXAGON_ORDER) {
    const feature = RIASEC_FEATURE_BY_CODE[code];
    const value = scores[feature]?.score;
    if (!isValidScore(value)) return null;
    values.set(code, value);
  }
  return values;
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
  const firstIndex = RIASEC_HEXAGON_ORDER.indexOf(first);
  const secondIndex = RIASEC_HEXAGON_ORDER.indexOf(second);
  const direct = Math.abs(firstIndex - secondIndex);
  return Math.min(direct, RIASEC_HEXAGON_ORDER.length - direct);
}

export function hollandLetterSimilarity(first: string, second: string): number {
  if (!isRiasecCode(first) || !isRiasecCode(second)) {
    throw new Error('Holland letters must be valid RIASEC codes.');
  }
  const distance = hexagonDistance(first, second);
  // The source requires adjacency partial credit but specifies no numeric scale; this linear scale is provisional.
  return Math.max(0, (1 - distance / 3) * 100);
}

function isRiasecCode(value: string): value is RiasecCode {
  return RIASEC_HEXAGON_ORDER.some(code => code === value);
}

function getRequiredScore(scores: AssessmentFeatureScores, feature: AssessmentFeature): number {
  const score = scores[feature]?.score;
  if (!isValidScore(score)) {
    throw new Error(`A valid score for ${feature} is required for career matching.`);
  }
  return score;
}

function calculateInterestModule(
  profile: CareerProfile,
  allScores: AssessmentFeatureScores,
  riasecScores: ReadonlyMap<RiasecCode, number>,
): { module: ModuleScore; topInterests: CareerMatch['studentTopInterests'] } {
  const orders = getPossibleTopThreeOrders(riasecScores);
  const careerCodes = profile.hollandCode.split('-');
  let scoreTotal = 0;
  for (const order of orders) {
    order.forEach((code, index) => {
      const letterScore = hollandLetterSimilarity(code, careerCodes[index]) / 3 / orders.length;
      scoreTotal += letterScore;
    });
  }
  const cutoff = [...riasecScores.values()].sort((left, right) => right - left)[2];
  const candidates = RIASEC_HEXAGON_ORDER
    .filter(code => (riasecScores.get(code) ?? -1) >= cutoff)
    .map(code => ({
      feature: RIASEC_FEATURE_BY_CODE[code],
      dimension: RIASEC_DIMENSION_BY_CODE[code],
      code,
      score: getRequiredScore(allScores, RIASEC_FEATURE_BY_CODE[code]),
      tiedAtCutoff: (riasecScores.get(code) ?? -1) === cutoff
        && [...riasecScores.values()].filter(value => value === cutoff).length > 1,
    }))
    .sort((left, right) => right.score - left.score
      || RIASEC_HEXAGON_ORDER.indexOf(left.code) - RIASEC_HEXAGON_ORDER.indexOf(right.code));

  return {
    module: {
      score: scoreTotal,
      features: [...riasecScores.keys()].map(code => RIASEC_FEATURE_BY_CODE[code]),
    },
    topInterests: candidates,
  };
}

function getModuleMedian(features: readonly AssessmentFeature[], scores: AssessmentFeatureScores): number | null {
  const values = features.map(feature => scores[feature]?.score).filter(isValidScore).sort((a, b) => a - b);
  if (values.length === 0) return null;
  const middle = Math.floor(values.length / 2);
  return values.length % 2 === 1 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
}

function relativeStanding(feature: AssessmentFeature, score: number, scores: AssessmentFeatureScores): CareerDriverEvidence['relativeStanding'] {
  const median = getModuleMedian(FEATURES_BY_MODULE[getModuleForFeature(feature)], scores);
  if (median === null || score === median) return 'near_midpoint';
  return score > median ? 'above_midpoint' : 'below_midpoint';
}

function driverAction(feature: AssessmentFeature, project: string): string {
  return `Explore ${FEATURE_LABELS[feature]} through this suggested activity: ${project}`;
}

function averageModule(
  features: readonly AssessmentFeature[],
  scores: AssessmentFeatureScores,
): ModuleScore | null {
  if (features.length === 0) return null;
  const values = features.map(feature => scores[feature]?.score);
  if (values.some(value => !isValidScore(value))) return null;
  const validValues = values.filter(isValidScore);
  return {
    score: validValues.reduce((total, value) => total + value, 0) / features.length,
    features,
  };
}

function calculatePersonalityModule(
  profile: CareerProfile,
  scores: AssessmentFeatureScores,
): ModuleScore | null {
  return averageModule(profile.personalityDrivers, scores);
}

function buildEvidence(
  feature: AssessmentFeature,
  score: number,
  driverType: CareerDriverEvidence['driverType'],
  profile: CareerProfile,
  scores: AssessmentFeatureScores,
): CareerDriverEvidence {
  return {
    feature,
    dimension: FEATURE_LABELS[feature],
    score,
    relativeStanding: relativeStanding(feature, score, scores),
    driverType,
    developmentAction: driverAction(feature, profile.practicalProjects[0]),
  };
}

function buildGapAnalysis(
  profile: CareerProfile,
  evidence: {
    aptitude: CareerDriverEvidence[];
    personality: CareerDriverEvidence[];
    softSkills: CareerDriverEvidence[];
    adaptability: CareerDriverEvidence[];
    interests: CareerMatch['studentTopInterests'];
  },
): CareerGapAnalysis {
  const allEvidence = [
    ...evidence.aptitude,
    ...evidence.personality,
    ...evidence.softSkills,
    ...evidence.adaptability,
  ];
  const currentStrengths = [...allEvidence]
    .filter(item => item.relativeStanding === 'above_midpoint')
    .sort((left, right) => right.score - left.score || left.feature.localeCompare(right.feature))
    .slice(0, 4);
  const aptitudeGaps = evidence.aptitude
    .filter(item => item.relativeStanding === 'below_midpoint')
    .sort((left, right) => left.score - right.score || left.feature.localeCompare(right.feature));
  const dominantIsInTopInterests = evidence.interests.some(item => item.feature === profile.dominantInterest);
  const interestMismatchAlerts: string[] = [];
  if (dominantIsInTopInterests && aptitudeGaps.length > 0) {
    interestMismatchAlerts.push(
      `The student's dominant ${FEATURE_LABELS[profile.dominantInterest]} interest is prominent, while ${aptitudeGaps.map(item => item.dimension).join(', ')} is relatively lower in their own aptitude profile. Retain the career as an option and treat those gates as areas to strengthen, not disqualifiers.`,
    );
  }
  const strongerGates = evidence.aptitude.filter(item => item.relativeStanding === 'above_midpoint');
  if (!dominantIsInTopInterests && strongerGates.length > 0) {
    interestMismatchAlerts.push(
      `${strongerGates.map(item => item.dimension).join(', ')} is relatively strong, but the career's dominant ${FEATURE_LABELS[profile.dominantInterest]} interest is not in the student's tie-aware top-interest set. Ability alone does not establish interest fit.`,
    );
  }

  const belowCount = allEvidence.filter(item => item.relativeStanding === 'below_midpoint').length;
  const priority: CareerGapAnalysis['priority'] = belowCount >= 3 ? 'High' : belowCount > 0 ? 'Medium' : 'Low';
  return {
    currentStrengths,
    aptitudeGaps,
    interestMismatchAlerts,
    personalityDevelopment: evidence.personality.filter(item => item.relativeStanding === 'below_midpoint'),
    adaptabilityOpportunities: evidence.adaptability.filter(item => item.relativeStanding === 'below_midpoint'),
    softSkillDevelopment: evidence.softSkills.filter(item => item.relativeStanding === 'below_midpoint'),
    priority,
    supportiveSummary: `These relative comparisons are development prompts, not limitations. The profile uses only its mapped drivers; no numerical cutoffs or ability verdicts are applied. Suggested activities are provisional and should be discussed with a counsellor.`,
  };
}

function evaluateProfile(
  profile: CareerProfile,
  scores: AssessmentFeatureScores,
  context?: EducationContext,
): ProfileEvaluation {
  const missingFeatures = new Set<AssessmentFeature>();
  const riasecScores = readRiasecScores(scores);
  if (!riasecScores) {
    for (const feature of FEATURES_BY_MODULE.interest) {
      if (!isValidScore(scores[feature]?.score)) missingFeatures.add(feature);
    }
  }
  for (const feature of [
    ...profile.aptitudeGates,
    ...profile.personalityDrivers,
    ...profile.softSkillDrivers,
    ...profile.adaptabilityDrivers,
  ]) {
    if (!isValidScore(scores[feature]?.score)) missingFeatures.add(feature);
  }
  if (!riasecScores || missingFeatures.size > 0) {
    return { missingFeatures: [...missingFeatures] };
  }

  const { module: interestModule, topInterests } = calculateInterestModule(profile, scores, riasecScores);
  const aptitudeModule = averageModule(profile.aptitudeGates, scores);
  const personalityModule = calculatePersonalityModule(profile, scores);
  const adaptabilityModule = averageModule(profile.adaptabilityDrivers, scores);
  const softSkillsModule = averageModule(profile.softSkillDrivers, scores);
  if (!aptitudeModule) return { missingFeatures: [] };

  const moduleScores: Partial<Record<TestId, ModuleScore>> = {
    interest: interestModule,
    skills: aptitudeModule,
  };
  if (personalityModule) moduleScores.personality = personalityModule;
  if (adaptabilityModule) moduleScores.adaptability = adaptabilityModule;
  if (softSkillsModule) moduleScores['soft-skills'] = softSkillsModule;
  const activeWeights = MODULES.reduce((total, module) => total + (moduleScores[module] ? MODULE_WEIGHTS[module] : 0), 0);
  const finalScore = MODULES.reduce((total, module) =>
    total + (moduleScores[module]?.score ?? 0) * (moduleScores[module] ? MODULE_WEIGHTS[module] : 0),
  0) / activeWeights;

  const roundedMatch = Math.round(finalScore * 100) / 100;
  const moduleAlignments: CareerModuleAlignment[] = MODULES.map(module => {
    const moduleScore = moduleScores[module];
    return {
      module,
      score: moduleScore ? Math.round(moduleScore.score * 100) / 100 : null,
      features: moduleScore ? [...moduleScore.features] : [],
    };
  });

  const makeEvidence = (
    features: readonly AssessmentFeature[],
    driverType: CareerDriverEvidence['driverType'],
  ) => features.map(feature => buildEvidence(
    feature,
    getRequiredScore(scores, feature),
    driverType,
    profile,
    scores,
  ));
  const interestEvidence = topInterests.map(item => buildEvidence(
    item.feature,
    item.score,
    'RIASEC interest',
    profile,
    scores,
  ));
  const aptitudeEvidence = makeEvidence(profile.aptitudeGates, 'Aptitude gate');
  const personalityEvidence = profile.personalityDrivers.map(feature => buildEvidence(
    feature,
    getRequiredScore(scores, feature),
    'Personality driver',
    profile,
    scores,
  ));
  const softSkillEvidence = makeEvidence(profile.softSkillDrivers, 'Soft-skill driver');
  const adaptabilityEvidence = makeEvidence(profile.adaptabilityDrivers, 'Adaptability consideration');

  const interestMatches = interestEvidence.filter(item =>
    profile.hollandCode.split('-').some(letter =>
      hollandLetterSimilarity(item.dimension[0], letter) === 100,
    ),
  ).map(item => item.dimension);
  const strongestGates = [...aptitudeEvidence]
    .sort((left, right) => right.score - left.score || left.feature.localeCompare(right.feature))
    .slice(0, 2);
  const supportingDrivers = [...personalityEvidence, ...softSkillEvidence, ...adaptabilityEvidence]
    .sort((left, right) => right.score - left.score || left.feature.localeCompare(right.feature))
    .slice(0, 2);
  const reasons = [
    `Interest congruence is ${Math.round(interestModule.score)}% under provisional hexagon scoring for career Holland code ${profile.hollandCode}; matching top interests include ${interestMatches.join(', ') || 'adjacent or tied interests'}.`,
    `Aptitude gates average ${aptitudeModule.score.toFixed(1)}/100; strongest listed gates are ${strongestGates.map(item => `${item.dimension} ${item.score.toFixed(1)}`).join(', ')}. These are exploratory signals, not pass/fail thresholds.`,
    `Supporting drivers include ${supportingDrivers.map(item => `${item.dimension} ${item.score.toFixed(1)}`).join(', ')}. Personality, adaptability, and soft-skill self-reports are not proof of competence.`,
  ];
  const allMappedEvidence = [
    ...aptitudeEvidence,
    ...personalityEvidence,
    ...softSkillEvidence,
    ...adaptabilityEvidence,
  ];
  const lowestEvidence = [...allMappedEvidence]
    .filter(item => item.relativeStanding === 'below_midpoint')
    .sort((left, right) => left.score - right.score || left.feature.localeCompare(right.feature))[0];
  const workingAgainst = lowestEvidence ? [lowestEvidence] : [];
  const gapAnalysis = buildGapAnalysis(profile, {
    aptitude: aptitudeEvidence,
    personality: personalityEvidence,
    softSkills: softSkillEvidence,
    adaptability: adaptabilityEvidence,
    interests: topInterests,
  });
  const routeStatus = getCareerRouteStatus(profile.educationRouteFromSource, profile.class10Pathways, context);

  return {
    missingFeatures: [],
    rankedRecommendation: {
      unroundedMatch: finalScore,
      recommendation: {
        id: profile.id,
        rank: 0,
        sourceNumber: profile.sourceNumber,
        name: profile.name,
        cluster: profile.cluster,
        clusterName: profile.clusterName,
        hollandCode: profile.hollandCode,
        dominantInterest: profile.dominantInterest,
        supportingInterests: [...profile.supportingInterests],
        studentTopInterests: topInterests,
        aptitudeGates: aptitudeEvidence,
        personalityDrivers: personalityEvidence,
        softSkillDrivers: softSkillEvidence,
        adaptabilityDrivers: adaptabilityEvidence,
        interestCongruence: Math.round(interestModule.score * 100) / 100,
        aptitudeCompatibility: Math.round(aptitudeModule.score * 100) / 100,
        description: profile.description,
        profileStatus: profile.profileStatus,
        match: roundedMatch,
        moduleAlignments,
        drivingFactors: [...allMappedEvidence]
          .sort((left, right) => right.score - left.score || left.feature.localeCompare(right.feature))
          .slice(0, 3),
        reasons,
        workingAgainst,
        gapAnalysis,
        class10Pathways: [...profile.class10Pathways],
        typicalClass11Subjects: [...profile.typicalClass11Subjects],
        educationRouteFromSource: profile.educationRouteFromSource,
        postClass12Route: profile.postClass12Route,
        entranceQualifications: [...profile.entranceQualifications],
        professionalSkillsToExplore: [...profile.professionalSkillsToExplore],
        typicalResponsibilities: [...profile.typicalResponsibilities],
        relatedRoles: [...profile.relatedRoles],
        developmentActivities: [...profile.developmentActivities],
        practicalProjects: [...profile.practicalProjects],
        mappingRationale: profile.mappingRationale,
        mappingReviewNotes: [...profile.mappingReviewNotes],
        sourceDocument: profile.sourceDocument,
        sourcePage: profile.sourcePage,
        verificationStatus: profile.verificationStatus,
        routeStatus,
      },
    },
  };
}

export function evaluateCareerProfile(
  profile: CareerProfile,
  scores: AssessmentFeatureScores,
  context?: EducationContext,
): CareerMatch | null {
  return evaluateProfile(profile, scores, context).rankedRecommendation?.recommendation ?? null;
}

export function getCareerRecommendations(
  scores: AssessmentFeatureScores,
  profiles: readonly CareerProfile[] = CAREER_PROFILES,
  context?: EducationContext,
): CareerRecommendationResult {
  const validation = validateCareerProfiles(profiles);
  if (!validation.valid) {
    throw new Error(`Revised career catalogue is invalid: ${validation.issues.join(' ')}`);
  }

  const eligible: NonNullable<ProfileEvaluation['rankedRecommendation']>[] = [];
  const unavailableFeatures = new Set<AssessmentFeature>();
  for (const profile of profiles) {
    const result = evaluateProfile(profile, scores, context);
    result.missingFeatures.forEach(feature => unavailableFeatures.add(feature));
    if (result.rankedRecommendation) eligible.push(result.rankedRecommendation);
  }
  eligible.sort((left, right) =>
    right.unroundedMatch - left.unroundedMatch
    || left.recommendation.id.localeCompare(right.recommendation.id),
  );
  const recommendations = eligible.slice(0, 5).map(({ recommendation }, index) => ({
    ...recommendation,
    rank: index + 1,
  }));
  const pathwayRecommendations = getPathwayRecommendations(scores, context);

  let status: CareerRecommendationStatus = 'complete';
  let message = context?.stage === 'class12'
    ? 'Five provisional matches are ranked by compatibility score. Subject-route notes are indicative, not eligibility decisions.'
    : 'Five provisional matches were scored from the available mapped dimensions. Scores are not probabilities of success.';
  if (eligible.length === 0) {
    status = 'no_eligible_profiles';
    message = unavailableFeatures.size > 0
      ? `No profile has valid data for every mapped requirement. Missing or invalid dimensions include ${[...unavailableFeatures].map(feature => FEATURE_LABELS[feature]).join(', ')}. Scores were not treated as zero.`
      : 'No eligible revised career profiles are available.';
  } else if (eligible.length < 5 || unavailableFeatures.size > 0) {
    status = 'insufficient_data';
    const missing = [...unavailableFeatures].map(feature => FEATURE_LABELS[feature]).join(', ');
    message = eligible.length < 5
      ? `Only ${eligible.length} of ${profiles.length} profiles have complete valid mapped data, so fewer than five matches are shown. Missing or invalid dimensions include ${missing}. Scores were not treated as zero.`
      : `Five matches are available, but profiles requiring missing or invalid mapped dimensions were excluded: ${missing}. These matches remain provisional.`;
  }

  return {
    status,
    message,
    eligibleCareerCount: eligible.length,
    profileCount: profiles.length,
    recommendations,
    pathwayRecommendations,
  };
}

export { FEATURE_LABELS, MODULES, MODULE_WEIGHTS };
