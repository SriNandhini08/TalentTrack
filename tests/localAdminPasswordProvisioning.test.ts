import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APPROVED_LOCAL_ADMIN_EMAILS,
  collectConfirmedAdminPasswords,
  formatLocalAdminPasswordProvisioningError,
  LocalAdminPasswordProvisioningError,
  normalizeAdminLoginId,
  parseLocalAdminPasswordProvisioningArgs,
  runLocalAdminPasswordProvisioning,
  type LocalAdminPasswordProvisioningClient,
  type LocalAdminPasswordProvisioningDependencies,
  type LocalAdminPasswordProvisioningPool,
} from '../src/server/localAdminPasswordProvisioning';

const [FIRST_EMAIL, SECOND_EMAIL] = APPROVED_LOCAL_ADMIN_EMAILS;
const PASSWORDS = ['synthetic-first-admin-password', 'synthetic-second-admin-password'] as const;

interface TestAccount {
  user_id: string;
  login_id: string;
  login_id_normalized: string;
  role: string;
  account_status: string;
  password_hash: string | null;
  must_change_password: boolean;
}

interface TestSession {
  session_id?: string;
  user_id: string;
  revoked: boolean;
}

interface TestAuditEvent {
  event_id: string;
  actor_user_id: string;
  subject_id: string;
  action_code: string;
  subject_type: string;
}

interface DatabaseIdentity {
  database_name: unknown;
  runtime_role: unknown;
  server_port: unknown;
  server_version_num: unknown;
}

interface GuardState {
  guard_table_present: unknown;
  firebase_uid_index_present: unknown;
  enabled_guard_trigger_count: unknown;
  guard_function_count: unknown;
  guard_row_count: unknown;
}

interface HarnessOptions {
  accounts?: TestAccount[];
  sessions?: TestSession[];
  identity?: Partial<DatabaseIdentity>;
  guard?: Partial<GuardState>;
  failInsert?: boolean;
  confirmApply?: boolean;
  operatorAvailable?: boolean;
  commitResponseLost?: 'durable' | 'not_durable';
  failPoolCleanup?: boolean;
  passwords?: readonly [string, string];
}

function localEnvironment(): NodeJS.ProcessEnv {
  return {
    NODE_ENV: 'development',
    TALENTTRACK_ENV: 'local',
    TALENTTRACK_LOCAL_DATABASE_URL:
      'postgresql://talenttrack_local:synthetic-test-password@127.0.0.1:5433/talenttrack_dev',
  };
}

function account(
  userId: string,
  email: string,
  role = 'admin',
  accountStatus = 'active',
): TestAccount {
  return {
    user_id: userId,
    login_id: email,
    login_id_normalized: normalizeAdminLoginId(email),
    role,
    account_status: accountStatus,
    password_hash: 'old-synthetic-hash',
    must_change_password: false,
  };
}

class MockDatabase implements LocalAdminPasswordProvisioningPool {
  accounts: TestAccount[];
  sessions: Array<TestSession & { session_id: string }>;
  auditEvents: TestAuditEvent[] = [];
  identity: DatabaseIdentity;
  guard: GuardState;
  statements: string[] = [];
  parameters: unknown[][] = [];
  committed = false;
  released = false;
  ended = false;
  failInsert: boolean;
  commitResponseLost?: 'durable' | 'not_durable';
  failPoolCleanup: boolean;
  operatorUserId: string;
  operatorSessionId = 'synthetic-authenticated-session';
  private snapshot: {
    accounts: TestAccount[];
    sessions: Array<TestSession & { session_id: string }>;
    auditEvents: TestAuditEvent[];
  } | null = null;

  constructor(options: HarnessOptions = {}) {
    this.accounts = (options.accounts ?? [
      account('existing-first-admin-id', FIRST_EMAIL),
    ]).map(row => ({ ...row }));
    this.sessions = (options.sessions ?? []).map((row, index) => ({
      ...row,
      session_id: row.session_id ?? `synthetic-session-${index}`,
    }));
    this.operatorUserId = this.accounts.find(row => row.role === 'admin')?.user_id ?? '';
    this.sessions.push({
      session_id: this.operatorSessionId,
      user_id: this.operatorUserId,
      revoked: false,
    });
    this.identity = {
      database_name: 'talenttrack_dev',
      runtime_role: 'talenttrack_local',
      server_port: 5433,
      server_version_num: '180000',
      ...options.identity,
    };
    this.guard = {
      guard_table_present: true,
      firebase_uid_index_present: true,
      enabled_guard_trigger_count: 2,
      guard_function_count: 2,
      guard_row_count: 1,
      ...options.guard,
    };
    this.failInsert = options.failInsert ?? false;
    this.commitResponseLost = options.commitResponseLost;
    this.failPoolCleanup = options.failPoolCleanup ?? false;
  }

