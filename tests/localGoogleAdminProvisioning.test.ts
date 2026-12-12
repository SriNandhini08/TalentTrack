import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APPROVED_GOOGLE_ADMIN_EMAILS,
  formatLocalGoogleAdminProvisioningError,
  LocalGoogleAdminProvisioningError,
  normalizeLoginId,
  parseLocalGoogleAdminProvisioningArgs,
  runLocalGoogleAdminProvisioning,
  type LocalGoogleAdminProvisioningClient,
  type LocalGoogleAdminProvisioningDependencies,
  type LocalGoogleAdminProvisioningPool,
} from '../src/server/localGoogleAdminProvisioning';
import type { FirebaseAdminUserLookup } from '../src/server/firebaseAdmin';

const [FIRST_EMAIL, SECOND_EMAIL] = APPROVED_GOOGLE_ADMIN_EMAILS;
const FIRST_UID = 'synthetic-first-firebase-uid';
const SECOND_UID = 'synthetic-second-firebase-uid';

interface TestRow {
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

interface TestAccount extends TestRow {
  user_id: string;
  login_id: string;
  login_id_normalized: string;
  role: string;
  account_status: string;
  firebase_uid: string | null;
}

interface HarnessOptions {
  accounts?: TestAccount[];
  identity?: Partial<TestRow>;
  firstFirebaseUser?: Partial<Awaited<ReturnType<FirebaseAdminUserLookup['getUserByEmail']>>>;
  secondFirebaseUser?: Partial<Awaited<ReturnType<FirebaseAdminUserLookup['getUserByEmail']>>>;
  allowedAdminEmails?: string[];
  projectId?: string | null;
  insertFailure?: Error;
  confirmApply?: boolean;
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
  firebaseUid: string | null = null,
): TestAccount {
  return {
    user_id: userId,
    login_id: email,
    login_id_normalized: normalizeLoginId(email),
    role,
    account_status: accountStatus,
    firebase_uid: firebaseUid,
  };
}

class MockDatabase implements LocalGoogleAdminProvisioningPool {
  accounts: TestAccount[];
  identity: TestRow;
  statements: string[] = [];
  parameters: unknown[][] = [];
  committed = false;
  ended = false;
  released = false;
  insertFailure?: Error;
  private snapshot: TestAccount[] | null = null;

  constructor(options: HarnessOptions) {
    this.accounts = (options.accounts ?? [
      account('existing-first-admin', FIRST_EMAIL),
    ]).map(row => ({ ...row }));
    this.identity = {
      database_name: 'talenttrack_dev',
      runtime_role: 'talenttrack_local',
      server_port: 5433,
      server_version_num: '180000',
      ...options.identity,
    };
    this.insertFailure = options.insertFailure;
  }

