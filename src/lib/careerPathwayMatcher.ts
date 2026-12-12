import {
  AssessmentFeature,
  AssessmentFeatureScores,
  CareerPathwayRecommendations,
  CareerPathwayRecommendation,
  CareerRouteStatus,
  EducationContext,
} from '../types';
import {
  CAREER_PATHWAY_PROFILES,
  CAREER_PATHWAY_WEIGHT_HYPOTHESIS,
  PATHWAY_MARGIN_SMALL_THRESHOLD,
  CareerPathwayId,
} from './careerPathwayData';
import { CAREER_PROFILES } from './careerProfiles';

function averageFeatures(
  features: readonly AssessmentFeature[],
  scores: AssessmentFeatureScores,
): number | null {
  if (features.length === 0) return null;
  const values: number[] = [];
  for (const feature of features) {
    const value = scores[feature]?.score;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) return null;
    values.push(value);
  }
  return values.reduce((total, value) => total + value, 0) / values.length;
}

function scorePathway(id: CareerPathwayId, scores: AssessmentFeatureScores): number | null {
  if (id === 'S3') {
    const pcm = scorePathway('S1', scores);
    const pcb = scorePathway('S2', scores);
    return pcm === null || pcb === null ? null : Math.min(pcm, pcb);
  }
  const pathway = CAREER_PATHWAY_PROFILES.find(item => item.id === id);
  if (!pathway) return null;

  const moduleScores = [
    { weight: CAREER_PATHWAY_WEIGHT_HYPOTHESIS.interest, score: averageFeatures(pathway.interestFeatures, scores) },
    { weight: CAREER_PATHWAY_WEIGHT_HYPOTHESIS.aptitude, score: averageFeatures(pathway.aptitudeFeatures, scores) },
    { weight: CAREER_PATHWAY_WEIGHT_HYPOTHESIS.personality, score: averageFeatures(pathway.personalityFeatures, scores) },
    { weight: CAREER_PATHWAY_WEIGHT_HYPOTHESIS.adaptability, score: averageFeatures(pathway.adaptabilityFeatures, scores) },
    { weight: CAREER_PATHWAY_WEIGHT_HYPOTHESIS.softSkills, score: averageFeatures(pathway.softSkillFeatures, scores) },
  ].filter(item => item.score !== null);
  const hasCoreModules = moduleScores.some(item => item.weight === CAREER_PATHWAY_WEIGHT_HYPOTHESIS.interest)
    && moduleScores.some(item => item.weight === CAREER_PATHWAY_WEIGHT_HYPOTHESIS.aptitude);
  if (!hasCoreModules) return null;
  const weightTotal = moduleScores.reduce((total, item) => total + item.weight, 0);
  return moduleScores.reduce((total, item) => total + (item.score ?? 0) * item.weight, 0) / weightTotal;
}

function careerNamesForPathway(id: CareerPathwayId): string[] {
  if (id === 'S3') {
    const first = new Set(CAREER_PATHWAY_PROFILES.find(pathway => pathway.id === 'S1')?.careerNumbers ?? []);
    return CAREER_PROFILES
      .filter(profile => first.has(profile.sourceNumber)
        && (CAREER_PATHWAY_PROFILES.find(pathway => pathway.id === 'S2')?.careerNumbers.includes(profile.sourceNumber) ?? false))
      .map(profile => profile.name);
  }
  const pathway = CAREER_PATHWAY_PROFILES.find(item => item.id === id);
  return CAREER_PROFILES
    .filter(profile => pathway?.careerNumbers.includes(profile.sourceNumber))
    .map(profile => profile.name);
}

