# TalentTrack Neon PostgreSQL Schema Design

**Status:** Read-only design proposal; no database objects or application code were changed.  
**Target schema:** `talenttrack` (name supplied in the request; not independently inspected).  
**Scope:** Existing React/Vite + Express application, with the requested future custom Student ID/password login and a single administrator.

## 1. Executive summary

The current application has no student authentication, enrollment workflow, assignment API, or durable assessment persistence. Its development session is local-only; assessment scoring and career matching run in the Express process; the browser stores the completed result in `localStorage`. The current PostgreSQL integration only runs `SELECT 1` for `GET /api/health/database`.

The proposed relational model adds accounts and sessions, student enrollment profiles, optional admin-created assignments, versioned assessment attempts, module progress and responses, normalized dimension scores, result/report metadata, recommendation snapshots, and an administrator audit trail. It is designed to preserve the existing scoring and career-matching code rather than reimplementing either in SQL.

Questions, scoring-key content, dimension definitions, and the 60 career profiles currently have source-controlled implementations. The design therefore stores immutable version identifiers and report snapshots, but does **not** create parallel editable copies of those catalogues by default. If they are later moved into PostgreSQL, the database must become their single canonical source and the application must stop maintaining a second copy.

## 2. Audit findings: current application

| Area | Verified current behavior |
|---|---|
| Server and database | Express serves the Vite app. `server.ts` creates a PostgreSQL pool; the database health route performs `SELECT 1`. No assessment route reads or writes PostgreSQL. |
| Authentication | `App.tsx` creates a hard-coded local developer session, with a random attempt UUID. Production startup/access is blocked while authentication is disabled. No Student ID/password login, account table, session API, or access-control middleware was found. |
| Admin | The `/admin-dashboard` route is a local development view of the current browser session/result. Its UI explicitly says it is not an authenticated admin console. There is no admin account or admin API. |
| Enrollment and assignments | No student roster, enrollment endpoint, cohort model, or assessment-assignment workflow was found. |
| Assessment modules | Five modules are represented in TypeScript: `interest`, `skills`, `personality`, `adaptability`, and `soft-skills`. `UserSession.answers` keeps their answer arrays in frontend memory. |
| Questions and scoring key | Questions are loaded from `data/questions.csv`; the versioned scoring key is loaded from `data/scoring-key-v2.json`. These are source assets, not database records. The API returns questions but does not expose the scoring key. |
| Scoring | `POST /api/predict` validates the supplied answers and runs `scoreAssessmentAnswers` in memory. Its output includes the 27 feature scores, answer-quality counts, RIASEC totals, and version/status metadata. The existing calculations need not be moved into SQL. |
| Recommendations | The API calls the existing deterministic 60-profile career matcher in `src/lib/careerRecommendations.ts` and returns up to five recommendation objects, including scores, explanations, drivers, gaps, and profile metadata. Career profiles are defined in source, not loaded from a career table. |
| Education context | The browser stores education context separately in `localStorage`; it is passed with the assessment request and used by existing pathway logic. A snapshot belongs to the attempt/result, not the student's permanent identity. |
| Results and reports | `Processing.tsx` combines API output with in-memory answers and saves the result JSON to browser `localStorage`. Results and the report page render from that object. The report's Print action uses `window.print()`; no server-side PDF or report-file store was found. |

### Relevant source files

- [server.ts](../../server.ts) — development-only server setup, static question/scoring-key loading, and database pool.
- [apiRoutes.ts](../../src/server/apiRoutes.ts) — current health, question, database-health, and prediction endpoints.
- [database.ts](../../src/server/database.ts) — PostgreSQL pool creation from `DATABASE_URL`.
- [App.tsx](../../src/App.tsx) — local development session, route handling, and local-only admin dashboard.
- [types.ts](../../src/types.ts) — answer, attempt, score, recommendation, and result data contracts.
- [Assessment.tsx](../../src/pages/Assessment.tsx) and [Processing.tsx](../../src/pages/Processing.tsx) — current answer collection and scoring/report preparation flow.
- [apiService.ts](../../src/services/apiService.ts) — same-origin API calls and browser `localStorage` result persistence.
- [assessmentScoring.ts](../../src/lib/assessmentScoring.ts) — scoring calculations and score/count outputs.
- [careerProfiles.ts](../../src/lib/careerProfiles.ts) and [careerRecommendations.ts](../../src/lib/careerRecommendations.ts) — source catalogue and existing recommendation engine.
- [Report.tsx](../../src/pages/Report.tsx) and [reportData.ts](../../src/lib/reportData.ts) — client-side report rendering and derived RIASEC report data.
- [educationContext.ts](../../src/lib/educationContext.ts) — validation and browser persistence for the optional education context.

## 3. Persistent data inventory and source-of-truth boundaries

| Data | Current location/behavior | Proposed persistence |
|---|---|---|
| Account role, Student ID/login identifier, password verifier, account status | Not implemented | `app_users`; student-specific profile in `student_profiles`. |
| Authenticated login sessions | Not implemented | `auth_sessions`; store only a digest of a random session token. |
| Student enrollment/display information | No roster; only a local display name | `student_profiles`, created/managed by the administrator. |
| Assessment assignment and due/attempt policy | Not implemented | `assessment_assignments` when assignments are in scope. |
| Assessment answers | Frontend memory until processing; not saved by `/api/predict` | `assessment_responses`, linked to an authorized `assessment_attempts` row. |
| Attempt state, assessment module progress, education context | In-memory session and browser storage; context is separately in `localStorage` | `assessment_attempts`, `assessment_attempt_modules`, and an attempt-time JSONB context snapshot. |
| Assessment content/scoring/engine versions | Question-bank and scoring-key versions are in code/results | `assessment_content_versions` metadata; immutable assets remain source-controlled unless the source-of-truth decision changes. |
| Dimension scores and RIASEC raw contributions | Computed by the scoring function and included in the result payload | `assessment_dimension_scores`, one row per feature, with null for unavailable scores and answer-quality counts. |
| Career recommendation result | Computed from static career profiles in the API | `career_recommendations` stores the top-five result snapshots, not a second editable career catalogue. |
| Summary/report metadata and pathway recommendations | Included in browser result object | `assessment_results`; preserve pathway output as a versioned JSONB snapshot if it remains part of the report contract. |
| PDF or generated report file | Browser print only; no server file exists | No file table/storage is needed unless durable downloadable files become a requirement. |
| Avatar and UI state | Browser `localStorage` | Keep client-side unless the product requires cross-device preferences. |

