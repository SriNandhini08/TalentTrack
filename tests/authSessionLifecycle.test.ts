import assert from 'node:assert/strict';
import { createServer } from 'node:http';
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
import { createAuthRouter } from '../src/server/authRoutes';
import { recordDiagnosticEvent } from '../src/server/diagnostics';
import {
  AppRole,
  AuthConfig,
  createCsrfToken,
  createSessionToken,
  digestSessionToken,
  hashPassword,
  isValidCsrfToken,
} from '../src/server/security';

const SESSION_SECRET = 'synthetic-auth-lifecycle-session-secret';
const AUTH_CONFIG: AuthConfig = { sessionSecret: SESSION_SECRET, secureCookies: true };
const TEST_PASSWORD = 'Synthetic-current-password-2026';
const TEST_PASSWORD_HASH = hashPassword(TEST_PASSWORD);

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

interface UserRecord {
  id: string;
  loginId: string;
  role: AppRole;
  accountStatus: 'active' | 'disabled' | 'locked';
  passwordHash: string | null;
  lockedUntil?: Date | null;
  failedLoginCount?: number;
  failedLoginWindowStartedAt?: Date | null;
  mustChangePassword: boolean;
  givenName: string | null;
  familyName: string | null;
  preferredName: string | null;
}

interface SessionRecord {
  id: string;
  userId: string;
  tokenDigest: string;
  expiresAt: Date;
  revoked: boolean;
}

interface AuthDatabase {
  pool: Pool;
  users: UserRecord[];
  sessions: SessionRecord[];
  poolQueries: { sql: string; values: readonly unknown[] }[];
  clientQueries: { sql: string; values: readonly unknown[] }[];
}

interface AuthDatabaseOptions {
  postVerificationStateChanged?: boolean;
  diagnosticWriteFails?: boolean;
}

const ADMIN: UserRecord = {
  id: '51000000-0000-4000-8000-000000000001',
  loginId: 'srinandhinigovindan@gmail.com',
  role: 'admin',
  accountStatus: 'active',
  passwordHash: '',
  mustChangePassword: false,
  givenName: null,
  familyName: null,
  preferredName: null,
};
const STUDENT_A: UserRecord = {
  id: '51000000-0000-4000-8000-000000000002',
  loginId: 'student.alpha',
  role: 'student',
  accountStatus: 'active',
  passwordHash: '',
  mustChangePassword: true,
  givenName: 'Ari',
  familyName: 'Example',
  preferredName: 'Ari',
};
const STUDENT_B: UserRecord = {
  id: '51000000-0000-4000-8000-000000000003',
  loginId: 'student.bravo',
  role: 'student',
  accountStatus: 'active',
  passwordHash: '',
  mustChangePassword: false,
  givenName: 'Bea',
  familyName: 'Example',
  preferredName: null,
};

function sessionRecord(user: UserRecord, token: string, id: string): SessionRecord {
  return {
    id,
    userId: user.id,
    tokenDigest: digestSessionToken(token).toString('hex'),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    revoked: false,
  };
}

