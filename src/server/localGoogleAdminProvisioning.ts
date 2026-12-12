import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import {
  assertLocalAdminDatabaseTarget,
  assertLocalPostgresServiceOwnership,
} from './localAdminBootstrap';
import {
  createFirebaseAdminUserLookup,
  type FirebaseAdminUserLookup,
} from './firebaseAdmin';

export const APPROVED_GOOGLE_ADMIN_EMAILS = [
  'srinandhinigovindan@gmail.com',
  'expertguidance4u@gmail.com',
] as const;

const EXPECTED_FIREBASE_PROJECT_ID = 'talenttrack-development';
const APPLY_CONFIRMATION = 'APPLY LOCAL GOOGLE ADMIN PROVISIONING';

type ProvisioningMode = 'dry-run' | 'apply';

export type LocalGoogleAdminProvisioningErrorCode =
  | 'invalid_arguments'
  | 'apply_confirmation_required'
  | 'local_target_invalid'
  | 'postgres_service_unverified'
  | 'firebase_configuration_invalid'
  | 'firebase_user_lookup_failed'
  | 'firebase_identity_invalid'
  | 'duplicate_firebase_uid'
  | 'database_connection_failed'
  | 'database_identity_mismatch'
  | 'first_admin_missing'
  | 'unexpected_account_state'
  | 'database_operation_failed'
  | 'database_rollback_failed'
  | 'database_cleanup_failed';

export class LocalGoogleAdminProvisioningError extends Error {
  constructor(readonly code: LocalGoogleAdminProvisioningErrorCode) {
    super(`Local Google admin provisioning stopped (${code}).`);
    this.name = 'LocalGoogleAdminProvisioningError';
  }
}

interface ProvisioningRow {
  database_name?: unknown;
  runtime_role?: unknown;
  server_port?: unknown;
  server_version_num?: unknown;
  user_id?: unknown;
  login_id?: unknown;
  login_id_normalized?: unknown;
  role?: unknown;
  account_status?: unknown;
  firebase_uid?: unknown;
}

interface ProvisioningQueryResult {
  rows: ProvisioningRow[];
  rowCount: number | null;
}

export interface LocalGoogleAdminProvisioningClient {
  query(sql: string, values?: unknown[]): Promise<ProvisioningQueryResult>;
  release(): void;
}

export interface LocalGoogleAdminProvisioningPool {
  connect(): Promise<LocalGoogleAdminProvisioningClient>;
  end(): Promise<void>;
}

export type LocalGoogleAdminProvisioningPoolFactory =
  (connectionString: string) => LocalGoogleAdminProvisioningPool;

export interface LocalGoogleAdminProvisioningDependencies {
  env?: NodeJS.ProcessEnv;
  createFirebaseUserLookup?: (
    env: NodeJS.ProcessEnv,
  ) => FirebaseAdminUserLookup | null;
  poolFactory?: LocalGoogleAdminProvisioningPoolFactory;
  verifyLocalPostgresService?: () => Promise<void>;
  confirmApply?: () => Promise<boolean>;
  output?: (message: string) => void;
}

interface VerifiedIdentity {
  email: typeof APPROVED_GOOGLE_ADMIN_EMAILS[number];
  normalizedLoginId: string;
  uid: string;
}

interface AccountRow {
  userId: string;
  loginId: string;
  normalizedLoginId: string;
  role: string;
  accountStatus: string;
  firebaseUid: string | null;
}

