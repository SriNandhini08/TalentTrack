import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { hash as argon2Hash } from '@node-rs/argon2';
import express from 'express';
import type { Pool } from 'pg';
import { createLegacyCompatibilityAuthRouter } from '../src/server/authRoutes';
import {
  requireAuthenticatedUser as requireLegacyAuthenticatedUser,
  requireCsrf as requireLegacyCsrf,
} from '../src/server/security';
import { createIntegratedAuthRouter } from '../src/server/auth/integration';
import { requireRole as requireNewRole } from '../src/server/auth/middleware';
import {
  AuthService,
  AuthServiceError,
  normalizeAdminEmail,
  normalizeStudentId,
} from '../src/server/auth/service';
import {
  createCsrfToken,
  isValidCsrfToken,
  requireCsrf,
} from '../src/server/auth/csrf';
import { requireAuth, requireRole } from '../src/server/auth/middleware';
import { BoundedRateLimiter } from '../src/server/auth/rateLimit';
import { createAuthRouter } from '../src/server/auth/routes';
import {
  clearSessionCookie,
  createSessionToken,
  digestSessionToken,
  getSessionTtlSeconds,
  SESSION_COOKIE_NAME,
  SessionManager,
  setSessionCookie,
} from '../src/server/auth/sessions';
import { hashPassword, verifyPassword } from '../src/server/auth/password';
import type {
  AuthAccount,
  AuthConfig,
  AuthRepository,
  AuthSessionRecord,
  AuthenticatedUser,
  CreateAuthSession,
} from '../src/server/auth/types';

const config: AuthConfig = {
  sessionSecret: 'synthetic-session-secret-for-auth-module-tests',
  secureCookies: false,
};

const approvedAdmins = [
  'srinandhinigovindan@gmail.com',
  'expertguidance4u@gmail.com',
];

const syntheticPasswordCodec = {
  async hashPassword(password: string): Promise<string> {
    return `synthetic:${password}`;
  },
  async verifyPassword(passwordHash: string, password: string): Promise<boolean> {
    return passwordHash === `synthetic:${password}`;
  },
};

function account(
  loginId: string,
  role: 'admin' | 'student',
  overrides: Partial<AuthAccount> = {},
): AuthAccount {
  return {
    id: `${role}-user-${loginId}`,
    loginId,
    loginIdNormalized: normalizeStudentId(loginId),
    passwordHash: 'synthetic:correct-password',
    role,
    accountStatus: 'active',
    lockedUntil: null,
    failedLoginCount: 0,
    failedLoginWindowStartedAt: null,
    mustChangePassword: false,
    name: role === 'student' ? 'Synthetic Student' : loginId,
    ...overrides,
  };
}

function copyAccount(value: AuthAccount): AuthAccount {
  return {
    ...value,
    lockedUntil: value.lockedUntil instanceof Date ? new Date(value.lockedUntil) : value.lockedUntil,
    failedLoginWindowStartedAt: value.failedLoginWindowStartedAt instanceof Date
      ? new Date(value.failedLoginWindowStartedAt)
      : value.failedLoginWindowStartedAt,
  };
}

function dateNumber(value: Date | string): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

class MockAuthRepository implements AuthRepository {
  readonly accounts = new Map<string, AuthAccount>();
  readonly sessions = new Map<string, {
    tokenDigest: Buffer;
    userId: string;
    expiresAt: Date;
    revokedAt: Date | null;
    lastSeenAt: Date | null;
  }>();
  normalizedLookups = 0;
  now: () => number = Date.now;

  addAccount(value: AuthAccount): void {
    this.accounts.set(value.id, copyAccount(value));
  }

  async findAccountByNormalizedLoginId(loginIdNormalized: string): Promise<AuthAccount | null> {
    this.normalizedLookups += 1;
    const found = [...this.accounts.values()].find(value => value.loginIdNormalized === loginIdNormalized);
    return found ? copyAccount(found) : null;
  }

  async findAccountById(userId: string): Promise<AuthAccount | null> {
    const found = this.accounts.get(userId);
    return found ? copyAccount(found) : null;
  }

  async recordLoginFailure(userId: string): Promise<void> {
    const found = this.accounts.get(userId);
    if (!found) return;
    const now = this.now();
    const previousCount = found.failedLoginCount;
    const windowStart = found.failedLoginWindowStartedAt === null
      ? null
      : dateNumber(found.failedLoginWindowStartedAt);
    const activeWindow = windowStart !== null && windowStart >= now - 15 * 60 * 1000;

    if (!activeWindow) {
      found.failedLoginCount = 1;
      found.failedLoginWindowStartedAt = new Date(now);
    } else {
      found.failedLoginCount += 1;
    }
    if (previousCount >= 4 && activeWindow) found.lockedUntil = new Date(now + 15 * 60 * 1000);
  }