## 4. Proposed relational model

All tables below are proposed under the `talenttrack` schema. Use application-generated UUIDs so the design does not require installing a PostgreSQL extension. Use `timestamptz` for instants, store UTC, and use parameterized SQL.

### 4.1 `talenttrack.app_users`

One authentication/account row for each student or the single administrator. A student's Student ID is the login identifier; do not keep a second copy of the same ID in their profile.

| Column | Type | Constraints / purpose |
|---|---|---|
| `user_id` | `uuid` | Primary key; generated by the application. |
| `login_id` | `text` | Required canonical/display identifier (Student ID for students). |
| `login_id_normalized` | `text` | Required normalized value; unique index for case/whitespace-insensitive login lookup. |
| `password_hash` | `text` | Nullable encoded password hash; NULL disables password sign-in until credentials are securely re-provisioned. When set, store an Argon2id verifier, never a password or reversible encryption. |
| `role` | `text` | Required `CHECK IN ('student','admin')`. |
| `account_status` | `text` | Required `CHECK IN ('active','disabled','locked')`; default `active`. `locked` is an administrative hold; temporary login lockout is represented by `locked_until`. |
| `failed_login_count` | `integer` | Required, non-negative; counts failures in the current account lockout window. |
| `failed_login_window_started_at` | `timestamptz` | Nullable start of that bounded failure window. |
| `locked_until` | `timestamptz` | Nullable temporary account lockout end time. |
| `must_change_password` | `boolean` | Required; default `false`; set for administrator-assisted temporary password resets. |
| `password_changed_at` | `timestamptz` | Required; update after a successful password change/reset. |
| `created_by_user_id` | `uuid` | Nullable self-reference to `app_users.user_id`; set for admin-enrolled accounts. |
| `created_at`, `updated_at` | `timestamptz` | Required; `updated_at` maintained by application. |

**Keys, constraints, and indexes:** PK `user_id`; unique `login_id_normalized`; FK `created_by_user_id → app_users.user_id` (`ON DELETE SET NULL`); checks on role/status and `failed_login_count >= 0`; unique partial index on `role WHERE role = 'admin'` permits at most one admin row. A controlled, one-time bootstrap operation creates the required admin only when none exists; the unique index is the final race-safe guard. There is no public admin signup or role-change endpoint. Do not hard-delete accounts referenced by assessment history; disable them instead.

### 4.2 `talenttrack.student_profiles`

Student-only enrollment and display data; separate from credentials to keep account identity and student profile concerns distinct.

| Column | Type | Constraints / purpose |
|---|---|---|
| `user_id` | `uuid` | Primary key and FK to `app_users.user_id`; one profile per student account. |
| `given_name`, `family_name` | `text` | Required student display identity. |
| `preferred_name` | `text` | Optional. |
| `enrollment_status` | `text` | Required `CHECK IN ('enrolled','inactive','completed')`; default `enrolled`. |
| `enrolled_at` | `timestamptz` | Required enrollment timestamp. |
| `created_by_admin_user_id` | `uuid` | Required FK to `app_users.user_id`; application must verify the actor has role `admin`. |
| `created_at`, `updated_at` | `timestamptz` | Required. |

**Keys, constraints, and indexes:** PK/FK `user_id → app_users.user_id` (`ON DELETE RESTRICT`); FK `created_by_admin_user_id → app_users.user_id` (`ON DELETE RESTRICT`). The enrollment handler must verify that the profile owner has role `student`, and that `created_by_admin_user_id` identifies the authenticated, active `admin`; the account rows should be checked in the same transaction as profile creation. Foreign keys prove only that those account rows exist, not that they have the required roles. Do not add a separate cohort/organization table until the enrollment and reporting requirements are known.

### 4.3 `talenttrack.auth_sessions`

Opaque server-managed login sessions for the custom authentication flow.

| Column | Type | Constraints / purpose |
|---|---|---|
| `session_id` | `uuid` | Primary key. |
| `user_id` | `uuid` | Required FK to `app_users.user_id`. |
| `token_digest` | `bytea` | Required unique cryptographic digest of a high-entropy random cookie token; never store the raw token. |
| `created_at`, `expires_at` | `timestamptz` | Required; check `expires_at > created_at`. |
| `last_seen_at` | `timestamptz` | Nullable; update according to a bounded activity policy. |
| `revoked_at` | `timestamptz` | Nullable; set on logout, password reset, account disable, or suspected compromise. |

**Keys, constraints, and indexes:** PK `session_id`; unique index on `token_digest`; FK `user_id → app_users.user_id` (`ON DELETE CASCADE`); index `(user_id, expires_at)` for revocation/cleanup. Delete expired/revoked sessions under a documented retention policy.

### 4.4 `talenttrack.assessment_assignments`

An administrator-created assignment of the assessment to a student. This is a proposed feature; no assignment model exists in current code.

