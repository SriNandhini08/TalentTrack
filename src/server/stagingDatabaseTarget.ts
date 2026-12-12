export const STAGING_DATABASE_TARGET = Object.freeze({
  projectId: 'lucky-firefly-90857464',
  branchId: 'br-weathered-river-beegdntz',
  endpointId: 'ep-holy-darkness-befpfijs',
  region: 'aws-us-east-2',
  databaseName: 'neondb',
  hostname: 'ep-holy-darkness-befpfijs.c-9.us-east-2.aws.neon.tech',
  pooledHostname: 'ep-holy-darkness-befpfijs-pooler.c-9.us-east-2.aws.neon.tech',
});

function fail(reason: string): never {
  throw new Error(`Staging database target verification failed (${reason}); no connection was opened.`);
}

function parseStagingUrl(
  name: 'DATABASE_URL' | 'DATABASE_URL_UNPOOLED',
  value: string | undefined,
  allowedHostnames: readonly string[],
): URL {
  if (!value) return fail(`${name} is missing`);

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return fail(`${name} is not a valid PostgreSQL URL`);
  }

  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    return fail(`${name} has an unsupported protocol`);
  }
  if (!allowedHostnames.includes(url.hostname)) {
    return fail(`${name} does not use the pinned staging endpoint`);
  }
  if (url.port && url.port !== '5432') {
    return fail(`${name} uses an unexpected port`);
  }
  if (url.pathname !== `/${STAGING_DATABASE_TARGET.databaseName}`) {
    return fail(`${name} does not use the pinned staging database`);
  }
  if (!url.username) return fail(`${name} has no database role`);

  const sslMode = url.searchParams.get('sslmode');
  if (sslMode !== 'require' && sslMode !== 'verify-full') {
    return fail(`${name} must require TLS`);
  }

  return url;
}

export function assertStagingDatabaseTarget(env: NodeJS.ProcessEnv = process.env): void {
  if (env.TALENTTRACK_ENV !== 'staging') fail('staging mode is not explicitly selected');
  if (env.TALENTTRACK_NEON_PROJECT_ID !== STAGING_DATABASE_TARGET.projectId) {
    fail('project ID does not match staging');
  }
  if (env.TALENTTRACK_NEON_BRANCH_ID !== STAGING_DATABASE_TARGET.branchId) {
    fail('branch ID does not match staging');
  }
  if (env.TALENTTRACK_NEON_ENDPOINT_ID !== STAGING_DATABASE_TARGET.endpointId) {
    fail('endpoint ID does not match staging');
  }
  if (env.TALENTTRACK_NEON_REGION !== STAGING_DATABASE_TARGET.region) {
    fail('region does not match staging');
  }
  if (env.PGDATABASE !== STAGING_DATABASE_TARGET.databaseName) {
    fail('database name does not match staging');
  }

  const applicationUrl = parseStagingUrl(
    'DATABASE_URL',
    env.DATABASE_URL,
    [STAGING_DATABASE_TARGET.hostname, STAGING_DATABASE_TARGET.pooledHostname],
  );
  const unpooledUrl = parseStagingUrl(
    'DATABASE_URL_UNPOOLED',
    env.DATABASE_URL_UNPOOLED,
    [STAGING_DATABASE_TARGET.hostname],
  );
  if (applicationUrl.pathname !== unpooledUrl.pathname) {
    fail('application and direct URLs do not target the same staging database');
  }
}
