-- DRAFT ONLY: local development schema proposal. Do not execute without separate approval.
BEGIN;

DO $$
DECLARE
    owner_role pg_catalog.pg_roles%ROWTYPE;
    runtime_role pg_catalog.pg_roles%ROWTYPE;
BEGIN
    IF pg_catalog.current_database() <> 'talenttrack_dev'
       OR current_user = 'talenttrack_local'
       OR pg_catalog.inet_server_port() <> 5433
       OR pg_catalog.inet_server_addr() IS NULL
       OR pg_catalog.inet_server_addr() NOT IN (
           '127.0.0.1'::inet,
           '::1'::inet
       )
       OR pg_catalog.current_setting('server_version_num')::integer / 10000 <> 18 THEN
        RAISE EXCEPTION
            'Draft migration 006 requires a separate migration role on local talenttrack_dev.';
    END IF;

    SELECT *
      INTO runtime_role
      FROM pg_catalog.pg_roles
     WHERE rolname = 'talenttrack_local';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Draft migration 006 requires role talenttrack_local';
    END IF;
    IF runtime_role.rolsuper OR runtime_role.rolcreaterole THEN
        RAISE EXCEPTION
            'talenttrack_local must not have superuser or role-management privileges';
    END IF;

    SELECT *
      INTO owner_role
      FROM pg_catalog.pg_roles
     WHERE rolname = 'talenttrack_recovery_audit_owner';

    IF NOT FOUND THEN
        EXECUTE
            'CREATE ROLE talenttrack_recovery_audit_owner ' ||
            'NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS';
    ELSIF owner_role.rolcanlogin
       OR owner_role.rolsuper
       OR owner_role.rolcreatedb
       OR owner_role.rolcreaterole
       OR owner_role.rolinherit
       OR owner_role.rolbypassrls THEN
        RAISE EXCEPTION
            'talenttrack_recovery_audit_owner must be a non-login, non-privileged role';
    END IF;

    IF pg_catalog.pg_has_role(
        'talenttrack_local',
        'talenttrack_recovery_audit_owner',
        'MEMBER'
    ) OR EXISTS (
        SELECT 1
          FROM pg_catalog.pg_auth_members
         WHERE roleid = (
             SELECT oid
               FROM pg_catalog.pg_roles
              WHERE rolname = 'talenttrack_recovery_audit_owner'
         )
    ) THEN
        RAISE EXCEPTION
            'Application roles must not be members of talenttrack_recovery_audit_owner';
    END IF;

    EXECUTE pg_catalog.format(
        'GRANT talenttrack_recovery_audit_owner TO %I',
        current_user
    );
END;
$$;

CREATE TABLE talenttrack.system_recovery_audit_events (
    event_id uuid PRIMARY KEY,
    actor_type text NOT NULL CHECK (actor_type = 'system'),
    actor_code text NOT NULL CHECK (actor_code = 'local-development-break-glass'),
    action_code text NOT NULL CHECK (action_code = 'admin.password_recovery'),
    subject_user_id uuid NOT NULL,
    details jsonb NOT NULL DEFAULT '{}'::jsonb
        CHECK (pg_catalog.jsonb_typeof(details) = 'object'),
    occurred_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT system_recovery_audit_events_subject_user_id_fkey
        FOREIGN KEY (subject_user_id)
        REFERENCES talenttrack.app_users (user_id)
        ON DELETE RESTRICT
);

CREATE INDEX system_recovery_audit_events_subject_occurred_idx
    ON talenttrack.system_recovery_audit_events (subject_user_id, occurred_at DESC);

CREATE FUNCTION talenttrack.prevent_system_recovery_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
    RAISE EXCEPTION 'System recovery audit events are append-only.';
    RETURN NULL;
END;
$$;

CREATE TRIGGER system_recovery_audit_events_no_mutation
BEFORE UPDATE OR DELETE OR TRUNCATE
ON talenttrack.system_recovery_audit_events
FOR EACH STATEMENT
EXECUTE FUNCTION talenttrack.prevent_system_recovery_audit_mutation();

CREATE FUNCTION talenttrack.record_local_admin_password_recovery_event(
    p_event_id uuid,
    p_subject_user_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
    sessions_revoked integer;
BEGIN
    IF NOT EXISTS (
        SELECT 1
          FROM talenttrack.app_users account
         WHERE account.user_id = p_subject_user_id
           AND account.login_id_normalized = 'SRINANDHINIGOVINDAN@GMAIL.COM'
           AND account.role = 'admin'
           AND account.account_status = 'active'
           AND account.must_change_password IS TRUE
           AND account.password_changed_at = pg_catalog.transaction_timestamp()
           AND account.updated_at = pg_catalog.transaction_timestamp()
           AND account.failed_login_count = 0
           AND account.failed_login_window_started_at IS NULL
           AND account.locked_until IS NULL
    ) THEN
        RAISE EXCEPTION 'Target account is not in the expected recovery state.';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM talenttrack.auth_sessions session
         WHERE session.user_id = p_subject_user_id
           AND session.revoked_at IS NULL
    ) THEN
        RAISE EXCEPTION 'Target account still has active sessions.';
    END IF;

    SELECT pg_catalog.count(*)::integer
      INTO sessions_revoked
      FROM talenttrack.auth_sessions session
     WHERE session.user_id = p_subject_user_id
       AND session.revoked_at = pg_catalog.transaction_timestamp();

    INSERT INTO talenttrack.system_recovery_audit_events
        (event_id, actor_type, actor_code, action_code, subject_user_id, details)
    VALUES (
        p_event_id,
        'system',
        'local-development-break-glass',
        'admin.password_recovery',
        p_subject_user_id,
        pg_catalog.jsonb_build_object(
            'source', 'local-development-break-glass',
            'mustChangePassword', TRUE,
            'lockoutStateReset', TRUE,
            'sessionsRevoked', sessions_revoked
        )
    );
END;
$$;

GRANT USAGE, CREATE ON SCHEMA talenttrack TO talenttrack_recovery_audit_owner;
GRANT SELECT ON talenttrack.app_users, talenttrack.auth_sessions
    TO talenttrack_recovery_audit_owner;

REVOKE ALL
    ON talenttrack.system_recovery_audit_events
    FROM PUBLIC, talenttrack_local;
GRANT SELECT
    ON talenttrack.system_recovery_audit_events
    TO talenttrack_local;
REVOKE ALL
    ON FUNCTION talenttrack.prevent_system_recovery_audit_mutation()
    FROM PUBLIC, talenttrack_local;
REVOKE ALL
    ON FUNCTION talenttrack.record_local_admin_password_recovery_event(uuid, uuid)
    FROM PUBLIC, talenttrack_local;
GRANT EXECUTE
    ON FUNCTION talenttrack.record_local_admin_password_recovery_event(uuid, uuid)
    TO talenttrack_local;

ALTER TABLE talenttrack.system_recovery_audit_events
    OWNER TO talenttrack_recovery_audit_owner;
ALTER FUNCTION talenttrack.prevent_system_recovery_audit_mutation()
    OWNER TO talenttrack_recovery_audit_owner;
ALTER FUNCTION talenttrack.record_local_admin_password_recovery_event(uuid, uuid)
    OWNER TO talenttrack_recovery_audit_owner;

REVOKE CREATE ON SCHEMA talenttrack FROM talenttrack_recovery_audit_owner;
DO $$
BEGIN
    EXECUTE pg_catalog.format(
        'REVOKE talenttrack_recovery_audit_owner FROM %I',
        current_user
    );
END;
$$;

COMMIT;