  async connect(): Promise<LocalAdminPasswordProvisioningClient> {
    return {
      query: async (sql: string, values: unknown[] = []) => {
        this.statements.push(sql);
        this.parameters.push(values);

        if (sql.startsWith('SELECT pg_catalog.current_database()')) {
          return { rows: [{ ...this.identity }], rowCount: 1 };
        }
        if (sql.includes('guard_table_present')) {
          return { rows: [{ ...this.guard }], rowCount: 1 };
        }
        if (sql.includes('FROM talenttrack.auth_sessions s')) {
          const [sessionId, userId] = values as [string, string];
          const session = this.sessions.find(row =>
            row.session_id === sessionId
            && row.user_id === userId
            && !row.revoked,
          );
          const user = this.accounts.find(row =>
            row.user_id === userId
            && row.role === 'admin'
            && row.account_status === 'active'
            && !row.must_change_password,
          );
          return session && user
            ? { rows: [{ user_id: user.user_id }], rowCount: 1 }
            : { rows: [], rowCount: 0 };
        }
        if (sql === 'BEGIN' || sql === 'BEGIN READ ONLY') {
          this.snapshot = {
            accounts: this.accounts.map(row => ({ ...row })),
            sessions: this.sessions.map(row => ({ ...row })),
            auditEvents: this.auditEvents.map(row => ({ ...row })),
          };
          return { rows: [], rowCount: 0 };
        }
        if (sql.startsWith('SELECT pg_catalog.pg_advisory_xact_lock')) {
          return { rows: [], rowCount: 1 };
        }
        if (sql.includes('FROM talenttrack.app_users') && sql.includes('WHERE user_id = ANY')) {
          const userIds = values[0] as string[];
          const rows = this.accounts.filter(row => userIds.includes(row.user_id));
          return { rows: rows.map(row => ({ ...row })), rowCount: rows.length };
        }
        if (sql.includes('FROM talenttrack.admin_audit_events')) {
          const eventIds = values[0] as string[];
          const rows = this.auditEvents.filter(row => eventIds.includes(row.event_id));
          return { rows: rows.map(row => ({ ...row })), rowCount: rows.length };
        }
        if (sql.includes('FROM talenttrack.app_users')) {
          const normalizedEmails = values[0] as string[];
          const exactEmails = values[1] as string[];
          const rows = this.accounts.filter(row =>
            row.role === 'admin'
            || normalizedEmails.includes(row.login_id_normalized)
            || exactEmails.includes(row.login_id),
          );
          return { rows: rows.map(row => ({ ...row })), rowCount: rows.length };
        }
        if (sql.includes('UPDATE talenttrack.app_users')) {
          const [userId, passwordHash, normalizedLoginId] = values as [string, string, string];
          const row = this.accounts.find(candidate =>
            candidate.user_id === userId
            && candidate.role === 'admin'
            && candidate.login_id_normalized === normalizedLoginId,
          );
          if (!row) return { rows: [], rowCount: 0 };
          row.role = 'admin';
          row.account_status = 'active';
          row.password_hash = passwordHash;
          row.must_change_password = true;
          return { rows: [{ user_id: row.user_id }], rowCount: 1 };
        }
        if (sql.includes('INSERT INTO talenttrack.app_users')) {
          if (this.failInsert) {
            throw new Error('synthetic hash and connection string must not be surfaced');
          }
          const [userId, loginId, normalizedLoginId, passwordHash] = values as [
            string,
            string,
            string,
            string,
          ];
          this.accounts.push({
            user_id: userId,
            login_id: loginId,
            login_id_normalized: normalizedLoginId,
            role: 'admin',
            account_status: 'active',
            password_hash: passwordHash,
            must_change_password: true,
          });
          return { rows: [{ user_id: userId }], rowCount: 1 };
        }
        if (sql.includes('INSERT INTO talenttrack.admin_audit_events')) {
          const [eventId, actorUserId, subjectId] = values as [string, string, string, string];
          this.auditEvents.push({
            event_id: eventId,
            actor_user_id: actorUserId,
            subject_id: subjectId,
            action_code: 'admin.password_provisioned',
            subject_type: 'admin',
          });
          return { rows: [], rowCount: 1 };
        }
        if (sql.includes('UPDATE talenttrack.auth_sessions')) {
          const userIds = values[0] as string[];
          for (const session of this.sessions) {
            if (userIds.includes(session.user_id) && !session.revoked) session.revoked = true;
          }
          return { rows: [], rowCount: 1 };
        }
        if (sql === 'COMMIT') {
          if (this.commitResponseLost === 'not_durable') {
            if (this.snapshot) {
              this.accounts = this.snapshot.accounts.map(row => ({ ...row }));
              this.sessions = this.snapshot.sessions.map(row => ({ ...row }));
              this.auditEvents = this.snapshot.auditEvents.map(row => ({ ...row }));
            }
            this.snapshot = null;
            throw new Error('synthetic commit acknowledgement loss');
          }
          this.committed = true;
          this.snapshot = null;
          if (this.commitResponseLost === 'durable') {
            throw new Error('synthetic commit acknowledgement loss');
          }
          return { rows: [], rowCount: 0 };
        }
        if (sql === 'ROLLBACK') {
          if (this.snapshot) {
            this.accounts = this.snapshot.accounts.map(row => ({ ...row }));
            this.sessions = this.snapshot.sessions.map(row => ({ ...row }));
            this.auditEvents = this.snapshot.auditEvents.map(row => ({ ...row }));
          }
          this.snapshot = null;
          return { rows: [], rowCount: 0 };
        }
        return { rows: [], rowCount: 0 };
      },
      release: () => {
        this.released = true;
      },
    };
  }

