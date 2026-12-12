import {
  AssessmentResult,
  AssessmentResultLoadState,
  CareerDriverEvidence,
  CareerMatch,
  RiasecDimension,
} from '../types';

export const RIASEC_DIMENSIONS: readonly RiasecDimension[] = [
  'Realistic',
  'Investigative',
  'Artistic',
  'Social',
  'Enterprising',
  'Conventional',
];

export interface RiasecReportDimension {
  dimension: RiasecDimension;
  rawCount: number | null;
  normalizedScore: number | null;
}

export interface RiasecReportData {
  dimensions: RiasecReportDimension[];
  topDimensions: RiasecDimension[];
  answeredCount: number | null;
  unansweredCount: number | null;
  invalidCount: number | null;
  responseComplete: boolean;
  scoresComplete: boolean;
  isComplete: boolean;
  hollandCode: string;
  profileSummary: string;
}

export type ResultDisplayState = 'loading' | 'available' | 'unavailable' | 'error';

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNormalizedRiasecScore(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0 && value <= 100;
}

function isCompleteRiasecScoreSet(value: unknown): value is Record<RiasecDimension, number> {
  return isRecord(value)
    && Object.keys(value).length === RIASEC_DIMENSIONS.length
    && RIASEC_DIMENSIONS.every(dimension =>
      Object.prototype.hasOwnProperty.call(value, dimension)
      && isNormalizedRiasecScore(value[dimension]),
    );
}

function getTieGroupsAtOrAboveCutoff(
  ranked: { dimension: RiasecDimension; score: number }[],
): { dimensions: RiasecDimension[]; score: number }[] {
  const cutoff = ranked[2].score;
  const groups = new Map<number, RiasecDimension[]>();
  for (const item of ranked) {
    if (item.score < cutoff) continue;
    const dimensions = groups.get(item.score) ?? [];
    dimensions.push(item.dimension);
    groups.set(item.score, dimensions);
  }
  return [...groups.entries()]
    .filter(([, dimensions]) => dimensions.length > 1)
    .map(([score, dimensions]) => ({ dimensions, score }));
}

export function buildRiasecReportData(
  result: AssessmentResult | null | undefined,
): RiasecReportData | null {
  if (!result) return null;

  const rawScores: unknown = result.riasec;
  const scoreObjectIsWellFormed = isRecord(rawScores)
    && Object.keys(rawScores).every(dimension =>
      RIASEC_DIMENSIONS.some(candidate => candidate === dimension),
    );
  const dimensions = RIASEC_DIMENSIONS.map(dimension => {
    const rawCount = result.riasecRawScores?.[dimension];
    const normalizedScore = scoreObjectIsWellFormed
      && isRecord(rawScores)
      && Object.prototype.hasOwnProperty.call(rawScores, dimension)
      ? rawScores[dimension]
      : undefined;

    return {
      dimension,
      rawCount: isFiniteNumber(rawCount) ? rawCount : null,
      normalizedScore: isNormalizedRiasecScore(normalizedScore) ? normalizedScore : null,
    };
  });
  const answeredCount = isFiniteNumber(result.riasecAnsweredCount) ? result.riasecAnsweredCount : null;
  const unansweredCount = isFiniteNumber(result.riasecUnansweredCount) ? result.riasecUnansweredCount : null;
  const invalidCount = isFiniteNumber(result.riasecInvalidCount) ? result.riasecInvalidCount : null;
  const responseComplete = answeredCount === 30 && unansweredCount === 0 && invalidCount === 0;
  const scoresComplete = isCompleteRiasecScoreSet(rawScores);
  const isComplete = responseComplete && scoresComplete;
  let topDimensions: RiasecDimension[] = [];
  let hollandCode = '';
  let profileSummary: string;

  if (!responseComplete) {
    profileSummary = 'RIASEC response profile is incomplete or unavailable. A final profile requires all 30 responses to be valid and answered.';
  } else if (!scoresComplete) {
    profileSummary = 'RIASEC score profile is unavailable or incomplete. No unique Holland code can be determined from these scores.';
  } else {
    const ranked = RIASEC_DIMENSIONS
      .map(dimension => ({ dimension, score: rawScores[dimension] }))
      .sort((left, right) =>
        right.score - left.score
        || RIASEC_DIMENSIONS.indexOf(left.dimension) - RIASEC_DIMENSIONS.indexOf(right.dimension),
      );
    const uniqueScores = new Set(ranked.map(item => item.score));
    if (uniqueScores.size === 1) {
      profileSummary = `Flat RIASEC profile: all six dimensions have an equal score of ${ranked[0].score}. No unique Holland code can be determined from these scores.`;
    } else {
      const tiedGroups = getTieGroupsAtOrAboveCutoff(ranked);
      if (tiedGroups.length > 0) {
        const tiedDimensions = tiedGroups
          .map(group => {
            const names = group.dimensions.length > 2
              ? `${group.dimensions.slice(0, -1).join(', ')}, and ${group.dimensions[group.dimensions.length - 1]}`
              : group.dimensions.join(' and ');
            return `${names} (${group.score})`;
          })
          .join('; ');
        profileSummary = `Tied interest dimensions: ${tiedDimensions}. No unique Holland code can be determined from these scores.`;
      } else {
        topDimensions = ranked.slice(0, 3).map(item => item.dimension);
        hollandCode = getHollandCode(topDimensions);
        const topScores = ranked.slice(0, 3)
          .map(item => `${item.dimension} (${item.score})`)
          .join(', ');
        profileSummary = `Top RIASEC scores: ${topScores}. Holland code ${hollandCode}.`;
      }
    }
  }

  return {
    dimensions,
    topDimensions,
    answeredCount,
    unansweredCount,
    invalidCount,
    responseComplete,
    scoresComplete,
    isComplete,
    hollandCode,
    profileSummary,
  };
}

