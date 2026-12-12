import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { Pool } from 'pg';
import {
  AuthConfig,
  AuthenticatedRequest,
  createCsrfToken,
  createSessionToken,
  digestSessionToken,
  getSessionTtlSeconds,
  hashPassword,
  isValidLoginId,
  requireAuthenticatedUser,
  requireCsrf,
  requireSameOrigin,
  setSessionCookie,
  clearSessionCookie,
  verifyPassword,
} from './security';
import { recordDiagnosticEvent } from './diagnostics';
import type { FirebaseAdminTokenVerifier } from './firebaseAdmin';
import { isApprovedAdminEmail, normalizeAdminEmail } from './adminAllowlist';

const PASSWORD_MIN_LENGTH = 12;

type LoginFailureCode =
  | 'auth_login_account_not_found'
  | 'auth_login_password_mismatch'
  | 'auth_login_missing_password_hash'
  | 'auth_login_account_inactive'
  | 'auth_login_account_locked'
  | 'auth_login_state_changed_after_verification';

type GoogleAuthDiagnosticCode =
  | 'auth_google_token_verification_failed'
  | 'auth_google_email_unverified'
  | 'auth_google_email_not_approved'
  | 'auth_google_uid_not_linked'
  | 'auth_google_uid_ambiguous'
  | 'auth_google_role_denied'
  | 'auth_google_account_inactive'
  | 'auth_google_uid_link_changed'
  | 'auth_google_uid_lookup_failed'
  | 'auth_google_session_creation_failed';

function normalizeLoginId(value: string): string {
  return value.trim().normalize('NFKC').toLocaleUpperCase('en-US');
}

function safeDiagnosticErrorCode(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? (error as { code?: unknown }).code
    : undefined;
  return typeof code === 'string' && /^[A-Za-z0-9/_-]{1,80}$/.test(code)
    ? code
    : 'unknown';
}

function safePostgresErrorField(
  error: unknown,
  field: 'column' | 'table' | 'schema',
): string | null {
  if (typeof error !== 'object' || error === null) return null;
  const value = Object.getOwnPropertyDescriptor(error, field)?.value;
  return typeof value === 'string' && /^[A-Za-z_][A-Za-z0-9_$]{0,62}$/.test(value)
    ? value
    : null;
}

async function recordGoogleAuthDiagnostic(
  pool: Pool,
  errorCode: GoogleAuthDiagnosticCode,
  safeMessage: string,
  affectedUserId?: string | null,
  details?: Record<string, string | number | boolean | null>,
): Promise<void> {
  const category = errorCode.includes('token')
    ? 'Google token verification'
    : errorCode.includes('uid')
      ? 'Google UID lookup'
      : errorCode.includes('session')
        ? 'Google session creation'
        : 'Google account policy';
  await recordDiagnosticEvent(pool, {
    service: 'authentication',
    category,
    severity: 'warning',
    errorCode,
    safeMessage,
    affectedUserId,
    details,
  });
}

async function recordLoginFailure(
  pool: Pool,
  userId: string | null,
  errorCode: LoginFailureCode,
): Promise<void> {
  await recordDiagnosticEvent(pool, {
    service: 'authentication',
    category: 'Authentication',
    severity: 'warning',
    errorCode,
    safeMessage: 'Login denied.',
    affectedUserId: userId,
  });
}