| Column | Type | Constraints / purpose |
|---|---|---|
| `assignment_id` | `uuid` | Primary key. |
| `student_user_id` | `uuid` | Required FK to the student account. |
| `assigned_by_admin_user_id` | `uuid` | Required FK to the assigning account; API must enforce administrator role. |
| `status` | `text` | Required `CHECK IN ('open','cancelled','closed')`; progress/completion is derived from attempts. |
| `assigned_at` | `timestamptz` | Required. |
| `due_at` | `timestamptz` | Optional. |
| `attempts_allowed` | `smallint` | Required, positive; default 1 only if the product approves a one-attempt policy. |
| `created_at` | `timestamptz` | Required. |

**Keys, constraints, and indexes:** PK `assignment_id`; unique `(assignment_id, student_user_id)` to support the composite attempt FK that prevents an attempt being attached to another student's assignment; FKs to the student and assigning account rows; indexes `(student_user_id, status, due_at)` and `(assigned_by_admin_user_id, assigned_at DESC)`. Before insert, the server must verify that the target account is an active student and the authenticated assigner is an active admin. The FKs alone do not enforce either role. Apply the same server-side role check when reading or changing an assignment.

**Concurrency-safe attempt limit:** Create an assigned attempt in a database transaction that first locks the assignment row (`SELECT ... FOR UPDATE` or an equivalent per-assignment advisory lock), then rechecks ownership, open status, due date, and the number of attempts that consume quota. Recommended quota rule: count `in_progress`, `submitted`, `scored`, and `abandoned`; exclude `voided`. If the cap is not reached, allocate the next attempt number, insert the attempt and its five module-progress rows, then commit. The assignment-row lock serializes concurrent starts for that assignment; unique `(assignment_id, attempt_number)` is a final integrity guard, not a substitute for the lock. A serializable transaction with bounded retry is an alternative. The policy for abandoned attempts is a product decision; this recommendation makes them consume a slot.

### 4.5 `talenttrack.assessment_content_versions`

Immutable version manifest metadata, not copies of question text or answer-key contents.

| Column | Type | Constraints / purpose |
|---|---|---|
| `content_version_id` | `uuid` | Primary key. |
| `question_bank_version` | `text` | Required; corresponds to the version identifier used by the current question bank. |
| `scoring_key_version` | `text` | Required; corresponds to the current scoring-key version. |
| `feature_schema_version` | `text` | Required; identifies the fixed 27-dimension vector schema. |
| `submission_schema_version` | `text` | Required; identifies the validated response contract. |
| `engine_version` | `text` | Required build/release identifier for reproducibility. |
| `scoring_key_status` | `text` | Required `CHECK IN ('draft','provisional','approved')`; this is metadata, not an instruction to change the current scoring rules. |
| `manifest_sha256` | `char(64)` | Optional SHA-256 digest of the immutable source assets/build manifest. |
| `created_at`, `published_at` | `timestamptz` | Required creation time; publication time nullable until approved/published. |

**Keys, constraints, and indexes:** PK `content_version_id`; unique combination of question-bank, scoring-key, feature-schema, submission-schema, and engine version; check digest format when present. Keep the corresponding assets in version control and verify their manifest when deploying. The application currently reports question-bank/scoring-key versions but does not define a stable engine release identifier; that needs a decision.

### 4.6 `talenttrack.assessment_attempts`

One full five-module sitting by a student. An attempt can be assigned or self-started, if that product path is approved.

| Column | Type | Constraints / purpose |
|---|---|---|
| `attempt_id` | `uuid` | Primary key; aligns with the current client-generated assessment-attempt UUID contract. |
| `student_user_id` | `uuid` | Required FK to `app_users.user_id`. |
| `assignment_id` | `uuid` | Nullable FK; null for an explicitly allowed self-started attempt. |
| `attempt_number` | `smallint` | Required positive ordinal within its assignment or self-started series. |
| `content_version_id` | `uuid` | Required FK to `assessment_content_versions.content_version_id`. |
| `status` | `text` | Required `CHECK IN ('in_progress','submitted','scored','abandoned','voided')`. |
| `education_context` | `jsonb` | Nullable validated snapshot for the existing optional stage/subjects/vocational context. |
| `started_at`, `submitted_at`, `scored_at` | `timestamptz` | Required start; later timestamps nullable until each transition. |
| `created_at`, `updated_at` | `timestamptz` | Required. |

**Keys, constraints, and indexes:** PK `attempt_id`; `student_user_id` is always `NOT NULL` and FK-references `app_users.user_id`; `content_version_id` is `NOT NULL` and FK-references `assessment_content_versions.content_version_id`. `assignment_id` is nullable. When it is non-NULL, composite `(assignment_id, student_user_id)` references the assignment's unique `(assignment_id, student_user_id)` pair, proving that it belongs to this student. No rule permits or requires `student_user_id` to be null. Use `UNIQUE (assignment_id, attempt_number) WHERE assignment_id IS NOT NULL` for assigned attempts plus `UNIQUE (student_user_id, attempt_number) WHERE assignment_id IS NULL` for self-started attempts. Check status/timestamp consistency: `submitted` and `scored` require `submitted_at`; `in_progress` and `abandoned` require it to be NULL; `voided` may have it depending on whether it was voided before or after submission. `scored` requires non-NULL `scored_at`; every other status requires it to be NULL. Require timestamps to be chronological. Index `(student_user_id, started_at DESC)` and `(status, updated_at)` for history and administrative queues. Server-side validation must verify that the attempt owner is an active student; the FK does not enforce role. Enforce `attempts_allowed` using the locking procedure above.

#### Attempt lifecycle and immutability

