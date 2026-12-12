import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { normalizeStudentId } from '../src/server/auth/service';
import {
  LOCAL_ADMIN_PASSWORD_RECOVERY_EMAIL,
  LocalAdminPasswordRecoveryError,
  runLocalAdminPasswordRecovery,
  type LocalAdminPasswordRecoveryClient,
  type LocalAdminPasswordRecoveryDependencies,
  type LocalAdminPasswordRecoveryPool,
} from '../src/server/localAdminPasswordRecovery';

const TARGET_USER_ID = '00000000-0000-4000-8000-000000000001';
const OTHER_ADMIN_USER_ID = '00000000-0000-4000-8000-000000000002';
const STUDENT_USER_ID = '00000000-0000-4000-8000-000000000003';
const SYNTHETIC_TEMPORARY_PASSWORD = 'synthetic-test-only-password';
const SYNTHETIC_HASH_MARKER = 'opaque-test-hash-marker';

async function loadMigrationLoopbackAddresses(): Promise<string[]> {
  const migration = await readFile(
    new URL('../database/migrations/006_system_recovery_audit_events.sql', import.meta.url),
    'utf8',
  );
  const addressGuard = migration.match(
    /pg_catalog\.inet_server_addr\(\)\s+IS NULL\s+OR\s+pg_catalog\.inet_server_addr\(\)\s+NOT IN\s*\(([^)]*)\)/,
  );
  assert.ok(addressGuard, 'migration must reject NULL and non-loopback server addresses');
  const addresses = [...addressGuard[1].matchAll(/'([^']+)'::inet/g)]
    .map(([, address]) => address);
  assert.deepEqual(addresses, ['127.0.0.1', '::1']);
  return addresses;
}

function migrationRejectsAddress(address: string | null, allowedAddresses: readonly string[]): boolean {
  return address === null || !allowedAddresses.includes(address);
}

interface MockAccount {
  user_id: string;
  login_id: string;
  login_id_normalized: string;
  role: string;
  account_status: string;
  must_change_password: boolean;
  failed_login_count: number;
  failed_login_window_started_at: string | null;
  locked_until: string | null;
}

interface MockSession {
  user_id: string;
  revoked_at: string | null;
}

interface MockAuditEvent {
  event_id: string;
  actor_type: string;
  actor_code: string;
  action_code: string;
  subject_user_id: string;
  details: Record<string, unknown>;
}

interface MockOptions {
  databaseName?: string;
  runtimeRole?: string;
  serverPort?: number;
  serverVersionNumber?: string;
  failAuditInsert?: boolean;
  failSessionUpdate?: boolean;
  commitOutcome?: 'acknowledged' | 'durable_then_error' | 'not_durable';
  accounts?: MockAccount[];
  sessions?: MockSession[];
}

function makeAccount(
  userId: string,
  loginId: string,
  role = 'admin',
  accountStatus = 'active',
): MockAccount {
  return {
    user_id: userId,
    login_id: loginId,
    login_id_normalized: normalizeStudentId(loginId),
    role,
    account_status: accountStatus,
    must_change_password: false,
    failed_login_count: 4,
    failed_login_window_started_at: 'synthetic-window-start',
    locked_until: 'synthetic-lock-time',
  };
}

class MockDatabase implements LocalAdminPasswordRecoveryPool {
  accounts: MockAccount[];
  sessions: MockSession[];
  auditEvents: MockAuditEvent[] = [];
  databaseName: string;
  runtimeRole: string;
  serverPort: number;
  serverVersionNumber: string;
  failAuditInsert: boolean;
  failSessionUpdate: boolean;
  commitOutcome: NonNullable<MockOptions['commitOutcome']>;
  committed = false;
  accountHashWasBound = false;
  accountUpdateCount = 0;
  sessionUpdateCount = 0;
  connectionCount = 0;
  endCount = 0;
  private snapshot: {
    accounts: MockAccount[];
    sessions: MockSession[];
    auditEvents: MockAuditEvent[];
  } | null = null;

