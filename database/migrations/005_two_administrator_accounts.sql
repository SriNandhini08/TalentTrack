-- Permit at most two TalentTrack administrator accounts without changing user records.
BEGIN;

DO $$
BEGIN
    IF pg_catalog.current_database() <> 'talenttrack_dev' THEN
        RAISE EXCEPTION
            'Migration 005 may only run on talenttrack_dev. Current database: %',
            pg_catalog.current_database();
    END IF;
END;
$$;

LOCK TABLE talenttrack.app_users IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE
    admin_count integer;
    role_attnum smallint;
    single_admin_index record;
BEGIN
    IF NOT EXISTS (
        SELECT 1
          FROM pg_catalog.pg_roles
         WHERE rolname = 'talenttrack_local'
    ) THEN
        RAISE EXCEPTION 'Migration 005 requires database role talenttrack_local';
    END IF;

    SELECT COUNT(*)
      INTO admin_count
      FROM talenttrack.app_users
     WHERE role = 'admin';

    IF admin_count > 2 THEN
        RAISE EXCEPTION 'TalentTrack supports at most two administrator accounts; found %', admin_count;
    END IF;

    SELECT attnum
      INTO role_attnum
      FROM pg_attribute
     WHERE attrelid = 'talenttrack.app_users'::regclass
       AND attname = 'role'
       AND NOT attisdropped;

    SELECT i.indexrelid,
           i.indisunique,
           i.indisvalid,
           i.indisready,
           i.indisprimary,
           i.indnatts,
           i.indnkeyatts,
           i.indkey[0] AS key_attnum,
           am.amname,
           pg_get_expr(i.indpred, i.indrelid) AS predicate,
           pg_get_indexdef(i.indexrelid) AS definition
      INTO single_admin_index
      FROM pg_index i
      JOIN pg_class index_class ON index_class.oid = i.indexrelid
      JOIN pg_namespace index_schema ON index_schema.oid = index_class.relnamespace
      JOIN pg_am am ON am.oid = index_class.relam
     WHERE index_schema.nspname = 'talenttrack'
       AND index_class.relname = 'app_users_single_admin_uq'
       AND i.indrelid = 'talenttrack.app_users'::regclass;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Expected talenttrack.app_users_single_admin_uq to exist before migration';
    END IF;

    IF NOT single_admin_index.indisunique
       OR NOT single_admin_index.indisvalid
       OR NOT single_admin_index.indisready
       OR single_admin_index.indisprimary
       OR single_admin_index.indnatts <> 1
       OR single_admin_index.indnkeyatts <> 1
       OR single_admin_index.key_attnum IS DISTINCT FROM role_attnum
       OR single_admin_index.amname IS DISTINCT FROM 'btree'
       OR single_admin_index.predicate IS DISTINCT FROM '(role = ''admin''::text)'
       OR single_admin_index.definition IS DISTINCT FROM 'CREATE UNIQUE INDEX app_users_single_admin_uq ON talenttrack.app_users USING btree (role) WHERE (role = ''admin''::text)' THEN
        RAISE EXCEPTION 'Expected talenttrack.app_users_single_admin_uq to be a unique btree index on role WHERE role = ''admin''';
    END IF;

    IF EXISTS (
        SELECT 1
          FROM pg_attribute
         WHERE attrelid = 'talenttrack.app_users'::regclass
           AND attname = 'firebase_uid'
           AND NOT attisdropped
    ) THEN
        RAISE EXCEPTION 'Migration 005 will not run because firebase_uid already exists';
    END IF;

    IF to_regclass('talenttrack.app_users_firebase_uid_uq') IS NOT NULL THEN
        RAISE EXCEPTION 'Migration 005 Firebase UID index name is already in use';
    END IF;
    IF to_regclass('talenttrack.app_user_admin_guard') IS NOT NULL THEN
        RAISE EXCEPTION 'Migration 005 admin guard table name is already in use';
    END IF;
    IF to_regprocedure('talenttrack.lock_app_user_admin_changes()') IS NOT NULL THEN
        RAISE EXCEPTION 'Migration 005 admin lock function already exists';
    END IF;
    IF to_regprocedure('talenttrack.validate_app_user_admin_count()') IS NOT NULL THEN
        RAISE EXCEPTION 'Migration 005 admin count function already exists';
    END IF;
    IF EXISTS (
        SELECT 1
          FROM pg_trigger
         WHERE tgrelid = 'talenttrack.app_users'::regclass
           AND tgname IN (
               'app_users_admin_count_before_guard',
               'app_users_admin_count_after_guard'
           )
           AND NOT tgisinternal
    ) THEN
        RAISE EXCEPTION 'Migration 005 admin guard trigger name is already in use';
    END IF;
