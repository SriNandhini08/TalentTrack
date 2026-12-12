# Staging database configuration

The staging commands load only `.env.staging.local`; they do not load `.env` or `.env.local`.

- `npm run staging:verify` checks the configured target without opening a database connection.
- `npm run staging:dev` verifies the target before importing the application server. The server verifies again before constructing its PostgreSQL pool.
- `npm run staging:bootstrap-admin` loads only `.env.staging.local`, explicitly selects staging mode, and verifies the pinned target before constructing a database pool.
- `npm run staging:clear-password-hashes` verifies the same pinned target, applies migration 004, clears hashes for every staging account, and revokes active sessions in a transaction. It retains account and assessment records. All affected accounts are unable to sign in until credentials are re-provisioned; run this only when explicitly intended.

The verifier pins the staging project, branch, endpoint, region, and database name. `DATABASE_URL` may use the exact staging direct or pooled hostname; `DATABASE_URL_UNPOOLED` must use the exact direct hostname. Both must target the staging database with TLS. It emits no connection strings or credential values. A mismatch or missing value fails closed before connecting.

Supply staging connection values in the ignored `.env.staging.local` from the staging Neon console only. Do not copy values from `.env.local`; keep the file private. The verifier checks the configured target without printing connection strings or credential values.

The generic `start` and `bootstrap:admin` commands retain their existing environment loading. Do not use them as staging commands. The staging bootstrap requires `ADMIN_LOGIN_ID` and `ADMIN_INITIAL_PASSWORD` in the environment and never logs those values. It creates an administrator only if none exists; after hashes are cleared, it can restore the existing hashless administrator only when `ADMIN_LOGIN_ID` matches that account's existing login ID. It refuses to overwrite an administrator with a non-NULL hash.
