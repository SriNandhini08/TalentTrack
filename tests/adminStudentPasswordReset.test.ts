import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import express from 'express';
import { Pool, PoolClient } from 'pg';
import { apiService } from '../src/services/apiService';
import {
  initialResetStudentPasswordDialogState,
  resetStudentPasswordDialogReducer,
} from '../src/admin/resetStudentPasswordDialog';
import { StudentOperationalRecord } from '../src/admin/types';
import { createAdminApiRouter } from '../src/server/adminRoutes';
import {
  AuthConfig,
  createCsrfToken,
  createSessionToken,
  verifyPassword,
} from '../src/server/security';
import { Question } from '../src/types';

const SESSION_SECRET = 'synthetic-password-reset-test-secret';
const authConfig: AuthConfig = { sessionSecret: SESSION_SECRET, secureCookies: false };
const ADMIN = {
  id: '10000000-0000-4000-8000-000000000003',
  loginId: 'srinandhinigovindan@gmail.com',
  sessionId: '20000000-0000-4000-8000-000000000003',
};
const STUDENT_ID = 'student.synthetic';

interface ResetFixture {
  sessionRole?: 'admin' | 'student';
  targetRole?: 'admin' | 'student';
  targetStatus?: 'active' | 'disabled';
  failAt?: 'audit' | 'commit' | 'rollback';
  failRollback?: boolean;
}

interface ResetTestServer {
  baseUrl: string;
  close: () => Promise<void>;
  connectCount: () => number;
  clientQueries: Array<{ sql: string; values: readonly unknown[] }>;
  committedPasswordHash: string | null;
  revokedUserId: string | null;
  auditDetails: Record<string, unknown> | null;
  targetStatus: 'active' | 'disabled';
  clientDiscarded: boolean;
}

