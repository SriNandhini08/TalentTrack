import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import express from 'express';
import { parse } from 'csv-parse/sync';
import { Pool } from 'pg';
import { AssessmentScoringKeyValidationResult, AssessmentScoringUnavailableError, requireReadyAssessmentScoringKey, validateAssessmentScoringKey } from '../src/lib/assessmentScoringKey';
import { ASSESSMENT_SCORING_KEY_EXPECTATION, scoreAssessmentAnswers } from '../src/lib/assessmentScoring';
import { getRiasecV2QuestionIdentity } from '../src/lib/riasecScoring';
import { Question, TestId } from '../src/types';
import { createAdminApiRouter } from '../src/server/adminRoutes';
import {
  AssessmentContentVersionMismatchError,
  createAssessmentWorkflowRouter,
  processSubmittedAssessment,
} from '../src/server/assessmentRoutes';
import { createCsrfToken, createSessionToken } from '../src/server/security';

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

const rawKey = JSON.parse(
  readFileSync(new URL('../data/scoring-key-v2.json', import.meta.url), 'utf8'),
) as Record<string, unknown>;

function validateKey(
  status: 'draft' | 'provisional' | 'approved',
  options: { incomplete?: boolean } = {},
): AssessmentScoringKeyValidationResult {
  const items = [...rawKey.items as Record<string, unknown>[]];
  if (options.incomplete) {
    items[0] = {
      testId: 'interest',
      questionId: 1,
      category: 'Realistic',
      optionCount: 4,
      status: 'blocked',
      blockedReason: 'Synthetic readiness test fixture.',
    };
  }
  return validateAssessmentScoringKey(
    {
      ...rawKey,
      status,
      review: status === 'approved' ? {
        reviewerRole: 'Synthetic test fixture',
        reviewedAt: '2026-01-01T00:00:00.000Z',
        evidenceRefs: ['synthetic-test-fixture'],
      } : null,
      items,
    },
    questions,
    ASSESSMENT_SCORING_KEY_EXPECTATION,
  );
}

function completeAnswers() {
  const skills = Array.from({ length: 30 }, () => 0);
  const adaptability = Array.from({ length: 30 }, () => 0);
  const softSkills = Array.from({ length: 30 }, () => 0);
  for (const item of rawKey.items as Record<string, unknown>[]) {
    if (item.status === 'scored' && item.testId === 'skills' && item.method === 'correct_option') {
      skills[Number(item.questionId) - 1] = Number(item.correctOptionIndex);
    }
  }
  return {
    interest: Array.from({ length: 30 }, (_, index) => {
      const identity = getRiasecV2QuestionIdentity(index + 1);
      return { questionId: identity.questionId, optionId: identity.optionIds[0] };
    }),
    skills,
    personality: Array.from({ length: 30 }, () => 3),
    adaptability,
    'soft-skills': softSkills,
  };
}

function readyValidation(): AssessmentScoringKeyValidationResult {
  const result = validateKey('approved');
  assert.equal(result.valid, true);
  if (!result.valid) throw new Error('Synthetic key fixture is structurally invalid.');
  assert.equal(result.value.readyForScoring, true);
  return result;
}

interface RetryFixtureOptions {
  status?: 'submitted' | 'scored';
  processingStatus?: 'failed' | 'completed';
  questionBankVersion?: string;
  scoringKeyVersion?: string;
  existingGeneratedReport?: boolean;
  versionMismatchOnProcessorCheck?: boolean;
}

