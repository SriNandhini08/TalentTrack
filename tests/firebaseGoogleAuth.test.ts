import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import express from 'express';
import { Pool } from 'pg';
import { createAuthRouter } from '../src/server/authRoutes';
import {
  AuthConfig,
  createCsrfToken,
  createSessionToken,
  digestSessionToken,
  isValidCsrfToken,
} from '../src/server/security';
import {
  createFirebaseAdminTokenVerifier,
  type FirebaseAdminTokenVerifier,
} from '../src/server/firebaseAdmin';
import { readFileSync } from 'node:fs';

const AUTH_CONFIG: AuthConfig = {
  sessionSecret: 'synthetic-firebase-google-session-secret',
  secureCookies: false,
};

const APPROVED_ADMIN_EMAILS = [
  'srinandhinigovindan@gmail.com',
  'expertguidance4u@gmail.com',
] as const;

interface FirebaseUserRow {
  user_id: string;
  login_id: string;
  role: 'student' | 'admin';
  account_status: 'active' | 'disabled' | 'locked';
  locked_until?: Date | null;
  must_change_password: boolean;
  given_name: string | null;
  family_name: string | null;
  preferred_name: string | null;
}

function rowsForUid(
  rowsByUid: Map<string, FirebaseUserRow | FirebaseUserRow[]>,
  uid: string,
): FirebaseUserRow[] {
  const rows = rowsByUid.get(uid);
  return rows ? Array.isArray(rows) ? rows : [rows] : [];
}

