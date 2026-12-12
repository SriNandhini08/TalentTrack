import assert from 'node:assert/strict';
import test from 'node:test';
import { STAGING_DATABASE_TARGET } from '../src/server/stagingDatabaseTarget';
import {
  assertTalentTrackDatabaseTarget,
  TALENTTRACK_DATABASE_TARGET,
} from '../src/server/talentTrackDatabaseTarget';

const validEnvironment: NodeJS.ProcessEnv = {
  NODE_ENV: 'development',
  TALENTTRACK_ENV: 'development',
  TALENTTRACK_NEON_PROJECT_ID: TALENTTRACK_DATABASE_TARGET.projectId,
  NEON_PROJECT_ID: TALENTTRACK_DATABASE_TARGET.projectId,
  TALENTTRACK_NEON_BRANCH_ID: TALENTTRACK_DATABASE_TARGET.branchId,
  NEON_BRANCH_ID: TALENTTRACK_DATABASE_TARGET.branchId,
  TALENTTRACK_NEON_ENDPOINT_ID: TALENTTRACK_DATABASE_TARGET.endpointId,
  TALENTTRACK_NEON_REGION: TALENTTRACK_DATABASE_TARGET.region,
  PGDATABASE: TALENTTRACK_DATABASE_TARGET.databaseName,
  DATABASE_URL: `postgresql://test_role@${TALENTTRACK_DATABASE_TARGET.pooledHostname}/neondb?sslmode=require`,
  DATABASE_URL_UNPOOLED: `postgresql://test_role@${TALENTTRACK_DATABASE_TARGET.hostname}/neondb?sslmode=require`,
};

test('accepts the pinned TalentTrack project, branch, endpoint, region, database, and URLs', () => {
  assert.doesNotThrow(() => assertTalentTrackDatabaseTarget(validEnvironment));
});

test('rejects staging project identifiers', () => {
  assert.throws(
    () => assertTalentTrackDatabaseTarget({
      ...validEnvironment,
      TALENTTRACK_NEON_PROJECT_ID: STAGING_DATABASE_TARGET.projectId,
    }),
    /staging identifier/,
  );
});

test('rejects incorrect branch, endpoint, region, or database metadata', () => {
  const invalidEnvironments: NodeJS.ProcessEnv[] = [
    { ...validEnvironment, TALENTTRACK_NEON_BRANCH_ID: 'wrong-branch' },
    { ...validEnvironment, TALENTTRACK_NEON_ENDPOINT_ID: 'wrong-endpoint' },
    { ...validEnvironment, TALENTTRACK_NEON_REGION: 'wrong-region' },
    { ...validEnvironment, PGDATABASE: 'wrong-database' },
  ];

  for (const environment of invalidEnvironments) {
    assert.throws(() => assertTalentTrackDatabaseTarget(environment));
  }
});

test('rejects a missing database URL and missing project metadata', () => {
  const missingUrl = { ...validEnvironment };
  delete missingUrl.DATABASE_URL;
  const missingProject = { ...validEnvironment };
  delete missingProject.TALENTTRACK_NEON_PROJECT_ID;

  assert.throws(() => assertTalentTrackDatabaseTarget(missingUrl), /DATABASE_URL is missing/);
  assert.throws(
    () => assertTalentTrackDatabaseTarget(missingProject),
    /TALENTTRACK_NEON_PROJECT_ID is missing/,
  );
});

test('rejects process-level environment overrides', () => {
  const originalValues = new Map<string, string | undefined>();
  for (const [name, value] of Object.entries(validEnvironment)) {
    originalValues.set(name, process.env[name]);
    process.env[name] = value;
  }

  process.env.NEON_PROJECT_ID = STAGING_DATABASE_TARGET.projectId;
  try {
    assert.throws(
      () => assertTalentTrackDatabaseTarget(),
      /NEON_PROJECT_ID contains a staging identifier/,
    );
  } finally {
    for (const [name, value] of originalValues) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test('rejects an unexpected database hostname', () => {
  assert.throws(
    () => assertTalentTrackDatabaseTarget({
      ...validEnvironment,
      DATABASE_URL: 'postgresql://test_role@other-endpoint.neon.tech/neondb?sslmode=require',
    }),
    /pinned TalentTrack endpoint/,
  );
});

test('rejects local PostgreSQL URLs for the production target', () => {
  assert.throws(
    () => assertTalentTrackDatabaseTarget({
      ...validEnvironment,
      DATABASE_URL: 'postgresql://test_role@127.0.0.1:5433/talenttrack_dev',
    }),
    /pinned TalentTrack endpoint/,
  );
  assert.throws(
    () => assertTalentTrackDatabaseTarget({
      ...validEnvironment,
      DATABASE_URL_UNPOOLED: 'postgresql://test_role@[::1]:5433/talenttrack_dev',
    }),
    /pinned TalentTrack endpoint/,
  );
});