function createAuthDatabase(
  users: UserRecord[],
  sessions: SessionRecord[] = [],
  options: AuthDatabaseOptions = {},
): AuthDatabase {
  const poolQueries: { sql: string; values: readonly unknown[] }[] = [];
  const clientQueries: { sql: string; values: readonly unknown[] }[] = [];
  const copyOfUsers = users.map(user => ({ ...user }));
  const storedSessions = sessions.map(session => ({ ...session }));

  const client = {
    async query(sql: string, values: readonly unknown[] = []) {
      clientQueries.push({ sql, values });
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('UPDATE talenttrack.app_users') && sql.includes('failed_login_count = 0')) {
        if (options.postVerificationStateChanged) return { rows: [], rowCount: 0 };
        const user = copyOfUsers.find(record => record.id === String(values[0]));
        const requiresStudentRole = /AND role = 'student'/i.test(sql);
        const requiresAdminRole = /AND role = 'admin'/i.test(sql);
        const requiresLoginIdMatch = /AND login_id_normalized = \$3/i.test(sql);
        const requiresUnlockedAccount = /AND \(locked_until IS NULL OR locked_until <= CURRENT_TIMESTAMP\)/i.test(sql);
        return user?.accountStatus === 'active'
          && (!requiresStudentRole || user.role === 'student')
          && (!requiresAdminRole || user.role === 'admin')
          && (!requiresLoginIdMatch
            || user.loginId.trim().normalize('NFKC').toLocaleUpperCase('en-US') === values[2])
          && (!requiresUnlockedAccount || !user.lockedUntil || user.lockedUntil <= new Date())
          && user.passwordHash === values[1]
          ? (() => {
            user.failedLoginCount = 0;
            user.failedLoginWindowStartedAt = null;
            user.lockedUntil = null;
            return { rows: [{ user_id: user.id }], rowCount: 1 };
          })()
          : { rows: [], rowCount: 0 };
      }
      if (sql.includes('INSERT INTO talenttrack.auth_sessions')) {
        const tokenDigest = values[2];
        storedSessions.push({
          id: String(values[0]),
          userId: String(values[1]),
          tokenDigest: Buffer.isBuffer(tokenDigest) ? tokenDigest.toString('hex') : '',
          expiresAt: values[3] instanceof Date ? values[3] : new Date(String(values[3])),
          revoked: false,
        });
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('UPDATE talenttrack.app_users') && sql.includes('SET password_hash = $2')) {
        const user = copyOfUsers.find(record => record.id === String(values[0]));
        if (user) {
          user.passwordHash = String(values[1]);
          user.mustChangePassword = false;
        }
        return { rows: [], rowCount: user ? 1 : 0 };
      }
      if (sql.includes('UPDATE talenttrack.auth_sessions') && sql.includes('session_id <> $2')) {
        for (const session of storedSessions) {
          if (session.userId === String(values[0]) && session.id !== String(values[1])) {
            session.revoked = true;
          }
        }
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('UPDATE talenttrack.app_users') && sql.includes('SET account_status = $2')) {
        const user = copyOfUsers.find(record =>
          record.loginId.trim().toUpperCase() === String(values[0])
          && record.role === 'student',
        );
        if (!user) return { rows: [], rowCount: 0 };
        user.accountStatus = String(values[1]) as UserRecord['accountStatus'];
        return {
          rows: [{ user_id: user.id, account_status: user.accountStatus }],
          rowCount: 1,
        };
      }
      if (sql.includes('UPDATE talenttrack.auth_sessions')
        && sql.includes('WHERE user_id = $1 AND revoked_at IS NULL')) {
        for (const session of storedSessions) {
          if (session.userId === String(values[0]) && !session.revoked) session.revoked = true;
        }
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };

  const pool = {
    async query(sql: string, values: readonly unknown[] = []) {
      poolQueries.push({ sql, values });
      if (sql.includes('login_id_normalized = $1')) {
        const normalizedLoginId = String(values[0]);
        const matchedUser = copyOfUsers.find(record =>
          record.loginId.trim().toUpperCase() === normalizedLoginId,
        );
        const requiresStudentRole = /AND (?:u\.)?role = 'student'/i.test(sql);
        const requiresAdminRole = /AND (?:u\.)?role = 'admin'/i.test(sql);
        const user = matchedUser && (!requiresStudentRole || matchedUser.role === 'student')
          && (!requiresAdminRole || matchedUser.role === 'admin')
          ? matchedUser
          : undefined;
        return {
          rows: user ? [{
            user_id: user.id,
            login_id: user.loginId,
            password_hash: user.passwordHash,
            role: user.role,
            account_status: user.accountStatus,
            locked_until: user.lockedUntil ?? null,
            must_change_password: user.mustChangePassword,
            given_name: user.givenName,
            family_name: user.familyName,
            preferred_name: user.preferredName,
          }] : [],
          rowCount: user ? 1 : 0,
        };
      }
      if (sql.includes('SET failed_login_count = CASE')) {
        const user = copyOfUsers.find(record => record.id === String(values[0]));
        if (!user) return { rows: [], rowCount: 0 };

        const now = new Date();
        const windowStart = user.failedLoginWindowStartedAt ?? null;
        const windowExpired = !windowStart
          || windowStart.getTime() < now.getTime() - 15 * 60 * 1000;
        const previousCount = user.failedLoginCount ?? 0;
        user.failedLoginCount = windowExpired ? 1 : previousCount + 1;
        if (windowExpired) user.failedLoginWindowStartedAt = now;
        if (
          previousCount >= 4
          && windowStart
          && windowStart.getTime() >= now.getTime() - 15 * 60 * 1000
        ) {
          user.lockedUntil = new Date(now.getTime() + 15 * 60 * 1000);
        }
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO talenttrack.system_diagnostic_events')) {
        if (options.diagnosticWriteFails) throw new Error('Synthetic diagnostic write failure.');
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('SELECT password_hash FROM talenttrack.app_users')) {
        const user = copyOfUsers.find(record => record.id === String(values[0]));
        return {
          rows: user ? [{ password_hash: user.passwordHash }] : [],
          rowCount: user ? 1 : 0,
        };
      }
      if (sql.includes('FROM talenttrack.auth_sessions s')) {
        const digest = Buffer.isBuffer(values[0]) ? values[0].toString('hex') : '';
        const session = storedSessions.find(record => record.tokenDigest === digest);
        const user = session && copyOfUsers.find(record => record.id === session.userId);
        const requiresUnlockedAccount = /AND \(u\.locked_until IS NULL OR u\.locked_until <= CURRENT_TIMESTAMP\)/i.test(sql);
        if (!session || session.revoked || session.expiresAt <= new Date()
          || !user || user.accountStatus !== 'active'
          || (requiresUnlockedAccount && user.lockedUntil && user.lockedUntil > new Date())) {
          return { rows: [], rowCount: 0 };
        }
        return {
          rows: [{
            session_id: session.id,
            user_id: user.id,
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
      if (sql.includes('UPDATE talenttrack.auth_sessions') && sql.includes('SET last_seen_at')) {
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('UPDATE talenttrack.auth_sessions')
        && sql.includes('WHERE session_id = $1 AND revoked_at IS NULL')) {
        const session = storedSessions.find(record => record.id === String(values[0]));
        if (session) session.revoked = true;
        return { rows: [], rowCount: session ? 1 : 0 };
      }
      return { rows: [], rowCount: 1 };
    },
    async connect() {
      return client;
    },
  };

  return {
    pool: pool as unknown as Pool,
    users: copyOfUsers,
    sessions: storedSessions,
    poolQueries,
    clientQueries,
  };
}

async function withServer(
  database: AuthDatabase,
  run: (baseUrl: string) => Promise<void>,
  includeAdminRouter = false,
): Promise<void> {
  const app = express();
  app.use(express.json());
  app.use(createAuthRouter(database.pool, AUTH_CONFIG));
  if (includeAdminRouter) {
    app.use(createAdminApiRouter(
      database.pool,
      AUTH_CONFIG,
      async () => {},
      questions,
      scoringKeyValidation,
    ));
  }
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

function cookieToken(response: Response): string {
  const cookie = response.headers.get('set-cookie');
  assert.ok(cookie);
  const match = cookie.match(/(?:^|;\s*)tt_session=([A-Za-z0-9_-]{43})(?:;|$)/);
  assert.ok(match);
  return match[1];
}

function authHeaders(token: string, csrfToken?: string): HeadersInit {
  const headers: Record<string, string> = { Cookie: `tt_session=${token}` };
  if (csrfToken !== undefined) headers['X-CSRF-Token'] = csrfToken;
  return headers;
}

test('legacy password login rejects an admin with a valid password', async () => {
  const [passwordHash, user] = await Promise.all([TEST_PASSWORD_HASH, Promise.resolve({ ...ADMIN })]);
  user.passwordHash = passwordHash;
  const database = createAuthDatabase([user]);

  await withServer(database, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: baseUrl },
      body: JSON.stringify({ loginId: ' ADMIN.SYNTHETIC ', password: TEST_PASSWORD }),
    });
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: 'invalid_credentials' });
    assert.equal(response.headers.get('set-cookie'), null);
    assert.equal(database.sessions.length, 0);
    assert.ok(database.poolQueries.some(query =>
      query.sql.includes('WHERE u.login_id_normalized = $1 AND u.role = \'student\''),
    ));
  });
});