function createRetryFixture(options: RetryFixtureOptions = {}) {
  const validation = readyValidation();
  const scoringKey = requireReadyAssessmentScoringKey(validation);
  const statements: string[] = [];
  const responseRows = questions.map(question => ({
    module_code: question.testId,
    question_id: question.id,
    response_state: 'answered',
    selected_option_index: question.testId === 'interest' || question.testId === 'personality' ? null : 0,
    selected_likert_value: question.testId === 'personality' ? 3 : null,
    question_key: question.testId === 'interest' ? question.questionKey ?? null : null,
    option_key: question.testId === 'interest' ? question.optionIds?.[0] ?? null : null,
  }));
  let attemptStatus = options.status ?? 'submitted';
  let processingStatus: string = options.processingStatus ?? 'failed';
  let resultInsertCount = 0;
  let reportGenerated = false;
  let versionCheckCount = 0;
  const client = {
    async query(sql: string, values: readonly unknown[] = []) {
      statements.push(sql);
      if (sql.includes('SELECT status, processing_status, processing_failure_stage')) {
        return {
          rows: [{
            status: attemptStatus,
            processing_status: processingStatus,
            processing_failure_stage: 'scoring',
            student_user_id: 'student-test',
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('SELECT content.question_bank_version, content.scoring_key_version')) {
        versionCheckCount += 1;
        const processorMismatch = options.versionMismatchOnProcessorCheck && versionCheckCount > 1;
        return {
          rows: [{
            question_bank_version: processorMismatch
              ? 'stale-question-bank'
              : options.questionBankVersion ?? scoringKey.questionBankVersion,
            scoring_key_version: options.scoringKeyVersion ?? scoringKey.keyVersion,
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('SELECT at.student_user_id, u.login_id')) {
        return {
          rows: [{
            student_user_id: 'student-test',
            login_id: 'student-test',
            student_name: 'Student Test',
            education_context: null,
            status: attemptStatus,
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('SELECT module_code, question_id, response_state')) {
        return { rows: responseRows, rowCount: responseRows.length };
      }
      if (sql.includes('SELECT 1 FROM talenttrack.assessment_attempts')) {
        return { rows: [{ exists: 1 }], rowCount: 1 };
      }
      if (sql.includes('SELECT report_id, generation_status FROM talenttrack.student_reports')) {
        const rows = options.existingGeneratedReport
          ? [{ report_id: 'report-test', generation_status: 'generated' }]
          : [];
        return { rows, rowCount: rows.length };
      }
      if (sql.includes('INSERT INTO talenttrack.assessment_results')) resultInsertCount += 1;
      if (sql.includes("SET status = 'scored'")) {
        attemptStatus = 'scored';
        processingStatus = 'completed';
      }
      if (sql.includes("SET processing_status = 'processing'")) processingStatus = 'processing';
      if (sql.includes("SET processing_status = 'failed'")) processingStatus = 'failed';
      if (sql.includes("SET generation_status = 'generated'")) reportGenerated = true;
      if (sql.includes('SET processing_status = $2')) processingStatus = String(values[1]);
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };
  const pool = {
    async query(sql: string, values: readonly unknown[] = []) {
      statements.push(sql);
      if (sql.includes('FROM talenttrack.auth_sessions s')) {
        return {
          rows: [{
            session_id: 'admin-session',
            user_id: 'admin-user',
            login_id: 'srinandhinigovindan@gmail.com',
            role: 'admin',
            must_change_password: false,
            given_name: null,
            family_name: null,
            preferred_name: null,
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('AS student_name') && sql.includes("at.status = 'scored'")) {
        return { rows: [{ student_name: 'Student Test' }], rowCount: 1 };
      }
      if (sql.includes('SELECT result.result_id')) {
        return {
          rows: [{
            result_id: 'result-test',
            student_ref: 'student-test',
            response_set_id: 'attempt-test',
            education_context: null,
            career_recommendation_status: 'insufficient_data',
            career_recommendation_message: null,
            eligible_career_count: 0,
            pathway_recommendations: null,
            scoring_key_status: scoringKey.status,
            scoring_key_version: options.scoringKeyVersion ?? scoringKey.keyVersion,
            question_bank_version: options.questionBankVersion ?? scoringKey.questionBankVersion,
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('UPDATE talenttrack.assessment_attempts')
        && sql.includes("SET processing_status = 'failed'")) {
        processingStatus = 'failed';
      }
      if (sql.includes('UPDATE talenttrack.assessment_attempts')
        && sql.includes('SET processing_status = $2')) {
        processingStatus = String(values[1]);
      }
      return { rows: [], rowCount: 1 };
    },
    async connect() {
      return client;
    },
  } as unknown as Pool;

  return {
    pool,
    statements,
    resultInsertCount: () => resultInsertCount,
    reportGenerated: () => reportGenerated,
    attemptStatus: () => attemptStatus,
    processingStatus: () => processingStatus,
  };
}

async function runAdminRetry(options: RetryFixtureOptions = {}) {
  const fixture = createRetryFixture(options);
  const sessionSecret = 'test-session-secret-long-enough-for-tests';
  const token = createSessionToken();
  const app = express();
  app.use(express.json());
  app.use(createAdminApiRouter(
    fixture.pool,
    { sessionSecret, secureCookies: false },
    async () => {},
    questions,
    readyValidation(),
  ));
  const server = createServer(app);

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const response = await fetch(
      `http://127.0.0.1:${address.port}/api/admin/attempts/attempt-test/processing-retry`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `tt_session=${token}`,
          'X-CSRF-Token': createCsrfToken(token, sessionSecret),
        },
        body: JSON.stringify({}),
      },
    );
    return {
      status: response.status,
      body: await response.json(),
      ...fixture,
    };
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
}

test('draft, provisional, and approved-incomplete keys fail the centralized readiness check', () => {
  for (const validation of [
    validateKey('draft'),
    validateKey('provisional'),
    validateKey('approved', { incomplete: true }),
  ]) {
    assert.equal(validation.valid, true);
    if (!validation.valid) continue;
    assert.equal(validation.value.readyForScoring, false);
    assert.throws(
      () => requireReadyAssessmentScoringKey(validation),
      (error: unknown) => error instanceof AssessmentScoringUnavailableError
        && error.message === 'Assessment scoring is currently unavailable. Please contact an administrator.',
    );
    assert.throws(
      () => scoreAssessmentAnswers(completeAnswers(), questions, validation),
      AssessmentScoringUnavailableError,
    );
  }
});

test('synthetic approved-ready key is accepted and preserves deterministic scoring', () => {
  const validation = readyValidation();
  const key = requireReadyAssessmentScoringKey(validation);
  assert.equal(key.status, 'approved');
  const result = scoreAssessmentAnswers(completeAnswers(), questions, validation);
  assert.equal(Object.keys(result.featureScores).length, 27);
  assert.equal(result.scoringKeyStatus, 'approved');
});

test('persisted processing rejects an unready key before acquiring a database client', async () => {
  const validation = validateKey('draft');
  const statements: string[] = [];
  const client = {
    async query(sql: string) {
      statements.push(sql);
      if (sql.includes('SELECT at.student_user_id')) {
        return {
          rows: [{
            student_user_id: 'student-test',
            login_id: 'student-test',
            student_name: 'Student Test',
            education_context: null,
            status: 'submitted',
          }],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };
  const pool = {
    async connect() {
      return client;
    },
    async query(sql: string) {
      statements.push(sql);
      return { rows: [], rowCount: 1 };
    },
  } as unknown as Pool;

  await assert.rejects(
    processSubmittedAssessment(pool, 'attempt-test', 'admin-test', questions, validation),
    (error: unknown) => error instanceof AssessmentScoringUnavailableError
      && error.message === 'Assessment scoring is currently unavailable. Please contact an administrator.',
  );
  assert.equal(statements.some(sql => sql.includes('INSERT INTO talenttrack.assessment_results')), false);
  assert.equal(statements.some(sql => sql.includes('INSERT INTO talenttrack.career_recommendations')), false);
});

test('admin processing retry rejects an unready key before recording or processing the retry', async () => {
  const validation = validateKey('draft');
  const sessionSecret = 'test-session-secret-long-enough-for-tests';
  const token = createSessionToken();
  const statements: string[] = [];
  const client = {
    async query(sql: string) {
      statements.push(sql);
      if (sql.includes('SELECT status, processing_status')) {
        return {
          rows: [{
            status: 'submitted',
            processing_status: 'failed',
            processing_failure_stage: 'scoring',
            student_user_id: 'student-test',
          }],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };
  const pool = {
    async query(sql: string) {
      if (sql.includes('FROM talenttrack.auth_sessions s')) {
        return {
          rows: [{
            session_id: 'admin-session',
            user_id: 'admin-user',
            login_id: 'srinandhinigovindan@gmail.com',
            role: 'admin',
            must_change_password: false,
            given_name: null,
            family_name: null,
            preferred_name: null,
          }],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 1 };
    },
    async connect() {
      return client;
    },
  } as unknown as Pool;
  const app = express();
  app.use(express.json());
  app.use(createAdminApiRouter(
    pool,
    { sessionSecret, secureCookies: false },
    async () => {},
    questions,
    validation,
  ));
  const server = createServer(app);

  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const response = await fetch(
      `http://127.0.0.1:${address.port}/api/admin/attempts/attempt-test/processing-retry`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `tt_session=${token}`,
          'X-CSRF-Token': createCsrfToken(token, sessionSecret),
        },
        body: JSON.stringify({}),
      },
    );
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      error: 'scoring_unavailable',
      message: 'Assessment scoring is currently unavailable. Please contact an administrator.',
    });
    assert.ok(statements.includes('ROLLBACK'));
    assert.equal(statements.some(sql => sql.includes("'processing_retry'")), false);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
});

test('admin processing retry rejects a stale question-bank version before retry writes', async () => {
  const runtimeKey = requireReadyAssessmentScoringKey(readyValidation());
  const retry = await runAdminRetry({
    questionBankVersion: 'stale-question-bank',
  });

  assert.equal(retry.status, 409);
  assert.deepEqual(retry.body, { error: 'assessment_content_version_mismatch' });
  assert.ok(retry.statements.includes('ROLLBACK'));
  assert.equal(retry.statements.some(sql => sql.includes("'processing_retry'")), false);
  assert.equal(retry.statements.some(sql => sql.includes('audit_events')), false);
  assert.equal(retry.statements.some(sql =>
    sql.includes('INSERT INTO talenttrack.assessment_results')
      || sql.includes('INSERT INTO talenttrack.career_recommendations')
      || sql.includes("SET processing_status = 'processing'"),
  ), false);
  assert.equal(retry.processingStatus(), 'failed');
  assert.equal(retry.resultInsertCount(), 0);
  assert.notEqual(runtimeKey.questionBankVersion, 'stale-question-bank');
});

test('admin processing retry rejects a stale scoring-key version before retry writes', async () => {
  const runtimeKey = requireReadyAssessmentScoringKey(readyValidation());
  const retry = await runAdminRetry({
    scoringKeyVersion: 'stale-scoring-key',
  });

  assert.equal(retry.status, 409);
  assert.deepEqual(retry.body, { error: 'assessment_content_version_mismatch' });
  assert.ok(retry.statements.includes('ROLLBACK'));
  assert.equal(retry.statements.some(sql => sql.includes("'processing_retry'")), false);
  assert.equal(retry.statements.some(sql => sql.includes('audit_events')), false);
  assert.equal(retry.statements.some(sql =>
    sql.includes('INSERT INTO talenttrack.assessment_results')
      || sql.includes('INSERT INTO talenttrack.career_recommendations')
      || sql.includes("SET processing_status = 'processing'"),
  ), false);
  assert.equal(retry.processingStatus(), 'failed');
  assert.equal(retry.resultInsertCount(), 0);
  assert.notEqual(runtimeKey.keyVersion, 'stale-scoring-key');
});

test('admin retry maps a processor version mismatch to generic 409 and persists failure state', async () => {
  const retry = await runAdminRetry({ versionMismatchOnProcessorCheck: true });

  assert.equal(retry.status, 409);
  assert.deepEqual(retry.body, { error: 'assessment_content_version_mismatch' });
  assert.equal(retry.attemptStatus(), 'submitted');
  assert.equal(retry.processingStatus(), 'failed');
  assert.equal(retry.resultInsertCount(), 0);
  assert.equal(retry.reportGenerated(), false);
  assert.equal(retry.statements.some(sql =>
    sql.includes('INSERT INTO talenttrack.career_recommendations')
      || sql.includes("SET processing_status = 'processing'"),
  ), false);
  assert.equal(retry.statements.filter(sql => sql.includes("'processing_retry'")).length, 2);
  assert.equal(retry.statements.filter(sql => sql.includes('audit_events')).length, 1);
  assert.equal(retry.statements.filter(sql => sql === 'COMMIT').length, 1);
  assert.ok(retry.statements.includes('ROLLBACK'));
});

test('central processing rejects mismatched pinned versions and persists a failed state', async () => {
  const fixture = createRetryFixture({ scoringKeyVersion: 'stale-scoring-key' });

  await assert.rejects(
    processSubmittedAssessment(
      fixture.pool,
      'attempt-test',
      'admin-test',
      questions,
      readyValidation(),
    ),
    (error: unknown) => error instanceof AssessmentContentVersionMismatchError
      && error.code === 'assessment_content_version_mismatch',
  );
  assert.ok(fixture.statements.includes('ROLLBACK'));
  assert.equal(fixture.statements.some(sql => sql.includes("SET processing_status = 'processing'")), false);
  assert.equal(fixture.resultInsertCount(), 0);
  assert.equal(fixture.attemptStatus(), 'submitted');
  assert.equal(fixture.processingStatus(), 'failed');
});

test('matching-version admin retry scores and generates the existing report', async () => {
  const retry = await runAdminRetry();

  assert.equal(retry.status, 200);
  assert.ok(typeof retry.body === 'object' && retry.body !== null);
  const body = retry.body as { processingStatus?: string; report?: { status?: string } };
  assert.equal(body.processingStatus, 'completed');
  assert.equal(body.report?.status, 'generated');
  assert.equal(retry.attemptStatus(), 'scored');
  assert.equal(retry.processingStatus(), 'completed');
  assert.equal(retry.resultInsertCount(), 1);
  assert.equal(retry.reportGenerated(), true);
  assert.ok(retry.statements.some(sql => sql.includes("'processing_retry'")));
  assert.ok(retry.statements.some(sql => sql.includes('audit_events')));
});

test('stale versions do not block access to an already-scored report or trigger rescoring', async () => {
  const retry = await runAdminRetry({
    status: 'scored',
    processingStatus: 'failed',
    questionBankVersion: 'stale-question-bank',
    scoringKeyVersion: 'stale-scoring-key',
    existingGeneratedReport: true,
  });

  assert.equal(retry.status, 200);
  assert.ok(typeof retry.body === 'object' && retry.body !== null);
  const body = retry.body as { processingStatus?: string; report?: { status?: string } };
  assert.equal(body.processingStatus, 'completed');
  assert.equal(body.report?.status, 'generated');
  assert.equal(retry.resultInsertCount(), 0);
  assert.equal(retry.statements.some(sql =>
    sql.includes('SELECT content.question_bank_version, content.scoring_key_version'),
  ), false);
});

test('student submission maps a processor version mismatch to generic 409 without scoring', async () => {
  const validation = readyValidation();
  const scoringKey = requireReadyAssessmentScoringKey(validation);
  const sessionSecret = 'test-session-secret-long-enough-for-tests';
  const token = createSessionToken();
  const statements: string[] = [];
  let versionCheckCount = 0;
  let attemptStatus = 'submitted';
  let processingStatus = 'pending';
  let resultInsertCount = 0;
  const clients = [0, 1].map(() => ({
    async query(sql: string) {
      statements.push(sql);
      if (sql.includes('SELECT student_user_id, status, active_session_id, processing_status')) {
        return {
          rows: [{
            student_user_id: 'student-test',
            status: attemptStatus,
            active_session_id: null,
            processing_status: processingStatus,
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('SELECT at.student_user_id, u.login_id')) {
        return {
          rows: [{
            student_user_id: 'student-test',
            login_id: 'student-test',
            student_name: 'Student Test',
            education_context: null,
            status: attemptStatus,
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('SELECT content.question_bank_version, content.scoring_key_version')) {
        versionCheckCount += 1;
        return {
          rows: [{
            question_bank_version: versionCheckCount > 1
              ? 'stale-question-bank'
              : scoringKey.questionBankVersion,
            scoring_key_version: scoringKey.keyVersion,
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('INSERT INTO talenttrack.assessment_results')) resultInsertCount += 1;
      if (sql.includes("SET processing_status = 'processing'")) processingStatus = 'processing';
      return { rows: [], rowCount: 1 };
    },
    release() {},
  }));
  let connectCount = 0;
  const pool = {
    async query(sql: string) {
      statements.push(sql);
      if (sql.includes('FROM talenttrack.auth_sessions s')) {
        return {
          rows: [{
            session_id: 'student-session',
            user_id: 'student-test',
            login_id: 'student',
            role: 'student',
            must_change_password: false,
            given_name: 'Student',
            family_name: 'Test',
            preferred_name: null,
          }],
          rowCount: 1,
        };
      }
      if (sql.includes("SET processing_status = 'failed'")) processingStatus = 'failed';
      return { rows: [], rowCount: 1 };
    },
    async connect() {
      const client = clients[connectCount];
      connectCount += 1;
      if (!client) throw new Error('Unexpected database connection request.');
      return client;
    },
  } as unknown as Pool;
  const app = express();
  app.use(express.json());
  app.use(createAssessmentWorkflowRouter(
    pool,
    { sessionSecret, secureCookies: false },
    questions,
    validation,
  ));
  const server = createServer(app);

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const response = await fetch(
      `http://127.0.0.1:${address.port}/api/student/attempts/attempt-test/submit`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `tt_session=${token}`,
          'X-CSRF-Token': createCsrfToken(token, sessionSecret),
        },
        body: JSON.stringify({}),
      },
    );

    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { error: 'assessment_content_version_mismatch' });
    assert.equal(attemptStatus, 'submitted');
    assert.equal(processingStatus, 'failed');
    assert.equal(resultInsertCount, 0);
    assert.equal(statements.some(sql =>
      sql.includes('INSERT INTO talenttrack.career_recommendations')
        || sql.includes("SET processing_status = 'processing'"),
    ), false);
    assert.equal(statements.filter(sql => sql === 'COMMIT').length, 1);
    assert.ok(statements.includes('ROLLBACK'));
    assert.ok(statements.some(sql => sql.includes("'processing_failed'")));
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
});
