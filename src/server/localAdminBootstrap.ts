import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { Pool } from 'pg';
import { hashPassword, isValidLoginId } from './security';
import { assertTalentTrackLocalDatabaseTarget } from './localDatabaseTarget';
import type { AdminBootstrapPoolFactory } from './adminBootstrap';

const execFileAsync = promisify(execFile);

const FORBIDDEN_CONNECTION_VARIABLES = [
  'DATABASE_URL',
  'DATABASE_URL_UNPOOLED',
  'NEON_DATABASE_URL',
  'NEON_DATABASE_URL_UNPOOLED',
  'NEON_URL',
] as const;

export const WINDOWS_POSTGRES_OWNER_CHECK = String.raw`
$ErrorActionPreference = 'Stop'
$service = Get-CimInstance -ClassName Win32_Service -Filter "Name='postgresql-x64-18'"
if ($null -eq $service -or $service.State -ne 'Running' -or $service.ProcessId -le 0) { exit 11 }

$expectedPgCtl = Join-Path $env:ProgramFiles 'PostgreSQL\18\bin\pg_ctl.exe'
$serviceExecutable = $null
if ($service.PathName -match '^"([^"]+)"') {
  $serviceExecutable = $Matches[1]
} elseif ($service.PathName -match '^(\S+)') {
  $serviceExecutable = $Matches[1]
}
if (-not $serviceExecutable -or
    -not [string]::Equals(
      [IO.Path]::GetFullPath($serviceExecutable),
      [IO.Path]::GetFullPath($expectedPgCtl),
      [System.StringComparison]::OrdinalIgnoreCase
    )) { exit 12 }

$listeners = @(Get-NetTCPConnection -LocalPort 5433 -State Listen)
if ($listeners.Count -eq 0) { exit 13 }
$listenerProcessIds = @($listeners | Select-Object -ExpandProperty OwningProcess -Unique)
foreach ($listenerProcessId in $listenerProcessIds) {
  $listenerProcess = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId=$listenerProcessId"
  if ($null -eq $listenerProcess -or
      $listenerProcess.Name -ine 'postgres.exe' -or
      $listenerProcess.ParentProcessId -ne $service.ProcessId) { exit 14 }

  $pgCtlProcess = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId=$($listenerProcess.ParentProcessId)"
  if ($null -eq $pgCtlProcess -or
      $pgCtlProcess.Name -ine 'pg_ctl.exe' -or
      $pgCtlProcess.ProcessId -ne $service.ProcessId) { exit 14 }
}

[Console]::Out.Write('verified')
`;

export interface LocalAdminCredentials {
  loginId: string;
  password: string;
}

export type LocalAdminBootstrapPhase =
  | 'environment_validation'
  | 'target_validation'
  | 'password_validation'
  | 'postgresql_ownership_verification'
  | 'database_connection'
  | 'transaction_begin'
  | 'existing_admin_check'
  | 'password_hashing'
  | 'insert'
  | 'commit'
  | 'rollback'
  | 'cleanup';

export type LocalAdminBootstrapCommitOutcome =
  | 'definitely_not_committed'
  | 'commit_acknowledged'
  | 'unknown';

export interface LocalAdminBootstrapDiagnostic {
  phase: LocalAdminBootstrapPhase;
  commitOutcome: LocalAdminBootstrapCommitOutcome;
  originalPhase?: LocalAdminBootstrapPhase;
  sqlState?: string;
  rollbackSqlState?: string;
  cleanupSqlState?: string;
  reason?: 'administrator_exists';
}

export class LocalAdminBootstrapError extends Error {
  constructor(message: string, readonly diagnostic?: LocalAdminBootstrapDiagnostic) {
    super(message);
    this.name = 'LocalAdminBootstrapError';
  }
}

function getSqlState(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) return undefined;
  const code = error.code;
  return typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code) ? code : undefined;
}

export function formatLocalAdminBootstrapError(error: unknown): string {
  if (!(error instanceof LocalAdminBootstrapError) || !error.diagnostic) {
    return 'Local admin bootstrap failed phase=unexpected_failure commit_outcome=unknown.';
  }

  const { diagnostic } = error;
  const details = [
    `phase=${diagnostic.phase}`,
    `error_code=local_admin_bootstrap_${diagnostic.phase}`,
    `commit_outcome=${diagnostic.commitOutcome}`,
  ];
  if (diagnostic.originalPhase) details.push(`original_phase=${diagnostic.originalPhase}`);
  if (diagnostic.reason) details.push(`reason=${diagnostic.reason}`);
  if (diagnostic.sqlState) details.push(`sqlstate=${diagnostic.sqlState}`);
  if (diagnostic.rollbackSqlState) details.push(`rollback_sqlstate=${diagnostic.rollbackSqlState}`);
  if (diagnostic.cleanupSqlState) details.push(`cleanup_sqlstate=${diagnostic.cleanupSqlState}`);
  return `Local administrator bootstrap failed ${details.join(' ')}.`;
}

