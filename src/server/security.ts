import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { hash, verify } from '@node-rs/argon2';
import { NextFunction, Request, Response } from 'express';
import { Pool } from 'pg';
import { isApprovedAdminEmail } from './adminAllowlist';

export type AppRole = 'student' | 'admin';

export interface AuthenticatedUser {
  id: string;
  loginId: string;
  role: AppRole;
  name: string;
  sessionId: string;
  mustChangePassword: boolean;
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthenticatedUser;
  csrfToken?: string;
}

export interface AuthConfig {
  sessionSecret: string;
  secureCookies: boolean;
}

type SessionLookupObserver = (req: AuthenticatedRequest, res: Response, durationMs: number) => void;

const SESSION_COOKIE = 'tt_session';
const SESSION_TTL_SECONDS = 12 * 60 * 60;
const ARGON2ID_ALGORITHM = 2;
const EMAIL_LOGIN_ID_PATTERN = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const ARGON2_OPTIONS = {
  algorithm: ARGON2ID_ALGORITHM,
  memoryCost: 65_536,
  timeCost: 3,
  parallelism: 1,
  outputLen: 32,
} as const;

export function isValidLoginId(value: string): boolean {
  return /^[A-Za-z0-9._:-]{1,128}$/.test(value)
    || (value.length <= 128 && EMAIL_LOGIN_ID_PATTERN.test(value));
}

export async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  return verify(passwordHash, password);
}

export function createSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function digestSessionToken(token: string): Buffer {
  return createHash('sha256').update(token).digest();
}

export function createCsrfToken(token: string, secret: string): string {
  return createHmac('sha256', secret).update(`csrf:${token}`).digest('base64url');
}

export function isValidCsrfToken(token: string, supplied: string | undefined, secret: string): boolean {
  if (!supplied || !/^[A-Za-z0-9_-]{43}$/.test(supplied)) return false;
  const expected = createCsrfToken(token, secret);
  return timingSafeEqual(Buffer.from(expected), Buffer.from(supplied));
}

export function getSessionCookie(req: Request): string | null {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;

  const prefix = `${SESSION_COOKIE}=`;
  const cookie = cookieHeader.split(';').map(part => part.trim()).find(part => part.startsWith(prefix));
  if (!cookie) return null;

  const token = cookie.slice(prefix.length);
  return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
}

export function setSessionCookie(res: Response, token: string, secure: boolean): void {
  const secureAttribute = secure ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${SESSION_TTL_SECONDS}${secureAttribute}`,
  );
}

export function clearSessionCookie(res: Response, secure: boolean): void {
  const secureAttribute = secure ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0${secureAttribute}`,
  );
}

export function requireAuthenticatedUser(
  pool: Pool,
  config: AuthConfig,
  observeSessionLookup?: SessionLookupObserver,
) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const token = getSessionCookie(req);
    if (!token) {
      res.status(401).json({ error: 'authentication_required' });
      return;
    }

    try {
      const lookupStartedAt = performance.now();
      const sessionLookup = await pool.query<{
        session_id: string;
        user_id: string;
        login_id: string;
        role: AppRole;
        given_name: string | null;
        family_name: string | null;
        preferred_name: string | null;
        must_change_password: boolean;
      }>(
        `SELECT s.session_id, u.user_id, u.login_id, u.role, u.must_change_password,
                p.given_name, p.family_name, p.preferred_name
           FROM talenttrack.auth_sessions s
           JOIN talenttrack.app_users u ON u.user_id = s.user_id
           LEFT JOIN talenttrack.student_profiles p ON p.user_id = u.user_id
          WHERE s.token_digest = $1
            AND s.revoked_at IS NULL
            AND s.expires_at > CURRENT_TIMESTAMP
            AND u.account_status = 'active'
            AND (u.locked_until IS NULL OR u.locked_until <= CURRENT_TIMESTAMP)`,
        [digestSessionToken(token)],
      );
      observeSessionLookup?.(req, res, performance.now() - lookupStartedAt);
      const { rows } = sessionLookup;
      const record = rows[0];
      if (!record) {
        res.status(401).json({ error: 'authentication_required' });
        return;
      }
      if (record.role === 'admin' && !isApprovedAdminEmail(record.login_id)) {
        res.status(401).json({ error: 'authentication_required' });
        return;
      }

      req.authUser = {
        id: record.user_id,
        loginId: record.login_id,
        role: record.role,
        sessionId: record.session_id,
        mustChangePassword: record.must_change_password,
        name: record.role === 'student'
          ? record.preferred_name || [record.given_name, record.family_name].filter(Boolean).join(' ')
          : record.login_id,
      };
      req.csrfToken = createCsrfToken(token, config.sessionSecret);
      void pool.query(
        `UPDATE talenttrack.auth_sessions
            SET last_seen_at = CURRENT_TIMESTAMP
          WHERE session_id = $1
            AND (last_seen_at IS NULL OR last_seen_at < CURRENT_TIMESTAMP - INTERVAL '2 minutes')`,
        [record.session_id],
      ).catch(() => {
        console.error('Could not update the authenticated session activity timestamp.');
      });

      next();
    } catch {
      console.error('[Authentication session restoration failed]');
      res.status(503).json({ error: 'authentication_unavailable' });
    }
  };
}

export function requireRole(role: AppRole) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'authentication_required' });
      return;
    }
    if (req.authUser.role !== role) {
      res.status(403).json({ error: 'forbidden' });
      return;
    }
    if (role === 'admin' && !isApprovedAdminEmail(req.authUser.loginId)) {
      res.status(403).json({ error: 'forbidden' });
      return;
    }
    if (req.authUser.mustChangePassword) {
      res.status(403).json({ error: 'password_change_required' });
      return;
    }
    next();
  };
}

export function requireCsrf(config: AuthConfig) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      next();
      return;
    }
    const token = getSessionCookie(req);
    if (!token || !isValidCsrfToken(token, req.get('x-csrf-token'), config.sessionSecret)) {
      res.status(403).json({ error: 'csrf_validation_failed' });
      return;
    }
    next();
  };
}

export function requireSameOrigin(req: Request, res: Response): boolean {
  const origin = req.get('origin');
  if (!origin) return true;
  try {
    if (new URL(origin).host === req.get('host')) return true;
  } catch {
    // Invalid Origin values are rejected below.
  }
  res.status(403).json({ error: 'origin_not_allowed' });
  return false;
}

export function getSessionTtlSeconds(): number {
  return SESSION_TTL_SECONDS;
}
