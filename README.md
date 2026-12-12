<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# TalentTrack

TalentTrack is a React/Vite assessment app served by an Express API.

## Run locally

**Prerequisites:** Node.js 22.21+ or 24.10+

1. Install dependencies:
   `npm install`
2. Configure `TALENTTRACK_LOCAL_DATABASE_URL` in `.env.development.local` for a pre-existing PostgreSQL database at `127.0.0.1` or `::1`, port `5433`, database `talenttrack_dev`.
3. Run the app:
   `npm run dev`

Local development runs on `127.0.0.1`, uses only `TALENTTRACK_LOCAL_DATABASE_URL`, and keeps assessment results in browser storage. The dev command loads only `.env.development.local`; it does not load `.env` or `.env.local`. The local target validator accepts only loopback IPs, port `5433`, and database `talenttrack_dev`, and startup fails if the dedicated URL is missing or invalid. Local development never falls back to either Neon URL. The database must be provisioned separately; the application does not create databases or run migrations. The production server requires a PostgreSQL connection and a `SESSION_SECRET` of at least 32 characters. Production authentication uses student/admin accounts, server-side sessions, and persisted assessment attempts.

Google administrator login requires `FIREBASE_ADMIN_ALLOWED_EMAILS` to contain exactly the two approved addresses in `.env.development.local`. Login requires a verified Firebase email and an existing active admin account explicitly linked to its Firebase UID. Login never creates or links accounts. Migration 005 is a separate manual local-database change and is not run by `npm run dev`; do not apply it until reviewed and approved. Migration 006 is a draft local recovery-audit migration and is not applied automatically.

The production start command loads `.env` and `.env.local`; keep those files private (they are gitignored). Apply `database/migrations/001_initial_talenttrack_schema.sql` through `database/migrations/004_allow_null_password_hash.sql` manually, in order, only after reviewing and approving them. Migration 003 adds session-bound recovery grants, versioned/idempotent answer saves with keyed payload fingerprints, processing retry state, diagnostic deduplication, and persisted module durations. Migration 004 allows a NULL password hash; accounts without a hash cannot sign in until their credentials are securely re-provisioned. Existing in-progress attempts with a NULL active session are not automatically assigned to a session; an administrator must authorize recovery before a student can resume. Keep `SESSION_SECRET` stable across application instances and deployments so retries of previously saved answer requests remain verifiable. The application never runs migrations automatically.

For local development, run `npm run bootstrap:local-admin` to create the first administrator. It loads only `.env.development.local`, validates the local PostgreSQL target, verifies that the PostgreSQL 18 Windows service owns port 5433, and prompts for the login ID and password without echoing the password. Do not use `npm run bootstrap:admin` locally: that command loads `.env` and `.env.local` and uses `DATABASE_URL`.

The target-only local administrator password recovery procedure is documented in [Local admin password recovery](docs/database/LOCAL_ADMIN_PASSWORD_RECOVERY.md). It requires a separately approved application of the draft `database/migrations/006_system_recovery_audit_events.sql`; neither the application nor the recovery command applies migrations. Do not run `npm run recover:local-admin-password` without explicit recovery authorization and the reviewed migration in the verified local database.

For the existing non-local `DATABASE_URL` bootstrap flow, provide `ADMIN_LOGIN_ID` and `ADMIN_INITIAL_PASSWORD` through a private environment file, then run `npm run bootstrap:admin`. The initial password must be at least 12 characters and is stored as an Argon2id hash. Remove those bootstrap variables after the account is created. The initial administrator is required to change the password on first sign-in.

For isolated staging, do not use `npm run bootstrap:admin`. Use the staging commands documented in [Staging database configuration](docs/database/STAGING_CONFIGURATION.md). `npm run staging:clear-password-hashes` is destructive: it removes password hashes for all staging accounts and revokes their active sessions while retaining account and assessment records.

Build the client with `npm run build`, then run the production server with `NODE_ENV=production` and the required environment variables. Production serves the built application and the Express API. Admin data remains unavailable until migration 002 has been applied, and the recovery/retry changes require migration 003; the app reports backend errors rather than displaying sample records.