  async createSessionForAccount(session: CreateAuthSession): Promise<boolean> {
    const found = this.accounts.get(session.userId);
    if (
      !found
      || found.role !== session.role
      || found.accountStatus !== 'active'
      || found.loginId !== session.expectedLoginId
      || found.loginIdNormalized !== session.expectedLoginIdNormalized
      || found.passwordHash !== session.expectedPasswordHash
      || (found.lockedUntil !== null && dateNumber(found.lockedUntil) > this.now())
    ) return false;

    found.failedLoginCount = 0;
    found.failedLoginWindowStartedAt = null;
    found.lockedUntil = null;
    this.sessions.set(session.sessionId, {
      tokenDigest: Buffer.from(session.tokenDigest),
      userId: session.userId,
      expiresAt: new Date(session.expiresAt),
      revokedAt: null,
      lastSeenAt: null,
    });
    return true;
  }

  async findSessionByTokenDigest(tokenDigest: Buffer): Promise<AuthSessionRecord | null> {
    const stored = [...this.sessions.values()].find(value => value.tokenDigest.equals(tokenDigest));
    if (!stored) return null;
    const user = [...this.accounts.values()].find(value => value.id === stored.userId);
    if (!user) return null;
    return {
      sessionId: [...this.sessions.entries()].find(([, value]) => value === stored)?.[0] ?? '',
      userId: user.id,
      loginId: user.loginId,
      role: user.role,
      accountStatus: user.accountStatus,
      lockedUntil: user.lockedUntil,
      mustChangePassword: user.mustChangePassword,
      name: user.name,
      expiresAt: stored.expiresAt,
      revokedAt: stored.revokedAt,
    };
  }

  async touchSession(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (session) session.lastSeenAt = new Date(this.now());
  }

  async revokeSession(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (session && !session.revokedAt) session.revokedAt = new Date(this.now());
  }

  async updatePasswordAndRevokeOtherSessions(
    userId: string,
    expectedPasswordHash: string,
    newPasswordHash: string,
    currentSessionId: string,
  ): Promise<boolean> {
    const found = this.accounts.get(userId);
    if (!found || found.accountStatus !== 'active' || found.passwordHash !== expectedPasswordHash) return false;
    found.passwordHash = newPasswordHash;
    found.mustChangePassword = false;
    for (const [sessionId, session] of this.sessions) {
      if (session.userId === userId && sessionId !== currentSessionId && !session.revokedAt) {
        session.revokedAt = new Date(this.now());
      }
    }
    return true;
  }
}

function createService(repository: MockAuthRepository, now?: () => number): AuthService {
  return new AuthService(repository, config, {
    passwordCodec: syntheticPasswordCodec,
    ...(now ? { now } : {}),
  });
}

async function startAuthApp(
  repository: AuthRepository,
  options: Parameters<typeof createAuthRouter>[2] = {},
  authConfig: AuthConfig = config,
): Promise<{ server: Server; baseUrl: string; close: () => Promise<void> }> {
  const app = express();
  app.use(express.json());
  app.use(createAuthRouter(repository, authConfig, {
    service: { passwordCodec: syntheticPasswordCodec },
    ...options,
  }));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'not_found' }));
  const server = createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address() as AddressInfo;
  return {
    server,
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () => new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    }),
  };
}

function sessionCookie(response: Response): string {
  const value = response.headers.get('set-cookie');
  assert.ok(value);
  return value.split(';', 1)[0];
}

test('both approved administrator addresses authenticate with identical admin role', async () => {
  for (const email of approvedAdmins) {
    const repository = new MockAuthRepository();
    repository.addAccount(account(email, 'admin'));
    const service = createService(repository);
    const result = await service.loginAdmin(email, 'correct-password');
    assert.equal(result.user.role, 'admin');
    assert.equal(result.user.loginId, email);
    assert.ok(result.csrfToken.length > 0);

    const restored = await service.restoreSession(result.sessionToken);
    assert.ok(restored);
    const response = responseStub();
    let continued = false;
    requireRole('admin')(
      { authUser: restored } as import('../src/server/auth/types').AuthenticatedRequest,
      response.response,
      () => { continued = true; },
    );
    assert.equal(response.status(), 200);
    assert.equal(continued, true);
  }
});

test('admin email normalization accepts case and surrounding whitespace', async () => {
  for (const email of approvedAdmins) {
    const normalizedEmail = `  ${email.toUpperCase()} `;
    assert.equal(normalizeAdminEmail(normalizedEmail), email);
    const repository = new MockAuthRepository();
    repository.addAccount(account(email, 'admin'));
    const result = await createService(repository).loginAdmin(normalizedEmail, 'correct-password');
    assert.equal(result.user.role, 'admin');
  }
});