function pathwayExplanation(id: CareerPathwayId, score: number, sharedNames: readonly string[]): string {
  if (id === 'S3') {
    return `PCMB is a broad option only when both the PCM and PCB pathway signals support it. Its displayed score uses the lower of those two pathway scores (${score.toFixed(1)}), so one strong side cannot conceal a weaker side. This provisional comparison is not an admission prediction. Shared source-listed careers include ${sharedNames.slice(0, 5).join(', ') || 'none listed'}.`;
  }
  return `This provisional pathway profile aligns with the selected RIASEC, aptitude, and supporting-driver signals (${score.toFixed(1)}/100). It is one option to explore, not a single prescribed stream.`;
}

function getOpenClass12Pathways(context: EducationContext): CareerPathwayId[] {
  const selected = new Set(context.class12Subjects.map(subject => subject.trim().toLowerCase()));
  const has = (subject: string) => selected.has(subject.toLowerCase());
  const open: CareerPathwayId[] = [];

  if (has('physics') && has('chemistry') && has('mathematics')) open.push('S1');
  if (has('physics') && has('chemistry') && has('biology')) open.push('S2');
  if (has('physics') && has('chemistry') && has('mathematics') && has('biology')) open.push('S3');
  if (has('accountancy') && has('business studies') && has('economics') && has('mathematics')) open.push('S4');
  if (has('accountancy') && has('business studies') && has('economics') && !has('mathematics')) open.push('S5');
  if (['history', 'political science', 'psychology', 'sociology', 'languages'].some(has)) open.push('S6');
  if (context.vocationalQualification || has('vocational / diploma / iti')) open.push('S7');
  return open;
}

export function getCareerRouteStatus(
  educationRoute: string,
  class10Pathways: readonly CareerPathwayId[],
  context?: EducationContext,
): CareerRouteStatus {
  if (!context || context.stage === 'unspecified') {
    return {
      status: 'verify',
      explanation: 'Student grade and current subjects were not provided. The source route is indicative; verify current official admission rules.',
    };
  }
  if (context.stage === 'class10') {
    return {
      status: 'verify',
      explanation: `Source-listed Class 10 pathway options: ${class10Pathways.join(', ') || 'not specified'}. Future eligibility depends on later subjects and current official rules.`,
    };
  }

  const open = getOpenClass12Pathways(context);
  const routeCodes = new Set<CareerPathwayId>();
  for (const match of educationRoute.matchAll(/\bS([1-7])(?:\s*[-–]\s*S?([1-7]))?\b/g)) {
    const start = Number(match[1]);
    const end = Number(match[2] ?? match[1]);
    for (let number = Math.min(start, end); number <= Math.max(start, end); number += 1) {
      routeCodes.add(`S${number}` as CareerPathwayId);
    }
  }
  const hasAnyRoute = /\bany\b/i.test(educationRoute);
  const needsMaths = /maths in class 12/i.test(educationRoute);
  const hasMaths = context.class12Subjects.some(subject => subject.toLowerCase() === 'mathematics');
  const matchingRoute = [...routeCodes].some(id => open.includes(id))
    || (routeCodes.size === 0 && class10Pathways.some(id => open.includes(id)));

  if (needsMaths && !hasMaths) {
    return {
      status: 'additional_qualification',
      explanation: 'The source route specifically mentions Mathematics in Class 12; the selected subjects do not include it. Verify current official eligibility and any alternate route.',
    };
  }
  if (matchingRoute || hasAnyRoute || (needsMaths && hasMaths)) {
    return {
      status: 'listed_route_matches_subjects',
      explanation: `The selected subjects align with a source-listed route (${educationRoute}). This is not a confirmation of admission eligibility; check the current official notification.`,
    };
  }
  return {
    status: 'not_listed_for_subjects',
    explanation: `The selected subjects do not match a pathway listed in this profile's source route (${educationRoute}). The career is retained as an exploratory option; check alternate qualifications and current official rules.`,
  };
}