async function startResetTestServer(fixture: ResetFixture = {}): Promise<ResetTestServer> {
  const sessionRole = fixture.sessionRole ?? 'admin';
  const targetRole = fixture.targetRole ?? 'student';
  const clientQueries: Array<{ sql: string; values: readonly unknown[] }> = [];
  let connectionCount = 0;
  let transactionPasswordHash: string | null = null;
  let committedPasswordHash: string | null = null;
  let revokedUserId: string | null = null;
  let auditDetails: Record<string, unknown> | null = null;
  const targetStatus = fixture.targetStatus ?? 'active';
  let clientDiscarded = false;
  let transactionStarted = false;

  const client = {
    async query(sql: string, values: readonly unknown[] = []) {
      clientQueries.push({ sql, values });
      if (sql === 'BEGIN') {
        transactionStarted = true;
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('UPDATE talenttrack.app_users')) {
        if (targetRole !== 'student' || values[0] !== STUDENT_ID.toUpperCase()) {
          return { rows: [], rowCount: 0 };
        }
        transactionPasswordHash = String(values[1]);
        return { rows: [{ user_id: '10000000-0000-4000-8000-000000000001' }], rowCount: 1 };
      }
      if (sql.includes('UPDATE talenttrack.auth_sessions')) {
        revokedUserId = String(values[0]);
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO talenttrack.admin_audit_events')) {
        if (fixture.failAt === 'audit') throw new Error('synthetic audit failure');
        auditDetails = JSON.parse(String(values[5])) as Record<string, unknown>;
        return { rows: [], rowCount: 1 };
      }
      if (sql === 'COMMIT') {
        if (fixture.failAt === 'commit') throw new Error('synthetic commit failure');
        committedPasswordHash = transactionPasswordHash;
        transactionStarted = false;
        return { rows: [], rowCount: 0 };
      }
      if (sql === 'ROLLBACK') {
        if (fixture.failAt === 'rollback' || fixture.failRollback) throw new Error('synthetic rollback failure');
        transactionStarted = false;
        transactionPasswordHash = null;
        revokedUserId = null;
        auditDetails = null;
        return { rows: [], rowCount: 0 };
      }
      return { rows: [], rowCount: 0 };
    },
    release(error?: Error | boolean) {
      clientDiscarded = Boolean(error);
      if (transactionStarted) transactionStarted = false;
    },
  };

  const pool = {
    async query(sql: string) {
      if (sql.includes('FROM talenttrack.auth_sessions s')) {
        return {
          rows: [{
            session_id: sessionRole === 'admin' ? ADMIN.sessionId : '20000000-0000-4000-8000-000000000001',
            user_id: sessionRole === 'admin' ? ADMIN.id : '10000000-0000-4000-8000-000000000001',
            login_id: sessionRole === 'admin' ? ADMIN.loginId : STUDENT_ID,
            role: sessionRole,
            must_change_password: false,
            given_name: null,
            family_name: null,
            preferred_name: null,
          }],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    },
    async connect() {
      connectionCount += 1;
      return client;
    },
  };

  const app = express();
  app.use(express.json());
  app.use(createAdminApiRouter(
    pool as unknown as Pool,
    authConfig,
    async () => {},
    [] as Question[],
    { valid: false, issues: [] },
  ));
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
    connectCount: () => connectionCount,
    clientQueries,
    get committedPasswordHash() { return committedPasswordHash; },
    get revokedUserId() { return revokedUserId; },
    get auditDetails() { return auditDetails; },
    get targetStatus() { return targetStatus; },
    get clientDiscarded() { return clientDiscarded; },
  };
}

async function withResetTestServer(
  fixture: ResetFixture,
  run: (server: ResetTestServer) => Promise<void>,
): Promise<void> {
  const server = await startResetTestServer(fixture);
  try {
    await run(server);
  } finally {
    await server.close();
  }
}

function requestHeaders(token: string, csrf = true): HeadersInit {
  return {
    Cookie: `tt_session=${token}`,
    'Content-Type': 'application/json',
    ...(csrf ? { 'X-CSRF-Token': createCsrfToken(token, SESSION_SECRET) } : {}),
  };
}

test('student password reset requires admin authorization and CSRF before connecting', async () => {
  const adminToken = createSessionToken();
  await withResetTestServer({}, async server => {
    const unauthenticated = await fetch(`${server.baseUrl}/api/admin/students/${STUDENT_ID}/reset-password`, {
      method: 'POST',
    });
    assert.equal(unauthenticated.status, 401);

    const missingCsrf = await fetch(`${server.baseUrl}/api/admin/students/${STUDENT_ID}/reset-password`, {
      method: 'POST',
      headers: requestHeaders(adminToken, false),
    });
    assert.equal(missingCsrf.status, 403);
    assert.equal(server.connectCount(), 0);
  });

  const studentToken = createSessionToken();
  await withResetTestServer({ sessionRole: 'student' }, async server => {
    const forbidden = await fetch(`${server.baseUrl}/api/admin/students/${STUDENT_ID}/reset-password`, {
      method: 'POST',
      headers: requestHeaders(studentToken),
    });
    assert.equal(forbidden.status, 403);
    assert.equal(server.connectCount(), 0);
  });
});

test('successful reset returns a no-store credential only after commit and stores only its Argon2id hash', async () => {
  await withResetTestServer({ targetStatus: 'disabled' }, async server => {
    const token = createSessionToken();
    const response = await fetch(`${server.baseUrl}/api/admin/students/${STUDENT_ID}/reset-password`, {
      method: 'POST',
      headers: requestHeaders(token),
    });

    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const payload = await response.json() as { temporaryPassword: string };
    const temporaryPassword = payload.temporaryPassword;
    assert.ok(/^[A-Za-z0-9_-]{32}$/.test(temporaryPassword));
    assert.ok(server.committedPasswordHash);
    const storedHash = server.committedPasswordHash;
    assert.ok(storedHash);
    assert.ok(storedHash !== temporaryPassword);
    assert.ok(storedHash.startsWith('$argon2id$'));
    assert.ok(await verifyPassword(storedHash, temporaryPassword));
    assert.ok(server.clientQueries.some(query =>
      query.sql.includes('must_change_password = TRUE')
      && query.sql.includes('failed_login_count = 0')
      && query.sql.includes('failed_login_window_started_at = NULL')
      && query.sql.includes('locked_until = NULL')
      && query.sql.includes("role = 'student'")
      && !query.sql.includes('account_status ='),
    ));
    assert.ok(server.clientQueries.some(query =>
      query.sql.includes('UPDATE talenttrack.auth_sessions')
      && query.sql.includes('revoked_at IS NULL'),
    ));
    assert.equal(server.revokedUserId, '10000000-0000-4000-8000-000000000001');
    assert.deepEqual(server.auditDetails, { studentId: STUDENT_ID.toUpperCase() });
    assert.ok(server.clientQueries.some(query => query.sql === 'COMMIT'));
    assert.equal(server.targetStatus, 'disabled');
  });
});

test('reset cannot target an administrator account', async () => {
  await withResetTestServer({ targetRole: 'admin' }, async server => {
    const token = createSessionToken();
    const response = await fetch(`${server.baseUrl}/api/admin/students/${STUDENT_ID}/reset-password`, {
      method: 'POST',
      headers: requestHeaders(token),
    });

    assert.equal(response.status, 404);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.ok(server.clientQueries.some(query => query.sql === 'ROLLBACK'));
    assert.equal(server.clientQueries.some(query => query.sql === 'COMMIT'), false);
    assert.equal(server.committedPasswordHash, null);
  });
});

test('reset transaction rolls back on audit failure and never returns the uncommitted password', async () => {
  await withResetTestServer({ failAt: 'audit' }, async server => {
    const token = createSessionToken();
    const response = await fetch(`${server.baseUrl}/api/admin/students/${STUDENT_ID}/reset-password`, {
      method: 'POST',
      headers: requestHeaders(token),
    });

    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: 'database_unavailable' });
    assert.equal(server.clientQueries.some(query => query.sql === 'ROLLBACK'), true);
    assert.equal(server.clientQueries.some(query => query.sql === 'COMMIT'), false);
    assert.equal(server.committedPasswordHash, null);
  });
});