  constructor(options: MockOptions = {}) {
    this.accounts = (options.accounts ?? [
      makeAccount(TARGET_USER_ID, LOCAL_ADMIN_PASSWORD_RECOVERY_EMAIL),
      makeAccount(OTHER_ADMIN_USER_ID, 'expertguidance4u@gmail.com'),
      makeAccount(STUDENT_USER_ID, 'student-123', 'student'),
    ]).map(row => ({ ...row }));
    this.sessions = (options.sessions ?? [
      { user_id: TARGET_USER_ID, revoked_at: null },
      { user_id: TARGET_USER_ID, revoked_at: null },
      { user_id: OTHER_ADMIN_USER_ID, revoked_at: null },
      { user_id: STUDENT_USER_ID, revoked_at: null },
      { user_id: TARGET_USER_ID, revoked_at: 'previous-revocation' },
    ]).map(row => ({ ...row }));
    this.databaseName = options.databaseName ?? 'talenttrack_dev';
    this.runtimeRole = options.runtimeRole ?? 'talenttrack_local';
    this.serverPort = options.serverPort ?? 5433;
    this.serverVersionNumber = options.serverVersionNumber ?? '180000';
    this.failAuditInsert = options.failAuditInsert ?? false;
    this.failSessionUpdate = options.failSessionUpdate ?? false;
    this.commitOutcome = options.commitOutcome ?? 'acknowledged';
  }

  async connect(): Promise<LocalAdminPasswordRecoveryClient> {
    this.connectionCount += 1;
    return {
      query: async (sql: string, values: unknown[] = []) => this.query(sql, values),
      release: () => undefined,
    };
  }

  async end(): Promise<void> {
    this.endCount += 1;
  }

  private async query(sql: string, values: unknown[]): Promise<{
    rows: Record<string, unknown>[];
    rowCount: number | null;
  }> {
    if (sql.startsWith('SELECT pg_catalog.current_database()')) {
      return {
        rows: [{
          database_name: this.databaseName,
          runtime_role: this.runtimeRole,
          server_port: this.serverPort,
          server_version_num: this.serverVersionNumber,
        }],
        rowCount: 1,
      };
    }

    if (sql === 'BEGIN') {
      this.snapshot = {
        accounts: this.accounts.map(row => ({ ...row })),
        sessions: this.sessions.map(row => ({ ...row })),
        auditEvents: this.auditEvents.map(row => ({ ...row, details: { ...row.details } })),
      };
      return { rows: [], rowCount: 0 };
    }
    if (sql === 'BEGIN READ ONLY') return { rows: [], rowCount: 0 };
    if (sql === 'ROLLBACK') {
      if (this.snapshot) {
        this.accounts = this.snapshot.accounts;
        this.sessions = this.snapshot.sessions;
        this.auditEvents = this.snapshot.auditEvents;
        this.snapshot = null;
      }
      return { rows: [], rowCount: 0 };
    }
    if (sql === 'COMMIT') {
      if (this.commitOutcome === 'not_durable') {
        throw new Error('synthetic commit failure');
      }
      this.snapshot = null;
      this.committed = true;
      if (this.commitOutcome === 'durable_then_error') {
        throw new Error('synthetic lost commit acknowledgement');
      }
      return { rows: [], rowCount: 0 };
    }
    if (sql.startsWith('SELECT pg_catalog.pg_advisory_xact_lock')) {
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes('FROM talenttrack.app_users') && sql.includes('WHERE login_id_normalized')) {
      const loginIdNormalized = values[0] as string;
      const rows = this.accounts.filter(row => row.login_id_normalized === loginIdNormalized);
      return { rows: rows.map(row => ({ ...row })), rowCount: rows.length };
    }
    if (sql.includes('FROM talenttrack.system_recovery_audit_events')) {
      const [eventId] = values as [string];
      const rows = this.auditEvents
        .filter(row => row.event_id === eventId)
        .map(row => ({ event_id: row.event_id, subject_user_id: row.subject_user_id }));
      return { rows, rowCount: rows.length };
    }
    if (sql.includes('FROM talenttrack.app_users') && sql.includes('WHERE user_id = $1')) {
      const [userId] = values as [string];
      const rows = this.accounts
        .filter(row => row.user_id === userId)
        .map(row => ({ ...row }));
      return { rows, rowCount: rows.length };
    }
    if (sql.includes('UPDATE talenttrack.app_users')) {
      this.accountUpdateCount += 1;
      const [userId, passwordHash, normalizedLoginId] = values as [string, string, string];
      const account = this.accounts.find(row =>
        row.user_id === userId
        && row.login_id_normalized === normalizedLoginId
        && row.role === 'admin'
        && row.account_status === 'active',
      );
      if (!account) return { rows: [], rowCount: 0 };
      this.accountHashWasBound = passwordHash === SYNTHETIC_HASH_MARKER;
      account.must_change_password = true;
      account.failed_login_count = 0;
      account.failed_login_window_started_at = null;
      account.locked_until = null;
      return { rows: [{ user_id: account.user_id }], rowCount: 1 };
    }
    if (sql.includes('UPDATE talenttrack.auth_sessions')) {
      this.sessionUpdateCount += 1;
      if (this.failSessionUpdate) throw new Error('synthetic session update failure');
      const [userId] = values as [string];
      let rowCount = 0;
      for (const session of this.sessions) {
        if (session.user_id === userId && session.revoked_at === null) {
          session.revoked_at = 'synthetic-revocation-time';
          rowCount += 1;
        }
      }
      return { rows: [], rowCount };
    }
    if (sql.includes('SELECT talenttrack.record_local_admin_password_recovery_event')) {
      if (this.failAuditInsert) throw new Error('synthetic audit insert failure');
      const [eventId, subjectUserId] = values as [string, string];
      const sessionsRevoked = this.sessions.filter(row =>
        row.user_id === subjectUserId
        && row.revoked_at === 'synthetic-revocation-time',
      ).length;
      this.auditEvents.push({
        event_id: eventId,
        actor_type: 'system',
        actor_code: 'local-development-break-glass',
        action_code: 'admin.password_recovery',
        subject_user_id: subjectUserId,
        details: {
          source: 'local-development-break-glass',
          mustChangePassword: true,
          lockoutStateReset: true,
          sessionsRevoked,
        },
      });
      return { rows: [], rowCount: 1 };
    }
    throw new Error('Unexpected mocked query.');
  }
}

