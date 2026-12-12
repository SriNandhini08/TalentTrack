-- TalentTrack initial relational schema.
-- UUID values are supplied by the application; this migration installs no extensions.
-- Run as a one-time migration using a direct PostgreSQL connection.

BEGIN;

CREATE SCHEMA IF NOT EXISTS talenttrack;

CREATE TABLE talenttrack.app_users (
    user_id uuid PRIMARY KEY,
    login_id text NOT NULL,
    login_id_normalized text NOT NULL,
    password_hash text NOT NULL,
    role text NOT NULL,
    account_status text NOT NULL DEFAULT 'active',
    failed_login_count integer NOT NULL DEFAULT 0,
    failed_login_window_started_at timestamptz,
    locked_until timestamptz,
    must_change_password boolean NOT NULL DEFAULT false,
    password_changed_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by_user_id uuid,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT app_users_login_id_normalized_key UNIQUE (login_id_normalized),
    CONSTRAINT app_users_role_check CHECK (role IN ('student', 'admin')),
    CONSTRAINT app_users_account_status_check
        CHECK (account_status IN ('active', 'disabled', 'locked')),
    CONSTRAINT app_users_failed_login_count_check CHECK (failed_login_count >= 0),
    CONSTRAINT app_users_created_by_user_id_fkey
        FOREIGN KEY (created_by_user_id)
        REFERENCES talenttrack.app_users (user_id)
        ON DELETE SET NULL
);

CREATE UNIQUE INDEX app_users_single_admin_uq
    ON talenttrack.app_users (role)
    WHERE role = 'admin';

CREATE TABLE talenttrack.student_profiles (
    user_id uuid PRIMARY KEY,
    given_name text NOT NULL,
    family_name text NOT NULL,
    preferred_name text,
    enrollment_status text NOT NULL DEFAULT 'enrolled',
    enrolled_at timestamptz NOT NULL,
    created_by_admin_user_id uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT student_profiles_enrollment_status_check
        CHECK (enrollment_status IN ('enrolled', 'inactive', 'completed')),
    CONSTRAINT student_profiles_user_id_fkey
        FOREIGN KEY (user_id)
        REFERENCES talenttrack.app_users (user_id)
        ON DELETE RESTRICT,
    CONSTRAINT student_profiles_created_by_admin_user_id_fkey
        FOREIGN KEY (created_by_admin_user_id)
        REFERENCES talenttrack.app_users (user_id)
        ON DELETE RESTRICT
);

CREATE TABLE talenttrack.auth_sessions (
    session_id uuid PRIMARY KEY,
    user_id uuid NOT NULL,
    token_digest bytea NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at timestamptz NOT NULL,
    last_seen_at timestamptz,
    revoked_at timestamptz,
    CONSTRAINT auth_sessions_token_digest_key UNIQUE (token_digest),
    CONSTRAINT auth_sessions_expiry_check CHECK (expires_at > created_at),
    CONSTRAINT auth_sessions_user_id_fkey
        FOREIGN KEY (user_id)
        REFERENCES talenttrack.app_users (user_id)
        ON DELETE CASCADE
);

CREATE INDEX auth_sessions_user_expires_idx
    ON talenttrack.auth_sessions (user_id, expires_at);

CREATE TABLE talenttrack.assessment_assignments (
    assignment_id uuid PRIMARY KEY,
    student_user_id uuid NOT NULL,
    assigned_by_admin_user_id uuid NOT NULL,
    status text NOT NULL DEFAULT 'open',
    assigned_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    due_at timestamptz,
    attempts_allowed smallint NOT NULL DEFAULT 1,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT assessment_assignments_student_pair_key
        UNIQUE (assignment_id, student_user_id),
    CONSTRAINT assessment_assignments_status_check
        CHECK (status IN ('open', 'cancelled', 'closed')),
    CONSTRAINT assessment_assignments_attempts_allowed_check CHECK (attempts_allowed > 0),
    CONSTRAINT assessment_assignments_student_user_id_fkey
        FOREIGN KEY (student_user_id)
        REFERENCES talenttrack.app_users (user_id)
        ON DELETE RESTRICT,
    CONSTRAINT assessment_assignments_assigned_by_admin_user_id_fkey
        FOREIGN KEY (assigned_by_admin_user_id)
        REFERENCES talenttrack.app_users (user_id)
        ON DELETE RESTRICT
);

