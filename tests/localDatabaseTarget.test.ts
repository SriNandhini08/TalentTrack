import assert from 'node:assert/strict';
import test from 'node:test';
import { STAGING_DATABASE_TARGET } from '../src/server/stagingDatabaseTarget';
import { TALENTTRACK_DATABASE_TARGET } from '../src/server/talentTrackDatabaseTarget';
import { assertTalentTrackLocalDatabaseTarget } from '../src/server/localDatabaseTarget';

const validEnvironment: NodeJS.ProcessEnv = {
  NODE_ENV: 'development',
  TALENTTRACK_ENV: 'local',
  TALENTTRACK_LOCAL_DATABASE_URL: 'postgresql://local_role@127.0.0.1:5433/talenttrack_dev',
};

function assertRejected(url: string): void {
  assert.throws(
    () => assertTalentTrackLocalDatabaseTarget({
      ...validEnvironment,
      TALENTTRACK_LOCAL_DATABASE_URL: url,
    }),
    /no connection was opened/,
  );
}

test('accepts the exact local IPv4 target and loopback IPv6 target', () => {
  assert.doesNotThrow(() => assertTalentTrackLocalDatabaseTarget(validEnvironment));
  assert.doesNotThrow(() => assertTalentTrackLocalDatabaseTarget({
    ...validEnvironment,
    TALENTTRACK_LOCAL_DATABASE_URL: 'postgresql://local_role@[::1]:5433/talenttrack_dev',
  }));
});

test('rejects a missing local URL', () => {
  const environment = { ...validEnvironment };
  delete environment.TALENTTRACK_LOCAL_DATABASE_URL;
  assert.throws(
    () => assertTalentTrackLocalDatabaseTarget(environment),
    /TALENTTRACK_LOCAL_DATABASE_URL is missing/,
  );
});

test('rejects production and staging Neon URLs', () => {
  assertRejected(
    `postgresql://test_role@${TALENTTRACK_DATABASE_TARGET.hostname}/neondb`,
  );
  assertRejected(
    `postgresql://test_role@${STAGING_DATABASE_TARGET.hostname}/neondb`,
  );
});

test('rejects non-loopback hosts and nonliteral localhost names', () => {
  assertRejected('postgresql://local_role@localhost:5433/talenttrack_dev');
  assertRejected('postgresql://local_role@192.168.1.20:5433/talenttrack_dev');
});

test('rejects a wrong port, database, and the recovery-test database', () => {
  assertRejected('postgresql://local_role@127.0.0.1:5432/talenttrack_dev');
  assertRejected('postgresql://local_role@127.0.0.1:5433/postgres');
  assertRejected('postgresql://local_role@127.0.0.1:5433/talenttrack_recovery_test');
});

test('rejects query and fragment overrides', () => {
  assertRejected('postgresql://local_role@127.0.0.1:5433/talenttrack_dev?host=remote.example');
  assertRejected('postgresql://local_role@127.0.0.1:5433/talenttrack_dev#remote.example');
});

test('requires explicit development and local modes', () => {
  assert.throws(
    () => assertTalentTrackLocalDatabaseTarget({
      ...validEnvironment,
      NODE_ENV: 'production',
    }),
    /NODE_ENV must be development/,
  );
  assert.throws(
    () => assertTalentTrackLocalDatabaseTarget({
      ...validEnvironment,
      TALENTTRACK_ENV: 'development',
    }),
    /TALENTTRACK_ENV must be local/,
  );
});