test('student login creates a student session and returns the student identity', async () => {
  const user = { ...STUDENT_A, passwordHash: await TEST_PASSWORD_HASH };
  const database = createAuthDatabase([user]);

  await withServer(database, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: baseUrl },
      body: JSON.stringify({ loginId: STUDENT_A.loginId, password: TEST_PASSWORD }),
    });
    assert.equal(response.status, 200);
    const token = cookieToken(response);
    const payload = await response.json();
    assert.equal(payload.user.role, 'student');
    assert.equal(payload.user.name, 'Ari');
    assert.equal(payload.user.mustChangePassword, true);
    assert.equal(isValidCsrfToken(token, payload.csrfToken, SESSION_SECRET), true);
  });
});

test('dedicated student login rejects admin accounts and creates only student sessions', async () => {
  const student = { ...STUDENT_A, passwordHash: await TEST_PASSWORD_HASH };
  const admin = { ...ADMIN, passwordHash: await TEST_PASSWORD_HASH };
  const database = createAuthDatabase([student, admin]);

  await withServer(database, async baseUrl => {
    const studentResponse = await fetch(`${baseUrl}/api/auth/student/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: baseUrl },
      body: JSON.stringify({ loginId: STUDENT_A.loginId, password: TEST_PASSWORD }),
    });
    assert.equal(studentResponse.status, 200);
    const studentPayload = await studentResponse.json();
    assert.equal(studentPayload.user.role, 'student');

    const adminResponse = await fetch(`${baseUrl}/api/auth/student/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: baseUrl },
      body: JSON.stringify({ loginId: ADMIN.loginId, password: TEST_PASSWORD }),
    });
    assert.equal(adminResponse.status, 401);
    assert.deepEqual(await adminResponse.json(), { error: 'invalid_credentials' });
  });
});

const APPROVED_ADMIN_EMAILS = [
  'srinandhinigovindan@gmail.com',
  'expertguidance4u@gmail.com',
] as const;

function createApprovedAdmin(
  email: string,
  id: string,
  overrides: Partial<UserRecord> = {},
): UserRecord {
  return {
    ...ADMIN,
    id,
    loginId: email,
    role: 'admin',
    accountStatus: 'active',
    mustChangePassword: false,
    ...overrides,
  };
}

test('both approved admins create and restore sessions with equal admin access', async () => {
  const passwordHash = await TEST_PASSWORD_HASH;
  const admins = APPROVED_ADMIN_EMAILS.map((email, index) =>
    createApprovedAdmin(
      email,
      `52000000-0000-4000-8000-00000000000${index + 1}`,
      { passwordHash },
    ),
  );
  const database = createAuthDatabase(admins);

  await withServer(database, async baseUrl => {
    const adminAccess = [];
    for (let index = 0; index < APPROVED_ADMIN_EMAILS.length; index += 1) {
      const email = APPROVED_ADMIN_EMAILS[index];
      const login = await fetch(`${baseUrl}/api/auth/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: baseUrl },
        body: JSON.stringify({
          email: index === 0 ? ` ${email.toUpperCase()} ` : email,
          password: TEST_PASSWORD,
        }),
      });
      assert.equal(login.status, 200);
      assert.match(login.headers.get('set-cookie') ?? '', /HttpOnly/);
      assert.match(login.headers.get('set-cookie') ?? '', /SameSite=Strict/);

      const token = cookieToken(login);
      const payload = await login.json();
      assert.equal(payload.user.role, 'admin');
      assert.equal(payload.user.loginId, email);
      assert.equal(payload.user.mustChangePassword, false);
      assert.equal(isValidCsrfToken(token, payload.csrfToken, SESSION_SECRET), true);

      const restored = await fetch(`${baseUrl}/api/auth/me`, {
        headers: authHeaders(token),
      });
      assert.equal(restored.status, 200);
      assert.equal((await restored.json()).user.role, 'admin');

      const adminRoute = await fetch(`${baseUrl}/api/admin/whoami`, {
        headers: authHeaders(token),
      });
      assert.equal(adminRoute.status, 200);
      const access = await adminRoute.json();
      assert.equal(access.role, 'admin');
      adminAccess.push(Object.keys(access).sort());
    }

    assert.deepEqual(adminAccess[0], adminAccess[1]);
  }, true);
});

test('legacy session restoration rejects an unapproved admin before admin route authorization', async () => {
  const admin = {
    ...ADMIN,
    id: '52000000-0000-4000-8000-000000000003',
    loginId: 'other-admin@example.test',
  };
  const token = createSessionToken();
  const database = createAuthDatabase(
    [admin],
    [sessionRecord(admin, token, '53000000-0000-4000-8000-000000000003')],
  );

  await withServer(database, async baseUrl => {
    const restored = await fetch(`${baseUrl}/api/auth/me`, {
      headers: authHeaders(token),
    });
    assert.equal(restored.status, 401);
    assert.deepEqual(await restored.json(), { error: 'authentication_required' });

    const adminRoute = await fetch(`${baseUrl}/api/admin/whoami`, {
      headers: authHeaders(token),
    });
    assert.equal(adminRoute.status, 401);
    assert.deepEqual(await adminRoute.json(), { error: 'authentication_required' });
  }, true);

  assert.equal(database.poolQueries.some(query => query.sql.includes('SET last_seen_at')), false);
});

test('admin password login returns generic errors for invalid credentials and disallowed emails', async () => {
  const admin = createApprovedAdmin(
    APPROVED_ADMIN_EMAILS[0],
    '52000000-0000-4000-8000-000000000001',
    { passwordHash: await TEST_PASSWORD_HASH },
  );
  const database = createAuthDatabase([admin]);

  await withServer(database, async baseUrl => {
    for (const credentials of [
      { email: APPROVED_ADMIN_EMAILS[0], password: 'incorrect-password' },
      { email: 'unapproved@example.test', password: TEST_PASSWORD },
    ]) {
      const response = await fetch(`${baseUrl}/api/auth/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: baseUrl },
        body: JSON.stringify(credentials),
      });
      assert.equal(response.status, 401);
      assert.deepEqual(await response.json(), { error: 'invalid_credentials' });
      assert.equal(response.headers.get('set-cookie'), null);
    }
    assert.ok(database.poolQueries.some(query => query.sql.includes('SET failed_login_count = CASE')));
  });
});

