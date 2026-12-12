import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import express from 'express';
import { parse } from 'csv-parse/sync';
import { Pool } from 'pg';
import {
  ASSESSMENT_SCORING_KEY_EXPECTATION,
  scoreAssessmentAnswers,
} from '../src/lib/assessmentScoring';
import { validateAssessmentScoringKey } from '../src/lib/assessmentScoringKey';
import { getRiasecV2QuestionIdentity } from '../src/lib/riasecScoring';
import { getCareerRecommendations } from '../src/lib/careerRecommendations';
import {
  ASSESSMENT_FEATURE_ORDER,
  AssessmentResult,
  EducationContext,
  Question,
  TestId,
} from '../src/types';
import {
  answersFromRows,
  asAssessmentResult,
  createAssessmentWorkflowRouter,
  getInvalidAssessmentResponseQuestionIds,
  ResponseRow,
} from '../src/server/assessmentRoutes';
import {
  AuthConfig,
  createCsrfToken,
  createSessionToken,
  digestSessionToken,
} from '../src/server/security';

const SESSION_SECRET = 'synthetic-assessment-lifecycle-secret';
const AUTH_CONFIG: AuthConfig = { sessionSecret: SESSION_SECRET, secureCookies: false };
const STUDENT_ID = '61000000-0000-4000-8000-000000000001';
const OTHER_STUDENT_ID = '61000000-0000-4000-8000-000000000002';
const SESSION_ID = '62000000-0000-4000-8000-000000000001';
const OTHER_SESSION_ID = '62000000-0000-4000-8000-000000000002';
const ATTEMPT_ID = '63000000-0000-4000-8000-000000000001';
const OTHER_ATTEMPT_ID = '63000000-0000-4000-8000-000000000002';
const ASSIGNMENT_ID = '64000000-0000-4000-8000-000000000001';
const TEST_IDS: readonly TestId[] = ['interest', 'skills', 'personality', 'adaptability', 'soft-skills'];

const questionRows = parse(
  readFileSync(new URL('../data/questions.csv', import.meta.url)),
  { columns: true, skip_empty_lines: true },
) as Record<string, string>[];

const questions: Question[] = questionRows.map(row => {
  const question: Question = {
    id: Number(row.id),
    testId: row.testId as TestId,
    text: row.text,
    options: row.options.split(';'),
    category: row.category,
    image: row.image || undefined,
  };
  if (question.testId !== 'interest') return question;
  const identity = getRiasecV2QuestionIdentity(question.id);
  return { ...question, questionKey: identity.questionId, optionIds: identity.optionIds };
});

const scoringKeyData = JSON.parse(
  readFileSync(new URL('../data/scoring-key-v2.json', import.meta.url), 'utf8'),
) as Record<string, unknown>;
const scoringKeyValidation = validateAssessmentScoringKey(
  scoringKeyData,
  questions,
  ASSESSMENT_SCORING_KEY_EXPECTATION,
);
assert.equal(scoringKeyValidation.valid, true);
if (scoringKeyValidation.valid) assert.equal(scoringKeyValidation.value.readyForScoring, true);
if (!scoringKeyValidation.valid) throw new Error('Synthetic scoring key is invalid.');
const RUNTIME_QUESTION_BANK_VERSION = scoringKeyValidation.value.key.questionBankVersion;
const RUNTIME_SCORING_KEY_VERSION = scoringKeyValidation.value.key.keyVersion;
const draftScoringKeyValidation = validateAssessmentScoringKey(
  { ...scoringKeyData, status: 'draft' },
  questions,
  ASSESSMENT_SCORING_KEY_EXPECTATION,
);
assert.equal(draftScoringKeyValidation.valid, true);
if (draftScoringKeyValidation.valid) assert.equal(draftScoringKeyValidation.value.readyForScoring, false);

interface AttemptState {
  attemptId: string;
  studentUserId: string;
  assignmentId: string;
  attemptNumber: number;
  status: string;
  activeSessionId: string | null;
  processingStatus: string;
  processingFailureStage?: string | null;
  processingErrorCode?: string | null;
  submittedAt?: Date | null;
  educationContext?: unknown;
  questionBankVersion?: string;
  scoringKeyVersion?: string;
}

interface AssignmentState {
  assignmentId: string;
  studentUserId: string;
  attemptsAllowed: number;
  status: string;
}

interface ResponseState {
  revision: number;
  optionKey?: string | null;
  selectedOptionIndex?: number | null;
}

interface SaveRequestState {
  attemptId: string;
  moduleCode: string;
  questionId: number;
  payloadFingerprint: string;
  resultingRevision: number;
}

interface ResponseFixture {
  module_code: TestId;
  question_id: number;
  response_state: ResponseRow['response_state'];
  selected_option_index: number | null;
  selected_likert_value: number | null;
  question_key: string | null;
  option_key: string | null;
  revision?: number;
}

interface MockOptions {
  assignment?: AssignmentState | null;
  attempts?: AttemptState[];
  modules?: Map<string, string>;
  responses?: Map<string, ResponseState>;
  saveRequests?: Map<string, SaveRequestState>;
  responseRows?: ResponseFixture[];
  answeredResponseCounts?: Partial<Record<TestId, number>>;
  recoveryAuthorized?: boolean;
  failReportStorage?: boolean;
  failAnswerWrite?: boolean;
}

interface LifecycleDatabase {
  pool: Pool;
  assignment: AssignmentState | null;
  attempts: Map<string, AttemptState>;
  modules: Map<string, string>;
  responses: Map<string, ResponseState>;
  saveRequests: Map<string, SaveRequestState>;
  poolQueries: { sql: string; values: readonly unknown[] }[];
  clientQueries: { sql: string; values: readonly unknown[] }[];
  responseInsertCount: () => number;
  resultInsertCount: () => number;
}

function moduleKey(attemptId: string, moduleCode: string): string {
  return `${attemptId}:${moduleCode}`;
}

function responseKey(attemptId: string, moduleCode: string, questionId: number): string {
  return `${attemptId}:${moduleCode}:${questionId}`;
}

