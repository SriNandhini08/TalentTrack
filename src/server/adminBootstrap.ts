import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { hashPassword, isValidLoginId } from './security';
import { assertStagingDatabaseTarget } from './stagingDatabaseTarget';

export interface AdminBootstrapClient {
  query(
    sql: string,
    values?: unknown[],
  ): Promise<{
    rows: {
      user_id: string;
      login_id_normalized?: string;
      password_hash?: string | null;
    }[];
    rowCount: number | null;
  }>;
  release(): void;
}

export interface AdminBootstrapPool {
  connect(): Promise<AdminBootstrapClient>;
  end(): Promise<void>;
}

export type AdminBootstrapPoolFactory = (connectionString: string) => AdminBootstrapPool;

const createPool: AdminBootstrapPoolFactory = connectionString => new Pool({
  connectionString,
  connectionTimeoutMillis: 5000,
});

export type StagingAdminBootstrapPhase =
  | 'environment_validation'
  | 'target_validation'
  | 'database_connection'
  | 'transaction_begin'
  | 'existing_admin_check'
  | 'password_hashing'
  | 'restore_hashless_admin'
  | 'insert'
  | 'commit'
  | 'rollback'
  | 'cleanup';

export type StagingAdminBootstrapCommitOutcome =
  | 'definitely_not_committed'
  | 'commit_acknowledged'
  | 'unknown';

export interface StagingAdminBootstrapDiagnostic {
  phase: StagingAdminBootstrapPhase;
  commitOutcome: StagingAdminBootstrapCommitOutcome;
  originalPhase?: StagingAdminBootstrapPhase;
  sqlState?: string;
  rollbackSqlState?: string;
  cleanupSqlState?: string;
  reason?: 'administrator_exists';
}

export class StagingAdminBootstrapError extends Error {
  constructor(readonly diagnostic: StagingAdminBootstrapDiagnostic) {
    super('Staging administrator bootstrap failed.');
    this.name = 'StagingAdminBootstrapError';
  }
}

function getSqlState(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) return undefined;
  const code = error.code;
  return typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code) ? code : undefined;
}

export function formatStagingAdminBootstrapError(error: unknown): string {
  if (!(error instanceof StagingAdminBootstrapError)) {
    return 'Staging administrator bootstrap failed phase=cleanup error_code=unexpected_failure commit_outcome=unknown.';
  }

  const { diagnostic } = error;
  const details = [
    `phase=${diagnostic.phase}`,
    `error_code=staging_admin_bootstrap_${diagnostic.phase}`,
    `commit_outcome=${diagnostic.commitOutcome}`,
  ];
  if (diagnostic.originalPhase) details.push(`original_phase=${diagnostic.originalPhase}`);
  if (diagnostic.reason) details.push(`reason=${diagnostic.reason}`);
  if (diagnostic.sqlState) details.push(`sqlstate=${diagnostic.sqlState}`);
  if (diagnostic.rollbackSqlState) details.push(`rollback_sqlstate=${diagnostic.rollbackSqlState}`);
  if (diagnostic.cleanupSqlState) details.push(`cleanup_sqlstate=${diagnostic.cleanupSqlState}`);
  return `Staging administrator bootstrap failed ${details.join(' ')}.`;
}

