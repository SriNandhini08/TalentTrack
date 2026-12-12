import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { hashPassword as argon2idHashPassword } from './security';
import {
  assertLocalAdminDatabaseTarget,
  assertLocalPostgresServiceOwnership,
} from './localAdminBootstrap';

export const APPROVED_LOCAL_ADMIN_EMAILS = [
  'srinandhinigovindan@gmail.com',
  'expertguidance4u@gmail.com',
] as const;

const APPLY_CONFIRMATION = 'APPLY LOCAL ADMIN PASSWORD PROVISIONING';
const PASSWORD_MIN_LENGTH = 12;
const PASSWORD_MAX_LENGTH = 1024;
const ADMIN_GUARD_LOCK_SQL = 'SELECT pg_catalog.pg_advisory_xact_lock(1729, 1)';

type ProvisioningMode = 'preflight' | 'apply';
type ApprovedEmail = typeof APPROVED_LOCAL_ADMIN_EMAILS[number];
type PasswordPair = [string, string];

export type LocalAdminPasswordProvisioningErrorCode =
  | 'invalid_arguments'
  | 'local_target_invalid'
  | 'postgres_service_unverified'
  | 'database_connection_failed'
  | 'database_identity_mismatch'
  | 'admin_guard_unavailable'
  | 'unexpected_account_state'
  | 'first_admin_missing'
  | 'audit_identity_unavailable'
  | 'apply_confirmation_required'
  | 'password_prompt_unavailable'
  | 'password_confirmation_mismatch'
  | 'passwords_must_differ'
  | 'password_validation_failed'
  | 'password_hash_failed'
  | 'database_operation_failed'
  | 'database_rollback_failed'
  | 'commit_outcome_ambiguous'
  | 'database_cleanup_failed';

export class LocalAdminPasswordProvisioningError extends Error {
  constructor(readonly code: LocalAdminPasswordProvisioningErrorCode) {
    super(`Local admin password provisioning stopped (${code}).`);
    this.name = 'LocalAdminPasswordProvisioningError';
  }
}

interface DatabaseRow {
  [key: string]: unknown;
}

interface QueryResult {
  rows: DatabaseRow[];
  rowCount: number | null;
}

export interface LocalAdminPasswordProvisioningClient {
  query(sql: string, values?: unknown[]): Promise<QueryResult>;
  release(error?: Error | boolean): void;
}

export interface LocalAdminPasswordProvisioningPool {
  connect(): Promise<LocalAdminPasswordProvisioningClient>;
  end(): Promise<void>;
}

export type LocalAdminPasswordProvisioningPoolFactory =
  (connectionString: string) => LocalAdminPasswordProvisioningPool;

export interface LocalAdminPasswordProvisioningDependencies {
  env?: NodeJS.ProcessEnv;
  poolFactory?: LocalAdminPasswordProvisioningPoolFactory;
  verifyLocalPostgresService?: () => Promise<void>;
  getAuthenticatedOperator?: () => Promise<AuthenticatedOperatorContext | null>;
  confirmApply?: () => Promise<boolean>;
  collectPasswords?: () => Promise<PasswordPair>;
  output?: (message: string) => void;
}

interface AccountRow {
  userId: string;
  loginId: string;
  normalizedLoginId: string;
  role: string;
  accountStatus: string;
}

interface ProvisioningPlan {
  firstAdmin: AccountRow;
  secondAdmin: AccountRow | null;
}

interface AuthenticatedOperatorContext {
  userId: string;
  sessionId: string;
}

const createPool: LocalAdminPasswordProvisioningPoolFactory = connectionString => new Pool({
  connectionString,
  ssl: false,
  connectionTimeoutMillis: 5_000,
  max: 1,
});

export function normalizeAdminLoginId(value: string): string {
  return value.trim().normalize('NFKC').toLocaleUpperCase('en-US');
}