- **Creation/resume:** New attempts start as `in_progress`. Only the authenticated owning student may resume an `in_progress` attempt, and only while its assignment/account remains valid. Resume restores the same pinned content version, module states, and persisted responses. Leaving the browser does not itself abandon the attempt.
- **Submission:** A valid final submission changes `in_progress → submitted`. The submitted response set is immutable. If scoring fails, a retry may recompute from those same stored responses and pinned versions; it may not replace the answers.
- **Scoring:** Successful scoring changes `submitted → scored` in the same transaction that writes the 27 dimension rows, one result row, and its ranked career snapshots. The transaction locks the attempt row. Any failure rolls back the score/result writes and leaves the attempt `submitted` for a safe retry.
- **Abandonment:** An explicit abandon action or the approved expiry policy may change `in_progress → abandoned`. This is terminal; resuming requires a new attempt and is subject to the assignment cap. Abandoned attempts consume a slot under the recommended quota rule above.
- **Voiding:** An authorized administrator may void an unscored `in_progress` or `submitted` attempt with an audit event and recorded reason in the event details. `voided` is terminal and does not consume an assignment slot under the recommended quota rule.
- **Terminal states:** `scored`, `abandoned`, and `voided` cannot be edited or rescored in place. A later assessment uses a new attempt. If policy requires recalculating a scored result under a different engine, create a separately approved versioned-result design before implementation; this 12-table proposal does not add result revisions.
- **Idempotent submission:** Serialize finalization by locking the attempt. If it is already `scored`, return the persisted result without writing again. If it is `submitted`, retry scoring against the pinned versions and persist only if no result exists. A conflicting second payload for a submitted/scored attempt is rejected; it never overwrites the original snapshot. The unique `assessment_results.attempt_id` and unique score/recommendation keys provide additional duplicate protection.

### 4.7 `talenttrack.assessment_attempt_modules`

One progress record for each of the five modules per attempt. This enables durable resume/status tracking without storing a second copy of answers.

| Column | Type | Constraints / purpose |
|---|---|---|
| `attempt_id` | `uuid` | Required FK to `assessment_attempts.attempt_id`. |
| `module_code` | `text` | Required `CHECK IN ('interest','skills','personality','adaptability','soft-skills')`. |
| `status` | `text` | Required `CHECK IN ('not_started','in_progress','completed')`. |
| `started_at`, `completed_at` | `timestamptz` | Nullable timestamps for progress transitions. |
| `updated_at` | `timestamptz` | Required. |

**Keys, constraints, and indexes:** Composite PK `(attempt_id, module_code)`; index `(module_code, status, updated_at)`. Create exactly five progress rows when creating an attempt; completion/submit validation must still use the versioned question bank and existing validation logic.

### 4.8 `talenttrack.assessment_responses`

One row per question in an attempt. The shape below maps the existing typed answer payloads; it is not a new client answer format:

- The active `POST /api/predict` payload uses `AssessmentAnswers`. `interest` contains `RiasecAnswer[]` entries with stable string `questionId` and `optionId`. `skills`, `personality`, `adaptability`, and `soft-skills` are numeric arrays aligned by question order. The assessment UI transforms personality option index `i` to the numeric Likert value `5 - i` before sending it; the scorer accepts values 1–5 and also treats numeric `0` as its existing special first-option representation.
- `AssessmentResponseRecord` / `VersionedAssessmentSubmission` is a separate typed contract containing `testId`, numeric `questionId`, and `optionIndex`; it is not the active `/api/predict` request shape. If this contract is used, a server adapter resolves interest indexes to the pinned bank's stable question/option keys and applies the existing personality index-to-Likert mapping. The persisted representation is therefore semantically reversible against that immutable version; the server must not treat a personality Likert value as an ordinary option index.
- `question_id` is the source question number resolved using the attempt's pinned question-bank version. For interest, keep the exact stable `questionId` and `optionId` in `question_key` and `option_key`. For `skills`, `adaptability`, and `soft-skills`, keep the exact submitted numeric option index in `selected_option_index`. For `personality`, keep the exact submitted numeric value in `selected_likert_value`; do not reinterpret a reverse-coded Likert value as an option index.
- For an unanswered item, persist a row with `response_state = 'unanswered'` and all answer-value columns NULL in a finalized response snapshot. While an attempt is in progress, an absent row means no response has been persisted yet. For an invalid input that the existing scorer counts, persist only `response_state = 'invalid'` and NULL answer-value columns; do not store the malformed raw value. A valid answer must always retain its exact existing stable IDs, option index, or Likert value.

Do not store raw passwords, free-form secrets, or arbitrary request bodies here.

| Column | Type | Constraints / purpose |
|---|---|---|
| `attempt_id` | `uuid` | Required. |
| `module_code` | `text` | Required; same five-value check as module progress. |
| `question_id` | `integer` | Required positive ID, interpreted together with module and content version. |
| `response_state` | `text` | Required `CHECK IN ('answered','unanswered','invalid')`; preserves the scorer's response-state counts without retaining malformed submitted values. |
| `selected_option_index` | `smallint` | Nullable; exact submitted option index for `skills`, `adaptability`, and `soft-skills`; non-negative. |
| `selected_likert_value` | `smallint` | Nullable; exact submitted numeric personality value, including the scorer's accepted `0` representation; valid range `0..5`. |
| `question_key`, `option_key` | `text` | Nullable stable string identifiers for interest/RIASEC answers; preserve the active API values and validate against the matching versioned asset. |
| `answered_at`, `updated_at` | `timestamptz` | `answered_at` required only for an answered row; `updated_at` required. |

