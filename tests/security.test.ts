import assert from 'node:assert/strict';
import test from 'node:test';
import type { NextFunction, Request, Response } from 'express';
import type { Pool } from 'pg';
import {
  createCsrfToken,
  createSessionToken,
  digestSessionToken,
  isValidLoginId,
  isValidCsrfToken,
  requireAuthenticatedUser,
  requireRole,
} from '../src/server/security';
import type { AuthenticatedRequest } from '../src/server/security';

const authConfig = { sessionSecret: 'test-session-secret-long-enough-for-tests', secureCookies: false };

test('login ID validation accepts email addresses while preserving existing IDs', () => {
  assert.equal(isValidLoginId('srinandhinigovindan@gmail.com'), true);
  assert.equal(isValidLoginId('student-1'), true);
  assert.equal(isValidLoginId('invalid email'), false);
  assert.equal(isValidLoginId('user@example'), false);
});

function responseStub() {
  let statusCode = 200;
  let payload: unknown;
  const response = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(value: unknown) {
      payload = value;
      return this;
    },
  };
  return {
    response: response as unknown as Response,
    status: () => statusCode,
    payload: () => payload,
  };
}

test('authentication rejects requests without a session cookie before querying the database', async () => {
  let queries = 0;
  const pool = {
    query: async () => {
      queries += 1;
      return { rows: [] };
    },
  } as unknown as Pool;
  const req = { headers: {}, method: 'GET' } as Request;
  const res = responseStub();
  let continued = false;

  await requireAuthenticatedUser(pool, authConfig)(
    req as AuthenticatedRequest,
    res.response,
    (() => { continued = true; }) as NextFunction,
  );

  assert.equal(res.status(), 401);
  assert.equal(queries, 0);
  assert.equal(continued, false);
});

test('authentication enforces expiry, revocation, and active account status in the session lookup', async () => {
  let queryText = '';
  let queryParameters: unknown[] = [];
  const pool = {
    query: async (text: string, values: unknown[]) => {
      queryText = text;
      queryParameters = values;
      return { rows: [] };
    },
  } as unknown as Pool;
  const token = createSessionToken();
  const req = {
    headers: { cookie: `tt_session=${token}` },
    method: 'GET',
  } as Request;
  const res = responseStub();

  await requireAuthenticatedUser(pool, authConfig)(
    req as AuthenticatedRequest,
    res.response,
    (() => assert.fail('Expired, revoked, or disabled sessions must not continue.')) as NextFunction,
  );

  assert.equal(res.status(), 401);
  assert.match(queryText, /s\.revoked_at IS NULL/);
  assert.match(queryText, /s\.expires_at > CURRENT_TIMESTAMP/);
  assert.match(queryText, /u\.account_status = 'active'/);
  assert.deepEqual(queryParameters[0], digestSessionToken(token));
});

test('role authorization denies student sessions from admin endpoints', () => {
  const req = {
    authUser: {
      id: 'student-user',
      loginId: 'student-1',
      role: 'student',
      name: 'Student',
      sessionId: 'session-1',
      mustChangePassword: false,
    },
  } as AuthenticatedRequest;
  const res = responseStub();
  let continued = false;

  requireRole('admin')(req, res.response, (() => { continued = true; }) as NextFunction);

  assert.equal(res.status(), 403);
  assert.equal(continued, false);
  assert.deepEqual(res.payload(), { error: 'forbidden' });
});

test('legacy admin role authorization normalizes and enforces the approved email allowlist', () => {
  const approvedEmails = [
    'srinandhinigovindan@gmail.com',
    'expertguidance4u@gmail.com',
  ];

  for (const email of approvedEmails) {
    const req = {
      authUser: {
        id: 'admin-user',
        loginId: `  ${email.toUpperCase()} `,
        role: 'admin',
        name: email,
        sessionId: 'session-1',
        mustChangePassword: false,
      },
    } as AuthenticatedRequest;
    const res = responseStub();
    let continued = false;

    requireRole('admin')(req, res.response, (() => { continued = true; }) as NextFunction);

    assert.equal(res.status(), 200);
    assert.equal(continued, true);
  }

  const req = {
    authUser: {
      id: 'unapproved-admin-user',
      loginId: 'other-admin@example.test',
      role: 'admin',
      name: 'Other Admin',
      sessionId: 'session-2',
      mustChangePassword: false,
    },
  } as AuthenticatedRequest;
  const res = responseStub();
  let continued = false;

  requireRole('admin')(req, res.response, (() => { continued = true; }) as NextFunction);

  assert.equal(res.status(), 403);
  assert.equal(continued, false);
  assert.deepEqual(res.payload(), { error: 'forbidden' });
});

test('CSRF token is bound to the session token', () => {
  const firstSession = createSessionToken();
  const secondSession = createSessionToken();
  const token = createCsrfToken(firstSession, authConfig.sessionSecret);

  assert.equal(isValidCsrfToken(firstSession, token, authConfig.sessionSecret), true);
  assert.equal(isValidCsrfToken(secondSession, token, authConfig.sessionSecret), false);
});
