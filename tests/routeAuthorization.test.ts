import assert from 'node:assert/strict';
import { createServer, Server } from 'node:http';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import express from 'express';
import { parse } from 'csv-parse/sync';
import { Pool } from 'pg';
import { ASSESSMENT_SCORING_KEY_EXPECTATION } from '../src/lib/assessmentScoring';
import { validateAssessmentScoringKey } from '../src/lib/assessmentScoringKey';
import { getRiasecV2QuestionIdentity } from '../src/lib/riasecScoring';
import { Question, TestId } from '../src/types';
import { createAdminApiRouter } from '../src/server/adminRoutes';
import { createAssessmentWorkflowRouter } from '../src/server/assessmentRoutes';
import { createCsrfToken, createSessionToken, AuthConfig, AppRole } from '../src/server/security';

const SESSION_SECRET = 'synthetic-route-test-session-secret-2026';
const authConfig: AuthConfig = { sessionSecret: SESSION_SECRET, secureCookies: false };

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
if (!scoringKeyValidation.valid) throw new Error('Synthetic scoring key validation failed.');
const scoringKey = scoringKeyValidation.value.key;

interface UserFixture {
  id: string;
  loginId: string;
  role: AppRole;
  sessionId: string;
  mustChangePassword?: boolean;
}

interface MockPoolFixture {
  user: UserFixture;
  attemptOwners?: Map<string, string>;
  reportOwners?: Map<string, string>;
}

interface TestServer {
  baseUrl: string;
  close: () => Promise<void>;
  connectCount: () => number;
  poolQueries: { sql: string; values: readonly unknown[] }[];
  clientQueries: { sql: string; values: readonly unknown[] }[];
}