**Keys, constraints, and indexes:** Composite PK `(attempt_id, module_code, question_id)`; composite FK `(attempt_id, module_code) → assessment_attempt_modules(attempt_id, module_code)` (`ON DELETE CASCADE`); check that answer-state and answer-value nullability agree, with `answered_at` required for `answered` and NULL for `unanswered`/`invalid`. For `answered`, require exactly the representation appropriate to the module: both stable keys for `interest` and no numeric answer column; `selected_likert_value` for `personality` and no keys/option index; `selected_option_index` for `skills`, `adaptability`, or `soft-skills` and no keys/Likert value. For `unanswered`/`invalid`, require all answer-value columns to be NULL. Index `(attempt_id, module_code)` is covered by the PK prefix; add `(module_code, question_id)` only if measured query patterns justify it. Check numeric option indexes and stable identifiers against the attempt's exact question-bank version through the existing application validator; no question-option table is included in this design.

### 4.9 `talenttrack.assessment_dimension_scores`

Persist the complete score vector used by results/reports: exactly the existing 27 feature codes, without changing formulas.

| Column | Type | Constraints / purpose |
|---|---|---|
| `attempt_id` | `uuid` | Required FK to `assessment_attempts.attempt_id`. |
| `feature_code` | `text` | Required; check against the canonical 27 feature identifiers in `ASSESSMENT_FEATURE_ORDER`. |
| `score` | `numeric(5,2)` | Nullable for unavailable dimensions; when present, check `0 <= score <= 100`. |
| `raw_value` | `numeric(8,2)` | Nullable; retain raw RIASEC option-contribution totals where available. These are not response counts. Do not infer a raw value for other features if the engine does not produce one. |
| `answered_count`, `unanswered_count`, `invalid_count` | `smallint` | Required, non-negative counts returned by the existing scorer. |
| `created_at` | `timestamptz` | Required. |

**Keys, constraints, and indexes:** Composite PK `(attempt_id, feature_code)`; FK to attempt (`ON DELETE CASCADE`); checks for score range and non-negative counts. Application transaction must write/verify one row for each of the 27 canonical features. An optional generated/reference catalogue for feature codes should be added only if the database is intentionally made the canonical feature registry.

### 4.10 `talenttrack.assessment_results`

Attempt-level computed result and report metadata. Detailed dimension scores and career rows remain in their own relational tables.

| Column | Type | Constraints / purpose |
|---|---|---|
| `result_id` | `uuid` | Primary key. |
| `attempt_id` | `uuid` | Required unique FK to `assessment_attempts.attempt_id`; one finalized result per attempt. |
| `career_recommendation_status` | `text` | Required `CHECK IN ('complete','insufficient_data','no_eligible_profiles')`, matching the current result contract. |
| `career_recommendation_message` | `text` | Optional user-facing status explanation. |
| `eligible_career_count` | `smallint` | Nullable, non-negative. |
| `pathway_recommendations` | `jsonb` | Nullable snapshot of the existing pathway output, if that content remains part of the report contract. |
| `report_schema_version` | `text` | Required version for the serialized/report contract. |
| `generated_at` | `timestamptz` | Required. |

**Keys, constraints, and indexes:** PK `result_id`; unique `attempt_id`; FK `attempt_id → assessment_attempts.attempt_id` (`ON DELETE CASCADE`); check non-negative career count. The backend creates this row only after validating/scoring the attempt.

### 4.11 `talenttrack.career_recommendations`

Persist up to five ranked matches as an immutable result snapshot. The career ID is an opaque reference to the source-controlled profile, not a foreign key to a duplicated career catalogue.

| Column | Type | Constraints / purpose |
|---|---|---|
| `result_id` | `uuid` | Required FK to `assessment_results.result_id`. |
| `rank` | `smallint` | Required `CHECK (rank BETWEEN 1 AND 5)`. |
| `career_id` | `text` | Required source career identifier. |
| `career_name` | `text` | Required name as shown when this result was generated. |
| `cluster_code` | `text` | Required profile cluster snapshot. |
| `match_score` | `numeric(6,2)` | Required; check `0 <= match_score <= 100`. |
| `profile_version` | `text` | Required source catalogue/version identifier. |
| `recommendation_details` | `jsonb` | Required explanation snapshot (drivers, module alignments, reasons, gaps, and other report fields not repeated above). |
| `created_at` | `timestamptz` | Required. |

**Keys, constraints, and indexes:** Composite PK `(result_id, rank)`; unique `(result_id, career_id)`; FK to result (`ON DELETE CASCADE`); index `(career_id, created_at DESC)` only if cross-student aggregate reporting is authorized and needed. No FK to `career_id` is intentional while `careerProfiles.ts` remains canonical. A future database-backed catalogue must replace the source implementation rather than be maintained as a second writable copy.

### 4.12 `talenttrack.admin_audit_events`

Append-only record of sensitive administrative actions (student enrollment/disablement, assignment, and credential reset).

| Column | Type | Constraints / purpose |
|---|---|---|
| `event_id` | `uuid` | Primary key. |
| `actor_user_id` | `uuid` | Required FK to `app_users.user_id`. |
| `action_code` | `text` | Required controlled action identifier. |
| `subject_type` | `text` | Required entity type. |
| `subject_id` | `uuid` | Nullable target identifier if applicable. |
| `details` | `jsonb` | Optional allow-listed, non-secret metadata; never password/token/request-body dumps. |
| `occurred_at` | `timestamptz` | Required server timestamp. |

**Keys, constraints, and indexes:** PK `event_id`; FK actor (`ON DELETE RESTRICT`); indexes `(actor_user_id, occurred_at DESC)` and `(subject_type, subject_id, occurred_at DESC)`. The application database role should have insert/select but not update/delete privileges for these rows.

