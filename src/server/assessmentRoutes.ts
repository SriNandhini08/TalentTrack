import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { Response, Router } from 'express';
import { Pool, PoolClient } from 'pg';
import {
  ASSESSMENT_FEATURE_ORDER,
  ASSESSMENT_SUBMISSION_SCHEMA_VERSION,
  ASSESSMENT_VECTOR_SCHEMA_VERSION,
  AssessmentFeatureScore,
  AssessmentScoreStatus,
  AssessmentAnswers,
  AssessmentResult,
  EducationContext,
  Question,
  RiasecDimension,
  RiasecScoreProjection,
  TestId,
  CareerMatch,
} from '../types';
import { getCareerRecommendations } from '../lib/careerRecommendations';
import { AssessmentScoringError, scoreAssessmentAnswers } from '../lib/assessmentScoring';
import { getRiasecV2QuestionIdentity } from '../lib/riasecScoring';
import {
  AssessmentScoringKeyValidationResult,
  AssessmentScoringUnavailableError,
  requireReadyAssessmentScoringKey,
} from '../lib/assessmentScoringKey';
import { parseEducationContext } from '../lib/educationContext';
import { buildStudentReportPdf, getStudentReportFilename } from '../lib/studentReportPdf';
import {
  assessmentResponseFingerprintsMatch,
  createAssessmentResponseFingerprint,
} from './assessmentResponseFingerprint';
import {
  AuthConfig,
  AuthenticatedRequest,
  requireAuthenticatedUser,
  requireCsrf,
} from './security';
import { requireRole } from './auth/middleware';
import { recordDiagnosticEvent } from './diagnostics';
import { logAssessmentPerformance } from './assessmentPerformance';

const TEST_IDS: readonly TestId[] = ['interest', 'skills', 'personality', 'adaptability', 'soft-skills'];
const RIASEC_DIMENSIONS: readonly RiasecDimension[] = [
  'Realistic', 'Investigative', 'Artistic', 'Social', 'Enterprising', 'Conventional',
];
const ENGINE_VERSION = 'talenttrack-assessment-engine-v2';
const REPORT_SCHEMA_VERSION = 'talenttrack-student-report-v1';

export interface ResponseRow {
  module_code: TestId;
  question_id: number;
  response_state: 'answered' | 'unanswered' | 'invalid';
  selected_option_index: number | null;
  selected_likert_value: number | null;
  question_key: string | null;
  option_key: string | null;
  revision?: number;
}

interface StoredScoreRow {
  feature_code: string;
  score: string | number | null;
  raw_value: string | number | null;
  answered_count: number;
  unanswered_count: number;
  invalid_count: number;
}

const INVALID_PERSISTED_OPTION_ID = '__invalid_persisted_option__';

interface AttemptOwner extends AuthenticatedRequest {
  authUser: NonNullable<AuthenticatedRequest['authUser']>;
}

type QueryMeasurement = <Result>(execute: () => Promise<Result>) => Promise<Result>;

function isValidModule(value: string): value is TestId {
  return TEST_IDS.includes(value as TestId);
}

interface AssessmentModuleSnapshot {
  answers: Array<number | null>;
  answerRevisions: number[];
  invalidQuestionIds: number[];
}

function indexResponseRows(rows: readonly ResponseRow[]): Map<string, ResponseRow> {
  const responseRowsByKey = new Map<string, ResponseRow>();
  for (const row of rows) {
    const key = `${row.module_code}:${row.question_id}`;
    if (responseRowsByKey.has(key)) throw new Error('duplicate_assessment_response');
    responseRowsByKey.set(key, row);
  }
  return responseRowsByKey;
}

function buildModuleSnapshot(
  testId: TestId,
  moduleQuestions: readonly Question[],
  responseRowsByKey: ReadonlyMap<string, ResponseRow>,
): AssessmentModuleSnapshot {
  const rows = moduleQuestions.map(question => responseRowsByKey.get(`${testId}:${question.id}`));
  const invalidQuestionIds: number[] = [];
  const answers = moduleQuestions.map((question, index) => {
    const row = rows[index];
    if (!row || row.response_state === 'unanswered') return null;
    if (row.response_state === 'invalid') {
      invalidQuestionIds.push(question.id);
      return null;
    }

    let answer: number | null;
    if (testId === 'interest') {
      const optionIndex = question.optionIds?.indexOf(row.option_key ?? '');
      answer = row.question_key === question.questionKey
        && optionIndex !== undefined
        && optionIndex >= 0
        ? optionIndex
        : null;
    } else if (testId === 'personality') {
      const likertValue = row.selected_likert_value;
      answer = typeof likertValue === 'number'
        && Number.isSafeInteger(likertValue)
        && likertValue >= 1
        && likertValue <= question.options.length
        ? question.options.length - likertValue
        : null;
    } else {
      answer = row.selected_option_index;
    }

    if (answer === null || !validOption(question, answer)) {
      invalidQuestionIds.push(question.id);
      return null;
    }
    return answer;
  });
  return {
    answers,
    answerRevisions: rows.map(row => row?.revision ?? 0),
    invalidQuestionIds,
  };
}

function validOption(question: Question, optionIndex: unknown): optionIndex is number {
  return typeof optionIndex === 'number'
    && Number.isSafeInteger(optionIndex)
    && optionIndex >= 0
    && optionIndex < question.options.length;
}

function asyncError(res: Response, code: string): void {
  res.status(503).json({ error: code });
}

async function bindAttemptToSession(
  client: PoolClient,
  req: AttemptOwner,
  attemptId: string,
  activeSessionId: string | null,
  measureQuery: QueryMeasurement = execute => execute(),
): Promise<boolean> {
  if (activeSessionId === req.authUser.sessionId) return true;
  const authorization = await measureQuery(() => client.query<{ recovery_id: string }>(
    `SELECT recovery_id
       FROM talenttrack.assessment_recovery_authorizations
      WHERE attempt_id = $1 AND student_user_id = $2 AND status = 'authorized'
      ORDER BY authorized_at DESC LIMIT 1
      FOR UPDATE`,
    [attemptId, req.authUser.id],
  ));
  const recovery = authorization.rows[0];
  if (!recovery) return false;

  await measureQuery(() => client.query(
    `UPDATE talenttrack.assessment_attempts
        SET active_session_id = $2, updated_at = CURRENT_TIMESTAMP
      WHERE attempt_id = $1 AND student_user_id = $3 AND status = 'in_progress'`,
    [attemptId, req.authUser.sessionId, req.authUser.id],
  ));
  await measureQuery(() => client.query(
    `UPDATE talenttrack.assessment_recovery_authorizations
        SET status = 'resumed', outcome = 'resumed', resumed_at = CURRENT_TIMESTAMP,
            resumed_session_id = $2, outcome_at = CURRENT_TIMESTAMP
      WHERE recovery_id = $1 AND status = 'authorized'`,
    [recovery.recovery_id, req.authUser.sessionId],
  ));
  await measureQuery(() => client.query(
    `INSERT INTO talenttrack.assessment_attempt_events
       (event_id, attempt_id, actor_user_id, event_code, details)
     VALUES ($1, $2, $3, 'assessment_resumed', $4::jsonb)`,
    [
      randomUUID(),
      attemptId,
      req.authUser.id,
      JSON.stringify({ recoveryId: recovery.recovery_id, outcome: 'resumed' }),
    ],
  ));
  return true;
}

export function answersFromRows(
  rows: ResponseRow[],
  questions: readonly Question[],
): AssessmentAnswers {
  const result: AssessmentAnswers = {
    interest: [],
    skills: [],
    personality: [],
    adaptability: [],
    'soft-skills': [],
  };
  const byQuestionKey = new Map<string, ResponseRow>();
  for (const row of rows) {
    const key = `${row.module_code}:${row.question_id}`;
    if (byQuestionKey.has(key)) {
      throw new Error('duplicate_assessment_response');
    }
    byQuestionKey.set(key, row);
  }
  for (const testId of TEST_IDS) {
    const moduleQuestions = questions.filter(question => question.testId === testId).sort((a, b) => a.id - b.id);
    if (testId === 'interest') {
      result.interest = moduleQuestions.map(question => {
        const identity = getRiasecV2QuestionIdentity(question.id);
        const row = byQuestionKey.get(`${testId}:${question.id}`);
        if (!row || row.response_state === 'unanswered') {
          return { questionId: identity.questionId, optionId: '' };
        }
        if (
          row.response_state === 'invalid'
          || row.question_key !== identity.questionId
          || !row.option_key
          || !identity.optionIds.includes(row.option_key)
        ) {
          return { questionId: identity.questionId, optionId: INVALID_PERSISTED_OPTION_ID };
        }
        return { questionId: identity.questionId, optionId: row.option_key };
      });
      continue;
    }
    const values = moduleQuestions.map(question => {
      const row = byQuestionKey.get(`${testId}:${question.id}`);
      if (!row || row.response_state === 'unanswered') return undefined;
      if (row.response_state === 'invalid') return undefined;
      if (testId === 'personality') {
        const value = row.selected_likert_value;
        return typeof value === 'number'
          && Number.isSafeInteger(value)
          && value >= 1
          && value <= question.options.length
          ? value
          : undefined;
      }
      const value = row.selected_option_index;
      return validOption(question, value) ? value : undefined;
    });
    result[testId] = values as number[];
  }
  return result;
}