  async end(): Promise<void> {
    this.ended = true;
    if (this.failPoolCleanup) throw new Error('synthetic cleanup failure');
  }
}

function createHarness(options: HarnessOptions = {}) {
  const database = new MockDatabase(options);
  const output: string[] = [];
  let confirmationCalls = 0;
  let passwordCollectionCalls = 0;
  const dependencies: LocalAdminPasswordProvisioningDependencies = {
    env: localEnvironment(),
    poolFactory: () => database,
    verifyLocalPostgresService: async () => {},
    getAuthenticatedOperator: async () => options.operatorAvailable === false
      ? null
      : {
        userId: database.operatorUserId,
        sessionId: database.operatorSessionId,
      },
    confirmApply: async () => {
      confirmationCalls += 1;
      return options.confirmApply ?? true;
    },
    collectPasswords: async () => {
      passwordCollectionCalls += 1;
      const pair = options.passwords ?? PASSWORDS;
      return [pair[0], pair[1]];
    },
    output: message => output.push(message),
  };
  return {
    database,
    dependencies,
    output,
    get confirmationCalls() { return confirmationCalls; },
    get passwordCollectionCalls() { return passwordCollectionCalls; },
    get operatorUserId() { return database.operatorUserId; },
    get operatorSessionId() { return database.operatorSessionId; },
    get operatorAvailable() { return options.operatorAvailable ?? true; },
  };
}

async function assertProvisioningError(
  promise: Promise<void>,
  expectedCode: LocalAdminPasswordProvisioningError['code'],
): Promise<void> {
  await assert.rejects(promise, (error: unknown) =>
    error instanceof LocalAdminPasswordProvisioningError && error.code === expectedCode,
  );
}

function dataStatements(database: MockDatabase): string[] {
  return database.statements.filter(sql =>
    /^\s*(?:INSERT|UPDATE|DELETE|TRUNCATE|ALTER|DROP)\b/i.test(sql),
  );
}

test('only the two approved emails are supported and password flags are not accepted', () => {
  assert.deepEqual(APPROVED_LOCAL_ADMIN_EMAILS, [
    'srinandhinigovindan@gmail.com',
    'expertguidance4u@gmail.com',
  ]);
  assert.equal(parseLocalAdminPasswordProvisioningArgs([]), 'preflight');
  assert.equal(parseLocalAdminPasswordProvisioningArgs(['--apply']), 'apply');
  assert.throws(() => parseLocalAdminPasswordProvisioningArgs(['--email', FIRST_EMAIL]));
  assert.throws(() => parseLocalAdminPasswordProvisioningArgs(['--password', 'synthetic-password']));
  assert.throws(() => parseLocalAdminPasswordProvisioningArgs(['--apply', '--password']));
});

