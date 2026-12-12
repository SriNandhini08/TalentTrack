import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AdminBootstrapPool,
  bootstrapAdminAccount,
  bootstrapStagingAdminAccount,
  formatStagingAdminBootstrapError,
  StagingAdminBootstrapError,
} from '../src/server/adminBootstrap';
import { STAGING_DATABASE_TARGET } from '../src/server/stagingDatabaseTarget';


function stagingEnvironment(): NodeJS.ProcessEnv {
  const target = STAGING_DATABASE_TARGET;

  return {
    TALENTTRACK_ENV: 'production',
    TALENTTRACK_NEON_PROJECT_ID: target.projectId,
    TALENTTRACK_NEON_BRANCH_ID: target.branchId,
    TALENTTRACK_NEON_ENDPOINT_ID: target.endpointId,
    TALENTTRACK_NEON_REGION: target.region,
    PGDATABASE: target.databaseName,

    DATABASE_URL: `postgresql://test_role@${target.pooledHostname}/${target.databaseName}?sslmode=verify-full`,
    DATABASE_URL_UNPOOLED: `postgresql://test_role@${target.hostname}/${target.databaseName}?sslmode=verify-full`,

    ADMIN_LOGIN_ID: 'admin-test@example.test',
    ADMIN_INITIAL_PASSWORD: 'unit-test-placeholder-not-a-credential',
  };
}


async function getBootstrapFailure(promise: Promise<void>): Promise<StagingAdminBootstrapError> {
  let failure: unknown;
  try {
    await promise;
  } catch (error) {
    failure = error;
  }
  assert.ok(failure instanceof StagingAdminBootstrapError);
  return failure;
}

function makePool(
  query: (
    sql: string,
    values?: unknown[],
  ) => Promise<{
    rows: {
      user_id: string;
      login_id_normalized?: string;
      password_hash?: string | null;
    }[];
    rowCount: number | null;
  }>,
  options: { releaseError?: Error; endError?: Error } = {},
): AdminBootstrapPool {
  return {
    async connect() {
      return {
        query,
        release() {
          if (options.releaseError) throw options.releaseError;
        },
      };
    },
    async end() {
      if (options.endError) throw options.endError;
    },
  };
}

test('staging bootstrap rejects production and mismatched targets before creating a pool', async () => {
  const mismatchedEnvironments: NodeJS.ProcessEnv[] = [
    {
      ...stagingEnvironment(),
      TALENTTRACK_NEON_PROJECT_ID: 'solitary-waterfall-88648936',
    },
    {
      ...stagingEnvironment(),
      DATABASE_URL: 'postgresql://staging_role@production.invalid/neondb?sslmode=verify-full',
    },
  ];

  for (const env of mismatchedEnvironments) {
    let poolFactoryCalls = 0;
    const failure = await getBootstrapFailure(
      bootstrapStagingAdminAccount(env, () => {
        poolFactoryCalls += 1;
        throw new Error('Pool factory must not run for an invalid target.');
      }),
    );
    assert.equal(env.TALENTTRACK_ENV, 'staging');
    assert.equal(poolFactoryCalls, 0);
    assert.equal(failure.diagnostic.phase, 'target_validation');
    assert.equal(failure.diagnostic.commitOutcome, 'definitely_not_committed');
    assert.equal(formatStagingAdminBootstrapError(failure).includes('production.invalid'), false);
  }
});

test('staging diagnostics identify invalid environment configuration without exposing values', async () => {
  const env = stagingEnvironment();
  env.ADMIN_INITIAL_PASSWORD = undefined;
  let poolFactoryCalls = 0;
  const failure = await getBootstrapFailure(
    bootstrapStagingAdminAccount(env, () => {
      poolFactoryCalls += 1;
      throw new Error('Pool factory must not run for invalid environment values.');
    }),
  );
  const diagnostic = formatStagingAdminBootstrapError(failure);

  assert.equal(failure.diagnostic.phase, 'environment_validation');
  assert.equal(failure.diagnostic.commitOutcome, 'definitely_not_committed');
  assert.equal(poolFactoryCalls, 0);
  assert.match(diagnostic, /phase=environment_validation/);
  assert.equal(diagnostic.includes('unit-test-placeholder-not-a-credential'), false);
  assert.equal(diagnostic.includes('staging_role@'), false);
});

