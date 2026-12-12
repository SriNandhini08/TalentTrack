-- Add durable assessment event, student report, and diagnostic records.
-- Apply only after review; this migration is not run by the application.
BEGIN;

CREATE TABLE talenttrack.assessment_attempt_events (
    event_id uuid PRIMARY KEY,
    attempt_id uuid NOT NULL
        REFERENCES talenttrack.assessment_attempts (attempt_id)
        ON DELETE RESTRICT,
    actor_user_id uuid
        REFERENCES talenttrack.app_users (user_id)
        ON DELETE SET NULL,
    event_code text NOT NULL CHECK (
        event_code IN (
            'module_started',
            'module_completed',
            'assessment_submitted',
            'assessment_interrupted',
            'assessment_resumed',
            'resume_enabled',
            'processing_retry',
            'marked_for_investigation'
        )
    ),
    module_code text CHECK (
        module_code IS NULL
        OR module_code IN ('interest', 'skills', 'personality', 'adaptability', 'soft-skills')
    ),
    details jsonb,
    occurred_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX assessment_attempt_events_attempt_time_idx
    ON talenttrack.assessment_attempt_events (attempt_id, occurred_at DESC);

CREATE TABLE talenttrack.student_reports (
    report_id uuid PRIMARY KEY,
    attempt_id uuid NOT NULL UNIQUE
        REFERENCES talenttrack.assessment_attempts (attempt_id)
        ON DELETE RESTRICT,
    generation_status text NOT NULL CHECK (
        generation_status IN ('generating', 'generated', 'failed')
    ),
    file_name text NOT NULL,
    pdf_bytes bytea,
    generated_at timestamptz,
    failure_code text,
    failure_message text,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT student_reports_generation_state_check CHECK (
        (
            generation_status = 'generating'
            AND pdf_bytes IS NULL
            AND generated_at IS NULL
            AND failure_code IS NULL
            AND failure_message IS NULL
        )
        OR (
            generation_status = 'generated'
            AND pdf_bytes IS NOT NULL
            AND generated_at IS NOT NULL
            AND failure_code IS NULL
            AND failure_message IS NULL
        )
        OR (
            generation_status = 'failed'
            AND pdf_bytes IS NULL
            AND generated_at IS NULL
            AND failure_code IS NOT NULL
            AND failure_message IS NOT NULL
        )
    )
);

CREATE TABLE talenttrack.system_diagnostic_events (
    event_id uuid PRIMARY KEY,
    service text NOT NULL,
    category text NOT NULL,
    severity text NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
    affected_user_id uuid
        REFERENCES talenttrack.app_users (user_id)
        ON DELETE SET NULL,
    affected_attempt_id uuid
        REFERENCES talenttrack.assessment_attempts (attempt_id)
        ON DELETE SET NULL,
    safe_message text NOT NULL,
    resolution_status text NOT NULL DEFAULT 'open'
        CHECK (resolution_status IN ('open', 'investigating', 'resolved')),
    resolved_by_user_id uuid
        REFERENCES talenttrack.app_users (user_id)
        ON DELETE RESTRICT,
    resolved_at timestamptz,
    details jsonb,
    occurred_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT system_diagnostic_events_resolution_state_check CHECK (
        (
            resolution_status = 'resolved'
            AND resolved_by_user_id IS NOT NULL
            AND resolved_at IS NOT NULL
        )
        OR (
            resolution_status IN ('open', 'investigating')
            AND resolved_by_user_id IS NULL
            AND resolved_at IS NULL
        )
    )
);

CREATE INDEX system_diagnostic_events_status_time_idx
    ON talenttrack.system_diagnostic_events (resolution_status, occurred_at DESC);

COMMIT;
