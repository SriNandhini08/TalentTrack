import type { Pool, PoolClient } from 'pg';
import type {
  AuthAccount,
  AuthRepository,
  AuthSessionRecord,
  CreateAuthSession,
} from './types';
import { isApprovedAdminEmail } from '../adminAllowlist';

interface AccountRow {
  id: string;
  login_id: string;
  login_id_normalized: string;
  password_hash: string | null;
  role: string;
  account_status: string;
  locked_until: Date | null;
  failed_login_count: number;
  failed_login_window_started_at: Date | null;
  must_change_password: boolean;
  name: string | null;
}

interface SessionRow {
  session_id: string;
  user_id: string;
  login_id: string;
  role: string;
  account_status: string;
  locked_until: Date | null;
  must_change_password: boolean;
  name: string | null;
  expires_at: Date;
  revoked_at: Date | null;
}

function mapAccount(row: AccountRow | undefined): AuthAccount | null {
  if (!row) return null;
  return {
    id: row.id,
    loginId: row.login_id,
    loginIdNormalized: row.login_id_normalized,
    passwordHash: row.password_hash,
    role: row.role,
    accountStatus: row.account_status,
    lockedUntil: row.locked_until,
    failedLoginCount: row.failed_login_count,
    failedLoginWindowStartedAt: row.failed_login_window_started_at,
    mustChangePassword: row.must_change_password,
    name: row.name,
  };
}

function mapSession(row: SessionRow | undefined): AuthSessionRecord | null {
  if (!row) return null;
  return {
    sessionId: row.session_id,
    userId: row.user_id,
    loginId: row.login_id,
    role: row.role,
    accountStatus: row.account_status,
    lockedUntil: row.locked_until,
    mustChangePassword: row.must_change_password,
    name: row.name,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
  };
}

const accountSelect = `
  SELECT u.user_id AS id, u.login_id, u.login_id_normalized, u.password_hash,
         u.role, u.account_status, u.locked_until, u.failed_login_count,
         u.failed_login_window_started_at,
         u.must_change_password,
         COALESCE(p.preferred_name, NULLIF(concat_ws(' ', p.given_name, p.family_name), '')) AS name
    FROM talenttrack.app_users u
    LEFT JOIN talenttrack.student_profiles p ON p.user_id = u.user_id
`;

async function rollback(client: PoolClient): Promise<void> {
  try {
    await client.query('ROLLBACK');
  } catch {
    // Preserve the original transaction error.
  }
}

export function createPostgresAuthRepository(pool: Pool): AuthRepository {
  return {
    async findAccountByNormalizedLoginId(loginIdNormalized) {
      const result = await pool.query<AccountRow>(
        `${accountSelect} WHERE u.login_id_normalized = $1`,
        [loginIdNormalized],
      );
      return mapAccount(result.rows[0]);
    },

    async findAccountById(userId) {
      const result = await pool.query<AccountRow>(
        `${accountSelect} WHERE u.user_id = $1`,
        [userId],
      );
      return mapAccount(result.rows[0]);
    },

    async recordLoginFailure(userId) {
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
        [userId],
      );
    },

    async createSessionForAccount(session: CreateAuthSession) {
      if (session.role === 'admin' && !isApprovedAdminEmail(session.expectedLoginId)) return false;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const account = await client.query(
          `UPDATE talenttrack.app_users
              SET failed_login_count = 0,
                  failed_login_window_started_at = NULL,
                  locked_until = NULL,
                  updated_at = CURRENT_TIMESTAMP
            WHERE user_id = $1
              AND role = $2
              AND account_status = 'active'
              AND password_hash = $3
              AND login_id = $5
              AND login_id_normalized = $4
              AND (locked_until IS NULL OR locked_until <= CURRENT_TIMESTAMP)
            RETURNING user_id`,
          [
            session.userId,
            session.role,
            session.expectedPasswordHash,
            session.expectedLoginIdNormalized,
            session.expectedLoginId,
          ],
        );
        if (account.rowCount !== 1) {
          await client.query('ROLLBACK');
          return false;
        }
        await client.query(
          `INSERT INTO talenttrack.auth_sessions
             (session_id, user_id, token_digest, expires_at, last_seen_at)
           VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)`,
          [session.sessionId, session.userId, session.tokenDigest, session.expiresAt],
        );
        await client.query('COMMIT');
        return true;
      } catch (error) {
        await rollback(client);
        throw error;
      } finally {
        client.release();
      }
    },

    async findSessionByTokenDigest(tokenDigest) {
      const result = await pool.query<SessionRow>(
        `SELECT s.session_id, s.user_id, u.login_id, u.role, u.account_status,
                u.locked_until, u.must_change_password, s.expires_at, s.revoked_at,
                COALESCE(p.preferred_name, NULLIF(concat_ws(' ', p.given_name, p.family_name), '')) AS name
           FROM talenttrack.auth_sessions s
           JOIN talenttrack.app_users u ON u.user_id = s.user_id
           LEFT JOIN talenttrack.student_profiles p ON p.user_id = u.user_id
          WHERE s.token_digest = $1`,
        [tokenDigest],
      );
      return mapSession(result.rows[0]);
    },

    async touchSession(sessionId) {
      await pool.query(
        `UPDATE talenttrack.auth_sessions
            SET last_seen_at = CURRENT_TIMESTAMP
          WHERE session_id = $1
            AND (last_seen_at IS NULL OR last_seen_at < CURRENT_TIMESTAMP - INTERVAL '2 minutes')`,
        [sessionId],
      );
    },

    async revokeSession(sessionId) {
      await pool.query(
        `UPDATE talenttrack.auth_sessions
            SET revoked_at = CURRENT_TIMESTAMP
          WHERE session_id = $1 AND revoked_at IS NULL`,
        [sessionId],
      );
    },

    async updatePasswordAndRevokeOtherSessions(userId, expectedPasswordHash, newPasswordHash, currentSessionId) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const account = await client.query(
          `UPDATE talenttrack.app_users
              SET password_hash = $3,
                  must_change_password = FALSE,
                  password_changed_at = CURRENT_TIMESTAMP,
                  updated_at = CURRENT_TIMESTAMP
            WHERE user_id = $1
              AND password_hash = $2
              AND account_status = 'active'
            RETURNING user_id`,
          [userId, expectedPasswordHash, newPasswordHash],
        );
        if (account.rowCount !== 1) {
          await client.query('ROLLBACK');
          return false;
        }
        await client.query(
          `UPDATE talenttrack.auth_sessions
              SET revoked_at = CURRENT_TIMESTAMP
            WHERE user_id = $1 AND session_id <> $2 AND revoked_at IS NULL`,
          [userId, currentSessionId],
        );
        await client.query('COMMIT');
        return true;
      } catch (error) {
        await rollback(client);
        throw error;
      } finally {
        client.release();
      }
    },
  };
}