test('staging diagnostics classify connection and transaction-begin failures', async () => {
  const connectionError = Object.assign(
    new Error('connection failed for postgresql://role:secret@staging.invalid/neondb'),
    { code: '08001' },
  );
  let poolEnded = false;
  const connectionFailure = await getBootstrapFailure(
    bootstrapStagingAdminAccount(stagingEnvironment(), () => ({
      async connect() {
        throw connectionError;
      },
      async end() {
        poolEnded = true;
      },
    })),
  );
  const connectionDiagnostic = formatStagingAdminBootstrapError(connectionFailure);
  assert.equal(connectionFailure.diagnostic.phase, 'database_connection');
  assert.equal(connectionFailure.diagnostic.sqlState, '08001');
  assert.equal(connectionFailure.diagnostic.commitOutcome, 'definitely_not_committed');
  assert.equal(connectionDiagnostic.includes('secret'), false);
  assert.equal(connectionDiagnostic.includes('postgresql://'), false);
  assert.equal(poolEnded, true);

  const statements: string[] = [];
  const beginFailure = await getBootstrapFailure(
    bootstrapStagingAdminAccount(stagingEnvironment(), () => makePool(async sql => {
      statements.push(sql);
      throw Object.assign(new Error('begin failed'), { code: '25001' });
    })),
  );
  assert.equal(beginFailure.diagnostic.phase, 'transaction_begin');
  assert.equal(beginFailure.diagnostic.sqlState, '25001');
  assert.equal(beginFailure.diagnostic.commitOutcome, 'definitely_not_committed');
  assert.deepEqual(statements, ['BEGIN']);
});