export function parseLocalAdminPasswordProvisioningArgs(
  args: readonly string[],
): ProvisioningMode {
  if (args.length === 0) return 'preflight';
  if (args.length === 1 && args[0] === '--apply') return 'apply';
  throw new LocalAdminPasswordProvisioningError('invalid_arguments');
}

export function getLocalAdminPasswordApplyConfirmation(): string {
  return APPLY_CONFIRMATION;
}

export async function collectConfirmedAdminPasswords(
  prompt: (message: string) => Promise<string>,
): Promise<PasswordPair> {
  const passwords: string[] = [];
  try {
    for (const email of APPROVED_LOCAL_ADMIN_EMAILS) {
      let password = '';
      let confirmation = '';
      try {
        password = await prompt(`Initial password for ${email} (hidden): `);
        confirmation = await prompt(`Confirm initial password for ${email} (hidden): `);
        if (password !== confirmation) {
          throw new LocalAdminPasswordProvisioningError('password_confirmation_mismatch');
        }
        if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
          throw new LocalAdminPasswordProvisioningError('password_validation_failed');
        }
        passwords.push(password);
      } finally {
        password = '';
        confirmation = '';
      }
    }
    if (passwords[0] === passwords[1]) {
      throw new LocalAdminPasswordProvisioningError('passwords_must_differ');
    }
    const confirmedPasswords: PasswordPair = [passwords[0], passwords[1]];
    passwords.fill('');
    return confirmedPasswords;
  } catch (error) {
    passwords.fill('');
    throw error;
  }
}

async function assertDatabaseIdentity(
  client: LocalAdminPasswordProvisioningClient,
): Promise<void> {
  let result: QueryResult;
  try {
    result = await client.query(
      `SELECT pg_catalog.current_database() AS database_name,
              current_user AS runtime_role,
              pg_catalog.inet_server_port() AS server_port,
              pg_catalog.current_setting('server_version_num') AS server_version_num`,
    );
  } catch {
    throw new LocalAdminPasswordProvisioningError('database_identity_mismatch');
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
    throw new LocalAdminPasswordProvisioningError('database_identity_mismatch');
  }
}

async function assertMigration005Guard(
  client: LocalAdminPasswordProvisioningClient,
): Promise<void> {
  let result: QueryResult;
  try {
    result = await client.query(
      `SELECT
         to_regclass('talenttrack.app_user_admin_guard') IS NOT NULL AS guard_table_present,
         to_regclass('talenttrack.app_users_firebase_uid_uq') IS NOT NULL AS firebase_uid_index_present,
         (
           SELECT COUNT(*)::integer
             FROM pg_catalog.pg_trigger
            WHERE tgrelid = 'talenttrack.app_users'::regclass
              AND NOT tgisinternal
              AND tgenabled IN ('O', 'A')
              AND (
                (
                  tgname = 'app_users_admin_count_before_guard'
                  AND tgfoid = 'talenttrack.lock_app_user_admin_changes()'::regprocedure
                )
                OR (
                  tgname = 'app_users_admin_count_after_guard'
                  AND tgfoid = 'talenttrack.validate_app_user_admin_count()'::regprocedure
                )
              )
         ) AS enabled_guard_trigger_count,
         (
           SELECT COUNT(*)::integer
             FROM pg_catalog.pg_proc p
             JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'talenttrack'
              AND p.proname IN (
                'lock_app_user_admin_changes',
                'validate_app_user_admin_count'
              )
         ) AS guard_function_count,
         (
           SELECT COUNT(*)::integer
             FROM talenttrack.app_user_admin_guard
            WHERE guard_id = 1
         ) AS guard_row_count`,
    );
  } catch {
    throw new LocalAdminPasswordProvisioningError('admin_guard_unavailable');
  }

  const row = result.rows[0];
  if (
    result.rows.length !== 1
    || row?.guard_table_present !== true
    || row?.firebase_uid_index_present !== true
    || Number(row?.enabled_guard_trigger_count) !== 2
    || Number(row?.guard_function_count) !== 2
    || Number(row?.guard_row_count) !== 1
  ) {
    throw new LocalAdminPasswordProvisioningError('admin_guard_unavailable');
  }
}