function createMockPool(rowsByUid: Map<string, FirebaseUserRow | FirebaseUserRow[]>, onSession: (session: {
  userId: string;
  tokenDigest: Buffer;
}) => void) {
  const poolQueries: string[] = [];
  const sessionRecords: Array<{ userId: string; tokenDigest: Buffer }> = [];
  const client = {
    async query(sql: string, values: readonly unknown[] = []) {
      poolQueries.push(sql);
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes('UPDATE talenttrack.app_users') && sql.includes('firebase_uid = $2')) {
        const row = [...rowsByUid.values()]
          .flatMap(value => Array.isArray(value) ? value : [value])
          .find(candidate => candidate.user_id === String(values[0]));
        const locked = Boolean(row?.locked_until && row.locked_until.getTime() > Date.now());
        return {
          rows: row?.role === 'admin' && row.account_status === 'active' && !locked
            ? [{ user_id: row.user_id }]
            : [],
          rowCount: row?.role === 'admin' && row.account_status === 'active' && !locked ? 1 : 0,
        };
      }
      if (sql.includes('INSERT INTO talenttrack.auth_sessions')) {
        const session = {
          userId: String(values[1]),
          tokenDigest: values[2] as Buffer,
        };
        sessionRecords.push(session);
        onSession(session);
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO talenttrack.system_diagnostic_events')) {
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };

  const pool = {
    async query(sql: string, values: readonly unknown[] = []) {
      poolQueries.push(sql);
      if (sql.includes('WHERE u.firebase_uid = $1')) {
        const uid = String(values[0]);
        const rows = rowsForUid(rowsByUid, uid);
        return { rows, rowCount: rows.length };
      }
      if (sql.includes('FROM talenttrack.auth_sessions s') && sql.includes('WHERE s.token_digest = $1')) {
        const session = sessionRecords.find(candidate =>
          candidate.tokenDigest.equals(values[0] as Buffer),
        );
        const user = session
          ? [...rowsByUid.values()]
            .flatMap(value => Array.isArray(value) ? value : [value])
            .find(candidate => candidate.user_id === session.userId)
          : undefined;
        const validSession = session && user && user.account_status === 'active';
        return {
          rows: validSession
            ? [{
              session_id: 'google-session',
              user_id: user.user_id,
              login_id: user.login_id,
              role: user.role,
              must_change_password: user.must_change_password,
              given_name: user.given_name,
              family_name: user.family_name,
              preferred_name: user.preferred_name,
            }]
            : [],
          rowCount: validSession ? 1 : 0,
        };
      }
      if (sql.includes('INSERT INTO talenttrack.system_diagnostic_events')) {
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    async connect() {
      return client;
    },
  };

  return { pool: pool as unknown as Pool, poolQueries };
}

async function withServer(
  verifier: FirebaseAdminTokenVerifier,
  pool: Pool,
  run: (baseUrl: string) => Promise<void>,
) {
  const app = express();
  app.use(express.json());
  app.use(createAuthRouter(pool, AUTH_CONFIG, verifier));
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
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

test('Both approved admins can create and restore sessions', async () => {
  const firstAdmin: FirebaseUserRow = {
    user_id: '51000000-0000-4000-8000-000000000001',
    login_id: APPROVED_ADMIN_EMAILS[0],
    role: 'admin',
    account_status: 'active',
    must_change_password: false,
    given_name: null,
    family_name: null,
    preferred_name: null,
  };
  const secondAdmin: FirebaseUserRow = {
    ...firstAdmin,
    user_id: '51000000-0000-4000-8000-000000000005',
    login_id: APPROVED_ADMIN_EMAILS[1],
  };
  const sessions: Array<{ userId: string; tokenDigest: Buffer }> = [];
  const database = createMockPool(new Map<string, FirebaseUserRow | FirebaseUserRow[]>([
    ['first-admin-uid', firstAdmin],
    ['second-admin-uid', secondAdmin],
  ]), session => sessions.push(session));
  const verifier: FirebaseAdminTokenVerifier = {
    allowedAdminEmails: new Set(APPROVED_ADMIN_EMAILS),
    async verifyIdToken(idToken) {
      return idToken === 'first-admin-token'
        ? {
          uid: 'first-admin-uid',
          email: APPROVED_ADMIN_EMAILS[0],
          emailVerified: true,
        }
        : {
          uid: 'second-admin-uid',
          email: APPROVED_ADMIN_EMAILS[1],
          emailVerified: true,
        };
    },
  };

  await withServer(verifier, database.pool, async baseUrl => {
    const accounts = [
      { token: 'first-admin-token', admin: firstAdmin },
      { token: 'second-admin-token', admin: secondAdmin },
    ];
    for (const [index, account] of accounts.entries()) {
      const response = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: baseUrl },
        body: JSON.stringify({ idToken: account.token }),
      });
      assert.equal(response.status, 200);
      const payload = await response.json() as {
        user: { id: string; role: string; loginId: string; mustChangePassword: boolean };
        csrfToken: string;
      };
      assert.equal(payload.user.id, account.admin.user_id);
      assert.equal(payload.user.role, 'admin');
      assert.equal(payload.user.loginId, account.admin.login_id);
      assert.equal(payload.user.mustChangePassword, false);

      const cookie = response.headers.get('set-cookie');
      assert.ok(cookie);
      assert.match(cookie, /^tt_session=[A-Za-z0-9_-]{43};/);
      assert.match(cookie, /;\s*HttpOnly(?:;|$)/);
      assert.match(cookie, /;\s*SameSite=Strict(?:;|$)/);
      const tokenMatch = cookie.match(/(?:^|;\s*)tt_session=([A-Za-z0-9_-]{43})(?:;|$)/);
      assert.ok(tokenMatch);
      assert.equal(isValidCsrfToken(tokenMatch[1], payload.csrfToken, AUTH_CONFIG.sessionSecret), true);
      assert.equal(sessions[index].userId, account.admin.user_id);
      assert.deepEqual(sessions[index].tokenDigest, digestSessionToken(tokenMatch[1]));

      const restored = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Cookie: `tt_session=${tokenMatch[1]}` },
      });
      assert.equal(restored.status, 200);
      const restoredPayload = await restored.json() as {
        user: { id: string; role: string };
        csrfToken: string;
      };
      assert.equal(restoredPayload.user.id, account.admin.user_id);
      assert.equal(restoredPayload.user.role, 'admin');
      assert.equal(isValidCsrfToken(tokenMatch[1], restoredPayload.csrfToken, AUTH_CONFIG.sessionSecret), true);
    }

    assert.equal(sessions.length, 2);
    assert.ok(!database.poolQueries.some(query =>
      /INSERT INTO talenttrack\.app_users|SET firebase_uid/i.test(query),
    ));
  });
});