test('unapproved admin email is rejected before account lookup, even if a row exists', async () => {
  const repository = new MockAuthRepository();
  repository.addAccount(account('other-admin@example.test', 'admin'));
  await assert.rejects(
    createService(repository).loginAdmin('other-admin@example.test', 'correct-password'),
    error => error instanceof AuthServiceError && error.code === 'invalid_credentials',
  );
  assert.equal(repository.normalizedLookups, 0);
  assert.equal(repository.sessions.size, 0);
});

test('approved admin login cannot authenticate against a row with a different canonical email', async () => {
  const repository = new MockAuthRepository();
  repository.addAccount(account('other-admin@example.test', 'admin', {
    loginIdNormalized: normalizeStudentId(approvedAdmins[0]),
  }));
  await assert.rejects(
    createService(repository).loginAdmin(approvedAdmins[0], 'correct-password'),
    error => error instanceof AuthServiceError && error.code === 'invalid_credentials',
  );
  assert.equal(repository.sessions.size, 0);
});

test('unapproved admin with a valid existing session cannot restore or access an admin route', async () => {
  const repository = new MockAuthRepository();
  const unapprovedAdmin = account('other-admin@example.test', 'admin');
  repository.addAccount(unapprovedAdmin);
  const service = createService(repository);
  const sessionToken = createSessionToken();
  const sessionId = 'synthetic-existing-admin-session';
  assert.equal(await repository.createSessionForAccount({
    sessionId,
    userId: unapprovedAdmin.id,
    expectedLoginId: unapprovedAdmin.loginId,
    expectedLoginIdNormalized: unapprovedAdmin.loginIdNormalized,
    role: 'admin',
    expectedPasswordHash: unapprovedAdmin.passwordHash!,
    tokenDigest: digestSessionToken(sessionToken),
    expiresAt: new Date(Date.now() + getSessionTtlSeconds() * 1000),
  }), true);
  assert.equal(await service.restoreSession(sessionToken), null);

  const response = responseStub();
  const request = {
    method: 'GET',
    headers: { cookie: `${SESSION_COOKIE_NAME}=${sessionToken}` },
    get: () => undefined,
  } as unknown as import('../src/server/auth/types').AuthenticatedRequest;
  let continued = false;
  await requireAuth(service.sessions, config)(request, response.response, () => {
    requireRole('admin')(request, response.response, () => { continued = true; });
  });
  assert.equal(response.status(), 401);
  assert.equal(continued, false);

  const roleResponse = responseStub();
  requireRole('admin')(
    {
      authUser: {
        id: unapprovedAdmin.id,
        loginId: unapprovedAdmin.loginId,
        role: 'admin',
        name: unapprovedAdmin.loginId,
        sessionId,
        mustChangePassword: false,
      },
    } as import('../src/server/auth/types').AuthenticatedRequest,
    roleResponse.response,
    () => { continued = true; },
  );
  assert.equal(roleResponse.status(), 403);
  assert.equal(continued, false);
});

test('incorrect and missing admin accounts return the same generic service error', async () => {
  const repository = new MockAuthRepository();
  repository.addAccount(account(approvedAdmins[0], 'admin'));
  const service = createService(repository);

  await assert.rejects(
    service.loginAdmin(approvedAdmins[0], 'wrong-password'),
    error => error instanceof AuthServiceError && error.code === 'invalid_credentials',
  );
  await assert.rejects(
    service.loginAdmin(approvedAdmins[1], 'wrong-password'),
    error => error instanceof AuthServiceError && error.code === 'invalid_credentials',
  );
  assert.equal(repository.accounts.get(`admin-user-${approvedAdmins[0]}`)?.failedLoginCount, 1);
});

test('student IDs retain trim, NFKC, and uppercase lookup normalization', async () => {
  assert.equal(normalizeStudentId('  student-1  '), 'STUDENT-1');
  const repository = new MockAuthRepository();
  repository.addAccount(account('student-1', 'student'));
  const result = await createService(repository).loginStudent(' student-1 ', 'correct-password');
  assert.equal(result.user.role, 'student');
  assert.equal(result.user.loginId, 'student-1');
});

test('students cannot authenticate through the admin endpoint', async () => {
  const repository = new MockAuthRepository();
  repository.addAccount(account('student-1', 'student'));
  await assert.rejects(
    createService(repository).loginAdmin('student-1', 'correct-password'),
    error => error instanceof AuthServiceError && error.code === 'invalid_credentials',
  );
  assert.equal(repository.sessions.size, 0);
});

test('incorrect student passwords increment the existing failure counter', async () => {
  const repository = new MockAuthRepository();
  repository.addAccount(account('student-1', 'student'));
  await assert.rejects(
    createService(repository).loginStudent('student-1', 'wrong-password'),
    error => error instanceof AuthServiceError && error.code === 'invalid_credentials',
  );
  assert.equal(repository.accounts.get('student-user-student-1')?.failedLoginCount, 1);
});

