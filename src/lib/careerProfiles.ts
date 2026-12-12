import { AssessmentFeature } from '../types';
import {
  CAREER_CATALOGUE_SOURCE,
  CAREER_CLUSTER_SOURCE_RATIONALES,
  CAREER_PATHWAY_PROFILES,
  CareerPathwayId,
} from './careerPathwayData';
import { getCareerProfileModuleMappings } from './careerMappingModel';
import type { CareerProfileModuleMappings } from './careerMappingModel';

export type CareerProfileStatus = 'PROVISIONAL';
export type CareerClusterId =
  | 'health'
  | 'engineering'
  | 'science'
  | 'commerce'
  | 'law'
  | 'creative'
  | 'education'
  | 'vocational';

export interface CareerProfile {
  id: string;
  sourceNumber: number;
  name: string;
  cluster: CareerClusterId;
  clusterName: string;
  hollandCode: string;
  dominantInterest: AssessmentFeature;
  supportingInterests: readonly AssessmentFeature[];
  aptitudeGates: readonly AssessmentFeature[];
  personalityDrivers: readonly AssessmentFeature[];
  softSkillDrivers: readonly AssessmentFeature[];
  adaptabilityDrivers: readonly AssessmentFeature[];
  adaptabilityNote: string;
  class10Pathways: readonly CareerPathwayId[];
  typicalClass11Subjects: readonly string[];
  postClass12Route: string;
  entranceQualifications: readonly string[];
  educationRouteFromSource: string;
  requiredSkillsFromAssessment: readonly string[];
  professionalSkillsToExplore: readonly string[];
  description: string;
  typicalResponsibilities: readonly string[];
  relatedRoles: readonly string[];
  developmentActivities: readonly string[];
  practicalProjects: readonly string[];
  mappingRationale: string;
  mappingReviewNotes: readonly string[];
  /** Absent on legacy profiles; absence does not mean a module is not applicable. */
  moduleMappings?: CareerProfileModuleMappings;
  sourceDocument: string;
  sourcePage: number;
  verificationStatus: 'SOURCE_TRANSCRIBED; CURRENT_RULES_UNVERIFIED';
  profileStatus: CareerProfileStatus;
}

type RawCareerRow = readonly [
  number,
  CareerClusterId,
  string,
  string,
  string,
  string,
  string,
];

const CAREER_CLUSTER_NAMES: Readonly<Record<CareerClusterId, string>> = {
  health: 'Health and Life Sciences',
  engineering: 'Engineering and Technology',
  science: 'Pure Science and Quantitative Research',
  commerce: 'Commerce, Finance and Business',
  law: 'Law, Governance and Security',
  creative: 'Creative and Design',
  education: 'Education and Human Services',
  vocational: 'Skilled Technical and Vocational',
};

