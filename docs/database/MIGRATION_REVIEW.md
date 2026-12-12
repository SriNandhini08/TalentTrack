# TalentTrack Initial Migration Review

**Migration:** `database/migrations/001_initial_talenttrack_schema.sql`  
**Design source:** `docs/database/NEON_SCHEMA_DESIGN.md`  
**Status:** Static review only. The migration has not been run, and Neon was not contacted.

## Scope and connection review

The migration implements the approved 12-table design in the `talenttrack` PostgreSQL schema. It adds no career catalogue, question bank, scoring key, migration ledger, policy, seed row, or extension. UUID primary keys are supplied by the application, as proposed by the design.

The existing `src/server/database.ts` creates a `pg` `Pool` using `process.env.DATABASE_URL`, has a 5-second connection timeout, and adjusts `sslmode=require` to `verify-full`. The migration is standalone SQL and does not change or use that pool. When implementation is approved, run it with an authorized **direct, non-pooled** migration connection rather than the app's pooled connection. This review did not read connection values, connect to the database, or inspect the remote schema.

The SQL is wrapped in one transaction. `CREATE SCHEMA IF NOT EXISTS` permits use of an already-existing schema; table and index creation is intentionally not `IF NOT EXISTS`. If an object name already exists, PostgreSQL will error and roll back this migration instead of silently accepting an unknown or mismatched definition. Reconcile any such conflict before applying. Do not treat this file as safe to run repeatedly; use an approved migration runner/history process when one is selected.

## Migration sections

1. **Schema setup:** Creates `talenttrack` if absent. No extension is installed.
2. **Identity and sessions:** Creates `app_users`, `student_profiles`, and `auth_sessions` for the one-admin/student account model, student display profile, hashed-password metadata, failed-login state, and revocable opaque sessions.
3. **Assignments and version manifest:** Creates `assessment_assignments` and `assessment_content_versions`. The latter stores version identifiers and an optional manifest digest, not duplicated questions or scoring assets.
4. **Attempts and module progress:** Creates `assessment_attempts` and `assessment_attempt_modules`. Attempts carry the optional assignment link, pinned content version, status, timestamps, and JSONB education-context snapshot.
5. **Responses and scores:** Creates `assessment_responses` and `assessment_dimension_scores`. The response checks allow stable string IDs for interest answers, numeric option indexes for skills/adaptability/soft-skills, and numeric personality Likert values from 0 through 5. The dimension code constraint lists the existing 27 feature identifiers.
6. **Results and recommendations:** Creates `assessment_results` and `career_recommendations` for a single result per attempt and up to five ranked immutable career snapshots. Career profiles are not copied into PostgreSQL.
7. **Administrator audit:** Creates `admin_audit_events` and indexes for actor/time and subject/time lookups.
8. **Commit:** Commits the schema changes atomically; any statement error before commit rolls back the transaction.

## Tables and relationships

| Table | Purpose and principal relationships |
|---|---|
| `app_users` | Student/admin identities and credentials. Self-FK `created_by_user_id` uses `ON DELETE SET NULL`; a partial unique index permits at most one admin. |
| `student_profiles` | One student profile per account (`user_id` is PK/FK); creator references an account. Role checks remain server-side. |
| `auth_sessions` | Session token digests and expiry/revocation state; account FK cascades on account deletion. |
| `assessment_assignments` | Admin-created student assignments and attempt limit; user FKs restrict deletion. Composite unique `(assignment_id, student_user_id)` is the target of the attempt ownership FK. |
| `assessment_content_versions` | Immutable version identifiers and optional SHA-256 manifest digest; referenced attempts prevent deleting a used version. |
| `assessment_attempts` | Student-owned attempt, optional assignment, pinned content version, lifecycle timestamps, and education-context JSONB. Composite assignment/student FK ensures a non-null assignment belongs to the same student. |
| `assessment_attempt_modules` | Five allowed module progress records per attempt; attempt deletion cascades to module rows. |
| `assessment_responses` | One response-state row per attempt/module/question; composite FK requires the matching module row. Answer shape is constrained by module and response state. |
| `assessment_dimension_scores` | At most one score row per attempt/feature, restricted to the canonical 27 feature codes; attempt deletion cascades. |
| `assessment_results` | One result row per attempt, with recommendation status and optional pathway JSONB; attempt deletion cascades. |
| `career_recommendations` | Up to five ranked recommendation snapshots per result; composite PK and result/career unique constraint prevent duplicate ranks/careers. Result deletion cascades. |
| `admin_audit_events` | Administrative action records; actor FK restricts account deletion and preserves audit references. |

## Important constraints and indexes