test('inactive and locked accounts fail generically and record known-account failures', async () => {
  const now = Date.now();
  const repository = new MockAuthRepository();
  repository.now = () => now;
  repository.addAccount(account('inactive-student', 'student', { accountStatus: 'disabled' }));
  repository.addAccount(account('locked-student', 'student', { lockedUntil: new Date(now + 60_000) }));
  const service = createService(repository, () => now);

  for (const id of ['inactive-student', 'locked-student']) {
    await assert.rejects(
      service.loginStudent(id, 'correct-password'),
      error => error instanceof AuthServiceError && error.code === 'invalid_credentials',
    );
    assert.equal(repository.accounts.get(`student-user-${id}`)?.failedLoginCount, 1);
  }
});

test('the fifth failed attempt locks the account for the existing 15-minute window', async () => {
  const now = Date.now();
  const repository = new MockAuthRepository();
  repository.now = () => now;
  repository.addAccount(account('student-1', 'student'));
  const service = createService(repository, () => now);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    await assert.rejects(
      service.loginStudent('student-1', 'wrong-password'),
      error => error instanceof AuthServiceError && error.code === 'invalid_credentials',
    );
  }
  const locked = repository.accounts.get('student-user-student-1');
  assert.equal(locked?.failedLoginCount, 5);
  assert.equal(locked?.lockedUntil instanceof Date, true);
  assert.equal(dateNumber(locked!.lockedUntil as Date) - now, 15 * 60 * 1000);
});

test('successful login resets failed-login and lockout fields atomically with session creation', async () => {
  const repository = new MockAuthRepository();
  repository.addAccount(account('student-1', 'student', {
    failedLoginCount: 4,
    failedLoginWindowStartedAt: new Date(Date.now() - 10_000),
    lockedUntil: new Date(Date.now() - 1_000),
  }));
  await createService(repository).loginStudent('student-1', 'correct-password');
  const updated = repository.accounts.get('student-user-student-1');
  assert.equal(updated?.failedLoginCount, 0);
  assert.equal(updated?.failedLoginWindowStartedAt, null);
  assert.equal(updated?.lockedUntil, null);
});

test('Argon2id hashes verify with the configured legacy-compatible parameters', async () => {
  const legacyEncoded = await argon2Hash('synthetic-password-for-argon-test', {
    algorithm: 2,
    memoryCost: 65_536,
    timeCost: 3,
    parallelism: 1,
    outputLen: 32,
  });
  const encoded = await hashPassword('synthetic-password-for-argon-test');
  assert.ok(encoded.startsWith('$argon2id$'));
  assert.equal(await verifyPassword(encoded, 'synthetic-password-for-argon-test'), true);
  assert.equal(await verifyPassword(encoded, 'different-password'), false);
  assert.equal(await verifyPassword(legacyEncoded, 'synthetic-password-for-argon-test'), true);
});

test('sessions store only the SHA-256 token digest and use the 12-hour lifetime', async () => {
  const repository = new MockAuthRepository();
  repository.addAccount(account('student-1', 'student'));
  const result = await createService(repository).loginStudent('student-1', 'correct-password');
  const stored = repository.sessions.get([...repository.sessions.keys()][0]);
  assert.ok(stored);
  assert.equal(Buffer.isBuffer(stored.tokenDigest), true);
  assert.equal(stored.tokenDigest.equals(digestSessionToken(result.sessionToken)), true);
  assert.equal(stored.tokenDigest.toString('base64url') === result.sessionToken, false);
  assert.equal(getSessionTtlSeconds(), 12 * 60 * 60);
});

test('expired sessions fail validation', async () => {
  let now = 1_000_000;
  const repository = new MockAuthRepository();
  repository.now = () => now;
  repository.addAccount(account('student-1', 'student'));
  const manager = new SessionManager(repository, config, { now: () => now });
  const created = await manager.create({
    id: 'student-user-student-1',
    loginId: 'student-1',
    loginIdNormalized: 'STUDENT-1',
    role: 'student',
    passwordHash: 'synthetic:correct-password',
  });
  assert.ok(created);
  now += getSessionTtlSeconds() * 1000;
  assert.equal(await manager.validate(created.sessionToken), null);
});

test('session revocation prevents subsequent validation', async () => {
  const repository = new MockAuthRepository();
  repository.addAccount(account('student-1', 'student'));
  const service = createService(repository);
  const login = await service.loginStudent('student-1', 'correct-password');
  const storedSessionId = [...repository.sessions.keys()][0];
  await service.logout(storedSessionId);
  assert.equal(await service.restoreSession(login.sessionToken), null);
});