test('admin password login rejects student accounts, inactive admins, and locked admins', async t => {
  const passwordHash = await TEST_PASSWORD_HASH;
  const cases: Array<{ name: string; user: UserRecord }> = [
    {
      name: 'student account',
      user: {
        ...STUDENT_A,
        loginId: APPROVED_ADMIN_EMAILS[0],
        passwordHash,
      },
    },
    {
      name: 'inactive admin',
      user: createApprovedAdmin(
        APPROVED_ADMIN_EMAILS[0],
        '52000000-0000-4000-8000-000000000002',
        { accountStatus: 'disabled', passwordHash },
      ),
    },
    {
      name: 'locked admin',
      user: createApprovedAdmin(
        APPROVED_ADMIN_EMAILS[0],
        '52000000-0000-4000-8000-000000000003',
        { accountStatus: 'locked', lockedUntil: new Date(Date.now() + 60_000), passwordHash },
      ),
    },
  ];

  for (const testCase of cases) {
    await t.test(testCase.name, async () => {
      const database = createAuthDatabase([testCase.user]);
      await withServer(database, async baseUrl => {
        const response = await fetch(`${baseUrl}/api/auth/admin/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: baseUrl },
          body: JSON.stringify({
            email: APPROVED_ADMIN_EMAILS[0],
            password: TEST_PASSWORD,
          }),
        });
        assert.equal(response.status, 401);
        assert.deepEqual(await response.json(), { error: 'invalid_credentials' });
        assert.equal(response.headers.get('set-cookie'), null);
        assert.equal(database.sessions.length, 0);
      });
    });
  }
});

test('admin password login requires same origin and CSRF protects authenticated writes', async () => {
  const admin = createApprovedAdmin(
    APPROVED_ADMIN_EMAILS[0],
    '52000000-0000-4000-8000-000000000004',
    { passwordHash: await TEST_PASSWORD_HASH },
  );
  const database = createAuthDatabase([admin]);

  await withServer(database, async baseUrl => {
    const wrongOrigin = await fetch(`${baseUrl}/api/auth/admin/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://other.example.test',
      },
      body: JSON.stringify({ email: admin.loginId, password: TEST_PASSWORD }),
    });
    assert.equal(wrongOrigin.status, 403);
    assert.deepEqual(await wrongOrigin.json(), { error: 'origin_not_allowed' });

    const login = await fetch(`${baseUrl}/api/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: baseUrl },
      body: JSON.stringify({ email: admin.loginId, password: TEST_PASSWORD }),
    });
    assert.equal(login.status, 200);
    const token = cookieToken(login);
    const csrfToken = (await login.json()).csrfToken as string;

    const missingCsrf = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: authHeaders(token),
    });
    assert.equal(missingCsrf.status, 403);
    assert.deepEqual(await missingCsrf.json(), { error: 'csrf_validation_failed' });

    const logout = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: authHeaders(token, csrfToken),
    });
    assert.equal(logout.status, 204);
  });
});

test('admin password login rejects account state changes before session creation', async () => {
  const admin = createApprovedAdmin(
    APPROVED_ADMIN_EMAILS[0],
    '52000000-0000-4000-8000-000000000005',
    { passwordHash: await TEST_PASSWORD_HASH },
  );
  const database = createAuthDatabase([admin], [], { postVerificationStateChanged: true });

  await withServer(database, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: baseUrl },
      body: JSON.stringify({ email: admin.loginId, password: TEST_PASSWORD }),
    });
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: 'invalid_credentials' });
    assert.equal(response.headers.get('set-cookie'), null);
    assert.equal(database.sessions.length, 0);
    assert.ok(database.clientQueries.some(query =>
      query.sql.includes("AND role = 'admin'") && query.sql.includes('login_id_normalized = $3'),
    ));
  });
});

test('temporary admin can only change password before normal admin access is restored', async () => {
  const admin = createApprovedAdmin(
    APPROVED_ADMIN_EMAILS[0],
    '52000000-0000-4000-8000-000000000006',
    { passwordHash: await TEST_PASSWORD_HASH, mustChangePassword: true },
  );
  const database = createAuthDatabase([admin]);

  await withServer(database, async baseUrl => {
    const login = await fetch(`${baseUrl}/api/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: baseUrl },
      body: JSON.stringify({ email: admin.loginId, password: TEST_PASSWORD }),
    });
    assert.equal(login.status, 200);
    const token = cookieToken(login);
    const { csrfToken } = await login.json() as { csrfToken: string };

    const dashboardBeforeChange = await fetch(`${baseUrl}/api/admin/dashboard`, {
      headers: authHeaders(token),
    });
    assert.equal(dashboardBeforeChange.status, 403);
    assert.deepEqual(await dashboardBeforeChange.json(), { error: 'password_change_required' });

    const changePassword = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: {
        ...authHeaders(token, csrfToken),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        currentPassword: TEST_PASSWORD,
        newPassword: 'new-synthetic-admin-password-2026',
      }),
    });
    assert.equal(changePassword.status, 204);
    assert.equal(database.users[0].mustChangePassword, false);
    assert.notEqual(database.users[0].passwordHash, await TEST_PASSWORD_HASH);

    const adminAccessAfterChange = await fetch(`${baseUrl}/api/admin/whoami`, {
      headers: authHeaders(token),
    });
    assert.equal(adminAccessAfterChange.status, 200);
    assert.equal((await adminAccessAfterChange.json()).role, 'admin');
  }, true);
});

