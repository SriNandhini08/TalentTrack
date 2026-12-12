import {
  ASSESSMENT_FEATURE_ORDER,
  ASSESSMENT_TEST_IDS,
  AssessmentAnswers,
  AssessmentResult,
  AssessmentFeatureScores,
  AssessmentScoringKeyStatus,
  CareerMatch,
  CareerPathwayRecommendations,
  CareerRecommendationStatus,
  EducationContext,
  Question,
  RiasecDimension,
  RiasecScores,
  UserSession,
} from '../types';
import { clearAssessmentAnswerOutbox } from '../lib/assessmentAnswerSaveQueue';
import {
  emitAssessmentPerformance,
  parseAssessmentServerTiming,
  recordAssessmentDuration,
} from '../lib/assessmentPerformance';

const API_BASE_URL = '/api';
const LOCAL_RESULTS_STORAGE_KEY = 'talenttrack_development_results';
const LATEST_LOCAL_RESULT_KEY = 'talenttrack_development_latest_result';
function getLocalResultKey(studentRef: string, responseSetId: string): string {
  return `${LOCAL_RESULTS_STORAGE_KEY}:${encodeURIComponent(studentRef)}:${encodeURIComponent(responseSetId)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const RIASEC_DIMENSIONS: readonly RiasecDimension[] = [
  'Realistic',
  'Investigative',
  'Artistic',
  'Social',
  'Enterprising',
  'Conventional',
];
const CAREER_PATHWAY_IDS = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7'] as const;
const SCORE_STATUSES = ['measured', 'unavailable', 'missing', 'invalid'] as const;
const CAREER_RECOMMENDATION_STATUSES = ['complete', 'insufficient_data', 'no_eligible_profiles'] as const;
const RELATIVE_STANDINGS = ['above_midpoint', 'near_midpoint', 'below_midpoint'] as const;
const DRIVER_TYPES = [
  'RIASEC interest',
  'Aptitude gate',
  'Personality driver',
  'Soft-skill driver',
  'Adaptability consideration',
] as const;

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isNonEmptyString(value: unknown): value is string {
  return isString(value) && value.trim().length > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNullableFiniteNumber(value: unknown): boolean {
  return value === null || isFiniteNumber(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isString);
}

function isOneOf<T extends string>(value: unknown, values: readonly T[]): value is T {
  return typeof value === 'string' && values.some(candidate => candidate === value);
}

function isAssessmentFeature(value: unknown): boolean {
  return isOneOf(value, ASSESSMENT_FEATURE_ORDER);
}

function isTestId(value: unknown): boolean {
  return isOneOf(value, ASSESSMENT_TEST_IDS);
}

function isPathwayId(value: unknown): boolean {
  return isOneOf(value, CAREER_PATHWAY_IDS);
}

function isEducationContext(value: unknown): boolean {
  return isRecord(value)
    && (value.stage === 'class10' || value.stage === 'class12' || value.stage === 'unspecified')
    && isStringArray(value.class12Subjects)
    && (value.vocationalQualification === undefined || typeof value.vocationalQualification === 'boolean');
}

function isRiasecProjection(value: unknown): boolean {
  return isRecord(value)
    && Object.entries(value).every(([dimension, score]) =>
      RIASEC_DIMENSIONS.some(item => item === dimension) && isNullableFiniteNumber(score));
}

function isCompleteRiasecScores(value: unknown): value is RiasecScores {
  return isRecord(value)
    && Object.keys(value).length === RIASEC_DIMENSIONS.length
    && RIASEC_DIMENSIONS.every(dimension => {
      const score = value[dimension];
      return Object.prototype.hasOwnProperty.call(value, dimension)
        && isFiniteNumber(score)
        && score >= 0
        && score <= 100;
    });
}

function isCareerDriverEvidence(value: unknown): boolean {
  return isRecord(value)
    && isAssessmentFeature(value.feature)
    && isString(value.dimension)
    && isFiniteNumber(value.score)
    && isOneOf(value.relativeStanding, RELATIVE_STANDINGS)
    && isOneOf(value.driverType, DRIVER_TYPES)
    && isString(value.developmentAction);
}

function isCareerDriverEvidenceArray(value: unknown): boolean {
  return Array.isArray(value) && value.every(isCareerDriverEvidence);
}

function isCareerRiasecInterest(value: unknown): boolean {
  return isRecord(value)
    && isAssessmentFeature(value.feature)
    && isString(value.dimension)
    && isString(value.code)
    && isFiniteNumber(value.score)
    && typeof value.tiedAtCutoff === 'boolean';
}

function isCareerModuleAlignment(value: unknown): boolean {
  return isRecord(value)
    && isTestId(value.module)
    && isNullableFiniteNumber(value.score)
    && Array.isArray(value.features)
    && value.features.every(isAssessmentFeature);
}

function isCareerGapAnalysis(value: unknown): boolean {
  return isRecord(value)
    && isCareerDriverEvidenceArray(value.currentStrengths)
    && isCareerDriverEvidenceArray(value.aptitudeGaps)
    && isStringArray(value.interestMismatchAlerts)
    && isCareerDriverEvidenceArray(value.personalityDevelopment)
    && isCareerDriverEvidenceArray(value.adaptabilityOpportunities)
    && isCareerDriverEvidenceArray(value.softSkillDevelopment)
    && isOneOf(value.priority, ['High', 'Medium', 'Low'])
    && isString(value.supportiveSummary);
}

function isCareerRouteStatus(value: unknown): boolean {
  return isRecord(value)
    && isOneOf(value.status, [
      'listed_route_matches_subjects',
      'additional_qualification',
      'not_listed_for_subjects',
      'verify',
    ])
    && isString(value.explanation);
}

function isCareerMatch(value: unknown): value is CareerMatch {
  return isRecord(value)
    && isNonEmptyString(value.id)
    && isFiniteNumber(value.rank)
    && isFiniteNumber(value.sourceNumber)
    && isNonEmptyString(value.name)
    && isString(value.cluster)
    && isString(value.clusterName)
    && isString(value.hollandCode)
    && isAssessmentFeature(value.dominantInterest)
    && Array.isArray(value.supportingInterests)
    && value.supportingInterests.every(isAssessmentFeature)
    && Array.isArray(value.studentTopInterests)
    && value.studentTopInterests.every(isCareerRiasecInterest)
    && isCareerDriverEvidenceArray(value.aptitudeGates)
    && isCareerDriverEvidenceArray(value.personalityDrivers)
    && isCareerDriverEvidenceArray(value.softSkillDrivers)
    && isCareerDriverEvidenceArray(value.adaptabilityDrivers)
    && isFiniteNumber(value.interestCongruence)
    && isFiniteNumber(value.aptitudeCompatibility)
    && isString(value.description)
    && isOneOf(value.profileStatus, ['PROVISIONAL', 'REVIEWED'])
    && isFiniteNumber(value.match)
    && Array.isArray(value.moduleAlignments)
    && value.moduleAlignments.every(isCareerModuleAlignment)
    && isCareerDriverEvidenceArray(value.drivingFactors)
    && isStringArray(value.reasons)
    && isCareerDriverEvidenceArray(value.workingAgainst)
    && isCareerGapAnalysis(value.gapAnalysis)
    && Array.isArray(value.class10Pathways)
    && value.class10Pathways.every(isPathwayId)
    && isStringArray(value.typicalClass11Subjects)
    && isString(value.educationRouteFromSource)
    && isString(value.postClass12Route)
    && isStringArray(value.entranceQualifications)
    && isStringArray(value.professionalSkillsToExplore)
    && isStringArray(value.typicalResponsibilities)
    && isStringArray(value.relatedRoles)
    && isStringArray(value.developmentActivities)
    && isStringArray(value.practicalProjects)
    && isString(value.mappingRationale)
    && isStringArray(value.mappingReviewNotes)
    && isString(value.sourceDocument)
    && isFiniteNumber(value.sourcePage)
    && value.verificationStatus === 'SOURCE_TRANSCRIBED; CURRENT_RULES_UNVERIFIED'
    && (value.routeStatus === undefined || isCareerRouteStatus(value.routeStatus));
}

function isFeatureScore(value: unknown): boolean {
  return isRecord(value)
    && isNullableFiniteNumber(value.score)
    && isOneOf(value.scoreStatus, SCORE_STATUSES)
    && (value.rawValue === undefined || isNullableFiniteNumber(value.rawValue))
    && (value.rawValueStatus === undefined || isOneOf(value.rawValueStatus, SCORE_STATUSES))
    && isNullableFiniteNumber(value.answeredCount)
    && isNullableFiniteNumber(value.unansweredCount)
    && isNullableFiniteNumber(value.invalidCount);
}

function isAssessmentFeatureScores(value: unknown): value is AssessmentFeatureScores {
  return isRecord(value)
    && ASSESSMENT_FEATURE_ORDER.every(feature =>
      Object.prototype.hasOwnProperty.call(value, feature) && isFeatureScore(value[feature]));
}

function isCareerPathwayRecommendation(value: unknown): boolean {
  return isRecord(value)
    && isPathwayId(value.id)
    && isString(value.name)
    && isFiniteNumber(value.rank)
    && isFiniteNumber(value.score)
    && isNullableFiniteNumber(value.marginToNext)
    && isStringArray(value.typicalSubjects)
    && isStringArray(value.associatedCareerNames)
    && isStringArray(value.sharedCareerNames)
    && isString(value.explanation)
    && value.provisional === true;
}

function isCareerPathwayRecommendations(value: unknown): boolean {
  return isRecord(value)
    && isOneOf(value.status, ['complete', 'insufficient_data', 'not_applicable'])
    && isString(value.message)
    && Array.isArray(value.pathways)
    && value.pathways.every(isCareerPathwayRecommendation)
    && Array.isArray(value.class12OpenPathwayIds)
    && value.class12OpenPathwayIds.every(isPathwayId)
    && Array.isArray(value.class12OpenPathways)
    && value.class12OpenPathways.every(pathway =>
      isRecord(pathway) && isPathwayId(pathway.id) && isString(pathway.name));
}

function isAssessmentResultPayload(value: unknown): value is AssessmentResult {
  if (!isRecord(value)
    || typeof value.studentRef !== 'string'
    || value.studentRef.length === 0
    || typeof value.responseSetId !== 'string'
    || value.responseSetId.length === 0
    || !isCompleteRiasecScores(value.riasec)
    || !Array.isArray(value.skills)
    || !value.skills.every(Number.isSafeInteger)
    || !Array.isArray(value.personality)
    || !value.personality.every(Number.isSafeInteger)
    || !Array.isArray(value.adaptability)
    || !value.adaptability.every(Number.isSafeInteger)
    || !Array.isArray(value.softSkills)
    || !value.softSkills.every(Number.isSafeInteger)
    || !Array.isArray(value.topCareers)
    || !value.topCareers.every(isCareerMatch)
    || !Array.isArray(value.skillGaps)
    || !value.skillGaps.every(isString)
    || (value.educationContext !== undefined && !isEducationContext(value.educationContext))
    || (value.riasecRawScores !== undefined && !isRiasecProjection(value.riasecRawScores))
    || (value.riasecAnsweredCount !== undefined && !isFiniteNumber(value.riasecAnsweredCount))
    || (value.riasecUnansweredCount !== undefined && !isFiniteNumber(value.riasecUnansweredCount))
    || (value.riasecInvalidCount !== undefined && !isFiniteNumber(value.riasecInvalidCount))
    || (value.riasecTopDimensions !== undefined
      && (!Array.isArray(value.riasecTopDimensions)
        || !value.riasecTopDimensions.every(dimension => isOneOf(dimension, RIASEC_DIMENSIONS))))
    || (value.featureScores !== undefined && !isAssessmentFeatureScores(value.featureScores))
    || (value.scoringKeyStatus !== undefined
      && !isOneOf(value.scoringKeyStatus, ['draft', 'provisional', 'approved']))
    || (value.scoringKeyVersion !== undefined && !isString(value.scoringKeyVersion))
    || (value.questionBankVersion !== undefined && !isString(value.questionBankVersion))
    || (value.careerRecommendationStatus !== undefined
      && !isOneOf(value.careerRecommendationStatus, CAREER_RECOMMENDATION_STATUSES))
    || (value.careerRecommendationMessage !== undefined && !isString(value.careerRecommendationMessage))
    || (value.eligibleCareerCount !== undefined && !isFiniteNumber(value.eligibleCareerCount))
    || (value.pathwayRecommendations !== undefined
      && !isCareerPathwayRecommendations(value.pathwayRecommendations))) {
    return false;
  }

  return true;
}

export function isAssessmentResultForAttempt(
  value: unknown,
  attemptId: string,
  studentRef?: string,
): value is AssessmentResult {
  return typeof attemptId === 'string'
    && attemptId.length > 0
    && isAssessmentResultPayload(value)
    && value.responseSetId === attemptId
    && (studentRef === undefined || value.studentRef === studentRef);
}

let csrfToken: string | null = null;
let assessmentQuestions: Question[] | null = null;
let assessmentQuestionsRequest: Promise<Question[]> | null = null;
let assessmentQuestionsGeneration = 0;

function clearAssessmentQuestionsCache(): void {
  assessmentQuestionsGeneration += 1;
  assessmentQuestions = null;
  assessmentQuestionsRequest = null;
}

export interface AssessmentModuleStartResult {
  status: 'in_progress';
  moduleCode: string;
  answers: Array<number | null>;
  answerRevisions: number[];
  invalidQuestionIds?: number[];
}

const assessmentModuleStartRequests = new Map<string, Promise<AssessmentModuleStartResult>>();

export interface AuthenticatedUser {
  id: string;
  loginId: string;
  role: 'student' | 'admin';
  name: string;
  mustChangePassword: boolean;
}

export interface DashboardData {
  summary: {
    totalStudents: number;
    activeStudents: number;
    completedAssessments: number;
    pendingReports: number;
  };
  students: Array<{
    user_id: string;
    student_id: string;
    student_name: string;
    account_status: string;
    account_created_at: string;
    attempts_allowed: number;
    attempts_used: number;
    current_attempt_id: string | null;
    current_attempt_status: string | null;
    first_started_at: string | null;
    last_activity_at: string | null;
    submitted_at: string | null;
    report_status: string | null;
    last_login_at: string | null;
    login_history: unknown;
    attempt_authorizations: unknown;
  }>;
  attempts: Array<{
    attempt_id: string;
    attempt_number: number;
    student_id: string;
    student_name: string;
    status: string;
    active_session_id: string | null;
    started_at: string;
    updated_at: string;
    submitted_at: string | null;
    completed_modules: number;
    total_responses: number;
    last_response_at: string | null;
    current_module: string | null;
    report_status: string | null;
    modules: unknown;
    processing_status: string;
    processing_failure_stage: string | null;
    processing_error_code: string | null;
    processing_retry_count: number;
    recovery_authorized: boolean;
  }>;
  reports: Array<{
    report_id: string;
    attempt_id: string;
    generation_status: string;
    file_name: string;
    generated_at: string | null;
    failure_code: string | null;
    failure_message: string | null;
    attempt_number: number;
    student_id: string;
    student_name: string;
    career_recommendation_status: string | null;
    result_generated_at: string | null;
    top_careers: unknown;
    dimension_scores: unknown;
  }>;
  diagnostics: Array<{
    event_id: string;
    service: string;
    category: string;
    severity: string;
    error_code: string | null;
    affected_user_id: string | null;
    affected_attempt_id: string | null;
    safe_message: string;
    resolution_status: string;
    occurred_at: string;
    resolved_at: string | null;
  }>;
  activity: Array<{
    event_id: string;
    attempt_id: string;
    event_code: string;
    module_code: string | null;
    details: unknown;
    occurred_at: string;
    student_id: string;
    student_name: string;
  }>;
  databaseHealth: 'Operational' | 'Unavailable';
}

function getErrorMessage(payload: unknown): string {
  if (
    typeof payload === 'object'
    && payload !== null
  ) {
    if ('message' in payload && typeof payload.message === 'string') return payload.message;
    if ('error' in payload && typeof payload.error === 'string') return payload.error;
  }
  return 'The request failed.';
}

function getErrorCode(payload: unknown): string | null {
  return typeof payload === 'object'
    && payload !== null
    && 'error' in payload
    && typeof payload.error === 'string'
    ? payload.error
    : null;
}

function getErrorReason(payload: unknown): string | null {
  return typeof payload === 'object'
    && payload !== null
    && 'reason' in payload
    && typeof payload.reason === 'string'
    ? payload.reason
    : null;
}

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null = null,
    readonly reason: string | null = null,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

function getAssessmentEndpoint(path: string): string | null {
  if (path === '/questions') return 'questions';
  if (path === '/student/attempts/current') return 'current_attempt';
  if (/\/student\/attempts\/[^/]+\/modules\/[^/]+\/responses\/\d+$/.test(path)) return 'answer_save';
  if (/\/student\/attempts\/[^/]+\/modules\/[^/]+\/complete$/.test(path)) return 'module_complete';
  if (/\/student\/attempts\/[^/]+\/modules\/[^/]+\/start$/.test(path)) return 'module_start';
  return null;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const endpoint = getAssessmentEndpoint(path);
  const requestStartedAt = performance.now();
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const method = (init.method || 'GET').toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && csrfToken) {
    headers.set('X-CSRF-Token', csrfToken);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      credentials: 'same-origin',
      headers,
      signal: init.signal ?? AbortSignal.timeout(30_000),
    });
  } catch (error) {
    const isTimeout = error instanceof DOMException
      && (error.name === 'TimeoutError' || error.name === 'AbortError');
    const code = isTimeout ? 'api_timeout' : 'network_unavailable';
    if (endpoint) {
      recordAssessmentDuration('http_request', requestStartedAt, {
        endpoint,
        status: isTimeout ? 504 : 0,
        outcome: 'failed',
      });
    }
    throw new ApiRequestError(code, isTimeout ? 504 : 0, code);
  }
  const payload: unknown = await response.json().catch(() => null);
  if (endpoint) {
    const serverTiming = parseAssessmentServerTiming(response.headers.get('server-timing'));
    recordAssessmentDuration('http_request', requestStartedAt, {
      endpoint,
      status: response.status,
      outcome: response.ok ? 'success' : 'failed',
      ...(Object.keys(serverTiming).length > 0 ? { serverTiming } : {}),
    });
  }

  if (!response.ok) {
    throw new ApiRequestError(
      getErrorMessage(payload),
      response.status,
      getErrorCode(payload),
      getErrorReason(payload),
    );
  }

  return payload as T;
}

async function retryIdempotentRequest<T>(path: string, init: RequestInit): Promise<T> {
  const retryStartedAt = performance.now();
  let retries = 0;
  let finalStatus = 0;
  let outcome: 'success' | 'failed' = 'success';
  try {
    for (;;) {
      try {
        const result = await request<T>(path, init);
        finalStatus = 200;
        return result;
      } catch (error) {
        finalStatus = error instanceof ApiRequestError ? error.status : 0;
        const retryableStatus = error instanceof ApiRequestError
          && (error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500);
        if (!retryableStatus || retries >= 3) {
          outcome = 'failed';
          throw error;
        }
        retries += 1;
        const delayMs = Math.min(250 * 2 ** (retries - 1), 2_000);
        emitAssessmentPerformance({
          event: 'save_retry',
          retryCount: retries,
          retryDelayMs: delayMs,
          status: finalStatus,
        });
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
    }
  } finally {
    if (retries > 0) {
      recordAssessmentDuration('save_retry_total', retryStartedAt, {
        retryCount: retries,
        status: finalStatus,
        outcome,
      });
    }
  }
}

async function requestBlob(path: string): Promise<Blob> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: 'same-origin',
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    throw new Error(getErrorMessage(payload));
  }
  return response.blob();
}

function setCsrfToken(token: string): void {
  csrfToken = token;
}

export const apiService = {
  // Authentication
  async loginStudent(loginId: string, password: string): Promise<AuthenticatedUser> {
    const result = await request<{ user: AuthenticatedUser; csrfToken: string }>('/auth/student/login', {
      method: 'POST',
      body: JSON.stringify({ loginId, password }),
    });
    clearAssessmentQuestionsCache();
    assessmentModuleStartRequests.clear();
    setCsrfToken(result.csrfToken);
    return result.user;
  },

  async loginAdmin(email: string, password: string): Promise<AuthenticatedUser> {
    const result = await request<{ user: AuthenticatedUser; csrfToken: string }>('/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    clearAssessmentQuestionsCache();
    assessmentModuleStartRequests.clear();
    setCsrfToken(result.csrfToken);
    return result.user;
  },

  async loginWithGoogle(idToken: string): Promise<AuthenticatedUser> {
    const result = await request<{ user: AuthenticatedUser; csrfToken: string }>('/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
    clearAssessmentQuestionsCache();
    assessmentModuleStartRequests.clear();
    setCsrfToken(result.csrfToken);
    return result.user;
  },

  async getCurrentUser(): Promise<AuthenticatedUser | null> {
    try {
      const result = await request<{ user: AuthenticatedUser; csrfToken: string }>('/auth/me');
      setCsrfToken(result.csrfToken);
      return result.user;
    } catch (error) {
      if (error instanceof Error && error.message === 'authentication_required') {
        csrfToken = null;
        return null;
      }
      throw error;
    }
  },

  async logout(): Promise<void> {
    await request<void>('/auth/logout', { method: 'POST' });
    csrfToken = null;
    clearAssessmentQuestionsCache();
    assessmentModuleStartRequests.clear();
    try {
      clearAssessmentAnswerOutbox();
    } catch {
      console.error('Could not clear pending assessment answers from this browser session.');
    }
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await request<void>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },

  // Assessments
  async getQuestions(): Promise<Question[]> {
    if (assessmentQuestions) return assessmentQuestions;
    if (assessmentQuestionsRequest) return assessmentQuestionsRequest;

    const generation = assessmentQuestionsGeneration;
    const questionsRequest = request<Question[]>('/questions', { method: 'GET' })
      .then(questions => {
        if (generation === assessmentQuestionsGeneration) assessmentQuestions = questions;
        return questions;
      })
      .finally(() => {
        if (generation === assessmentQuestionsGeneration
          && assessmentQuestionsRequest === questionsRequest) {
          assessmentQuestionsRequest = null;
        }
      });
    assessmentQuestionsRequest = questionsRequest;
    return questionsRequest;
  },

  async startAssessmentAttempt(
    educationContext?: EducationContext,
  ): Promise<{ attemptId: string; attemptNumber: number; status?: string; resumed: boolean }> {
    return request('/student/attempts/start', {
      method: 'POST',
      body: JSON.stringify({ educationContext }),
    });
  },

  async getCurrentAssessmentAttempt(): Promise<{
    attempt: null | {
      attemptId: string;
      attemptNumber: number;
      status: string;
      educationContext: EducationContext | null;
      startedAt: string;
      submittedAt: string | null;
    };
    resumeRequired: boolean;
    recoveryAuthorized: boolean;
    modules: Array<{ module_code: string; status: string; started_at: string | null; completed_at: string | null }>;
    answers: Partial<Record<'interest' | 'skills' | 'personality' | 'adaptability' | 'soft-skills', Array<number | null>>> | null;
    answerRevisions: Partial<Record<'interest' | 'skills' | 'personality' | 'adaptability' | 'soft-skills', number[]>> | null;
    invalidAnswerQuestionIds?: Partial<Record<'interest' | 'skills' | 'personality' | 'adaptability' | 'soft-skills', number[]>> | null;
    result: AssessmentResult | null;
  }> {
    return request('/student/attempts/current');
  },

  async startAssessmentModule(attemptId: string, testId: string): Promise<AssessmentModuleStartResult> {
    const key = `${attemptId}:${testId}`;
    const existing = assessmentModuleStartRequests.get(key);
    if (existing) return existing;

    const startRequest = request<AssessmentModuleStartResult>(
      `/student/attempts/${encodeURIComponent(attemptId)}/modules/${encodeURIComponent(testId)}/start`,
      {
      method: 'POST',
      body: JSON.stringify({}),
      },
    );
    assessmentModuleStartRequests.set(key, startRequest);
    try {
      return await startRequest;
    } catch (error) {
      if (assessmentModuleStartRequests.get(key) === startRequest) {
        assessmentModuleStartRequests.delete(key);
      }
      throw error;
    }
  },

  async saveAssessmentAnswer(
    attemptId: string,
    testId: string,
    questionId: number,
    optionIndex: number,
    expectedRevision: number,
    requestId: string,
  ): Promise<number> {
    const result = await retryIdempotentRequest<{ revision: number }>(
      `/student/attempts/${encodeURIComponent(attemptId)}/modules/${encodeURIComponent(testId)}/responses/${questionId}`,
      {
        method: 'PUT',
        body: JSON.stringify({ optionIndex, expectedRevision, requestId }),
      },
    );
    return result.revision;
  },

  async completeAssessmentModule(attemptId: string, testId: string): Promise<void> {
    await request(`/student/attempts/${encodeURIComponent(attemptId)}/modules/${encodeURIComponent(testId)}/complete`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async submitAssessmentAttempt(attemptId: string): Promise<{
    status: 'completed';
    attemptId: string;
    reportPendingCounselling: boolean;
    message: string;
  }> {
    const result = await request<{
      status: 'completed';
      attemptId: string;
      reportPendingCounselling: boolean;
      message: string;
    }>(
      `/student/attempts/${encodeURIComponent(attemptId)}/submit`,
      { method: 'POST', body: JSON.stringify({}) },
    );
    return result;
  },

  async downloadAssessmentReport(attemptId: string): Promise<Blob> {
    return requestBlob(`/student/attempts/${encodeURIComponent(attemptId)}/report.pdf`);
  },

  // Admin operations
  async getAdminDashboard(): Promise<DashboardData> {
    return request('/admin/dashboard');
  },

  async createStudent(payload: { studentId: string; studentName: string; initialPassword: string }): Promise<void> {
    await request('/admin/students', { method: 'POST', body: JSON.stringify(payload) });
  },

  async setStudentStatus(studentId: string, status: 'active' | 'disabled'): Promise<void> {
    await request(`/admin/students/${encodeURIComponent(studentId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  async resetStudentPassword(studentId: string): Promise<string> {
    const response = await request<{ temporaryPassword?: unknown }>(
      `/admin/students/${encodeURIComponent(studentId)}/reset-password`,
      {
        method: 'POST',
      },
    );
    if (typeof response.temporaryPassword !== 'string' || response.temporaryPassword.length === 0) {
      throw new ApiRequestError('password_reset_response_invalid', 502);
    }
    return response.temporaryPassword;
  },

  async authorizeAdditionalAttempt(studentId: string, reason: string): Promise<void> {
    await request(`/admin/students/${encodeURIComponent(studentId)}/authorize-attempt`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  async setAttemptRecoveryAction(
    attemptId: string,
    action: 'resume' | 'investigate',
    reason?: string,
  ): Promise<void> {
    const body = action === 'resume' ? { action, reason } : { action };
    await request(`/admin/attempts/${encodeURIComponent(attemptId)}/recovery-action`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async retryAssessmentProcessing(attemptId: string): Promise<void> {
    const outcome = await request<{
      processingStatus: 'completed' | 'failed';
      report: { status: 'generated' | 'failed' };
    }>(`/admin/attempts/${encodeURIComponent(attemptId)}/processing-retry`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    if (outcome.processingStatus !== 'completed' || outcome.report.status !== 'generated') {
      throw new ApiRequestError(
        'Assessment processing or PDF generation failed. You can retry the operation.',
        200,
      );
    }
  },

  async retryAdminReport(reportId: string): Promise<void> {
    const outcome = await request<{ status: 'generated' | 'failed' }>(
      `/admin/reports/${encodeURIComponent(reportId)}/retry`,
      {
      method: 'POST',
      body: JSON.stringify({}),
      },
    );
    if (outcome.status !== 'generated') {
      throw new ApiRequestError('PDF generation failed. You can retry the operation.', 200);
    }
  },

  async setDiagnosticStatus(eventId: string, status: 'open' | 'investigating' | 'resolved'): Promise<void> {
    await request(`/admin/diagnostics/${encodeURIComponent(eventId)}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
  },

  async getAdminDatabaseHealth(): Promise<{ status: string; checkedAt: string }> {
    return request('/admin/database-health');
  },

  async downloadAdminReport(reportId: string): Promise<Blob> {
    return requestBlob(`/admin/reports/${encodeURIComponent(reportId)}/pdf`);
  },

  async predictCareer(
    answers: AssessmentAnswers,
    studentRef: string,
    responseSetId: string,
    educationContext?: EducationContext,
  ): Promise<{
      studentRef: string;
      responseSetId: string;
      educationContext?: EducationContext;
    riasecRawScores: RiasecScores;
    riasecScores: Partial<Record<RiasecDimension, number>>;
    riasecAnsweredCount: number;
    riasecUnansweredCount: number;
    riasecInvalidCount: number;
    riasecTopDimensions: RiasecDimension[];
    featureScores: AssessmentFeatureScores;
    scoringKeyStatus: AssessmentScoringKeyStatus;
    scoringKeyVersion: string;
    questionBankVersion: string;
    topCareers: CareerMatch[];
    careerRecommendationStatus: CareerRecommendationStatus;
    careerRecommendationMessage: string;
    eligibleCareerCount: number;
    pathwayRecommendations: CareerPathwayRecommendations;
  }> {
    return request('/predict', {
      method: 'POST',
      body: JSON.stringify({ guest: true, answers, studentRef, responseSetId, educationContext }),
    });
  },

  // User Results
  async saveResults(results: AssessmentResult, assessmentAttemptId: string): Promise<void> {
    if (!results.studentRef || !results.responseSetId || !assessmentAttemptId) {
      throw new Error('A student reference and assessment attempt ID are required to save this development result.');
    }
    if (!isAssessmentResultForAttempt(results, assessmentAttemptId, results.studentRef)) {
      throw new Error('The development result does not match the active assessment attempt or is malformed.');
    }

    const resultKey = getLocalResultKey(results.studentRef, results.responseSetId);
    const savedResults = window.localStorage.getItem(resultKey);
    if (savedResults !== null) {
      let existingResult: unknown;
      try {
        existingResult = JSON.parse(savedResults);
      } catch {
        throw new Error('Saved development results are invalid. Clear local development data and try again.');
      }
      if (!isAssessmentResultForAttempt(existingResult, assessmentAttemptId, results.studentRef)) {
        throw new Error('Saved development results do not match this assessment attempt.');
      }
    } else {
      window.localStorage.setItem(resultKey, JSON.stringify(results));
    }
    window.localStorage.setItem(LATEST_LOCAL_RESULT_KEY, resultKey);
  },

  getLocalResultForAttempt(studentRef: string, responseSetId: string): AssessmentResult | null {
    if (!studentRef || !responseSetId) {
      throw new Error('A student reference and assessment attempt ID are required to retrieve a development result.');
    }
    const savedResults = window.localStorage.getItem(getLocalResultKey(studentRef, responseSetId));
    if (savedResults === null) return null;

    let result: unknown;
    try {
      result = JSON.parse(savedResults);
    } catch {
      throw new Error('Saved development results are invalid. Clear local development data and try again.');
    }
    if (!isAssessmentResultForAttempt(result, responseSetId, studentRef)) {
      throw new Error('Saved development results do not match this assessment attempt.');
    }
    return result;
  },

  async getLatestResults(): Promise<AssessmentResult | null> {
    const latestResultKey = window.localStorage.getItem(LATEST_LOCAL_RESULT_KEY);
    const savedResults = latestResultKey
      ? window.localStorage.getItem(latestResultKey)
      : window.localStorage.getItem(LOCAL_RESULTS_STORAGE_KEY);
    if (latestResultKey && savedResults === null) {
      throw new Error('The latest saved development result is missing. Clear local development data and try again.');
    }
    if (savedResults === null) return null;

    try {
      const result: unknown = JSON.parse(savedResults);
      if (!isAssessmentResultPayload(result)) {
        throw new Error('Saved development results are malformed. Clear local development data and try again.');
      }
      return result;
    } catch {
      throw new Error('Saved development results are invalid. Clear local development data and try again.');
    }
  }
};