function localEnvironment(): NodeJS.ProcessEnv {
  return {
    NODE_ENV: 'development',
    TALENTTRACK_ENV: 'local',
    TALENTTRACK_LOCAL_DATABASE_URL:
      'postgresql://talenttrack_local:synthetic@127.0.0.1:5433/talenttrack_dev',
  };
}

function dependencies(
  database: MockDatabase,
  overrides: Partial<LocalAdminPasswordRecoveryDependencies> = {},
): LocalAdminPasswordRecoveryDependencies {
  return {
    env: localEnvironment(),
    poolFactory: () => database,
    verifyLocalPostgresService: async () => undefined,
    confirmApply: async () => true,
    generateTemporaryPassword: () => SYNTHETIC_TEMPORARY_PASSWORD,
    hashPassword: async () => SYNTHETIC_HASH_MARKER,
    outputTemporaryPassword: () => undefined,
    ...overrides,
  };
}

test('recovers only the existing target, preserves identity, revokes only its sessions, and delivers after commit', async () => {
  const database = new MockDatabase();
  const output: string[] = [];
  await runLocalAdminPasswordRecovery(
    ['--apply'],
    dependencies(database, {
      outputTemporaryPassword: message => {
        assert.equal(database.committed, true);
        output.push(message);
      },
    }),
  );

  const target = database.accounts.find(row => row.user_id === TARGET_USER_ID);
  const otherAdmin = database.accounts.find(row => row.user_id === OTHER_ADMIN_USER_ID);
  const student = database.accounts.find(row => row.user_id === STUDENT_USER_ID);
  assert.equal(target?.must_change_password, true);
  assert.equal(target?.failed_login_count, 0);
  assert.equal(target?.failed_login_window_started_at, null);
  assert.equal(target?.locked_until, null);
  assert.equal(target?.role, 'admin');
  assert.equal(target?.account_status, 'active');
  assert.equal(target?.login_id, LOCAL_ADMIN_PASSWORD_RECOVERY_EMAIL);
  assert.equal(database.accountHashWasBound, true);
  assert.deepEqual(
    database.sessions.map(row => row.revoked_at),
    ['synthetic-revocation-time', 'synthetic-revocation-time', null, null, 'previous-revocation'],
  );
  assert.deepEqual(otherAdmin, makeAccount(OTHER_ADMIN_USER_ID, 'expertguidance4u@gmail.com'));
  assert.deepEqual(student, makeAccount(STUDENT_USER_ID, 'student-123', 'student'));
  assert.equal(database.auditEvents.length, 1);
  assert.equal(database.auditEvents[0].actor_type, 'system');
  assert.equal(database.auditEvents[0].actor_code, 'local-development-break-glass');
  assert.equal(database.auditEvents[0].subject_user_id, TARGET_USER_ID);
  assert.equal(output.length, 1);
});