test('session cookies preserve HttpOnly, SameSite, path, expiry, and production Secure flags', () => {
  const headers = new Map<string, string>();
  const response = {
    setHeader(name: string, value: string) {
      headers.set(name, value);
    },
  } as unknown as import('express').Response;

  setSessionCookie(response, 'A'.repeat(43), true);
  const secureCookie = headers.get('Set-Cookie') ?? '';
  assert.ok(secureCookie.includes('HttpOnly'));
  assert.ok(secureCookie.includes('Path=/'));
  assert.ok(secureCookie.includes('SameSite=Strict'));
  assert.ok(secureCookie.includes('Max-Age=43200'));
  assert.ok(secureCookie.includes('Secure'));

  clearSessionCookie(response, false);
  const clearedCookie = headers.get('Set-Cookie') ?? '';
  assert.ok(clearedCookie.includes('Max-Age=0'));
  assert.ok(clearedCookie.includes('SameSite=Strict'));
  assert.equal(clearedCookie.includes('Secure'), false);
});

test('CSRF validation binds a token to the session and rejects missing or mismatched tokens', () => {
  const sessionToken = 'B'.repeat(43);
  const token = createCsrfToken(sessionToken, config.sessionSecret);
  assert.equal(isValidCsrfToken(sessionToken, token, config.sessionSecret), true);
  assert.equal(isValidCsrfToken(sessionToken, undefined, config.sessionSecret), false);
  assert.equal(isValidCsrfToken('C'.repeat(43), token, config.sessionSecret), false);
});

test('bounded rate limiting blocks repeated requests and expires old buckets', () => {
  let now = 0;
  const limiter = new BoundedRateLimiter({
    windowMs: 1_000,
    maxRequests: 2,
    maxEntries: 2,
    now: () => now,
  });
  assert.equal(limiter.consume('client-a').allowed, true);
  assert.equal(limiter.consume('client-a').allowed, true);
  assert.equal(limiter.consume('client-a').allowed, false);
  assert.equal(limiter.consume('client-b').allowed, true);
  assert.equal(limiter.consume('client-c').allowed, false);
  now = 1_000;
  assert.equal(limiter.consume('client-c').allowed, true);
});

function responseStub() {
  let statusCode = 200;
  let payload: unknown;
  return {
    response: {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(value: unknown) {
        payload = value;
        return this;
      },
    } as unknown as import('express').Response,
    status: () => statusCode,
    payload: () => payload,
  };
}

test('role middleware separates admins and students and enforces forced password changes', () => {
  const student: AuthenticatedUser = {
    id: 'student-1',
    loginId: 'student-1',
    role: 'student',
    name: 'Student',
    sessionId: 'session-1',
    mustChangePassword: false,
  };
  const admin: AuthenticatedUser = { ...student, role: 'admin', loginId: approvedAdmins[0] };
  for (const [user, requiredRole] of [[student, 'admin'], [admin, 'student']] as const) {
    const response = responseStub();
    let continued = false;
    requireRole(requiredRole)(
      { authUser: user } as import('../src/server/auth/types').AuthenticatedRequest,
      response.response,
      () => { continued = true; },
    );
    assert.equal(response.status(), 403);
    assert.equal(continued, false);
  }

  const studentResponse = responseStub();
  let studentContinued = false;
  requireRole('student')(
    { authUser: student } as import('../src/server/auth/types').AuthenticatedRequest,
    studentResponse.response,
    () => { studentContinued = true; },
  );
  assert.equal(studentContinued, true);

  const forcedChangeResponse = responseStub();
  let forcedChangeContinued = false;
  requireRole('student')(
    { authUser: { ...student, mustChangePassword: true } } as import('../src/server/auth/types').AuthenticatedRequest,
    forcedChangeResponse.response,
    () => { forcedChangeContinued = true; },
  );
  assert.equal(forcedChangeResponse.payload() && (forcedChangeResponse.payload() as { error: string }).error, 'password_change_required');
  assert.equal(forcedChangeContinued, false);
});

test('requireCsrf rejects authenticated writes without the expected header', () => {
  const response = responseStub();
  let continued = false;
  const request = {
    method: 'POST',
    headers: { cookie: `${SESSION_COOKIE_NAME}=${'D'.repeat(43)}` },
    get: (name: string) => name.toLowerCase() === 'x-csrf-token' ? undefined : undefined,
  } as unknown as import('../src/server/auth/types').AuthenticatedRequest;
  requireCsrf(config)(request, response.response, () => { continued = true; });
  assert.equal(response.status(), 403);
  assert.equal(continued, false);
});