Local break-glass administrator recovery must not fabricate an `actor_user_id` to satisfy this table. Its separately reviewed local-only audit representation is `talenttrack.system_recovery_audit_events`, with an explicit system actor code, the administrator as the subject, and append-only database protections. It is not a replacement for authenticated administrator audit events.

## 5. Relationships and ER diagram

```mermaid
erDiagram
    app_users ||--o| student_profiles : "student profile"
    app_users ||--o{ student_profiles : "admin enrollment creator"
    app_users o|--o{ app_users : "optional account creator"
    app_users ||--o{ auth_sessions : "has sessions"
    app_users ||--o{ assessment_assignments : "assigned student"
    app_users ||--o{ assessment_assignments : "admin assigner"
    app_users ||--o{ assessment_attempts : "owns attempts"
    app_users ||--o{ admin_audit_events : "performs actions"
    assessment_assignments ||--o{ assessment_attempts : "may contain attempts"
    assessment_content_versions ||--o{ assessment_attempts : "pins content versions"
    assessment_attempts ||--|{ assessment_attempt_modules : "tracks five modules"
    assessment_attempt_modules ||--o{ assessment_responses : "contains answers"
    assessment_attempts ||--o{ assessment_dimension_scores : "produces scores"
    assessment_attempts ||--o| assessment_results : "finalizes once"
    assessment_results ||--o{ career_recommendations : "contains ranked matches"

    app_users {
        uuid user_id PK
        text login_id
        text login_id_normalized UK
        text password_hash
        text role
        text account_status
        integer failed_login_count
        timestamptz locked_until
    }
    student_profiles {
        uuid user_id PK, FK
        text given_name
        text family_name
        text enrollment_status
        timestamptz enrolled_at
        uuid created_by_admin_user_id FK
    }
    auth_sessions {
        uuid session_id PK
        uuid user_id FK
        bytea token_digest UK
        timestamptz expires_at
        timestamptz revoked_at
    }
    assessment_assignments {
        uuid assignment_id PK
        uuid student_user_id FK
        uuid assigned_by_admin_user_id FK
        text status
        smallint attempts_allowed
    }
    assessment_content_versions {
        uuid content_version_id PK
        text question_bank_version
        text scoring_key_version
        text feature_schema_version
        text engine_version
    }
    assessment_attempts {
        uuid attempt_id PK
        uuid student_user_id FK
        uuid assignment_id FK
        uuid content_version_id FK
        text status
        jsonb education_context
    }
    assessment_attempt_modules {
        uuid attempt_id PK, FK
        text module_code PK
        text status
    }
    assessment_responses {
        uuid attempt_id PK, FK
        text module_code PK, FK
        integer question_id PK
        text response_state
        smallint selected_option_index
        smallint selected_likert_value
        text question_key
        text option_key
    }
    assessment_dimension_scores {
        uuid attempt_id PK, FK
        text feature_code PK
        numeric score
        smallint answered_count
        smallint unanswered_count
        smallint invalid_count
    }
    assessment_results {
        uuid result_id PK
        uuid attempt_id FK, UK
        text career_recommendation_status
        jsonb pathway_recommendations
    }
    career_recommendations {
        uuid result_id PK, FK
        smallint rank PK
        text career_id
        numeric match_score
        jsonb recommendation_details
    }
    admin_audit_events {
        uuid event_id PK
        uuid actor_user_id FK
        text action_code
        text subject_type
        uuid subject_id
        timestamptz occurred_at
    }
```

The diagram abbreviates composite constraints: `assessment_attempts(assignment_id, student_user_id)` references the same pair on `assessment_assignments`; `assessment_responses(attempt_id, module_code)` references `assessment_attempt_modules`. `app_users.created_by_user_id` is an optional self-reference. PostgreSQL foreign keys enforce row existence/ownership relationships, not the `student` or `admin` role. Server-side role checks described below remain required. The conditional requirement that every student account has a profile is also validated by the enrollment/account workflow.

## 6. Table-by-table design rationale

- **`app_users` and `student_profiles`:** Separate credentials/roles from student names and enrollment metadata. A student ID is the student's normalized `login_id`; avoid a redundant student-number column. A profile is required for student-role accounts and prohibited for the administrator by application validation.
- **`auth_sessions`:** Supports server-side logout/revocation and expiry without storing bearer credentials. Each browser receives a random token in a secure cookie; the database only sees its digest.
- **`assessment_assignments`:** Gives an administrator a durable way to assign the existing assessment and set a due date/attempt cap. If students may self-start without assignments, that path is represented by a null `assignment_id` on an attempt.
- **`assessment_content_versions`:** Links each result to the question bank, scoring key, feature schema, submission contract, and scorer release that produced it. It records provenance, not another editable set of questions or answers.
- **`assessment_attempts`:** Owns a student's full assessment sitting and pins immutable versions. Education context is captured at attempt time because it is used for recommendation/pathway display and may change between attempts.
- **`assessment_attempt_modules`:** Records the five module states for resume and completion tracking. Responses remain the only answer source; module status is not a second answer store.
- **`assessment_responses`:** Stores question-level answers keyed by attempt, module, and question. It retains response state needed to explain valid/unanswered/invalid counts; invalid raw values should not be retained.
- **`assessment_dimension_scores`:** Stores the existing 27-dimensional score vector and quality counts. `NULL` means unavailable; never coerce missing scores to zero. RIASEC raw option-contribution totals are distinct from normalized RIASEC scores and are retained explicitly; they are not counts of selected options.
- **`assessment_results`:** One row signals that an attempt has been scored and captures report/recommendation status and pathway output.
- **`career_recommendations`:** Stores the ranked top-five result and the exact generated explanations for historical consistency if career profiles or copy later change. It does not duplicate the canonical 60-profile mapping.
- **`admin_audit_events`:** Provides accountability for administrator actions. Keep it append-only and exclude secrets and assessment answers from event details.