function createMockPool(fixture: MockPoolFixture) {
  const poolQueries: { sql: string; values: readonly unknown[] }[] = [];
  const clientQueries: { sql: string; values: readonly unknown[] }[] = [];
  let connectionCount = 0;

  const userById = new Map<string, UserFixture>([
    [fixture.user.id, fixture.user],
    [STUDENT_B.id, STUDENT_B],
  ]);
  const reportBytes = Buffer.from('%PDF-1.4 synthetic report');

  const client = {
    async query(sql: string, values: readonly unknown[] = []) {
      clientQueries.push({ sql, values });
      if (sql.includes('JOIN talenttrack.assessment_content_versions content')) {
        return {
          rows: [{
            question_bank_version: scoringKey.questionBankVersion,
            scoring_key_version: scoringKey.keyVersion,
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('SELECT active_session_id FROM talenttrack.assessment_attempts')) {
        const attemptId = String(values[0]);
        const userId = String(values[1]);
        const ownerId = fixture.attemptOwners?.get(attemptId);
        const hasOwnerFilter = /student_user_id\s*=\s*\$2/i.test(sql);
        if (ownerId && (!hasOwnerFilter || ownerId === userId)) {
          const owner = userById.get(ownerId);
          return {
            rows: [{ active_session_id: owner?.sessionId ?? null }],
            rowCount: 1,
          };
        }
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('SELECT status FROM talenttrack.assessment_attempt_modules')) {
        return { rows: [{ status: 'in_progress' }], rowCount: 1 };
      }
      if (sql.includes('current_module.status AS module_status')) {
        return {
          rows: [{
            module_status: 'in_progress',
            previous_module_status: null,
            response_revision: null,
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('SELECT revision FROM talenttrack.assessment_responses')) {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('WITH answer_input AS')) {
        return { rows: [{ revision: 1 }], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO talenttrack.assessment_responses')) {
        return { rows: [{ revision: 1 }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };

  const pool = {
    async query(sql: string, values: readonly unknown[] = []) {
      poolQueries.push({ sql, values });
      if (sql.includes('FROM talenttrack.auth_sessions s')) {
        return {
          rows: [{
            session_id: fixture.user.sessionId,
            user_id: fixture.user.id,
            login_id: fixture.user.loginId,
            role: fixture.user.role,
            must_change_password: fixture.user.mustChangePassword ?? false,
            given_name: fixture.user.role === 'student' ? 'Ari' : null,
            family_name: fixture.user.role === 'student' ? 'Example' : null,
            preferred_name: null,
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM talenttrack.assessment_attempts')
        && sql.includes('ORDER BY started_at DESC LIMIT 1')) {
        const userId = String(values[0]);
        const hasOwnerFilter = /WHERE\s+student_user_id\s*=\s*\$1/i.test(sql);
        const matchingAttempt = [...(fixture.attemptOwners ?? new Map())]
          .find(([, ownerId]) => !hasOwnerFilter || ownerId === userId);
        if (!matchingAttempt) return { rows: [], rowCount: 0 };
        return {
          rows: [{
            attempt_id: matchingAttempt[0],
            attempt_number: 1,
            status: 'submitted',
            education_context: null,
            started_at: new Date('2026-01-01T00:00:00.000Z'),
            submitted_at: new Date('2026-01-01T01:00:00.000Z'),
            active_session_id: null,
          }],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM talenttrack.student_reports report')) {
        const attemptId = String(values[0]);
        const userId = String(values[1]);
        const ownerId = fixture.reportOwners?.get(attemptId);
        const hasOwnerFilter = /at\.student_user_id\s*=\s*\$2/i.test(sql);
        if (ownerId && (!hasOwnerFilter || ownerId === userId)) {
          return {
            rows: [{ file_name: 'synthetic-report.pdf', pdf_bytes: reportBytes }],
            rowCount: 1,
          };
        }
        return { rows: [], rowCount: 0 };
      }
      return { rows: [], rowCount: 0 };
    },
    async connect() {
      connectionCount += 1;
      return client;
    },
  };

  return {
    pool: pool as unknown as Pool,
    poolQueries,
    clientQueries,
    connectCount: () => connectionCount,
  };
}

async function startTestServer(fixture: MockPoolFixture): Promise<TestServer> {
  const mock = createMockPool(fixture);
  const app = express();
  app.use(express.json());
  app.use(createAdminApiRouter(mock.pool, authConfig, async () => {}, questions, scoringKeyValidation));
  app.use(createAssessmentWorkflowRouter(mock.pool, authConfig, questions, scoringKeyValidation));
  const server = createServer(app);

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () => new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    }),
    connectCount: mock.connectCount,
    poolQueries: mock.poolQueries,
    clientQueries: mock.clientQueries,
  };
}

async function withTestServer(
  fixture: MockPoolFixture,
  run: (server: TestServer) => Promise<void>,
): Promise<void> {
  const server = await startTestServer(fixture);
  try {
    await run(server);
  } finally {
    await server.close();
  }
}

function requestHeaders(token: string, csrfToken?: string): HeadersInit {
  const headers: Record<string, string> = {
    Cookie: `tt_session=${token}`,
    'Content-Type': 'application/json',
  };
  if (csrfToken !== undefined) headers['X-CSRF-Token'] = csrfToken;
  return headers;
}

const STUDENT_A: UserFixture = {
  id: '10000000-0000-4000-8000-000000000001',
  loginId: 'student.alpha',
  role: 'student',
  sessionId: '20000000-0000-4000-8000-000000000001',
};
const STUDENT_B: UserFixture = {
  id: '10000000-0000-4000-8000-000000000002',
  loginId: 'student.bravo',
  role: 'student',
  sessionId: '20000000-0000-4000-8000-000000000002',
};
const ADMIN: UserFixture = {
  id: '10000000-0000-4000-8000-000000000003',
  loginId: 'srinandhinigovindan@gmail.com',
  role: 'admin',
  sessionId: '20000000-0000-4000-8000-000000000003',
};

const ATTEMPT_A = '30000000-0000-4000-8000-000000000001';
const ATTEMPT_B = '30000000-0000-4000-8000-000000000002';

test('admin endpoints reject unauthenticated and student sessions but allow an admin', async () => {
  const token = createSessionToken();
  await withTestServer({ user: STUDENT_A }, async server => {
    const unauthenticated = await fetch(`${server.baseUrl}/api/admin/whoami`);
    assert.equal(unauthenticated.status, 401);

    const studentResponse = await fetch(`${server.baseUrl}/api/admin/whoami`, {
      headers: { Cookie: `tt_session=${token}` },
    });
    assert.equal(studentResponse.status, 403);
    assert.deepEqual(await studentResponse.json(), { error: 'forbidden' });
  });

  await withTestServer({ user: ADMIN }, async server => {
    const response = await fetch(`${server.baseUrl}/api/admin/whoami`, {
      headers: { Cookie: `tt_session=${token}` },
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      id: ADMIN.id,
      loginId: ADMIN.loginId,
      name: ADMIN.loginId,
      role: 'admin',
    });
  });
});

test('must-change-password sessions cannot access protected student or admin endpoints', async () => {
  const studentToken = createSessionToken();
  const studentCsrf = createCsrfToken(studentToken, SESSION_SECRET);
  await withTestServer({
    user: { ...STUDENT_A, mustChangePassword: true },
  }, async server => {
    const currentAttempt = await fetch(`${server.baseUrl}/api/student/attempts/current`, {
      headers: { Cookie: `tt_session=${studentToken}` },
    });
    assert.equal(currentAttempt.status, 403);
    assert.deepEqual(await currentAttempt.json(), { error: 'password_change_required' });

    const startAttempt = await fetch(`${server.baseUrl}/api/student/attempts/start`, {
      method: 'POST',
      headers: requestHeaders(studentToken, studentCsrf),
      body: JSON.stringify({}),
    });
    assert.equal(startAttempt.status, 403);
    assert.deepEqual(await startAttempt.json(), { error: 'password_change_required' });
    assert.equal(server.connectCount(), 0);
    assert.equal(server.poolQueries.filter(query =>
      query.sql.includes('FROM talenttrack.assessment_attempts'),
    ).length, 0);
  });

  const adminToken = createSessionToken();
  const adminCsrf = createCsrfToken(adminToken, SESSION_SECRET);
  await withTestServer({
    user: { ...ADMIN, mustChangePassword: true },
  }, async server => {
    const identity = await fetch(`${server.baseUrl}/api/admin/whoami`, {
      headers: { Cookie: `tt_session=${adminToken}` },
    });
    assert.equal(identity.status, 403);
    assert.deepEqual(await identity.json(), { error: 'password_change_required' });

    const createStudent = await fetch(`${server.baseUrl}/api/admin/students`, {
      method: 'POST',
      headers: requestHeaders(adminToken, adminCsrf),
      body: JSON.stringify({ studentId: 'synthetic', studentName: 'Synthetic Student' }),
    });
    assert.equal(createStudent.status, 403);
    assert.deepEqual(await createStudent.json(), { error: 'password_change_required' });
    assert.equal(server.connectCount(), 0);
  });
});

test('admin write endpoints reject missing and invalid CSRF tokens', async () => {
  const token = createSessionToken();
  await withTestServer({ user: ADMIN }, async server => {
    for (const csrfToken of [undefined, 'not-a-valid-csrf-token']) {
      const response = await fetch(`${server.baseUrl}/api/admin/students`, {
        method: 'POST',
        headers: requestHeaders(token, csrfToken),
        body: JSON.stringify({ studentId: 'student.synthetic', studentName: 'Synthetic Student' }),
      });
      assert.equal(response.status, 403);
      assert.deepEqual(await response.json(), { error: 'csrf_validation_failed' });
    }
    assert.equal(server.connectCount(), 0);
  });
});

test('student write endpoints reject missing and invalid CSRF tokens', async () => {
  const token = createSessionToken();
  await withTestServer({ user: STUDENT_A }, async server => {
    for (const csrfToken of [undefined, 'not-a-valid-csrf-token']) {
      const response = await fetch(
        `${server.baseUrl}/api/student/attempts/${ATTEMPT_A}/modules/interest/responses/1`,
        {
          method: 'PUT',
          headers: requestHeaders(token, csrfToken),
          body: JSON.stringify({ expectedRevision: 0, requestId: ATTEMPT_B, optionIndex: 0 }),
        },
      );
      assert.equal(response.status, 403);
      assert.deepEqual(await response.json(), { error: 'csrf_validation_failed' });
    }
    assert.equal(server.connectCount(), 0);
  });
});

test('a student cannot read another student\'s current attempt or report', async () => {
  const token = createSessionToken();
  await withTestServer({
    user: STUDENT_A,
    attemptOwners: new Map([[ATTEMPT_B, STUDENT_B.id]]),
    reportOwners: new Map([[ATTEMPT_B, STUDENT_B.id], [ATTEMPT_A, STUDENT_A.id]]),
  }, async server => {
    const currentResponse = await fetch(`${server.baseUrl}/api/student/attempts/current`, {
      headers: { Cookie: `tt_session=${token}` },
    });
    assert.equal(currentResponse.status, 200);
    assert.equal((await currentResponse.json()).attempt, null);
    const currentQuery = server.poolQueries.find(query =>
      query.sql.includes('ORDER BY started_at DESC LIMIT 1'),
    );
    assert.ok(currentQuery);
    assert.match(currentQuery.sql, /WHERE student_user_id = \$1/);
    assert.equal(currentQuery.values[0], STUDENT_A.id);

    const otherStudentReport = await fetch(
      `${server.baseUrl}/api/student/attempts/${ATTEMPT_B}/report.pdf`,
      { headers: { Cookie: `tt_session=${token}` } },
    );
    assert.equal(otherStudentReport.status, 403);
    assert.deepEqual(await otherStudentReport.json(), { error: 'student_report_access_denied' });

    const reportQuery = server.poolQueries.find(query =>
      query.sql.includes('FROM talenttrack.student_reports report'),
    );
  });
});

test('a student cannot modify another student\'s attempt, but can save their own response', async () => {
  const token = createSessionToken();
  const csrfToken = createCsrfToken(token, SESSION_SECRET);
  await withTestServer({
    user: STUDENT_A,
    attemptOwners: new Map([[ATTEMPT_A, STUDENT_A.id], [ATTEMPT_B, STUDENT_B.id]]),
  }, async server => {
    const saveResponse = (attemptId: string, requestId: string) => fetch(
      `${server.baseUrl}/api/student/attempts/${attemptId}/modules/interest/responses/1`,
      {
        method: 'PUT',
        headers: requestHeaders(token, csrfToken),
        body: JSON.stringify({ expectedRevision: 0, requestId, optionIndex: 0 }),
      },
    );

    const otherStudentAttempt = await saveResponse(ATTEMPT_B, '40000000-0000-4000-8000-000000000002');
    assert.ok(otherStudentAttempt.status === 403 || otherStudentAttempt.status === 404);
    assert.equal(server.clientQueries.some(query =>
      query.sql.includes('INSERT INTO talenttrack.assessment_responses'),
    ), false);
    const ownerCheck = server.clientQueries.find(query =>
      query.sql.includes('SELECT active_session_id FROM talenttrack.assessment_attempts'),
    );
    assert.ok(ownerCheck);
    assert.match(ownerCheck.sql, /student_user_id = \$2/);
    assert.equal(ownerCheck.values[1], STUDENT_A.id);

    const ownAttempt = await saveResponse(ATTEMPT_A, '40000000-0000-4000-8000-000000000001');
    assert.equal(ownAttempt.status, 200);
    assert.deepEqual(await ownAttempt.json(), { revision: 1 });
    assert.equal(server.clientQueries.some(query =>
      query.sql.includes('INSERT INTO talenttrack.assessment_responses'),
    ), true);
  });
});
