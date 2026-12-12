import { Pool } from 'pg';
import { recordDiagnosticEvent } from './diagnostics';
import { assertTalentTrackLocalDatabaseTarget } from './localDatabaseTarget';
import { assertStagingDatabaseTarget } from './stagingDatabaseTarget';
import { assertTalentTrackDatabaseTarget } from './talentTrackDatabaseTarget';

function getRemoteDatabaseUrl(env: NodeJS.ProcessEnv): string {
  const configuredUrl = env.DATABASE_URL;
  if (!configuredUrl) {
    throw new Error('DATABASE_URL is required for the selected Neon database target.');
  }

  const databaseUrl = new URL(configuredUrl);
  if (databaseUrl.searchParams.get('sslmode') === 'require') {
    databaseUrl.searchParams.set('sslmode', 'verify-full');
  }
  return databaseUrl.toString();
}

export function resolveDatabaseConnectionString(
  env: NodeJS.ProcessEnv = process.env,
  args: readonly string[] = process.argv,
): string {
  const isStagingDevelopmentLauncher = args.some((argument) =>
    /(?:^|[\\/])stagingDev\.ts$/.test(argument),
  );

  if (isStagingDevelopmentLauncher
    || (env.TALENTTRACK_ENV === 'staging' && env.NODE_ENV !== 'development')) {
    assertStagingDatabaseTarget(env);
    return getRemoteDatabaseUrl(env);
  }

  if (env.TALENTTRACK_ENV === 'local' || env.NODE_ENV === 'development') {
    if (env.TALENTTRACK_ENV !== 'local' || env.NODE_ENV !== 'development') {
      throw new Error('Development startup must explicitly select the local database target.');
    }
    return assertTalentTrackLocalDatabaseTarget(env).toString();
  }

  assertTalentTrackDatabaseTarget(env);
  return getRemoteDatabaseUrl(env);
}

export function createDatabasePool(): Pool {
  const pool = new Pool({
    connectionString: resolveDatabaseConnectionString(),
    connectionTimeoutMillis: 5_000,
  });
  pool.on('error', () => {
    console.error('Unexpected PostgreSQL pool error.');
    void recordDiagnosticEvent(pool, {
      service: 'database',
      category: 'Database',
      severity: 'critical',
      errorCode: 'database_connection_failure',
      safeMessage: 'The database connection pool reported a failure.',
    });
  });

  return pool;
}
