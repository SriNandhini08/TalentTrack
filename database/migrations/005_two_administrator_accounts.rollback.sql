-- Roll back migration 005 only when its objects are still identifiable and no linkage or second admin exists.
BEGIN;

LOCK TABLE talenttrack.app_users IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE
    admin_count integer;
    linked_uid_count integer;
    firebase_uid_attnum smallint;
    firebase_uid_column record;
    firebase_uid_index record;
    lock_function_oid oid;
    validate_function_oid oid;
    before_trigger record;
    after_trigger record;
BEGIN
    SELECT attnum,
           atttypid = 'text'::regtype AS is_text,
           NOT attnotnull AS is_nullable
      INTO firebase_uid_column
      FROM pg_attribute
     WHERE attrelid = 'talenttrack.app_users'::regclass
       AND attname = 'firebase_uid'
       AND NOT attisdropped;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Rollback blocked: firebase_uid column is missing';
    END IF;
    IF NOT firebase_uid_column.is_text OR NOT firebase_uid_column.is_nullable THEN
        RAISE EXCEPTION 'Rollback blocked: firebase_uid column has an unexpected definition';
    END IF;
    IF col_description(
        'talenttrack.app_users'::regclass,
        firebase_uid_column.attnum
    ) IS DISTINCT FROM 'talenttrack-migration-005-two-administrator-accounts' THEN
        RAISE EXCEPTION 'Rollback blocked: firebase_uid column is not marked as created by migration 005';
    END IF;

    SELECT COUNT(*)
      INTO admin_count
      FROM talenttrack.app_users
     WHERE role = 'admin';

    SELECT COUNT(*)
      INTO linked_uid_count
      FROM talenttrack.app_users
     WHERE firebase_uid IS NOT NULL;

    IF admin_count > 1 OR linked_uid_count > 0 THEN
        RAISE EXCEPTION
            'Rollback blocked: administrator_count=%, linked_firebase_uid_count=%',
            admin_count,
            linked_uid_count;
    END IF;

    IF to_regclass('talenttrack.app_users_firebase_uid_uq') IS NULL THEN
        RAISE EXCEPTION 'Rollback blocked: Firebase UID unique index is missing';
    END IF;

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
           obj_description(i.indexrelid, 'pg_class') AS ownership_marker
      INTO firebase_uid_index
      FROM pg_index i
      JOIN pg_class index_class ON index_class.oid = i.indexrelid
      JOIN pg_namespace index_schema ON index_schema.oid = index_class.relnamespace
      JOIN pg_am am ON am.oid = index_class.relam
     WHERE index_schema.nspname = 'talenttrack'
       AND index_class.relname = 'app_users_firebase_uid_uq'
       AND i.indrelid = 'talenttrack.app_users'::regclass;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Rollback blocked: Firebase UID index does not belong to talenttrack.app_users';
    END IF;

    firebase_uid_attnum := firebase_uid_column.attnum;
    IF NOT firebase_uid_index.indisunique
       OR NOT firebase_uid_index.indisvalid
       OR NOT firebase_uid_index.indisready
       OR firebase_uid_index.indisprimary
       OR firebase_uid_index.indnatts <> 1
       OR firebase_uid_index.indnkeyatts <> 1
       OR firebase_uid_index.key_attnum IS DISTINCT FROM firebase_uid_attnum
       OR firebase_uid_index.amname IS DISTINCT FROM 'btree'
       OR firebase_uid_index.predicate IS DISTINCT FROM '(firebase_uid IS NOT NULL)'
       OR firebase_uid_index.ownership_marker IS DISTINCT FROM 'talenttrack-migration-005-two-administrator-accounts' THEN
        RAISE EXCEPTION 'Rollback blocked: Firebase UID index definition or ownership marker is unexpected';
    END IF;

    IF to_regclass('talenttrack.app_user_admin_guard') IS NULL THEN
        RAISE EXCEPTION 'Rollback blocked: admin guard table is missing';
    END IF;
    IF obj_description(
        to_regclass('talenttrack.app_user_admin_guard'),
        'pg_class'
    ) IS DISTINCT FROM 'talenttrack-migration-005-two-administrator-accounts' THEN
        RAISE EXCEPTION 'Rollback blocked: admin guard table is missing or not owned by migration 005';
    END IF;

    lock_function_oid := to_regprocedure('talenttrack.lock_app_user_admin_changes()');
    IF lock_function_oid IS NULL
       OR obj_description(lock_function_oid, 'pg_proc') IS DISTINCT FROM 'talenttrack-migration-005-two-administrator-accounts' THEN
        RAISE EXCEPTION 'Rollback blocked: admin lock function is missing or not owned by migration 005';
    END IF;

    validate_function_oid := to_regprocedure('talenttrack.validate_app_user_admin_count()');
    IF validate_function_oid IS NULL
       OR obj_description(validate_function_oid, 'pg_proc') IS DISTINCT FROM 'talenttrack-migration-005-two-administrator-accounts' THEN
        RAISE EXCEPTION 'Rollback blocked: admin count function is missing or not owned by migration 005';
    END IF;

    SELECT oid, tgfoid, obj_description(oid, 'pg_trigger') AS ownership_marker
      INTO before_trigger
      FROM pg_trigger
     WHERE tgrelid = 'talenttrack.app_users'::regclass
       AND tgname = 'app_users_admin_count_before_guard'
       AND NOT tgisinternal;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Rollback blocked: admin lock trigger is missing';
    END IF;
    IF before_trigger.tgfoid IS DISTINCT FROM lock_function_oid
       OR before_trigger.ownership_marker IS DISTINCT FROM 'talenttrack-migration-005-two-administrator-accounts' THEN
        RAISE EXCEPTION 'Rollback blocked: admin lock trigger is missing or not owned by migration 005';
    END IF;

    SELECT oid, tgfoid, obj_description(oid, 'pg_trigger') AS ownership_marker
      INTO after_trigger
      FROM pg_trigger
     WHERE tgrelid = 'talenttrack.app_users'::regclass
       AND tgname = 'app_users_admin_count_after_guard'
       AND NOT tgisinternal;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Rollback blocked: admin count trigger is missing';
    END IF;
    IF after_trigger.tgfoid IS DISTINCT FROM validate_function_oid
       OR after_trigger.ownership_marker IS DISTINCT FROM 'talenttrack-migration-005-two-administrator-accounts' THEN
        RAISE EXCEPTION 'Rollback blocked: admin count trigger is missing or not owned by migration 005';
    END IF;

    IF to_regclass('talenttrack.app_users_single_admin_uq') IS NOT NULL THEN
        RAISE EXCEPTION 'Rollback blocked: the original single-admin index name is already in use';
    END IF;
END;
$$;

DROP TRIGGER app_users_admin_count_before_guard ON talenttrack.app_users;
DROP TRIGGER app_users_admin_count_after_guard ON talenttrack.app_users;

DROP FUNCTION talenttrack.lock_app_user_admin_changes();
DROP FUNCTION talenttrack.validate_app_user_admin_count();
DROP TABLE talenttrack.app_user_admin_guard;

DROP INDEX talenttrack.app_users_firebase_uid_uq;
ALTER TABLE talenttrack.app_users
    DROP COLUMN firebase_uid;

CREATE UNIQUE INDEX app_users_single_admin_uq
    ON talenttrack.app_users (role)
    WHERE role = 'admin';

COMMIT;