test('router returns generic login errors and never exposes a public admin registration route', async t => {
  const repository = new MockAuthRepository();
  repository.addAccount(account(approvedAdmins[0], 'admin'));
  const app = await startAuthApp(repository);
  t.after(app.close);

  const missing = await fetch(`${app.baseUrl}/api/auth/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: approvedAdmins[1], password: 'correct-password' }),
  });
  const incorrect = await fetch(`${app.baseUrl}/api/auth/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: approvedAdmins[0], password: 'wrong-password' }),
  });
  assert.equal(missing.status, 401);
  assert.equal(incorrect.status, 401);
  assert.deepEqual(await missing.json(), { error: 'invalid_credentials' });
  assert.deepEqual(await incorrect.json(), { error: 'invalid_credentials' });

  const registration = await fetch(`${app.baseUrl}/api/auth/admin/register`, { method: 'POST' });
  assert.equal(registration.status, 404);
});

test('login routes preserve legacy 400 responses for malformed credentials', async t => {
  const repository = new MockAuthRepository();
  const app = await startAuthApp(repository);
  t.after(app.close);

  const invalidAdmin = await fetch(`${app.baseUrl}/api/auth/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: '***', password: 'some-password' }),
  });
  const invalidStudent = await fetch(`${app.baseUrl}/api/auth/student/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ loginId: '***', password: 'some-password' }),
  });
  assert.equal(invalidAdmin.status, 400);
  assert.equal(invalidStudent.status, 400);
  assert.deepEqual(await invalidAdmin.json(), { error: 'invalid_credentials' });
  assert.deepEqual(await invalidStudent.json(), { error: 'invalid_credentials' });
});

test('login and session restoration return the canonical user and CSRF contract', async t => {
  const repository = new MockAuthRepository();
  repository.addAccount(account(approvedAdmins[0], 'admin'));
  const app = await startAuthApp(repository);
  t.after(app.close);

  const login = await fetch(`${app.baseUrl}/api/auth/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: approvedAdmins[0], password: 'correct-password' }),
  });
  assert.equal(login.status, 200);
  const loginPayload = await login.json() as { user: { role: string; loginId: string }; csrfToken: string };
  assert.equal(loginPayload.user.role, 'admin');
  assert.equal(loginPayload.user.loginId, approvedAdmins[0]);
  assert.ok(loginPayload.csrfToken);
  const cookie = sessionCookie(login);
  assert.ok(cookie.startsWith(`${SESSION_COOKIE_NAME}=`));
  const token = cookie.slice(`${SESSION_COOKIE_NAME}=`.length);
  assert.equal(token.length, 43);
  assert.ok(await new SessionManager(repository, config).validate(token));

  const restored = await fetch(`${app.baseUrl}/api/auth/me`, { headers: { Cookie: cookie } });
  assert.equal(restored.status, 200);
  const restoredPayload = await restored.json() as { user: { role: string }; csrfToken: string };
  assert.equal(restoredPayload.user.role, 'admin');
  assert.equal(restoredPayload.csrfToken, loginPayload.csrfToken);
});

test('logout requires CSRF, revokes the session, and clears its cookie', async t => {
  const repository = new MockAuthRepository();
  repository.addAccount(account('student-1', 'student'));
  const app = await startAuthApp(repository);
  t.after(app.close);

  const login = await fetch(`${app.baseUrl}/api/auth/student/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ loginId: 'student-1', password: 'correct-password' }),
  });
  const loginPayload = await login.json() as { csrfToken: string };
  const cookie = sessionCookie(login);
  const missingCsrf = await fetch(`${app.baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { Cookie: cookie },
  });
  assert.equal(missingCsrf.status, 403);

  const logout = await fetch(`${app.baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { Cookie: cookie, 'X-CSRF-Token': loginPayload.csrfToken },
  });
  assert.equal(logout.status, 204);
  assert.ok(logout.headers.get('set-cookie')?.includes('Max-Age=0'));
  const restored = await fetch(`${app.baseUrl}/api/auth/me`, { headers: { Cookie: cookie } });
  assert.equal(restored.status, 401);
});