- **Assignment ownership and nullable self-starts:** `assessment_attempts.student_user_id` is `NOT NULL`. `assignment_id` may be `NULL`; when present, the composite `(assignment_id, student_user_id)` foreign key must match one assignment row. This represents self-starts without allowing an ownerless attempt.
- **Uniqueness:** normalized login ID, session-token digest, the one-admin partial index, assignment/student pair, content-version tuple, per-assignment attempt ordinal, per-student self-start ordinal, one result per attempt, and unique recommendation rank/career per result are protected.
- **Partial indexes:** the admin index covers `role = 'admin'`; attempt ordinal indexes separately cover assigned and self-started attempts.
- **Response integrity:** answered interest responses require both stable keys; answered personality responses require a Likert value and no option index/keys; answered skills/adaptability/soft-skills responses require a non-negative option index and no Likert value/keys. Unanswered and invalid rows contain no answer values. Valid values are retained rather than coerced.
- **Attempt integrity:** attempt ordinals are positive; allowed states and state/timestamp combinations are checked; submitted/scored timestamps must be chronological. Content and account references restrict destructive deletion.
- **Score integrity:** score values are null or within 0–100; counters are non-negative; feature codes must be one of the source's 27 existing codes.
- **JSON and time types:** report/pathway, recommendation-detail, audit-detail, and education-context payloads use `jsonb`. Instants use `timestamptz`; server-generated creation timestamps default to `CURRENT_TIMESTAMP` where appropriate.
- **Deletion behavior:** sessions and attempt-owned module/response/score/result/recommendation data cascade only through their parent relationship. Accounts, assignments, content versions, and audit actors have restrictive references where needed to protect history.
- **Indexes:** owner/status/time, assignment/student, assignment/admin, attempt/student/time, attempt/status/time, module/status/time, and audit actor/subject time indexes are included. The optional career-aggregate index is not created (see below).

## Differences from the design document

1. `assessment_dimension_scores.feature_code` is implemented as a `CHECK` listing the exact 27 current values in `ASSESSMENT_FEATURE_ORDER`; no feature catalogue table is added. The list must be deliberately updated in a future migration if the canonical feature schema changes.
2. The design marks `(career_id, created_at)` as conditional on authorized cross-student aggregate reporting. That access requirement is not established, so this migration omits the optional index.
3. UUID defaults are intentionally absent; the design calls for application-generated UUIDs and avoiding an extension requirement.
4. `created_at`-style timestamps use `CURRENT_TIMESTAMP` defaults where they represent row creation. `updated_at` has a default for initial insertion but still requires application maintenance on updates, as the design specifies.
5. Some invariants are not expressible as ordinary row-level constraints and remain application responsibilities: exactly five module rows and 27 score rows per attempt; role validation; student-profile presence for student accounts; assignment attempt-cap locking/counting; valid module question IDs/option IDs against the pinned source assets; lifecycle transition authorization; immutable submitted answers; and admin-only audit writes.
6. The migration does not add RLS policies, grants, a migration-history table, an initial administrator, or seed data. These were not part of the approved 12-table schema. Configure least-privilege runtime and migration roles, authorization, and any RLS policy separately in an approved implementation phase.

## Unresolved decisions and risks

- Confirm the target database/schema state before applying. The schema name was supplied by the project owner but was not queried; existing table-name conflicts will abort safely, not be reconciled automatically.
- The database enforces **at most** one admin, not that one exists. A separately approved, controlled bootstrap must create and verify the initial administrator.
- Foreign keys prove account existence, not `student`/`admin` roles. API handlers must validate active roles in the same transaction as enrollment, assignment, attempt, and audit writes.
- A `CHECK` cannot enforce exactly five module rows or exactly 27 score rows across rows. The write transaction and tests must verify those counts before finalizing.
- Concurrent assignment starts must lock the assignment row (or use an equivalent serializable mechanism) and count quota-consuming attempts inside that transaction. The schema indexes/unique constraints are final guards, not the quota algorithm.
- This migration validates response shape and numeric bounds, but the application must validate question identity and option membership against the attempt's pinned question-bank version.
- The schema has no trigger preventing edits to submitted/scored responses or updates/deletes of audit rows. Enforce immutability through application authorization and database privileges; the review does not grant privileges.
- Attempt self-starts are structurally supported, but whether to permit them and how their attempt numbers/quota work remain product decisions.
- Abandoned attempts consume an assignment slot and voided attempts do not, following the design's recommended policy; confirm that policy before application implementation.
- No migration runner was inspected or changed. Select a migration-history and deployment process before applying this file, use a direct Neon connection, and test the migration on an isolated branch before production.

## Static review outcome

Static inspection confirmed 12 `CREATE TABLE` statements, one schema creation, matching table-level primary/foreign-key definitions, the nullable composite assignment FK, the required partial unique indexes, the five module-code values, the 27 feature-code values, and no `DROP`, `TRUNCATE`, `DELETE`, `ALTER`, seed inserts, or database connection commands. No SQL parser or database was used, and the migration was not executed. This is a source review, not proof of compatibility with the current remote schema or permissions.
