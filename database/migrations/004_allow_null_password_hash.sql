-- Allow staging accounts to have no sign-in password while retaining their records.
ALTER TABLE talenttrack.app_users
    ALTER COLUMN password_hash DROP NOT NULL;