export function getInvalidAssessmentResponseQuestionIds(
  rows: ResponseRow[],
  questions: readonly Question[],
): Partial<Record<TestId, number[]>> {
  const byQuestionKey = indexResponseRows(rows);
  const invalid: Partial<Record<TestId, number[]>> = {};
  for (const testId of TEST_IDS) {
    const invalidQuestionIds = questions
      .filter(question => question.testId === testId)
      .filter(question => {
        const row = byQuestionKey.get(`${testId}:${question.id}`);
        if (!row || row.response_state === 'unanswered') return false;
        if (row.response_state === 'invalid') return true;
        if (testId === 'interest') {
          const identity = getRiasecV2QuestionIdentity(question.id);
          return row.question_key !== identity.questionId
            || !identity.optionIds.includes(row.option_key ?? '');
        }
        if (testId === 'personality') {
          return typeof row.selected_likert_value !== 'number'
            || !Number.isSafeInteger(row.selected_likert_value)
            || row.selected_likert_value < 1
            || row.selected_likert_value > question.options.length;
        }
        return !validOption(question, row.selected_option_index);
      })
      .map(question => question.id);
    if (invalidQuestionIds.length > 0) invalid[testId] = invalidQuestionIds;
  }
  return invalid;
}

export interface AssessmentModuleQuestionCoverageIssues {
  missingQuestionIds: number[];
  duplicateQuestionIds: number[];
  unknownQuestionIds: number[];
  unansweredQuestionIds: number[];
}

export function getAssessmentModuleQuestionCoverageIssues(
  expectedQuestionIds: readonly number[],
  responseRows: readonly Pick<ResponseRow, 'question_id' | 'response_state'>[],
): AssessmentModuleQuestionCoverageIssues {
  const expectedIds = new Set(expectedQuestionIds);
  const responseCounts = new Map<number, number>();
  const answeredIds = new Set<number>();
  const unknownIds = new Set<number>();

  for (const row of responseRows) {
    responseCounts.set(row.question_id, (responseCounts.get(row.question_id) ?? 0) + 1);
    if (!expectedIds.has(row.question_id)) unknownIds.add(row.question_id);
    if (row.response_state === 'answered') answeredIds.add(row.question_id);
  }

  return {
    missingQuestionIds: expectedQuestionIds.filter(id => !responseCounts.has(id)),
    duplicateQuestionIds: [...responseCounts.entries()]
      .filter(([, count]) => count > 1)
      .map(([id]) => id),
    unknownQuestionIds: [...unknownIds],
    unansweredQuestionIds: expectedQuestionIds.filter(id =>
      responseCounts.has(id) && !answeredIds.has(id),
    ),
  };
}

export class AssessmentContentVersionMismatchError extends Error {
  readonly code = 'assessment_content_version_mismatch';

  constructor() {
    super('Assessment content versions do not match the active runtime.');
    this.name = 'AssessmentContentVersionMismatchError';
  }
}

export async function attemptHasCurrentContentVersions(
  queryable: Pool | PoolClient,
  attemptId: string,
  studentUserId: string,
  questionBankVersion: string,
  scoringKeyVersion: string,
  measureQuery: QueryMeasurement = execute => execute(),
): Promise<boolean> {
  const versionResult = await measureQuery(() => queryable.query<{
    question_bank_version: string;
    scoring_key_version: string;
  }>(
    `SELECT content.question_bank_version, content.scoring_key_version
       FROM talenttrack.assessment_attempts at
       JOIN talenttrack.assessment_content_versions content
         ON content.content_version_id = at.content_version_id
      WHERE at.attempt_id = $1 AND at.student_user_id = $2`,
    [attemptId, studentUserId],
  ));
  const version = versionResult.rows[0];
  return version !== undefined
    && version.question_bank_version === questionBankVersion
    && version.scoring_key_version === scoringKeyVersion;
}

function readStoredScore(
  value: string | number | null | undefined,
  minimum: number,
  maximum: number,
): { value: number | null; status: AssessmentScoreStatus } {
  if (value === undefined) return { value: null, status: 'missing' };
  if (value === null) return { value: null, status: 'unavailable' };
  const parsed = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim() !== ''
      ? Number(value)
      : Number.NaN;
  return Number.isFinite(parsed) && parsed >= minimum && parsed <= maximum
    ? { value: parsed, status: 'measured' }
    : { value: null, status: 'invalid' };
}

