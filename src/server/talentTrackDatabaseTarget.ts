import { STAGING_DATABASE_TARGET } from './stagingDatabaseTarget';

export const TALENTTRACK_DATABASE_TARGET = Object.freeze({
  projectId: 'solitary-waterfall-88648936',
  branchId: 'br-odd-voice-binc8q2n',
  endpointId: 'ep-holy-union-bi1clcwq',
  region: 'aws-ap-southeast-1',
  databaseName: 'neondb',
  hostname: 'ep-holy-union-bi1clcwq.c-5.ap-southeast-1.aws.neon.tech',
  pooledHostname: 'ep-holy-union-bi1clcwq-pooler.c-5.ap-southeast-1.aws.neon.tech',
});

const STAGING_IDENTIFIERS = new Set<string>([
  STAGING_DATABASE_TARGET.projectId,
  STAGING_DATABASE_TARGET.branchId,
  STAGING_DATABASE_TARGET.endpointId,
  STAGING_DATABASE_TARGET.hostname,
  STAGING_DATABASE_TARGET.pooledHostname,
]);

function fail(reason: string): never {
  throw new Error(`TalentTrack database target verification failed (${reason}); no connection was opened.`);
}

function requireTargetValue(name: string, value: string | undefined, expected: string): void {
  if (!value) fail(`${name} is missing`);
  if (STAGING_IDENTIFIERS.has(value)) fail(`${name} contains a staging identifier`);
  if (value !== expected) fail(`${name} does not match the pinned TalentTrack target`);
}

function parseTargetUrl(
  name: 'DATABASE_URL' | 'DATABASE_URL_UNPOOLED',
  value: string | undefined,
  expectedHostname: string,
): URL {
  if (!value) return fail(`${name} is missing`);

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return fail(`${name} is not a valid PostgreSQL URL`);
  }

  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    fail(`${name} has an unsupported protocol`);
  }
  if (STAGING_IDENTIFIERS.has(url.hostname)) {
    fail(`${name} uses a staging endpoint`);
  }
  if (url.hostname !== expectedHostname) {
    fail(`${name} does not use the pinned TalentTrack endpoint`);
  }
  if (url.port && url.port !== '5432') {
    fail(`${name} uses an unexpected port`);
  }
  if (url.pathname !== `/${TALENTTRACK_DATABASE_TARGET.databaseName}`) {
    fail(`${name} does not use the pinned TalentTrack database`);
  }
  if (!url.username) fail(`${name} has no database role`);

  const sslMode = url.searchParams.get('sslmode');
  if (sslMode !== 'require' && sslMode !== 'verify-full') {
    fail(`${name} must require TLS`);
  }

  return url;
}

export function assertTalentTrackDatabaseTarget(env: NodeJS.ProcessEnv = process.env): void {
  if (env.NODE_ENV !== 'development' && env.NODE_ENV !== 'production') {
    fail('NODE_ENV must explicitly select development or production');
  }
  if (env.TALENTTRACK_ENV !== env.NODE_ENV) {
    fail('TALENTTRACK_ENV must match NODE_ENV');
  }

  requireTargetValue(
    'TALENTTRACK_NEON_PROJECT_ID',
    env.TALENTTRACK_NEON_PROJECT_ID,
    TALENTTRACK_DATABASE_TARGET.projectId,
  );
  requireTargetValue('NEON_PROJECT_ID', env.NEON_PROJECT_ID, TALENTTRACK_DATABASE_TARGET.projectId);
  requireTargetValue(
    'TALENTTRACK_NEON_BRANCH_ID',
    env.TALENTTRACK_NEON_BRANCH_ID,
    TALENTTRACK_DATABASE_TARGET.branchId,
  );
  requireTargetValue('NEON_BRANCH_ID', env.NEON_BRANCH_ID, TALENTTRACK_DATABASE_TARGET.branchId);
  requireTargetValue(
    'TALENTTRACK_NEON_ENDPOINT_ID',
    env.TALENTTRACK_NEON_ENDPOINT_ID,
    TALENTTRACK_DATABASE_TARGET.endpointId,
  );
  requireTargetValue(
    'TALENTTRACK_NEON_REGION',
    env.TALENTTRACK_NEON_REGION,
    TALENTTRACK_DATABASE_TARGET.region,
  );
  requireTargetValue('PGDATABASE', env.PGDATABASE, TALENTTRACK_DATABASE_TARGET.databaseName);

  const applicationUrl = parseTargetUrl(
    'DATABASE_URL',
    env.DATABASE_URL,
    TALENTTRACK_DATABASE_TARGET.pooledHostname,
  );
  const unpooledUrl = parseTargetUrl(
    'DATABASE_URL_UNPOOLED',
    env.DATABASE_URL_UNPOOLED,
    TALENTTRACK_DATABASE_TARGET.hostname,
  );
  if (applicationUrl.pathname !== unpooledUrl.pathname) {
    fail('application and direct URLs do not target the same TalentTrack database');
  }
  if (applicationUrl.username !== unpooledUrl.username) {
    fail('application and direct URLs do not use the same database role');
  }
}