CREATE INDEX assessment_assignments_student_status_due_idx
    ON talenttrack.assessment_assignments (student_user_id, status, due_at);

CREATE INDEX assessment_assignments_admin_assigned_at_idx
    ON talenttrack.assessment_assignments (assigned_by_admin_user_id, assigned_at DESC);

CREATE TABLE talenttrack.assessment_content_versions (
    content_version_id uuid PRIMARY KEY,
    question_bank_version text NOT NULL,
    scoring_key_version text NOT NULL,
    feature_schema_version text NOT NULL,
    submission_schema_version text NOT NULL,
    engine_version text NOT NULL,
    scoring_key_status text NOT NULL,
    manifest_sha256 char(64),
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    published_at timestamptz,
    CONSTRAINT assessment_content_versions_version_tuple_key
        UNIQUE (
            question_bank_version,
            scoring_key_version,
            feature_schema_version,
            submission_schema_version,
            engine_version
        ),
    CONSTRAINT assessment_content_versions_scoring_key_status_check
        CHECK (scoring_key_status IN ('draft', 'provisional', 'approved')),
    CONSTRAINT assessment_content_versions_manifest_sha256_check
        CHECK (
            manifest_sha256 IS NULL
            OR btrim(manifest_sha256) ~ '^[0-9A-Fa-f]{64}$'
        )
);

CREATE TABLE talenttrack.assessment_attempts (
    attempt_id uuid PRIMARY KEY,
    student_user_id uuid NOT NULL,
    assignment_id uuid,
    attempt_number smallint NOT NULL,
    content_version_id uuid NOT NULL,
    status text NOT NULL DEFAULT 'in_progress',
    education_context jsonb,
    started_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    submitted_at timestamptz,
    scored_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT assessment_attempts_attempt_number_check CHECK (attempt_number > 0),
    CONSTRAINT assessment_attempts_status_check
        CHECK (status IN ('in_progress', 'submitted', 'scored', 'abandoned', 'voided')),
    CONSTRAINT assessment_attempts_status_timestamp_check CHECK (
        (
            status = 'in_progress'
            AND submitted_at IS NULL
            AND scored_at IS NULL
        )
        OR (
            status = 'submitted'
            AND submitted_at IS NOT NULL
            AND scored_at IS NULL
        )
        OR (
            status = 'scored'
            AND submitted_at IS NOT NULL
            AND scored_at IS NOT NULL
        )
        OR (
            status = 'abandoned'
            AND submitted_at IS NULL
            AND scored_at IS NULL
        )
        OR (
            status = 'voided'
            AND scored_at IS NULL
        )
    ),
    CONSTRAINT assessment_attempts_timestamp_order_check CHECK (
        (submitted_at IS NULL OR submitted_at >= started_at)
        AND (
            scored_at IS NULL
            OR (submitted_at IS NOT NULL AND scored_at >= submitted_at)
        )
    ),
    CONSTRAINT assessment_attempts_student_user_id_fkey
        FOREIGN KEY (student_user_id)
        REFERENCES talenttrack.app_users (user_id)
        ON DELETE RESTRICT,
    CONSTRAINT assessment_attempts_assignment_student_fkey
        FOREIGN KEY (assignment_id, student_user_id)
        REFERENCES talenttrack.assessment_assignments (assignment_id, student_user_id)
        ON DELETE RESTRICT,
    CONSTRAINT assessment_attempts_content_version_id_fkey
        FOREIGN KEY (content_version_id)
        REFERENCES talenttrack.assessment_content_versions (content_version_id)
        ON DELETE RESTRICT
);

CREATE UNIQUE INDEX assessment_attempts_assignment_number_uq
    ON talenttrack.assessment_attempts (assignment_id, attempt_number)
    WHERE assignment_id IS NOT NULL;

CREATE UNIQUE INDEX assessment_attempts_self_started_number_uq
    ON talenttrack.assessment_attempts (student_user_id, attempt_number)
    WHERE assignment_id IS NULL;