test('five concurrent failed admin logins lock only after the fifth failure in the 15-minute window', async () => {
  const admin = createApprovedAdmin(
    APPROVED_ADMIN_EMAILS[0],
    '52000000-0000-4000-8000-000000000007',
    {
      passwordHash: await TEST_PASSWORD_HASH,
      failedLoginCount: 0,
      failedLoginWindowStartedAt: null,
    },
  );
  const database = createAuthDatabase([admin]);

  await withServer(database, async baseUrl => {
    const responses = await Promise.all(Array.from({ length: 5 }, () =>
      fetch(`${baseUrl}/api/auth/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: baseUrl },
        body: JSON.stringify({
          email: admin.loginId,
          password: 'incorrect-synthetic-password',
        }),
      }),
    ));

    for (const response of responses) {
      assert.equal(response.status, 401);
      assert.deepEqual(await response.json(), { error: 'invalid_credentials' });
    }

    assert.equal(database.users[0].failedLoginCount, 5);
    assert.ok(database.users[0].lockedUntil);
    assert.ok(database.users[0].lockedUntil! > new Date());
    const update = database.poolQueries.find(query =>
      query.sql.includes('SET failed_login_count = CASE'),
    );
    assert.ok(update);
    assert.match(update.sql, /failed_login_count >= 4/);
    assert.match(update.sql, /failed_login_window_started_at < CURRENT_TIMESTAMP - INTERVAL '15 minutes'/);
    assert.match(update.sql, /failed_login_window_started_at >= CURRENT_TIMESTAMP - INTERVAL '15 minutes'/);
  });
});

test('failed-login counter resets after the 15-minute failure window expires', async () => {
  const admin = createApprovedAdmin(
    APPROVED_ADMIN_EMAILS[0],
    '52000000-0000-4000-8000-000000000008',
    {
      passwordHash: await TEST_PASSWORD_HASH,
      failedLoginCount: 4,
      failedLoginWindowStartedAt: new Date(Date.now() - 16 * 60 * 1000),
    },
  );
  const previousWindowStart = admin.failedLoginWindowStartedAt;
  const database = createAuthDatabase([admin]);

  await withServer(database, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: baseUrl },
      body: JSON.stringify({
        email: admin.loginId,
        password: 'incorrect-synthetic-password',
      }),
    });

    assert.equal(response.status, 401);
    assert.equal(database.users[0].failedLoginCount, 1);
    assert.equal(database.users[0].lockedUntil ?? null, null);
    assert.ok(database.users[0].failedLoginWindowStartedAt! > previousWindowStart!);
  });
});

test('an expired timed lockout permits a valid admin login', async () => {
  const admin = createApprovedAdmin(
    APPROVED_ADMIN_EMAILS[0],
    '52000000-0000-4000-8000-000000000009',
    {
      passwordHash: await TEST_PASSWORD_HASH,
      lockedUntil: new Date(Date.now() - 60_000),
      failedLoginCount: 5,
      failedLoginWindowStartedAt: new Date(Date.now() - 31 * 60 * 1000),
    },
  );
  const database = createAuthDatabase([admin]);

  await withServer(database, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: baseUrl },
      body: JSON.stringify({ email: admin.loginId, password: TEST_PASSWORD }),
    });

    assert.equal(response.status, 200);
    assert.equal(database.sessions.length, 1);
    assert.equal(database.users[0].lockedUntil ?? null, null);
    assert.equal(database.users[0].failedLoginCount, 0);
  });
});

test('dedicated student logout requires CSRF and revokes only the student session', async () => {
  const student = { ...STUDENT_A, passwordHash: await TEST_PASSWORD_HASH };
  const database = createAuthDatabase([student]);

  await withServer(database, async baseUrl => {
    const login = await fetch(`${baseUrl}/api/auth/student/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: baseUrl },
      body: JSON.stringify({ loginId: STUDENT_A.loginId, password: TEST_PASSWORD }),
    });
    assert.equal(login.status, 200);
    const cookie = cookieToken(login);
    const csrf = (await login.json()).csrfToken as string;

    const missingCsrf = await fetch(`${baseUrl}/api/auth/student/logout`, {
      method: 'POST',
      headers: authHeaders(cookie),
    });
    assert.equal(missingCsrf.status, 403);

    const logout = await fetch(`${baseUrl}/api/auth/student/logout`, {
      method: 'POST',
      headers: authHeaders(cookie, csrf),
    });
    assert.equal(logout.status, 204);
    assert.equal(database.sessions.find(session =>
      session.userId === student.id && session.revoked,
    )?.revoked, true);
  });
});