const CAREER_ROLE_CONTEXT: Readonly<Record<CareerClusterId, {
  description: string;
  responsibilities: readonly string[];
  professionalSkills: readonly string[];
  activities: readonly string[];
  projects: readonly string[];
}>> = {
  health: {
    description: 'A provisional exploration summary for health and life-science work. Specific duties vary by specialty, qualification, and workplace.',
    responsibilities: ['Apply role-specific health or life-science knowledge', 'Follow safety, privacy, and ethical procedures', 'Communicate with people and multidisciplinary teams'],
    professionalSkills: ['Health or biological-science foundations', 'Careful and ethical practice', 'Collaborative communication'],
    activities: ['Interview a qualified practitioner about training and day-to-day work', 'Compare official course curricula and supervised-practice requirements'],
    projects: ['Prepare an evidence-based health-science explainer using reputable public sources', 'Create a non-clinical process or prototype and document its safety assumptions'],
  },
  engineering: {
    description: 'A provisional exploration summary for engineering and technology work. Specific duties vary by discipline and employer.',
    responsibilities: ['Analyze, design, build, secure, or maintain technical systems', 'Test performance and document limitations', 'Coordinate work across technical disciplines'],
    professionalSkills: ['Discipline-specific technical fundamentals', 'Testing and structured problem solving', 'Technical documentation'],
    activities: ['Compare accredited course syllabi and laboratory content', 'Attend a supervised engineering or technology workshop'],
    projects: ['Build a low-risk prototype or simulation and record test results', 'Analyze a public technical dataset and explain assumptions'],
  },
  science: {
    description: 'A provisional exploration summary for scientific and quantitative research. Specific duties vary by research field.',
    responsibilities: ['Form questions and examine evidence', 'Use quantitative or scientific methods', 'Communicate findings, uncertainty, and limitations'],
    professionalSkills: ['Mathematics or subject-science foundations', 'Research methods and data analysis', 'Evidence-based writing'],
    activities: ['Read a public research abstract and identify its question and limitations', 'Attend a university or science-club demonstration'],
    projects: ['Reproduce a simple public-data analysis with a methods note', 'Design a small safe investigation and report uncertainty'],
  },
  commerce: {
    description: 'A provisional exploration summary for commerce, finance, and business work. Specific duties vary by role and regulation.',
    responsibilities: ['Use business or financial information to inform decisions', 'Communicate with clients, teams, or stakeholders', 'Follow applicable ethical, reporting, and compliance practices'],
    professionalSkills: ['Numeracy and business literacy', 'Clear written and spoken communication', 'Ethical decision-making'],
    activities: ['Compare official professional-body course and qualification routes', 'Prepare a supervised case-study discussion with stated assumptions'],
    projects: ['Create a simple budget or market analysis with transparent assumptions', 'Prepare a mock decision brief from a public dataset'],
  },
  law: {
    description: 'A provisional exploration summary for law, governance, and security work. Specific duties and entry rules vary by role.',
    responsibilities: ['Read and assess evidence, rules, or public information', 'Communicate arguments and decisions clearly', 'Work within ethical and accountability requirements'],
    professionalSkills: ['Reading and evidence analysis', 'Verbal and written communication', 'Ethical judgement'],
    activities: ['Attend a public court, policy, or civic-learning session where permitted', 'Review official eligibility and licensing notifications'],
    projects: ['Write a balanced brief comparing two public-policy options', 'Create a source-cited explainer about a public rule or issue'],
  },
  creative: {
    description: 'A provisional exploration summary for creative and design work. Specific responsibilities vary by medium, brief, and client.',
    responsibilities: ['Develop and revise creative work for a defined brief', 'Consider audience, accessibility, and feedback', 'Present and document design choices'],
    professionalSkills: ['Portfolio development', 'Creative tools and production practice', 'Audience-aware communication'],
    activities: ['Build a small portfolio and request structured feedback', 'Compare programme curricula, entrance routes, and studio practice'],
    projects: ['Create a small design or media piece for a clearly defined audience', 'Revise a prototype using documented feedback'],
  },
  education: {
    description: 'A provisional exploration summary for education and human services. Specific duties require role-specific training and safeguards.',
    responsibilities: ['Support learning, wellbeing, or community development', 'Communicate inclusively with learners and families', 'Follow professional ethics and safeguarding requirements'],
    professionalSkills: ['Subject or service-area knowledge', 'Inclusive communication', 'Ethical and reflective practice'],
    activities: ['Observe an approved learning or community programme', 'Compare official qualification and supervised-practice routes'],
    projects: ['Design an accessible learning activity and gather feedback', 'Prepare a community resource using reliable sources'],
  },
  vocational: {
    description: 'A provisional exploration summary for skilled technical and vocational work. Specific duties and licences vary by trade and jurisdiction.',
    responsibilities: ['Operate, inspect, troubleshoot, or maintain equipment or services', 'Apply safety procedures and technical instructions', 'Record work and communicate faults or outcomes'],
    professionalSkills: ['Hands-on technical practice', 'Safety and tool familiarity', 'Troubleshooting and maintenance'],
    activities: ['Visit an ITI, polytechnic, or approved technical training centre', 'Review current official licensing and apprenticeship requirements'],
    projects: ['Complete a supervised low-voltage or non-operational mock-up exercise', 'Document a safe maintenance checklist for a non-powered demonstration unit'],
  },
};

const APTITUDE_FEATURES = {
  Lg: 'aptitude_logical',
  Nu: 'aptitude_numerical',
  Vb: 'aptitude_verbal',
  Sp: 'aptitude_spatial',
  Me: 'aptitude_mechanical',
  PS: 'aptitude_problem_solving',
} as const satisfies Record<string, AssessmentFeature>;

