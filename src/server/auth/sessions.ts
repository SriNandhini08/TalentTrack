import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import type {
  AuthConfig,
  AuthRepository,
  AuthSessionRecord,
  AuthenticatedUser,
  CreateAuthSession,
} from './types';
import { isApprovedAdminEmail } from '../adminAllowlist';

export const SESSION_COOKIE_NAME = 'tt_session';
export const SESSION_TTL_SECONDS = 12 * 60 * 60;
const SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export interface SessionManagerOptions {
  now?: () => number;
  createToken?: () => string;
  createSessionId?: () => string;
}

export interface CreatedSession {
  sessionId: string;
  sessionToken: string;
}

function timestamp(value: Date | string): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

function isLocked(lockedUntil: Date | string | null, now: number): boolean {
  return lockedUntil !== null && timestamp(lockedUntil) > now;
}

export function createSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function digestSessionToken(token: string): Buffer {
  return createHash('sha256').update(token).digest();
}

export function getSessionCookie(req: Request): string | null {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;

  const prefix = `${SESSION_COOKIE_NAME}=`;
  const cookie = cookieHeader.split(';').map(part => part.trim()).find(part => part.startsWith(prefix));
  if (!cookie) return null;

  const token = cookie.slice(prefix.length);
  return SESSION_TOKEN_PATTERN.test(token) ? token : null;
}

export function setSessionCookie(res: Response, token: string, secure: boolean): void {
  const secureAttribute = secure ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${token}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${SESSION_TTL_SECONDS}${secureAttribute}`,
  );
}

export function clearSessionCookie(res: Response, secure: boolean): void {
  const secureAttribute = secure ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0${secureAttribute}`,
  );
}

export class SessionManager {
  private readonly now: () => number;
  private readonly makeToken: () => string;
  private readonly makeSessionId: () => string;

  constructor(
    private readonly repository: AuthRepository,
    private readonly config: AuthConfig,
    options: SessionManagerOptions = {},
  ) {
    this.now = options.now ?? Date.now;
    this.makeToken = options.createToken ?? createSessionToken;
    this.makeSessionId = options.createSessionId ?? randomUUID;
  }

  setCookie(res: Response, token: string): void {
    setSessionCookie(res, token, this.config.secureCookies);
  }

  clearCookie(res: Response): void {
    clearSessionCookie(res, this.config.secureCookies);
  }

  async create(account: {
    id: string;
    loginId: string;
    loginIdNormalized: string;
    role: 'admin' | 'student';
    passwordHash: string;
  }): Promise<CreatedSession | null> {
    if (account.role === 'admin' && !isApprovedAdminEmail(account.loginId)) return null;
    const sessionToken = this.makeToken();
    if (!SESSION_TOKEN_PATTERN.test(sessionToken)) {
      throw new Error('Session token generator returned an invalid token.');
    }
    const sessionId = this.makeSessionId();
    const session: CreateAuthSession = {
      sessionId,
      userId: account.id,
      expectedLoginId: account.loginId,
      expectedLoginIdNormalized: account.loginIdNormalized,
      role: account.role,
      expectedPasswordHash: account.passwordHash,
      tokenDigest: digestSessionToken(sessionToken),
      expiresAt: new Date(this.now() + SESSION_TTL_SECONDS * 1000),
    };
    if (!await this.repository.createSessionForAccount(session)) return null;
    return { sessionId, sessionToken };
  }

  async validate(sessionToken: string): Promise<AuthenticatedUser | null> {
    if (!SESSION_TOKEN_PATTERN.test(sessionToken)) return null;
    const record = await this.repository.findSessionByTokenDigest(digestSessionToken(sessionToken));
    if (!record || record.revokedAt !== null || timestamp(record.expiresAt) <= this.now()) return null;
    if (record.accountStatus !== 'active' || isLocked(record.lockedUntil, this.now())) return null;
    if (record.role !== 'admin' && record.role !== 'student') return null;
    if (record.role === 'admin' && !isApprovedAdminEmail(record.loginId)) return null;

    await this.repository.touchSession(record.sessionId);
    return {
      id: record.userId,
      loginId: record.loginId,
      role: record.role,
      name: record.name?.trim() || record.loginId,
      sessionId: record.sessionId,
      mustChangePassword: record.mustChangePassword,
    };
  }

  revoke(sessionId: string): Promise<void> {
    return this.repository.revokeSession(sessionId);
  }
}

export function getSessionTtlSeconds(): number {
  return SESSION_TTL_SECONDS;
}