test('login rejection reasons are diagnosed while returning the same public error', async () => {
  const passwordHash = await TEST_PASSWORD_HASH;
  const passwordMismatchUser = { ...STUDENT_A, passwordHash };
  const inactiveUser = {
    ...STUDENT_B,
    accountStatus: 'disabled' as const,
    passwordHash,
  };
  const lockedUser = {
    ...STUDENT_B,
    id: '51000000-0000-4000-8000-000000000005',
    loginId: 'student.locked',
    accountStatus: 'locked' as const,
    passwordHash,
    lockedUntil: new Date(Date.now() + 60_000),
  };
  const hashlessStudent = {
    ...STUDENT_B,
    id: '51000000-0000-4000-8000-000000000004',
    loginId: 'student.hashless',
    passwordHash: null,
  };
  const database = createAuthDatabase([
    passwordMismatchUser,
    inactiveUser,
    lockedUser,
    hashlessStudent,
  ]);
  const cases = [
    {
      loginId: 'student.unknown',
      password: TEST_PASSWORD,
      expectedCode: 'auth_login_account_not_found',
      expectedUserId: null,
    },
    {
      loginId: passwordMismatchUser.loginId,
      password: 'wrong-synthetic-password',
      expectedCode: 'auth_login_password_mismatch',
      expectedUserId: passwordMismatchUser.id,
    },
    {
      loginId: hashlessStudent.loginId,
      password: TEST_PASSWORD,
      expectedCode: 'auth_login_missing_password_hash',
      expectedUserId: hashlessStudent.id,
    },
    {
      loginId: inactiveUser.loginId,
      password: TEST_PASSWORD,
      expectedCode: 'auth_login_account_inactive',
      expectedUserId: inactiveUser.id,
    },
    {
      loginId: lockedUser.loginId,
      password: TEST_PASSWORD,
      expectedCode: 'auth_login_account_locked',
      expectedUserId: lockedUser.id,
    },
  ] as const;

  await withServer(database, async baseUrl => {
    for (const testCase of cases) {
      const response = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: baseUrl },
        body: JSON.stringify({ loginId: testCase.loginId, password: testCase.password }),
      });
      assert.equal(response.status, 401);
      assert.deepEqual(await response.json(), { error: 'invalid_credentials' });
      assert.equal(response.headers.get('set-cookie'), null);

      const diagnostic = database.poolQueries.find(query =>
        query.sql.includes('INSERT INTO talenttrack.system_diagnostic_events')
        && query.values[7] === testCase.expectedCode,
      );
      assert.ok(diagnostic, `expected diagnostic code ${testCase.expectedCode}`);
      assert.equal(diagnostic.values[4], testCase.expectedUserId);
    }

    assert.equal(database.sessions.length, 0);
    assert.equal(
      database.poolQueries.filter(query => query.sql.includes('SET failed_login_count = CASE')).length,
      4,
    );
  });
});

test('post-verification state changes are diagnosed without changing the public error', async () => {
  const user = { ...STUDENT_A, passwordHash: await TEST_PASSWORD_HASH };
  const database = createAuthDatabase([user], [], { postVerificationStateChanged: true });

  await withServer(database, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: baseUrl },
      body: JSON.stringify({ loginId: user.loginId, password: TEST_PASSWORD }),
    });

    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: 'invalid_credentials' });
    assert.equal(response.headers.get('set-cookie'), null);
    assert.equal(database.sessions.length, 0);
    assert.ok(database.clientQueries.some(query => query.sql === 'ROLLBACK'));
    assert.ok(database.poolQueries.some(query =>
      query.sql.includes('INSERT INTO talenttrack.system_diagnostic_events')
      && query.values[7] === 'auth_login_state_changed_after_verification',
    ));
  });
});

test('diagnostic write failures do not alter login rejection or expose diagnostic details', async () => {
  const user = { ...STUDENT_A, passwordHash: await TEST_PASSWORD_HASH };
  const database = createAuthDatabase([user], [], { diagnosticWriteFails: true });
  const loggedMessages: string[] = [];
  const originalConsoleError = console.error;
  console.error = (...args: unknown[]) => loggedMessages.push(args.map(String).join(' '));

  try {
    await withServer(database, async baseUrl => {
      const response = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: baseUrl },
        body: JSON.stringify({ loginId: user.loginId, password: 'wrong-synthetic-password' }),
      });

      assert.equal(response.status, 401);
      assert.deepEqual(await response.json(), { error: 'invalid_credentials' });
      assert.equal(response.headers.get('set-cookie'), null);
    });
  } finally {
    console.error = originalConsoleError;
  }

  assert.deepEqual(loggedMessages, ['A system diagnostic event could not be persisted.']);
  assert.equal(loggedMessages.join(' ').includes('wrong-synthetic-password'), false);
  assert.equal(loggedMessages.join(' ').includes(user.loginId), false);
});