test('rejects another administrator or an unapproved account before any write', async () => {
  const database = new MockDatabase({
    accounts: [
      makeAccount(OTHER_ADMIN_USER_ID, 'expertguidance4u@gmail.com'),
      makeAccount(STUDENT_USER_ID, 'not-approved@example.com', 'student'),
    ],
  });
  let generated = false;
  await assert.rejects(
    runLocalAdminPasswordRecovery(
      ['--apply'],
      dependencies(database, {
        generateTemporaryPassword: () => {
          generated = true;
          return SYNTHETIC_TEMPORARY_PASSWORD;
        },
      }),
    ),
    error => error instanceof LocalAdminPasswordRecoveryError
      && error.code === 'target_account_unavailable',
  );
  assert.equal(database.accountUpdateCount, 0);
  assert.equal(database.sessionUpdateCount, 0);
  assert.equal(database.auditEvents.length, 0);
  assert.equal(generated, false);
});

test('rejects a target row that is not an active administrator', async () => {
  const database = new MockDatabase({
    accounts: [
      makeAccount(TARGET_USER_ID, LOCAL_ADMIN_PASSWORD_RECOVERY_EMAIL, 'student'),
    ],
  });
  await assert.rejects(
    runLocalAdminPasswordRecovery(['--apply'], dependencies(database)),
    error => error instanceof LocalAdminPasswordRecoveryError
      && error.code === 'target_account_unavailable',
  );
  assert.equal(database.accountUpdateCount, 0);
  assert.equal(database.sessionUpdateCount, 0);
});

test('rejects an inactive administrator before account, session, or audit writes', async () => {
  const database = new MockDatabase({
    accounts: [
      makeAccount(TARGET_USER_ID, LOCAL_ADMIN_PASSWORD_RECOVERY_EMAIL, 'admin', 'disabled'),
    ],
  });
  await assert.rejects(
    runLocalAdminPasswordRecovery(['--apply'], dependencies(database)),
    error => error instanceof LocalAdminPasswordRecoveryError
      && error.code === 'target_account_unavailable',
  );
  assert.equal(database.accountUpdateCount, 0);
  assert.equal(database.sessionUpdateCount, 0);
  assert.equal(database.auditEvents.length, 0);
});

test('rejects duplicate matching administrator accounts before any writes', async () => {
  const duplicateUserId = '00000000-0000-4000-8000-000000000004';
  const database = new MockDatabase({
    accounts: [
      makeAccount(TARGET_USER_ID, LOCAL_ADMIN_PASSWORD_RECOVERY_EMAIL),
      makeAccount(duplicateUserId, LOCAL_ADMIN_PASSWORD_RECOVERY_EMAIL),
    ],
  });
  await assert.rejects(
    runLocalAdminPasswordRecovery(['--apply'], dependencies(database)),
    error => error instanceof LocalAdminPasswordRecoveryError
      && error.code === 'target_account_unavailable',
  );
  assert.equal(database.accountUpdateCount, 0);
  assert.equal(database.sessionUpdateCount, 0);
  assert.equal(database.auditEvents.length, 0);
});