const PERSONALITY_FEATURES = {
  O: 'personality_openness',
  C: 'personality_conscientiousness',
  E: 'personality_extraversion',
  A: 'personality_agreeableness',
  ES: 'personality_emotional_stability',
} as const satisfies Record<string, AssessmentFeature>;

const ADAPTABILITY_FEATURES = {
  Chg: 'adaptability_change',
  Lrn: 'adaptability_learning_agility',
  Res: 'adaptability_resilience',
  Unc: 'adaptability_uncertainty',
  Ini: 'adaptability_initiative',
} as const satisfies Record<string, AssessmentFeature>;

const SOFT_SKILL_FEATURES = {
  Com: 'soft_communication',
  Team: 'soft_teamwork',
  Dec: 'soft_decision_making',
  Resp: 'soft_responsibility',
  Lead: 'soft_leadership',
} as const satisfies Record<string, AssessmentFeature>;

const RIASEC_FEATURES = {
  R: 'interest_realistic',
  I: 'interest_investigative',
  A: 'interest_artistic',
  S: 'interest_social',
  E: 'interest_enterprising',
  C: 'interest_conventional',
} as const satisfies Record<string, AssessmentFeature>;

const RAW_CAREERS: readonly RawCareerRow[] = [
  [1, 'health', 'Doctor (MBBS)', 'I-S-R', 'PS,Vb,Lg', 'C,ES,Res,Resp,Com', 'S2 → NEET-UG → MBBS'],
  [2, 'health', 'Dentist', 'R-I-S', 'Sp,Me,PS', 'C,Resp,Com', 'S2 → NEET-UG → BDS'],
  [3, 'health', 'Pharmacist / Pharma Scientist', 'I-C-R', 'Lg,PS,Nu', 'C,Resp', 'S1 or S2 → B.Pharm / Pharm.D'],
  [4, 'health', 'Physiotherapist', 'S-R-I', 'PS,Sp', 'A,Team,Com', 'S2 → BPT (state or NEET counselling, verify)'],
  [5, 'health', 'Nurse / Nursing Professional', 'S-C-R', 'Vb,PS', 'A,ES,Res,Team', 'S2 → B.Sc Nursing'],
  [6, 'health', 'Biotechnologist / Biomedical Researcher', 'I-R-C', 'Lg,PS', 'O,C,Lrn', 'S2 or S3 → B.Sc/B.Tech Biotech → M.Sc'],
  [7, 'health', 'Veterinarian', 'R-I-S', 'PS,Lg', 'C,A,Res', 'S2 → NEET-UG → BVSc & AH'],
  [8, 'health', 'Medical Lab / Allied Health Technologist', 'R-I-C', 'Lg,Me', 'C,Resp', 'S2 → B.Sc MLT / allied health'],
  [9, 'health', 'Healthcare / Hospital Administrator', 'E-C-S', 'Nu,Vb,Dec', 'Dec,Lead,Com', 'S2, S4 or S5 → BBA/BHA → MHA/MBA'],
  [10, 'engineering', 'Software Developer', 'I-R-C', 'Lg,PS', 'O,C,Lrn,Ini', 'S1 (or S4 with CS) → JEE/CUET/state CET → B.Tech/BCA/B.Sc CS'],
  [11, 'engineering', 'AI / Machine Learning Engineer and Data Scientist', 'I-C-R', 'Nu,Lg,PS', 'O,C,Lrn,Unc', 'S1 → B.Tech (CSE/AI/DS) → M.Tech or job'],
  [12, 'engineering', 'Data Analyst', 'C-I-E', 'Nu,Lg', 'C,Com,Dec', 'S1 or S4 → B.Sc/BCA/B.Com + analytics'],
  [13, 'engineering', 'Cybersecurity Analyst', 'I-C-R', 'Lg,PS', 'C,Resp,Unc,Lrn', 'S1 → B.Tech/BCA + security certifications'],
  [14, 'engineering', 'Mechanical Engineer', 'R-I-C', 'Me,Sp,Nu', 'C,Team,Res', 'S1 → JEE/state CET → B.E./B.Tech'],
  [15, 'engineering', 'Electrical / Electronics Engineer', 'R-I-C', 'Lg,Nu,Me', 'C,Lrn', 'S1 → JEE/state CET → B.E./B.Tech'],
  [16, 'engineering', 'Civil / Structural Engineer', 'R-I-E', 'Sp,Nu,Me', 'C,Resp,Team', 'S1 → JEE/state CET → B.E./B.Tech'],
  [17, 'engineering', 'Robotics, Mechatronics and Drone Engineer', 'R-I-C', 'Me,Sp,Lg', 'O,Ini,Lrn,Team', 'S1 → JEE → B.Tech (Robotics / Aerospace / ECE)'],
  [18, 'engineering', 'Renewable Energy / EV Engineer', 'R-I-E', 'Me,Nu,PS', 'O,Lrn,Chg', 'S1 → B.Tech (Energy / EEE / Mech)'],
  [19, 'engineering', 'Chemical / Materials Engineer', 'I-R-C', 'Lg,Nu,PS', 'C,Resp', 'S1 → JEE/state CET → B.Tech Chem/Materials'],
  [20, 'engineering', 'Environmental Scientist / Engineer', 'I-R-S', 'PS,Lg', 'O,A,Unc', 'S1 or S2 → B.Tech/B.Sc Environmental'],
  [21, 'engineering', 'Agricultural Scientist / Agri-tech Professional', 'R-I-E', 'PS,Me', 'C,Ini,Unc', 'S1 or S2 → B.Sc Agri / B.Tech Agri Engg (ICAR/state exams)'],
  [22, 'science', 'Research Scientist (Physics, Chemistry, Mathematics)', 'I-R-A', 'Lg,Nu,PS', 'O,C,Lrn', 'S1 → CUET / IISER / JEE → B.Sc/BS-MS → PhD'],
  [23, 'science', 'Fintech and Quantitative Analyst', 'I-C-E', 'Nu,Lg', 'C,Resp,Dec', 'S1 or S4 → B.Sc Maths / CS or B.Com / BBA → fintech and quant certifications'],
  [24, 'science', 'Space Scientist / Aerospace Researcher', 'I-R-C', 'Sp,Lg', 'O,C,Lrn', 'S1 → JEE / IISER → B.Tech Aerospace or B.Sc Physics → ISRO / private space-tech'],
  [25, 'commerce', 'Chartered Accountant', 'C-E-I', 'Nu,Lg', 'C,Resp,Dec', 'S4 → CA Foundation → CA'],
  [26, 'commerce', 'Company Secretary / Compliance Officer', 'C-E-S', 'Vb,Lg', 'C,Resp,Com', 'S4 or S5 → CSEET → CS'],
  [27, 'commerce', 'Financial Analyst / Investment Professional', 'E-I-C', 'Nu,Lg,PS', 'C,Dec,Res', 'S4 → B.Com/BBA/Econ → CFA/MBA'],
  [28, 'commerce', 'Economist', 'I-C-E', 'Nu,Lg,Vb', 'O,C,Com', 'S4 or S6 (with Maths) → BA/B.Sc Econ → MA'],
  [29, 'commerce', 'Banking and Insurance Professional', 'C-E-S', 'Nu,Vb', 'C,Com,Resp', 'S4 or S5 → degree → bank/insurance exams'],
  [30, 'commerce', 'Entrepreneur / Start-up Founder', 'E-I-A', 'PS,Lg', 'E,O,Ini,Unc,Lead', 'Any → BBA, any degree, or build early'],
  [31, 'commerce', 'Marketing / Brand Manager', 'E-A-S', 'Vb,PS', 'E,O,Com,Lead', 'S4–S6 → BBA/BMS → MBA'],
  [32, 'commerce', 'Management / Business Consultant', 'E-I-C', 'Lg,Nu,PS', 'Dec,Com,Lead', 'S4 → IPMAT / CUET → BBA/IPM → MBA'],
  [33, 'commerce', 'HR / People Manager', 'S-E-C', 'Vb', 'A,E,Com,Team', 'S4–S6 → BBA/BA Psych → MBA HR'],
  [34, 'commerce', 'Supply Chain and Logistics Manager', 'E-C-R', 'Nu,Lg,PS', 'Dec,Res,Chg', 'S1, S4 or S5 → BBA/B.Tech → MBA SCM'],
  [35, 'commerce', 'Digital Marketer / Growth Specialist', 'E-A-C', 'Vb,Nu,PS', 'O,Lrn,Chg', 'S4–S6 → any degree + digital portfolio'],
  [36, 'law', 'Lawyer', 'E-I-A', 'Vb,Lg', 'E,O,Com,Dec', 'S4 or S6 → CLAT / CUET → 5-year BA LLB'],
  [37, 'law', 'Civil Services Officer (IAS, IPS, IFS)', 'E-S-I', 'Vb,Lg', 'C,ES,Lead,Resp,Res', 'Any → any degree → UPSC CSE'],
  [38, 'law', 'Defence Officer', 'R-E-S', 'Me,Sp,Lg', 'C,ES,Lead,Res', 'S1 preferred (S4/S6 for some entries) → NDA / CDS'],
  [39, 'law', 'Commercial Pilot / Aviation Professional', 'R-I-E', 'Sp,Lg,Me', 'ES,Dec,Res,Resp', 'S1 → DGCA licensing (Physics and Maths usually needed; verify)'],
  [40, 'law', 'Policy Analyst', 'I-S-E', 'Vb,Lg', 'O,Com,Dec', 'S6 → BA Econ/Pol Sci → MPP/MA'],
  [41, 'law', 'Journalist / Media Professional', 'A-I-S', 'Vb,Lg', 'O,E,Com,Ini', 'S6 → BA Journalism/English → PG'],
  [42, 'creative', 'Architect', 'A-I-R', 'Sp,Nu,PS', 'O,C,Com', 'Maths in Class 12 → NATA / JEE Paper 2 → B.Arch'],
  [43, 'creative', 'UX / UI and Product Designer', 'A-I-E', 'Sp,PS,Vb', 'O,Team,Com,Ini', 'Any → UCEED / NID DAT → B.Des'],
  [44, 'creative', 'Fashion and Textile Designer', 'A-E-R', 'Sp,Vb', 'O,E,Ini', 'Any → NIFT / NID → B.Des'],
  [45, 'creative', 'Animation, VFX and Game Designer', 'A-R-I', 'Sp,Lg', 'O,C,Lrn', 'Any → B.Des / B.Sc Animation / game courses'],
  [46, 'creative', 'Filmmaker / Digital Content Creator', 'A-E-S', 'Vb,Sp', 'O,E,Ini,Team', 'S6 or any → film/media degrees + portfolio'],
  [47, 'creative', 'Writer / Editor / Translator', 'A-I-S', 'Vb', 'O,C,Ini', 'S6 → BA English/Languages → PG'],
  [48, 'creative', 'Industrial / Product Designer', 'A-R-I', 'Sp,Me,PS', 'O,C,Team', 'S1 or any → UCEED / NID DAT → B.Des'],
  [49, 'education', 'Teacher / Professor', 'S-A-I', 'Vb,Lg', 'A,E,Com,Lead', 'Any → degree + B.Ed / NET / PhD'],
  [50, 'education', 'Counsellor / Clinical Psychologist', 'I-S-A', 'Vb,PS', 'A,ES,Com,Res', 'S2 or S6 → BA/B.Sc Psychology → MA/M.Sc, M.Phil/RCI path'],
  [51, 'education', 'Social Worker / Development Professional', 'S-E-I', 'Vb,PS', 'A,Ini,Res,Team', 'S6 → BA/BSW → MSW'],
  [52, 'education', 'Special Educator / Speech-Language Therapist', 'S-I-R', 'PS,Vb', 'A,ES,Resp', 'S2 or S6 → B.Ed Special / BASLP'],
  [53, 'education', 'Sports, Fitness and Sports-Science Professional', 'R-S-E', 'Me,PS', 'E,C,Res,Lead', 'Any → BPEd / B.Sc Sports Science'],
  [54, 'vocational', 'Drone Pilot and Drone Technician', 'R-C-I', 'Me,Sp,Lg', 'C,Resp,Ini', 'S7 → ITI / technical skills + DGCA-approved remote pilot course → drone pilot or service technician (verify current rules)'],
  [55, 'vocational', 'Industrial Electrician / Automation Technician', 'R-C-I', 'Me,Lg', 'C,Resp,Lrn', 'S7 → ITI / diploma'],
  [56, 'vocational', 'Aircraft Maintenance Engineer', 'R-C-I', 'Me,Sp,PS', 'C,Resp,ES', 'S7 or S1 → DGCA AME course'],
  [57, 'vocational', 'Hotel Management and Hospitality Professional', 'S-E-C', 'Vb', 'E,A,Com,Res', 'S4–S6 → NCHM JEE / BHM'],
  [58, 'vocational', 'Chef / Culinary Professional', 'R-A-E', 'Me,Sp', 'C,Res,Team', 'S7 or any → culinary diploma / BHM'],
  [59, 'vocational', 'CNC and Advanced Manufacturing Technologist', 'R-C-I', 'Me,Sp,Lg', 'C,Lrn,Chg', 'S7 → ITI / diploma / CNC certification'],
  [60, 'vocational', 'Automotive and EV Technician', 'R-I-C', 'Me,PS', 'C,Lrn,Chg', 'S7 → ITI / diploma'],
];