  async connect(): Promise<LocalGoogleAdminProvisioningClient> {
    return {
      query: async (sql: string, values: unknown[] = []) => {
        this.statements.push(sql);
        this.parameters.push(values);

        if (sql.startsWith('SELECT pg_catalog.current_database()')) {
          return { rows: [{ ...this.identity }], rowCount: 1 };
        }
        if (sql === 'BEGIN' || sql === 'BEGIN READ ONLY') {
          this.snapshot = this.accounts.map(row => ({ ...row }));
          return { rows: [], rowCount: 0 };
        }
        if (sql.startsWith('SELECT pg_catalog.pg_advisory_xact_lock')) {
          return { rows: [], rowCount: 1 };
        }
        if (sql.includes('FROM talenttrack.app_users')) {
          const loginIds = values[0] as string[];
          const uids = values[1] as string[];
          const exactLoginIds = values[2] as string[];
          const rows = this.accounts.filter(row =>
            row.role === 'admin'
            || loginIds.includes(row.login_id_normalized)
            || exactLoginIds.includes(row.login_id)
            || (row.firebase_uid !== null && uids.includes(row.firebase_uid)),
          );
          return { rows: rows.map(row => ({ ...row })), rowCount: rows.length };
        }
        if (sql.includes('UPDATE talenttrack.app_users')) {
          const [userId, firebaseUid] = values as [string, string];
          const row = this.accounts.find(candidate =>
            candidate.user_id === userId
            && candidate.role === 'admin'
            && candidate.account_status === 'active'
            && candidate.firebase_uid === null,
          );
          if (!row) return { rows: [], rowCount: 0 };
          row.firebase_uid = firebaseUid;
          return { rows: [{ user_id: userId }], rowCount: 1 };
        }
        if (sql.includes('INSERT INTO talenttrack.app_users')) {
          if (this.insertFailure) throw this.insertFailure;
          const [userId, loginId, normalizedLoginId, firebaseUid] = values as [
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
            firebase_uid: firebaseUid,
          });
          return { rows: [{ user_id: userId }], rowCount: 1 };
        }
        if (sql === 'COMMIT') {
          this.committed = true;
          this.snapshot = null;
          return { rows: [], rowCount: 0 };
        }
        if (sql === 'ROLLBACK') {
          if (this.snapshot) this.accounts = this.snapshot.map(row => ({ ...row }));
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
  }
}

function createHarness(options: HarnessOptions = {}) {
  const firebaseUsers = new Map<string, Awaited<
    ReturnType<FirebaseAdminUserLookup['getUserByEmail']>
  >>([
    [FIRST_EMAIL, {
      uid: FIRST_UID,
      email: FIRST_EMAIL,
      emailVerified: true,
      disabled: false,
      ...options.firstFirebaseUser,
    }],
    [SECOND_EMAIL, {
      uid: SECOND_UID,
      email: SECOND_EMAIL,
      emailVerified: true,
      disabled: false,
      ...options.secondFirebaseUser,
    }],
  ]);
  const lookupCalls: string[] = [];
  const lookup: FirebaseAdminUserLookup = {
    projectId: options.projectId === undefined
      ? 'talenttrack-development'
      : options.projectId,
    allowedAdminEmails: new Set(options.allowedAdminEmails ?? APPROVED_GOOGLE_ADMIN_EMAILS),
    async getUserByEmail(email) {
      lookupCalls.push(email);
      const user = firebaseUsers.get(email);
      if (!user) throw new Error('synthetic Firebase lookup failure with UID marker');
      return user;
    },
  };
  const database = new MockDatabase(options);
  const output: string[] = [];
  const dependencies: LocalGoogleAdminProvisioningDependencies = {
    env: localEnvironment(),
    createFirebaseUserLookup: () => lookup,
    poolFactory: () => database,
    verifyLocalPostgresService: async () => {},
    confirmApply: async () => options.confirmApply ?? false,
    output: message => output.push(message),
  };
  return { dependencies, database, lookupCalls, output, firebaseUsers };
}

async function assertProvisioningError(
  promise: Promise<void>,
  expectedCode: LocalGoogleAdminProvisioningError['code'],
): Promise<void> {
  await assert.rejects(promise, (error: unknown) =>
    error instanceof LocalGoogleAdminProvisioningError && error.code === expectedCode,
  );
}

test('only no arguments and --apply are accepted', () => {
  assert.equal(parseLocalGoogleAdminProvisioningArgs([]), 'dry-run');
  assert.equal(parseLocalGoogleAdminProvisioningArgs(['--apply']), 'apply');
  assert.throws(() => parseLocalGoogleAdminProvisioningArgs(['--force']));
  assert.throws(() => parseLocalGoogleAdminProvisioningArgs(['--apply', '--force']));
});

test('Firebase user lookup failures are sanitized', async () => {
  const harness = createHarness();
  harness.firebaseUsers.delete(FIRST_EMAIL);
  await assertProvisioningError(
    runLocalGoogleAdminProvisioning([], harness.dependencies),
    'firebase_user_lookup_failed',
  );
  const message = formatLocalGoogleAdminProvisioningError(
    new Error('synthetic UID, token, password and connection string'),
  );
  assert.doesNotMatch(message, /synthetic|UID|token|password|connection string/);
});

test('mismatched email, unverified email, and disabled Firebase users are rejected', async t => {
  await t.test('mismatched email', async () => {
    const harness = createHarness({
      secondFirebaseUser: { email: 'different@example.test' },
    });
    await assertProvisioningError(
      runLocalGoogleAdminProvisioning([], harness.dependencies),
      'firebase_identity_invalid',
    );
    assert.equal(harness.database.statements.length, 0);
  });

  await t.test('unverified email', async () => {
    const harness = createHarness({
      firstFirebaseUser: { emailVerified: false },
    });
    await assertProvisioningError(
      runLocalGoogleAdminProvisioning([], harness.dependencies),
      'firebase_identity_invalid',
    );
    assert.equal(harness.database.statements.length, 0);
  });

  await t.test('disabled Firebase user', async () => {
    const harness = createHarness({
      secondFirebaseUser: { disabled: true },
    });
    await assertProvisioningError(
      runLocalGoogleAdminProvisioning([], harness.dependencies),
      'firebase_identity_invalid',
    );
    assert.equal(harness.database.statements.length, 0);
  });
});

test('wrong Firebase project and allowlist fail before user lookup', async t => {
  await t.test('wrong project', async () => {
    const harness = createHarness({ projectId: 'another-project' });
    await assertProvisioningError(
      runLocalGoogleAdminProvisioning([], harness.dependencies),
      'firebase_configuration_invalid',
    );
    assert.equal(harness.lookupCalls.length, 0);
    assert.equal(harness.database.statements.length, 0);
  });

  await t.test('incorrect allowlist', async () => {
    const harness = createHarness({
      allowedAdminEmails: [FIRST_EMAIL, 'unapproved@example.test'],
    });
    await assertProvisioningError(
      runLocalGoogleAdminProvisioning([], harness.dependencies),
      'firebase_configuration_invalid',
    );
    assert.equal(harness.lookupCalls.length, 0);
    assert.equal(harness.database.statements.length, 0);
  });
});

test('duplicate Firebase UIDs are rejected before database access', async () => {
  const harness = createHarness({
    secondFirebaseUser: { uid: FIRST_UID },
  });
  await assertProvisioningError(
    runLocalGoogleAdminProvisioning([], harness.dependencies),
    'duplicate_firebase_uid',
  );
  assert.equal(harness.database.statements.length, 0);
});

test('missing first admin, wrong role, inactive account, and conflicting link are rejected', async t => {
  await t.test('first admin missing', async () => {
    const harness = createHarness({ accounts: [] });
    await assertProvisioningError(
      runLocalGoogleAdminProvisioning([], harness.dependencies),
      'first_admin_missing',
    );
  });

  await t.test('wrong role', async () => {
    const harness = createHarness({
      accounts: [account('existing-first-admin', FIRST_EMAIL, 'student')],
    });
    await assertProvisioningError(
      runLocalGoogleAdminProvisioning([], harness.dependencies),
      'unexpected_account_state',
    );
  });

  await t.test('inactive account', async () => {
    const harness = createHarness({
      accounts: [account('existing-first-admin', FIRST_EMAIL, 'admin', 'disabled')],
    });
    await assertProvisioningError(
      runLocalGoogleAdminProvisioning([], harness.dependencies),
      'unexpected_account_state',
    );
  });

  await t.test('different existing Firebase UID', async () => {
    const harness = createHarness({
      accounts: [account('existing-first-admin', FIRST_EMAIL, 'admin', 'active', 'other-uid')],
    });
    await assertProvisioningError(
      runLocalGoogleAdminProvisioning([], harness.dependencies),
      'unexpected_account_state',
    );
  });
});

test('dry-run reports required link and creation without issuing DML', async () => {
  const harness = createHarness();
  await runLocalGoogleAdminProvisioning([], harness.dependencies);

  assert.ok(harness.database.statements.includes('BEGIN READ ONLY'));
  assert.ok(harness.database.statements.includes('ROLLBACK'));
  assert.equal(harness.database.statements.some(sql =>
    /^\s*(UPDATE|INSERT|DELETE|ALTER|DROP|CREATE)\b/i.test(sql),
  ), false);
  assert.equal(harness.database.accounts.length, 1);
  assert.match(harness.output.join('\n'), /DRY RUN/);
});

test('first admin already linked to the expected UID is not rewritten', async () => {
  const harness = createHarness({
    accounts: [account('existing-first-admin', FIRST_EMAIL, 'admin', 'active', FIRST_UID)],
  });
  await runLocalGoogleAdminProvisioning([], harness.dependencies);

  assert.equal(harness.database.statements.some(sql =>
    sql.includes('UPDATE talenttrack.app_users'),
  ), false);
  assert.equal(harness.database.accounts[0].firebase_uid, FIRST_UID);
});

test('second account is inserted with the required Google-only admin fields', async () => {
  const harness = createHarness({ confirmApply: true });
  await runLocalGoogleAdminProvisioning(['--apply'], harness.dependencies);

  assert.equal(harness.database.committed, true);
  assert.equal(harness.database.accounts.length, 2);
  const created = harness.database.accounts.find(row =>
    row.login_id_normalized === normalizeLoginId(SECOND_EMAIL),
  );
  assert.ok(created);
  assert.equal(created.login_id, SECOND_EMAIL);
  assert.equal(created.role, 'admin');
  assert.equal(created.account_status, 'active');
  assert.equal(created.firebase_uid, SECOND_UID);
  assert.ok(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    String(harness.database.parameters.find(values => values.length === 4)?.[0]),
  ));
  assert.ok(harness.database.statements.some(sql =>
    sql.includes('password_hash, role') && sql.includes("NULL, 'admin', 'active'"),
  ));
  assert.ok(harness.database.statements.some(sql =>
    sql.includes('pg_catalog.pg_advisory_xact_lock(1729, 1)'),
  ));
  assert.equal(harness.database.statements.some(sql =>
    sql.includes('INSERT INTO talenttrack.student_profiles'),
  ), false);
  assert.equal(harness.database.statements.some(sql =>
    sql.includes('INSERT INTO talenttrack.admin_audit_events'),
  ), false);
  assert.equal(harness.database.released, true);
  assert.equal(harness.database.ended, true);
  const output = harness.output.join('\n');
  assert.equal(output.includes(FIRST_UID), false);
  assert.equal(output.includes(SECOND_UID), false);
  assert.match(output, /No application audit event will be written/);
});

test('exactly provisioned accounts are treated as a no-op', async () => {
  const harness = createHarness({
    accounts: [
      account('existing-first-admin', FIRST_EMAIL, 'admin', 'active', FIRST_UID),
      account('existing-second-admin', SECOND_EMAIL, 'admin', 'active', SECOND_UID),
    ],
    confirmApply: true,
  });
  await runLocalGoogleAdminProvisioning(['--apply'], harness.dependencies);

  assert.equal(harness.database.committed, true);
  assert.equal(harness.database.statements.some(sql =>
    sql.includes('UPDATE talenttrack.app_users') || sql.includes('INSERT INTO talenttrack.app_users'),
  ), false);
});

test('second account in any unexpected state is rejected', async t => {
  const cases = [
    {
      name: 'student role',
      second: account('existing-second-admin', SECOND_EMAIL, 'student', 'active', SECOND_UID),
    },
    {
      name: 'inactive admin',
      second: account('existing-second-admin', SECOND_EMAIL, 'admin', 'disabled', SECOND_UID),
    },
    {
      name: 'missing UID',
      second: account('existing-second-admin', SECOND_EMAIL),
    },
    {
      name: 'different UID',
      second: account('existing-second-admin', SECOND_EMAIL, 'admin', 'active', 'other-uid'),
    },
    {
      name: 'exact login ID with a mismatched normalization value',
      second: {
        ...account('existing-second-admin', SECOND_EMAIL, 'student'),
        login_id_normalized: 'UNEXPECTED',
      },
    },
  ];

  for (const testCase of cases) {
    await t.test(testCase.name, async () => {
      const harness = createHarness({
        accounts: [
          account('existing-first-admin', FIRST_EMAIL, 'admin', 'active', FIRST_UID),
          testCase.second,
        ],
      });
      await assertProvisioningError(
        runLocalGoogleAdminProvisioning([], harness.dependencies),
        'unexpected_account_state',
      );
    });
  }
});

test('a UID already associated with another account is rejected', async () => {
  const harness = createHarness({
    accounts: [
      account('existing-first-admin', FIRST_EMAIL),
      account('unrelated-account', 'other-account', 'student', 'active', SECOND_UID),
    ],
  });
  await assertProvisioningError(
    runLocalGoogleAdminProvisioning([], harness.dependencies),
    'unexpected_account_state',
  );
});

test('wrong local database identity is rejected before provisioning', async t => {
  const cases: Array<[string, Partial<TestRow>]> = [
    ['database', { database_name: 'talenttrack_recovery_test' }],
    ['role', { runtime_role: 'postgres' }],
    ['port', { server_port: 5432 }],
    ['PostgreSQL major version', { server_version_num: '170000' }],
  ];

  for (const [name, identity] of cases) {
    await t.test(name, async () => {
      const harness = createHarness({ identity });
      await assertProvisioningError(
        runLocalGoogleAdminProvisioning([], harness.dependencies),
        'database_identity_mismatch',
      );
      assert.equal(harness.database.statements.some(sql => sql === 'BEGIN READ ONLY'), false);
    });
  }
});

test('a wrong role in the local connection URL prevents pool creation', async () => {
  const harness = createHarness();
  let poolCreated = false;
  harness.dependencies.env = {
    ...localEnvironment(),
    TALENTTRACK_LOCAL_DATABASE_URL:
      'postgresql://other_role:synthetic-test-password@127.0.0.1:5433/talenttrack_dev',
  };
  harness.dependencies.poolFactory = () => {
    poolCreated = true;
    return harness.database;
  };

  await assertProvisioningError(
    runLocalGoogleAdminProvisioning([], harness.dependencies),
    'local_target_invalid',
  );
  assert.equal(poolCreated, false);
});

test('apply requires the exact interactive confirmation before Firebase or database access', async () => {
  const harness = createHarness({ confirmApply: false });
  await assertProvisioningError(
    runLocalGoogleAdminProvisioning(['--apply'], harness.dependencies),
    'apply_confirmation_required',
  );
  assert.equal(harness.lookupCalls.length, 0);
  assert.equal(harness.database.statements.length, 0);
});

test('apply rechecks database identity inside the transaction immediately before writing', async () => {
  const harness = createHarness({ confirmApply: true });
  await runLocalGoogleAdminProvisioning(['--apply'], harness.dependencies);

  const identityChecks = harness.database.statements
    .map((sql, index) => sql.startsWith('SELECT pg_catalog.current_database()') ? index : -1)
    .filter(index => index >= 0);
  const firstWrite = harness.database.statements.findIndex(sql =>
    sql.includes('UPDATE talenttrack.app_users') || sql.includes('INSERT INTO talenttrack.app_users'),
  );
  assert.equal(identityChecks.length, 2);
  assert.ok(identityChecks[1] > identityChecks[0]);
  assert.ok(identityChecks[1] < firstWrite);
});

test('failed insert rolls back the preceding UID link and suppresses raw errors', async () => {
  const secretMarkers = [
    'synthetic-firebase-uid-marker',
    'synthetic-id-token-marker',
    'synthetic-password-marker',
    'postgresql://synthetic-connection-string',
  ];
  const harness = createHarness({
    confirmApply: true,
    insertFailure: new Error(`duplicate key with ${secretMarkers.join(' ')}`),
  });

  await assertProvisioningError(
    runLocalGoogleAdminProvisioning(['--apply'], harness.dependencies),
    'database_operation_failed',
  );

  assert.ok(harness.database.statements.includes('ROLLBACK'));
  assert.equal(harness.database.committed, false);
  assert.equal(harness.database.accounts.length, 1);
  assert.equal(harness.database.accounts[0].firebase_uid, null);
  const messages = [
    ...harness.output,
    formatLocalGoogleAdminProvisioningError(
      new LocalGoogleAdminProvisioningError('database_operation_failed'),
    ),
  ].join('\n');
  for (const marker of secretMarkers) assert.equal(messages.includes(marker), false);
});

test('Firebase and database failures never expose raw provider errors', async t => {
  await t.test('Firebase error', async () => {
    const harness = createHarness();
    harness.firebaseUsers.delete(SECOND_EMAIL);
    await assert.rejects(
      runLocalGoogleAdminProvisioning([], harness.dependencies),
      (error: unknown) => {
        const message = formatLocalGoogleAdminProvisioningError(error);
        assert.doesNotMatch(message, /synthetic Firebase|UID marker/);
        return error instanceof LocalGoogleAdminProvisioningError
          && error.code === 'firebase_user_lookup_failed';
      },
    );
  });

  await t.test('database error', async () => {
    const harness = createHarness();
    harness.database.identity.database_name = 'synthetic-connection-string';
    await assert.rejects(
      runLocalGoogleAdminProvisioning([], harness.dependencies),
      (error: unknown) => {
        const message = formatLocalGoogleAdminProvisioningError(error);
        assert.doesNotMatch(message, /synthetic-connection-string/);
        return error instanceof LocalGoogleAdminProvisioningError
          && error.code === 'database_identity_mismatch';
      },
    );
  });
});