interface ProvisioningPlan {
  firstAdmin: AccountRow;
  secondAdmin: AccountRow | null;
  linkFirstAdmin: boolean;
  createSecondAdmin: boolean;
  alreadyComplete: boolean;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

const createPool: LocalGoogleAdminProvisioningPoolFactory = connectionString => new Pool({
  connectionString,
  ssl: false,
  connectionTimeoutMillis: 5_000,
  max: 1,
});

export function parseLocalGoogleAdminProvisioningArgs(
  args: readonly string[],
): ProvisioningMode {
  if (args.length === 0) return 'dry-run';
  if (args.length === 1 && args[0] === '--apply') return 'apply';
  throw new LocalGoogleAdminProvisioningError('invalid_arguments');
}

export function normalizeApprovedEmail(value: string): string {
  return value.trim().normalize('NFKC').toLocaleLowerCase('en-US');
}

export function normalizeLoginId(value: string): string {
  return value.trim().normalize('NFKC').toLocaleUpperCase('en-US');
}

function assertExactFirebaseConfiguration(lookup: FirebaseAdminUserLookup): void {
  const expectedEmails = [...APPROVED_GOOGLE_ADMIN_EMAILS].sort();
  const configuredEmails = [...lookup.allowedAdminEmails]
    .map(normalizeApprovedEmail)
    .sort();

  if (
    lookup.projectId !== EXPECTED_FIREBASE_PROJECT_ID
    || configuredEmails.length !== expectedEmails.length
    || configuredEmails.some((email, index) => email !== expectedEmails[index])
  ) {
    throw new LocalGoogleAdminProvisioningError('firebase_configuration_invalid');
  }
}

async function getVerifiedIdentities(
  lookup: FirebaseAdminUserLookup,
): Promise<[VerifiedIdentity, VerifiedIdentity]> {
  assertExactFirebaseConfiguration(lookup);

  const resolved = await Promise.all(APPROVED_GOOGLE_ADMIN_EMAILS.map(async email => {
    let user: Awaited<ReturnType<FirebaseAdminUserLookup['getUserByEmail']>>;
    try {
      user = await lookup.getUserByEmail(email);
    } catch {
      throw new LocalGoogleAdminProvisioningError('firebase_user_lookup_failed');
    }

    if (
      typeof user.uid !== 'string'
      || user.uid.length === 0
      || user.email === null
      || normalizeApprovedEmail(user.email) !== email
      || user.emailVerified !== true
      || user.disabled !== false
    ) {
      throw new LocalGoogleAdminProvisioningError('firebase_identity_invalid');
    }

    return {
      email,
      normalizedLoginId: normalizeLoginId(email),
      uid: user.uid,
    };
  }));

  if (resolved[0].uid === resolved[1].uid) {
    throw new LocalGoogleAdminProvisioningError('duplicate_firebase_uid');
  }

  return [resolved[0], resolved[1]];
}

async function assertDatabaseIdentity(
  client: LocalGoogleAdminProvisioningClient,
): Promise<void> {
  let result: ProvisioningQueryResult;
  try {
    result = await client.query(
      `SELECT pg_catalog.current_database() AS database_name,
              current_user AS runtime_role,
              pg_catalog.inet_server_port() AS server_port,
              pg_catalog.current_setting('server_version_num') AS server_version_num`,
    );
  } catch {
    throw new LocalGoogleAdminProvisioningError('database_identity_mismatch');
  }

  const row = result.rows[0];
  const versionNumber = Number(row?.server_version_num);
  const majorVersion = Math.floor(versionNumber / 10_000);
  if (
    result.rows.length !== 1
    || row?.database_name !== 'talenttrack_dev'
    || row?.runtime_role !== 'talenttrack_local'
    || Number(row?.server_port) !== 5433
    || !Number.isInteger(versionNumber)
    || majorVersion !== 18
  ) {
    throw new LocalGoogleAdminProvisioningError('database_identity_mismatch');
  }
}

function readAccountRows(rows: ProvisioningRow[]): AccountRow[] {
  return rows.map(row => {
    const firebaseUid = row.firebase_uid;
    if (
      typeof row.user_id !== 'string'
      || typeof row.login_id !== 'string'
      || typeof row.login_id_normalized !== 'string'
      || typeof row.role !== 'string'
      || typeof row.account_status !== 'string'
      || !isNullableString(firebaseUid)
    ) {
      throw new LocalGoogleAdminProvisioningError('unexpected_account_state');
    }
    return {
      userId: row.user_id,
      loginId: row.login_id,
      normalizedLoginId: row.login_id_normalized,
      role: row.role,
      accountStatus: row.account_status,
      firebaseUid,
    };
  });
}

function createProvisioningPlan(
  rows: AccountRow[],
  identities: readonly [VerifiedIdentity, VerifiedIdentity],
): ProvisioningPlan {
  const [firstIdentity, secondIdentity] = identities;
  const firstMatches = rows.filter(row =>
    row.loginId === firstIdentity.email
    || row.normalizedLoginId === firstIdentity.normalizedLoginId,
  );
  const secondMatches = rows.filter(row =>
    row.loginId === secondIdentity.email
    || row.normalizedLoginId === secondIdentity.normalizedLoginId,
  );

  if (firstMatches.length === 0) {
    throw new LocalGoogleAdminProvisioningError('first_admin_missing');
  }
  if (firstMatches.length > 1 || secondMatches.length > 1) {
    throw new LocalGoogleAdminProvisioningError('unexpected_account_state');
  }

  const firstAdmin = firstMatches[0];
  const secondAdmin = secondMatches[0] ?? null;
  if (
    firstAdmin.role !== 'admin'
    || firstAdmin.accountStatus !== 'active'
    || normalizeLoginId(firstAdmin.loginId) !== firstIdentity.normalizedLoginId
    || firstAdmin.normalizedLoginId !== firstIdentity.normalizedLoginId
  ) {
    throw new LocalGoogleAdminProvisioningError('unexpected_account_state');
  }
  if (
    firstAdmin.firebaseUid !== null
    && firstAdmin.firebaseUid !== firstIdentity.uid
  ) {
    throw new LocalGoogleAdminProvisioningError('unexpected_account_state');
  }

  if (secondAdmin && (
    secondAdmin.role !== 'admin'
    || secondAdmin.accountStatus !== 'active'
    || normalizeLoginId(secondAdmin.loginId) !== secondIdentity.normalizedLoginId
    || secondAdmin.normalizedLoginId !== secondIdentity.normalizedLoginId
    || secondAdmin.firebaseUid !== secondIdentity.uid
  )) {
    throw new LocalGoogleAdminProvisioningError('unexpected_account_state');
  }

  for (const row of rows) {
    if (
      row.firebaseUid === firstIdentity.uid && row.userId !== firstAdmin.userId
      || row.firebaseUid === secondIdentity.uid
        && row.userId !== secondAdmin?.userId
    ) {
      throw new LocalGoogleAdminProvisioningError('unexpected_account_state');
    }
  }

  const admins = rows.filter(row => row.role === 'admin');
  const expectedAdminIds = new Set([
    firstAdmin.userId,
    ...(secondAdmin ? [secondAdmin.userId] : []),
  ]);
  if (
    admins.length !== expectedAdminIds.size
    || admins.some(admin => !expectedAdminIds.has(admin.userId))
  ) {
    throw new LocalGoogleAdminProvisioningError('unexpected_account_state');
  }

  return {
    firstAdmin,
    secondAdmin,
    linkFirstAdmin: firstAdmin.firebaseUid === null,
    createSecondAdmin: secondAdmin === null,
    alreadyComplete: firstAdmin.firebaseUid === firstIdentity.uid
      && secondAdmin?.firebaseUid === secondIdentity.uid,
  };
}

async function readProvisioningPlan(
  client: LocalGoogleAdminProvisioningClient,
  identities: readonly [VerifiedIdentity, VerifiedIdentity],
  lockRows: boolean,
): Promise<ProvisioningPlan> {
  const rows = await client.query(
    `SELECT user_id, login_id, login_id_normalized, role, account_status, firebase_uid
       FROM talenttrack.app_users
      WHERE role = 'admin'
         OR login_id_normalized = ANY($1::text[])
         OR firebase_uid = ANY($2::text[])
         OR login_id = ANY($3::text[])
      ${lockRows ? 'FOR UPDATE' : ''}`,
    [
      identities.map(identity => identity.normalizedLoginId),
      identities.map(identity => identity.uid),
      identities.map(identity => identity.email),
    ],
  );
  return createProvisioningPlan(readAccountRows(rows.rows), identities);
}

function outputPlan(
  plan: ProvisioningPlan,
  mode: ProvisioningMode,
  output: (message: string) => void,
): void {
  if (plan.alreadyComplete) {
    output(`${mode === 'dry-run' ? 'DRY RUN: ' : ''}Both approved admin accounts are already provisioned.`);
  } else {
    output(
      `${mode === 'dry-run' ? 'DRY RUN: ' : ''}Approved account 1: ${
        plan.linkFirstAdmin ? 'Firebase link required.' : 'Firebase link already matches.'
      }`,
    );
    output(
      `${mode === 'dry-run' ? 'DRY RUN: ' : ''}Approved account 2: ${
        plan.createSecondAdmin ? 'admin account creation required.' : 'account already provisioned.'
      }`,
    );
  }
  output('No application audit event will be written; this utility has no authenticated operator identity.');
  if (mode === 'dry-run') output('Dry run complete; no database changes were made.');
}

export async function runLocalGoogleAdminProvisioning(
  args: readonly string[],
  dependencies: LocalGoogleAdminProvisioningDependencies = {},
): Promise<void> {
  const mode = parseLocalGoogleAdminProvisioningArgs(args);
  const env = dependencies.env ?? process.env;
  const output = dependencies.output ?? console.log;

  let databaseUrl: URL;
  try {
    databaseUrl = assertLocalAdminDatabaseTarget(env);
  } catch {
    throw new LocalGoogleAdminProvisioningError('local_target_invalid');
  }

  if (mode === 'apply') {
    let confirmed = false;
    try {
      confirmed = await dependencies.confirmApply?.() ?? false;
    } catch {
      throw new LocalGoogleAdminProvisioningError('apply_confirmation_required');
    }
    if (!confirmed) {
      throw new LocalGoogleAdminProvisioningError('apply_confirmation_required');
    }
  }

  try {
    await (dependencies.verifyLocalPostgresService ?? assertLocalPostgresServiceOwnership)();
  } catch {
    throw new LocalGoogleAdminProvisioningError('postgres_service_unverified');
  }

  let firebaseLookup: FirebaseAdminUserLookup | null;
  try {
    firebaseLookup = (dependencies.createFirebaseUserLookup ?? createFirebaseAdminUserLookup)(env);
  } catch {
    throw new LocalGoogleAdminProvisioningError('firebase_configuration_invalid');
  }
  if (!firebaseLookup) {
    throw new LocalGoogleAdminProvisioningError('firebase_configuration_invalid');
  }

  const identities = await getVerifiedIdentities(firebaseLookup);

  let pool: LocalGoogleAdminProvisioningPool;
  try {
    pool = (dependencies.poolFactory ?? createPool)(databaseUrl.toString());
  } catch {
    throw new LocalGoogleAdminProvisioningError('database_connection_failed');
  }

  let client: LocalGoogleAdminProvisioningClient | undefined;
  let transactionOpen = false;
  let cleanupFailed = false;
  let operationError: LocalGoogleAdminProvisioningError | undefined;

  try {
    client = await pool.connect();
    await assertDatabaseIdentity(client);
    await client.query(mode === 'dry-run' ? 'BEGIN READ ONLY' : 'BEGIN');
    transactionOpen = true;

    if (mode === 'apply') {
      await client.query('SELECT pg_catalog.pg_advisory_xact_lock(1729, 1)');
    }

    const plan = await readProvisioningPlan(client, identities, mode === 'apply');
    if (mode === 'dry-run') {
      outputPlan(plan, mode, output);
      await client.query('ROLLBACK');
      transactionOpen = false;
    } else if (plan.alreadyComplete) {
      await client.query('COMMIT');
      transactionOpen = false;
      outputPlan(plan, mode, output);
    } else {
      await assertDatabaseIdentity(client);

      if (plan.linkFirstAdmin) {
        const linked = await client.query(
          `UPDATE talenttrack.app_users
              SET firebase_uid = $2,
                  updated_at = CURRENT_TIMESTAMP
            WHERE user_id = $1
              AND role = 'admin'
              AND account_status = 'active'
              AND firebase_uid IS NULL
          RETURNING user_id`,
          [plan.firstAdmin.userId, identities[0].uid],
        );
        if (linked.rowCount !== 1) {
          throw new LocalGoogleAdminProvisioningError('unexpected_account_state');
        }
      }

      if (plan.createSecondAdmin) {
        const normalizedLoginId = normalizeLoginId(identities[1].email);
        const created = await client.query(
          `INSERT INTO talenttrack.app_users
             (user_id, login_id, login_id_normalized, password_hash, role,
              account_status, firebase_uid)
           VALUES ($1, $2, $3, NULL, 'admin', 'active', $4)
          RETURNING user_id`,
          [
            randomUUID(),
            identities[1].email,
            normalizedLoginId,
            identities[1].uid,
          ],
        );
        if (created.rowCount !== 1) {
          throw new LocalGoogleAdminProvisioningError('unexpected_account_state');
        }
      }

      await client.query('COMMIT');
      transactionOpen = false;
      outputPlan(plan, mode, output);
      output('Local Google admin provisioning completed.');
    }
  } catch (error) {
    if (transactionOpen && client) {
      try {
        await client.query('ROLLBACK');
        transactionOpen = false;
      } catch {
        operationError = new LocalGoogleAdminProvisioningError('database_rollback_failed');
      }
    }
    operationError ??= error instanceof LocalGoogleAdminProvisioningError
      ? error
      : new LocalGoogleAdminProvisioningError('database_operation_failed');
  } finally {
    if (client) {
      try {
        client.release();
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
    throw new LocalGoogleAdminProvisioningError('database_cleanup_failed');
  }
}

export function getApplyConfirmationText(): string {
  return APPLY_CONFIRMATION;
}

export function formatLocalGoogleAdminProvisioningError(error: unknown): string {
  if (error instanceof LocalGoogleAdminProvisioningError) {
    return `Local Google admin provisioning stopped (${error.code}); sensitive details were suppressed.`;
  }
  return 'Local Google admin provisioning stopped (unexpected_failure); sensitive details were suppressed.';
}