test('default preflight is read-only and does not request or hash passwords', async () => {
  const harness = createHarness();
  await runLocalAdminPasswordProvisioning([], harness.dependencies);

  assert.ok(harness.database.statements.includes('BEGIN READ ONLY'));
  assert.equal(harness.database.statements.includes('BEGIN'), false);
  assert.deepEqual(dataStatements(harness.database), []);
  assert.equal(harness.confirmationCalls, 0);
  assert.equal(harness.passwordCollectionCalls, 0);
  assert.ok(harness.output.some(message => message.includes('Read-only preflight complete')));
  assert.ok(harness.output.some(message => message.includes('APPLY requires an authenticated admin session')));
});

test('apply requires explicit confirmation before collecting passwords or writing', async () => {
  const harness = createHarness({ confirmApply: false });
  await assertProvisioningError(
    runLocalAdminPasswordProvisioning(['--apply'], harness.dependencies),
    'apply_confirmation_required',
  );
  assert.equal(harness.confirmationCalls, 1);
  assert.equal(harness.passwordCollectionCalls, 0);
  assert.deepEqual(dataStatements(harness.database), []);
});

test('apply fails closed without an authenticated operator context', async () => {
  const harness = createHarness({ operatorAvailable: false });
  await assertProvisioningError(
    runLocalAdminPasswordProvisioning(['--apply'], harness.dependencies),
    'audit_identity_unavailable',
  );
  assert.equal(harness.confirmationCalls, 0);
  assert.equal(harness.passwordCollectionCalls, 0);
  assert.deepEqual(dataStatements(harness.database), []);
});

test('mismatched hidden password confirmation is rejected without echoing either value', async () => {
  const secrets = [
    'synthetic-first-secret',
    'synthetic-mismatch-secret',
  ];
  await assert.rejects(
    collectConfirmedAdminPasswords(async () => secrets.shift() ?? 'unused'),
    (error: unknown) => {
      assert.ok(error instanceof LocalAdminPasswordProvisioningError);
      assert.equal(error.code, 'password_confirmation_mismatch');
      const message = formatLocalAdminPasswordProvisioningError(error);
      assert.doesNotMatch(message, /synthetic-first-secret|synthetic-mismatch-secret/);
      return true;
    },
  );
});

test('the two approved admins cannot be assigned the same password', async () => {
  const answers = [
    'shared-synthetic-password',
    'shared-synthetic-password',
    'shared-synthetic-password',
    'shared-synthetic-password',
  ];
  await assert.rejects(
    collectConfirmedAdminPasswords(async () => answers.shift() ?? ''),
    (error: unknown) => {
      assert.ok(error instanceof LocalAdminPasswordProvisioningError);
      assert.equal(error.code, 'passwords_must_differ');
      assert.doesNotMatch(
        formatLocalAdminPasswordProvisioningError(error),
        /shared-synthetic-password/,
      );
      return true;
    },
  );
});

test('existing user IDs are preserved and both existing approved admins are updated', async () => {
  const first = account('stable-first-admin-id', FIRST_EMAIL);
  const second = account('stable-second-admin-id', SECOND_EMAIL, 'admin', 'disabled');
  const harness = createHarness({ accounts: [first, second] });

  await runLocalAdminPasswordProvisioning(['--apply'], harness.dependencies);

  assert.deepEqual(
    harness.database.accounts.map(row => row.user_id),
    ['stable-first-admin-id', 'stable-second-admin-id'],
  );
  assert.ok(harness.database.accounts.every(row =>
    row.role === 'admin'
    && row.account_status === 'active'
    && row.must_change_password
    && row.password_hash?.startsWith('$argon2id$'),
  ));
  assert.equal(
    harness.database.statements.some(sql => sql.includes('INSERT INTO talenttrack.app_users')),
    false,
  );
});