CREATE INDEX assessment_attempts_student_started_idx
    ON talenttrack.assessment_attempts (student_user_id, started_at DESC);

CREATE INDEX assessment_attempts_status_updated_idx
    ON talenttrack.assessment_attempts (status, updated_at);

CREATE TABLE talenttrack.assessment_attempt_modules (
    attempt_id uuid NOT NULL,
    module_code text NOT NULL,
    status text NOT NULL DEFAULT 'not_started',
    started_at timestamptz,
    completed_at timestamptz,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT assessment_attempt_modules_pkey PRIMARY KEY (attempt_id, module_code),
    CONSTRAINT assessment_attempt_modules_module_code_check
        CHECK (module_code IN ('interest', 'skills', 'personality', 'adaptability', 'soft-skills')),
    CONSTRAINT assessment_attempt_modules_status_check
        CHECK (status IN ('not_started', 'in_progress', 'completed')),
    CONSTRAINT assessment_attempt_modules_attempt_id_fkey
        FOREIGN KEY (attempt_id)
        REFERENCES talenttrack.assessment_attempts (attempt_id)
        ON DELETE CASCADE
);

CREATE INDEX assessment_attempt_modules_status_updated_idx
    ON talenttrack.assessment_attempt_modules (module_code, status, updated_at);

CREATE TABLE talenttrack.assessment_responses (
    attempt_id uuid NOT NULL,
    module_code text NOT NULL,
    question_id integer NOT NULL,
    response_state text NOT NULL,
    selected_option_index smallint,
    selected_likert_value smallint,
    question_key text,
    option_key text,
    answered_at timestamptz,
    updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT assessment_responses_pkey
        PRIMARY KEY (attempt_id, module_code, question_id),
    CONSTRAINT assessment_responses_question_id_check CHECK (question_id > 0),
    CONSTRAINT assessment_responses_module_code_check
        CHECK (module_code IN ('interest', 'skills', 'personality', 'adaptability', 'soft-skills')),
    CONSTRAINT assessment_responses_response_state_check
        CHECK (response_state IN ('answered', 'unanswered', 'invalid')),
    CONSTRAINT assessment_responses_option_index_check
        CHECK (selected_option_index IS NULL OR selected_option_index >= 0),
    CONSTRAINT assessment_responses_likert_value_check
        CHECK (selected_likert_value IS NULL OR selected_likert_value BETWEEN 0 AND 5),
    CONSTRAINT assessment_responses_answer_shape_check CHECK (
        (
            response_state IN ('unanswered', 'invalid')
            AND selected_option_index IS NULL
            AND selected_likert_value IS NULL
            AND question_key IS NULL
            AND option_key IS NULL
            AND answered_at IS NULL
        )
        OR (
            response_state = 'answered'
            AND answered_at IS NOT NULL
            AND (
                (
                    module_code = 'interest'
                    AND question_key IS NOT NULL
                    AND option_key IS NOT NULL
                    AND selected_option_index IS NULL
                    AND selected_likert_value IS NULL
                )
                OR (
                    module_code = 'personality'
                    AND question_key IS NULL
                    AND option_key IS NULL
                    AND selected_option_index IS NULL
                    AND selected_likert_value IS NOT NULL
                )
                OR (
                    module_code IN ('skills', 'adaptability', 'soft-skills')
                    AND question_key IS NULL
                    AND option_key IS NULL
                    AND selected_option_index IS NOT NULL
                    AND selected_likert_value IS NULL
                )
            )
        )
    ),
    CONSTRAINT assessment_responses_attempt_module_fkey
        FOREIGN KEY (attempt_id, module_code)
        REFERENCES talenttrack.assessment_attempt_modules (attempt_id, module_code)
        ON DELETE CASCADE
);

