import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AdminBootstrapPool,
} from '../src/server/adminBootstrap';
import {
  assertLocalAdminDatabaseTarget,
  bootstrapLocalAdminAccount,
  formatLocalAdminBootstrapError,
  LocalAdminBootstrapError,
  WINDOWS_POSTGRES_OWNER_CHECK,
} from '../src/server/localAdminBootstrap';

function localEnvironment(): NodeJS.ProcessEnv {
  return {
    NODE_ENV: 'development',
    TALENTTRACK_ENV: 'local',
    TALENTTRACK_LOCAL_DATABASE_URL:
      'postgresql://talenttrack_local:test-only-password@127.0.0.1:5433/talenttrack_dev',
  };
}

async function bootstrapFailure(promise: Promise<void>): Promise<LocalAdminBootstrapError> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof LocalAdminBootstrapError);
    return error;
  }
  assert.fail('Expected bootstrap to fail.');
}

test('local admin target accepts IPv4 loopback and rejects unsafe alternatives', () => {
  const invalidEnvironments: NodeJS.ProcessEnv[] = [
    {
      ...localEnvironment(),
      TALENTTRACK_LOCAL_DATABASE_URL: 'postgresql://talenttrack_local:test@remote.neon.example/db',
    },
    {
      ...localEnvironment(),
      TALENTTRACK_LOCAL_DATABASE_URL: 'postgresql://talenttrack_local:test@192.168.1.20:5433/talenttrack_dev',
    },
    {
      ...localEnvironment(),
      TALENTTRACK_LOCAL_DATABASE_URL: 'postgresql://talenttrack_local:test@127.0.0.1:5432/talenttrack_dev',
    },
    {
      ...localEnvironment(),
      TALENTTRACK_LOCAL_DATABASE_URL: 'postgresql://talenttrack_local:test@127.0.0.1:5433/talenttrack_recovery_test',
    },
    {
      ...localEnvironment(),
      TALENTTRACK_ENV: 'staging',
    },
    {
      ...localEnvironment(),
      DATABASE_URL: 'postgresql://remote.neon.example/db',
    },
    {
      ...localEnvironment(),
      DATABASE_URL_UNPOOLED: '',
    },
  ];

  for (const env of invalidEnvironments) {
    assert.throws(() => assertLocalAdminDatabaseTarget(env));
  }

  assert.equal(assertLocalAdminDatabaseTarget(localEnvironment()).hostname, '127.0.0.1');
});

test('local admin target accepts IPv6 loopback', () => {
  const environment = {
    ...localEnvironment(),
    TALENTTRACK_LOCAL_DATABASE_URL:
      'postgresql://talenttrack_local:test-only-password@[::1]:5433/talenttrack_dev',
  };
  assert.doesNotThrow(() => assertLocalAdminDatabaseTarget(environment));
});

test('local admin target rejects a missing host', () => {
  const environment = {
    ...localEnvironment(),
    TALENTTRACK_LOCAL_DATABASE_URL: 'postgresql:///talenttrack_dev',
  };
  assert.throws(() => assertLocalAdminDatabaseTarget(environment));
});

test('local admin target rejects non-loopback addresses', () => {
  const environment = {
    ...localEnvironment(),
    TALENTTRACK_LOCAL_DATABASE_URL:
      'postgresql://talenttrack_local:test-only-password@192.168.1.20:5433/talenttrack_dev',
  };
  assert.throws(() => assertLocalAdminDatabaseTarget(environment));
});

test('existing admin causes rollback and prevents every insert', async () => {
  const statements: string[] = [];
  let released = false;
  let ended = false;
  const pool: AdminBootstrapPool = {
    async connect() {
      return {
        async query(sql) {
          statements.push(sql);
          if (sql.startsWith('SELECT user_id')) {
            return { rows: [{ user_id: 'existing-admin' }], rowCount: 1 };
          }
          return { rows: [], rowCount: 0 };
        },
        release() {
          released = true;
        },
      };
    },
    async end() {
      ended = true;
    },
  };

  await assert.rejects(
    bootstrapLocalAdminAccount(
      localEnvironment(),
      { loginId: 'local-admin', password: 'synthetic-test-password' },
      () => pool,
      async () => {},
    ),
    /already exists; no changes were made/,
  );

  assert.deepEqual(statements, [
    'BEGIN',
    `SELECT user_id
         FROM talenttrack.app_users
        WHERE role = 'admin'
        FOR UPDATE`,
    'ROLLBACK',
  ]);
  assert.equal(statements.some(sql => sql.startsWith('INSERT')), false);
  assert.equal(released, true);
  assert.equal(ended, true);
});