function parseCodes(
  value: string,
  mappings: Readonly<Record<string, AssessmentFeature>>,
  careerNumber: number,
  label: string,
): AssessmentFeature[] {
  return value.split(',').filter(Boolean).map(code => {
    const feature = mappings[code.trim()];
    if (!feature) throw new Error(`Unknown ${label} code "${code}" in revised career row ${careerNumber}.`);
    return feature;
  });
}

function getSourcePage(careerNumber: number): number {
  if (careerNumber <= 9) return 6;
  if (careerNumber <= 21) return 7;
  if (careerNumber <= 32) return 8;
  if (careerNumber <= 41) return 9;
  if (careerNumber <= 53) return 10;
  return 11;
}

function getCodeFeatures(code: string): AssessmentFeature[] {
  return code.split('-').map(letter => {
    const feature = RIASEC_FEATURES[letter];
    if (!feature) throw new Error(`Unknown Holland letter "${letter}" in the revised career catalogue.`);
    return feature;
  });
}

function getSourceRoutePathways(route: string): CareerPathwayId[] {
  const firstStep = route.split('→')[0];
  const pathways = new Set<CareerPathwayId>();
  for (const match of firstStep.matchAll(/\bS([1-7])(?:\s*[-–]\s*S?([1-7]))?\b/g)) {
    const start = Number(match[1]);
    const end = Number(match[2] ?? match[1]);
    for (let number = Math.min(start, end); number <= Math.max(start, end); number += 1) {
      pathways.add(`S${number}` as CareerPathwayId);
    }
  }
  return [...pathways];
}