CREATE TABLE talenttrack.assessment_dimension_scores (
    attempt_id uuid NOT NULL,
    feature_code text NOT NULL,
    score numeric(5,2),
    raw_value numeric(8,2),
    answered_count smallint NOT NULL,
    unanswered_count smallint NOT NULL,
    invalid_count smallint NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT assessment_dimension_scores_pkey PRIMARY KEY (attempt_id, feature_code),
    CONSTRAINT assessment_dimension_scores_feature_code_check CHECK (
        feature_code IN (
            'interest_realistic',
            'interest_investigative',
            'interest_artistic',
            'interest_social',
            'interest_enterprising',
            'interest_conventional',
            'aptitude_logical',
            'aptitude_numerical',
            'aptitude_verbal',
            'aptitude_spatial',
            'aptitude_mechanical',
            'aptitude_problem_solving',
            'personality_openness',
            'personality_conscientiousness',
            'personality_extraversion',
            'personality_agreeableness',
            'personality_emotional_stability',
            'adaptability_change',
            'adaptability_learning_agility',
            'adaptability_resilience',
            'adaptability_uncertainty',
            'adaptability_initiative',
            'soft_communication',
            'soft_teamwork',
            'soft_decision_making',
            'soft_responsibility',
            'soft_leadership'
        )
    ),
    CONSTRAINT assessment_dimension_scores_score_range_check
        CHECK (score IS NULL OR score BETWEEN 0 AND 100),
    CONSTRAINT assessment_dimension_scores_answered_count_check CHECK (answered_count >= 0),
    CONSTRAINT assessment_dimension_scores_unanswered_count_check CHECK (unanswered_count >= 0),
    CONSTRAINT assessment_dimension_scores_invalid_count_check CHECK (invalid_count >= 0),
    CONSTRAINT assessment_dimension_scores_attempt_id_fkey
        FOREIGN KEY (attempt_id)
        REFERENCES talenttrack.assessment_attempts (attempt_id)
        ON DELETE CASCADE
);

CREATE TABLE talenttrack.assessment_results (
    result_id uuid PRIMARY KEY,
    attempt_id uuid NOT NULL,
    career_recommendation_status text NOT NULL,
    career_recommendation_message text,
    eligible_career_count smallint,
    pathway_recommendations jsonb,
    report_schema_version text NOT NULL,
    generated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT assessment_results_attempt_id_key UNIQUE (attempt_id),
    CONSTRAINT assessment_results_career_recommendation_status_check
        CHECK (
            career_recommendation_status
            IN ('complete', 'insufficient_data', 'no_eligible_profiles')
        ),
    CONSTRAINT assessment_results_eligible_career_count_check
        CHECK (eligible_career_count IS NULL OR eligible_career_count >= 0),
    CONSTRAINT assessment_results_attempt_id_fkey
        FOREIGN KEY (attempt_id)
        REFERENCES talenttrack.assessment_attempts (attempt_id)
        ON DELETE CASCADE
);

CREATE TABLE talenttrack.career_recommendations (
    result_id uuid NOT NULL,
    rank smallint NOT NULL,
    career_id text NOT NULL,
    career_name text NOT NULL,
    cluster_code text NOT NULL,
    match_score numeric(6,2) NOT NULL,
    profile_version text NOT NULL,
    recommendation_details jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT career_recommendations_pkey PRIMARY KEY (result_id, rank),
    CONSTRAINT career_recommendations_result_career_key UNIQUE (result_id, career_id),
    CONSTRAINT career_recommendations_rank_check CHECK (rank BETWEEN 1 AND 5),
    CONSTRAINT career_recommendations_match_score_check
        CHECK (match_score BETWEEN 0 AND 100),
    CONSTRAINT career_recommendations_result_id_fkey
        FOREIGN KEY (result_id)
        REFERENCES talenttrack.assessment_results (result_id)
        ON DELETE CASCADE
);

CREATE TABLE talenttrack.admin_audit_events (
    event_id uuid PRIMARY KEY,
    actor_user_id uuid NOT NULL,
    action_code text NOT NULL,
    subject_type text NOT NULL,
    subject_id uuid,
    details jsonb,
    occurred_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT admin_audit_events_actor_user_id_fkey
        FOREIGN KEY (actor_user_id)
        REFERENCES talenttrack.app_users (user_id)
        ON DELETE RESTRICT
);

CREATE INDEX admin_audit_events_actor_occurred_idx
    ON talenttrack.admin_audit_events (actor_user_id, occurred_at DESC);

CREATE INDEX admin_audit_events_subject_occurred_idx
    ON talenttrack.admin_audit_events (subject_type, subject_id, occurred_at DESC);

COMMIT;