function readAccountRows(rows: DatabaseRow[]): AccountRow[] {
  return rows.map(row => {
    if (
      typeof row.user_id !== 'string'
      || typeof row.login_id !== 'string'
      || typeof row.login_id_normalized !== 'string'
      || typeof row.role !== 'string'
      || typeof row.account_status !== 'string'
    ) {
      throw new LocalAdminPasswordProvisioningError('unexpected_account_state');
    }
    return {
      userId: row.user_id,
      loginId: row.login_id,
      normalizedLoginId: row.login_id_normalized,
      role: row.role,
      accountStatus: row.account_status,
    };
  });
}

function accountEmail(row: AccountRow): ApprovedEmail | null {
  const normalized = row.normalizedLoginId;
  const canonicalFromLogin = normalizeAdminLoginId(row.loginId);
  const expected = APPROVED_LOCAL_ADMIN_EMAILS.find(email =>
    normalizeAdminLoginId(email) === normalized
    && canonicalFromLogin === normalized,
  );
  return expected ?? null;
}

function createProvisioningPlan(rows: AccountRow[]): ProvisioningPlan {
  const rowsByEmail = new Map<ApprovedEmail, AccountRow[]>(
    APPROVED_LOCAL_ADMIN_EMAILS.map(email => [email, []]),
  );

  for (const row of rows) {
    const email = accountEmail(row);
    if (!email || row.role !== 'admin') {
      throw new LocalAdminPasswordProvisioningError('unexpected_account_state');
    }
    if (!['active', 'disabled', 'locked'].includes(row.accountStatus)) {
      throw new LocalAdminPasswordProvisioningError('unexpected_account_state');
    }
    rowsByEmail.get(email)?.push(row);
  }

  for (const email of APPROVED_LOCAL_ADMIN_EMAILS) {
    if ((rowsByEmail.get(email)?.length ?? 0) > 1) {
      throw new LocalAdminPasswordProvisioningError('unexpected_account_state');
    }
  }

  const firstAdmin = rowsByEmail.get(APPROVED_LOCAL_ADMIN_EMAILS[0])?.[0];
  if (!firstAdmin) {
    throw new LocalAdminPasswordProvisioningError('first_admin_missing');
  }

  return {
    firstAdmin,
    secondAdmin: rowsByEmail.get(APPROVED_LOCAL_ADMIN_EMAILS[1])?.[0] ?? null,
  };
}

async function readProvisioningPlan(
  client: LocalAdminPasswordProvisioningClient,
  lockRows: boolean,
): Promise<ProvisioningPlan> {
  let result: QueryResult;
  try {
    const normalizedEmails = APPROVED_LOCAL_ADMIN_EMAILS.map(normalizeAdminLoginId);
    result = await client.query(
      `SELECT user_id::text AS user_id, login_id, login_id_normalized, role, account_status
         FROM talenttrack.app_users
        WHERE role = 'admin'
           OR login_id_normalized = ANY($1::text[])
           OR login_id = ANY($2::text[])
        ORDER BY user_id
        ${lockRows ? 'FOR UPDATE' : ''}`,
      [normalizedEmails, [...APPROVED_LOCAL_ADMIN_EMAILS]],
    );
  } catch {
    throw new LocalAdminPasswordProvisioningError('database_operation_failed');
  }

  return createProvisioningPlan(readAccountRows(result.rows));
}

function outputPlan(
  plan: ProvisioningPlan,
  output: (message: string) => void,
): void {
  output(
    `PREFLIGHT: Approved administrator 1 is present with status ${plan.firstAdmin.accountStatus}; ` +
    'its user ID will be preserved and status set to active.',
  );
  output(plan.secondAdmin
    ? `PREFLIGHT: Approved administrator 2 is present with status ${plan.secondAdmin.accountStatus}; status will be set to active.`
    : 'PREFLIGHT: Approved administrator 2 is absent and will be created as active.',
  );
  output('PREFLIGHT: Only the two approved admin accounts and their active sessions are in scope.');
  output('APPLY requires an authenticated admin session so the operation can be audited.');
  output('Read-only preflight complete; no database changes were made.');
}