export async function assertLocalPostgresServiceOwnership(): Promise<void> {
  if (process.platform !== 'win32') {
    throw new LocalAdminBootstrapError('Local admin bootstrap requires the verified Windows PostgreSQL service.');
  }

  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', WINDOWS_POSTGRES_OWNER_CHECK],
      { windowsHide: true, timeout: 10_000, maxBuffer: 8_192 },
    );
    if (stdout.trim() !== 'verified') {
      throw new LocalAdminBootstrapError('PostgreSQL 18 does not own local port 5433; refusing to connect.');
    }
  } catch {
    throw new LocalAdminBootstrapError('Could not verify PostgreSQL 18 owns local port 5433; refusing to connect.');
  }
}

const createPool: AdminBootstrapPoolFactory = connectionString => new Pool({
  connectionString,
  ssl: false,
  connectionTimeoutMillis: 5_000,
  max: 1,
});

export function assertLocalAdminDatabaseTarget(
  env: NodeJS.ProcessEnv = process.env,
): URL {
  for (const variable of FORBIDDEN_CONNECTION_VARIABLES) {
    if (Object.prototype.hasOwnProperty.call(env, variable)) {
      throw new LocalAdminBootstrapError(`${variable} must not be set for local admin bootstrap.`);
    }
  }

  if (env.NODE_ENV !== undefined && env.NODE_ENV !== 'development') {
    throw new LocalAdminBootstrapError('Local admin bootstrap requires NODE_ENV=development.');
  }
  if (env.TALENTTRACK_ENV !== undefined && env.TALENTTRACK_ENV !== 'local') {
    throw new LocalAdminBootstrapError('Local admin bootstrap rejects non-local environments.');
  }

  let url: URL;
  try {
    url = assertTalentTrackLocalDatabaseTarget({
      ...env,
      NODE_ENV: 'development',
      TALENTTRACK_ENV: 'local',
    });
  } catch {
    throw new LocalAdminBootstrapError('TALENTTRACK_LOCAL_DATABASE_URL failed local target validation.');
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (hostname !== '127.0.0.1' && hostname !== '::1') {
    throw new LocalAdminBootstrapError('Local admin bootstrap requires a loopback IP address.');
  }
  if (url.port !== '5433') {
    throw new LocalAdminBootstrapError('Local admin bootstrap requires port 5433.');
  }
  if (url.pathname !== '/talenttrack_dev') {
    throw new LocalAdminBootstrapError('Local admin bootstrap requires database talenttrack_dev.');
  }

  let role: string;
  try {
    role = decodeURIComponent(url.username);
  } catch {
    throw new LocalAdminBootstrapError('The local database role is invalid.');
  }
  if (role !== 'talenttrack_local') {
    throw new LocalAdminBootstrapError('Local admin bootstrap requires role talenttrack_local.');
  }
  if (!url.password) {
    throw new LocalAdminBootstrapError('TALENTTRACK_LOCAL_DATABASE_URL must contain the local database password.');
  }

  return url;
}

export async function bootstrapLocalAdminAccount(
  env: NodeJS.ProcessEnv,
  credentials: LocalAdminCredentials,
  poolFactory: AdminBootstrapPoolFactory = createPool,
  verifyLocalService: () => Promise<void> = assertLocalPostgresServiceOwnership,
): Promise<void> {
  let databaseUrl: URL;
  try {
    databaseUrl = assertLocalAdminDatabaseTarget(env);
  } catch (error) {
    const environmentInvalid =
      FORBIDDEN_CONNECTION_VARIABLES.some(variable =>
        Object.prototype.hasOwnProperty.call(env, variable)
      )
      || (env.NODE_ENV !== undefined && env.NODE_ENV !== 'development')
      || (env.TALENTTRACK_ENV !== undefined && env.TALENTTRACK_ENV !== 'local');
    throw new LocalAdminBootstrapError(
      'Local administrator target or environment validation failed.',
      {
        phase: environmentInvalid ? 'environment_validation' : 'target_validation',
        commitOutcome: 'definitely_not_committed',
        sqlState: getSqlState(error),
      },
    );
  }

  const loginId = credentials.loginId.trim().normalize('NFKC');
  if (!isValidLoginId(loginId) || credentials.password.length < 12 || credentials.password.length > 1024) {
    throw new LocalAdminBootstrapError(
      'Local administrator credentials failed validation.',
      {
        phase: 'password_validation',
        commitOutcome: 'definitely_not_committed',
      },
    );
  }

  try {
    await verifyLocalService();
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : 'Could not verify PostgreSQL 18 owns local port 5433.';
    throw new LocalAdminBootstrapError(
      message,
      {
        phase: 'postgresql_ownership_verification',
        commitOutcome: 'definitely_not_committed',
        sqlState: getSqlState(error),
      },
    );
  }

  let pool: ReturnType<AdminBootstrapPoolFactory>;
  let client: Awaited<ReturnType<ReturnType<AdminBootstrapPoolFactory>['connect']>> | undefined;
  let phase: LocalAdminBootstrapPhase = 'database_connection';
  let transactionOpen = false;
  let commitOutcome: LocalAdminBootstrapCommitOutcome = 'definitely_not_committed';
  let primaryFailure:
    | { phase: LocalAdminBootstrapPhase; error: unknown; reason?: 'administrator_exists' }
    | undefined;
  let rollbackFailure: unknown;
  let cleanupFailure: unknown;

  try {
    pool = poolFactory(databaseUrl.toString());
  } catch (error) {
    throw new LocalAdminBootstrapError(
      'Local administrator bootstrap database connection failed.',
      {
        phase: 'database_connection',
        commitOutcome: 'definitely_not_committed',
        sqlState: getSqlState(error),
      },
    );
  }

  try {
    client = await pool.connect();
    phase = 'transaction_begin';
    await client.query('BEGIN');
    transactionOpen = true;

    phase = 'existing_admin_check';
    const existing = await client.query(
      `SELECT user_id
         FROM talenttrack.app_users
        WHERE role = 'admin'
        FOR UPDATE`,
    );
    if (existing.rows.length > 0) {
      await client.query('ROLLBACK');
      transactionOpen = false;
      const error = new LocalAdminBootstrapError(
        'An administrator account already exists; no changes were made.',
        {
          phase: 'existing_admin_check',
          commitOutcome: 'definitely_not_committed',
          reason: 'administrator_exists',
        },
      );
      primaryFailure = { phase, error, reason: 'administrator_exists' };
      throw error;
    }

    phase = 'password_hashing';
    const passwordHash = await hashPassword(credentials.password);
    const normalizedLoginId = loginId.toLocaleUpperCase('en-US');
    phase = 'insert';
    const inserted = await client.query(
      `INSERT INTO talenttrack.app_users
         (user_id, login_id, login_id_normalized, password_hash, role, account_status, must_change_password)
       VALUES ($1, $2, $3, $4, 'admin', 'active', TRUE)
       RETURNING user_id`,
      [
        randomUUID(),
        loginId,
        normalizedLoginId,
        passwordHash,
      ],
    );
    if (inserted.rowCount !== 1) {
      throw new LocalAdminBootstrapError('The local administrator account was not created.');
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
    try {
      await pool.end();
    } catch (error) {
      cleanupFailure ??= error;
    }
  }

  if (primaryFailure || rollbackFailure || cleanupFailure) {
    const primarySqlState = primaryFailure ? getSqlState(primaryFailure.error) : undefined;
    const rollbackSqlState = rollbackFailure ? getSqlState(rollbackFailure) : undefined;
    const cleanupSqlState = cleanupFailure ? getSqlState(cleanupFailure) : undefined;
    const diagnosticPhase = rollbackFailure
      ? 'rollback'
      : primaryFailure?.phase ?? 'cleanup';
    if (primaryFailure?.reason === 'administrator_exists') {
      throw new LocalAdminBootstrapError(
        'An administrator account already exists; no changes were made.',
        {
          phase: 'existing_admin_check',
          commitOutcome: 'definitely_not_committed',
          reason: 'administrator_exists',
        },
      );
    }
    throw new LocalAdminBootstrapError(
      'Local administrator bootstrap failed.',
      {
        phase: diagnosticPhase,
        commitOutcome,
        originalPhase: rollbackFailure ? primaryFailure?.phase : undefined,
        reason: primaryFailure?.reason,
        sqlState: primaryFailure ? primarySqlState : cleanupSqlState,
        rollbackSqlState,
        cleanupSqlState,
      },
    );
  }
}