test('reset discards a pooled client when rollback fails', async () => {
  await withResetTestServer({ failAt: 'audit', failRollback: true }, async server => {
    const token = createSessionToken();
    const response = await fetch(`${server.baseUrl}/api/admin/students/${STUDENT_ID}/reset-password`, {
      method: 'POST',
      headers: requestHeaders(token),
    });

    assert.equal(response.status, 503);
    assert.equal(server.clientQueries.some(query => query.sql === 'ROLLBACK'), true);
    assert.equal(server.clientDiscarded, true);
  });
});

test('reset dialog shows the returned password once and clears it when closed', () => {
  const target: StudentOperationalRecord = {
    studentId: STUDENT_ID,
    studentName: 'Synthetic Student',
    accountCreatedAt: '',
    accountStatus: 'Active',
    lastLoginAt: null,
    loginHistory: [],
    assessmentStatus: 'Not started',
    firstStartedAt: null,
    lastActivityAt: null,
    submissionAt: null,
    totalTimeTakenMinutes: null,
    attemptsAllowed: 1,
    attemptsUsed: 0,
    currentAttemptId: null,
    currentAttemptStatus: 'Not started',
    reportStatus: 'Not generated',
    modules: [],
    journeyTimeline: [],
    attemptAuthorizations: [],
  };
  const state = resetStudentPasswordDialogReducer(initialResetStudentPasswordDialogState, {
    type: 'open',
    target,
  });
  const submitted = resetStudentPasswordDialogReducer(state, { type: 'submitting' });
  const issued = resetStudentPasswordDialogReducer(submitted, {
    type: 'succeeded',
    temporaryPassword: 'synthetic-one-time-password',
  });

  assert.ok(issued.temporaryPassword === 'synthetic-one-time-password');
  assert.equal(issued.isSubmitting, false);
  const closed = resetStudentPasswordDialogReducer(issued, { type: 'close' });
  assert.deepEqual(closed, initialResetStudentPasswordDialogState);
});

test('reset API sends no password and accepts the one-time response', async () => {
  const originalFetch = globalThis.fetch;
  let requestBody: BodyInit | null | undefined;
  globalThis.fetch = async (_input, init) => {
    requestBody = init?.body;
    return new Response(JSON.stringify({ temporaryPassword: 'synthetic-one-time-password' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const temporaryPassword = await apiService.resetStudentPassword(STUDENT_ID);
    assert.equal(requestBody, undefined);
    assert.ok(temporaryPassword === 'synthetic-one-time-password');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