test('unverified Windows PostgreSQL ownership prevents pool creation', async () => {
  let poolFactoryCalled = false;

  await assert.rejects(
    bootstrapLocalAdminAccount(
      localEnvironment(),
      { loginId: 'local-admin', password: 'synthetic-test-password' },
      () => {
        poolFactoryCalled = true;
        throw new Error('Pool factory must not run.');
      },
      async () => {
        throw new Error('Local PostgreSQL ownership was not verified.');
      },
    ),
    /Local PostgreSQL ownership was not verified/,
  );

  assert.equal(poolFactoryCalled, false);
});

test('Windows ownership verification validates the exact PostgreSQL 18 process chain', () => {
  assert.match(WINDOWS_POSTGRES_OWNER_CHECK, /Name='postgresql-x64-18'/);
  assert.match(WINDOWS_POSTGRES_OWNER_CHECK, /PostgreSQL\\18\\bin\\pg_ctl\.exe/);
  assert.match(WINDOWS_POSTGRES_OWNER_CHECK, /\$listenerProcess\.Name -ine 'postgres\.exe'/);
  assert.match(WINDOWS_POSTGRES_OWNER_CHECK, /\$listenerProcess\.ParentProcessId -ne \$service\.ProcessId/);
  assert.match(WINDOWS_POSTGRES_OWNER_CHECK, /\$pgCtlProcess\.Name -ine 'pg_ctl\.exe'/);
  assert.match(WINDOWS_POSTGRES_OWNER_CHECK, /\$pgCtlProcess\.ProcessId -ne \$service\.ProcessId/);
  assert.doesNotMatch(WINDOWS_POSTGRES_OWNER_CHECK, /ExecutablePath|CommandLine/);
});

test('Windows ownership verification rejects a PostgreSQL 19 service mismatch', () => {
  assert.doesNotMatch(WINDOWS_POSTGRES_OWNER_CHECK, /postgresql-x64-19/);
  assert.doesNotMatch(WINDOWS_POSTGRES_OWNER_CHECK, /PostgreSQL\\19\\bin/);
  assert.match(WINDOWS_POSTGRES_OWNER_CHECK, /Name='postgresql-x64-18'/);
  assert.match(WINDOWS_POSTGRES_OWNER_CHECK, /\$listenerProcess\.ParentProcessId -ne \$service\.ProcessId/);
});

test('local diagnostics classify password validation and connection failures without secrets', async () => {
  let poolFactoryCalls = 0;
  await assert.rejects(
    bootstrapLocalAdminAccount(
      localEnvironment(),
      { loginId: 'local-admin', password: 'short' },
      () => {
        poolFactoryCalls += 1;
        throw new Error('Pool factory must not run.');
      },
      async () => {},
    ),
    (error: unknown) => {
      assert.ok(error instanceof LocalAdminBootstrapError);
      assert.equal(error.diagnostic?.phase, 'password_validation');
      assert.equal(error.diagnostic?.commitOutcome, 'definitely_not_committed');
      assert.equal(formatLocalAdminBootstrapError(error).includes('short'), false);
      return true;
    },
  );
  assert.equal(poolFactoryCalls, 0);

  const connectionFailure = await bootstrapFailure(
    bootstrapLocalAdminAccount(
      localEnvironment(),
      { loginId: 'local-admin', password: 'synthetic-test-password' },
      () => ({
        async connect() {
          throw Object.assign(
            new Error('postgresql://talenttrack_local:secret@127.0.0.1:5433/talenttrack_dev'),
            { code: '08001' },
          );
        },
        async end() {},
      }),
      async () => {},
    ),
  );
  const diagnostic = formatLocalAdminBootstrapError(connectionFailure);
  assert.equal(connectionFailure.diagnostic?.phase, 'database_connection');
  assert.equal(connectionFailure.diagnostic?.commitOutcome, 'definitely_not_committed');
  assert.equal(connectionFailure.diagnostic?.sqlState, '08001');
  assert.equal(diagnostic.includes('secret'), false);
  assert.equal(diagnostic.includes('postgresql://'), false);
});