async function rollback(
  client: LocalAdminPasswordProvisioningClient,
): Promise<void> {
  try {
    await client.query('ROLLBACK');
  } catch {
    throw new LocalAdminPasswordProvisioningError('database_rollback_failed');
  }
}

async function updateAdmin(
  client: LocalAdminPasswordProvisioningClient,
  account: AccountRow,
  passwordHash: string,
): Promise<void> {
  let result: QueryResult;
  try {
    result = await client.query(
      `UPDATE talenttrack.app_users
          SET role = 'admin',
              account_status = 'active',
              password_hash = $2,
              must_change_password = TRUE,
              password_changed_at = CURRENT_TIMESTAMP,
              failed_login_count = 0,
              failed_login_window_started_at = NULL,
              locked_until = NULL,
              updated_at = CURRENT_TIMESTAMP
        WHERE user_id = $1
          AND role = 'admin'
          AND login_id_normalized = $3
      RETURNING user_id`,
      [account.userId, passwordHash, account.normalizedLoginId],
    );
  } catch {
    throw new LocalAdminPasswordProvisioningError('database_operation_failed');
  }
  if (result.rowCount !== 1) {
    throw new LocalAdminPasswordProvisioningError('unexpected_account_state');
  }
}

async function createSecondAdmin(
  client: LocalAdminPasswordProvisioningClient,
  email: ApprovedEmail,
  passwordHash: string,
): Promise<string> {
  const userId = randomUUID();
  let result: QueryResult;
  try {
    result = await client.query(
      `INSERT INTO talenttrack.app_users
         (user_id, login_id, login_id_normalized, password_hash, role,
          account_status, must_change_password, password_changed_at)
       VALUES ($1, $2, $3, $4, 'admin', 'active', TRUE, CURRENT_TIMESTAMP)
       RETURNING user_id`,
      [userId, email, normalizeAdminLoginId(email), passwordHash],
    );
  } catch {
    throw new LocalAdminPasswordProvisioningError('database_operation_failed');
  }
  if (result.rowCount !== 1) {
    throw new LocalAdminPasswordProvisioningError('unexpected_account_state');
  }
  return userId;
}

async function revokeAdminSessions(
  client: LocalAdminPasswordProvisioningClient,
  userIds: readonly string[],
): Promise<void> {
  try {
    await client.query(
      `UPDATE talenttrack.auth_sessions
          SET revoked_at = CURRENT_TIMESTAMP
        WHERE user_id = ANY($1::uuid[])
          AND revoked_at IS NULL`,
      [[...userIds]],
    );
  } catch {
    throw new LocalAdminPasswordProvisioningError('database_operation_failed');
  }
}

async function assertAuthenticatedOperator(
  client: LocalAdminPasswordProvisioningClient,
  operator: AuthenticatedOperatorContext,
): Promise<void> {
  let result: QueryResult;
  try {
    result = await client.query(
      `SELECT u.user_id::text AS user_id
         FROM talenttrack.auth_sessions s
         JOIN talenttrack.app_users u ON u.user_id = s.user_id
        WHERE s.session_id = $1
          AND s.user_id = $2
          AND s.revoked_at IS NULL
          AND s.expires_at > CURRENT_TIMESTAMP
          AND u.role = 'admin'
          AND u.account_status = 'active'
          AND u.must_change_password = FALSE
        FOR UPDATE OF s, u`,
      [operator.sessionId, operator.userId],
    );
  } catch {
    throw new LocalAdminPasswordProvisioningError('audit_identity_unavailable');
  }
  if (result.rowCount !== 1) {
    throw new LocalAdminPasswordProvisioningError('audit_identity_unavailable');
  }
}

