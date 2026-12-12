import { randomBytes, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { isApprovedAdminEmail, normalizeAdminEmail } from './adminAllowlist';
import { normalizeStudentId } from './auth/service';
import {
  assertLocalAdminDatabaseTarget,
  assertLocalPostgresServiceOwnership,
} from './localAdminBootstrap';
import { hashPassword as argon2idHashPassword } from './security';

export const LOCAL_ADMIN_PASSWORD_RECOVERY_EMAIL = 'srinandhinigovindan@gmail.com';
const APPLY_CONFIRMATION = 'RECOVER srinandhinigovindan@gmail.com IN TALENTTRACK_DEV';
const ADMIN_GUARD_LOCK_SQL = 'SELECT pg_catalog.pg_advisory_xact_lock(1729, 1)';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PASSWORD_MIN_LENGTH = 12;
const PASSWORD_MAX_LENGTH = 1024;

type DatabaseRow = Record<string, unknown>;

interface QueryResult {
  rows: DatabaseRow[];
  rowCount: number | null;
}

export interface LocalAdminPasswordRecoveryClient {
  query(sql: string, values?: unknown[]): Promise<QueryResult>;
  release(error?: Error | boolean): void;
}

export interface LocalAdminPasswordRecoveryPool {
  connect(): Promise<LocalAdminPasswordRecoveryClient>;
  end(): Promise<void>;
}

export type LocalAdminPasswordRecoveryPoolFactory =
  (connectionString: string) => LocalAdminPasswordRecoveryPool;

export interface LocalAdminPasswordRecoveryDependencies {
  env?: NodeJS.ProcessEnv;
  poolFactory?: LocalAdminPasswordRecoveryPoolFactory;
  verifyLocalPostgresService?: () => Promise<void>;
  confirmApply?: () => Promise<boolean>;
  generateTemporaryPassword?: () => string;
  hashPassword?: (password: string) => Promise<string>;
  outputTemporaryPassword?: (message: string) => void | Promise<void>;
}

export type LocalAdminPasswordRecoveryErrorCode =
  | 'invalid_arguments'
  | 'local_target_invalid'
  | 'postgres_service_unverified'
  | 'database_connection_failed'
  | 'database_identity_mismatch'
  | 'target_account_unavailable'
  | 'target_account_changed'
  | 'apply_confirmation_required'
  | 'password_generation_failed'
  | 'password_hash_failed'
  | 'database_operation_failed'
  | 'database_rollback_failed'
  | 'commit_outcome_ambiguous'
  | 'database_cleanup_failed'
  | 'password_delivery_failed';

export class LocalAdminPasswordRecoveryError extends Error {
  constructor(readonly code: LocalAdminPasswordRecoveryErrorCode) {
    super(`Local admin password recovery stopped (${code}).`);
    this.name = 'LocalAdminPasswordRecoveryError';
  }
}

interface RecoveryTarget {
  userId: string;
}

interface LocalPoolContext {
  pool: LocalAdminPasswordRecoveryPool;
}

interface WriteOutcome {
  eventId: string;
  targetUserId: string;
  commitAcknowledged: boolean;
}

const createPool: LocalAdminPasswordRecoveryPoolFactory = connectionString => new Pool({
  connectionString,
  ssl: false,
  connectionTimeoutMillis: 5_000,
  max: 1,
});

export function getLocalAdminPasswordRecoveryConfirmation(): string {
  return APPLY_CONFIRMATION;
}

export function parseLocalAdminPasswordRecoveryArgs(args: readonly string[]): 'apply' {
  if (args.length === 1 && args[0] === '--apply') return 'apply';
  throw new LocalAdminPasswordRecoveryError('invalid_arguments');
}

function assertApprovedRecoveryTarget(): void {
  if (
    normalizeAdminEmail(LOCAL_ADMIN_PASSWORD_RECOVERY_EMAIL)
      !== LOCAL_ADMIN_PASSWORD_RECOVERY_EMAIL
    || !isApprovedAdminEmail(LOCAL_ADMIN_PASSWORD_RECOVERY_EMAIL)
  ) {
    throw new LocalAdminPasswordRecoveryError('target_account_unavailable');
  }
}

async function openLocalPool(
  env: NodeJS.ProcessEnv,
  dependencies: LocalAdminPasswordRecoveryDependencies,
): Promise<LocalPoolContext> {
  let databaseUrl: URL;
  try {
    databaseUrl = assertLocalAdminDatabaseTarget(env);
  } catch {
    throw new LocalAdminPasswordRecoveryError('local_target_invalid');
  }

  try {
    await (dependencies.verifyLocalPostgresService ?? assertLocalPostgresServiceOwnership)();
  } catch {
    throw new LocalAdminPasswordRecoveryError('postgres_service_unverified');
  }

  const poolFactory = dependencies.poolFactory ?? createPool;
  try {
    const connectionString = databaseUrl.toString();
    return {
      pool: poolFactory(connectionString),
    };
  } catch {
    throw new LocalAdminPasswordRecoveryError('database_connection_failed');
  }
}

async function assertDatabaseIdentity(client: LocalAdminPasswordRecoveryClient): Promise<void> {
  let result: QueryResult;
  try {
    result = await client.query(
      `SELECT pg_catalog.current_database() AS database_name,
              current_user AS runtime_role,
              pg_catalog.inet_server_port() AS server_port,
              pg_catalog.current_setting('server_version_num') AS server_version_num`,
    );
  } catch {
    throw new LocalAdminPasswordRecoveryError('database_identity_mismatch');
  }

  const row = result.rows[0];
  const versionNumber = Number(row?.server_version_num);
  if (
    result.rows.length !== 1
    || row?.database_name !== 'talenttrack_dev'
    || row?.runtime_role !== 'talenttrack_local'
    || Number(row?.server_port) !== 5433
    || !Number.isInteger(versionNumber)
    || Math.floor(versionNumber / 10_000) !== 18
  ) {
    throw new LocalAdminPasswordRecoveryError('database_identity_mismatch');
  }
}

async function readRecoveryTarget(
  client: LocalAdminPasswordRecoveryClient,
  lockRow: boolean,
): Promise<RecoveryTarget> {
  let result: QueryResult;
  try {
    result = await client.query(
      `SELECT user_id::text AS user_id, login_id, login_id_normalized,
              role, account_status
         FROM talenttrack.app_users
        WHERE login_id_normalized = $1
        ${lockRow ? 'FOR UPDATE' : ''}`,
      [normalizeStudentId(LOCAL_ADMIN_PASSWORD_RECOVERY_EMAIL)],
    );
  } catch {
    throw new LocalAdminPasswordRecoveryError('database_operation_failed');
  }

  if (result.rows.length !== 1) {
    throw new LocalAdminPasswordRecoveryError('target_account_unavailable');
  }
  const row = result.rows[0];
  if (
    typeof row.user_id !== 'string'
    || !UUID_PATTERN.test(row.user_id)
    || typeof row.login_id !== 'string'
    || typeof row.login_id_normalized !== 'string'
    || row.login_id_normalized !== normalizeStudentId(LOCAL_ADMIN_PASSWORD_RECOVERY_EMAIL)
    || normalizeStudentId(row.login_id) !== row.login_id_normalized
    || normalizeAdminEmail(row.login_id) !== LOCAL_ADMIN_PASSWORD_RECOVERY_EMAIL
    || !isApprovedAdminEmail(row.login_id)
    || row.role !== 'admin'
    || row.account_status !== 'active'
  ) {
    throw new LocalAdminPasswordRecoveryError('target_account_unavailable');
  }

  return { userId: row.user_id };
}

async function closePool(
  pool: LocalAdminPasswordRecoveryPool,
  client: LocalAdminPasswordRecoveryClient | undefined,
  discardClient: boolean,
): Promise<void> {
  let cleanupFailed = false;
  if (client) {
    try {
      client.release(discardClient);
    } catch {
      cleanupFailed = true;
    }
  }
  try {
    await pool.end();
  } catch {
    cleanupFailed = true;
  }
  if (cleanupFailed) {
    throw new LocalAdminPasswordRecoveryError('database_cleanup_failed');
  }
}

async function readOnlyPreflight(
  env: NodeJS.ProcessEnv,
  dependencies: LocalAdminPasswordRecoveryDependencies,
): Promise<RecoveryTarget> {
  const { pool } = await openLocalPool(env, dependencies);
  let client: LocalAdminPasswordRecoveryClient | undefined;
  let transactionOpen = false;
  let target: RecoveryTarget | undefined;
  let failure: unknown;

  try {
    try {
      client = await pool.connect();
    } catch {
      throw new LocalAdminPasswordRecoveryError('database_connection_failed');
    }
    await assertDatabaseIdentity(client);
    await client.query('BEGIN READ ONLY');
    transactionOpen = true;
    target = await readRecoveryTarget(client, false);
    await client.query('ROLLBACK');
    transactionOpen = false;
  } catch (error) {
    failure = error;
    if (transactionOpen && client) {
      try {
        await client.query('ROLLBACK');
        transactionOpen = false;
      } catch {
        failure = new LocalAdminPasswordRecoveryError('database_rollback_failed');
      }
    }
  }

  try {
    await closePool(pool, client, false);
  } catch (error) {
    failure ??= error;
  }

  if (failure) {
    if (failure instanceof LocalAdminPasswordRecoveryError) throw failure;
    throw new LocalAdminPasswordRecoveryError('database_operation_failed');
  }
  if (!target) throw new LocalAdminPasswordRecoveryError('target_account_unavailable');
  return target;
}

async function verifyCommittedEvent(
  env: NodeJS.ProcessEnv,
  dependencies: LocalAdminPasswordRecoveryDependencies,
  eventId: string,
  expectedTarget: RecoveryTarget,
): Promise<boolean> {
  const { pool } = await openLocalPool(env, dependencies);
  let client: LocalAdminPasswordRecoveryClient | undefined;
  let transactionOpen = false;
  let confirmed = false;
  let failure: unknown;

  try {
    try {
      client = await pool.connect();
    } catch {
      throw new LocalAdminPasswordRecoveryError('database_connection_failed');
    }
    await assertDatabaseIdentity(client);
    await client.query('BEGIN READ ONLY');
    transactionOpen = true;

    const audit = await client.query(
      `SELECT event_id::text AS event_id, subject_user_id::text AS subject_user_id
         FROM talenttrack.system_recovery_audit_events
        WHERE event_id = $1
          AND actor_type = 'system'
          AND actor_code = 'local-development-break-glass'
          AND action_code = 'admin.password_recovery'`,
      [eventId],
    );
    const account = await client.query(
      `SELECT user_id::text AS user_id, role, account_status, must_change_password,
              failed_login_count, failed_login_window_started_at, locked_until
         FROM talenttrack.app_users
        WHERE user_id = $1`,
      [expectedTarget.userId],
    );
    const auditRow = audit.rows[0];
    const accountRow = account.rows[0];
    confirmed = audit.rows.length === 1
      && auditRow?.event_id === eventId
      && auditRow.subject_user_id === expectedTarget.userId
      && account.rows.length === 1
      && accountRow?.user_id === expectedTarget.userId
      && accountRow.role === 'admin'
      && accountRow.account_status === 'active'
      && accountRow.must_change_password === true
      && accountRow.failed_login_count === 0
      && accountRow.failed_login_window_started_at === null
      && accountRow.locked_until === null;

    await client.query('ROLLBACK');
    transactionOpen = false;
  } catch (error) {
    failure = error;
    if (transactionOpen && client) {
      try {
        await client.query('ROLLBACK');
        transactionOpen = false;
      } catch {
        failure = new LocalAdminPasswordRecoveryError('database_rollback_failed');
      }
    }
  }

  try {
    await closePool(pool, client, false);
  } catch (error) {
    failure ??= error;
  }

  if (failure) return false;
  return confirmed;
}

async function writeRecoveryTransaction(
  env: NodeJS.ProcessEnv,
  dependencies: LocalAdminPasswordRecoveryDependencies,
  expectedTarget: RecoveryTarget,
  passwordHash: string,
): Promise<WriteOutcome> {
  const { pool } = await openLocalPool(env, dependencies);
  let client: LocalAdminPasswordRecoveryClient | undefined;
  let transactionOpen = false;
  let discardClient = false;
  let commitAttempted = false;
  let commitAcknowledged = false;
  let targetUserId = expectedTarget.userId;
  let eventId = randomUUID();
  let failure: unknown;

  try {
    try {
      client = await pool.connect();
    } catch {
      throw new LocalAdminPasswordRecoveryError('database_connection_failed');
    }

    await client.query('BEGIN');
    transactionOpen = true;
    await client.query(ADMIN_GUARD_LOCK_SQL);
    await assertDatabaseIdentity(client);
    const lockedTarget = await readRecoveryTarget(client, true);
    if (lockedTarget.userId !== expectedTarget.userId) {
      throw new LocalAdminPasswordRecoveryError('target_account_changed');
    }
    targetUserId = lockedTarget.userId;

    let updatedAccount: QueryResult;
    try {
      updatedAccount = await client.query(
        `UPDATE talenttrack.app_users
            SET password_hash = $2,
                must_change_password = TRUE,
                password_changed_at = CURRENT_TIMESTAMP,
                failed_login_count = 0,
                failed_login_window_started_at = NULL,
                locked_until = NULL,
                updated_at = CURRENT_TIMESTAMP
          WHERE user_id = $1
            AND login_id_normalized = $3
            AND role = 'admin'
            AND account_status = 'active'
        RETURNING user_id::text AS user_id`,
        [
          targetUserId,
          passwordHash,
          normalizeStudentId(LOCAL_ADMIN_PASSWORD_RECOVERY_EMAIL),
        ],
      );
    } catch {
      throw new LocalAdminPasswordRecoveryError('database_operation_failed');
    }
    if (updatedAccount.rowCount !== 1 || updatedAccount.rows[0]?.user_id !== targetUserId) {
      throw new LocalAdminPasswordRecoveryError('target_account_changed');
    }

    let revokedSessions: QueryResult;
    try {
      revokedSessions = await client.query(
        `UPDATE talenttrack.auth_sessions
            SET revoked_at = CURRENT_TIMESTAMP
          WHERE user_id = $1
            AND revoked_at IS NULL`,
        [targetUserId],
      );
    } catch {
      throw new LocalAdminPasswordRecoveryError('database_operation_failed');
    }
    if (revokedSessions.rowCount === null) {
      throw new LocalAdminPasswordRecoveryError('database_operation_failed');
    }

    try {
      const audit = await client.query(
        `SELECT talenttrack.record_local_admin_password_recovery_event($1, $2)`,
        [eventId, targetUserId],
      );
      if (audit.rowCount !== 1) {
        throw new LocalAdminPasswordRecoveryError('database_operation_failed');
      }
    } catch (error) {
      if (error instanceof LocalAdminPasswordRecoveryError) throw error;
      throw new LocalAdminPasswordRecoveryError('database_operation_failed');
    }

    commitAttempted = true;
    try {
      await client.query('COMMIT');
      transactionOpen = false;
      commitAcknowledged = true;
    } catch {
      discardClient = true;
      throw new LocalAdminPasswordRecoveryError('commit_outcome_ambiguous');
    }
  } catch (error) {
    if (commitAttempted) {
      failure = new LocalAdminPasswordRecoveryError('commit_outcome_ambiguous');
      discardClient = true;
    } else {
      failure = error instanceof LocalAdminPasswordRecoveryError
        ? error
        : new LocalAdminPasswordRecoveryError('database_operation_failed');
    }
    if (transactionOpen && client) {
      try {
        await client.query('ROLLBACK');
        transactionOpen = false;
      } catch {
        if (!commitAttempted) {
          failure = new LocalAdminPasswordRecoveryError('database_rollback_failed');
        }
        discardClient = true;
      }
    }
  }

  try {
    await closePool(pool, client, discardClient);
  } catch (error) {
    failure ??= error;
  }

  if (commitAcknowledged) {
    if (failure) throw failure;
    return { eventId, targetUserId, commitAcknowledged: true };
  }

  if (commitAttempted) {
    if (failure instanceof LocalAdminPasswordRecoveryError
      && failure.code !== 'commit_outcome_ambiguous') {
      throw failure;
    }
    return { eventId, targetUserId, commitAcknowledged: false };
  }

  if (failure instanceof LocalAdminPasswordRecoveryError) throw failure;
  throw new LocalAdminPasswordRecoveryError('database_operation_failed');
}

export async function runLocalAdminPasswordRecovery(
  args: readonly string[],
  dependencies: LocalAdminPasswordRecoveryDependencies = {},
): Promise<void> {
  parseLocalAdminPasswordRecoveryArgs(args);
  assertApprovedRecoveryTarget();
  if (!dependencies.confirmApply) {
    throw new LocalAdminPasswordRecoveryError('apply_confirmation_required');
  }
  if (!dependencies.outputTemporaryPassword) {
    throw new LocalAdminPasswordRecoveryError('password_delivery_failed');
  }

  const env = dependencies.env ?? process.env;
  const preflightTarget = await readOnlyPreflight(env, dependencies);

  let confirmed = false;
  try {
    confirmed = await dependencies.confirmApply();
  } catch {
    throw new LocalAdminPasswordRecoveryError('apply_confirmation_required');
  }
  if (!confirmed) {
    throw new LocalAdminPasswordRecoveryError('apply_confirmation_required');
  }

  let temporaryPassword = '';
  let passwordHash = '';
  try {
    try {
      temporaryPassword = dependencies.generateTemporaryPassword
        ? dependencies.generateTemporaryPassword()
        : randomBytes(32).toString('base64url');
    } catch {
      throw new LocalAdminPasswordRecoveryError('password_generation_failed');
    }
    if (
      typeof temporaryPassword !== 'string'
      || temporaryPassword.length < PASSWORD_MIN_LENGTH
      || temporaryPassword.length > PASSWORD_MAX_LENGTH
    ) {
      throw new LocalAdminPasswordRecoveryError('password_generation_failed');
    }

    try {
      passwordHash = await (dependencies.hashPassword ?? argon2idHashPassword)(temporaryPassword);
    } catch {
      throw new LocalAdminPasswordRecoveryError('password_hash_failed');
    }
    if (!passwordHash) {
      throw new LocalAdminPasswordRecoveryError('password_hash_failed');
    }

    const outcome = await writeRecoveryTransaction(
      env,
      dependencies,
      preflightTarget,
      passwordHash,
    );
    if (!outcome.commitAcknowledged) {
      const confirmedCommit = await verifyCommittedEvent(
        env,
        dependencies,
        outcome.eventId,
        { userId: outcome.targetUserId },
      );
      if (!confirmedCommit) {
        throw new LocalAdminPasswordRecoveryError('commit_outcome_ambiguous');
      }
    }

    try {
      await dependencies.outputTemporaryPassword(
        `Temporary password (displayed once): ${temporaryPassword}`,
      );
    } catch {
      throw new LocalAdminPasswordRecoveryError('password_delivery_failed');
    }
  } finally {
    temporaryPassword = '';
    passwordHash = '';
  }
}

export function formatLocalAdminPasswordRecoveryError(error: unknown): string {
  if (error instanceof LocalAdminPasswordRecoveryError) {
    return `Local admin password recovery failed (${error.code}).`;
  }
  return 'Local admin password recovery failed (unexpected_failure).';
}
