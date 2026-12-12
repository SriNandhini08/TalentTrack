import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertStagingDatabaseTarget,
  STAGING_DATABASE_TARGET,
} from '../src/server/stagingDatabaseTarget';

const stagingUrl = 'postgresql://test_role@ep-holy-darkness-befpfijs.c-9.us-east-2.aws.neon.tech/neondb?sslmode=require';
const validEnvironment: NodeJS.ProcessEnv = {
  TALENTTRACK_ENV: 'staging',
  TALENTTRACK_NEON_PROJECT_ID: STAGING_DATABASE_TARGET.projectId,
  TALENTTRACK_NEON_BRANCH_ID: STAGING_DATABASE_TARGET.branchId,
  TALENTTRACK_NEON_ENDPOINT_ID: STAGING_DATABASE_TARGET.endpointId,
  TALENTTRACK_NEON_REGION: STAGING_DATABASE_TARGET.region,
  PGDATABASE: STAGING_DATABASE_TARGET.databaseName,
  DATABASE_URL: stagingUrl,
  DATABASE_URL_UNPOOLED: stagingUrl,
};

test('accepts only the pinned staging project, branch, endpoint, region, and database', () => {
  assert.doesNotThrow(() => assertStagingDatabaseTarget(validEnvironment));
});

test('allows the exact staging pooler host for application traffic while requiring the direct host for unpooled traffic', () => {
  assert.doesNotThrow(() => assertStagingDatabaseTarget({
    ...validEnvironment,
   DATABASE_URL: 'postgresql://test_role@ep-holy-darkness-befpfijs-pooler.c-9.us-east-2.aws.neon.tech/neondb?sslmode=require',
  }));
});

test('fails closed for missing URLs, wrong target metadata, or another endpoint', () => {
  const invalidEnvironments: NodeJS.ProcessEnv[] = [
    { ...validEnvironment, DATABASE_URL: '' },
    { ...validEnvironment, TALENTTRACK_NEON_PROJECT_ID: 'not-staging' },
    { ...validEnvironment, TALENTTRACK_NEON_BRANCH_ID: 'not-staging' },
    { ...validEnvironment, TALENTTRACK_NEON_ENDPOINT_ID: 'not-staging' },
    { ...validEnvironment, TALENTTRACK_NEON_REGION: 'not-staging' },
    { ...validEnvironment, PGDATABASE: 'not-staging' },
    {
      ...validEnvironment,
      DATABASE_URL: 'postgresql://user:secret@other-endpoint.neon.tech/neondb?sslmode=require',
    },
    {
      ...validEnvironment,
      DATABASE_URL: 'postgresql://user:secret@ep-holy-darkness-befpfijs.c-9.us-east-2.aws.neon.tech/otherdb?sslmode=require',
    },
    {
      ...validEnvironment,
      DATABASE_URL_UNPOOLED: 'postgresql://user:secret@ep-holy-darkness-befpfijs-pooler.c-9.us-east-2.aws.neon.tech/neondb?sslmode=require',
    },
    {
      ...validEnvironment,
      DATABASE_URL: 'postgresql://test_role@127.0.0.1:5433/talenttrack_dev',
    },
  ];

  for (const environment of invalidEnvironments) {
    assert.throws(
      () => assertStagingDatabaseTarget(environment),
      (error: unknown) => error instanceof Error
        && !error.message.includes('secret')
        && error.message.includes('no connection was opened'),
    );
  }
});

test('fails closed unless staging mode is explicitly selected', () => {
  assert.throws(
    () => assertStagingDatabaseTarget({ ...validEnvironment, TALENTTRACK_ENV: 'production' }),
    /staging mode is not explicitly selected/,
  );
});