test('rejects a database identity mismatch before starting a transaction', async () => {
  const database = new MockDatabase({ databaseName: 'not_talenttrack_dev' });
  await assert.rejects(
    runLocalAdminPasswordRecovery(['--apply'], dependencies(database)),
    error => error instanceof LocalAdminPasswordRecoveryError
      && error.code === 'database_identity_mismatch',
  );
  assert.equal(database.accountUpdateCount, 0);
  assert.equal(database.sessionUpdateCount, 0);
  assert.equal(database.auditEvents.length, 0);
});

test('rejects an incorrect PostgreSQL runtime role before any writes', async () => {
  const database = new MockDatabase({ runtimeRole: 'unexpected_runtime_role' });
  await assert.rejects(
    runLocalAdminPasswordRecovery(['--apply'], dependencies(database)),
    error => error instanceof LocalAdminPasswordRecoveryError
      && error.code === 'database_identity_mismatch',
  );
  assert.equal(database.accountUpdateCount, 0);
  assert.equal(database.sessionUpdateCount, 0);
  assert.equal(database.auditEvents.length, 0);
});

test('rejects an incorrect PostgreSQL port before any writes', async () => {
  const database = new MockDatabase({ serverPort: 5432 });
  await assert.rejects(
    runLocalAdminPasswordRecovery(['--apply'], dependencies(database)),
    error => error instanceof LocalAdminPasswordRecoveryError
      && error.code === 'database_identity_mismatch',
  );
  assert.equal(database.accountUpdateCount, 0);
  assert.equal(database.sessionUpdateCount, 0);
  assert.equal(database.auditEvents.length, 0);
});

test('rejects an unsupported PostgreSQL version before any writes', async () => {
  const database = new MockDatabase({ serverVersionNumber: '170000' });
  await assert.rejects(
    runLocalAdminPasswordRecovery(['--apply'], dependencies(database)),
    error => error instanceof LocalAdminPasswordRecoveryError
      && error.code === 'database_identity_mismatch',
  );
  assert.equal(database.accountUpdateCount, 0);
  assert.equal(database.sessionUpdateCount, 0);
  assert.equal(database.auditEvents.length, 0);
});

test('does not generate a password or write when explicit confirmation is declined', async () => {
  const database = new MockDatabase();
  let generated = false;
  await assert.rejects(
    runLocalAdminPasswordRecovery(
      ['--apply'],
      dependencies(database, {
        confirmApply: async () => false,
        generateTemporaryPassword: () => {
          generated = true;
          return SYNTHETIC_TEMPORARY_PASSWORD;
        },
      }),
    ),
    error => error instanceof LocalAdminPasswordRecoveryError
      && error.code === 'apply_confirmation_required',
  );
  assert.equal(generated, false);
  assert.equal(database.accountUpdateCount, 0);
  assert.equal(database.sessionUpdateCount, 0);
});

test('rolls back account and session changes if the system audit insert fails', async () => {
  const database = new MockDatabase({ failAuditInsert: true });
  const output: string[] = [];
  await assert.rejects(
    runLocalAdminPasswordRecovery(
      ['--apply'],
      dependencies(database, {
        outputTemporaryPassword: message => {
          output.push(message);
        },
      }),
    ),
    error => error instanceof LocalAdminPasswordRecoveryError
      && error.code === 'database_operation_failed',
  );
  const target = database.accounts.find(row => row.user_id === TARGET_USER_ID);
  assert.equal(target?.must_change_password, false);
  assert.equal(target?.failed_login_count, 4);
  assert.equal(target?.locked_until, 'synthetic-lock-time');
  assert.deepEqual(database.sessions.map(row => row.revoked_at), [
    null,
    null,
    null,
    null,
    'previous-revocation',
  ]);
  assert.equal(database.auditEvents.length, 0);
  assert.equal(output.length, 0);
});

