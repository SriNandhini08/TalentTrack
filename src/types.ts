export interface Question {
  id: number;
  testId: TestId;
  text: string;
  options: string[];
  questionKey?: string;
  optionIds?: string[];
  image?: string;
  category?: string;
}

export type RiasecDimension =
  | 'Realistic'
  | 'Investigative'
  | 'Artistic'
  | 'Social'
  | 'Enterprising'
  | 'Conventional';

export type RiasecScores = Record<RiasecDimension, number>;
export type RiasecScoreProjection = Partial<Record<RiasecDimension, number | null>>;
export type AssessmentScoreStatus = 'measured' | 'unavailable' | 'missing' | 'invalid';

export interface RiasecAnswer {
  questionId: string;
  optionId: string;
}

export interface AssessmentAnswers {
  interest: RiasecAnswer[];
  skills: number[];
  personality: number[];
  adaptability: number[];
  'soft-skills': number[];
}

export interface AssessmentResult {
  studentRef?: string;
  responseSetId?: string;
  educationContext?: EducationContext;
  riasec: RiasecScoreProjection;
  riasecRawScores?: RiasecScoreProjection;
  riasecAnsweredCount?: number;
  riasecUnansweredCount?: number;
  riasecInvalidCount?: number;
  riasecTopDimensions?: RiasecDimension[];
  featureScores?: AssessmentFeatureScores;
  scoringKeyStatus?: AssessmentScoringKeyStatus;
  scoringKeyVersion?: string;
  questionBankVersion?: string;
  careerRecommendationStatus?: CareerRecommendationStatus;
  careerRecommendationMessage?: string;
  eligibleCareerCount?: number;
  pathwayRecommendations?: CareerPathwayRecommendations;
  skills: number[];
  personality: number[];
  adaptability: number[];
  softSkills: number[];
  topCareers: CareerMatch[];
  skillGaps: string[];
}

export type AssessmentResultLoadState = 'idle' | 'loading' | 'available' | 'unavailable' | 'error';

export interface CareerMatch {
  id: string;
  rank: number;
  sourceNumber: number;
  name: string;
  cluster: string;
  clusterName: string;
  hollandCode: string;
  dominantInterest: AssessmentFeature;
  supportingInterests: AssessmentFeature[];
  studentTopInterests: CareerRiasecInterest[];
  aptitudeGates: CareerDriverEvidence[];
  personalityDrivers: CareerDriverEvidence[];
  softSkillDrivers: CareerDriverEvidence[];
  adaptabilityDrivers: CareerDriverEvidence[];
  interestCongruence: number;
  aptitudeCompatibility: number;
  description: string;
  profileStatus: 'PROVISIONAL' | 'REVIEWED';
  match: number;
  moduleAlignments: CareerModuleAlignment[];
  drivingFactors: CareerDriverEvidence[];
  reasons: string[];
  workingAgainst: CareerDriverEvidence[];
  gapAnalysis: CareerGapAnalysis;
  class10Pathways: CareerPathwayId[];
  typicalClass11Subjects: string[];
  educationRouteFromSource: string;
  postClass12Route: string;
  entranceQualifications: string[];
  professionalSkillsToExplore: string[];
  typicalResponsibilities: string[];
  relatedRoles: string[];
  developmentActivities: string[];
  practicalProjects: string[];
  mappingRationale: string;
  mappingReviewNotes: string[];
  sourceDocument: string;
  sourcePage: number;
  verificationStatus: 'SOURCE_TRANSCRIBED; CURRENT_RULES_UNVERIFIED';
  routeStatus?: CareerRouteStatus;
}

export type CareerRecommendationStatus = 'complete' | 'insufficient_data' | 'no_eligible_profiles';

export interface CareerModuleAlignment {
  module: TestId;
  score: number | null;
  features: AssessmentFeature[];
}

export interface CareerDriverEvidence {
  feature: AssessmentFeature;
  dimension: string;
  score: number;
  relativeStanding: 'above_midpoint' | 'near_midpoint' | 'below_midpoint';
  driverType: 'RIASEC interest' | 'Aptitude gate' | 'Personality driver' | 'Soft-skill driver' | 'Adaptability consideration';
  developmentAction: string;
}

export interface CareerRiasecInterest {
  feature: AssessmentFeature;
  dimension: string;
  code: string;
  score: number;
  tiedAtCutoff: boolean;
}

export interface CareerGapAnalysis {
  currentStrengths: CareerDriverEvidence[];
  aptitudeGaps: CareerDriverEvidence[];
  interestMismatchAlerts: string[];
  personalityDevelopment: CareerDriverEvidence[];
  adaptabilityOpportunities: CareerDriverEvidence[];
  softSkillDevelopment: CareerDriverEvidence[];
  priority: 'High' | 'Medium' | 'Low';
  supportiveSummary: string;
}

export type CareerPathwayId = 'S1' | 'S2' | 'S3' | 'S4' | 'S5' | 'S6' | 'S7';
export type EducationStage = 'class10' | 'class12' | 'unspecified';

export interface EducationContext {
  stage: EducationStage;
  class12Subjects: string[];
  vocationalQualification?: boolean;
}

export interface CareerPathwayRecommendation {
  id: CareerPathwayId;
  name: string;
  rank: number;
  score: number;
  marginToNext: number | null;
  typicalSubjects: string[];
  associatedCareerNames: string[];
  sharedCareerNames: string[];
  explanation: string;
  provisional: true;
}