export function getHollandCode(dimensions: readonly RiasecDimension[]): string {
  const initials: Record<RiasecDimension, string> = {
    Realistic: 'R',
    Investigative: 'I',
    Artistic: 'A',
    Social: 'S',
    Enterprising: 'E',
    Conventional: 'C',
  };
  return dimensions.slice(0, 3).map(dimension => initials[dimension]).join('');
}

export function getResultDisplayState(
  hasResult: AssessmentResult | null | undefined,
  loadState: AssessmentResultLoadState,
): ResultDisplayState {
  if (hasResult) return 'available';
  if (loadState === 'error') return 'error';
  if (loadState === 'unavailable') return 'unavailable';
  return 'loading';
}

export function getResultDisplayMessage(state: ResultDisplayState): string {
  if (state === 'loading') return 'Loading your saved assessment result.';
  if (state === 'error') return 'The saved assessment result could not be retrieved. Please refresh and try again.';
  if (state === 'available') return 'Your assessment result is available.';
  return 'No saved assessment result is available in this browser. Complete an assessment to create a report.';
}

export function getCanonicalCareerRecommendations(
  result: AssessmentResult | null | undefined,
) {
  return result?.topCareers ?? [];
}

export function hasConsistentCareerRecommendationOrder(
  recommendations: readonly CareerMatch[],
): boolean {
  return recommendations.every((career, index) =>
    index === 0 || career.rank > recommendations[index - 1].rank,
  );
}

export function getRecommendedCareerById(
  recommendations: readonly CareerMatch[],
  careerId: string | null | undefined,
): CareerMatch | undefined {
  return recommendations.find(career => career.id === careerId);
}

export function formatCareerMatchPercentage(match: number): string {
  return `${match}%`;
}

export interface CareerSkillGapData {
  relevantDimensions: CareerDriverEvidence[];
  currentStrengths: CareerDriverEvidence[];
  developmentAreas: CareerDriverEvidence[];
}

function uniqueEvidence(evidence: CareerDriverEvidence[]): CareerDriverEvidence[] {
  const seen = new Set<string>();
  return evidence.filter(item => {
    if (seen.has(item.feature)) return false;
    seen.add(item.feature);
    return true;
  });
}

export function getCareerSkillGapData(career: CareerMatch): CareerSkillGapData {
  const developmentAreas = [
    ...career.gapAnalysis.aptitudeGaps,
    ...career.gapAnalysis.personalityDevelopment,
    ...career.gapAnalysis.adaptabilityOpportunities,
    ...career.gapAnalysis.softSkillDevelopment,
  ];

  return {
    relevantDimensions: uniqueEvidence([
      ...career.aptitudeGates,
      ...career.personalityDrivers,
      ...career.adaptabilityDrivers,
      ...career.softSkillDrivers,
    ]),
    currentStrengths: uniqueEvidence(career.gapAnalysis.currentStrengths),
    developmentAreas: uniqueEvidence(developmentAreas),
  };
}

export interface CareerLearningRoadmap {
  title: string;
  steps: string[];
  stages: { title: string; activities: string[] }[];
  resource?: { label: string; url: string };
}

const ROADMAP_SH_RESOURCES = [
  { pattern: /\bcyber(?:security| security)|information security|security analyst\b/i, label: 'Cyber Security roadmap', url: 'https://roadmap.sh/cyber-security' },
  { pattern: /\bdata scientist|machine learning|artificial intelligence|ai engineer\b/i, label: 'AI and Data Scientist roadmap', url: 'https://roadmap.sh/ai-data-scientist' },
  { pattern: /\bdata analyst|data analysis|business intelligence\b/i, label: 'Data Analyst roadmap', url: 'https://roadmap.sh/data-analyst' },
  { pattern: /\bfront.?end|web developer|ui developer\b/i, label: 'Frontend Developer roadmap', url: 'https://roadmap.sh/frontend' },
  { pattern: /\bback.?end|api developer|server-side developer\b/i, label: 'Backend Developer roadmap', url: 'https://roadmap.sh/backend' },
  { pattern: /\bdevops|site reliability|cloud operations\b/i, label: 'DevOps roadmap', url: 'https://roadmap.sh/devops' },
] as const;

export function getCareerLearningRoadmap(career: {
  name: string;
  professionalSkillsToExplore: readonly string[];
  developmentActivities: readonly string[];
  practicalProjects: readonly string[];
}): CareerLearningRoadmap {
  const resource = ROADMAP_SH_RESOURCES.find(item => item.pattern.test(career.name));
  const skills = career.professionalSkillsToExplore.slice(0, 3);
  const activities = career.developmentActivities.slice(0, 2);
  const projects = career.practicalProjects.slice(0, 2);
  const stages = [
    { title: 'Build foundations', activities: skills.map(skill => `Explore ${skill.toLowerCase()}.`) },
    { title: 'Learn from the field', activities },
    { title: 'Try a project', activities: projects },
  ].filter(stage => stage.activities.length > 0);
  const steps = stages.flatMap(stage => stage.activities);

  return {
    title: resource ? 'Suggested roadmap.sh resource' : 'Suggested learning path',
    steps: steps.length > 0 ? steps : ['Ask a teacher or counsellor about a supervised way to explore this career.'],
    stages: stages.length > 0
      ? stages
      : [{ title: 'Explore', activities: ['Ask a teacher or counsellor about a supervised way to explore this career.'] }],
    resource: resource ? { label: resource.label, url: resource.url } : undefined,
  };
}
