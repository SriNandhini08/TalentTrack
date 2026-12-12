import type { Request } from 'express';

export type AuthRole = 'admin' | 'student';

export interface AuthConfig {
  sessionSecret: string;
  secureCookies: boolean;
}

export interface AuthAccount {
  id: string;
  loginId: string;
  loginIdNormalized: string;
  passwordHash: string | null;
  role: AuthRole | string;
  accountStatus: string;
  lockedUntil: Date | string | null;
  failedLoginCount: number;
  failedLoginWindowStartedAt: Date | string | null;
  mustChangePassword: boolean;
  name: string | null;
}

export interface AuthenticatedUser {
  id: string;
  loginId: string;
  role: AuthRole;
  name: string;
  sessionId: string;
  mustChangePassword: boolean;
}

export type PublicAuthenticatedUser = Omit<AuthenticatedUser, 'sessionId'>;

export interface AuthSessionRecord {
  sessionId: string;
  userId: string;
  loginId: string;
  role: AuthRole | string;
  accountStatus: string;
  lockedUntil: Date | string | null;
  mustChangePassword: boolean;
  name: string | null;
  expiresAt: Date | string;
  revokedAt: Date | string | null;
}

export interface CreateAuthSession {
  sessionId: string;
  userId: string;
  expectedLoginId: string;
  expectedLoginIdNormalized: string;
  role: AuthRole;
  expectedPasswordHash: string;
  tokenDigest: Buffer;
  expiresAt: Date;
}

export interface AuthRepository {
  findAccountByNormalizedLoginId(loginIdNormalized: string): Promise<AuthAccount | null>;
  findAccountById(userId: string): Promise<AuthAccount | null>;
  recordLoginFailure(userId: string): Promise<void>;
  createSessionForAccount(session: CreateAuthSession): Promise<boolean>;
  findSessionByTokenDigest(tokenDigest: Buffer): Promise<AuthSessionRecord | null>;
  touchSession(sessionId: string): Promise<void>;
  revokeSession(sessionId: string): Promise<void>;
  updatePasswordAndRevokeOtherSessions(
    userId: string,
    expectedPasswordHash: string,
    newPasswordHash: string,
    currentSessionId: string,
  ): Promise<boolean>;
}

export interface PasswordCodec {
  hashPassword(password: string): Promise<string>;
  verifyPassword(passwordHash: string, password: string): Promise<boolean>;
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthenticatedUser;
  csrfToken?: string;
  sessionToken?: string;
}

export interface LoginResult {
  user: PublicAuthenticatedUser;
  sessionToken: string;
  csrfToken: string;
}