## 7. Authentication and authorization design

1. **Password storage:** Hash passwords with a maintained Argon2id implementation, per-password salts, and parameters reviewed for the deployment runtime. Store the encoded verifier in `password_hash`; never store plaintext, reversible-encrypted passwords, or a home-grown hash. Verify with a constant-time library API.
2. **Login identifier and rate limits:** Normalize Student IDs consistently in the application and enforce uniqueness through `login_id_normalized`. Do not assume case sensitivity or Student ID format until the product owner defines it. Apply shared rate limits to both normalized login ID and client/network source at the edge or in a distributed limiter; do not add a rate-limit table for this design.
3. **Failed-login handling and temporary lockout:** For an existing account, update `failed_login_count`, `failed_login_window_started_at`, and `locked_until` atomically on failure. Reset the bounded counter/window after the configured window and clear it after successful authentication. Apply a policy-defined temporary lockout after a configurable threshold; do not invent threshold/duration values here. Also rate-limit unknown IDs by client/network source, avoid persisting arbitrary unknown IDs, and return a generic failure response so account existence is not disclosed. Avoid indefinite lockout and document the recovery path.
4. **Student password reset:** Use admin-assisted reset unless a verified self-service recovery channel is later approved. An authorized admin sets a newly generated temporary password hash and `must_change_password = true`, updates `password_changed_at`, revokes all of the student's active sessions, and writes an `admin_audit_events` row in one transaction. After the student logs in with the temporary password, allow only password-change and logout actions until they set a new password; then clear the flag and rotate the session. Never log or retain the temporary plaintext password after securely communicating it.
5. **Single administrator and bootstrap:** Create the initial admin using a controlled one-time operator/bootstrap procedure, with no public signup or client-controlled role selection. The unique partial index on `role` filtered to `admin` enforces at most one admin even under concurrent bootstrap attempts; bootstrap must fail safely if one already exists. The index permits zero admins, so deployment/bootstrap verification must ensure the required row exists. Admin role changes and recovery are restricted operational actions; the admin account itself must not be reset through student-facing recovery.
6. **Sessions:** Issue high-entropy opaque session tokens in `Secure`, `HttpOnly`, appropriately `SameSite` cookies; store only their cryptographic digest, expiration, and revocation state. Rotate on login/privilege changes; revoke on logout, password reset, account disable, and suspected compromise. On each request, reject sessions for disabled or administratively locked accounts; enforce the restricted-access state when `must_change_password` is true. Password reset and account disable must revoke every active session for that account. Add CSRF protection for cookie-authenticated state-changing requests.
7. **Server-side role enforcement:** Resolve the active session and account in Express middleware. Before inserting an assignment, verify that `student_user_id` is an active student and the authenticated `assigned_by_admin_user_id` is an active admin. Before inserting a student profile, verify the owner is a student and the creator is an admin. Before creating an attempt, verify `student_user_id` is the authenticated active student. For admin audit actions, verify the actor is an admin. Foreign keys only guarantee referenced account rows exist; they do not prove these role predicates. Student routes scope every read/write to the authenticated `user_id`; an attempt ID alone is never authorization. Audit admin mutations and avoid student enumeration in login/reset responses.
8. **Database exposure:** Keep `DATABASE_URL` server-only; never ship it to Vite/browser code. Use a least-privilege app database role with no schema DDL privileges. Use migrations under a separate owner/deployment credential, not the runtime role.
9. **RLS:** RLS can be an additional containment layer for student-owned rows, but it is not a substitute for Express authorization. If adopted, identity/role context must be set by trusted backend code transaction-locally after session verification, never from request parameters; policies must be tested with the actual runtime DB role and owner/BYPASSRLS behavior. Do not assume current Neon/project settings or enable policies as part of this design-only task.
10. **Sensitive assessment data:** Treat responses, scores, and recommendations as private student data. Return only the authenticated student's records or the administrator's authorized view, paginate administrative lists, minimize logs, define retention and deletion/export policies, and audit sensitive admin access.

## 8. Proposed backend/API interaction

The endpoint names below are design suggestions, **not existing APIs**. Existing route behavior and assessment/scoring algorithms should remain the authority for validation and calculation.

| API flow | Proposed database interaction |
|---|---|
| `POST /api/auth/login` | Normalize Student ID; apply shared per-ID and per-client rate limits; load active account; enforce `locked_until`; verify Argon2id hash; update/reset failed-login state; create `auth_sessions` row containing only token digest; set secure cookie. Do not expose password hash or whether a particular Student ID exists. |
| `POST /api/auth/logout` | Revoke the current session row. |
| Admin enrollment endpoint | In one transaction insert `app_users`, `student_profiles`, and `admin_audit_events`; require authenticated admin role and verify account roles server-side. |
| Admin-assisted password reset | In one transaction change the target password hash, set `must_change_password`, revoke all active sessions, and insert an audit event; require authenticated admin role. |
| Student forced/password change | Permit only this action and logout while `must_change_password` is true; store a new Argon2id hash, clear the flag, and rotate the current session. |
| Admin assignment endpoint | Verify the student/admin roles, then insert `assessment_assignments` and its audit event. |
| `GET /api/questions` | Continue serving the question bank from its source-controlled version, or load an explicitly approved immutable DB version. The scoring key remains server-only. |
| Create/resume attempt endpoint | Authenticate active student; confirm assignment ownership and remaining attempt allowance. For assigned attempts, lock the assignment row, count quota-consuming attempts, allocate the attempt number, then insert `assessment_attempts` and five module-progress rows in the same transaction. |
| Module response save endpoint | Validate and map the existing typed payload without losing valid values: stable RIASEC IDs; numeric option indices for skills/adaptability/soft-skills; and the exact personality Likert value. Upsert only that student's `assessment_responses` and update module progress in a transaction. Add this only if durable mid-assessment resume is approved. |
| `POST /api/predict` (current) / final-submit endpoint (future) | Today: validate and score in memory; no DB writes. Future: resolve attempt ownership on the server, persist/finalize the immutable response set as `submitted`, and call existing TypeScript scoring and career-matching functions with its pinned versions. Under a row lock, persist all 27 score rows, one result row, recommendation snapshots, and the `scored` status in one transaction. An identical duplicate retries scoring if still `submitted` or returns the stored result if already `scored`; a conflicting payload is rejected. |
| Results/report read endpoint | Query a result only when the requester is its student owner or an authorized administrator; assemble the same `AssessmentResult` contract from dimension-score rows, result metadata, recommendation snapshots, and the attempt's education context. |
| `GET /api/health/database` | Remains an operational connectivity check only; it should not reveal schema details or student data. |
| Report page / Print PDF | Continue rendering the stored result snapshot client-side and using browser printing. No PDF table or object storage is needed unless downloadable files must be retained or shared later. |

