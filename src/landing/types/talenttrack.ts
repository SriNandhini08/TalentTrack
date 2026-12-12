export type DimensionId =
  | 'interests'
  | 'aptitude'
  | 'personality'
  | 'adaptability'
  | 'soft-skills';

export interface DimensionItem {
  id: DimensionId;
  index: string;
  name: string;
  question: string;
  summary: string;
  whatItReveals: string[];
  sampleReflectionPrompt: string;
  sampleOptions: string[];
  pathwayTag: string;
}

export interface RiasecTheme {
  letter: 'R' | 'I' | 'A' | 'S' | 'E' | 'C';
  name: string;
  shortTag: string;
  description: string;
  everydayExamples: string[];
  sampleScore: number;
}

export interface MappingStage {
  step: string;
  title: string;
  description: string;
  outcome: string;
}

export interface JourneyStep {
  id: string;
  label: string;
  caption: string;
  detail: string;
}

export interface ReportSectionTab {
  id:
    | 'overview'
    | 'modules'
    | 'riasec'
    | 'aptitude'
    | 'personality'
    | 'adaptability'
    | 'soft-skills'
    | 'careers'
    | 'pdf';
  label: string;
}

export interface ReportMetric {
  label: string;
  score: number;
}

export interface SampleCareerDirection {
  rank: string;
  title: string;
  matchPct: string;
  field: string;
  streamRoute: string;
  whatItIs: string;
  firstStep: string;
  learningPath: string[];
  freeTools: string[];
  ugColleges: string[];
  pgColleges: string[];
  skillGapNote: string;
  developmentPriority: string;
}
