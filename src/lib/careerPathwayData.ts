import { AssessmentFeature } from '../types';

export type CareerPathwayId = 'S1' | 'S2' | 'S3' | 'S4' | 'S5' | 'S6' | 'S7';
export type EducationStage = 'class10' | 'class12' | 'unspecified';

export interface EducationContext {
  stage: EducationStage;
  class12Subjects: string[];
  vocationalQualification?: boolean;
}

export interface CareerPathwayProfile {
  id: CareerPathwayId;
  name: string;
  subjects: readonly string[];
  interestFeatures: readonly AssessmentFeature[];
  aptitudeFeatures: readonly AssessmentFeature[];
  personalityFeatures: readonly AssessmentFeature[];
  adaptabilityFeatures: readonly AssessmentFeature[];
  softSkillFeatures: readonly AssessmentFeature[];
  careerNumbers: readonly number[];
}

const range = (start: number, end: number) =>
  Array.from({ length: end - start + 1 }, (_, index) => start + index);

export const CAREER_PATHWAY_PROFILES: readonly CareerPathwayProfile[] = [
  {
    id: 'S1',
    name: 'PCM (+CS)',
    subjects: ['Physics', 'Chemistry', 'Mathematics', 'Computer Science (optional)'],
    interestFeatures: ['interest_investigative', 'interest_realistic'],
    aptitudeFeatures: ['aptitude_logical', 'aptitude_numerical', 'aptitude_spatial', 'aptitude_problem_solving'],
    personalityFeatures: ['personality_conscientiousness'],
    adaptabilityFeatures: ['adaptability_resilience', 'adaptability_learning_agility'],
    softSkillFeatures: [],
    careerNumbers: [...range(10, 24), 38, 39],
  },
  {
    id: 'S2',
    name: 'PCB',
    subjects: ['Physics', 'Chemistry', 'Biology'],
    interestFeatures: ['interest_investigative', 'interest_social', 'interest_realistic'],
    aptitudeFeatures: ['aptitude_verbal', 'aptitude_problem_solving', 'aptitude_logical'],
    personalityFeatures: ['personality_conscientiousness', 'personality_agreeableness'],
    adaptabilityFeatures: ['adaptability_resilience'],
    softSkillFeatures: [],
    careerNumbers: [...range(1, 9), 20, 21, 50, 53],
  },
  {
    id: 'S3',
    name: 'PCMB',
    subjects: ['Physics', 'Chemistry', 'Mathematics', 'Biology'],
    interestFeatures: ['interest_investigative'],
    aptitudeFeatures: ['aptitude_logical', 'aptitude_numerical', 'aptitude_problem_solving'],
    personalityFeatures: ['personality_conscientiousness'],
    adaptabilityFeatures: ['adaptability_learning_agility'],
    softSkillFeatures: [],
    careerNumbers: [],
  },
  {
    id: 'S4',
    name: 'Commerce with Mathematics',
    subjects: ['Accountancy', 'Business Studies', 'Economics', 'Mathematics'],
    interestFeatures: ['interest_enterprising', 'interest_conventional', 'interest_investigative'],
    aptitudeFeatures: ['aptitude_numerical', 'aptitude_logical'],
    personalityFeatures: ['personality_conscientiousness'],
    adaptabilityFeatures: [],
    softSkillFeatures: ['soft_decision_making', 'soft_leadership'],
    careerNumbers: range(25, 35),
  },
  {
    id: 'S5',
    name: 'Commerce without Mathematics',
    subjects: ['Accountancy', 'Business Studies', 'Economics'],
    interestFeatures: ['interest_enterprising', 'interest_conventional', 'interest_social'],
    aptitudeFeatures: ['aptitude_verbal', 'aptitude_numerical'],
    personalityFeatures: ['personality_conscientiousness'],
    adaptabilityFeatures: [],
    softSkillFeatures: ['soft_communication'],
    careerNumbers: [26, 29, 31, 33, 35, 57],
  },
  {
    id: 'S6',
    name: 'Humanities / Arts',
    subjects: ['History', 'Political Science', 'Psychology', 'Sociology', 'Languages', 'Mathematics or Economics (optional)'],
    interestFeatures: ['interest_artistic', 'interest_social', 'interest_enterprising', 'interest_investigative'],
    aptitudeFeatures: ['aptitude_verbal', 'aptitude_problem_solving'],
    personalityFeatures: ['personality_openness', 'personality_agreeableness'],
    adaptabilityFeatures: [],
    softSkillFeatures: ['soft_communication'],
    careerNumbers: [...range(36, 37), ...range(40, 53)],
  },
  {
    id: 'S7',
    name: 'Vocational / Diploma',
    subjects: ['Polytechnic or ITI after Class 10'],
    interestFeatures: ['interest_realistic', 'interest_conventional'],
    aptitudeFeatures: ['aptitude_mechanical', 'aptitude_spatial'],
    personalityFeatures: ['personality_conscientiousness'],
    adaptabilityFeatures: ['adaptability_initiative'],
    softSkillFeatures: ['soft_responsibility'],
    careerNumbers: range(54, 60),
  },
];

export const CAREER_PATHWAY_WEIGHT_HYPOTHESIS = {
  interest: 40,
  aptitude: 30,
  personality: 10,
  adaptability: 10,
  softSkills: 10,
} as const;

export const PATHWAY_MARGIN_SMALL_THRESHOLD = 5;

export const CLASS12_SUBJECT_OPTIONS = [
  'Physics',
  'Chemistry',
  'Mathematics',
  'Biology',
  'Computer Science',
  'Accountancy',
  'Business Studies',
  'Economics',
  'History',
  'Political Science',
  'Psychology',
  'Sociology',
  'Languages',
  'Vocational / Diploma / ITI',
] as const;

export const CAREER_CATALOGUE_SOURCE =
  'Career Mapping for the 27-Vector Psychometric Assessment (1).pdf';

export const CAREER_CLUSTER_SOURCE_RATIONALES: Readonly<Record<string, string>> = {
  health: 'The source frames this cluster around Investigative or Social interest, biology aptitude, conscientiousness, resilience, and responsibility; it notes long training and emotional load.',
  engineering: 'The source emphasizes Investigative and Realistic interest with Logical, Numerical, Spatial, and Mechanical aptitude; it states that adaptability and learning agility matter as technology changes.',
  science: 'The source emphasizes Investigative interest with Logical, Numerical, and Problem-solving aptitude, and notes that these routes need not require high Realistic or Mechanical results.',
  commerce: 'The source emphasizes Enterprising and Conventional interest, Numerical aptitude, decision-making, responsibility, and leadership; it notes stronger Extraversion relevance in management and sales roles.',
  law: 'The source emphasizes Enterprising, Investigative, and Social interest with Verbal reasoning, and highlights reading, argument, and judgement.',
  creative: 'The source emphasizes Artistic interest, Openness, and Spatial or Verbal aptitude.',
  education: 'The source emphasizes Social interest, Agreeableness, Communication, and Teamwork.',
  vocational: 'The source emphasizes Realistic and Conventional interest with Mechanical and Spatial aptitude, and presents these as hands-on routes that can begin after Class 10.',
};

export const CAREER_PATHWAY_SOURCE_NOTE =
  'Pathway definitions and career-number associations transcribed from page 5 of the revised source. They are indicative; current admission, subject, state, and exam rules require official verification.';