export function getPathwayRecommendations(
  scores: AssessmentFeatureScores,
  context?: EducationContext,
): CareerPathwayRecommendations {
  if (!context || context.stage === 'unspecified') {
    return {
      status: 'not_applicable',
      message: 'Select Class 10 or Class 12 and provide current subjects where applicable to receive pathway guidance.',
      pathways: [],
      class12OpenPathwayIds: [],
      class12OpenPathways: [],
    };
  }
  if (context.stage === 'class12') {
    const open = getOpenClass12Pathways(context);
    return {
      status: open.length > 0 ? 'complete' : 'insufficient_data',
      message: open.length > 0
        ? 'Current-subject pathway matches are indicative only; entrance and eligibility rules must be verified with official sources.'
        : 'No pathway could be derived from the supplied Class 12 subjects. Careers remain visible; provide subjects or verify alternative routes.',
      pathways: [],
      class12OpenPathwayIds: open,
      class12OpenPathways: open.map(id => {
        const pathway = CAREER_PATHWAY_PROFILES.find(item => item.id === id);
        if (!pathway) throw new Error(`Unknown Class 12 pathway ${id}.`);
        return { id, name: pathway.name };
      }),
    };
  }

  const scored = CAREER_PATHWAY_PROFILES
    .filter(pathway => pathway.id !== 'S3')
    .map(pathway => ({ pathway, score: scorePathway(pathway.id, scores) }))
    .filter((item): item is { pathway: typeof CAREER_PATHWAY_PROFILES[number]; score: number } => item.score !== null);
  const pcm = scored.find(item => item.pathway.id === 'S1');
  const pcb = scored.find(item => item.pathway.id === 'S2');
  if (pcm && pcb) {
    const pcmbScore = Math.min(pcm.score, pcb.score);
    const pcmb = CAREER_PATHWAY_PROFILES.find(pathway => pathway.id === 'S3');
    if (pcmb) scored.push({ pathway: pcmb, score: pcmbScore });
  }
  scored.sort((left, right) => right.score - left.score || left.pathway.id.localeCompare(right.pathway.id));

  if (scored.length < 2) {
    return {
      status: 'insufficient_data',
      message: 'Fewer than two pathways have sufficient valid scores. No single school pathway is recommended.',
      pathways: [],
      class12OpenPathwayIds: [],
      class12OpenPathways: [],
    };
  }

  const first = scored[0];
  const second = scored[1];
  const margin = Math.round((first.score - second.score) * 100) / 100;
  const sharedCareerNames = careerNamesForPathway(first.pathway.id)
    .filter(name => careerNamesForPathway(second.pathway.id).includes(name));
  const pathways: CareerPathwayRecommendation[] = [first, second].map((item, index) => ({
    id: item.pathway.id,
    name: item.pathway.name,
    rank: index + 1,
    score: Math.round(item.score * 100) / 100,
    marginToNext: index === 0 ? margin : null,
    typicalSubjects: [...item.pathway.subjects],
    associatedCareerNames: careerNamesForPathway(item.pathway.id),
    sharedCareerNames: index === 0 && margin < PATHWAY_MARGIN_SMALL_THRESHOLD ? sharedCareerNames : [],
    explanation: margin < PATHWAY_MARGIN_SMALL_THRESHOLD
      ? `${pathwayExplanation(item.pathway.id, item.score, sharedCareerNames)} The top-two margin is only ${margin.toFixed(1)} points, a provisional small difference; compare shared options with a counsellor.`
      : pathwayExplanation(item.pathway.id, item.score, sharedCareerNames),
    provisional: true,
  }));
  return {
    status: 'complete',
    message: margin < PATHWAY_MARGIN_SMALL_THRESHOLD
      ? `Two pathways are shown. Their ${margin.toFixed(1)}-point margin is small under a provisional ${PATHWAY_MARGIN_SMALL_THRESHOLD}-point flag; neither is a forced verdict.`
      : `Two pathways are shown with a ${margin.toFixed(1)}-point margin. These are provisional options, not a forced verdict.`,
    pathways,
    class12OpenPathwayIds: [],
    class12OpenPathways: [],
  };
}

export { getOpenClass12Pathways };