test('staging diagnostics report existing administrator without exposing identity', async () => {
  const statements: string[] = [];
  const failure = await getBootstrapFailure(
    bootstrapStagingAdminAccount(stagingEnvironment(), () => makePool(async sql => {
      statements.push(sql);
      if (sql.startsWith('SELECT user_id')) {
        return { rows: [{ user_id: 'private-admin-id' }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    })),
  );
  const diagnostic = formatStagingAdminBootstrapError(failure);

  assert.equal(failure.diagnostic.phase, 'existing_admin_check');
  assert.equal(failure.diagnostic.reason, 'administrator_exists');
  assert.equal(failure.diagnostic.commitOutcome, 'definitely_not_committed');
  assert.deepEqual(statements, [
    'BEGIN',
    `SELECT user_id, login_id_normalized, password_hash
         FROM talenttrack.app_users
        WHERE role = 'admin'
        FOR UPDATE`,
    'ROLLBACK',
  ]);
  assert.equal(diagnostic.includes('private-admin-id'), false);
});

test('staging bootstrap restores credentials only for the existing hashless admin ID', async () => {
  const statements: string[] = [];
  const env = stagingEnvironment();
  const pool = makePool(async (sql, values = []) => {
    statements.push(sql);
    if (sql.startsWith('SELECT user_id')) {
      return {
        rows: [{
          user_id: 'existing-admin',
          login_id_normalized: 'ADMIN-TEST@EXAMPLE.TEST',
          password_hash: null,
        }],
        rowCount: 1,
      };
    }
    if (sql.startsWith('UPDATE talenttrack.app_users')) {
      assert.equal(values[0], 'existing-admin');
      assert.match(String(values[1]), /^\$argon2/);
      return { rows: [{ user_id: 'existing-admin' }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  });

  await bootstrapStagingAdminAccount(env, () => pool);
  assert.deepEqual(statements, [
    'BEGIN',
    `SELECT user_id, login_id_normalized, password_hash
         FROM talenttrack.app_users
        WHERE role = 'admin'
        FOR UPDATE`,
    `UPDATE talenttrack.app_users
            SET password_hash = $2, must_change_password = TRUE,
                password_changed_at = CURRENT_TIMESTAMP, account_status = 'active',
                failed_login_count = 0, failed_login_window_started_at = NULL,
                locked_until = NULL, updated_at = CURRENT_TIMESTAMP
          WHERE user_id = $1 AND role = 'admin' AND password_hash IS NULL
          RETURNING user_id`,
    `UPDATE talenttrack.auth_sessions
            SET revoked_at = CURRENT_TIMESTAMP
          WHERE user_id = $1 AND revoked_at IS NULL`,
    'COMMIT',
  ]);
});

test('staging diagnostics preserve the original insert error when rollback fails', async () => {
  const statements: string[] = [];
  const failure = await getBootstrapFailure(
    bootstrapStagingAdminAccount(stagingEnvironment(), () => makePool(async sql => {
      statements.push(sql);
      if (sql.startsWith('INSERT')) {
        throw Object.assign(new Error('insert failed; private login and password omitted'), { code: '23505' });
      }
      if (sql === 'ROLLBACK') throw Object.assign(new Error('rollback failed'), { code: '08006' });
      return { rows: [], rowCount: 0 };
    })),
  );
  const diagnostic = formatStagingAdminBootstrapError(failure);

  assert.equal(failure.diagnostic.phase, 'rollback');
  assert.equal(failure.diagnostic.originalPhase, 'insert');
  assert.equal(failure.diagnostic.sqlState, '23505');
  assert.equal(failure.diagnostic.rollbackSqlState, '08006');
  assert.equal(failure.diagnostic.commitOutcome, 'definitely_not_committed');
  assert.equal(diagnostic.includes('private login'), false);
  assert.equal(diagnostic.includes('password'), false);
  assert.deepEqual(statements, [
    'BEGIN',
    `SELECT user_id, login_id_normalized, password_hash
         FROM talenttrack.app_users
        WHERE role = 'admin'
        FOR UPDATE`,
    `INSERT INTO talenttrack.app_users
           (user_id, login_id, login_id_normalized, password_hash, role, must_change_password)
         VALUES ($1, $2, $3, $4, 'admin', TRUE)`,
    'ROLLBACK',
  ]);
});

test('staging diagnostics mark a rejected COMMIT outcome as unknown', async () => {
  const statements: string[] = [];
  const failure = await getBootstrapFailure(
    bootstrapStagingAdminAccount(stagingEnvironment(), () => makePool(async sql => {
      statements.push(sql);
      if (sql === 'COMMIT') throw Object.assign(new Error('connection lost during commit'), { code: '08006' });
      return { rows: [], rowCount: 0 };
    })),
  );

  assert.equal(failure.diagnostic.phase, 'commit');
  assert.equal(failure.diagnostic.sqlState, '08006');
  assert.equal(failure.diagnostic.commitOutcome, 'unknown');
  assert.ok(statements.includes('ROLLBACK'));
  assert.equal(formatStagingAdminBootstrapError(failure).includes('connection lost'), false);
});

test('staging diagnostics acknowledge commit when post-commit cleanup fails', async () => {
  const statements: string[] = [];
  const failure = await getBootstrapFailure(
    bootstrapStagingAdminAccount(stagingEnvironment(), () => makePool(async sql => {
      statements.push(sql);
      return { rows: [], rowCount: 0 };
    }, {
      endError: Object.assign(new Error('cleanup failed for postgresql://role:secret@staging.invalid'), {
        code: '08006',
      }),
    })),
  );
  const diagnostic = formatStagingAdminBootstrapError(failure);

  assert.equal(failure.diagnostic.phase, 'cleanup');
  assert.equal(failure.diagnostic.cleanupSqlState, '08006');
  assert.equal(failure.diagnostic.commitOutcome, 'commit_acknowledged');
  assert.ok(statements.some(sql => sql.startsWith('INSERT')));
  assert.ok(statements.includes('COMMIT'));
  assert.equal(statements.includes('ROLLBACK'), false);
  assert.equal(diagnostic.includes('secret'), false);
  assert.equal(diagnostic.includes('postgresql://'), false);
});

test('bootstrap refuses an existing administrator and rolls back without inserting or updating', async () => {
  const statements: string[] = [];
  let clientReleased = false;
  let poolEnded = false;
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
          clientReleased = true;
        },
      };
    },
    async end() {
      poolEnded = true;
    },
  };
  const env = stagingEnvironment();
  env.TALENTTRACK_ENV = 'staging';

  await assert.rejects(
    bootstrapAdminAccount(env, () => pool),
    /An administrator account already exists/,
  );
  assert.deepEqual(statements, [
    'BEGIN',
    `SELECT user_id FROM talenttrack.app_users WHERE role = 'admin' FOR UPDATE`,
    'ROLLBACK',
  ]);
  assert.equal(statements.some(sql => /^\s*(INSERT|UPDATE)\b/i.test(sql)), false);
  assert.equal(clientReleased, true);
  assert.equal(poolEnded, true);
});
