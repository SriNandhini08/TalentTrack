import assert from 'node:assert/strict';
import test from 'node:test';
import { STAGING_DATABASE_TARGET } from '../src/server/stagingDatabaseTarget';
import { TALENTTRACK_DATABASE_TARGET } from '../src/server/talentTrackDatabaseTarget';
import { resolveDatabaseConnectionString } from '../src/server/database';

const localUrl = 'postgresql://local_role@127.0.0.1:5433/talenttrack_dev';
const productionUrl =
  `postgresql://test_role@${TALENTTRACK_DATABASE_TARGET.pooledHostname}/neondb?sslmode=require`;
const productionUnpooledUrl =
  `postgresql://test_role@${TALENTTRACK_DATABASE_TARGET.hostname}/neondb?sslmode=require`;

const localEnvironment: NodeJS.ProcessEnv = {
  NODE_ENV: 'development',
  TALENTTRACK_ENV: 'local',
  TALENTTRACK_LOCAL_DATABASE_URL: localUrl,
  DATABASE_URL: productionUrl,
  DATABASE_URL_UNPOOLED: productionUnpooledUrl,
};

test('local development selects only TALENTTRACK_LOCAL_DATABASE_URL', () => {
  const selected = resolveDatabaseConnectionString(localEnvironment, ['node', 'devServer.ts']);
  const url = new URL(selected);
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.port, '5433');
  assert.equal(url.pathname, '/talenttrack_dev');
});

test('local development fails closed when its dedicated URL is missing', () => {
  const environment = { ...localEnvironment };
  delete environment.TALENTTRACK_LOCAL_DATABASE_URL;
  assert.throws(
    () => resolveDatabaseConnectionString(environment, ['node', 'devServer.ts']),
    /TALENTTRACK_LOCAL_DATABASE_URL is missing/,
  );
});

test('development mode cannot fall through to the production Neon target', () => {
  assert.throws(
    () => resolveDatabaseConnectionString({
      ...localEnvironment,
      TALENTTRACK_ENV: 'development',
      TALENTTRACK_LOCAL_DATABASE_URL: undefined,
    }, ['node', 'server.ts']),
    /must explicitly select the local database target/,
  );
});

test('production mode retains the pinned production target validation', () => {
  const environment: NodeJS.ProcessEnv = {
    NODE_ENV: 'production',
    TALENTTRACK_ENV: 'production',
    TALENTTRACK_NEON_PROJECT_ID: TALENTTRACK_DATABASE_TARGET.projectId,
    NEON_PROJECT_ID: TALENTTRACK_DATABASE_TARGET.projectId,
    TALENTTRACK_NEON_BRANCH_ID: TALENTTRACK_DATABASE_TARGET.branchId,
    NEON_BRANCH_ID: TALENTTRACK_DATABASE_TARGET.branchId,
    TALENTTRACK_NEON_ENDPOINT_ID: TALENTTRACK_DATABASE_TARGET.endpointId,
    TALENTTRACK_NEON_REGION: TALENTTRACK_DATABASE_TARGET.region,
    PGDATABASE: TALENTTRACK_DATABASE_TARGET.databaseName,
    DATABASE_URL: productionUrl,
    DATABASE_URL_UNPOOLED: productionUnpooledUrl,
  };
  const url = new URL(resolveDatabaseConnectionString(environment, ['node', 'server.ts']));
  assert.equal(url.hostname, TALENTTRACK_DATABASE_TARGET.pooledHostname);
  assert.equal(url.searchParams.get('sslmode'), 'verify-full');
});

test('staging launcher retains its independent staging target validation', () => {
  const stagingUrl =
    `postgresql://staging_role@${STAGING_DATABASE_TARGET.hostname}/neondb?sslmode=require`;
  const environment: NodeJS.ProcessEnv = {
    NODE_ENV: 'development',
    TALENTTRACK_ENV: 'staging',
    TALENTTRACK_NEON_PROJECT_ID: STAGING_DATABASE_TARGET.projectId,
    TALENTTRACK_NEON_BRANCH_ID: STAGING_DATABASE_TARGET.branchId,
    TALENTTRACK_NEON_ENDPOINT_ID: STAGING_DATABASE_TARGET.endpointId,
    TALENTTRACK_NEON_REGION: STAGING_DATABASE_TARGET.region,
    PGDATABASE: STAGING_DATABASE_TARGET.databaseName,
    DATABASE_URL: stagingUrl,
    DATABASE_URL_UNPOOLED: stagingUrl,
  };
  const url = new URL(resolveDatabaseConnectionString(
    environment,
    ['node', 'scripts/stagingDev.ts'],
  ));
  assert.equal(url.hostname, STAGING_DATABASE_TARGET.hostname);
});