test('Google login rejects unknown UID, inactive admin, student UID, and invalid token', async () => {
  const inactiveAdmin: FirebaseUserRow = {
    user_id: '51000000-0000-4000-8000-000000000002',
    login_id: 'inactive-admin',
    role: 'admin',
    account_status: 'disabled',
    must_change_password: false,
    given_name: null,
    family_name: null,
    preferred_name: null,
  };
  const student: FirebaseUserRow = {
    user_id: '51000000-0000-4000-8000-000000000003',
    login_id: 'student.synthetic',
    role: 'student',
    account_status: 'active',
    must_change_password: false,
    given_name: 'Student',
    family_name: 'Synthetic',
    preferred_name: null,
  };
  const lockedAdmin: FirebaseUserRow = {
    user_id: '51000000-0000-4000-8000-000000000004',
    login_id: 'locked-admin',
    role: 'admin',
    account_status: 'active',
    locked_until: new Date(Date.now() + 60_000),
    must_change_password: false,
    given_name: null,
    family_name: null,
    preferred_name: null,
  };
  const database = createMockPool(new Map<string, FirebaseUserRow | FirebaseUserRow[]>([
    ['inactive-admin-uid', inactiveAdmin],
    ['student-uid', student],
    ['locked-admin-uid', lockedAdmin],
    ['duplicate-uid', [inactiveAdmin, student]],
  ]), () => {});
  const verifier: FirebaseAdminTokenVerifier = {
    allowedAdminEmails: new Set(APPROVED_ADMIN_EMAILS),
    async verifyIdToken(idToken) {
      if (idToken === 'expired-token') {
        throw Object.assign(new Error('expired'), { code: 'auth/id-token-expired' });
      }
      if (idToken === 'unverified-token') {
        return {
          uid: 'inactive-admin-uid',
          email: APPROVED_ADMIN_EMAILS[0],
          emailVerified: false,
        };
      }
      if (idToken === 'unapproved-token') {
        return {
          uid: 'inactive-admin-uid',
          email: 'outsider@example.test',
          emailVerified: true,
        };
      }
      return {
        uid: idToken === 'inactive-token'
          ? 'inactive-admin-uid'
          : idToken === 'student-token'
            ? 'student-uid'
            : idToken === 'locked-token'
              ? 'locked-admin-uid'
              : idToken === 'duplicate-token'
                ? 'duplicate-uid'
                : 'unknown-uid',
        email: APPROVED_ADMIN_EMAILS[0],
        emailVerified: true,
      };
    },
  };

  await withServer(verifier, database.pool, async baseUrl => {
    for (const idToken of [
      'inactive-token',
      'student-token',
      'locked-token',
      'unknown-token',
      'duplicate-token',
      'unverified-token',
      'unapproved-token',
      'expired-token',
    ]) {
      const response = await fetch(`${baseUrl}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: baseUrl },
        body: JSON.stringify({ idToken }),
      });
      assert.equal(response.status, 401);
      assert.equal((await response.json()).error, 'invalid_credentials');
    }
  });
});

test('Google login is unavailable when Firebase Admin verification is not configured', async () => {
  const database = createMockPool(new Map(), () => {});
  const app = express();
  app.use(express.json());
  app.use(createAuthRouter(database.pool, AUTH_CONFIG));
  const server = createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: `http://127.0.0.1:${address.port}` },
      body: JSON.stringify({ idToken: 'any-synthetic-token' }),
    });
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error, 'google_auth_unavailable');
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test('Firebase Admin rejects incomplete explicit service-account configuration', () => {
  assert.throws(
    () => createFirebaseAdminTokenVerifier({
      FIREBASE_ADMIN_PROJECT_ID: 'synthetic-project',
      FIREBASE_ADMIN_ALLOWED_EMAILS: APPROVED_ADMIN_EMAILS.join(','),
      FIREBASE_ADMIN_CLIENT_EMAIL: 'synthetic@example.invalid',
      FIREBASE_ADMIN_PRIVATE_KEY: '',
    }),
    /Incomplete Firebase Admin service-account configuration/,
  );
  assert.throws(
    () => createFirebaseAdminTokenVerifier({
      FIREBASE_ADMIN_PROJECT_ID: 'synthetic-project',
      FIREBASE_ADMIN_ALLOWED_EMAILS: APPROVED_ADMIN_EMAILS.join(','),
      FIREBASE_ADMIN_CLIENT_EMAIL: '',
      FIREBASE_ADMIN_PRIVATE_KEY: 'synthetic-incomplete-key',
    }),
    /Incomplete Firebase Admin service-account configuration/,
  );
});

test('Firebase Admin requires exactly two distinct approved admin emails', () => {
  assert.throws(
    () => createFirebaseAdminTokenVerifier({
      FIREBASE_ADMIN_PROJECT_ID: 'synthetic-project',
      FIREBASE_ADMIN_ALLOWED_EMAILS: APPROVED_ADMIN_EMAILS[0],
    }),
    /exactly two distinct email addresses/,
  );
  assert.throws(
    () => createFirebaseAdminTokenVerifier({
      FIREBASE_ADMIN_PROJECT_ID: 'synthetic-project',
      FIREBASE_ADMIN_ALLOWED_EMAILS: `${APPROVED_ADMIN_EMAILS[0]},${APPROVED_ADMIN_EMAILS[0]}`,
    }),
    /exactly two distinct email addresses/,
  );
  assert.throws(
    () => createFirebaseAdminTokenVerifier({
      FIREBASE_ADMIN_PROJECT_ID: 'synthetic-project',
      FIREBASE_ADMIN_ALLOWED_EMAILS: `${APPROVED_ADMIN_EMAILS.join(',')},`,
    }),
    /exactly two distinct email addresses/,
  );
});

test('Firebase redirect utilities remain but are no longer wired into frontend login', () => {
  const firebaseSource = readFileSync(
    new URL('../src/lib/firebase.ts', import.meta.url),
    'utf8',
  );
  const loginSource = readFileSync(
    new URL('../src/pages/Login.tsx', import.meta.url),
    'utf8',
  );
  const appSource = readFileSync(
    new URL('../src/App.tsx', import.meta.url),
    'utf8',
  );

  assert.match(firebaseSource, /googleRedirectResultPromise/);
  assert.match(firebaseSource, /googleRedirectExchangePromise/);
  assert.match(firebaseSource, /GOOGLE_REDIRECT_EXCHANGE_GUARD_KEY/);
  assert.match(firebaseSource, /guard === 'exchanging'/);
  assert.match(firebaseSource, /guard === 'processed'/);
  assert.match(firebaseSource, /clearGoogleRedirectExchangeGuard/);
  assert.doesNotMatch(loginSource, /processGoogleRedirectResult|signInWithGoogle/);
  assert.doesNotMatch(appSource, /clearGoogleRedirectExchangeGuard|handleGoogleLogin/);
});

test('login screen provides password fields for both roles and retains the guest demo entry', () => {
  const loginSource = readFileSync(
    new URL('../src/pages/Login.tsx', import.meta.url),
    'utf8',
  );

  assert.match(loginSource, /Administrator email/);
  assert.match(loginSource, /type=\{role === 'admin' \? 'email' : 'text'\}/);
  assert.match(loginSource, /autoComplete="current-password"/);
  assert.match(loginSource, /onGuestStart/);
  assert.doesNotMatch(loginSource, /Continue with Google|signInWithGoogle|processGoogleRedirectResult/);
});

test('password login errors remain generic and are not logged', () => {
  const loginSource = readFileSync(
    new URL('../src/pages/Login.tsx', import.meta.url),
    'utf8',
  );

  assert.match(loginSource, /The email or password is incorrect\./);
  assert.match(loginSource, /The ID or password is incorrect\./);
  assert.match(loginSource, /Sign-in is temporarily unavailable/);
  assert.doesNotMatch(loginSource, /console\.(?:log|error|warn)/);
});