END;
$$;

DROP INDEX talenttrack.app_users_single_admin_uq;

ALTER TABLE talenttrack.app_users
    ADD COLUMN firebase_uid text;
COMMENT ON COLUMN talenttrack.app_users.firebase_uid
    IS 'talenttrack-migration-005-two-administrator-accounts';

CREATE UNIQUE INDEX app_users_firebase_uid_uq
    ON talenttrack.app_users (firebase_uid)
    WHERE firebase_uid IS NOT NULL;
COMMENT ON INDEX talenttrack.app_users_firebase_uid_uq
    IS 'talenttrack-migration-005-two-administrator-accounts';

CREATE TABLE talenttrack.app_user_admin_guard (
    guard_id smallint PRIMARY KEY,
    lock_revision bigint NOT NULL DEFAULT 0,
    CONSTRAINT app_user_admin_guard_singleton_check CHECK (guard_id = 1)
);
COMMENT ON TABLE talenttrack.app_user_admin_guard
    IS 'talenttrack-migration-005-two-administrator-accounts';

GRANT SELECT (guard_id, lock_revision)
    ON TABLE talenttrack.app_user_admin_guard TO talenttrack_local;
GRANT UPDATE (lock_revision)
    ON TABLE talenttrack.app_user_admin_guard TO talenttrack_local;

INSERT INTO talenttrack.app_user_admin_guard (guard_id, lock_revision)
VALUES (1, 0);

CREATE FUNCTION talenttrack.lock_app_user_admin_changes()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM pg_catalog.pg_advisory_xact_lock(1729, 1);

    UPDATE talenttrack.app_user_admin_guard
       SET lock_revision = lock_revision + 1
     WHERE guard_id = 1;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'TalentTrack administrator guard row is missing';
    END IF;

    RETURN NULL;
END;
$$;
COMMENT ON FUNCTION talenttrack.lock_app_user_admin_changes()
    IS 'talenttrack-migration-005-two-administrator-accounts';

CREATE FUNCTION talenttrack.validate_app_user_admin_count()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    admin_count integer;
BEGIN
    SELECT COUNT(*)
      INTO admin_count
      FROM talenttrack.app_users
     WHERE role = 'admin';

    IF admin_count > 2 THEN
        RAISE EXCEPTION 'TalentTrack supports at most two administrator accounts';
    END IF;

    RETURN NULL;
END;
$$;
COMMENT ON FUNCTION talenttrack.validate_app_user_admin_count()
    IS 'talenttrack-migration-005-two-administrator-accounts';

CREATE TRIGGER app_users_admin_count_before_guard
    BEFORE INSERT OR UPDATE OF role
    ON talenttrack.app_users
    FOR EACH STATEMENT
    EXECUTE FUNCTION talenttrack.lock_app_user_admin_changes();
COMMENT ON TRIGGER app_users_admin_count_before_guard ON talenttrack.app_users
    IS 'talenttrack-migration-005-two-administrator-accounts';

CREATE TRIGGER app_users_admin_count_after_guard
    AFTER INSERT OR UPDATE OF role
    ON talenttrack.app_users
    FOR EACH STATEMENT
    EXECUTE FUNCTION talenttrack.validate_app_user_admin_count();
COMMENT ON TRIGGER app_users_admin_count_after_guard ON talenttrack.app_users
    IS 'talenttrack-migration-005-two-administrator-accounts';

COMMIT;