async function writeAdminAuditEvents(
  client: LocalAdminPasswordProvisioningClient,
  actorUserId: string,
  subjectUserIds: readonly string[],
  eventIds: readonly string[],
): Promise<void> {
  for (const [index, subjectUserId] of subjectUserIds.entries()) {
    let result: QueryResult;
    try {
      result = await client.query(
        `INSERT INTO talenttrack.admin_audit_events
           (event_id, actor_user_id, action_code, subject_type, subject_id, details)
         VALUES ($1, $2, 'admin.password_provisioned', 'admin', $3, $4::jsonb)`,
        [
          eventIds[index],
          actorUserId,
          subjectUserId,
          JSON.stringify({
            source: 'local-admin-password-provisioning',
            mustChangePassword: true,
          }),
        ],
      );
    } catch {
      throw new LocalAdminPasswordProvisioningError('database_operation_failed');
    }
    if (result.rowCount !== 1) {
      throw new LocalAdminPasswordProvisioningError('database_operation_failed');
    }
  }
}

async function verifyCommittedState(
  poolFactory: LocalAdminPasswordProvisioningPoolFactory,
  connectionString: string,
  expectedAccounts: readonly {
    userId: string;
    email: ApprovedEmail;
    passwordHash: string;
  }[],
  auditEventIds: readonly string[],
  actorUserId: string,
): Promise<boolean> {
  let pool: LocalAdminPasswordProvisioningPool | undefined;
  let client: LocalAdminPasswordProvisioningClient | undefined;
  let transactionOpen = false;
  try {
    pool = poolFactory(connectionString);
    client = await pool.connect();
    await assertDatabaseIdentity(client);
    await client.query('BEGIN READ ONLY');
    transactionOpen = true;

    const accounts = await client.query(
      `SELECT user_id::text AS user_id, login_id, login_id_normalized,
              password_hash, role, account_status, must_change_password
         FROM talenttrack.app_users
        WHERE user_id = ANY($1::uuid[])`,
      [expectedAccounts.map(account => account.userId)],
    );
    if (accounts.rows.length !== expectedAccounts.length) return false;
    for (const expected of expectedAccounts) {
      const actual = accounts.rows.find(row => row.user_id === expected.userId);
      if (
        !actual
        || normalizeAdminLoginId(String(actual.login_id)) !== normalizeAdminLoginId(expected.email)
        || actual.login_id_normalized !== normalizeAdminLoginId(expected.email)
        || actual.password_hash !== expected.passwordHash
        || actual.role !== 'admin'
        || actual.account_status !== 'active'
        || actual.must_change_password !== true
      ) {
        return false;
      }
    }

    const audit = await client.query(
      `SELECT event_id::text AS event_id, actor_user_id::text AS actor_user_id,
              subject_id::text AS subject_id, action_code, subject_type
         FROM talenttrack.admin_audit_events
        WHERE event_id = ANY($1::uuid[])`,
      [[...auditEventIds]],
    );
    const expectedEventIds = new Set(auditEventIds);
    const expectedSubjectIds = new Set(expectedAccounts.map(account => account.userId));
    if (
      audit.rows.length !== expectedAccounts.length
      || audit.rows.some(row =>
        !expectedEventIds.has(String(row.event_id))
        || !expectedSubjectIds.has(String(row.subject_id))
        || row.actor_user_id !== actorUserId
        || row.action_code !== 'admin.password_provisioned'
        || row.subject_type !== 'admin',
      )
    ) {
      return false;
    }

    await client.query('ROLLBACK');
    transactionOpen = false;
    return true;
  } catch {
    return false;
  } finally {
    if (client && transactionOpen) {
      try {
        await client.query('ROLLBACK');
      } catch {
        transactionOpen = false;
      }
    }
    if (client) {
      try {
        client.release();
      } catch {
        // The commit outcome remains unknown if verification cleanup fails.
      }
    }
    if (pool) {
      try {
        await pool.end();
      } catch {
        // The commit outcome remains unknown if verification cleanup fails.
      }
    }
  }
}