test('forced-password-change users can change their password but cannot pass role gates', async t => {
  const repository = new MockAuthRepository();
  repository.addAccount(account('student-1', 'student', { mustChangePassword: true }));
  const app = await startAuthApp(repository);
  t.after(app.close);

  const login = await fetch(`${app.baseUrl}/api/auth/student/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ loginId: 'student-1', password: 'correct-password' }),
  });
  const payload = await login.json() as { csrfToken: string };
  const cookie = sessionCookie(login);
  const csrfBlocked = await fetch(`${app.baseUrl}/api/auth/change-password`, {
    method: 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword: 'correct-password', newPassword: 'new-secure-password' }),
  });
  assert.equal(csrfBlocked.status, 403);

  const changed = await fetch(`${app.baseUrl}/api/auth/change-password`, {
    method: 'POST',
    headers: { Cookie: cookie, 'X-CSRF-Token': payload.csrfToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword: 'correct-password', newPassword: 'new-secure-password' }),
  });
  assert.equal(changed.status, 204);
  assert.equal(repository.accounts.get('student-user-student-1')?.mustChangePassword, false);
});

test('login throttling is bounded and returns a generic rate-limit response', async t => {
  const repository = new MockAuthRepository();
  const app = await startAuthApp(repository, { rateLimit: { maxRequests: 1, windowMs: 60_000, maxEntries: 10 } });
  t.after(app.close);

  const first = await fetch(`${app.baseUrl}/api/auth/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  const second = await fetch(`${app.baseUrl}/api/auth/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(first.status, 400);
  assert.equal(second.status, 429);
  assert.deepEqual(await second.json(), { error: 'too_many_requests' });
});

test('student identity for protected features comes from the session, not a supplied student ID', async t => {
  const repository = new MockAuthRepository();
  repository.addAccount(account('student-1', 'student'));
  const service = createService(repository);
  const login = await service.loginStudent('student-1', 'correct-password');
  const app = express();
  app.get(
    '/protected/student/:studentId',
    requireAuth(service.sessions, config),
    requireRole('student'),
    (req, res) => {
      const request = req as import('../src/server/auth/types').AuthenticatedRequest;
      if (request.authUser?.id !== request.params.studentId) {
        res.status(403).json({ error: 'forbidden' });
        return;
      }
      res.status(200).json({ allowed: true });
    },
  );
  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  }));
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const otherStudent = await fetch(`${baseUrl}/protected/student/other-student`, {
    headers: { Cookie: `${SESSION_COOKIE_NAME}=${login.sessionToken}` },
  });
  assert.equal(otherStudent.status, 403);
  const ownStudent = await fetch(`${baseUrl}/protected/student/${login.user.id}`, {
    headers: { Cookie: `${SESSION_COOKIE_NAME}=${login.sessionToken}` },
  });
  assert.equal(ownStudent.status, 200);
});

test('the independent auth router does not claim guest demo or prediction routes', async t => {
  const repository = new MockAuthRepository();
  const app = await startAuthApp(repository);
  t.after(app.close);
  const demo = await fetch(`${app.baseUrl}/api/predict`, { method: 'POST' });
  assert.equal(demo.status, 404);
  assert.equal(repository.sessions.size, 0);
});

test('integrated auth router uses new auth endpoints and preserves legacy route authorization', async t => {
  const repository = new MockAuthRepository();
  for (const email of approvedAdmins) repository.addAccount(account(email, 'admin'));
  repository.addAccount(account('other-admin@example.test', 'admin'));
  repository.addAccount(account('student-1', 'student'));

  const legacyQueries: string[] = [];
  const pool = {
    async query(sql: string, values: readonly unknown[] = []) {
      legacyQueries.push(sql);
      if (sql.includes('FROM talenttrack.auth_sessions s')) {
        const digest = values[0];
        const entry = Buffer.isBuffer(digest)
          ? [...repository.sessions.entries()].find(([, session]) => session.tokenDigest.equals(digest))
          : undefined;
        const sessionId = entry?.[0];
        const user = entry ? repository.accounts.get(entry[1].userId) : undefined;
        return {
          rows: sessionId && user
            ? [{
              session_id: sessionId,
              user_id: user.id,
              login_id: user.loginId,
              role: user.role,
              must_change_password: user.mustChangePassword,
              given_name: null,
              family_name: null,
              preferred_name: null,
            }]
            : [],
          rowCount: sessionId && user ? 1 : 0,
        };
      }
      return { rows: [], rowCount: 1 };
    },
    async connect() {
      throw new Error('Authentication composition tests must not connect to PostgreSQL.');
    },
  } as unknown as Pool;

  const app = express();
  app.use(express.json());
  app.use(createIntegratedAuthRouter(repository, pool, config, undefined, {
    service: { passwordCodec: syntheticPasswordCodec },
  }));
  app.get(
    '/api/admin/auth-boundary-test',
    requireLegacyAuthenticatedUser(pool, config),
    requireNewRole('admin'),
    (_req, res) => res.status(200).json({ allowed: true }),
  );
  app.post(
    '/api/admin/auth-boundary-test',
    requireLegacyAuthenticatedUser(pool, config),
    requireNewRole('admin'),
    requireLegacyCsrf(config),
    (_req, res) => res.status(200).json({ allowed: true }),
  );
  app.use('/api', (_req, res) => res.status(404).json({ error: 'not_found' }));
  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  }));
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  for (const email of approvedAdmins) {
    const login = await fetch(`${baseUrl}/api/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'correct-password' }),
    });
    assert.equal(login.status, 200);
    const payload = await login.json() as { user: { loginId: string; role: string }; csrfToken: string };
    assert.equal(payload.user.loginId, email);
    assert.equal(payload.user.role, 'admin');
    assert.ok(payload.csrfToken);
    const cookie = sessionCookie(login);

    const restored = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookie } });
    assert.equal(restored.status, 200);

    const legacyProtectedRequest = await fetch(`${baseUrl}/api/admin/auth-boundary-test`, {
      headers: { Cookie: cookie },
    });
    assert.equal(legacyProtectedRequest.status, 200);

    const legacyWriteWithoutCsrf = await fetch(`${baseUrl}/api/admin/auth-boundary-test`, {
      method: 'POST',
      headers: { Cookie: cookie },
    });
    assert.equal(legacyWriteWithoutCsrf.status, 403);
    const legacyWrite = await fetch(`${baseUrl}/api/admin/auth-boundary-test`, {
      method: 'POST',
      headers: { Cookie: cookie, 'X-CSRF-Token': payload.csrfToken },
    });
    assert.equal(legacyWrite.status, 200);
  }

  const studentLogin = await fetch(`${baseUrl}/api/auth/student/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ loginId: 'student-1', password: 'correct-password' }),
  });
  assert.equal(studentLogin.status, 200);
  const studentProtectedRequest = await fetch(`${baseUrl}/api/admin/auth-boundary-test`, {
    headers: { Cookie: sessionCookie(studentLogin) },
  });
  assert.equal(studentProtectedRequest.status, 403);

  const legacySessionToken = createSessionToken();
  repository.sessions.set('legacy-approved-session', {
    tokenDigest: digestSessionToken(legacySessionToken),
    userId: `admin-user-${approvedAdmins[0]}`,
    expiresAt: new Date(Date.now() + getSessionTtlSeconds() * 1000),
    revokedAt: null,
    lastSeenAt: null,
  });
  const legacySessionRestore = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: `${SESSION_COOKIE_NAME}=${legacySessionToken}` },
  });
  assert.equal(legacySessionRestore.status, 200);

  const unapprovedToken = createSessionToken();
  const unapprovedId = 'admin-user-other-admin@example.test';
  repository.sessions.set('unapproved-existing-session', {
    tokenDigest: digestSessionToken(unapprovedToken),
    userId: unapprovedId,
    expiresAt: new Date(Date.now() + getSessionTtlSeconds() * 1000),
    revokedAt: null,
    lastSeenAt: null,
  });
  const unapprovedRestore = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: `${SESSION_COOKIE_NAME}=${unapprovedToken}` },
  });
  assert.equal(unapprovedRestore.status, 401);
});

test('legacy compatibility router retains only endpoints missing from the new router', async t => {
  const pool = {
    async query() {
      return { rows: [], rowCount: 0 };
    },
    async connect() {
      throw new Error('Compatibility route test must not connect to PostgreSQL.');
    },
  } as unknown as Pool;
  const app = express();
  app.use(express.json());
  app.use(createLegacyCompatibilityAuthRouter(pool, config));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'not_found' }));
  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  }));
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const legacyGoogle = await fetch(`${baseUrl}/api/auth/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: 'synthetic-token' }),
  });
  assert.equal(legacyGoogle.status, 503);
  assert.deepEqual(await legacyGoogle.json(), { error: 'google_auth_unavailable' });

  const genericLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(genericLogin.status, 400);

  const studentLogout = await fetch(`${baseUrl}/api/auth/student/logout`, { method: 'POST' });
  assert.equal(studentLogout.status, 401);

  for (const path of [
    '/api/auth/admin/login',
    '/api/auth/student/login',
    '/api/auth/me',
    '/api/auth/logout',
    '/api/auth/change-password',
  ]) {
    const response = await fetch(`${baseUrl}${path}`, { method: 'POST' });
    assert.equal(response.status, 404, `${path} must only be registered by the new router`);
  }
});

test('new router preserves the legacy password-change failure response', async t => {
  const repository = new MockAuthRepository();
  repository.addAccount(account('student-1', 'student'));
  repository.updatePasswordAndRevokeOtherSessions = async () => {
    throw new Error('synthetic repository failure');
  };
  const app = await startAuthApp(repository);
  t.after(app.close);

  const login = await fetch(`${app.baseUrl}/api/auth/student/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ loginId: 'student-1', password: 'correct-password' }),
  });
  const payload = await login.json() as { csrfToken: string };
  const response = await fetch(`${app.baseUrl}/api/auth/change-password`, {
    method: 'POST',
    headers: {
      Cookie: sessionCookie(login),
      'X-CSRF-Token': payload.csrfToken,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ currentPassword: 'correct-password', newPassword: 'new-secure-password' }),
  });
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'password_change_unavailable' });
});