test('diagnostic deduplication keeps different authentication failure codes separate', async () => {
  const database = createAuthDatabase([]);
  const baseDiagnostic = {
    service: 'authentication',
    category: 'Authentication',
    severity: 'warning' as const,
    safeMessage: 'Login denied.',
    affectedUserId: null,
  };

  await recordDiagnosticEvent(database.pool, {
    ...baseDiagnostic,
    errorCode: 'auth_login_password_mismatch',
  });
  await recordDiagnosticEvent(database.pool, {
    ...baseDiagnostic,
    errorCode: 'auth_login_account_not_found',
  });

  const events = database.poolQueries.filter(query =>
    query.sql.includes('INSERT INTO talenttrack.system_diagnostic_events'),
  );
  assert.equal(events.length, 2);
  assert.notEqual(events[0].values[7], events[1].values[7]);
  assert.notEqual(events[0].values[8], events[1].values[8]);
});

test('GET /api/auth/me accepts a valid session and rejects missing or invalid sessions', async () => {
  const token = createSessionToken();
  const user = { ...STUDENT_A, passwordHash: await TEST_PASSWORD_HASH };
  const database = createAuthDatabase(
    [user],
    [sessionRecord(user, token, '52000000-0000-4000-8000-000000000001')],
  );

  await withServer(database, async baseUrl => {
    const missing = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(missing.status, 401);
    assert.deepEqual(await missing.json(), { error: 'authentication_required' });

    const invalidToken = createSessionToken();
    const invalid = await fetch(`${baseUrl}/api/auth/me`, {
      headers: authHeaders(invalidToken),
    });
    assert.equal(invalid.status, 401);
    assert.deepEqual(await invalid.json(), { error: 'authentication_required' });

    const valid = await fetch(`${baseUrl}/api/auth/me`, {
      headers: authHeaders(token),
    });
    assert.equal(valid.status, 200);
    assert.equal(valid.headers.get('cache-control'), 'no-store');
    const payload = await valid.json();
    assert.deepEqual(payload.user, {
      id: user.id,
      loginId: user.loginId,
      role: 'student',
      name: 'Ari',
      mustChangePassword: true,
    });
    assert.equal(isValidCsrfToken(token, payload.csrfToken, SESSION_SECRET), true);
  });
});

test('GET /api/auth/me rejects locked, expired, revoked, and inactive sessions', async () => {
  const now = Date.now();
  const scenarios: Array<{
    label: string;
    expectedStatus: number;
    lockedUntil?: Date | null;
    accountStatus?: UserRecord['accountStatus'];
    expiresAt?: Date;
    revoked?: boolean;
  }> = [
    { label: 'unlocked account', expectedStatus: 200, lockedUntil: null },
    { label: 'future lockout', expectedStatus: 401, lockedUntil: new Date(now + 60_000) },
    { label: 'expired lockout', expectedStatus: 200, lockedUntil: new Date(now - 60_000) },
    { label: 'null lockout', expectedStatus: 200, lockedUntil: null },
    { label: 'expired session', expectedStatus: 401, expiresAt: new Date(now - 1_000) },
    { label: 'revoked session', expectedStatus: 401, revoked: true },
    { label: 'inactive account', expectedStatus: 401, accountStatus: 'disabled' },
  ];
  const cases = scenarios.map((scenario, index) => {
    const user = {
      ...STUDENT_A,
      id: `52000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      accountStatus: scenario.accountStatus ?? 'active',
      lockedUntil: scenario.lockedUntil ?? null,
    };
    const token = createSessionToken();
    const session = sessionRecord(
      user,
      token,
      `53000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
    );
    if (scenario.expiresAt) session.expiresAt = scenario.expiresAt;
    session.revoked = scenario.revoked ?? false;
    return { ...scenario, user, token, session };
  });
  const database = createAuthDatabase(
    cases.map(({ user }) => user),
    cases.map(({ session }) => session),
  );

  await withServer(database, async baseUrl => {
    for (const scenario of cases) {
      const response = await fetch(`${baseUrl}/api/auth/me`, {
        headers: authHeaders(scenario.token),
      });
      assert.equal(response.status, scenario.expectedStatus, scenario.label);
    }
  });

  const restorationQueries = database.poolQueries.filter(query =>
    query.sql.includes('FROM talenttrack.auth_sessions s'),
  );
  assert.equal(restorationQueries.length, scenarios.length);
  for (const query of restorationQueries) {
    assert.match(
      query.sql,
      /AND \(u\.locked_until IS NULL OR u\.locked_until <= CURRENT_TIMESTAMP\)/i,
    );
  }
});

test('logout revokes the current session and clears its cookie', async () => {
  const token = createSessionToken();
  const user = { ...STUDENT_A, passwordHash: await TEST_PASSWORD_HASH };
  const session = sessionRecord(user, token, '52000000-0000-4000-8000-000000000002');
  const database = createAuthDatabase([user], [session]);
  const csrfToken = createCsrfToken(token, SESSION_SECRET);

  await withServer(database, async baseUrl => {
    const logout = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { ...authHeaders(token, csrfToken), Origin: baseUrl },
    });
    assert.equal(logout.status, 204);
    const clearCookie = logout.headers.get('set-cookie');
    assert.ok(clearCookie);
    assert.match(clearCookie, /^tt_session=;/);
    assert.match(clearCookie, /;\s*HttpOnly(?:;|$)/);
    assert.match(clearCookie, /;\s*SameSite=Strict(?:;|$)/);
    assert.match(clearCookie, /;\s*Max-Age=0(?:;|$)/);
    assert.match(clearCookie, /;\s*Secure(?:;|$)/);
    assert.equal(database.sessions[0].revoked, true);

    const afterLogout = await fetch(`${baseUrl}/api/auth/me`, {
      headers: authHeaders(token),
    });
    assert.equal(afterLogout.status, 401);
    assert.ok(database.poolQueries.some(query =>
      query.sql.includes('SET revoked_at = CURRENT_TIMESTAMP')
      && query.values[0] === session.id,
    ));
  });
});