export async function runLocalAdminPasswordProvisioning(
  args: readonly string[],
  dependencies: LocalAdminPasswordProvisioningDependencies = {},
): Promise<void> {
  const mode = parseLocalAdminPasswordProvisioningArgs(args);
  const env = dependencies.env ?? process.env;
  const output = dependencies.output ?? console.log;

  let databaseUrl: URL;
  try {
    databaseUrl = assertLocalAdminDatabaseTarget(env);
  } catch {
    throw new LocalAdminPasswordProvisioningError('local_target_invalid');
  }

  try {
    await (dependencies.verifyLocalPostgresService ?? assertLocalPostgresServiceOwnership)();
  } catch {
    throw new LocalAdminPasswordProvisioningError('postgres_service_unverified');
  }

  let pool: LocalAdminPasswordProvisioningPool;
  try {
    pool = (dependencies.poolFactory ?? createPool)(databaseUrl.toString());
  } catch {
    throw new LocalAdminPasswordProvisioningError('database_connection_failed');
  }

  let client: LocalAdminPasswordProvisioningClient | undefined;
  let transactionOpen = false;
  let transactionCommitted = false;
  let discardClient = false;
  let operationError: LocalAdminPasswordProvisioningError | undefined;
  let cleanupFailed = false;

  try {
    try {
      client = await pool.connect();
    } catch {
      throw new LocalAdminPasswordProvisioningError('database_connection_failed');
    }

    await assertDatabaseIdentity(client);
    await client.query('BEGIN READ ONLY');
    transactionOpen = true;
    await assertMigration005Guard(client);
    const preflightPlan = await readProvisioningPlan(client, false);
    await client.query('ROLLBACK');
    transactionOpen = false;
    outputPlan(preflightPlan, output);

    if (mode === 'preflight') return;

    let operator: AuthenticatedOperatorContext | null;
    try {
      operator = await dependencies.getAuthenticatedOperator?.() ?? null;
    } catch {
      throw new LocalAdminPasswordProvisioningError('audit_identity_unavailable');
    }
    if (
      !operator
      || typeof operator.userId !== 'string'
      || operator.userId.length === 0
      || typeof operator.sessionId !== 'string'
      || operator.sessionId.length === 0
    ) {
      throw new LocalAdminPasswordProvisioningError('audit_identity_unavailable');
    }

    let confirmed = false;
    try {
      confirmed = await dependencies.confirmApply?.() ?? false;
    } catch {
      throw new LocalAdminPasswordProvisioningError('apply_confirmation_required');
    }
    if (!confirmed) {
      throw new LocalAdminPasswordProvisioningError('apply_confirmation_required');
    }

    let passwords: PasswordPair | undefined;
    try {
      if (!dependencies.collectPasswords) {
        throw new LocalAdminPasswordProvisioningError('password_prompt_unavailable');
      }
      passwords = await dependencies.collectPasswords();
    } catch (error) {
      if (error instanceof LocalAdminPasswordProvisioningError) throw error;
      throw new LocalAdminPasswordProvisioningError('password_prompt_unavailable');
    }
    if (
      !passwords
      || passwords.length !== 2
      || passwords[0] === passwords[1]
      || passwords.some(password =>
        typeof password !== 'string'
        || password.length < PASSWORD_MIN_LENGTH
        || password.length > PASSWORD_MAX_LENGTH,
      )
    ) {
      passwords?.fill('');
      throw new LocalAdminPasswordProvisioningError('password_validation_failed');
    }

    const hash = argon2idHashPassword;
    let passwordHashes: PasswordPair | undefined;
    try {
      const firstHash = await hash(passwords[0]);
      const secondHash = await hash(passwords[1]);
      passwordHashes = [firstHash, secondHash];
    } catch {
      throw new LocalAdminPasswordProvisioningError('password_hash_failed');
    } finally {
      passwords?.fill('');
    }
    if (!passwordHashes) {
      throw new LocalAdminPasswordProvisioningError('password_hash_failed');
    }

    try {
      await client.query('BEGIN');
      transactionOpen = true;
      await client.query(ADMIN_GUARD_LOCK_SQL);
      await assertDatabaseIdentity(client);
      await assertMigration005Guard(client);
      const plan = await readProvisioningPlan(client, true);
      await assertAuthenticatedOperator(client, operator);

      await updateAdmin(client, plan.firstAdmin, passwordHashes[0]);
      const secondAdminUserId = plan.secondAdmin
        ? plan.secondAdmin.userId
        : await createSecondAdmin(
          client,
          APPROVED_LOCAL_ADMIN_EMAILS[1],
          passwordHashes[1],
        );
      if (plan.secondAdmin) {
        await updateAdmin(client, plan.secondAdmin, passwordHashes[1]);
      }
      const subjectUserIds = [plan.firstAdmin.userId, secondAdminUserId];
      const auditEventIds = [randomUUID(), randomUUID()];
      await writeAdminAuditEvents(client, operator.userId, subjectUserIds, auditEventIds);
      await revokeAdminSessions(client, [
        plan.firstAdmin.userId,
        secondAdminUserId,
      ]);

      let commitAcknowledged = false;
      try {
        await client.query('COMMIT');
        transactionOpen = false;
        commitAcknowledged = true;
      } catch {
        discardClient = true;
        const verified = await verifyCommittedState(
          dependencies.poolFactory ?? createPool,
          databaseUrl.toString(),
          [
            {
              userId: plan.firstAdmin.userId,
              email: APPROVED_LOCAL_ADMIN_EMAILS[0],
              passwordHash: passwordHashes[0],
            },
            {
              userId: secondAdminUserId,
              email: APPROVED_LOCAL_ADMIN_EMAILS[1],
              passwordHash: passwordHashes[1],
            },
          ],
          auditEventIds,
          operator.userId,
        );
        if (verified) {
          transactionOpen = false;
          commitAcknowledged = true;
        } else {
          throw new LocalAdminPasswordProvisioningError('commit_outcome_ambiguous');
        }
      }
      if (!commitAcknowledged) {
        throw new LocalAdminPasswordProvisioningError('commit_outcome_ambiguous');
      }
      transactionCommitted = true;
      output('Both approved administrator accounts are active admins and require password changes.');
      output('Only the two approved admin accounts and their active sessions were changed.');
      output('Authenticated operator and both admin password changes were recorded in admin_audit_events.');
      output('Local administrator password provisioning completed.');
    } finally {
      passwordHashes.fill('');
    }
  } catch (error) {
    if (transactionOpen && client) {
      try {
        await rollback(client);
        transactionOpen = false;
      } catch {
        operationError = error instanceof LocalAdminPasswordProvisioningError
          && error.code === 'commit_outcome_ambiguous'
          ? error
          : new LocalAdminPasswordProvisioningError('database_rollback_failed');
      }
    }
    operationError ??= error instanceof LocalAdminPasswordProvisioningError
      ? error
      : new LocalAdminPasswordProvisioningError('database_operation_failed');
  } finally {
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
  }

  if (operationError) throw operationError;
  if (cleanupFailed) {
    if (transactionCommitted) {
      output('The transaction committed, but connection cleanup reported an error. Do not retry provisioning.');
      return;
    }
    throw new LocalAdminPasswordProvisioningError('database_cleanup_failed');
  }
}

export function formatLocalAdminPasswordProvisioningError(error: unknown): string {
  if (error instanceof LocalAdminPasswordProvisioningError) {
    if (error.code === 'audit_identity_unavailable') {
      return 'Local admin password provisioning stopped (audit_identity_unavailable); apply requires a verified admin session and audit actor.';
    }
    if (error.code === 'commit_outcome_ambiguous') {
      return 'Local admin password provisioning stopped (commit_outcome_ambiguous); verify the read-only preflight before retrying apply.';
    }
    return `Local admin password provisioning stopped (${error.code}); sensitive details were suppressed.`;
  }
  return 'Local admin password provisioning stopped (unexpected_failure); sensitive details were suppressed.';
}
