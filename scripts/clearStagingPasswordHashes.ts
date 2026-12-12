import { readFileSync } from 'node:fs';
import { Pool, PoolClient } from 'pg';
import { assertStagingDatabaseTarget } from '../src/server/stagingDatabaseTarget';

function getSqlState(error: unknown): string | undefined {
  if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }
  return undefined;
}

async function clearStagingPasswordHashes(): Promise<void> {
  process.env.TALENTTRACK_ENV = 'staging';
  assertStagingDatabaseTarget();

  const connectionString = process.env.DATABASE_URL_UNPOOLED;
  if (!connectionString) throw new Error('DATABASE_URL_UNPOOLED is required.');

  const migrationSql = readFileSync(
    new URL('../database/migrations/004_allow_null_password_hash.sql', import.meta.url),
    'utf8',
  );
  const pool = new Pool({ connectionString, connectionTimeoutMillis: 5000, max: 1 });
  let client: PoolClient | undefined;
  let transactionOpen = false;
  let commitAttempted = false;
  let rollbackError: unknown;

  try {
    client = await pool.connect();
    await client.query('BEGIN');
    transactionOpen = true;
    await client.query(migrationSql);

    const before = await client.query<{
      account_count: string;
      hashed_account_count: string;
    }>(
      `SELECT COUNT(*)::text AS account_count,
              COUNT(*) FILTER (WHERE password_hash IS NOT NULL)::text AS hashed_account_count
         FROM talenttrack.app_users`,
    );
    const accountCount = Number(before.rows[0]?.account_count);
    const hashedAccountCount = Number(before.rows[0]?.hashed_account_count);
    if (!Number.isSafeInteger(accountCount) || !Number.isSafeInteger(hashedAccountCount)) {
      throw new Error('Could not verify the staging account totals.');
    }

    const cleared = await client.query(
      `UPDATE talenttrack.app_users
          SET password_hash = NULL
        WHERE password_hash IS NOT NULL`,
    );
    if (cleared.rowCount !== hashedAccountCount) {
      throw new Error('The number of cleared hashes did not match the preflight total.');
    }

    const revoked = await client.query(
      `UPDATE talenttrack.auth_sessions
          SET revoked_at = CURRENT_TIMESTAMP
        WHERE revoked_at IS NULL
          AND user_id IN (
            SELECT user_id
              FROM talenttrack.app_users
             WHERE password_hash IS NULL
          )`,
    );
    const after = await client.query<{
      account_count: string;
      hashed_account_count: string;
      active_session_count: string;
    }>(
      `SELECT
         (SELECT COUNT(*)::text FROM talenttrack.app_users) AS account_count,
         (SELECT COUNT(*)::text FROM talenttrack.app_users WHERE password_hash IS NOT NULL)
           AS hashed_account_count,
         (SELECT COUNT(*)::text
            FROM talenttrack.auth_sessions s
            JOIN talenttrack.app_users u ON u.user_id = s.user_id
           WHERE u.password_hash IS NULL AND s.revoked_at IS NULL) AS active_session_count`,
    );

    if (
      Number(after.rows[0]?.account_count) !== accountCount
      || Number(after.rows[0]?.hashed_account_count) !== 0
      || Number(after.rows[0]?.active_session_count) !== 0
    ) {
      throw new Error('Staging verification failed after clearing hashes.');
    }

    commitAttempted = true;
    await client.query('COMMIT');
    transactionOpen = false;
    console.log(
      `Cleared password hashes for ${cleared.rowCount ?? 0} staging accounts; `
      + `revoked ${revoked.rowCount ?? 0} active sessions; retained ${accountCount} account rows.`,
    );
  } catch (error) {
    if (transactionOpen && client) {
      try {
        await client.query('ROLLBACK');
        transactionOpen = false;
      } catch (failure) {
        rollbackError = failure;
      }
    }

    console.error(
      commitAttempted
        ? 'Staging cleanup commit outcome is unknown; verify the target before retrying.'
        : 'Staging password-hash cleanup failed; the transaction was rolled back.',
    );
    const sqlState = getSqlState(error);
    if (sqlState) console.error(`SQLSTATE=${sqlState}`);
    if (error instanceof Error) {
      console.error(error.message.replace(/postgres(?:ql)?:\/\/\S+/gi, '[redacted connection URL]'));
    }
    if (rollbackError) {
      const rollbackSqlState = getSqlState(rollbackError);
      console.error(`Rollback failed${rollbackSqlState ? ` (SQLSTATE=${rollbackSqlState})` : ''}.`);
    }
    process.exitCode = 1;
  } finally {
    client?.release();
    await pool.end();
  }
}

await clearStagingPasswordHashes();