test('password change revokes other sessions but preserves the current session', async () => {
  const currentToken = createSessionToken();
  const otherToken = createSessionToken();
  const unrelatedToken = createSessionToken();
  const student = { ...STUDENT_A, passwordHash: await TEST_PASSWORD_HASH };
  const unrelatedStudent = { ...STUDENT_B, passwordHash: await TEST_PASSWORD_HASH };
  const currentSession = sessionRecord(student, currentToken, '52000000-0000-4000-8000-000000000003');
  const otherSession = sessionRecord(student, otherToken, '52000000-0000-4000-8000-000000000004');
  const unrelatedSession = sessionRecord(unrelatedStudent, unrelatedToken, '52000000-0000-4000-8000-000000000005');
  const database = createAuthDatabase(
    [student, unrelatedStudent],
    [currentSession, otherSession, unrelatedSession],
  );
  const csrfToken = createCsrfToken(currentToken, SESSION_SECRET);

  await withServer(database, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: {
        ...authHeaders(currentToken, csrfToken),
        'Content-Type': 'application/json',
        Origin: baseUrl,
      },
      body: JSON.stringify({
        currentPassword: TEST_PASSWORD,
        newPassword: 'Synthetic-new-password-2026',
      }),
    });
    assert.equal(response.status, 204);
    assert.equal(database.sessions.find(session => session.id === currentSession.id)?.revoked, false);
    assert.equal(database.sessions.find(session => session.id === otherSession.id)?.revoked, true);
    assert.equal(database.sessions.find(session => session.id === unrelatedSession.id)?.revoked, false);

    const currentSessionResponse = await fetch(`${baseUrl}/api/auth/me`, {
      headers: authHeaders(currentToken),
    });
    const revokedSessionResponse = await fetch(`${baseUrl}/api/auth/me`, {
      headers: authHeaders(otherToken),
    });
    const unrelatedSessionResponse = await fetch(`${baseUrl}/api/auth/me`, {
      headers: authHeaders(unrelatedToken),
    });
    assert.equal(currentSessionResponse.status, 200);
    assert.equal(revokedSessionResponse.status, 401);
    assert.equal(unrelatedSessionResponse.status, 200);
    assert.equal((await currentSessionResponse.json()).user.mustChangePassword, false);
    assert.ok(database.clientQueries.some(query =>
      query.sql.includes('session_id <> $2')
      && query.values[0] === student.id
      && query.values[1] === currentSession.id,
    ));
  });
});

test('passwordless accounts cannot set a password through an old session', async () => {
  const token = createSessionToken();
  const student = { ...STUDENT_A, passwordHash: null };
  const session = sessionRecord(student, token, '52000000-0000-4000-8000-000000000009');
  const database = createAuthDatabase([student], [session]);
  const csrfToken = createCsrfToken(token, SESSION_SECRET);

  await withServer(database, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: {
        ...authHeaders(token, csrfToken),
        'Content-Type': 'application/json',
        Origin: baseUrl,
      },
      body: JSON.stringify({
        currentPassword: TEST_PASSWORD,
        newPassword: 'Synthetic-new-password-2026',
      }),
    });
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: 'current_password_incorrect' });
    assert.equal(database.clientQueries.some(query => query.sql.includes('SET password_hash = $2')), false);
  });
});

test('admin student deactivation revokes all active student sessions', async () => {
  const adminToken = createSessionToken();
  const firstStudentToken = createSessionToken();
  const secondStudentToken = createSessionToken();
  const admin = { ...ADMIN, passwordHash: await TEST_PASSWORD_HASH };
  const student = { ...STUDENT_B, passwordHash: await TEST_PASSWORD_HASH };
  const adminSession = sessionRecord(admin, adminToken, '52000000-0000-4000-8000-000000000006');
  const firstStudentSession = sessionRecord(student, firstStudentToken, '52000000-0000-4000-8000-000000000007');
  const secondStudentSession = sessionRecord(student, secondStudentToken, '52000000-0000-4000-8000-000000000008');
  const database = createAuthDatabase(
    [admin, student],
    [adminSession, firstStudentSession, secondStudentSession],
  );
  const csrfToken = createCsrfToken(adminToken, SESSION_SECRET);

  await withServer(database, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/admin/students/${student.loginId}/status`, {
      method: 'PATCH',
      headers: {
        ...authHeaders(adminToken, csrfToken),
        'Content-Type': 'application/json',
        Origin: baseUrl,
      },
      body: JSON.stringify({ status: 'disabled' }),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { studentId: student.loginId.toUpperCase(), status: 'disabled' });
    assert.equal(database.sessions.find(session => session.id === firstStudentSession.id)?.revoked, true);
    assert.equal(database.sessions.find(session => session.id === secondStudentSession.id)?.revoked, true);

    for (const token of [firstStudentToken, secondStudentToken]) {
      const me = await fetch(`${baseUrl}/api/auth/me`, { headers: authHeaders(token) });
      assert.equal(me.status, 401);
    }
    assert.equal(database.sessions.find(session => session.id === adminSession.id)?.revoked, false);
    assert.ok(database.clientQueries.some(query =>
      query.sql.includes('UPDATE talenttrack.auth_sessions')
      && query.sql.includes('WHERE user_id = $1 AND revoked_at IS NULL')
      && query.values[0] === student.id,
    ));
  }, true);
});
