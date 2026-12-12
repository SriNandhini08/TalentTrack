-- Add session-bound assessment recovery, response concurrency control,
-- processing diagnostics, and persisted module durations.
-- Apply only after explicit approval and after migrations 001 and 002.
BEGIN;

ALTER TABLE talenttrack.assessment_attempts
    ADD COLUMN IF NOT EXISTS active_session_id uuid
        REFERENCES talenttrack.auth_sessions (session_id)
        ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS processing_status text NOT NULL DEFAULT 'pending'
        CHECK (processing_status IN ('pending', 'processing', 'failed', 'completed')),
    ADD COLUMN IF NOT EXISTS processing_failure_stage text,
    ADD COLUMN IF NOT EXISTS processing_error_code text,
    ADD COLUMN IF NOT EXISTS processing_retry_count integer NOT NULL DEFAULT 0
        CHECK (processing_retry_count >= 0);

-- A nullable legacy active_session_id is intentionally not backfilled. The
-- application requires an administrator recovery grant before binding it.
ALTER TABLE talenttrack.assessment_attempts
    ADD CONSTRAINT assessment_attempts_attempt_student_uq
        UNIQUE (attempt_id, student_user_id);

UPDATE talenttrack.assessment_attempts
   SET processing_status = 'completed'
 WHERE status = 'scored';

ALTER TABLE talenttrack.assessment_attempt_modules
    ADD COLUMN IF NOT EXISTS duration_ms bigint,
    ADD CONSTRAINT assessment_attempt_modules_duration_ms_check
        CHECK (duration_ms IS NULL OR duration_ms >= 0);

ALTER TABLE talenttrack.assessment_responses
    ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 0,
    ADD CONSTRAINT assessment_responses_revision_check CHECK (revision >= 0);

CREATE TABLE IF NOT EXISTS talenttrack.assessment_response_save_requests (
    request_id uuid PRIMARY KEY,
    attempt_id uuid NOT NULL,
    module_code text NOT NULL,
    question_id integer NOT NULL,
    payload_fingerprint text NOT NULL
        CHECK (payload_fingerprint ~ '^[0-9a-f]{64}$'),
    resulting_revision integer NOT NULL CHECK (resulting_revision > 0),
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT assessment_response_save_requests_response_fkey
        FOREIGN KEY (attempt_id, module_code, question_id)
        REFERENCES talenttrack.assessment_responses (attempt_id, module_code, question_id)
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS assessment_response_save_requests_attempt_created_idx
    ON talenttrack.assessment_response_save_requests (attempt_id, created_at DESC);

CREATE TABLE IF NOT EXISTS talenttrack.assessment_recovery_authorizations (
    recovery_id uuid PRIMARY KEY,
    attempt_id uuid NOT NULL,
    student_user_id uuid NOT NULL,
    student_login_id text NOT NULL,
    admin_user_id uuid NOT NULL
        REFERENCES talenttrack.app_users (user_id)
        ON DELETE RESTRICT,
    reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 10 AND 500),
    status text NOT NULL DEFAULT 'authorized'
        CHECK (status IN ('authorized', 'resumed', 'revoked', 'failed')),
    outcome text,
    authorized_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resumed_at timestamptz,
    resumed_session_id uuid
        REFERENCES talenttrack.auth_sessions (session_id)
        ON DELETE RESTRICT,
    outcome_at timestamptz,
    CONSTRAINT assessment_recovery_authorizations_attempt_student_fkey
        FOREIGN KEY (attempt_id, student_user_id)
        REFERENCES talenttrack.assessment_attempts (attempt_id, student_user_id)
        ON DELETE RESTRICT,
    CONSTRAINT assessment_recovery_authorizations_state_check CHECK (
        (
            status = 'authorized'
            AND outcome IS NULL
            AND resumed_at IS NULL
            AND resumed_session_id IS NULL
            AND outcome_at IS NULL
        )
        OR (
            status = 'resumed'
            AND outcome = 'resumed'
            AND resumed_at IS NOT NULL
            AND resumed_session_id IS NOT NULL
            AND outcome_at IS NOT NULL
        )
        OR (
            status IN ('revoked', 'failed')
            AND outcome IS NOT NULL
            AND resumed_at IS NULL
            AND resumed_session_id IS NULL
            AND outcome_at IS NOT NULL
        )
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS assessment_recovery_authorizations_one_open_idx
    ON talenttrack.assessment_recovery_authorizations (attempt_id)
    WHERE status = 'authorized';

CREATE INDEX IF NOT EXISTS assessment_recovery_authorizations_student_time_idx
    ON talenttrack.assessment_recovery_authorizations (student_user_id, authorized_at DESC);

ALTER TABLE talenttrack.assessment_attempt_events
    DROP CONSTRAINT IF EXISTS assessment_attempt_events_event_code_check;

ALTER TABLE talenttrack.assessment_attempt_events
    ADD CONSTRAINT assessment_attempt_events_event_code_check CHECK (
        event_code IN (
            'module_started',
            'module_completed',
            'assessment_submitted',
            'assessment_interrupted',
            'assessment_resumed',
            'resume_enabled',
            'recovery_authorized',
            'processing_retry',
            'processing_failed',
            'processing_completed',
            'marked_for_investigation'
        )
    );

ALTER TABLE talenttrack.system_diagnostic_events
    ADD COLUMN IF NOT EXISTS error_code text,
    ADD COLUMN IF NOT EXISTS dedupe_key text
        CHECK (dedupe_key IS NULL OR dedupe_key ~ '^[0-9a-f]{64}$');

CREATE UNIQUE INDEX IF NOT EXISTS system_diagnostic_events_dedupe_key_uq
    ON talenttrack.system_diagnostic_events (dedupe_key)
    WHERE dedupe_key IS NOT NULL;

COMMIT;