const CAREER_ROWS_WITH_CLUSTER = RAW_CAREERS.map(([sourceNumber, cluster, name, hollandCode, aptitude, drivers, route]) => {
  const [dominantInterest, ...supportingInterests] = getCodeFeatures(hollandCode);
  const driverCodes = drivers.split(',').map(code => code.trim());
  const personalityDrivers = parseCodes(
    driverCodes.filter(code => code in PERSONALITY_FEATURES).join(','),
    PERSONALITY_FEATURES,
    sourceNumber,
    'personality',
  );
  const softSkillDrivers = parseCodes(
    driverCodes.filter(code => code in SOFT_SKILL_FEATURES).join(','),
    SOFT_SKILL_FEATURES,
    sourceNumber,
    'soft-skill',
  );
  const mappingReviewNotes: string[] = [];
  if (sourceNumber === 21) {
    mappingReviewNotes.push(
      'The source engineering-cluster rationale names Logical, Numerical, Spatial, and Mechanical aptitude, while career #21 lists Problem-solving and Mechanical. The source does not reconcile the difference; keep the row transcription unchanged pending review.',
    );
  }
  const aptitudeGates = aptitude.split(',').filter(Boolean).map(code => {
    const feature = APTITUDE_FEATURES[code.trim()];
    if (feature) return feature;
    if (code.trim() === 'Dec' && softSkillDrivers.includes('soft_decision_making')) {
      mappingReviewNotes.push(
        'The source row lists Dec both among aptitude gates and among the soft-skill drivers. The schema defines decision-making as soft_decision_making and has no separate aptitude_decision feature; whether the aptitude-gate occurrence is a duplication or a distinct intended relation remains unresolved.',
      );
      return null;
    }
    throw new Error(`Unknown aptitude code "${code}" in revised career row ${sourceNumber}.`);
  }).filter((feature): feature is AssessmentFeature => feature !== null);
  const adaptabilityDrivers = parseCodes(
    driverCodes.filter(code => code in ADAPTABILITY_FEATURES).join(','),
    ADAPTABILITY_FEATURES,
    sourceNumber,
    'adaptability',
  );
  const listedClass10Pathways = CAREER_PATHWAY_PROFILES
    .filter(pathway => pathway.careerNumbers.includes(sourceNumber))
    .map(pathway => pathway.id);
  const rowRoutePathways = getSourceRoutePathways(route);
  const omittedRoutePathways = rowRoutePathways.filter(id => !listedClass10Pathways.includes(id));
  if (omittedRoutePathways.length > 0) {
    mappingReviewNotes.push(
      `The career route row lists ${omittedRoutePathways.join(', ')}, but page 5's pathway association table does not list this career under those pathways. Both source statements are retained; confirm the intended Class 10 mapping with an expert.`,
    );
  }
  const class10Pathways = [...new Set([...listedClass10Pathways, ...rowRoutePathways])];
  const pathwaySubjects = [...new Set(CAREER_PATHWAY_PROFILES
    .filter(pathway => class10Pathways.includes(pathway.id))
    .flatMap(pathway => pathway.subjects))];
  const context = CAREER_ROLE_CONTEXT[cluster];
  const dimensionDrivers = [
    ...supportingInterests,
    ...aptitudeGates,
    ...personalityDrivers,
    ...softSkillDrivers,
    ...adaptabilityDrivers,
  ];
  const mappingRationale = [
    CAREER_CLUSTER_SOURCE_RATIONALES[cluster],
    `The source row specifies Holland code ${hollandCode}, aptitude gates ${aptitude.replaceAll(',', ', ')}, and listed drivers ${drivers.replaceAll(',', ', ')}.`,
    ...mappingReviewNotes,
    adaptabilityDrivers.length > 0
      ? 'Adaptability drivers are transcribed only where explicitly listed in the source row.'
      : 'The source row lists no individual adaptability driver; no career-specific adaptability requirement is inferred.',
  ].join(' ');
  const educationRouteParts = route.split('→').map(part => part.trim());

  return {
    id: `career-${String(sourceNumber).padStart(2, '0')}-${name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')}`,
    sourceNumber,
    name,
    cluster,
    clusterName: CAREER_CLUSTER_NAMES[cluster],
    hollandCode,
    dominantInterest,
    supportingInterests,
    aptitudeGates,
    personalityDrivers,
    softSkillDrivers,
    adaptabilityDrivers,
    adaptabilityNote: adaptabilityDrivers.length > 0
      ? 'A supporting, provisional modifier based on the source row; not a validated career requirement.'
      : 'No individualized adaptability driver is specified in the source; module applicability remains unknown.',
    class10Pathways,
    typicalClass11Subjects: pathwaySubjects,
    postClass12Route: educationRouteParts.slice(1).join(' → ') || route,
    entranceQualifications: educationRouteParts.slice(1),
    educationRouteFromSource: route,
    requiredSkillsFromAssessment: dimensionDrivers,
    professionalSkillsToExplore: context.professionalSkills,
    description: context.description,
    typicalResponsibilities: context.responsibilities,
    relatedRoles: [],
    developmentActivities: context.activities,
    practicalProjects: context.projects,
    mappingRationale,
    mappingReviewNotes,
    sourceDocument: CAREER_CATALOGUE_SOURCE,
    sourcePage: getSourcePage(sourceNumber),
    verificationStatus: 'SOURCE_TRANSCRIBED; CURRENT_RULES_UNVERIFIED' as const,
    profileStatus: 'PROVISIONAL' as const,
  };
});

export const CAREER_PROFILES: readonly CareerProfile[] = CAREER_ROWS_WITH_CLUSTER.map(profile => {
  const moduleMappings = profile.sourceNumber === 9
    ? getCareerProfileModuleMappings(profile)
    : undefined;

  return {
    ...profile,
    ...(moduleMappings
      ? {
        moduleMappings: {
          ...moduleMappings,
          aptitude: {
            ...moduleMappings.aptitude,
            applicability: 'conflicting',
          },
        },
      }
      : {}),
    relatedRoles: CAREER_ROWS_WITH_CLUSTER
      .filter(other => other.cluster === profile.cluster && other.sourceNumber !== profile.sourceNumber)
      .map(other => other.name)
      .slice(0, 3),
  };
});

export { CAREER_CLUSTER_NAMES, APTITUDE_FEATURES, PERSONALITY_FEATURES, ADAPTABILITY_FEATURES, SOFT_SKILL_FEATURES, RIASEC_FEATURES };