For write paths spanning attempts, responses, scores, and results, use parameterized queries and explicit transactions. Do not perform scoring or career matching in SQL; keep the existing versioned TypeScript functions and treat stored score/recommendation rows as immutable outputs for that attempt. Never permit a submitted or scored attempt's responses to be updated by an ordinary student endpoint.

## 9. Index, integrity, and lifecycle summary

- Unique normalized login identifier; at most one admin account; unique session token digest.
- Student and assignment indexes for owner-scoped listing; `(student_user_id, started_at DESC)` on attempts.
- Composite foreign keys ensure attempts cannot use another student's assignment; responses cannot cross attempt/module boundaries.
- Attempt owner is non-null; a self-started attempt is represented only by nullable `assignment_id`. Role membership is checked server-side, not inferred from foreign keys.
- Assignment attempt caps are enforced while holding a per-assignment transaction lock; attempt status and lifecycle timestamps must remain consistent.
- Composite primary keys prevent duplicate question responses, duplicate feature scores, and duplicate result ranks.
- Check constraints cover role/status enums, score bounds, counts, positive attempt limits/numbers, question/option non-negativity, and state/null consistency.
- Enforce exactly five module rows and 27 score rows in application transactions; PostgreSQL row-level `CHECK` constraints cannot enforce cross-row counts.
- Prefer soft-disable over deleting users. Cascading deletion should be limited to children of an explicitly deleted test attempt according to an approved privacy/retention policy. Preserve audit history and referential integrity.
- Index only demonstrated read paths. Avoid indexing every JSONB field or adding broad indexes before expected reporting and retention workloads are defined.

## 10. Unresolved design decisions

1. **Student ID lifecycle:** Are IDs assigned by an administrator or generated? Can an ID change? What normalization, uniqueness scope, and re-enrollment behavior are required?
2. **Administrator bootstrap/recovery:** How is the single admin initially provisioned and recovered if locked out? Is role replacement allowed while preserving the one-admin constraint?
3. **Assignment policy:** Are all students assigned an assessment, or can they self-start? Are multiple attempts allowed, and what are the retry/due-date rules?
4. **Resume behavior:** Should partial answers survive refresh/device changes? If yes, add authenticated module-response save/resume APIs and define how edits after submission are handled.
5. **Cohorts and enrollment fields:** No school, class, organization, guardian, or cohort model is evidenced in current code. Add only fields required by confirmed workflows and reporting.
6. **Assessment content source of truth:** Keep CSV/JSON/profile assets in source control (recommended initial design), or move them to database-managed immutable versions? Do not maintain independently editable duplicates.
7. **Engine versioning:** Define a stable engine/build identifier and manifest process; the current result includes question-bank and scoring-key versions, but not a production engine release version.
8. **Scoring status policy:** The current scoring key reports draft status. Decide whether draft/provisional versions may be assigned and what warning/approval workflow applies; schema storage must not silently change the current calculations.
9. **Career catalogue:** Keep `careerProfiles.ts` canonical and snapshot recommendations, or deliberately migrate the catalogue to PostgreSQL and make the matcher read it? The latter needs an approved one-way source-of-truth transition and evidence/version governance.
10. **Pathway output:** Existing application code stores Class 10/12 context and pathway recommendations in its report contract. Confirm whether those fields remain in product scope before retaining the JSONB snapshot.
11. **Retention/privacy:** Determine retention duration, student export/deletion rights, admin access audit requirements, consent/notice, and backup handling for psychometric responses.
12. **Admin recovery:** Define a secure operator recovery path for the single administrator and initial student credential delivery. Student reset is proposed as an audited admin-assisted temporary-password flow; no verified self-service contact channel exists in current code.
13. **RLS posture:** Decide whether to use backend-only authorization with a least-privilege DB role, add tested transaction-local RLS as defense in depth, or both. This depends on actual roles and deployment configuration, which were not inspected.
14. **Database schema confirmation:** The name `talenttrack` is from the request. Existing schemas/tables/indexes/roles were intentionally not queried; reconcile this proposal with the actual project only after explicit approval.

## 11. Scope and verification

This deliverable is a design document only. No Neon connection was made, no SQL was executed, no InsForge resource was accessed or changed, no source code or dependency was changed, and no records were migrated. The schema design does not assert that the named PostgreSQL schema is empty or that any proposed table is safe to create without checking for conflicts during an approved implementation phase.
