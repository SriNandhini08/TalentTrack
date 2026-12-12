import { createCsrfToken } from './csrf';
import { argon2idPasswordCodec } from './password';
import { SessionManager } from './sessions';
import { isApprovedAdminEmail, normalizeAdminEmail } from '../adminAllowlist';
import type {
  AuthAccount,
  AuthConfig,
  AuthRepository,
  AuthenticatedUser,
  LoginResult,
  PasswordCodec,
  PublicAuthenticatedUser,
} from './types';

export const PASSWORD_MIN_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 1024;
const EMAIL_PATTERN = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

export type AuthErrorCode =
  | 'invalid_credentials'
  | 'authentication_required'
  | 'authentication_unavailable'
  | 'current_password_incorrect'
  | 'invalid_new_password';

export class AuthServiceError extends Error {
  constructor(readonly code: AuthErrorCode) {
    super(code);
    this.name = 'AuthServiceError';
  }
}

export interface AuthServiceOptions {
  passwordCodec?: PasswordCodec;
  now?: () => number;
  sessions?: SessionManager;
}

export function normalizeStudentId(value: string): string {
  return value.trim().normalize('NFKC').toLocaleUpperCase('en-US');
}

export { normalizeAdminEmail } from '../adminAllowlist';

export function isValidLoginId(value: string): boolean {
  return /^[A-Za-z0-9._:-]{1,128}$/.test(value)
    || (value.length <= 128 && EMAIL_PATTERN.test(value));
}

function isAccountLocked(account: AuthAccount, now: number): boolean {
  if (account.accountStatus === 'locked') return true;
  if (account.lockedUntil === null) return false;
  const lockedUntil = account.lockedUntil instanceof Date
    ? account.lockedUntil.getTime()
    : new Date(account.lockedUntil).getTime();
  return lockedUntil > now;
}

function publicUser(user: AuthenticatedUser): PublicAuthenticatedUser {
  const { sessionId: _sessionId, ...result } = user;
  return result;
}

export class AuthService {
  readonly sessions: SessionManager;
  private readonly passwordCodec: PasswordCodec;
  private readonly now: () => number;

  constructor(
    private readonly repository: AuthRepository,
    private readonly config: AuthConfig,
    options: AuthServiceOptions = {},
  ) {
    this.passwordCodec = options.passwordCodec ?? argon2idPasswordCodec;
    this.now = options.now ?? Date.now;
    this.sessions = options.sessions ?? new SessionManager(repository, config, { now: this.now });
  }

  loginAdmin(email: string, password: string): Promise<LoginResult> {
    return this.login('admin', email, password);
  }

  loginStudent(studentId: string, password: string): Promise<LoginResult> {
    return this.login('student', studentId, password);
  }

  async login(role: 'admin' | 'student', loginId: string, password: string): Promise<LoginResult> {
    if (password.length === 0 || password.length > MAX_PASSWORD_LENGTH) {
      throw new AuthServiceError('invalid_credentials');
    }

    let normalizedLoginId: string;
    if (role === 'admin') {
      const email = normalizeAdminEmail(loginId);
      if (!isApprovedAdminEmail(email)) {
        await this.passwordCodec.hashPassword(password);
        throw new AuthServiceError('invalid_credentials');
      }
      normalizedLoginId = normalizeStudentId(email);
    } else {
      normalizedLoginId = normalizeStudentId(loginId);
      if (!isValidLoginId(normalizedLoginId)) {
        throw new AuthServiceError('invalid_credentials');
      }
    }

    const account = await this.repository.findAccountByNormalizedLoginId(normalizedLoginId);
    const passwordMatches = account?.passwordHash
      ? await this.passwordCodec.verifyPassword(account.passwordHash, password)
      : (await this.passwordCodec.hashPassword(password), false);
    const roleMatches = account?.role === role;
    const accountEmailMatches = role !== 'admin' || Boolean(
      account
      && account.loginIdNormalized === normalizedLoginId
      && normalizeAdminEmail(account.loginId) === normalizeAdminEmail(loginId)
      && isApprovedAdminEmail(account.loginId),
    );
    const accountIsActive = account?.accountStatus === 'active';
    const accountIsUnlocked = account ? !isAccountLocked(account, this.now()) : false;

    if (
      !account
      || !roleMatches
      || !accountEmailMatches
      || !passwordMatches
      || !accountIsActive
      || !accountIsUnlocked
    ) {
      if (account && roleMatches) await this.repository.recordLoginFailure(account.id);
      throw new AuthServiceError('invalid_credentials');
    }

    if (!account.passwordHash) throw new AuthServiceError('invalid_credentials');
    const session = await this.sessions.create({
      id: account.id,
      loginId: account.loginId,
      loginIdNormalized: account.loginIdNormalized,
      role,
      passwordHash: account.passwordHash,
    });
    if (!session) {
      await this.repository.recordLoginFailure(account.id);
      throw new AuthServiceError('invalid_credentials');
    }

    const user: AuthenticatedUser = {
      id: account.id,
      loginId: account.loginId,
      role,
      name: account.name?.trim() || account.loginId,
      sessionId: session.sessionId,
      mustChangePassword: account.mustChangePassword,
    };
    return {
      user: publicUser(user),
      sessionToken: session.sessionToken,
      csrfToken: createCsrfToken(session.sessionToken, this.config.sessionSecret),
    };
  }

  restoreSession(sessionToken: string): Promise<AuthenticatedUser | null> {
    return this.sessions.validate(sessionToken);
  }

  logout(sessionId: string): Promise<void> {
    return this.sessions.revoke(sessionId);
  }

  async changePassword(
    user: AuthenticatedUser,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    if (
      currentPassword.length === 0
      || newPassword.length < PASSWORD_MIN_LENGTH
      || newPassword.length > MAX_PASSWORD_LENGTH
      || newPassword === currentPassword
    ) {
      throw new AuthServiceError('invalid_new_password');
    }

    const account = await this.repository.findAccountById(user.id);
    if (!account?.passwordHash || !await this.passwordCodec.verifyPassword(account.passwordHash, currentPassword)) {
      throw new AuthServiceError('current_password_incorrect');
    }

    const newPasswordHash = await this.passwordCodec.hashPassword(newPassword);
    const updated = await this.repository.updatePasswordAndRevokeOtherSessions(
      user.id,
      account.passwordHash,
      newPasswordHash,
      user.sessionId,
    );
    if (!updated) throw new AuthServiceError('current_password_incorrect');
  }
}

