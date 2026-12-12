const LOCAL_DATABASE_TARGET = Object.freeze({
  hostnames: new Set(['127.0.0.1', '::1']),
  port: '5433',
  databaseName: 'talenttrack_dev',
});

function fail(reason: string): never {
  throw new Error(`Local TalentTrack database target verification failed (${reason}); no connection was opened.`);
}

export function assertTalentTrackLocalDatabaseTarget(
  env: NodeJS.ProcessEnv = process.env,
): URL {
  if (env.NODE_ENV !== 'development') {
    fail('NODE_ENV must be development');
  }
  if (env.TALENTTRACK_ENV !== 'local') {
    fail('TALENTTRACK_ENV must be local');
  }

  const value = env.TALENTTRACK_LOCAL_DATABASE_URL;
  if (!value) fail('TALENTTRACK_LOCAL_DATABASE_URL is missing');

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return fail('TALENTTRACK_LOCAL_DATABASE_URL is not a valid PostgreSQL URL');
  }

  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    fail('TALENTTRACK_LOCAL_DATABASE_URL has an unsupported protocol');
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!LOCAL_DATABASE_TARGET.hostnames.has(hostname)) {
    fail('TALENTTRACK_LOCAL_DATABASE_URL must use a loopback IP address');
  }
  if (url.port !== LOCAL_DATABASE_TARGET.port) {
    fail('TALENTTRACK_LOCAL_DATABASE_URL must use port 5433');
  }
  if (url.pathname !== `/${LOCAL_DATABASE_TARGET.databaseName}`) {
    fail('TALENTTRACK_LOCAL_DATABASE_URL must use the talenttrack_dev database');
  }
  if (url.search || url.hash) {
    fail('TALENTTRACK_LOCAL_DATABASE_URL must not include query or fragment overrides');
  }
  if (!url.username) {
    fail('TALENTTRACK_LOCAL_DATABASE_URL must include a database role');
  }

  return url;
}