test('rolls back if session revocation fails', async () => {
  const database = new MockDatabase({ failSessionUpdate: true });
  await assert.rejects(
    runLocalAdminPasswordRecovery(['--apply'], dependencies(database)),
    error => error instanceof LocalAdminPasswordRecoveryError
      && error.code === 'database_operation_failed',
  );
  const target = database.accounts.find(row => row.user_id === TARGET_USER_ID);
  assert.equal(target?.must_change_password, false);
  assert.deepEqual(database.sessions.map(row => row.revoked_at), [
    null,
    null,
    null,
    null,
    'previous-revocation',
  ]);
  assert.equal(database.auditEvents.length, 0);
});

test('delivers only after a durable commit when the commit acknowledgement is lost', async () => {
  const database = new MockDatabase({ commitOutcome: 'durable_then_error' });
  const output: string[] = [];
  await runLocalAdminPasswordRecovery(
    ['--apply'],
    dependencies(database, {
      outputTemporaryPassword: message => {
        output.push(message);
      },
    }),
  );
  assert.equal(database.committed, true);
  assert.equal(database.auditEvents.length, 1);
  assert.equal(output.length, 1);
});

test('does not deliver when a commit cannot be confirmed', async () => {
  const database = new MockDatabase({ commitOutcome: 'not_durable' });
  const output: string[] = [];
  await assert.rejects(
    runLocalAdminPasswordRecovery(
      ['--apply'],
      dependencies(database, {
        outputTemporaryPassword: message => {
          output.push(message);
        },
      }),
    ),
    error => error instanceof LocalAdminPasswordRecoveryError
      && error.code === 'commit_outcome_ambiguous',
  );
  assert.equal(database.accounts.find(row => row.user_id === TARGET_USER_ID)?.must_change_password, false);
  assert.deepEqual(database.sessions.map(row => row.revoked_at), [
    null,
    null,
    null,
    null,
    'previous-revocation',
  ]);
  assert.equal(database.auditEvents.length, 0);
  assert.equal(output.length, 0);
});

test('migration guard accepts IPv4 loopback', async () => {
  const allowedAddresses = await loadMigrationLoopbackAddresses();
  assert.equal(migrationRejectsAddress('127.0.0.1', allowedAddresses), false);
});

test('migration guard accepts IPv6 loopback', async () => {
  const allowedAddresses = await loadMigrationLoopbackAddresses();
  assert.equal(migrationRejectsAddress('::1', allowedAddresses), false);
});

test('migration guard rejects a NULL server address', async () => {
  const allowedAddresses = await loadMigrationLoopbackAddresses();
  assert.equal(migrationRejectsAddress(null, allowedAddresses), true);
});

test('migration guard rejects non-loopback addresses', async () => {
  const allowedAddresses = await loadMigrationLoopbackAddresses();
  assert.equal(migrationRejectsAddress('192.168.1.10', allowedAddresses), true);
});

test('draft migration keeps audit ownership and direct writes away from the runtime role', async () => {
  const migration = await readFile(
    new URL('../database/migrations/006_system_recovery_audit_events.sql', import.meta.url),
    'utf8',
  );
  assert.match(migration, /CREATE ROLE talenttrack_recovery_audit_owner[\s\S]*NOLOGIN/);
  assert.match(
    migration,
    /runtime_role\.rolsuper[\s\S]*OR runtime_role\.rolcreaterole/,
  );
  assert.match(
    migration,
    /ALTER TABLE talenttrack\.system_recovery_audit_events\s+OWNER TO talenttrack_recovery_audit_owner/,
  );
  assert.match(
    migration,
    /REVOKE ALL[\s\S]*ON talenttrack\.system_recovery_audit_events[\s\S]*FROM PUBLIC, talenttrack_local/,
  );
  assert.match(
    migration,
    /REVOKE ALL[\s\S]*ON FUNCTION talenttrack\.record_local_admin_password_recovery_event\(uuid, uuid\)[\s\S]*FROM PUBLIC, talenttrack_local/,
  );
  assert.match(
    migration,
    /GRANT EXECUTE[\s\S]*ON FUNCTION talenttrack\.record_local_admin_password_recovery_event\(uuid, uuid\)[\s\S]*TO talenttrack_local/,
  );
});