export interface CareerPathwayRecommendations {
  status: 'complete' | 'insufficient_data' | 'not_applicable';
  message: string;
  pathways: CareerPathwayRecommendation[];
  class12OpenPathwayIds: CareerPathwayId[];
  class12OpenPathways: { id: CareerPathwayId; name: string }[];
}

export interface CareerRouteStatus {
  status: 'listed_route_matches_subjects' | 'additional_qualification' | 'not_listed_for_subjects' | 'verify';
  explanation: string;
}

export type TestId = 'interest' | 'skills' | 'personality' | 'adaptability' | 'soft-skills';

export const ASSESSMENT_TEST_IDS = [
  'interest',
  'skills',
  'personality',
  'adaptability',
  'soft-skills',
] as const satisfies readonly TestId[];

export const ASSESSMENT_SUBMISSION_SCHEMA_VERSION = 'talenttrack-assessment-responses-v1' as const;
export const ASSESSMENT_VECTOR_SCHEMA_VERSION = 'talenttrack-master-vector-v1' as const;
export const ASSESSMENT_SCORING_KEY_SCHEMA_VERSION = 'talenttrack-assessment-scoring-key-v1' as const;

export const ASSESSMENT_FEATURE_ORDER = [
  'interest_realistic',
  'interest_investigative',
  'interest_artistic',
  'interest_social',
  'interest_enterprising',
  'interest_conventional',
  'aptitude_logical',
  'aptitude_numerical',
  'aptitude_verbal',
  'aptitude_spatial',
  'aptitude_mechanical',
  'aptitude_problem_solving',
  'personality_openness',
  'personality_conscientiousness',
  'personality_extraversion',
  'personality_agreeableness',
  'personality_emotional_stability',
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
] as const;

export type AssessmentFeature = typeof ASSESSMENT_FEATURE_ORDER[number];

export interface AssessmentFeatureScore {
  score: number | null;
  scoreStatus: AssessmentScoreStatus;
  rawValue?: number | null;
  rawValueStatus?: AssessmentScoreStatus;
  answeredCount: number | null;
  unansweredCount: number | null;
  invalidCount: number | null;
}

export type AssessmentFeatureScores = Record<AssessmentFeature, AssessmentFeatureScore>;

export interface AssessmentResponseRecord {
  testId: TestId;
  questionId: number;
  optionIndex: number;
}

export interface VersionedAssessmentSubmission {
  schemaVersion: typeof ASSESSMENT_SUBMISSION_SCHEMA_VERSION;
  studentRef: string;
  responseSetId: string;
  questionBankVersion: string;
  responses: readonly AssessmentResponseRecord[];
}

export interface AssessmentFeatureVector {
  schemaVersion: typeof ASSESSMENT_VECTOR_SCHEMA_VERSION;
  studentRef: string;
  responseSetId: string;
  questionBankVersion: string;
  scoringKeyVersion: string;
  engineVersion: string;
  featureOrder: readonly AssessmentFeature[];
  values: readonly number[];
}

export type AssessmentScoringKeyStatus = 'draft' | 'provisional' | 'approved';

export interface AssessmentScoringKeyReview {
  reviewerRole: string;
  reviewedAt: string;
  evidenceRefs: readonly string[];
}

interface AssessmentScoringKeyItemBase {
  testId: TestId;
  questionId: number;
  category: string;
  optionCount: number;
}

interface ScoredAssessmentScoringKeyItemBase extends AssessmentScoringKeyItemBase {
  status: 'scored';
  rationale: string;
  evidenceRefs: readonly string[];
}

export interface BlockedAssessmentScoringKeyItem extends AssessmentScoringKeyItemBase {
  status: 'blocked';
  blockedReason: string;
}

export interface CorrectOptionAssessmentScoringKeyItem extends ScoredAssessmentScoringKeyItemBase {
  method: 'correct_option';
  targetFeature: AssessmentFeature;
  correctOptionIndex: number;
}

export interface LikertAssessmentScoringKeyItem extends ScoredAssessmentScoringKeyItemBase {
  method: 'likert';
  targetFeature: AssessmentFeature;
  optionValues: readonly number[];
}

export interface OptionContributionAssessmentScoringKeyItem extends ScoredAssessmentScoringKeyItemBase {
  method: 'option_contributions';
  scoredFeatures: readonly AssessmentFeature[];
  optionScores: readonly {
    optionIndex: number;
    values: readonly number[];
  }[];
}

export type AssessmentScoringKeyItem =
  | BlockedAssessmentScoringKeyItem
  | CorrectOptionAssessmentScoringKeyItem
  | LikertAssessmentScoringKeyItem
  | OptionContributionAssessmentScoringKeyItem;

export interface AssessmentScoringKey {
  schemaVersion: typeof ASSESSMENT_SCORING_KEY_SCHEMA_VERSION;
  keyVersion: string;
  questionBankVersion: string;
  featureSchemaVersion: typeof ASSESSMENT_VECTOR_SCHEMA_VERSION;
  status: AssessmentScoringKeyStatus;
  review: AssessmentScoringKeyReview | null;
  items: readonly AssessmentScoringKeyItem[];
}

export interface UserSession {
  id: string;
  studentRef?: string;
  guest?: boolean;
  assessmentAttemptId: string;
  persisted?: boolean;
  hasActiveAttempt?: boolean;
  resumeAuthorizationRequired?: boolean;
  attemptStatus?: 'in_progress' | 'submitted' | 'scored' | 'abandoned' | 'voided';
  name: string;
  currentTest: TestId;
  currentQuestionId?: number;
  currentQuestionPosition?: number;
  educationContext?: EducationContext;
  answers: AssessmentAnswers;
  results?: AssessmentResult;
  avatar?: string;
}
