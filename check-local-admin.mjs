import pg from "pg";

const client = new pg.Client({
  connectionString: process.env.TALENTTRACK_LOCAL_DATABASE_URL,
  ssl: false
});

try {
  await client.connect();

  const result = await client.query(
    "SELECT login_id, is_active, must_change_password FROM talenttrack.app_users WHERE role = $1",
    ["admin"]
  );

  console.table(result.rows);
} catch (error) {
  console.log("Check failed:", error.code || error.message);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}