function requiredEnvironmentValue(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

export async function bootstrapAdminAccount(
  env: NodeJS.ProcessEnv = process.env,
  poolFactory: AdminBootstrapPoolFactory = createPool,
): Promise<void> {
  if (env.TALENTTRACK_ENV === 'staging') {
    assertStagingDatabaseTarget(env);
  }

  const databaseUrl = requiredEnvironmentValue(env, 'DATABASE_URL');
  const loginId = requiredEnvironmentValue(env, 'ADMIN_LOGIN_ID').normalize('NFKC');
  const password = env.ADMIN_INITIAL_PASSWORD ?? '';
  if (!password) throw new Error('ADMIN_INITIAL_PASSWORD is required.');
  if (!isValidLoginId(loginId)) {
    throw new Error('ADMIN_LOGIN_ID must be a supported login ID or email address.');
  }
  if (password.length < 12 || password.length > 1024) {
    throw new Error('ADMIN_INITIAL_PASSWORD must be between 12 and 1024 characters.');
  }

  const pool = poolFactory(databaseUrl);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query(
      `SELECT user_id FROM talenttrack.app_users WHERE role = 'admin' FOR UPDATE`,
    );
    if (existing.rowCount && existing.rowCount > 0) {
      throw new Error('An administrator account already exists; bootstrap will not replace it.');
    }

    const passwordHash = await hashPassword(password);
    await client.query(
      `INSERT INTO talenttrack.app_users
         (user_id, login_id, login_id_normalized, password_hash, role, must_change_password)
       VALUES ($1, $2, $3, $4, 'admin', TRUE)`,
      [
        randomUUID(),
        loginId,
        loginId.trim().toLocaleUpperCase('en-US'),
        passwordHash,
      ],
    );
    await client.query('COMMIT');
    console.log('Initial TalentTrack administrator account created. Change its password after first sign-in.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

export async function bootstrapStagingAdminAccount(
  env: NodeJS.ProcessEnv = process.env,
  poolFactory: AdminBootstrapPoolFactory = createPool,
): Promise<void> {
  env.TALENTTRACK_ENV = 'staging';
  try {
    assertStagingDatabaseTarget(env);
  } catch (error) {
    throw new StagingAdminBootstrapError({
      phase: 'target_validation',
      commitOutcome: 'definitely_not_committed',
      sqlState: getSqlState(error),
    });
  }

  let databaseUrl: string;
  let loginId: string;
  let password: string;
  try {
    databaseUrl = requiredEnvironmentValue(env, 'DATABASE_URL');
    loginId = requiredEnvironmentValue(env, 'ADMIN_LOGIN_ID').normalize('NFKC');
    password = env.ADMIN_INITIAL_PASSWORD ?? '';
    if (!password) throw new Error('ADMIN_INITIAL_PASSWORD is required.');
    if (!isValidLoginId(loginId)) {
      throw new Error('ADMIN_LOGIN_ID must be a supported login ID or email address.');
    }
    if (password.length < 12 || password.length > 1024) {
      throw new Error('ADMIN_INITIAL_PASSWORD must be between 12 and 1024 characters.');
    }
  } catch (error) {
    throw new StagingAdminBootstrapError({
      phase: 'environment_validation',
      commitOutcome: 'definitely_not_committed',
      sqlState: getSqlState(error),
    });
  }

  let pool: AdminBootstrapPool | undefined;
  let client: AdminBootstrapClient | undefined;
  let phase: StagingAdminBootstrapPhase = 'database_connection';
  let transactionOpen = false;
  let commitOutcome: StagingAdminBootstrapCommitOutcome = 'definitely_not_committed';
  let primaryFailure: {
    phase: StagingAdminBootstrapPhase;
    error: unknown;
    reason?: 'administrator_exists';
  } | undefined;
  let restoredHashlessAdmin = false;
  let rollbackFailure: unknown;
  let cleanupFailure: unknown;

  try {
    pool = poolFactory(databaseUrl);
    client = await pool.connect();

    phase = 'transaction_begin';
    await client.query('BEGIN');
    transactionOpen = true;

    phase = 'existing_admin_check';
    const existing = await client.query(
      `SELECT user_id, login_id_normalized, password_hash
         FROM talenttrack.app_users
        WHERE role = 'admin'
        FOR UPDATE`,
    );
    const existingAdmin = existing.rows[0];
    const hasExistingAdmin = (existing.rowCount ?? existing.rows.length) > 0;
    const normalizedLoginId = loginId.trim().toLocaleUpperCase('en-US');
    if (hasExistingAdmin && (
      !existingAdmin
      || existingAdmin.password_hash !== null
      || existingAdmin.login_id_normalized !== normalizedLoginId
    )) {
      const error = new Error('An administrator account already exists.');
      primaryFailure = { phase, error, reason: 'administrator_exists' };
      throw error;
    }

    phase = 'password_hashing';
    const passwordHash = await hashPassword(password);

    if (existingAdmin) {
      phase = 'restore_hashless_admin';
      const restored = await client.query(
        `UPDATE talenttrack.app_users
            SET password_hash = $2, must_change_password = TRUE,
                password_changed_at = CURRENT_TIMESTAMP, account_status = 'active',
                failed_login_count = 0, failed_login_window_started_at = NULL,
                locked_until = NULL, updated_at = CURRENT_TIMESTAMP
          WHERE user_id = $1 AND role = 'admin' AND password_hash IS NULL
          RETURNING user_id`,
        [existingAdmin.user_id, passwordHash],
      );
      if (restored.rowCount !== 1) {
        throw new Error('The hashless staging administrator could not be restored.');
      }
      await client.query(
        `UPDATE talenttrack.auth_sessions
            SET revoked_at = CURRENT_TIMESTAMP
          WHERE user_id = $1 AND revoked_at IS NULL`,
        [existingAdmin.user_id],
      );
      restoredHashlessAdmin = true;
    } else {
      phase = 'insert';
      await client.query(
        `INSERT INTO talenttrack.app_users
           (user_id, login_id, login_id_normalized, password_hash, role, must_change_password)
         VALUES ($1, $2, $3, $4, 'admin', TRUE)`,
        [
          randomUUID(),
          loginId,
          normalizedLoginId,
          passwordHash,
        ],
      );
    }

    phase = 'commit';
    try {
      await client.query('COMMIT');
      transactionOpen = false;
      commitOutcome = 'commit_acknowledged';
    } catch (error) {
      commitOutcome = 'unknown';
      throw error;
    }
  } catch (error) {
    primaryFailure ??= { phase, error };
    if (transactionOpen && client) {
      try {
        await client.query('ROLLBACK');
        transactionOpen = false;
      } catch (rollbackError) {
        rollbackFailure = rollbackError;
      }
    }
  } finally {
    if (client) {
      try {
        client.release();
      } catch (error) {
        cleanupFailure ??= error;
      }
    }
    if (pool) {
      try {
        await pool.end();
      } catch (error) {
        cleanupFailure ??= error;
      }
    }
  }

  if (primaryFailure || rollbackFailure || cleanupFailure) {
    const primarySqlState = primaryFailure ? getSqlState(primaryFailure.error) : undefined;
    const rollbackSqlState = rollbackFailure ? getSqlState(rollbackFailure) : undefined;
    const cleanupSqlState = cleanupFailure ? getSqlState(cleanupFailure) : undefined;
    const phase = rollbackFailure
      ? 'rollback'
      : primaryFailure?.phase ?? 'cleanup';
    throw new StagingAdminBootstrapError({
      phase,
      commitOutcome,
      originalPhase: rollbackFailure ? primaryFailure?.phase : undefined,
      reason: primaryFailure?.reason,
      sqlState: primaryFailure ? primarySqlState : cleanupSqlState,
      rollbackSqlState,
      cleanupSqlState,
    });
  }

  try {
    console.log(
      restoredHashlessAdmin
        ? 'Hashless staging administrator restored. Change its password after first sign-in.'
        : 'Initial TalentTrack administrator account created. Change its password after first sign-in.',
    );
  } catch (error) {
    throw new StagingAdminBootstrapError({
      phase: 'cleanup',
      commitOutcome,
      sqlState: getSqlState(error),
    });
  }
}