test('missing second admin is created with the approved identity and required settings', async () => {
  const first = account('preserved-first-admin-id', FIRST_EMAIL);
  const harness = createHarness({ accounts: [first] });

  await runLocalAdminPasswordProvisioning(['--apply'], harness.dependencies);

  assert.equal(harness.database.accounts.length, 2);
  const created = harness.database.accounts.find(row => row.login_id === SECOND_EMAIL);
  assert.ok(created);
  assert.match(created.user_id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.equal(created.login_id_normalized, normalizeAdminLoginId(SECOND_EMAIL));
  assert.equal(created.role, 'admin');
  assert.equal(created.account_status, 'active');
  assert.equal(created.must_change_password, true);
  assert.ok(created.password_hash?.startsWith('$argon2id$'));
  assert.equal(
    harness.database.statements.some(sql => sql.includes('student_profiles')),
    false,
  );
  assert.equal(
    harness.database.statements.some(sql =>
      /assessment_|career_|student_reports/.test(sql),
    ),
    false,
  );
});

test('unexpected administrator and student-role collisions stop before writes', async t => {
  await t.test('unexpected administrator', async () => {
    const harness = createHarness({
      accounts: [
        account('first-admin', FIRST_EMAIL),
        account('unexpected-admin', 'unexpected@example.test'),
      ],
    });
    await assertProvisioningError(
      runLocalAdminPasswordProvisioning(['--apply'], harness.dependencies),
      'unexpected_account_state',
    );
    assert.deepEqual(dataStatements(harness.database), []);
  });

  await t.test('student collision', async () => {
    const harness = createHarness({
      accounts: [
        account('first-admin', FIRST_EMAIL),
        account('student-collision', SECOND_EMAIL, 'student'),
      ],
    });
    await assertProvisioningError(
      runLocalAdminPasswordProvisioning([], harness.dependencies),
      'unexpected_account_state',
    );
    assert.deepEqual(dataStatements(harness.database), []);
  });
});

test('database identity mismatch and missing migration guard prevent writes', async t => {
  const identityFailures: Array<{ label: string; identity: Partial<DatabaseIdentity> }> = [
    { label: 'wrong database', identity: { database_name: 'talenttrack_recovery_test' } },
    { label: 'wrong role', identity: { runtime_role: 'talenttrack_owner' } },
    { label: 'wrong port', identity: { server_port: 5432 } },
    { label: 'wrong PostgreSQL major version', identity: { server_version_num: '170000' } },
  ];
  for (const failure of identityFailures) {
    await t.test(failure.label, async () => {
      const harness = createHarness({ identity: failure.identity });
      await assertProvisioningError(
        runLocalAdminPasswordProvisioning(['--apply'], harness.dependencies),
        'database_identity_mismatch',
      );
      assert.deepEqual(dataStatements(harness.database), []);
      assert.equal(harness.passwordCollectionCalls, 0);
    });
  }

  await t.test('missing migration 005 guard', async () => {
    const harness = createHarness({
      guard: { enabled_guard_trigger_count: 1 },
    });
    await assertProvisioningError(
      runLocalAdminPasswordProvisioning(['--apply'], harness.dependencies),
      'admin_guard_unavailable',
    );
    assert.deepEqual(dataStatements(harness.database), []);
  });
});

test('apply uses migration 005 lock and does not disable triggers or constraints', async () => {
  const harness = createHarness();
  await runLocalAdminPasswordProvisioning(['--apply'], harness.dependencies);

  assert.ok(harness.database.statements.some(sql =>
    /pg_advisory_xact_lock\(1729,\s*1\)/.test(sql),
  ));
  assert.ok(harness.database.statements.some(sql =>
    sql.includes('app_users_admin_count_before_guard')
    && sql.includes('app_users_admin_count_after_guard'),
  ));
  assert.equal(
    harness.database.statements.some(sql =>
      /DISABLE\s+TRIGGER|DROP\s+(?:TRIGGER|INDEX)|session_replication_role/i.test(sql),
    ),
    false,
  );
  assert.equal(
    harness.database.statements.some(sql => sql.includes('admin_audit_events')),
    true,
  );
  assert.equal(harness.database.auditEvents.length, 2);
  assert.ok(harness.database.auditEvents.every(event =>
    event.actor_user_id === harness.operatorUserId
    && event.action_code === 'admin.password_provisioned',
  ));
});

test('failed insert rolls back prior account update and sanitizes database errors', async () => {
  const first = account('preserved-first-admin-id', FIRST_EMAIL);
  const harness = createHarness({ accounts: [first], failInsert: true });

  await assertProvisioningError(
    runLocalAdminPasswordProvisioning(['--apply'], harness.dependencies),
    'database_operation_failed',
  );

  assert.equal(harness.database.committed, false);
  assert.ok(harness.database.statements.includes('ROLLBACK'));
  assert.equal(harness.database.accounts.length, 1);
  assert.equal(harness.database.accounts[0].user_id, 'preserved-first-admin-id');
  assert.equal(harness.database.accounts[0].password_hash, 'old-synthetic-hash');
  assert.equal(harness.database.accounts[0].must_change_password, false);
  assert.equal(harness.database.auditEvents.length, 0);
  const formatted = formatLocalAdminPasswordProvisioningError(
    new Error('synthetic plaintext password, hash and connection string'),
  );
  assert.doesNotMatch(formatted, /synthetic|plaintext|connection string/);
});

test('only sessions belonging to the two approved admins are revoked', async () => {
  const harness = createHarness({
    accounts: [
      account('first-admin', FIRST_EMAIL),
      account('second-admin', SECOND_EMAIL),
    ],
    sessions: [
      { user_id: 'first-admin', revoked: false },
      { user_id: 'second-admin', revoked: false },
      { user_id: 'unrelated-student', revoked: false },
      { user_id: 'unrelated-admin', revoked: false },
      { user_id: 'first-admin', revoked: true },
    ],
  });

  await runLocalAdminPasswordProvisioning(['--apply'], harness.dependencies);

  assert.deepEqual(harness.database.sessions.map(session => session.revoked), [
    true,
    true,
    false,
    false,
    true,
    true,
  ]);
});

test('ambiguous commit acknowledgement is reconciled without a false rollback claim', async t => {
  await t.test('commit persisted but acknowledgement was lost', async () => {
    const harness = createHarness({ commitResponseLost: 'durable' });
    await runLocalAdminPasswordProvisioning(['--apply'], harness.dependencies);
    assert.equal(harness.database.committed, true);
    assert.equal(harness.database.accounts.length, 2);
    assert.equal(harness.database.auditEvents.length, 2);
    assert.ok(harness.output.some(message =>
      message.includes('Local administrator password provisioning completed'),
    ));
  });

  await t.test('commit did not persist and verification cannot confirm success', async () => {
    const harness = createHarness({ commitResponseLost: 'not_durable' });
    await assertProvisioningError(
      runLocalAdminPasswordProvisioning(['--apply'], harness.dependencies),
      'commit_outcome_ambiguous',
    );
    assert.equal(harness.database.committed, false);
    assert.equal(harness.database.accounts.length, 1);
    assert.equal(harness.database.accounts[0].password_hash, 'old-synthetic-hash');
    assert.equal(harness.database.auditEvents.length, 0);
    const message = formatLocalAdminPasswordProvisioningError(
      new LocalAdminPasswordProvisioningError('commit_outcome_ambiguous'),
    );
    assert.match(message, /verify the read-only preflight before retrying apply/);
  });
});

test('cleanup failure after acknowledged commit does not invite a destructive retry', async () => {
  const harness = createHarness({ failPoolCleanup: true });

  await runLocalAdminPasswordProvisioning(['--apply'], harness.dependencies);

  assert.equal(harness.database.committed, true);
  assert.equal(harness.database.accounts.length, 2);
  assert.ok(harness.output.some(message =>
    message.includes('transaction committed')
    && message.includes('Do not retry provisioning'),
  ));
});

test('plaintext passwords and password hashes are absent from output', async () => {
  const harness = createHarness({
    passwords: ['private-first-password-marker', 'private-second-password-marker'],
  });
  await runLocalAdminPasswordProvisioning(['--apply'], harness.dependencies);

  const logs = harness.output.join('\n');
  assert.doesNotMatch(
    logs,
    /private-first-password-marker|private-second-password-marker|\$argon2id\$/,
  );
  assert.doesNotMatch(
    formatLocalAdminPasswordProvisioningError(
      new Error('private-first-password-marker $argon2id$synthetic-hash'),
    ),
    /private-first-password-marker|\$argon2id\$/,
  );
});