function readStoredCount(value: unknown): number | null {
  const parsed = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim() !== ''
      ? Number(value)
      : Number.NaN;
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

function getPersistedRiasecCounts(
  responseRows: readonly ResponseRow[],
  questions: readonly Question[],
): { answered: number; unanswered: number; invalid: number } {
  const rowsByQuestion = new Map<number, ResponseRow>();
  for (const row of responseRows) {
    if (row.module_code !== 'interest') continue;
    if (rowsByQuestion.has(row.question_id)) throw new Error('duplicate_assessment_response');
    rowsByQuestion.set(row.question_id, row);
  }

  let answered = 0;
  let unanswered = 0;
  let invalid = 0;
  for (const question of questions.filter(item => item.testId === 'interest')) {
    const row = rowsByQuestion.get(question.id);
    if (!row || row.response_state === 'unanswered') {
      unanswered += 1;
      continue;
    }
    if (row.response_state === 'invalid') {
      invalid += 1;
      continue;
    }
    const identity = getRiasecV2QuestionIdentity(question.id);
    if (row.question_key === identity.questionId && identity.optionIds.includes(row.option_key ?? '')) {
      answered += 1;
    } else {
      invalid += 1;
    }
  }
  return { answered, unanswered, invalid };
}

export function asAssessmentResult(
  resultRow: {
    student_ref: string;
    response_set_id: string;
    education_context: EducationContext | null;
    career_recommendation_status: AssessmentResult['careerRecommendationStatus'];
    career_recommendation_message: string | null;
    eligible_career_count: number | null;
    pathway_recommendations: AssessmentResult['pathwayRecommendations'] | null;
    scoring_key_status: AssessmentResult['scoringKeyStatus'];
    scoring_key_version: string;
    question_bank_version: string;
  },
  scoreRows: StoredScoreRow[],
  careers: Array<{ recommendation_details: CareerMatch }>,
  answers: AssessmentAnswers,
  responseRows: ResponseRow[],
  questions: readonly Question[],
): AssessmentResult {
  const responseCounts = getPersistedRiasecCounts(responseRows, questions);
  const interestQuestionCount = questions.filter(question => question.testId === 'interest').length;
  const riasecComplete = interestQuestionCount === responseCounts.answered
    && responseCounts.unanswered === 0
    && responseCounts.invalid === 0;
  const scoreRowsByFeature = new Map(scoreRows.map(row => [row.feature_code, row]));
  const featureScores = Object.fromEntries(ASSESSMENT_FEATURE_ORDER.map(feature => {
    const row = scoreRowsByFeature.get(feature);
    const storedScore = readStoredScore(row?.score, 0, 100);
    const isInterest = feature.startsWith('interest_');
    const score = isInterest && !riasecComplete && storedScore.status === 'measured'
      ? { value: null, status: 'unavailable' as const }
      : storedScore;
    const rawValue = isInterest ? readStoredScore(row?.raw_value, 0, 20) : undefined;
    const normalizedRawValue = isInterest && !riasecComplete && rawValue?.status === 'measured'
      ? { value: rawValue.value, status: 'unavailable' as const }
      : rawValue;
    return [feature, {
      score: score.value,
      scoreStatus: score.status,
      ...(isInterest ? {
        rawValue: normalizedRawValue?.value ?? null,
        rawValueStatus: normalizedRawValue?.status ?? 'missing',
      } : {}),
      answeredCount: row ? readStoredCount(row.answered_count) : null,
      unansweredCount: row ? readStoredCount(row.unanswered_count) : null,
      invalidCount: row ? readStoredCount(row.invalid_count) : null,
    } satisfies AssessmentFeatureScore];
  })) as NonNullable<AssessmentResult['featureScores']>;
  const riasec: RiasecScoreProjection = {};
  const riasecRawScores: RiasecScoreProjection = {};
  for (const dimension of RIASEC_DIMENSIONS) {
    const feature = `interest_${dimension.toLocaleLowerCase('en-US')}` as keyof typeof featureScores;
    const hydrated = featureScores[feature];
    if (hydrated.scoreStatus !== 'missing') riasec[dimension] = hydrated.score;
    if (hydrated.rawValueStatus !== 'missing') riasecRawScores[dimension] = hydrated.rawValue ?? null;
  }
  const hasCompleteScores = riasecComplete
    && RIASEC_DIMENSIONS.every(dimension => typeof riasec[dimension] === 'number');
  const riasecTopDimensions = hasCompleteScores
    ? [...RIASEC_DIMENSIONS]
      .sort((left, right) => (riasec[right] as number) - (riasec[left] as number)
        || RIASEC_DIMENSIONS.indexOf(left) - RIASEC_DIMENSIONS.indexOf(right))
      .slice(0, 3)
    : [];
  const canShowStoredRecommendations = hasCompleteScores;
  const pathwayRecommendations = resultRow.pathway_recommendations
    && resultRow.education_context?.stage === 'class10'
    && !hasCompleteScores
    ? {
      ...resultRow.pathway_recommendations,
      status: 'insufficient_data' as const,
      message: 'Class 10 pathway scores are unavailable because complete valid RIASEC results are missing.',
      pathways: [],
    }
    : resultRow.pathway_recommendations ?? undefined;

  return {
    studentRef: resultRow.student_ref,
    responseSetId: resultRow.response_set_id,
    educationContext: resultRow.education_context ?? undefined,
    riasec,
    riasecRawScores,
    riasecAnsweredCount: responseCounts.answered,
    riasecUnansweredCount: responseCounts.unanswered,
    riasecInvalidCount: responseCounts.invalid,
    riasecTopDimensions,
    featureScores,
    scoringKeyStatus: resultRow.scoring_key_status,
    scoringKeyVersion: resultRow.scoring_key_version,
    questionBankVersion: resultRow.question_bank_version,
    careerRecommendationStatus: canShowStoredRecommendations
      ? resultRow.career_recommendation_status
      : 'insufficient_data',
    careerRecommendationMessage: canShowStoredRecommendations
      ? resultRow.career_recommendation_message ?? undefined
      : 'Career recommendations are unavailable until all RIASEC responses and scores are complete.',
    eligibleCareerCount: canShowStoredRecommendations ? resultRow.eligible_career_count ?? undefined : 0,
    pathwayRecommendations,
    skills: answers.skills,
    personality: answers.personality,
    adaptability: answers.adaptability,
    softSkills: answers['soft-skills'],
    topCareers: canShowStoredRecommendations
      ? careers.map(item => item.recommendation_details)
      : [],
    skillGaps: [],
  };
}

async function loadStoredResult(
  pool: Pool,
  attemptId: string,
  questions: readonly Question[],
  measureQuery: QueryMeasurement = execute => execute(),
): Promise<AssessmentResult | null> {
  const stored = await measureQuery(() => pool.query<{
    result_id: string;
    student_ref: string;
    response_set_id: string;
    education_context: EducationContext | null;
    career_recommendation_status: AssessmentResult['careerRecommendationStatus'];
    career_recommendation_message: string | null;
    eligible_career_count: number | null;
    pathway_recommendations: AssessmentResult['pathwayRecommendations'] | null;
    scoring_key_status: AssessmentResult['scoringKeyStatus'];
    scoring_key_version: string;
    question_bank_version: string;
  }>(
    `SELECT result.result_id, u.login_id AS student_ref, at.attempt_id AS response_set_id,
            at.education_context, result.career_recommendation_status,
            result.career_recommendation_message, result.eligible_career_count,
            result.pathway_recommendations, content.scoring_key_status,
            content.scoring_key_version, content.question_bank_version
       FROM talenttrack.assessment_results result
       JOIN talenttrack.assessment_attempts at ON at.attempt_id = result.attempt_id
       JOIN talenttrack.assessment_content_versions content
         ON content.content_version_id = at.content_version_id
       JOIN talenttrack.app_users u ON u.user_id = at.student_user_id
      WHERE at.attempt_id = $1`,
    [attemptId],
  ));
  const resultRow = stored.rows[0];
  if (!resultRow) return null;
  const [scores, careers, responseRows] = await Promise.all([
    measureQuery(() => pool.query(
      `SELECT feature_code, score, raw_value, answered_count, unanswered_count, invalid_count
         FROM talenttrack.assessment_dimension_scores WHERE attempt_id = $1`,
      [attemptId],
    )),
    measureQuery(() => pool.query<{ recommendation_details: CareerMatch }>(
      `SELECT recommendation_details FROM talenttrack.career_recommendations
        WHERE result_id = $1 ORDER BY rank`,
      [resultRow.result_id],
    )),
    measureQuery(() => pool.query<ResponseRow>(
      `SELECT module_code, question_id, response_state, selected_option_index,
              selected_likert_value, question_key, option_key
         FROM talenttrack.assessment_responses WHERE attempt_id = $1`,
      [attemptId],
    )),
  ]);
  return asAssessmentResult(
    resultRow,
    scores.rows,
    careers.rows,
    answersFromRows(responseRows.rows, questions),
    responseRows.rows,
    questions,
  );
}

async function persistStudentReport(
  pool: Pool,
  studentName: string,
  result: AssessmentResult,
): Promise<{ reportId: string; status: 'generated' | 'failed'; error?: string }> {
  const attemptId = result.responseSetId;
  if (!attemptId) throw new Error('Assessment report requires a saved attempt ID.');
  const client = await pool.connect();
  let transactionOpen = false;
  try {
    await client.query('BEGIN');
    transactionOpen = true;
    const attempt = await client.query(
      `SELECT 1 FROM talenttrack.assessment_attempts WHERE attempt_id = $1 FOR UPDATE`,
      [attemptId],
    );
    if (attempt.rowCount === 0) throw new Error('Assessment attempt was not found.');
    const existing = await client.query<{
      report_id: string;
      generation_status: 'generating' | 'generated' | 'failed';
    }>(
      `SELECT report_id, generation_status FROM talenttrack.student_reports
        WHERE attempt_id = $1 FOR UPDATE`,
      [attemptId],
    );
    if (existing.rows[0]?.generation_status === 'generated') {
      await client.query('COMMIT');
      transactionOpen = false;
      return { reportId: existing.rows[0].report_id, status: 'generated' };
    }
    const reportId = existing.rows[0]?.report_id ?? randomUUID();
    const fileName = getStudentReportFilename(result.studentRef);
    await client.query(
      `INSERT INTO talenttrack.student_reports
         (report_id, attempt_id, generation_status, file_name)
       VALUES ($1, $2, 'generating', $3)
       ON CONFLICT (attempt_id) DO UPDATE
         SET generation_status = 'generating', file_name = EXCLUDED.file_name,
             pdf_bytes = NULL, generated_at = NULL, failure_code = NULL,
             failure_message = NULL, updated_at = CURRENT_TIMESTAMP`,
      [reportId, attemptId, fileName],
    );
    let bytes: Buffer;
    try {
      const pdf = await buildStudentReportPdf(studentName, result);
      bytes = Buffer.from(pdf.output('arraybuffer'));
    } catch {
      console.error('Student PDF generation failed.');
      await client.query(
        `UPDATE talenttrack.student_reports
            SET generation_status = 'failed', pdf_bytes = NULL, generated_at = NULL,
                failure_code = 'pdf_generation_failed',
                failure_message = 'Report generation failed. An administrator can retry.',
                updated_at = CURRENT_TIMESTAMP
          WHERE attempt_id = $1`,
        [attemptId],
      );
      await client.query('COMMIT');
      transactionOpen = false;
      await recordDiagnosticEvent(pool, {
        service: 'report-generation',
        category: 'Report generation',
        severity: 'warning',
        errorCode: 'pdf_generation_failed',
        safeMessage: 'Student PDF generation failed.',
        affectedAttemptId: attemptId,
      });
      return { reportId, status: 'failed', error: 'report_generation_failed' };
    }
    await client.query(
      `UPDATE talenttrack.student_reports
          SET generation_status = 'generated', pdf_bytes = $2,
              generated_at = CURRENT_TIMESTAMP, failure_code = NULL,
              failure_message = NULL, updated_at = CURRENT_TIMESTAMP
        WHERE attempt_id = $1`,
      [attemptId, bytes],
    );
    await client.query('COMMIT');
    transactionOpen = false;
    return { reportId, status: 'generated' };
  } catch {
    if (transactionOpen) {
      try {
        await client.query('ROLLBACK');
      } catch {
        console.error('Student report transaction rollback failed.');
      }
    }
    throw new Error('report_storage_failed');
  } finally {
    client.release();
  }
}

export async function regenerateStudentReport(
  pool: Pool,
  attemptId: string,
  questions: readonly Question[],
): Promise<{ reportId: string; status: 'generated' | 'failed'; error?: string }> {
  const attempt = await pool.query<{ student_name: string }>(
    `SELECT COALESCE(p.preferred_name, concat_ws(' ', p.given_name, p.family_name), u.login_id) AS student_name
       FROM talenttrack.assessment_attempts at
       JOIN talenttrack.app_users u ON u.user_id = at.student_user_id
       LEFT JOIN talenttrack.student_profiles p ON p.user_id = u.user_id
      WHERE at.attempt_id = $1 AND at.status = 'scored'`,
    [attemptId],
  );
  const student = attempt.rows[0];
  if (!student) throw new Error('A completed assessment attempt was not found.');
  const result = await loadStoredResult(pool, attemptId, questions);
  if (!result) throw new Error('Saved assessment results were not found.');
  return persistStudentReport(pool, student.student_name, result);
}

export async function processSubmittedAssessment(
  pool: Pool,
  attemptId: string,
  actorUserId: string,
  questions: readonly Question[],
  scoringKeyValidation: AssessmentScoringKeyValidationResult,
): Promise<{ result: AssessmentResult; report: { reportId: string; status: 'generated' | 'failed'; error?: string } }> {
  const client = await pool.connect();
  let failureStage = 'load_submission';
  let result: AssessmentResult | null = null;
  let studentName = '';
  let studentUserId: string | null = null;
  try {
    await client.query('BEGIN');
    const attemptResult = await client.query<{
      student_user_id: string;
      login_id: string;
      student_name: string;
      education_context: EducationContext | null;
      status: string;
    }>(
      `SELECT at.student_user_id, u.login_id,
              COALESCE(p.preferred_name, concat_ws(' ', p.given_name, p.family_name), u.login_id) AS student_name,
              at.education_context, at.status
         FROM talenttrack.assessment_attempts at
         JOIN talenttrack.app_users u ON u.user_id = at.student_user_id
         LEFT JOIN talenttrack.student_profiles p ON p.user_id = u.user_id
        WHERE at.attempt_id = $1 FOR UPDATE OF at`,
      [attemptId],
    );
    const attempt = attemptResult.rows[0];
    if (!attempt || !['submitted', 'scored'].includes(attempt.status)) {
      await client.query('ROLLBACK');
      throw new Error('assessment_submission_not_ready');
    }
    studentName = attempt.student_name;
    studentUserId = attempt.student_user_id;

    if (attempt.status === 'scored') {
      await client.query('COMMIT');
      const stored = await loadStoredResult(pool, attemptId, questions);
      if (!stored) throw new Error('assessment_result_missing');
      result = stored;
    } else {
      const scoringKey = requireReadyAssessmentScoringKey(scoringKeyValidation);
      if (!await attemptHasCurrentContentVersions(
        client,
        attemptId,
        attempt.student_user_id,
        scoringKey.questionBankVersion,
        scoringKey.keyVersion,
      )) {
        throw new AssessmentContentVersionMismatchError();
      }
      await client.query(
        `UPDATE talenttrack.assessment_attempts
            SET processing_status = 'processing', processing_failure_stage = NULL,
                processing_error_code = NULL, updated_at = CURRENT_TIMESTAMP
          WHERE attempt_id = $1`,
        [attemptId],
      );
      failureStage = 'load_answers';
      const responseRows = await client.query<ResponseRow>(
        `SELECT module_code, question_id, response_state, selected_option_index,
                selected_likert_value, question_key, option_key
           FROM talenttrack.assessment_responses WHERE attempt_id = $1`,
        [attemptId],
      );
      const invalidResponses = getInvalidAssessmentResponseQuestionIds(responseRows.rows, questions);
      if (Object.values(invalidResponses).some(questionIds => (questionIds?.length ?? 0) > 0)) {
        throw new AssessmentScoringError(
          'invalid_answers',
          'Persisted assessment responses contain invalid values.',
        );
      }
      const answers = answersFromRows(responseRows.rows, questions);

      failureStage = 'scoring';
      const scoring = scoreAssessmentAnswers(answers, questions, scoringKeyValidation);
      failureStage = 'career_mapping';
      const mapping = getCareerRecommendations(
        scoring.featureScores,
        undefined,
        attempt.education_context ?? undefined,
      );
      const resultId = randomUUID();
      failureStage = 'persist_result';
      await client.query(
        `INSERT INTO talenttrack.assessment_results
           (result_id, attempt_id, career_recommendation_status, career_recommendation_message,
            eligible_career_count, pathway_recommendations, report_schema_version)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
        [
          resultId,
          attemptId,
          mapping.status,
          mapping.message,
          mapping.eligibleCareerCount,
          JSON.stringify(mapping.pathwayRecommendations),
          REPORT_SCHEMA_VERSION,
        ],
      );
      const dimensionRows = ASSESSMENT_FEATURE_ORDER.map(feature => {
        const score = scoring.featureScores[feature];
        const riasecDimension = feature.startsWith('interest_')
          ? RIASEC_DIMENSIONS.find(dimension => `interest_${dimension.toLocaleLowerCase('en-US')}` === feature)
          : undefined;
        return {
          feature,
          score: score.score,
          rawValue: riasecDimension ? scoring.riasecRawScores[riasecDimension] : null,
          answeredCount: score.answeredCount,
          unansweredCount: score.unansweredCount,
          invalidCount: score.invalidCount,
        };
      });
      await client.query(
        `INSERT INTO talenttrack.assessment_dimension_scores
           (attempt_id, feature_code, score, raw_value, answered_count, unanswered_count, invalid_count)
         SELECT $1, dimension.feature_code, dimension.score, dimension.raw_value,
                dimension.answered_count, dimension.unanswered_count, dimension.invalid_count
           FROM unnest(
             $2::text[], $3::numeric[], $4::numeric[],
             $5::smallint[], $6::smallint[], $7::smallint[]
           ) AS dimension(feature_code, score, raw_value, answered_count, unanswered_count, invalid_count)`,
        [
          attemptId,
          dimensionRows.map(row => row.feature),
          dimensionRows.map(row => row.score),
          dimensionRows.map(row => row.rawValue),
          dimensionRows.map(row => row.answeredCount),
          dimensionRows.map(row => row.unansweredCount),
          dimensionRows.map(row => row.invalidCount),
        ],
      );
      const careerRows = mapping.recommendations.map(career => ({
        rank: career.rank,
        career_id: career.id,
        career_name: career.name,
        cluster_code: career.cluster,
        match_score: career.match,
        profile_version: scoring.scoringKeyVersion,
        recommendation_details: career,
      }));
      await client.query(
        `INSERT INTO talenttrack.career_recommendations
           (result_id, rank, career_id, career_name, cluster_code, match_score,
            profile_version, recommendation_details)
         SELECT $1, recommendation.rank, recommendation.career_id, recommendation.career_name,
                recommendation.cluster_code, recommendation.match_score,
                recommendation.profile_version, recommendation.recommendation_details
           FROM jsonb_to_recordset($2::jsonb) AS recommendation(
             rank smallint, career_id text, career_name text, cluster_code text,
             match_score numeric, profile_version text, recommendation_details jsonb
           )`,
        [resultId, JSON.stringify(careerRows)],
      );
      await client.query(
        `UPDATE talenttrack.assessment_attempts
            SET status = 'scored', scored_at = CURRENT_TIMESTAMP,
                processing_status = 'completed', processing_failure_stage = NULL,
                processing_error_code = NULL, updated_at = CURRENT_TIMESTAMP
          WHERE attempt_id = $1`,
        [attemptId],
      );
      await client.query(
        `INSERT INTO talenttrack.assessment_attempt_events
           (event_id, attempt_id, actor_user_id, event_code)
         VALUES ($1, $2, $3, 'processing_completed')`,
        [randomUUID(), attemptId, actorUserId],
      );
      await client.query('COMMIT');
      result = {
        studentRef: attempt.login_id,
        responseSetId: attemptId,
        educationContext: attempt.education_context ?? undefined,
        riasec: scoring.riasecScores,
        riasecRawScores: scoring.riasecRawScores,
        riasecAnsweredCount: scoring.riasecAnsweredCount,
        riasecUnansweredCount: scoring.riasecUnansweredCount,
        riasecInvalidCount: scoring.riasecInvalidCount,
        riasecTopDimensions: scoring.riasecTopDimensions,
        featureScores: scoring.featureScores,
        scoringKeyStatus: scoring.scoringKeyStatus,
        scoringKeyVersion: scoring.scoringKeyVersion,
        questionBankVersion: scoring.questionBankVersion,
        careerRecommendationStatus: mapping.status,
        careerRecommendationMessage: mapping.message,
        eligibleCareerCount: mapping.eligibleCareerCount,
        pathwayRecommendations: mapping.pathwayRecommendations,
        skills: answers.skills,
        personality: answers.personality,
        adaptability: answers.adaptability,
        softSkills: answers['soft-skills'],
        topCareers: mapping.recommendations,
        skillGaps: [],
      };
    }
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      console.error('Assessment processing transaction rollback failed.');
    }
    const errorCode = error instanceof AssessmentContentVersionMismatchError
      ? error.code
      : error instanceof AssessmentScoringUnavailableError
        ? error.code
        : error instanceof AssessmentScoringError
          ? error.code
          : 'assessment_processing_failed';
    try {
      await pool.query(
        `UPDATE talenttrack.assessment_attempts
            SET processing_status = 'failed', processing_failure_stage = $2,
                processing_error_code = $3, processing_retry_count = processing_retry_count + 1,
                updated_at = CURRENT_TIMESTAMP
          WHERE attempt_id = $1 AND status = 'submitted'`,
        [attemptId, failureStage, errorCode],
      );
      await pool.query(
        `INSERT INTO talenttrack.assessment_attempt_events
           (event_id, attempt_id, actor_user_id, event_code, details)
         SELECT $1, $2, $3, 'processing_failed', $4::jsonb
          WHERE EXISTS (
            SELECT 1 FROM talenttrack.assessment_attempts
             WHERE attempt_id = $2 AND status = 'submitted' AND processing_status = 'failed'
          )`,
        [randomUUID(), attemptId, actorUserId, JSON.stringify({ stage: failureStage, errorCode })],
      );
    } catch {
      console.error('Assessment processing failure state could not be persisted.');
    }
    if (!(error instanceof AssessmentContentVersionMismatchError)) {
      await recordDiagnosticEvent(pool, {
        service: 'assessment-processing',
        category: 'Assessment processing',
        severity: 'critical',
        errorCode,
        safeMessage: 'Assessment result processing failed.',
        affectedUserId: studentUserId,
        affectedAttemptId: attemptId,
        details: { stage: failureStage },
      });
    }
    throw error;
  } finally {
    client.release();
  }

  if (!result) throw new Error('assessment_result_missing');
  let report: { reportId: string; status: 'generated' | 'failed'; error?: string };
  try {
    report = await persistStudentReport(pool, studentName, result);
  } catch {
    try {
      await pool.query(
        `UPDATE talenttrack.assessment_attempts
            SET processing_status = 'failed', processing_failure_stage = 'report',
                processing_error_code = 'report_storage_failed',
                processing_retry_count = processing_retry_count + 1,
                updated_at = CURRENT_TIMESTAMP
          WHERE attempt_id = $1 AND status = 'scored'`,
        [attemptId],
      );
      await pool.query(
        `INSERT INTO talenttrack.assessment_attempt_events
           (event_id, attempt_id, actor_user_id, event_code, details)
         VALUES ($1, $2, $3, 'processing_failed', $4::jsonb)`,
        [randomUUID(), attemptId, actorUserId, JSON.stringify({ stage: 'report', errorCode: 'report_storage_failed' })],
      );
    } catch {
      console.error('Report failure state could not be persisted.');
    }
    await recordDiagnosticEvent(pool, {
      service: 'report-storage',
      category: 'Report generation',
      severity: 'critical',
      errorCode: 'report_storage_failed',
      safeMessage: 'The generated report could not be stored.',
      affectedUserId: studentUserId,
      affectedAttemptId: attemptId,
    });
    throw new Error('report_storage_failed');
  }
  if (report.status === 'failed') {
    await pool.query(
      `UPDATE talenttrack.assessment_attempts
          SET processing_status = 'failed', processing_failure_stage = 'report',
              processing_error_code = 'report_generation_failed',
              processing_retry_count = processing_retry_count + 1,
              updated_at = CURRENT_TIMESTAMP
        WHERE attempt_id = $1 AND status = 'scored'`,
      [attemptId],
    );
    await pool.query(
      `INSERT INTO talenttrack.assessment_attempt_events
         (event_id, attempt_id, actor_user_id, event_code, details)
       VALUES ($1, $2, $3, 'processing_failed', $4::jsonb)`,
      [randomUUID(), attemptId, actorUserId, JSON.stringify({ stage: 'report', errorCode: 'report_generation_failed' })],
    );
    throw new Error('report_generation_failed');
  } else {
    await pool.query(
      `UPDATE talenttrack.assessment_attempts
          SET processing_status = 'completed', processing_failure_stage = NULL,
              processing_error_code = NULL, updated_at = CURRENT_TIMESTAMP
        WHERE attempt_id = $1 AND status = 'scored'`,
      [attemptId],
    );
  }
  return { result, report };
}

export function createAssessmentWorkflowRouter(
  pool: Pool,
  authConfig: AuthConfig,
  questions: readonly Question[],
  scoringKeyValidation: AssessmentScoringKeyValidationResult,
): Router {
  const router = Router();
  const authenticate = requireAuthenticatedUser(pool, authConfig, (_req, res, durationMs) => {
    res.append('Server-Timing', `auth;dur=${durationMs.toFixed(1)}`);
    logAssessmentPerformance('session_lookup', { authMs: durationMs });
  });
  const authenticateAnswerSave = authenticate;
  const studentAuth = [authenticate, requireRole('student')] as const;
  const studentWrite = [authenticate, requireRole('student'), requireCsrf(authConfig)] as const;
  const answerSaveWrite = [authenticateAnswerSave, requireRole('student'), requireCsrf(authConfig)] as const;
  if (!scoringKeyValidation.valid) {
    throw new Error('Assessment scoring-key structure is invalid.');
  }
  const scoringKey = scoringKeyValidation.value.key;

  router.post('/api/student/attempts/start', ...studentWrite, async (req: AttemptOwner, res) => {
    let educationContext: EducationContext | undefined;
    try {
      educationContext = parseEducationContext(req.body?.educationContext);
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      res.status(400).json({ error: 'invalid_education_context' });
      return;
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const assignmentResult = await client.query<{
        assignment_id: string;
        attempts_allowed: number;
      }>(
        `SELECT assignment_id, attempts_allowed
           FROM talenttrack.assessment_assignments
          WHERE student_user_id = $1 AND status = 'open'
          ORDER BY assigned_at DESC LIMIT 1 FOR UPDATE`,
        [req.authUser.id],
      );
      const assignment = assignmentResult.rows[0];
      if (!assignment) {
        await client.query('ROLLBACK');
        res.status(403).json({ error: 'assessment_not_assigned' });
        return;
      }
      if (assignment.attempts_allowed > 5) {
        await client.query('ROLLBACK');
        res.status(409).json({ error: 'attempt_policy_configuration_invalid' });
        return;
      }
      const existing = await client.query<{
        attempt_id: string;
        attempt_number: number;
        status: string;
        active_session_id: string | null;
      }>(
        `SELECT attempt_id, attempt_number, status, active_session_id
           FROM talenttrack.assessment_attempts
          WHERE assignment_id = $1 AND status IN ('in_progress', 'submitted')
          ORDER BY started_at DESC LIMIT 1 FOR UPDATE`,
        [assignment.assignment_id],
      );
      if (existing.rows[0]) {
        const activeAttempt = existing.rows[0];
        if (!await attemptHasCurrentContentVersions(
          client,
          activeAttempt.attempt_id,
          req.authUser.id,
          scoringKey.questionBankVersion,
          scoringKey.keyVersion,
        )) {
          await client.query('ROLLBACK');
          res.status(409).json({ error: 'assessment_content_version_mismatch' });
          return;
        }
        if (activeAttempt.status === 'in_progress'
          && !await bindAttemptToSession(client, req, activeAttempt.attempt_id, activeAttempt.active_session_id)) {
          await client.query('ROLLBACK');
          res.status(403).json({ error: 'recovery_authorization_required' });
          return;
        }
        await client.query('COMMIT');
        res.json({
          attemptId: activeAttempt.attempt_id,
          attemptNumber: activeAttempt.attempt_number,
          status: activeAttempt.status,
          resumed: true,
        });
        return;
      }
      const attempts = await client.query<{ count: number }>(
        `SELECT COUNT(*)::int AS count
           FROM talenttrack.assessment_attempts
          WHERE assignment_id = $1 AND status <> 'voided'`,
        [assignment.assignment_id],
      );
      const attemptNumber = (attempts.rows[0]?.count ?? 0) + 1;
      if (attemptNumber > assignment.attempts_allowed || attemptNumber > 5) {
        await client.query('ROLLBACK');
        res.status(403).json({ error: 'attempt_limit_reached' });
        return;
      }
      const versionResult = await client.query<{ content_version_id: string }>(
        `INSERT INTO talenttrack.assessment_content_versions
           (content_version_id, question_bank_version, scoring_key_version,
            feature_schema_version, submission_schema_version, engine_version, scoring_key_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (
           question_bank_version, scoring_key_version, feature_schema_version,
           submission_schema_version, engine_version
         ) DO UPDATE SET scoring_key_status = EXCLUDED.scoring_key_status
         RETURNING content_version_id`,
        [
          randomUUID(),
          scoringKey.questionBankVersion,
          scoringKey.keyVersion,
          ASSESSMENT_VECTOR_SCHEMA_VERSION,
          ASSESSMENT_SUBMISSION_SCHEMA_VERSION,
          ENGINE_VERSION,
          scoringKey.status,
        ],
      );
      const attemptId = randomUUID();
      await client.query(
        `INSERT INTO talenttrack.assessment_attempts
           (attempt_id, student_user_id, assignment_id, attempt_number, content_version_id,
            status, education_context, active_session_id)
         VALUES ($1, $2, $3, $4, $5, 'in_progress', $6::jsonb, $7)`,
        [
          attemptId,
          req.authUser.id,
          assignment.assignment_id,
          attemptNumber,
          versionResult.rows[0].content_version_id,
          JSON.stringify(educationContext ?? null),
          req.authUser.sessionId,
        ],
      );
      for (const moduleCode of TEST_IDS) {
        await client.query(
          `INSERT INTO talenttrack.assessment_attempt_modules (attempt_id, module_code)
           VALUES ($1, $2)`,
          [attemptId, moduleCode],
        );
      }
      await client.query(
        `UPDATE talenttrack.assessment_attempt_modules
            SET status = 'in_progress', started_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
          WHERE attempt_id = $1 AND module_code = 'interest'`,
        [attemptId],
      );
      await client.query(
        `INSERT INTO talenttrack.assessment_attempt_events
           (event_id, attempt_id, actor_user_id, event_code, module_code)
         VALUES ($1, $2, $3, 'module_started', 'interest')`,
        [randomUUID(), attemptId, req.authUser.id],
      );
      await client.query('COMMIT');
      res.status(201).json({ attemptId, attemptNumber, resumed: false });
    } catch {
      await client.query('ROLLBACK');
      console.error('Assessment attempt creation failed.');
      asyncError(res, 'assessment_start_unavailable');
    } finally {
      client.release();
    }
  });

  router.get('/api/student/attempts/current', ...studentAuth, async (req: AttemptOwner, res) => {
    const requestStartedAt = performance.now();
    let queryDurationMs = 0;
    const measureQuery: QueryMeasurement = async execute => {
      const startedAt = performance.now();
      try {
        return await execute();
      } finally {
        queryDurationMs += performance.now() - startedAt;
      }
    };
    const setTimingHeader = () => {
      const handlerMs = performance.now() - requestStartedAt;
      res.append(
        'Server-Timing',
        `query;dur=${queryDurationMs.toFixed(1)}, handler;dur=${handlerMs.toFixed(1)}`,
      );
      logAssessmentPerformance('current_attempt', {
        queryMs: queryDurationMs,
        handlerMs,
      });
    };
    try {
      const current = await measureQuery(() => pool.query<{
        attempt_id: string;
        attempt_number: number;
        status: string;
        education_context: EducationContext | null;
        started_at: Date;
        submitted_at: Date | null;
        active_session_id: string | null;
      }>(
        `SELECT attempt_id, attempt_number, status, education_context, started_at, submitted_at,
                active_session_id
           FROM talenttrack.assessment_attempts
          WHERE student_user_id = $1 AND status <> 'voided'
          ORDER BY started_at DESC LIMIT 1`,
        [req.authUser.id],
      ));
      const attempt = current.rows[0];
      if (!attempt) {
        setTimingHeader();
        res.json({ attempt: null, modules: [], answers: null, result: null });
        return;
      }
      if (['in_progress', 'submitted'].includes(attempt.status)
        && !await attemptHasCurrentContentVersions(
          pool,
          attempt.attempt_id,
          req.authUser.id,
          scoringKey.questionBankVersion,
          scoringKey.keyVersion,
          measureQuery,
        )) {
        setTimingHeader();
        res.status(409).json({ error: 'assessment_content_version_mismatch' });
        return;
      }
      const recoveryAuthorization = attempt.status === 'in_progress'
        && attempt.active_session_id !== req.authUser.sessionId
        ? await measureQuery(() => pool.query(
          `SELECT 1 FROM talenttrack.assessment_recovery_authorizations
            WHERE attempt_id = $1 AND student_user_id = $2 AND status = 'authorized'
            LIMIT 1`,
          [attempt.attempt_id, req.authUser.id],
        ))
        : { rowCount: 0 };
      const resumeRequired = attempt.status === 'in_progress'
        && attempt.active_session_id !== req.authUser.sessionId
        && recoveryAuthorization.rowCount === 0;
      const answersAvailable = attempt.status !== 'in_progress'
        || attempt.active_session_id === req.authUser.sessionId;
      const [modules, responseRows] = await Promise.all([
        measureQuery(() => pool.query(
          `SELECT module_code, status, started_at, completed_at, updated_at
             FROM talenttrack.assessment_attempt_modules
            WHERE attempt_id = $1 ORDER BY array_position($2::text[], module_code)`,
          [attempt.attempt_id, TEST_IDS],
        )),
        measureQuery(() => pool.query<ResponseRow>(
          `SELECT module_code, question_id, response_state, selected_option_index,
                  selected_likert_value, question_key, option_key, revision
             FROM talenttrack.assessment_responses WHERE attempt_id = $1`,
          [attempt.attempt_id],
        )),
      ]);
      const responsesByModule: Partial<Record<TestId, (number | null)[]>> = {};
      const revisionsByModule: Partial<Record<TestId, number[]>> = {};
      const invalidAnswerQuestionIds: Partial<Record<TestId, number[]>> = {};
      const responseRowsByKey = indexResponseRows(responseRows.rows);
      for (const testId of TEST_IDS) {
        const moduleQuestions = questions.filter(question => question.testId === testId).sort((a, b) => a.id - b.id);
        const snapshot = buildModuleSnapshot(testId, moduleQuestions, responseRowsByKey);
        responsesByModule[testId] = snapshot.answers;
        revisionsByModule[testId] = snapshot.answerRevisions;
        invalidAnswerQuestionIds[testId] = snapshot.invalidQuestionIds;
      }
      res.set('Cache-Control', 'no-store');
      setTimingHeader();
      res.json({
        attempt: {
          attemptId: attempt.attempt_id,
          attemptNumber: attempt.attempt_number,
          status: attempt.status,
          educationContext: attempt.education_context,
          startedAt: attempt.started_at,
          submittedAt: attempt.submitted_at,
        },
        modules: modules.rows,
        answers: answersAvailable ? responsesByModule : null,
        answerRevisions: answersAvailable ? revisionsByModule : null,
        invalidAnswerQuestionIds: answersAvailable ? invalidAnswerQuestionIds : null,
        resumeRequired,
        recoveryAuthorized: !resumeRequired && attempt.status === 'in_progress'
          && attempt.active_session_id !== req.authUser.sessionId,
        result: null,
      });
    } catch {
      setTimingHeader();
      console.error('Saved assessment state could not be loaded.');
      asyncError(res, 'assessment_restore_unavailable');
    }
  });

  router.post('/api/student/attempts/:attemptId/modules/:moduleCode/start', ...studentWrite, async (req: AttemptOwner, res) => {
    const { attemptId, moduleCode } = req.params;
    if (!isValidModule(moduleCode)) {
      res.status(400).json({ error: 'invalid_module' });
      return;
    }
    const moduleIndex = TEST_IDS.indexOf(moduleCode);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const attempt = await client.query(
        `SELECT attempt_id, active_session_id FROM talenttrack.assessment_attempts
          WHERE attempt_id = $1 AND student_user_id = $2 AND status = 'in_progress'
          FOR UPDATE`,
        [attemptId, req.authUser.id],
      );
      if (attempt.rowCount === 0) {
        await client.query('ROLLBACK');
        res.status(404).json({ error: 'active_attempt_not_found' });
        return;
      }
      if (!await attemptHasCurrentContentVersions(
        client,
        attemptId,
        req.authUser.id,
        scoringKey.questionBankVersion,
        scoringKey.keyVersion,
      )) {
        await client.query('ROLLBACK');
        res.status(409).json({ error: 'assessment_content_version_mismatch' });
        return;
      }
      if (!await bindAttemptToSession(client, req, attemptId, attempt.rows[0].active_session_id)) {
        await client.query('ROLLBACK');
        res.status(403).json({ error: 'recovery_authorization_required' });
        return;
      }
      if (moduleIndex > 0) {
        const previous = await client.query(
          `SELECT status FROM talenttrack.assessment_attempt_modules
            WHERE attempt_id = $1 AND module_code = $2`,
          [attemptId, TEST_IDS[moduleIndex - 1]],
        );
        if (previous.rows[0]?.status !== 'completed') {
          await client.query('ROLLBACK');
          res.status(409).json({ error: 'previous_module_not_completed' });
          return;
        }
      }
      const currentModule = await client.query<{ status: string }>(
        `SELECT status FROM talenttrack.assessment_attempt_modules
          WHERE attempt_id = $1 AND module_code = $2`,
        [attemptId, moduleCode],
      );
      const updated = await client.query(
        `UPDATE talenttrack.assessment_attempt_modules
            SET status = 'in_progress', started_at = COALESCE(started_at, CURRENT_TIMESTAMP),
                updated_at = CURRENT_TIMESTAMP
          WHERE attempt_id = $1 AND module_code = $2 AND status <> 'completed'
          RETURNING started_at`,
        [attemptId, moduleCode],
      );
      if (updated.rowCount === 0) {
        await client.query('ROLLBACK');
        res.status(409).json({ error: 'module_already_completed' });
        return;
      }
      if (currentModule.rows[0]?.status !== 'in_progress') {
        await client.query(
          `INSERT INTO talenttrack.assessment_attempt_events
             (event_id, attempt_id, actor_user_id, event_code, module_code)
           VALUES ($1, $2, $3, 'module_started', $4)`,
          [randomUUID(), attemptId, req.authUser.id, moduleCode],
        );
      }
      await client.query(
        `UPDATE talenttrack.assessment_attempts SET updated_at = CURRENT_TIMESTAMP WHERE attempt_id = $1`,
        [attemptId],
      );
      const responseRows = await client.query<ResponseRow>(
        `SELECT module_code, question_id, response_state, selected_option_index,
                selected_likert_value, question_key, option_key, revision
           FROM talenttrack.assessment_responses
          WHERE attempt_id = $1 AND module_code = $2`,
        [attemptId, moduleCode],
      );
      const moduleQuestions = questions
        .filter(question => question.testId === moduleCode)
        .sort((a, b) => a.id - b.id);
      const snapshot = buildModuleSnapshot(
        moduleCode,
        moduleQuestions,
        indexResponseRows(responseRows.rows),
      );
      await client.query('COMMIT');
      res.json({ status: 'in_progress', moduleCode, ...snapshot });
    } catch {
      await client.query('ROLLBACK');
      console.error('Assessment module could not be started.');
      asyncError(res, 'assessment_module_unavailable');
    } finally {
      client.release();
    }
  });

  router.put('/api/student/attempts/:attemptId/modules/:moduleCode/responses/:questionId', ...answerSaveWrite, async (req: AttemptOwner, res) => {
    const { attemptId, moduleCode } = req.params;
    const questionId = Number(req.params.questionId);
    const expectedRevision = req.body?.expectedRevision;
    const requestId = req.body?.requestId;
    if (!isValidModule(moduleCode) || !Number.isInteger(questionId)) {
      res.status(400).json({ error: 'invalid_assessment_response' });
      return;
    }
    if (typeof expectedRevision !== 'number'
      || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0
      || typeof requestId !== 'string'
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
      res.status(400).json({ error: 'invalid_assessment_response_version' });
      return;
    }
    const question = questions.find(item => item.id === questionId && item.testId === moduleCode);
    const optionIndex: unknown = req.body?.optionIndex;
    if (!question || !validOption(question, optionIndex)) {
      res.status(400).json({ error: 'invalid_assessment_response' });
      return;
    }
    const payloadFingerprint = createAssessmentResponseFingerprint(authConfig.sessionSecret, {
      attemptId,
      moduleCode,
      questionId,
      expectedRevision,
      optionIndex,
      requestId,
    });
    const requestStartedAt = performance.now();
    let queryDurationMs = 0;
    let transactionStartedAt: number | null = null;
    const measureQuery: QueryMeasurement = async execute => {
      const startedAt = performance.now();
      try {
        return await execute();
      } finally {
        queryDurationMs += performance.now() - startedAt;
      }
    };
    const poolStartedAt = performance.now();
    const client = await pool.connect();
    const poolWaitMs = performance.now() - poolStartedAt;
    const setTimingHeader = () => {
      const handlerMs = performance.now() - requestStartedAt;
      const transactionMs = transactionStartedAt === null
        ? 0
        : performance.now() - transactionStartedAt;
      res.append(
        'Server-Timing',
        `pool;dur=${poolWaitMs.toFixed(1)}, db;dur=${queryDurationMs.toFixed(1)}, transaction;dur=${transactionMs.toFixed(1)}, handler;dur=${handlerMs.toFixed(1)}`,
      );
      logAssessmentPerformance('answer_save', {
        poolWaitMs,
        queryMs: queryDurationMs,
        transactionMs,
        handlerMs,
      });
    };
    try {
      transactionStartedAt = performance.now();
      await measureQuery(() => client.query('BEGIN'));
      const activeAttempt = await measureQuery(() => client.query<{ active_session_id: string | null }>(
        `SELECT active_session_id FROM talenttrack.assessment_attempts
          WHERE attempt_id = $1 AND student_user_id = $2 AND status = 'in_progress'
          FOR UPDATE`,
        [attemptId, req.authUser.id],
      ));
      if (activeAttempt.rowCount === 0) {
        await measureQuery(() => client.query('ROLLBACK'));
        setTimingHeader();
        res.status(404).json({ error: 'active_attempt_not_found' });
        return;
      }
      if (!await attemptHasCurrentContentVersions(
        client,
        attemptId,
        req.authUser.id,
        scoringKey.questionBankVersion,
        scoringKey.keyVersion,
        measureQuery,
      )) {
        await measureQuery(() => client.query('ROLLBACK'));
        setTimingHeader();
        res.status(409).json({ error: 'assessment_content_version_mismatch' });
        return;
      }
      if (!await bindAttemptToSession(
        client,
        req,
        attemptId,
        activeAttempt.rows[0].active_session_id,
        measureQuery,
      )) {
        await measureQuery(() => client.query('ROLLBACK'));
        setTimingHeader();
        res.status(403).json({ error: 'recovery_authorization_required' });
        return;
      }
      const moduleIndex = TEST_IDS.indexOf(moduleCode);
      const saveState = await measureQuery(() => client.query<{
        module_status: string;
        previous_module_status: string | null;
        response_revision: number | null;
        request_attempt_id: string | null;
        request_module_code: string | null;
        request_question_id: number | null;
        request_payload_fingerprint: string | null;
        request_resulting_revision: number | null;
      }>(
        `SELECT current_module.status AS module_status,
                previous_module.status AS previous_module_status,
                saved_response.revision AS response_revision,
                save_request.attempt_id AS request_attempt_id,
                save_request.module_code AS request_module_code,
                save_request.question_id AS request_question_id,
                save_request.payload_fingerprint AS request_payload_fingerprint,
                save_request.resulting_revision AS request_resulting_revision
           FROM talenttrack.assessment_attempt_modules current_module
           LEFT JOIN talenttrack.assessment_attempt_modules previous_module
             ON previous_module.attempt_id = current_module.attempt_id
            AND previous_module.module_code = $3
           LEFT JOIN talenttrack.assessment_responses saved_response
             ON saved_response.attempt_id = current_module.attempt_id
            AND saved_response.module_code = current_module.module_code
            AND saved_response.question_id = $4
           LEFT JOIN talenttrack.assessment_response_save_requests save_request
             ON save_request.request_id = $5
          WHERE current_module.attempt_id = $1
            AND current_module.module_code = $2
          FOR UPDATE OF current_module`,
        [attemptId, moduleCode, moduleIndex > 0 ? TEST_IDS[moduleIndex - 1] : null, questionId, requestId],
      ));
      const currentState = saveState.rows[0];
      if (currentState?.request_attempt_id) {
        if (currentState.request_attempt_id !== attemptId
          || currentState.request_module_code !== moduleCode
          || currentState.request_question_id !== questionId
          || !assessmentResponseFingerprintsMatch(
            currentState.request_payload_fingerprint ?? '',
            payloadFingerprint,
          )) {
          await measureQuery(() => client.query('ROLLBACK'));
          setTimingHeader();
          res.status(409).json({
            error: 'assessment_response_conflict',
            reason: 'idempotency_mismatch',
          });
          return;
        }
        await measureQuery(() => client.query('COMMIT'));
        setTimingHeader();
        res.json({ revision: currentState.request_resulting_revision });
        return;
      }
      if (moduleIndex > 0 && currentState?.previous_module_status !== 'completed') {
        await measureQuery(() => client.query('ROLLBACK'));
        setTimingHeader();
        res.status(409).json({ error: 'previous_module_not_completed' });
        return;
      }
      if (currentState?.module_status !== 'in_progress') {
        await measureQuery(() => client.query('ROLLBACK'));
        setTimingHeader();
        res.status(409).json({ error: 'module_not_started' });
        return;
      }
      const currentRevision = currentState.response_revision ?? 0;
      if (currentRevision !== expectedRevision) {
        await measureQuery(() => client.query('ROLLBACK'));
        setTimingHeader();
        res.status(409).json({
          error: 'assessment_response_conflict',
          reason: 'stale_revision',
        });
        return;
      }
      let saveResponseSql: string;
      let savedAnswerValue: number | null;
      let questionKey: string | null = null;
      let optionKey: string | null = null;
      if (moduleCode === 'interest') {
        saveResponseSql = `INSERT INTO talenttrack.assessment_responses
             (attempt_id, module_code, question_id, response_state, question_key, option_key, answered_at, revision)
           SELECT $1, $2, $3, 'answered', answer_input.question_key, answer_input.option_key,
                  CURRENT_TIMESTAMP, 1
             FROM answer_input
            WHERE true
           ON CONFLICT (attempt_id, module_code, question_id) DO UPDATE
             SET response_state = 'answered', question_key = EXCLUDED.question_key,
                 option_key = EXCLUDED.option_key, selected_option_index = NULL,
                 selected_likert_value = NULL, answered_at = CURRENT_TIMESTAMP,
                 revision = talenttrack.assessment_responses.revision + 1,
                 updated_at = CURRENT_TIMESTAMP
           RETURNING revision`;
        savedAnswerValue = null;
        questionKey = question.questionKey ?? null;
        optionKey = question.optionIds?.[optionIndex] ?? null;
      } else if (moduleCode === 'personality') {
        saveResponseSql = `INSERT INTO talenttrack.assessment_responses
             (attempt_id, module_code, question_id, response_state, selected_likert_value, answered_at, revision)
           SELECT $1, $2, $3, 'answered', answer_input.answer_value, CURRENT_TIMESTAMP, 1
             FROM answer_input
            WHERE true
           ON CONFLICT (attempt_id, module_code, question_id) DO UPDATE
             SET response_state = 'answered', selected_likert_value = EXCLUDED.selected_likert_value,
                 selected_option_index = NULL, question_key = NULL, option_key = NULL,
                 answered_at = CURRENT_TIMESTAMP,
                 revision = talenttrack.assessment_responses.revision + 1,
                 updated_at = CURRENT_TIMESTAMP
           RETURNING revision`;
        savedAnswerValue = 5 - optionIndex;
      } else {
        saveResponseSql = `INSERT INTO talenttrack.assessment_responses
             (attempt_id, module_code, question_id, response_state, selected_option_index, answered_at, revision)
           SELECT $1, $2, $3, 'answered', answer_input.answer_value, CURRENT_TIMESTAMP, 1
             FROM answer_input
            WHERE true
           ON CONFLICT (attempt_id, module_code, question_id) DO UPDATE
             SET response_state = 'answered', selected_option_index = EXCLUDED.selected_option_index,
                 selected_likert_value = NULL, question_key = NULL, option_key = NULL,
                 answered_at = CURRENT_TIMESTAMP,
                 revision = talenttrack.assessment_responses.revision + 1,
                 updated_at = CURRENT_TIMESTAMP
           RETURNING revision`;
        savedAnswerValue = optionIndex;
      }
      const saveResult = await measureQuery(() => client.query<{ revision: number }>(
        `WITH answer_input AS (
          SELECT $4::integer AS answer_value, $5::text AS question_key, $6::text AS option_key
         ),
         saved_response AS (
           ${saveResponseSql}
         ),
         saved_request AS (
           INSERT INTO talenttrack.assessment_response_save_requests
             (request_id, attempt_id, module_code, question_id, payload_fingerprint, resulting_revision)
           SELECT $7, $1, $2, $3, $8, revision FROM saved_response
         ),
         updated_attempt AS (
           UPDATE talenttrack.assessment_attempts
              SET updated_at = CURRENT_TIMESTAMP
            WHERE attempt_id = $1
         )
         SELECT revision FROM saved_response`,
        [
          attemptId,
          moduleCode,
          questionId,
          savedAnswerValue,
          questionKey,
          optionKey,
          requestId,
          payloadFingerprint,
        ],
      ));
      const savedRevision = saveResult.rows[0].revision;
      await measureQuery(() => client.query('COMMIT'));
      setTimingHeader();
      res.json({ revision: savedRevision });
    } catch {
      await measureQuery(() => client.query('ROLLBACK'));
      setTimingHeader();
      console.error('Assessment response could not be saved.');
      asyncError(res, 'assessment_response_unavailable');
    } finally {
      client.release();
    }
  });

  router.post('/api/student/attempts/:attemptId/modules/:moduleCode/complete', ...studentWrite, async (req: AttemptOwner, res) => {
    const requestStartedAt = performance.now();
    let queryDurationMs = 0;
    let poolWaitMs = 0;
    let transactionStartedAt: number | null = null;
    const measureQuery: QueryMeasurement = async execute => {
      const startedAt = performance.now();
      try {
        return await execute();
      } finally {
        queryDurationMs += performance.now() - startedAt;
      }
    };
    const setTimingHeader = () => {
      const handlerMs = performance.now() - requestStartedAt;
      const transactionMs = transactionStartedAt === null
        ? 0
        : performance.now() - transactionStartedAt;
      res.append(
        'Server-Timing',
        `pool;dur=${poolWaitMs.toFixed(1)}, db;dur=${queryDurationMs.toFixed(1)}, transaction;dur=${transactionMs.toFixed(1)}, handler;dur=${handlerMs.toFixed(1)}`,
      );
      logAssessmentPerformance('module_complete', {
        poolWaitMs,
        queryMs: queryDurationMs,
        transactionMs,
        handlerMs,
      });
    };
    const { attemptId, moduleCode } = req.params;
    if (!isValidModule(moduleCode)) {
      setTimingHeader();
      res.status(400).json({ error: 'invalid_module' });
      return;
    }
    const moduleQuestionIds = questions.filter(question => question.testId === moduleCode).map(question => question.id);
    const poolStartedAt = performance.now();
    const client = await pool.connect();
    poolWaitMs = performance.now() - poolStartedAt;
    try {
      transactionStartedAt = performance.now();
      await measureQuery(() => client.query('BEGIN'));
      const attempt = await measureQuery(() => client.query<{ active_session_id: string | null }>(
        `SELECT active_session_id FROM talenttrack.assessment_attempts
          WHERE attempt_id = $1 AND student_user_id = $2 AND status = 'in_progress'
          FOR UPDATE`,
        [attemptId, req.authUser.id],
      ));
      if (attempt.rowCount === 0) {
        await measureQuery(() => client.query('ROLLBACK'));
        setTimingHeader();
        res.status(404).json({ error: 'active_attempt_not_found' });
        return;
      }
      if (!await attemptHasCurrentContentVersions(
        client,
        attemptId,
        req.authUser.id,
        scoringKey.questionBankVersion,
        scoringKey.keyVersion,
        measureQuery,
      )) {
        await measureQuery(() => client.query('ROLLBACK'));
        setTimingHeader();
        res.status(409).json({ error: 'assessment_content_version_mismatch' });
        return;
      }
      if (!await bindAttemptToSession(
        client,
        req,
        attemptId,
        attempt.rows[0].active_session_id,
        measureQuery,
      )) {
        await measureQuery(() => client.query('ROLLBACK'));
        setTimingHeader();
        res.status(403).json({ error: 'recovery_authorization_required' });
        return;
      }
      const moduleIndex = TEST_IDS.indexOf(moduleCode);
      if (moduleIndex > 0) {
        const previous = await measureQuery(() => client.query(
          `SELECT status FROM talenttrack.assessment_attempt_modules
            WHERE attempt_id = $1 AND module_code = $2`,
          [attemptId, TEST_IDS[moduleIndex - 1]],
        ));
        if (previous.rows[0]?.status !== 'completed') {
          await measureQuery(() => client.query('ROLLBACK'));
          setTimingHeader();
          res.status(409).json({ error: 'previous_module_not_completed' });
          return;
        }
      }
      const moduleState = await measureQuery(() => client.query<{ status: string }>(
        `SELECT status FROM talenttrack.assessment_attempt_modules
          WHERE attempt_id = $1 AND module_code = $2 FOR UPDATE`,
        [attemptId, moduleCode],
      ));
      if (!['in_progress', 'completed'].includes(moduleState.rows[0]?.status ?? '')) {
        await measureQuery(() => client.query('ROLLBACK'));
        setTimingHeader();
        res.status(409).json({ error: 'module_not_started' });
        return;
      }
      const saved = await measureQuery(() => client.query<
        Pick<ResponseRow, 'question_id' | 'response_state'>
      >(
        `SELECT question_id, response_state FROM talenttrack.assessment_responses
          WHERE attempt_id = $1 AND module_code = $2`,
        [attemptId, moduleCode],
      ));
      const coverageIssues = getAssessmentModuleQuestionCoverageIssues(
        moduleQuestionIds,
        saved.rows,
      );
      if (coverageIssues.missingQuestionIds.length > 0
        || coverageIssues.duplicateQuestionIds.length > 0
        || coverageIssues.unknownQuestionIds.length > 0
        || coverageIssues.unansweredQuestionIds.length > 0) {
        await measureQuery(() => client.query('ROLLBACK'));
        setTimingHeader();
        res.status(409).json({ error: 'module_responses_incomplete' });
        return;
      }
      const updated = await measureQuery(() => client.query(
        `UPDATE talenttrack.assessment_attempt_modules
            SET status = 'completed', started_at = COALESCE(started_at, CURRENT_TIMESTAMP),
                completed_at = CURRENT_TIMESTAMP,
                duration_ms = GREATEST(0, EXTRACT(EPOCH FROM (
                  CURRENT_TIMESTAMP - COALESCE(started_at, CURRENT_TIMESTAMP)
                )) * 1000)::bigint,
                updated_at = CURRENT_TIMESTAMP
          WHERE attempt_id = $1 AND module_code = $2 AND status <> 'completed'
          RETURNING module_code`,
        [attemptId, moduleCode],
      ));
      if (updated.rowCount > 0) {
        await measureQuery(() => client.query(
          `INSERT INTO talenttrack.assessment_attempt_events
             (event_id, attempt_id, actor_user_id, event_code, module_code)
           VALUES ($1, $2, $3, 'module_completed', $4)`,
          [randomUUID(), attemptId, req.authUser.id, moduleCode],
        ));
      }
      const nextModule = TEST_IDS[moduleIndex + 1];
      await measureQuery(() => client.query(
        `UPDATE talenttrack.assessment_attempts SET updated_at = CURRENT_TIMESTAMP WHERE attempt_id = $1`,
        [attemptId],
      ));
      await measureQuery(() => client.query('COMMIT'));
      setTimingHeader();
      res.json({ moduleCode, completed: true, nextModule: nextModule ?? null });
    } catch {
      await measureQuery(() => client.query('ROLLBACK'));
      setTimingHeader();
      console.error('Assessment module completion could not be recorded.');
      asyncError(res, 'assessment_module_completion_unavailable');
    } finally {
      client.release();
    }
  });

  router.post('/api/student/attempts/:attemptId/submit', ...studentWrite, async (req: AttemptOwner, res) => {
    const { attemptId } = req.params;
    const client = await pool.connect();
    let clientReleased = false;
    try {
      await client.query('BEGIN');
      const attemptResult = await client.query<{
        student_user_id: string;
        status: string;
        active_session_id: string | null;
        processing_status: string;
      }>(
        `SELECT student_user_id, status, active_session_id, processing_status
           FROM talenttrack.assessment_attempts
          WHERE attempt_id = $1 FOR UPDATE`,
        [attemptId],
      );
      const attempt = attemptResult.rows[0];
      if (!attempt || attempt.student_user_id !== req.authUser.id) {
        await client.query('ROLLBACK');
        res.status(404).json({ error: 'assessment_attempt_not_found' });
        return;
      }
      if (['in_progress', 'submitted'].includes(attempt.status)
        && !await attemptHasCurrentContentVersions(
          client,
          attemptId,
          req.authUser.id,
          scoringKey.questionBankVersion,
          scoringKey.keyVersion,
        )) {
        await client.query('ROLLBACK');
        res.status(409).json({ error: 'assessment_content_version_mismatch' });
        return;
      }
      if (attempt.processing_status === 'failed') {
        await client.query('ROLLBACK');
        res.status(409).json({ error: 'assessment_processing_admin_retry_required' });
        return;
      }
      if (attempt.status === 'in_progress') {
        if (!await bindAttemptToSession(client, req, attemptId, attempt.active_session_id)) {
          await client.query('ROLLBACK');
          res.status(403).json({ error: 'recovery_authorization_required' });
          return;
        }
        const modules = await client.query<{ module_code: string; status: string }>(
          `SELECT module_code, status FROM talenttrack.assessment_attempt_modules WHERE attempt_id = $1`,
          [attemptId],
        );
        if (TEST_IDS.some(module => !modules.rows.some(row => row.module_code === module && row.status === 'completed'))) {
          await client.query('ROLLBACK');
          res.status(409).json({ error: 'assessment_modules_incomplete' });
          return;
        }
        const updated = await client.query(
          `UPDATE talenttrack.assessment_attempts
              SET status = 'submitted', submitted_at = CURRENT_TIMESTAMP,
                  processing_status = 'pending', processing_failure_stage = NULL,
                  processing_error_code = NULL, updated_at = CURRENT_TIMESTAMP
            WHERE attempt_id = $1 AND status = 'in_progress'`,
          [attemptId],
        );
        if (updated.rowCount === 1) {
          await client.query(
            `INSERT INTO talenttrack.assessment_attempt_events
               (event_id, attempt_id, actor_user_id, event_code)
             VALUES ($1, $2, $3, 'assessment_submitted')`,
            [randomUUID(), attemptId, req.authUser.id],
          );
        }
      } else if (!['submitted', 'scored'].includes(attempt.status)) {
        await client.query('ROLLBACK');
        res.status(409).json({ error: 'assessment_submission_not_ready' });
        return;
      }
      await client.query('COMMIT');
      client.release();
      clientReleased = true;
      const processed = await processSubmittedAssessment(
        pool,
        attemptId,
        req.authUser.id,
        questions,
        scoringKeyValidation,
      );
      res.json({
        status: 'completed',
        attemptId,
        reportPendingCounselling: true,
        message: 'Your assessment has been completed successfully. Your personalised career guidance report will be discussed with you during your counselling session. Our team will contact you.',
        report: {
          status: processed.report.status,
        },
      });
    } catch (error) {
      if (!clientReleased) {
        try {
          await client.query('ROLLBACK');
        } catch {
          console.error('Assessment submission transaction rollback failed.');
        }
      }
      if (error instanceof AssessmentContentVersionMismatchError) {
        res.status(409).json({ error: error.code });
        return;
      }
      if (error instanceof AssessmentScoringUnavailableError) {
        res.status(503).json({ error: error.code, message: error.message });
        return;
      }
      if (error instanceof AssessmentScoringError) {
        res.status(422).json({ error: error.code, message: error.message });
        return;
      }
      if (error instanceof Error && ['report_generation_failed', 'report_storage_failed'].includes(error.message)) {
        res.status(503).json({ error: error.message });
        return;
      }
      console.error('Assessment submission or career mapping failed.');
      asyncError(res, 'assessment_submission_unavailable');
    } finally {
      if (!clientReleased) client.release();
    }
  });

  router.get('/api/student/attempts/:attemptId/report.pdf', ...studentAuth, async (req: AttemptOwner, res) => {
    res.status(403).json({ error: 'student_report_access_denied' });
  });

  return router;
}