export function createAuthRouter(
  pool: Pool,
  config: AuthConfig,
  firebaseVerifier?: FirebaseAdminTokenVerifier,
  options: { includeCanonicalRoutes?: boolean } = {},
): Router {
  const router = Router();
  const canonicalRouter = Router();
  const authenticate = requireAuthenticatedUser(pool, config);
  const includeCanonicalRoutes = options.includeCanonicalRoutes !== false;

  router.post('/api/auth/google', async (req, res) => {
    if (!requireSameOrigin(req, res)) return;

    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken : '';
    if (!idToken) {
      res.status(400).json({ error: 'invalid_credentials' });
      return;
    }
    if (!firebaseVerifier) {
      res.status(503).json({ error: 'google_auth_unavailable' });
      return;
    }

    let identity: Awaited<ReturnType<FirebaseAdminTokenVerifier['verifyIdToken']>>;
    try {
      identity = await firebaseVerifier.verifyIdToken(idToken);
    } catch (error) {
      const errorCode = safeDiagnosticErrorCode(error);
      console.error('[Google authentication token verification failed]', { errorCode });
      await recordGoogleAuthDiagnostic(
        pool,
        'auth_google_token_verification_failed',
        'Google ID token verification failed.',
        null,
        { verifierErrorCode: errorCode },
      );
      res.status(401).json({ error: 'invalid_credentials' });
      return;
    }

    if (!identity.emailVerified) {
      await recordGoogleAuthDiagnostic(
        pool,
        'auth_google_email_unverified',
        'Google account email is not verified.',
      );
      res.status(401).json({ error: 'invalid_credentials' });
      return;
    }

    const verifiedEmail = identity.email ? normalizeAdminEmail(identity.email) : '';
    if (
      !verifiedEmail
      || !isApprovedAdminEmail(verifiedEmail)
      || !firebaseVerifier.allowedAdminEmails.has(verifiedEmail)
    ) {
      await recordGoogleAuthDiagnostic(
        pool,
        'auth_google_email_not_approved',
        'Google account email is not approved for administrator sign-in.',
      );
      res.status(401).json({ error: 'invalid_credentials' });
      return;
    }

    let failureStage: 'uid_lookup' | 'session_creation' = 'uid_lookup';
    try {
      const { rows } = await pool.query<{
        user_id: string;
        login_id: string;
        role: 'student' | 'admin';
        account_status: 'active' | 'disabled' | 'locked';
        locked_until: Date | null;
        must_change_password: boolean;
        given_name: string | null;
        family_name: string | null;
        preferred_name: string | null;
      }>(
        `SELECT u.user_id, u.login_id, u.role, u.account_status, u.locked_until, u.must_change_password,
                p.given_name, p.family_name, p.preferred_name
           FROM talenttrack.app_users u
           LEFT JOIN talenttrack.student_profiles p ON p.user_id = u.user_id
          WHERE u.firebase_uid = $1`,
        [identity.uid],
      );
      const user = rows[0];
      const isLocked = Boolean(user?.locked_until && new Date(user.locked_until).getTime() > Date.now());
      if (rows.length !== 1) {
        await recordGoogleAuthDiagnostic(
          pool,
          rows.length === 0 ? 'auth_google_uid_not_linked' : 'auth_google_uid_ambiguous',
          'Google account UID does not identify exactly one administrator account.',
        );
        res.status(401).json({ error: 'invalid_credentials' });
        return;
      }
      if (user.role !== 'admin') {
        await recordGoogleAuthDiagnostic(
          pool,
          'auth_google_role_denied',
          'Google UID is linked to a non-administrator account.',
          user.user_id,
        );
        res.status(401).json({ error: 'invalid_credentials' });
        return;
      }
      if (normalizeAdminEmail(user.login_id) !== verifiedEmail
        || !isApprovedAdminEmail(user.login_id)) {
        await recordGoogleAuthDiagnostic(
          pool,
          'auth_google_email_not_approved',
          'Google account email does not match the approved administrator account.',
          user.user_id,
        );
        res.status(401).json({ error: 'invalid_credentials' });
        return;
      }
      if (user.account_status !== 'active' || isLocked) {
        await recordGoogleAuthDiagnostic(
          pool,
          'auth_google_account_inactive',
          'Google UID is linked to an inactive administrator account.',
          user.user_id,
        );
        res.status(401).json({ error: 'invalid_credentials' });
        return;
      }

      failureStage = 'session_creation';
      const sessionToken = createSessionToken();
      const sessionId = randomUUID();
      const expiresAt = new Date(Date.now() + getSessionTtlSeconds() * 1000);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const activeUser = await client.query(
          `UPDATE talenttrack.app_users
              SET failed_login_count = 0,
                  failed_login_window_started_at = NULL,
                  locked_until = NULL,
                  updated_at = CURRENT_TIMESTAMP
            WHERE user_id = $1
              AND firebase_uid = $2
              AND role = 'admin'
              AND account_status = 'active'
              AND login_id = $3
              AND login_id_normalized = $4
              AND (locked_until IS NULL OR locked_until <= CURRENT_TIMESTAMP)
            RETURNING user_id`,
          [user.user_id, identity.uid, user.login_id, normalizeLoginId(verifiedEmail)],
        );
        if (activeUser.rowCount !== 1) {
          await client.query('ROLLBACK');
          await recordGoogleAuthDiagnostic(
            pool,
            'auth_google_uid_link_changed',
            'Administrator account state changed during Google sign-in.',
            user.user_id,
          );
          res.status(401).json({ error: 'invalid_credentials' });
          return;
        }
        await client.query(
          `INSERT INTO talenttrack.auth_sessions
             (session_id, user_id, token_digest, expires_at, last_seen_at)
           VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)`,
          [sessionId, user.user_id, digestSessionToken(sessionToken), expiresAt],
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }

      setSessionCookie(res, sessionToken, config.secureCookies);
      res.set('Cache-Control', 'no-store');
      res.json({
        user: {
          id: user.user_id,
          loginId: user.login_id,
          role: user.role,
          name: user.login_id,
          mustChangePassword: false,
        },
        csrfToken: createCsrfToken(sessionToken, config.sessionSecret),
      });
    } catch (error) {
      const errorCode = safeDiagnosticErrorCode(error);
      const diagnosticCode = failureStage === 'uid_lookup'
        ? 'auth_google_uid_lookup_failed'
        : 'auth_google_session_creation_failed';
      const databaseErrorDetails = {
        databaseErrorCode: errorCode,
        databaseErrorColumn: safePostgresErrorField(error, 'column'),
        databaseErrorTable: safePostgresErrorField(error, 'table'),
        databaseErrorSchema: safePostgresErrorField(error, 'schema'),
      };
      console.error(`[Google authentication ${failureStage} failed]`, databaseErrorDetails);
      await recordGoogleAuthDiagnostic(
        pool,
        diagnosticCode,
        failureStage === 'uid_lookup'
          ? 'Google UID lookup failed.'
          : 'Google administrator session creation failed.',
        null,
        databaseErrorDetails,
      );
      res.status(503).json({ error: 'authentication_unavailable' });
    }
  });

  canonicalRouter.post('/api/auth/student/login', async (req, res) => {
    if (!requireSameOrigin(req, res)) return;

    const loginId = typeof req.body?.loginId === 'string' ? req.body.loginId : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const normalizedLoginId = normalizeLoginId(loginId);
    if (!isValidLoginId(normalizedLoginId) || password.length === 0 || password.length > 1024) {
      res.status(400).json({ error: 'invalid_credentials' });
      return;
    }

    try {
      const { rows } = await pool.query<{
        user_id: string;
        login_id: string;
        password_hash: string | null;
        role: 'student' | 'admin';
        account_status: 'active' | 'disabled' | 'locked';
        locked_until: Date | null;
        must_change_password: boolean;
        given_name: string | null;
        family_name: string | null;
        preferred_name: string | null;
      }>(
        `SELECT u.user_id, u.login_id, u.password_hash, u.role, u.account_status, u.locked_until,
                u.must_change_password,
                p.given_name, p.family_name, p.preferred_name
           FROM talenttrack.app_users u
           LEFT JOIN talenttrack.student_profiles p ON p.user_id = u.user_id
          WHERE u.login_id_normalized = $1 AND u.role = 'student'`,
        [normalizedLoginId],
      );
      const user = rows[0];
      const validPassword = user?.password_hash
        ? await verifyPassword(user.password_hash, password)
        : (await hashPassword(password), false);
      const isLocked = Boolean(user?.locked_until && new Date(user.locked_until).getTime() > Date.now());
      if (!user
        || user.role !== 'student'
        || !user.password_hash
        || !validPassword
        || user.account_status !== 'active'
        || isLocked) {
        const errorCode: LoginFailureCode = !user || user.role !== 'student'
            ? 'auth_login_account_not_found'
            : !user.password_hash
              ? 'auth_login_missing_password_hash'
              : user.account_status === 'locked' || isLocked
                ? 'auth_login_account_locked'
                : user.account_status !== 'active'
                  ? 'auth_login_account_inactive'
                  : 'auth_login_password_mismatch';
        if (user) {
          await pool.query(
            `UPDATE talenttrack.app_users
                SET failed_login_count = CASE
                      WHEN failed_login_window_started_at IS NULL
                        OR failed_login_window_started_at < CURRENT_TIMESTAMP - INTERVAL '15 minutes'
                      THEN 1 ELSE failed_login_count + 1
                    END,
                    failed_login_window_started_at = CASE
                      WHEN failed_login_window_started_at IS NULL
                        OR failed_login_window_started_at < CURRENT_TIMESTAMP - INTERVAL '15 minutes'
                      THEN CURRENT_TIMESTAMP ELSE failed_login_window_started_at
                    END,
                    locked_until = CASE
                      WHEN failed_login_count >= 4
                        AND failed_login_window_started_at >= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
                      THEN CURRENT_TIMESTAMP + INTERVAL '15 minutes'
                      ELSE locked_until
                    END,
                    updated_at = CURRENT_TIMESTAMP
              WHERE user_id = $1`,
            [user.user_id],
          );
        }
        await recordLoginFailure(pool, user?.user_id ?? null, errorCode);
        res.status(401).json({ error: 'invalid_credentials' });
        return;
      }

      const token = createSessionToken();
      const sessionId = randomUUID();
      const expiresAt = new Date(Date.now() + getSessionTtlSeconds() * 1000);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const activeUser = await client.query(
          `UPDATE talenttrack.app_users
              SET failed_login_count = 0,
                  failed_login_window_started_at = NULL,
                  locked_until = NULL,
                  updated_at = CURRENT_TIMESTAMP
            WHERE user_id = $1
              AND role = 'student'
              AND account_status = 'active'
              AND password_hash = $2
            RETURNING user_id`,
          [user.user_id, user.password_hash],
        );
        if (activeUser.rowCount !== 1) {
          await client.query('ROLLBACK');
          await recordLoginFailure(
            pool,
            user.user_id,
            'auth_login_state_changed_after_verification',
          );
          res.status(401).json({ error: 'invalid_credentials' });
          return;
        }
        await client.query(
          `INSERT INTO talenttrack.auth_sessions
             (session_id, user_id, token_digest, expires_at, last_seen_at)
           VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)`,
          [sessionId, user.user_id, digestSessionToken(token), expiresAt],
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }

      setSessionCookie(res, token, config.secureCookies);
      res.set('Cache-Control', 'no-store');
      res.json({
        user: {
          id: user.user_id,
          loginId: user.login_id,
          role: 'student',
          name: user.preferred_name || [user.given_name, user.family_name].filter(Boolean).join(' '),
          mustChangePassword: user.must_change_password,
        },
        csrfToken: createCsrfToken(token, config.sessionSecret),
      });
    } catch {
      console.error('Student authentication request failed.');
      res.status(503).json({ error: 'authentication_unavailable' });
    }
  });

  canonicalRouter.post('/api/auth/admin/login', async (req, res) => {
    if (!requireSameOrigin(req, res)) return;

    const rawEmail = typeof req.body?.email === 'string' ? req.body.email : '';
    const email = normalizeAdminEmail(rawEmail);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!isValidLoginId(email) || password.length === 0 || password.length > 1024) {
      res.status(400).json({ error: 'invalid_credentials' });
      return;
    }

    if (!isApprovedAdminEmail(email)) {
      try {
        await hashPassword(password);
        await recordLoginFailure(pool, null, 'auth_login_account_not_found');
      } catch {
        console.error('Admin authentication request failed.');
        res.status(503).json({ error: 'authentication_unavailable' });
        return;
      }
      res.status(401).json({ error: 'invalid_credentials' });
      return;
    }

    try {
      const { rows } = await pool.query<{
        user_id: string;
        login_id: string;
        password_hash: string | null;
        role: 'student' | 'admin';
        account_status: 'active' | 'disabled' | 'locked';
        locked_until: Date | null;
        must_change_password: boolean;
      }>(
        `SELECT user_id, login_id, password_hash, role, account_status,
                locked_until, must_change_password
           FROM talenttrack.app_users
          WHERE login_id_normalized = $1 AND role = 'admin'`,
        [normalizeLoginId(email)],
      );
      const user = rows[0];
      const validPassword = user?.password_hash
        ? await verifyPassword(user.password_hash, password)
        : (await hashPassword(password), false);
      const isLocked = Boolean(user?.locked_until && new Date(user.locked_until).getTime() > Date.now());
      const emailMatchesAccount = user ? normalizeAdminEmail(user.login_id) === email : false;

      if (
        !user
        || user.role !== 'admin'
        || !emailMatchesAccount
        || !user.password_hash
        || !validPassword
        || user.account_status !== 'active'
        || isLocked
      ) {
        const errorCode: LoginFailureCode = !user || user.role !== 'admin' || !emailMatchesAccount
          ? 'auth_login_account_not_found'
          : !user.password_hash
            ? 'auth_login_missing_password_hash'
            : user.account_status === 'locked' || isLocked
              ? 'auth_login_account_locked'
              : user.account_status !== 'active'
                ? 'auth_login_account_inactive'
                : 'auth_login_password_mismatch';
        if (user) {
          await pool.query(
            `UPDATE talenttrack.app_users
                SET failed_login_count = CASE
                      WHEN failed_login_window_started_at IS NULL
                        OR failed_login_window_started_at < CURRENT_TIMESTAMP - INTERVAL '15 minutes'
                      THEN 1 ELSE failed_login_count + 1
                    END,
                    failed_login_window_started_at = CASE
                      WHEN failed_login_window_started_at IS NULL
                        OR failed_login_window_started_at < CURRENT_TIMESTAMP - INTERVAL '15 minutes'
                      THEN CURRENT_TIMESTAMP ELSE failed_login_window_started_at
                    END,
                    locked_until = CASE
                      WHEN failed_login_count >= 4
                        AND failed_login_window_started_at >= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
                      THEN CURRENT_TIMESTAMP + INTERVAL '15 minutes'
                      ELSE locked_until
                    END,
                    updated_at = CURRENT_TIMESTAMP
              WHERE user_id = $1`,
            [user.user_id],
          );
        }
        await recordLoginFailure(pool, user?.user_id ?? null, errorCode);
        res.status(401).json({ error: 'invalid_credentials' });
        return;
      }

      const token = createSessionToken();
      const sessionId = randomUUID();
      const expiresAt = new Date(Date.now() + getSessionTtlSeconds() * 1000);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const activeUser = await client.query(
          `UPDATE talenttrack.app_users
              SET failed_login_count = 0,
                  failed_login_window_started_at = NULL,
                  locked_until = NULL,
                  updated_at = CURRENT_TIMESTAMP
            WHERE user_id = $1
              AND role = 'admin'
              AND account_status = 'active'
              AND password_hash = $2
              AND login_id_normalized = $3
              AND login_id = $4
              AND (locked_until IS NULL OR locked_until <= CURRENT_TIMESTAMP)
            RETURNING user_id`,
          [user.user_id, user.password_hash, normalizeLoginId(email), user.login_id],
        );
        if (activeUser.rowCount !== 1) {
          await client.query('ROLLBACK');
          await recordLoginFailure(
            pool,
            user.user_id,
            'auth_login_state_changed_after_verification',
          );
          res.status(401).json({ error: 'invalid_credentials' });
          return;
        }
        await client.query(
          `INSERT INTO talenttrack.auth_sessions
             (session_id, user_id, token_digest, expires_at, last_seen_at)
           VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)`,
          [sessionId, user.user_id, digestSessionToken(token), expiresAt],
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }

      setSessionCookie(res, token, config.secureCookies);
      res.set('Cache-Control', 'no-store');
      res.json({
        user: {
          id: user.user_id,
          loginId: user.login_id,
          role: 'admin',
          name: user.login_id,
          mustChangePassword: user.must_change_password,
        },
        csrfToken: createCsrfToken(token, config.sessionSecret),
      });
    } catch {
      console.error('Admin authentication request failed.');
      res.status(503).json({ error: 'authentication_unavailable' });
    }
  });

  router.post('/api/auth/login', async (req, res) => {
    if (!requireSameOrigin(req, res)) return;

    const loginId = typeof req.body?.loginId === 'string' ? req.body.loginId : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const normalizedLoginId = normalizeLoginId(loginId);
    if (!isValidLoginId(normalizedLoginId) || password.length === 0 || password.length > 1024) {
      res.status(400).json({ error: 'invalid_credentials' });
      return;
    }

    try {
      const { rows } = await pool.query<{
        user_id: string;
        login_id: string;
        password_hash: string | null;
        role: 'student' | 'admin';
        account_status: 'active' | 'disabled' | 'locked';
        locked_until: Date | null;
        must_change_password: boolean;
        given_name: string | null;
        family_name: string | null;
        preferred_name: string | null;
      }>(
        `SELECT u.user_id, u.login_id, u.password_hash, u.role, u.account_status, u.locked_until,
                u.must_change_password,
                p.given_name, p.family_name, p.preferred_name
           FROM talenttrack.app_users u
           LEFT JOIN talenttrack.student_profiles p ON p.user_id = u.user_id
           WHERE u.login_id_normalized = $1 AND u.role = 'student'`,
        [normalizedLoginId],
      );
      const user = rows[0];
      const validPassword = user?.password_hash
        ? await verifyPassword(user.password_hash, password)
        : (await hashPassword(password), false);
      const isLocked = Boolean(user?.locked_until && new Date(user.locked_until).getTime() > Date.now());
      if (
        !user
        || user.role !== 'student'
        || !user.password_hash
        || !validPassword
        || user.account_status !== 'active'
        || isLocked
      ) {
        const errorCode: LoginFailureCode = !user
          ? 'auth_login_account_not_found'
           : user.role !== 'student'
             ? 'auth_login_account_not_found'
          : !user.password_hash
            ? 'auth_login_missing_password_hash'
            : user.account_status === 'locked' || isLocked
              ? 'auth_login_account_locked'
              : user.account_status !== 'active'
                ? 'auth_login_account_inactive'
                : 'auth_login_password_mismatch';
        if (user) {
          await pool.query(
            `UPDATE talenttrack.app_users
                SET failed_login_count = CASE
                      WHEN failed_login_window_started_at IS NULL
                        OR failed_login_window_started_at < CURRENT_TIMESTAMP - INTERVAL '15 minutes'
                      THEN 1 ELSE failed_login_count + 1
                    END,
                    failed_login_window_started_at = CASE
                      WHEN failed_login_window_started_at IS NULL
                        OR failed_login_window_started_at < CURRENT_TIMESTAMP - INTERVAL '15 minutes'
                      THEN CURRENT_TIMESTAMP ELSE failed_login_window_started_at
                    END,
                    locked_until = CASE
                      WHEN failed_login_count >= 4
                        AND failed_login_window_started_at >= CURRENT_TIMESTAMP - INTERVAL '15 minutes'
                      THEN CURRENT_TIMESTAMP + INTERVAL '15 minutes'
                      ELSE locked_until
                    END,
                    updated_at = CURRENT_TIMESTAMP
              WHERE user_id = $1`,
            [user.user_id],
          );
        }
        await recordLoginFailure(pool, user?.user_id ?? null, errorCode);
        res.status(401).json({ error: 'invalid_credentials' });
        return;
      }

      const token = createSessionToken();
      const sessionId = randomUUID();
      const expiresAt = new Date(Date.now() + getSessionTtlSeconds() * 1000);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const activeUser = await client.query(
          `UPDATE talenttrack.app_users
              SET failed_login_count = 0,
                  failed_login_window_started_at = NULL,
                  locked_until = NULL,
                  updated_at = CURRENT_TIMESTAMP
            WHERE user_id = $1 AND account_status = 'active'
              AND role = 'student'
              AND password_hash = $2
            RETURNING user_id`,
          [user.user_id, user.password_hash],
        );
        if (activeUser.rowCount !== 1) {
          await client.query('ROLLBACK');
          await recordLoginFailure(
            pool,
            user.user_id,
            'auth_login_state_changed_after_verification',
          );
          res.status(401).json({ error: 'invalid_credentials' });
          return;
        }
        await client.query(
          `INSERT INTO talenttrack.auth_sessions
             (session_id, user_id, token_digest, expires_at, last_seen_at)
           VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)`,
          [sessionId, user.user_id, digestSessionToken(token), expiresAt],
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }

      setSessionCookie(res, token, config.secureCookies);
      res.set('Cache-Control', 'no-store');
      res.json({
        user: {
          id: user.user_id,
          loginId: user.login_id,
          role: 'student',
          name: user.preferred_name || [user.given_name, user.family_name].filter(Boolean).join(' '),
          mustChangePassword: user.must_change_password,
        },
        csrfToken: createCsrfToken(token, config.sessionSecret),
      });
    } catch {
      console.error('Authentication request failed.');
      res.status(503).json({ error: 'authentication_unavailable' });
    }
  });

  canonicalRouter.get('/api/auth/me', authenticate, (req: AuthenticatedRequest, res) => {
    if (!req.authUser || !req.csrfToken) {
      res.status(401).json({ error: 'authentication_required' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    res.json({
      user: {
        id: req.authUser.id,
        loginId: req.authUser.loginId,
        role: req.authUser.role,
        name: req.authUser.name,
        mustChangePassword: req.authUser.mustChangePassword,
      },
      csrfToken: req.csrfToken,
    });
  });

  canonicalRouter.post('/api/auth/logout', authenticate, requireCsrf(config), async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'authentication_required' });
      return;
    }
    try {
      await pool.query(
        `UPDATE talenttrack.auth_sessions
            SET revoked_at = CURRENT_TIMESTAMP
          WHERE session_id = $1 AND revoked_at IS NULL`,
        [req.authUser.sessionId],
      );
      clearSessionCookie(res, config.secureCookies);
      res.status(204).end();
    } catch {
      console.error('Could not revoke the authenticated session.');
      res.status(503).json({ error: 'logout_unavailable' });
    }
  });

  router.post('/api/auth/student/logout', authenticate, requireCsrf(config), async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'authentication_required' });
      return;
    }
    if (req.authUser.role !== 'student') {
      res.status(403).json({ error: 'forbidden' });
      return;
    }
    try {
      await pool.query(
        `UPDATE talenttrack.auth_sessions
            SET revoked_at = CURRENT_TIMESTAMP
          WHERE session_id = $1 AND revoked_at IS NULL`,
        [req.authUser.sessionId],
      );
      clearSessionCookie(res, config.secureCookies);
      res.status(204).end();
    } catch {
      console.error('Student logout failed.');
      res.status(503).json({ error: 'logout_unavailable' });
    }
  });

  canonicalRouter.post('/api/auth/change-password', authenticate, requireCsrf(config), async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) {
      res.status(401).json({ error: 'authentication_required' });
      return;
    }
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (
      currentPassword.length === 0
      || newPassword.length < PASSWORD_MIN_LENGTH
      || newPassword.length > 1024
      || newPassword === currentPassword
    ) {
      res.status(400).json({ error: 'invalid_new_password' });
      return;
    }

    try {
      const current = await pool.query<{ password_hash: string | null }>(
        `SELECT password_hash FROM talenttrack.app_users WHERE user_id = $1`,
        [req.authUser.id],
      );
      if (!current.rows[0]?.password_hash
        || !(await verifyPassword(current.rows[0].password_hash, currentPassword))) {
        res.status(401).json({ error: 'current_password_incorrect' });
        return;
      }
      const passwordHash = await hashPassword(newPassword);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          `UPDATE talenttrack.app_users
              SET password_hash = $2, must_change_password = FALSE,
                  password_changed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
            WHERE user_id = $1`,
          [req.authUser.id, passwordHash],
        );
        await client.query(
          `UPDATE talenttrack.auth_sessions
              SET revoked_at = CURRENT_TIMESTAMP
            WHERE user_id = $1 AND session_id <> $2 AND revoked_at IS NULL`,
          [req.authUser.id, req.authUser.sessionId],
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
      res.status(204).end();
    } catch {
      console.error('Password change failed.');
      res.status(503).json({ error: 'password_change_unavailable' });
    }
  });

  if (includeCanonicalRoutes) router.use(canonicalRouter);
  return router;
}

export function createLegacyCompatibilityAuthRouter(
  pool: Pool,
  config: AuthConfig,
  firebaseVerifier?: FirebaseAdminTokenVerifier,
): Router {
  return createAuthRouter(pool, config, firebaseVerifier, { includeCanonicalRoutes: false });
}

export { PASSWORD_MIN_LENGTH };