function createLifecycleDatabase(options: MockOptions = {}): LifecycleDatabase {
  const poolQueries: { sql: string; values: readonly unknown[] }[] = [];
  const clientQueries: { sql: string; values: readonly unknown[] }[] = [];
  const attempts = new Map((options.attempts ?? []).map(attempt => [attempt.attemptId, { ...attempt }]));
  const modules = new Map(options.modules ?? []);
  const responses = new Map(options.responses ?? []);
  const saveRequests = new Map(options.saveRequests ?? []);
  let responseInserts = 0;
  let resultInserts = 0;
  let failReportStorage = options.failReportStorage ?? false;
  let failAnswerWrite = options.failAnswerWrite ?? false;

  const sessionDigest = digestSessionToken(SESSION_TOKEN).toString('hex');
  const user = {
    id: STUDENT_ID,
    loginId: 'student.synthetic',
    role: 'student' as const,
    sessionId: SESSION_ID,
    mustChangePassword: false,
    givenName: 'Ari',
    familyName: 'Example',
    preferredName: 'Ari',
  };

  const client = {
    async query(sql: string, values: readonly unknown[] = []) {
      clientQueries.push({ sql, values });
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('SELECT content.question_bank_version, content.scoring_key_version')) {
        const attempt = attempts.get(String(values[0]));
        if (!attempt || attempt.studentUserId !== String(values[1])) {
          return { rows: [], rowCount: 0 };
        }
        return {
          rows: [{
            question_bank_version: attempt.questionBankVersion,
            scoring_key_version: attempt.scoringKeyVersion,
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM talenttrack.assessment_assignments')
        && sql.includes("status = 'open'")) {
        const assignment = options.assignment;
        if (assignment && assignment.status === 'open' && assignment.studentUserId === String(values[0])) {
          return {
            rows: [{
              assignment_id: assignment.assignmentId,
              attempts_allowed: assignment.attemptsAllowed,
            }],
            rowCount: 1,
          };
        }
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('SELECT attempt_id, attempt_number, status, active_session_id')
        && sql.includes("status IN ('in_progress', 'submitted')")) {
        const attempt = [...attempts.values()].find(record =>
          record.assignmentId === String(values[0])
          && ['in_progress', 'submitted'].includes(record.status),
        );
        return {
          rows: attempt ? [{
            attempt_id: attempt.attemptId,
            attempt_number: attempt.attemptNumber,
            status: attempt.status,
            active_session_id: attempt.activeSessionId,
          }] : [],
          rowCount: attempt ? 1 : 0,
        };
      }
      if (sql.includes('SELECT question_id, response_state')
        && sql.includes('FROM talenttrack.assessment_responses')) {
        const moduleCode = String(values[1]) as TestId;
        const fixtureRows = options.responseRows?.filter(row => row.module_code === moduleCode);
        const rows = fixtureRows ?? questions
          .filter(question => question.testId === moduleCode)
          .slice(0, options.answeredResponseCounts?.[moduleCode] ?? 0)
          .map(question => ({ question_id: question.id, response_state: 'answered' as const }));
        return {
          rows,
          rowCount: rows.length,
        };
      }
      if (sql.includes('SELECT COUNT(*)::int AS count')) {
        const count = [...attempts.values()].filter(attempt =>
          attempt.assignmentId === String(values[0]) && attempt.status !== 'voided',
        ).length;
        return { rows: [{ count }], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO talenttrack.assessment_content_versions')) {
        return { rows: [{ content_version_id: '65000000-0000-4000-8000-000000000001' }], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO talenttrack.assessment_attempts')) {
        const attempt: AttemptState = {
          attemptId: String(values[0]),
          studentUserId: String(values[1]),
          assignmentId: String(values[2]),
          attemptNumber: Number(values[3]),
          status: 'in_progress',
          activeSessionId: String(values[6]),
          processingStatus: 'not_started',
          questionBankVersion: RUNTIME_QUESTION_BANK_VERSION,
          scoringKeyVersion: RUNTIME_SCORING_KEY_VERSION,
          educationContext: JSON.parse(String(values[5])),
        };
        attempts.set(attempt.attemptId, attempt);
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO talenttrack.assessment_attempt_modules')) {
        modules.set(moduleKey(String(values[0]), String(values[1])), 'not_started');
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('UPDATE talenttrack.assessment_attempt_modules')
        && sql.includes("module_code = 'interest'")) {
        modules.set(moduleKey(String(values[0]), 'interest'), 'in_progress');
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('UPDATE talenttrack.assessment_attempt_modules')
        && sql.includes("SET status = 'in_progress'")
        && sql.includes('module_code = $2')) {
        const key = moduleKey(String(values[0]), String(values[1]));
        if (modules.get(key) === 'completed') return { rows: [], rowCount: 0 };
        modules.set(key, 'in_progress');
        return { rows: [{ started_at: new Date('2026-01-01T00:00:00.000Z') }], rowCount: 1 };
      }
      if (sql.includes('UPDATE talenttrack.assessment_attempt_modules')
        && sql.includes("SET status = 'completed'")
        && sql.includes('module_code = $2')) {
        const key = moduleKey(String(values[0]), String(values[1]));
        if (modules.get(key) === 'completed') return { rows: [], rowCount: 0 };
        modules.set(key, 'completed');
        return { rows: [{ module_code: String(values[1]) }], rowCount: 1 };
      }
      if (sql.includes('FROM talenttrack.assessment_attempts')
        && sql.includes('student_user_id = $2')
        && sql.includes("status = 'in_progress'")) {
        const attempt = attempts.get(String(values[0]));
        if (!attempt || attempt.studentUserId !== String(values[1]) || attempt.status !== 'in_progress') {
          return { rows: [], rowCount: 0 };
        }
        return {
          rows: [{ attempt_id: attempt.attemptId, active_session_id: attempt.activeSessionId }],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM talenttrack.assessment_recovery_authorizations')
        && sql.includes('SELECT recovery_id')) {
        return options.recoveryAuthorized
          ? { rows: [{ recovery_id: '66000000-0000-4000-8000-000000000001' }], rowCount: 1 }
          : { rows: [], rowCount: 0 };
      }
      if (sql.includes('UPDATE talenttrack.assessment_attempts')
        && sql.includes('SET active_session_id = $2')) {
        const attempt = attempts.get(String(values[0]));
        if (attempt) attempt.activeSessionId = String(values[1]);
        return { rows: [], rowCount: attempt ? 1 : 0 };
      }
      if (sql.includes('current_module.status AS module_status')) {
        const attemptId = String(values[0]);
        const moduleCode = String(values[1]);
        const previousModuleCode = values[2] === null ? null : String(values[2]);
        const response = responses.get(responseKey(attemptId, moduleCode, Number(values[3])));
        const currentStatus = modules.get(moduleKey(attemptId, moduleCode));
        const previous = saveRequests.get(String(values[4]));
        if (currentStatus === undefined) return { rows: [], rowCount: 0 };
        return {
          rows: [{
            module_status: currentStatus,
            previous_module_status: previousModuleCode
              ? modules.get(moduleKey(attemptId, previousModuleCode)) ?? null
              : null,
            response_revision: response?.revision ?? null,
            request_attempt_id: previous?.attemptId ?? null,
            request_module_code: previous?.moduleCode ?? null,
            request_question_id: previous?.questionId ?? null,
            request_payload_fingerprint: previous?.payloadFingerprint ?? null,
            request_resulting_revision: previous?.resultingRevision ?? null,
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('SELECT status FROM talenttrack.assessment_attempt_modules')) {
        return {
          rows: [{ status: modules.get(moduleKey(String(values[0]), String(values[1]))) ?? null }],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM talenttrack.assessment_responses')
        && sql.includes('SELECT module_code, question_id')) {
        const rows = options.responseRows ?? [];
        return { rows, rowCount: rows.length };
      }
      if (sql.includes('SELECT revision FROM talenttrack.assessment_responses')) {
        const existing = responses.get(responseKey(String(values[0]), String(values[1]), Number(values[2])));
        return { rows: existing ? [{ revision: existing.revision }] : [], rowCount: existing ? 1 : 0 };
      }
      if (sql.includes('WITH answer_input AS')
        && sql.includes('INSERT INTO talenttrack.assessment_response_save_requests')) {
        if (failAnswerWrite) {
          failAnswerWrite = false;
          throw new Error('simulated answer transaction failure');
        }
        responseInserts += 1;
        const attemptId = String(values[0]);
        const moduleCode = String(values[1]);
        const questionId = Number(values[2]);
        const key = responseKey(attemptId, moduleCode, questionId);
        const nextRevision = (responses.get(key)?.revision ?? 0) + 1;
        responses.set(key, {
          revision: nextRevision,
          optionKey: values[5] === null ? null : String(values[5]),
          selectedOptionIndex: moduleCode === 'interest' || moduleCode === 'personality'
            ? null
            : Number(values[3]),
        });
        saveRequests.set(String(values[6]), {
          attemptId,
          moduleCode,
          questionId,
          payloadFingerprint: String(values[7]),
          resultingRevision: nextRevision,
        });
        return { rows: [{ revision: nextRevision }], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO talenttrack.assessment_responses')) {
        responseInserts += 1;
        const key = responseKey(String(values[0]), String(values[1]), Number(values[2]));
        const nextRevision = (responses.get(key)?.revision ?? 0) + 1;
        responses.set(key, {
          revision: nextRevision,
          optionKey: values[4] === null ? null : String(values[4]),
          selectedOptionIndex: values[3] === undefined ? null : Number(values[3]),
        });
        return { rows: [{ revision: nextRevision }], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO talenttrack.assessment_response_save_requests')) {
        saveRequests.set(String(values[0]), {
          attemptId: String(values[1]),
          moduleCode: String(values[2]),
          questionId: Number(values[3]),
          payloadFingerprint: String(values[4]),
          resultingRevision: Number(values[5]),
        });
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('SELECT student_user_id, status, active_session_id, processing_status')) {
        const attempt = attempts.get(String(values[0]));
        return {
          rows: attempt ? [{
            student_user_id: attempt.studentUserId,
            status: attempt.status,
            active_session_id: attempt.activeSessionId,
            processing_status: attempt.processingStatus,
          }] : [],
          rowCount: attempt ? 1 : 0,
        };
      }
      if (sql.includes('FROM talenttrack.assessment_attempt_modules')
        && sql.includes('SELECT module_code, status')) {
        const attemptId = String(values[0]);
        const rows = [...modules.entries()]
          .filter(([key]) => key.startsWith(`${attemptId}:`))
          .map(([key, status]) => ({ module_code: key.slice(attemptId.length + 1), status }));
        return { rows, rowCount: rows.length };
      }
      if (sql.includes("SET status = 'submitted'")) {
        const attempt = attempts.get(String(values[0]));
        if (!attempt || attempt.status !== 'in_progress') return { rows: [], rowCount: 0 };
        attempt.status = 'submitted';
        attempt.submittedAt = new Date();
        attempt.processingStatus = 'pending';
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes("SET status = 'scored'")) {
        const attempt = attempts.get(String(values[0]));
        if (attempt) {
          attempt.status = 'scored';
          attempt.processingStatus = 'completed';
        }
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO talenttrack.student_reports') && failReportStorage) {
        failReportStorage = false;
        throw new Error('simulated report storage failure');
      }
      if (sql.includes('SELECT at.student_user_id, u.login_id')) {
        const attempt = attempts.get(String(values[0]));
        return {
          rows: attempt ? [{
            student_user_id: attempt.studentUserId,
            login_id: 'student.synthetic',
            student_name: 'Ari Example',
            education_context: attempt.educationContext ?? null,
            status: attempt.status,
          }] : [],
          rowCount: attempt ? 1 : 0,
        };
      }
      if (sql.includes('UPDATE talenttrack.assessment_attempts SET updated_at')) {
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO talenttrack.assessment_attempt_events')) {
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO talenttrack.assessment_results')) resultInserts += 1;
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };

  const pool = {
    async query(sql: string, values: readonly unknown[] = []) {
      poolQueries.push({ sql, values });
      if (sql.includes('FROM talenttrack.auth_sessions s')) {
        const digest = Buffer.isBuffer(values[0]) ? values[0].toString('hex') : '';
        if (digest !== sessionDigest) return { rows: [], rowCount: 0 };
        return {
          rows: [{
            session_id: SESSION_ID,
            user_id: STUDENT_ID,
            login_id: user.loginId,
            role: user.role,
            must_change_password: user.mustChangePassword,
            given_name: user.givenName,
            family_name: user.familyName,
            preferred_name: user.preferredName,
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('SELECT content.question_bank_version, content.scoring_key_version')) {
        const attempt = attempts.get(String(values[0]));
        if (!attempt || attempt.studentUserId !== String(values[1])) {
          return { rows: [], rowCount: 0 };
        }
        return {
          rows: [{
            question_bank_version: attempt.questionBankVersion,
            scoring_key_version: attempt.scoringKeyVersion,
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM talenttrack.assessment_attempts')
        && sql.includes('WHERE student_user_id = $1')
        && sql.includes("status <> 'voided'")) {
        const attempt = [...attempts.values()].find(record =>
          record.studentUserId === String(values[0]) && record.status !== 'voided',
        );
        return {
          rows: attempt ? [{
            attempt_id: attempt.attemptId,
            attempt_number: attempt.attemptNumber,
            status: attempt.status,
            education_context: attempt.educationContext ?? null,
            started_at: new Date('2026-01-01T00:00:00.000Z'),
            submitted_at: attempt.submittedAt ?? null,
            active_session_id: attempt.activeSessionId,
          }] : [],
          rowCount: attempt ? 1 : 0,
        };
      }
      if (sql.includes('FROM talenttrack.assessment_attempt_modules')
        && sql.includes('SELECT module_code, status, started_at')) {
        const attemptId = String(values[0]);
        const moduleOrder = values[1] as readonly string[];
        const rows = moduleOrder.flatMap(moduleCode => {
          const status = modules.get(moduleKey(attemptId, moduleCode));
          return status === undefined ? [] : [{
            module_code: moduleCode,
            status,
            started_at: null,
            completed_at: null,
            updated_at: null,
          }];
        });
        return { rows, rowCount: rows.length };
      }
      if (sql.includes('FROM talenttrack.assessment_responses WHERE attempt_id = $1')
        && sql.includes('SELECT module_code, question_id')) {
        const rows = options.responseRows ?? [];
        return { rows, rowCount: rows.length };
      }
      if (sql.includes('SELECT at.student_user_id, u.login_id')) {
        const attempt = attempts.get(String(values[0]));
        return {
          rows: attempt ? [{
            student_user_id: attempt.studentUserId,
            login_id: user.loginId,
            student_name: 'Ari Example',
            education_context: attempt.educationContext ?? null,
            status: attempt.status,
          }] : [],
          rowCount: attempt ? 1 : 0,
        };
      }
      if (sql.includes("SET processing_status = 'failed'")) {
        const attempt = attempts.get(String(values[0]));
        if (attempt?.status === 'submitted' || attempt?.status === 'scored') {
          attempt.processingStatus = 'failed';
          attempt.processingFailureStage = sql.includes("processing_failure_stage = 'report'")
            ? 'report'
            : String(values[1]);
          attempt.processingErrorCode = sql.includes("processing_error_code = 'report_storage_failed'")
            ? 'report_storage_failed'
            : String(values[2]);
        }
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO talenttrack.assessment_attempt_events')) {
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO talenttrack.system_diagnostic_events')) {
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('UPDATE talenttrack.auth_sessions') && sql.includes('SET last_seen_at')) {
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    async connect() {
      return client;
    },
  };

  return {
    pool: pool as unknown as Pool,
    assignment: options.assignment ?? null,
    attempts,
    modules,
    responses,
    saveRequests,
    poolQueries,
    clientQueries,
    responseInsertCount: () => responseInserts,
    resultInsertCount: () => resultInserts,
  };
}

async function withAssessmentServer(
  database: LifecycleDatabase,
  run: (baseUrl: string) => Promise<void>,
  scoringValidation = scoringKeyValidation,
): Promise<void> {
  const app = express();
  app.use(express.json());
  app.use(createAssessmentWorkflowRouter(
    database.pool,
    AUTH_CONFIG,
    questions,
    scoringValidation,
  ));
  const server = createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
}

const SESSION_TOKEN = createSessionToken();

function headers(csrfToken = createCsrfToken(SESSION_TOKEN, SESSION_SECRET)): HeadersInit {
  return {
    Cookie: `tt_session=${SESSION_TOKEN}`,
    'Content-Type': 'application/json',
    'X-CSRF-Token': csrfToken,
  };
}

function inProgressAttempt(overrides: Partial<AttemptState> = {}): AttemptState {
  return {
    attemptId: ATTEMPT_ID,
    studentUserId: STUDENT_ID,
    assignmentId: ASSIGNMENT_ID,
    attemptNumber: 1,
    status: 'in_progress',
    activeSessionId: SESSION_ID,
    processingStatus: 'not_started',
    questionBankVersion: RUNTIME_QUESTION_BANK_VERSION,
    scoringKeyVersion: RUNTIME_SCORING_KEY_VERSION,
    ...overrides,
  };
}

function completedModules(attemptId: string): Map<string, string> {
  return new Map(TEST_IDS.map(moduleCode => [moduleKey(attemptId, moduleCode), 'completed']));
}

test('response reconstruction keeps identical question IDs separate by module', () => {
  const interestIdentity = getRiasecV2QuestionIdentity(1);
  const rows: Parameters<typeof answersFromRows>[0] = [
    {
      module_code: 'interest',
      question_id: 1,
      response_state: 'answered',
      selected_option_index: null,
      selected_likert_value: null,
      question_key: interestIdentity.questionId,
      option_key: interestIdentity.optionIds[1],
    },
    {
      module_code: 'skills',
      question_id: 1,
      response_state: 'answered',
      selected_option_index: 2,
      selected_likert_value: null,
      question_key: null,
      option_key: null,
    },
    {
      module_code: 'personality',
      question_id: 1,
      response_state: 'answered',
      selected_option_index: null,
      selected_likert_value: 5,
      question_key: null,
      option_key: null,
    },
  ];

  const answers = answersFromRows(rows, questions);
  assert.equal(answers.interest.length, 30);
  assert.deepEqual(answers.interest[0], {
    questionId: interestIdentity.questionId,
    optionId: interestIdentity.optionIds[1],
  });
  assert.equal(answers.interest[1].optionId, '');
  assert.equal(answers.skills[0], 2);
  assert.equal(answers.personality[0], 5);
  assert.equal(answers.skills.length, 30);
  assert.equal(answers.adaptability[0], undefined);
  assert.equal(answers['soft-skills'][0], undefined);
});

test('response reconstruction retains persisted invalid and unanswered states', () => {
  const firstIdentity = getRiasecV2QuestionIdentity(1);
  const secondIdentity = getRiasecV2QuestionIdentity(2);
  const thirdIdentity = getRiasecV2QuestionIdentity(3);
  const rows: ResponseRow[] = [
    {
      module_code: 'interest',
      question_id: 1,
      response_state: 'invalid',
      selected_option_index: null,
      selected_likert_value: null,
      question_key: firstIdentity.questionId,
      option_key: firstIdentity.optionIds[0],
    },
    {
      module_code: 'interest',
      question_id: 2,
      response_state: 'unanswered',
      selected_option_index: null,
      selected_likert_value: null,
      question_key: null,
      option_key: null,
    },
    {
      module_code: 'interest',
      question_id: 3,
      response_state: 'answered',
      selected_option_index: null,
      selected_likert_value: null,
      question_key: thirdIdentity.questionId,
      option_key: thirdIdentity.optionIds[1],
    },
    {
      module_code: 'skills',
      question_id: 1,
      response_state: 'invalid',
      selected_option_index: 2,
      selected_likert_value: null,
      question_key: null,
      option_key: null,
    },
  ];

  const answers = answersFromRows(rows, questions);

  assert.deepEqual(answers.interest[0], {
    questionId: firstIdentity.questionId,
    optionId: '__invalid_persisted_option__',
  });
  assert.deepEqual(answers.interest[1], {
    questionId: secondIdentity.questionId,
    optionId: '',
  });
  assert.deepEqual(answers.interest[2], {
    questionId: thirdIdentity.questionId,
    optionId: thirdIdentity.optionIds[1],
  });
  assert.equal(answers.skills[0], undefined);
  assert.equal(answers.skills[1], undefined);
  assert.deepEqual(
    getInvalidAssessmentResponseQuestionIds(rows, questions),
    { interest: [1], skills: [1] },
  );
});

function storedResultRow(
  overrides: Partial<Parameters<typeof asAssessmentResult>[0]> = {},
): Parameters<typeof asAssessmentResult>[0] {
  return {
    student_ref: 'student-ref',
    response_set_id: ATTEMPT_ID,
    education_context: { stage: 'class10', class12Subjects: [] } as EducationContext,
    career_recommendation_status: 'complete' as const,
    career_recommendation_message: 'Recommendations saved.',
    eligible_career_count: 1,
    pathway_recommendations: {
      status: 'complete' as const,
      message: 'Pathways saved.',
      pathways: [],
      class12OpenPathwayIds: [],
      class12OpenPathways: [],
    },
    scoring_key_status: 'approved' as const,
    scoring_key_version: 'staging-key',
    question_bank_version: 'draft-bank',
    ...overrides,
  };
}

function completeInterestResponseRows(
  overrides: Partial<Record<number, ResponseRow['response_state']>> = {},
): ResponseRow[] {
  return questions.filter(question => question.testId === 'interest').map(question => {
    const identity = getRiasecV2QuestionIdentity(question.id);
    const responseState = overrides[question.id] ?? 'answered';
    return {
      module_code: 'interest',
      question_id: question.id,
      response_state: responseState,
      selected_option_index: null,
      selected_likert_value: null,
      question_key: responseState === 'answered' ? identity.questionId : null,
      option_key: responseState === 'answered' ? identity.optionIds[0] : null,
    };
  });
}

test('stored-result hydration distinguishes absent, null, malformed, and genuine-zero scores', () => {
  const responseRows = completeInterestResponseRows();
  const answers = answersFromRows(responseRows, questions);
  const careers = [{
    recommendation_details: { id: 'stored-career' } as AssessmentResult['topCareers'][number],
  }];
  const result = asAssessmentResult(
    storedResultRow(),
    [
      {
        feature_code: 'interest_realistic',
        score: null,
        raw_value: null,
        answered_count: 20,
        unanswered_count: 0,
        invalid_count: 0,
      },
      {
        feature_code: 'interest_investigative',
        score: 'malformed',
        raw_value: 'malformed',
        answered_count: 20,
        unanswered_count: 0,
        invalid_count: 0,
      },
      {
        feature_code: 'interest_artistic',
        score: 0,
        raw_value: 0,
        answered_count: 20,
        unanswered_count: 0,
        invalid_count: 0,
      },
    ],
    careers,
    answers,
    responseRows,
    questions,
  );

  assert.equal(result.featureScores?.interest_realistic.score, null);
  assert.equal(result.featureScores?.interest_realistic.scoreStatus, 'unavailable');
  assert.equal(result.featureScores?.interest_realistic.rawValueStatus, 'unavailable');
  assert.equal(result.featureScores?.interest_investigative.score, null);
  assert.equal(result.featureScores?.interest_investigative.scoreStatus, 'invalid');
  assert.equal(result.featureScores?.interest_investigative.rawValueStatus, 'invalid');
  assert.equal(result.featureScores?.interest_artistic.score, 0);
  assert.equal(result.featureScores?.interest_artistic.scoreStatus, 'measured');
  assert.equal(result.riasec.Artistic, 0);
  assert.equal(result.riasecRawScores?.Artistic, 0);
  assert.equal(result.featureScores?.interest_conventional.scoreStatus, 'missing');
  assert.equal(Object.hasOwn(result.riasec, 'Conventional'), false);
  assert.deepEqual(result.riasecTopDimensions, []);
  assert.deepEqual(result.topCareers, []);
  assert.equal(result.careerRecommendationStatus, 'insufficient_data');
});

test('stored-result hydration derives distinct RIASEC response counts and hides incomplete recommendations', () => {
  const responseRows = completeInterestResponseRows({ 1: 'invalid', 2: 'unanswered' });
  const answers = answersFromRows(responseRows, questions);
  const scoreRows = ['realistic', 'investigative', 'artistic', 'social', 'enterprising', 'conventional']
    .map(dimension => ({
      feature_code: `interest_${dimension}`,
      score: 50,
      raw_value: 10,
      answered_count: 20,
      unanswered_count: 0,
      invalid_count: 0,
    }));
  const result = asAssessmentResult(
    storedResultRow(),
    scoreRows,
    [{ recommendation_details: { id: 'stored-career' } as AssessmentResult['topCareers'][number] }],
    answers,
    responseRows,
    questions,
  );

  assert.equal(result.riasecAnsweredCount, 28);
  assert.equal(result.riasecUnansweredCount, 1);
  assert.equal(result.riasecInvalidCount, 1);
  assert.ok(Object.values(result.riasec).every(score => score === null));
  assert.deepEqual(result.riasecTopDimensions, []);
  assert.deepEqual(result.topCareers, []);
  assert.equal(result.careerRecommendationStatus, 'insufficient_data');
  assert.equal(result.pathwayRecommendations?.status, 'insufficient_data');
  assert.deepEqual(result.pathwayRecommendations?.pathways, []);
});

test('response reconstruction rejects duplicate rows for the same module and question', () => {
  const rows: Parameters<typeof answersFromRows>[0] = [
    {
      module_code: 'skills',
      question_id: 1,
      response_state: 'answered',
      selected_option_index: 2,
      selected_likert_value: null,
      question_key: null,
      option_key: null,
    },
    {
      module_code: 'skills',
      question_id: 1,
      response_state: 'answered',
      selected_option_index: 1,
      selected_likert_value: null,
      question_key: null,
      option_key: null,
    },
  ];

  assert.throws(
    () => answersFromRows(rows, questions),
    (error: unknown) => error instanceof Error && error.message === 'duplicate_assessment_response',
  );
});

test('starting an assigned assessment creates an in-progress attempt', async () => {
  const database = createLifecycleDatabase({
    assignment: {
      assignmentId: ASSIGNMENT_ID,
      studentUserId: STUDENT_ID,
      attemptsAllowed: 1,
      status: 'open',
    },
  });

  await withAssessmentServer(database, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/student/attempts/start`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({}),
    });
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.equal(body.attemptNumber, 1);
    assert.equal(body.resumed, false);

    const attempt = database.attempts.get(body.attemptId);
    assert.ok(attempt);
    assert.equal(attempt.studentUserId, STUDENT_ID);
    assert.equal(attempt.assignmentId, ASSIGNMENT_ID);
    assert.equal(attempt.status, 'in_progress');
    assert.equal(attempt.activeSessionId, SESSION_ID);
    assert.equal(database.modules.get(moduleKey(body.attemptId, 'interest')), 'in_progress');
    assert.equal(database.modules.size, TEST_IDS.length);
    assert.ok(database.clientQueries.some(query => query.sql === 'COMMIT'));
  });
});

test('starting an unassigned assessment is rejected without creating an attempt', async () => {
  const database = createLifecycleDatabase();

  await withAssessmentServer(database, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/student/attempts/start`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({}),
    });
    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), { error: 'assessment_not_assigned' });
    assert.equal(database.attempts.size, 0);
    assert.ok(database.clientQueries.some(query => query.sql === 'ROLLBACK'));
    assert.equal(database.clientQueries.some(query =>
      query.sql.includes('INSERT INTO talenttrack.assessment_attempts'),
    ), false);
  });
});

test('a student cannot access another student\'s attempt', async () => {
  const database = createLifecycleDatabase({
    attempts: [inProgressAttempt({ attemptId: OTHER_ATTEMPT_ID, studentUserId: OTHER_STUDENT_ID })],
  });

  await withAssessmentServer(database, async baseUrl => {
    const response = await fetch(
      `${baseUrl}/api/student/attempts/${OTHER_ATTEMPT_ID}/modules/interest/start`,
      { method: 'POST', headers: headers(), body: JSON.stringify({}) },
    );
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: 'active_attempt_not_found' });
    const ownershipQuery = database.clientQueries.find(query =>
      query.sql.includes('FROM talenttrack.assessment_attempts')
        && query.sql.includes('student_user_id = $2'),
    );
    assert.ok(ownershipQuery);
    assert.equal(ownershipQuery.values[0], OTHER_ATTEMPT_ID);
    assert.equal(ownershipQuery.values[1], STUDENT_ID);
    assert.ok(database.clientQueries.some(query => query.sql === 'ROLLBACK'));
  });
});

test('answer saving validates input and revision, and handles duplicate requests idempotently', async () => {
  const database = createLifecycleDatabase({
    attempts: [inProgressAttempt()],
    modules: new Map([[moduleKey(ATTEMPT_ID, 'interest'), 'in_progress']]),
  });

  await withAssessmentServer(database, async baseUrl => {
    const save = (
      requestId: string,
      expectedRevision: number,
      optionIndex: number,
      moduleCode: TestId = 'interest',
    ) => fetch(
      `${baseUrl}/api/student/attempts/${ATTEMPT_ID}/modules/${moduleCode}/responses/1`,
      {
        method: 'PUT',
        headers: headers(),
        body: JSON.stringify({ requestId, expectedRevision, optionIndex }),
      },
    );

    const requestId = '70000000-0000-4000-8000-000000000001';
    const first = await save(requestId, 0, 0);
    assert.equal(first.status, 200);
    assert.deepEqual(await first.json(), { revision: 1 });
    assert.equal(database.responseInsertCount(), 1);
    assert.match(
      first.headers.get('server-timing') ?? '',
      /auth;dur=[\d.]+, pool;dur=[\d.]+, db;dur=[\d.]+, transaction;dur=[\d.]+, handler;dur=[\d.]+/,
    );
    assert.equal(database.clientQueries.filter(query =>
      query.sql.includes('current_module.status AS module_status')
        && query.sql.includes('LEFT JOIN talenttrack.assessment_response_save_requests'),
    ).length, 1);
    assert.equal(database.clientQueries.some(query =>
      query.sql.includes('FROM talenttrack.assessment_response_save_requests')
        && query.sql.includes('WHERE request_id = $1'),
    ), false);
    assert.equal(database.clientQueries.filter(query => query.sql.includes('WITH answer_input AS')).length, 1);
    assert.equal(database.clientQueries.some(query =>
      query.sql.includes('SELECT revision FROM talenttrack.assessment_responses'),
    ), false);
    assert.equal(database.clientQueries.some(query =>
      query.sql.includes('UPDATE talenttrack.assessment_attempts SET updated_at'),
    ), false);

    const duplicate = await save(requestId, 0, 0);
    assert.equal(duplicate.status, 200);
    assert.deepEqual(await duplicate.json(), { revision: 1 });
    assert.equal(database.responseInsertCount(), 1);

    const conflictingDuplicate = await save(requestId, 0, 1);
    assert.equal(conflictingDuplicate.status, 409);
    assert.deepEqual(await conflictingDuplicate.json(), {
      error: 'assessment_response_conflict',
      reason: 'idempotency_mismatch',
    });
    assert.equal(database.responseInsertCount(), 1);

    const staleRevision = await save('70000000-0000-4000-8000-000000000002', 0, 1);
    assert.equal(staleRevision.status, 409);
    assert.deepEqual(await staleRevision.json(), {
      error: 'assessment_response_conflict',
      reason: 'stale_revision',
    });
    assert.equal(database.responseInsertCount(), 1);

    database.modules.set(moduleKey(ATTEMPT_ID, 'interest'), 'pending');
    database.modules.set(moduleKey(ATTEMPT_ID, 'skills'), 'in_progress');
    const previousModuleIncomplete = await save(
      '70000000-0000-4000-8000-000000000004',
      0,
      1,
      'skills',
    );
    assert.equal(previousModuleIncomplete.status, 409);
    assert.deepEqual(await previousModuleIncomplete.json(), {
      error: 'previous_module_not_completed',
    });

    database.modules.set(moduleKey(ATTEMPT_ID, 'interest'), 'completed');
    database.modules.set(moduleKey(ATTEMPT_ID, 'skills'), 'pending');
    const moduleNotStarted = await save(
      '70000000-0000-4000-8000-000000000005',
      0,
      1,
      'skills',
    );
    assert.equal(moduleNotStarted.status, 409);
    assert.deepEqual(await moduleNotStarted.json(), { error: 'module_not_started' });

    database.modules.set(moduleKey(ATTEMPT_ID, 'interest'), 'in_progress');
    const invalidAnswer = await save('70000000-0000-4000-8000-000000000003', 1, 99);
    assert.equal(invalidAnswer.status, 400);
    assert.deepEqual(await invalidAnswer.json(), { error: 'invalid_assessment_response' });
    assert.equal(database.responseInsertCount(), 1);
    assert.equal(database.responses.get(responseKey(ATTEMPT_ID, 'interest', 1))?.revision, 1);
  });
});

test('answer response, idempotency record, and activity update roll back together on write failure', async () => {
  const database = createLifecycleDatabase({
    attempts: [inProgressAttempt()],
    modules: new Map([[moduleKey(ATTEMPT_ID, 'interest'), 'in_progress']]),
    failAnswerWrite: true,
  });

  await withAssessmentServer(database, async baseUrl => {
    const response = await fetch(
      `${baseUrl}/api/student/attempts/${ATTEMPT_ID}/modules/interest/responses/1`,
      {
        method: 'PUT',
        headers: headers(),
        body: JSON.stringify({
          requestId: '70000000-0000-4000-8000-000000000004',
          expectedRevision: 0,
          optionIndex: 0,
        }),
      },
    );
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: 'assessment_response_unavailable' });
    assert.equal(database.responseInsertCount(), 0);
    assert.equal(database.saveRequests.size, 0);
    assert.ok(database.clientQueries.some(query => query.sql === 'ROLLBACK'));
    assert.match(response.headers.get('server-timing') ?? '', /pool;dur=/);
  });
});

test('current-attempt hydration scopes answers and revisions by module and question', async () => {
  const interestIdentity = getRiasecV2QuestionIdentity(1);
  const responseRows: ResponseFixture[] = [
    {
      module_code: 'interest',
      question_id: 1,
      response_state: 'answered',
      selected_option_index: null,
      selected_likert_value: null,
      question_key: interestIdentity.questionId,
      option_key: interestIdentity.optionIds[1],
      revision: 2,
    },
    {
      module_code: 'skills',
      question_id: 1,
      response_state: 'answered',
      selected_option_index: 3,
      selected_likert_value: null,
      question_key: null,
      option_key: null,
      revision: 7,
    },
    {
      module_code: 'skills',
      question_id: 2,
      response_state: 'invalid',
      selected_option_index: null,
      selected_likert_value: null,
      question_key: null,
      option_key: null,
      revision: 8,
    },
  ];
  const modules = new Map(TEST_IDS.map(moduleCode => [
    moduleKey(ATTEMPT_ID, moduleCode),
    moduleCode === 'interest' ? 'completed' : moduleCode === 'skills' ? 'in_progress' : 'pending',
  ]));
  const database = createLifecycleDatabase({
    attempts: [inProgressAttempt()],
    modules,
    responseRows,
  });

  await withAssessmentServer(database, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/student/attempts/current`, {
      headers: headers(),
    });
    assert.equal(response.status, 200);
    const current = await response.json() as {
      attempt: { attemptId: string };
      modules: Array<{ module_code: string }>;
      answers: Partial<Record<TestId, Array<number | null>>>;
      answerRevisions: Partial<Record<TestId, number[]>>;
      invalidAnswerQuestionIds: Partial<Record<TestId, number[]>>;
      result: unknown;
    };

    assert.equal(current.attempt.attemptId, ATTEMPT_ID);
    assert.equal(current.result, null);
    assert.deepEqual(current.modules.map(module => module.module_code), [...TEST_IDS]);
    assert.deepEqual(Object.keys(current.answers), [...TEST_IDS]);
    assert.deepEqual(Object.keys(current.answerRevisions), [...TEST_IDS]);
    assert.deepEqual(current.invalidAnswerQuestionIds.skills, [2]);
    assert.equal(current.answers.interest?.length, 30);
    assert.equal(current.answers.skills?.length, 30);
    assert.equal(current.answers.interest?.[0], 1);
    assert.equal(current.answers.skills?.[0], 3);
    assert.equal(current.answerRevisions.interest?.[0], 2);
    assert.equal(current.answerRevisions.skills?.[0], 7);
    assert.equal(current.answers.interest?.[1], null);
    assert.equal(current.answers.skills?.[1], null);
    assert.equal(current.answerRevisions.interest?.[1], 0);
    assert.equal(current.answerRevisions.skills?.[1], 8);
    assert.match(
      response.headers.get('server-timing') ?? '',
      /auth;dur=[\d.]+, query;dur=[\d.]+, handler;dur=[\d.]+/,
    );
  });
});

test('module start recovers the session and returns module-scoped answers and revisions', async () => {
  const interestIdentity = getRiasecV2QuestionIdentity(1);
  const responseRows: ResponseFixture[] = [
    {
      module_code: 'interest',
      question_id: 1,
      response_state: 'answered',
      selected_option_index: null,
      selected_likert_value: null,
      question_key: interestIdentity.questionId,
      option_key: interestIdentity.optionIds[1],
      revision: 2,
    },
    {
      module_code: 'skills',
      question_id: 1,
      response_state: 'answered',
      selected_option_index: 3,
      selected_likert_value: null,
      question_key: null,
      option_key: null,
      revision: 7,
    },
  ];
  const database = createLifecycleDatabase({
    attempts: [inProgressAttempt({ activeSessionId: OTHER_SESSION_ID })],
    modules: new Map([
      [moduleKey(ATTEMPT_ID, 'interest'), 'completed'],
      [moduleKey(ATTEMPT_ID, 'skills'), 'pending'],
    ]),
    responseRows,
    recoveryAuthorized: true,
  });

  await withAssessmentServer(database, async baseUrl => {
    const response = await fetch(
      `${baseUrl}/api/student/attempts/${ATTEMPT_ID}/modules/skills/start`,
      { method: 'POST', headers: headers(), body: JSON.stringify({}) },
    );
    assert.equal(response.status, 200);
    const body = await response.json() as {
      status: string;
      moduleCode: string;
      answers: Array<number | null>;
      answerRevisions: number[];
      invalidQuestionIds: number[];
    };

    assert.deepEqual(body, {
      status: 'in_progress',
      moduleCode: 'skills',
      answers: [3, ...Array(29).fill(null)],
      answerRevisions: [7, ...Array(29).fill(0)],
      invalidQuestionIds: [],
    });
    assert.equal(database.modules.get(moduleKey(ATTEMPT_ID, 'skills')), 'in_progress');
    assert.equal(database.attempts.get(ATTEMPT_ID)?.activeSessionId, SESSION_ID);
  });
});

test('attempt content-version mismatches are rejected before exposing or changing attempt data', async t => {
  const assertMismatch = async (
    database: LifecycleDatabase,
    request: (baseUrl: string) => Promise<Response>,
    verifyUnchanged: () => void,
  ) => {
    await withAssessmentServer(database, async baseUrl => {
      const response = await request(baseUrl);
      assert.equal(response.status, 409);
      assert.deepEqual(await response.json(), { error: 'assessment_content_version_mismatch' });
      verifyUnchanged();
    });
  };
  const staleQuestionBank = { questionBankVersion: 'stale-question-bank' };
  const staleScoringKey = { scoringKeyVersion: 'stale-scoring-key' };

  await t.test('current-attempt retrieval', async () => {
    const database = createLifecycleDatabase({
      attempts: [inProgressAttempt(staleQuestionBank)],
    });
    await assertMismatch(database, baseUrl => fetch(`${baseUrl}/api/student/attempts/current`, {
      headers: { Cookie: `tt_session=${SESSION_TOKEN}` },
    }), () => {
      assert.equal(database.poolQueries.some(query =>
        query.sql.includes('FROM talenttrack.assessment_responses'),
      ), false);
    });
  });

  await t.test('already-scored current result remains readable after a content update', async () => {
    const database = createLifecycleDatabase({
      attempts: [inProgressAttempt({
        status: 'scored',
        processingStatus: 'completed',
        ...staleQuestionBank,
      })],
    });
    await withAssessmentServer(database, async baseUrl => {
      const response = await fetch(`${baseUrl}/api/student/attempts/current`, {
        headers: { Cookie: `tt_session=${SESSION_TOKEN}` },
      });
      assert.equal(response.status, 200);
      assert.equal((await response.json()).attempt.status, 'scored');
    });
  });

  await t.test('attempt resume', async () => {
    const database = createLifecycleDatabase({
      assignment: {
        assignmentId: ASSIGNMENT_ID,
        studentUserId: STUDENT_ID,
        attemptsAllowed: 1,
        status: 'open',
      },
      attempts: [inProgressAttempt(staleScoringKey)],
    });
    await assertMismatch(database, baseUrl => fetch(`${baseUrl}/api/student/attempts/start`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({}),
    }), () => {
      assert.equal(database.attempts.size, 1);
      assert.equal(database.clientQueries.some(query =>
        query.sql.includes('SET active_session_id = $2')
          || query.sql.includes('INSERT INTO talenttrack.assessment_attempts'),
      ), false);
    });
  });

  await t.test('module start', async () => {
    const database = createLifecycleDatabase({
      attempts: [inProgressAttempt(staleQuestionBank)],
      modules: new Map([
        [moduleKey(ATTEMPT_ID, 'interest'), 'completed'],
        [moduleKey(ATTEMPT_ID, 'skills'), 'pending'],
      ]),
    });
    await assertMismatch(database, baseUrl => fetch(
      `${baseUrl}/api/student/attempts/${ATTEMPT_ID}/modules/skills/start`,
      { method: 'POST', headers: headers(), body: JSON.stringify({}) },
    ), () => {
      assert.equal(database.modules.get(moduleKey(ATTEMPT_ID, 'skills')), 'pending');
      assert.equal(database.clientQueries.some(query =>
        query.sql.includes("SET status = 'in_progress'"),
      ), false);
    });
  });

  await t.test('answer save', async () => {
    const database = createLifecycleDatabase({
      attempts: [inProgressAttempt(staleScoringKey)],
      modules: new Map([[moduleKey(ATTEMPT_ID, 'interest'), 'in_progress']]),
    });
    await assertMismatch(database, baseUrl => fetch(
      `${baseUrl}/api/student/attempts/${ATTEMPT_ID}/modules/interest/responses/1`,
      {
        method: 'PUT',
        headers: headers(),
        body: JSON.stringify({
          requestId: '70000000-0000-4000-8000-000000000099',
          expectedRevision: 0,
          optionIndex: 0,
        }),
      },
    ), () => {
      assert.equal(database.responseInsertCount(), 0);
      assert.equal(database.saveRequests.size, 0);
    });
  });

  await t.test('module completion', async () => {
    const database = createLifecycleDatabase({
      attempts: [inProgressAttempt(staleQuestionBank)],
      modules: new Map([
        [moduleKey(ATTEMPT_ID, 'interest'), 'completed'],
        [moduleKey(ATTEMPT_ID, 'skills'), 'in_progress'],
      ]),
      answeredResponseCounts: { skills: 30 },
    });
    await assertMismatch(database, baseUrl => fetch(
      `${baseUrl}/api/student/attempts/${ATTEMPT_ID}/modules/skills/complete`,
      { method: 'POST', headers: headers(), body: JSON.stringify({}) },
    ), () => {
      assert.equal(database.modules.get(moduleKey(ATTEMPT_ID, 'skills')), 'in_progress');
      assert.equal(database.clientQueries.some(query =>
        query.sql.includes("SET status = 'completed'"),
      ), false);
    });
  });

  await t.test('submission', async () => {
    const database = createLifecycleDatabase({
      attempts: [inProgressAttempt(staleScoringKey)],
      modules: completedModules(ATTEMPT_ID),
    });
    await assertMismatch(database, baseUrl => fetch(
      `${baseUrl}/api/student/attempts/${ATTEMPT_ID}/submit`,
      { method: 'POST', headers: headers(), body: JSON.stringify({}) },
    ), () => {
      assert.equal(database.attempts.get(ATTEMPT_ID)?.status, 'in_progress');
      assert.equal(database.resultInsertCount(), 0);
      assert.equal(database.clientQueries.some(query =>
        query.sql.includes("SET status = 'submitted'"),
      ), false);
    });
  });
});

test('module completion keeps answer validation and exposes timing metrics', async () => {
  const database = createLifecycleDatabase({
    attempts: [inProgressAttempt()],
    modules: new Map([
      [moduleKey(ATTEMPT_ID, 'interest'), 'completed'],
      [moduleKey(ATTEMPT_ID, 'skills'), 'in_progress'],
    ]),
    answeredResponseCounts: { skills: 30 },
  });

  await withAssessmentServer(database, async baseUrl => {
    const response = await fetch(
      `${baseUrl}/api/student/attempts/${ATTEMPT_ID}/modules/skills/complete`,
      { method: 'POST', headers: headers(), body: JSON.stringify({}) },
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      moduleCode: 'skills',
      completed: true,
      nextModule: 'personality',
    });
    assert.equal(database.modules.get(moduleKey(ATTEMPT_ID, 'skills')), 'completed');
    assert.match(
      response.headers.get('server-timing') ?? '',
      /auth;dur=[\d.]+, pool;dur=[\d.]+, db;dur=[\d.]+, transaction;dur=[\d.]+, handler;dur=[\d.]+/,
    );
  });
});

test('module completion still rejects incomplete answers with timing metrics', async () => {
  const database = createLifecycleDatabase({
    attempts: [inProgressAttempt()],
    modules: new Map([
      [moduleKey(ATTEMPT_ID, 'interest'), 'completed'],
      [moduleKey(ATTEMPT_ID, 'skills'), 'in_progress'],
    ]),
    answeredResponseCounts: { skills: 29 },
  });

  await withAssessmentServer(database, async baseUrl => {
    const response = await fetch(
      `${baseUrl}/api/student/attempts/${ATTEMPT_ID}/modules/skills/complete`,
      { method: 'POST', headers: headers(), body: JSON.stringify({}) },
    );
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { error: 'module_responses_incomplete' });
    assert.equal(database.modules.get(moduleKey(ATTEMPT_ID, 'skills')), 'in_progress');
    assert.match(response.headers.get('server-timing') ?? '', /pool;dur=/);
  });
});

test('module completion rejects equal-count rows with an unknown question ID', async () => {
  const expectedQuestionIds = questions
    .filter(question => question.testId === 'skills')
    .map(question => question.id);
  const responseRows: ResponseFixture[] = expectedQuestionIds.slice(1).map(questionId => ({
    module_code: 'skills',
    question_id: questionId,
    response_state: 'answered',
    selected_option_index: 0,
    selected_likert_value: null,
    question_key: null,
    option_key: null,
  }));
  responseRows.push({
    module_code: 'skills',
    question_id: Number.MAX_SAFE_INTEGER,
    response_state: 'answered',
    selected_option_index: 0,
    selected_likert_value: null,
    question_key: null,
    option_key: null,
  });
  assert.equal(responseRows.length, expectedQuestionIds.length);
  const database = createLifecycleDatabase({
    attempts: [inProgressAttempt()],
    modules: new Map([
      [moduleKey(ATTEMPT_ID, 'interest'), 'completed'],
      [moduleKey(ATTEMPT_ID, 'skills'), 'in_progress'],
    ]),
    responseRows,
  });

  await withAssessmentServer(database, async baseUrl => {
    const response = await fetch(
      `${baseUrl}/api/student/attempts/${ATTEMPT_ID}/modules/skills/complete`,
      { method: 'POST', headers: headers(), body: JSON.stringify({}) },
    );
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { error: 'module_responses_incomplete' });
    assert.equal(database.modules.get(moduleKey(ATTEMPT_ID, 'skills')), 'in_progress');
    assert.equal(database.clientQueries.some(query =>
      query.sql.includes("SET status = 'completed'"),
    ), false);
  });
});

test('answer saves on later modules combine route and revision reads without weakening module order', async () => {
  const question = questions.find(item => item.testId === 'skills');
  assert.ok(question);
  const database = createLifecycleDatabase({
    attempts: [inProgressAttempt()],
    modules: new Map([
      [moduleKey(ATTEMPT_ID, 'interest'), 'completed'],
      [moduleKey(ATTEMPT_ID, 'skills'), 'in_progress'],
    ]),
  });

  await withAssessmentServer(database, async baseUrl => {
    const response = await fetch(
      `${baseUrl}/api/student/attempts/${ATTEMPT_ID}/modules/skills/responses/${question.id}`,
      {
        method: 'PUT',
        headers: headers(),
        body: JSON.stringify({
          requestId: '70000000-0000-4000-8000-000000000005',
          expectedRevision: 0,
          optionIndex: 0,
        }),
      },
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { revision: 1 });
    assert.equal(database.clientQueries.length, 6);
    assert.equal(database.clientQueries.filter(query =>
      query.sql.includes('current_module.status AS module_status')
        && query.sql.includes('LEFT JOIN talenttrack.assessment_response_save_requests'),
    ).length, 1);
    assert.equal(database.responses.get(responseKey(ATTEMPT_ID, 'skills', question.id))?.revision, 1);
  });
});

test('a submitted attempt with failed processing rejects a repeated submission', async () => {
  const database = createLifecycleDatabase({
    attempts: [inProgressAttempt({ status: 'submitted', processingStatus: 'failed' })],
    modules: completedModules(ATTEMPT_ID),
  });

  await withAssessmentServer(database, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/student/attempts/${ATTEMPT_ID}/submit`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({}),
    });
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { error: 'assessment_processing_admin_retry_required' });
    assert.equal(database.attempts.get(ATTEMPT_ID)?.status, 'submitted');
    assert.equal(database.resultInsertCount(), 0);
    assert.equal(database.clientQueries.some(query =>
      query.sql.includes("SET status = 'submitted'"),
    ), false);
  });
});

test('submission rejects attempts with incomplete modules', async () => {
  const database = createLifecycleDatabase({
    attempts: [inProgressAttempt()],
    modules: new Map([[moduleKey(ATTEMPT_ID, 'interest'), 'in_progress']]),
  });

  await withAssessmentServer(database, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/student/attempts/${ATTEMPT_ID}/submit`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({}),
    });
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { error: 'assessment_modules_incomplete' });
    assert.equal(database.attempts.get(ATTEMPT_ID)?.status, 'in_progress');
    assert.equal(database.resultInsertCount(), 0);
    assert.ok(database.clientQueries.some(query => query.sql === 'ROLLBACK'));
  });
});

test('submission remains stored when scoring is not ready', async () => {
  const existingAnswer = {
    revision: 2,
    optionKey: questions.find(question => question.testId === 'interest')?.optionIds?.[0] ?? null,
  };
  const database = createLifecycleDatabase({
    attempts: [inProgressAttempt()],
    modules: completedModules(ATTEMPT_ID),
    responses: new Map([[responseKey(ATTEMPT_ID, 'interest', 1), existingAnswer]]),
  });

  await withAssessmentServer(database, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/student/attempts/${ATTEMPT_ID}/submit`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({}),
    });
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      error: 'scoring_unavailable',
      message: 'Assessment scoring is currently unavailable. Please contact an administrator.',
    });

    const attempt = database.attempts.get(ATTEMPT_ID);
    assert.ok(attempt);
    assert.equal(attempt.status, 'submitted');
    assert.equal(attempt.processingStatus, 'failed');
    assert.ok(attempt.submittedAt instanceof Date);
    assert.equal(attempt.processingErrorCode, 'scoring_unavailable');
    assert.equal(database.responses.get(responseKey(ATTEMPT_ID, 'interest', 1))?.revision, 2);
    assert.equal(database.resultInsertCount(), 0);
    assert.ok(database.clientQueries.filter(query => query.sql === 'COMMIT').length >= 1);
    assert.ok(database.clientQueries.some(query => query.sql === 'ROLLBACK'));
  }, draftScoringKeyValidation);
});

test('student current-attempt and PDF responses do not expose report details', async () => {
  const database = createLifecycleDatabase({
    attempts: [inProgressAttempt({ status: 'scored', processingStatus: 'completed' })],
  });

  await withAssessmentServer(database, async baseUrl => {
    const current = await fetch(`${baseUrl}/api/student/attempts/current`, {
      headers: headers(),
    });
    assert.equal(current.status, 200);
    const payload = await current.json();
    assert.equal(payload.result, null);

    const pdf = await fetch(`${baseUrl}/api/student/attempts/${ATTEMPT_ID}/report.pdf`, {
      headers: headers(),
    });
    assert.equal(pdf.status, 403);
    assert.deepEqual(await pdf.json(), { error: 'student_report_access_denied' });
  });
});

test('report storage failure keeps the scored attempt and reports the correct failure stage', async () => {
  const responseRows: ResponseFixture[] = questions.map(question => {
    if (question.testId === 'interest') {
      return {
        module_code: question.testId,
        question_id: question.id,
        response_state: 'answered',
        selected_option_index: null,
        selected_likert_value: null,
        question_key: question.questionKey ?? null,
        option_key: question.optionIds?.[0] ?? null,
      };
    }
    return {
      module_code: question.testId,
      question_id: question.id,
      response_state: 'answered',
      selected_option_index: question.testId === 'personality' ? null : 0,
      selected_likert_value: question.testId === 'personality' ? 3 : null,
      question_key: null,
      option_key: null,
    };
  });
  const database = createLifecycleDatabase({
    attempts: [inProgressAttempt()],
    modules: completedModules(ATTEMPT_ID),
    responseRows,
    failReportStorage: true,
  });

  await withAssessmentServer(database, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/student/attempts/${ATTEMPT_ID}/submit`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({}),
    });
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: 'report_storage_failed' });
    assert.equal(database.attempts.get(ATTEMPT_ID)?.status, 'scored');
    assert.equal(database.attempts.get(ATTEMPT_ID)?.processingStatus, 'failed');
    assert.equal(database.attempts.get(ATTEMPT_ID)?.processingFailureStage, 'report');
    assert.equal(database.attempts.get(ATTEMPT_ID)?.processingErrorCode, 'report_storage_failed');
    assert.equal(database.resultInsertCount(), 1);
    const persistedScores = scoreAssessmentAnswers(
      answersFromRows(responseRows, questions),
      questions,
      scoringKeyValidation,
    );
    const expectedCareers = getCareerRecommendations(persistedScores.featureScores).recommendations.map(career => ({
      rank: career.rank,
      career_id: career.id,
      career_name: career.name,
      cluster_code: career.cluster,
      match_score: career.match,
      profile_version: persistedScores.scoringKeyVersion,
      recommendation_details: career,
    }));
    const dimensionInsert = database.clientQueries.filter(query =>
      query.sql.includes('INSERT INTO talenttrack.assessment_dimension_scores'),
    );
    assert.equal(dimensionInsert.length, 1);
    assert.deepEqual(dimensionInsert[0].values[1], [...ASSESSMENT_FEATURE_ORDER]);
    assert.ok(dimensionInsert[0].values.slice(2).every(value =>
      Array.isArray(value) && value.length === ASSESSMENT_FEATURE_ORDER.length,
    ));
    const careerInsert = database.clientQueries.filter(query =>
      query.sql.includes('INSERT INTO talenttrack.career_recommendations'),
    );
    assert.equal(careerInsert.length, 1);
    assert.deepEqual(JSON.parse(String(careerInsert[0].values[1])), expectedCareers);

    const repeatedSubmission = await fetch(`${baseUrl}/api/student/attempts/${ATTEMPT_ID}/submit`, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({}),
    });
    assert.equal(repeatedSubmission.status, 409);
    assert.deepEqual(await repeatedSubmission.json(), {
      error: 'assessment_processing_admin_retry_required',
    });
    assert.equal(database.attempts.size, 1);
    assert.equal(database.resultInsertCount(), 1);
  });
});
