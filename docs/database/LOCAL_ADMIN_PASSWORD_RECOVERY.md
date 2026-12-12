# Local administrator password recovery

This procedure is restricted to local development and the existing
`srinandhinigovindan@gmail.com` administrator account. It is not a public
password-reset endpoint and does not create, enable, or modify any other
administrator.

## Preconditions

- Obtain explicit authorization for the recovery operation.
- Review and separately approve/apply
  `database/migrations/006_system_recovery_audit_events.sql` to the verified
  local `talenttrack_dev` database. The migration is a draft and is never run
  by the application or recovery command. Apply it using a separately
  authorized migration role, never as `talenttrack_local`.
- Use the Windows PostgreSQL 18 service that owns loopback port 5433. The
  command validates the local database name, runtime role, port, PostgreSQL
  version, and target account before writing.
- Run from an interactive terminal. The command rejects non-interactive use
  and requires the exact confirmation phrase.

## Operation

After preflight, the command rechecks and locks the target account inside one
transaction. It preserves the account's role, email, and active status; writes
an Argon2id hash; sets `must_change_password`; clears that account's login
failure/lockout fields; revokes only that account's active sessions; and inserts
one event into `system_recovery_audit_events`. Any failure before commit rolls
back all account, session, and audit changes.

The event records `actor_type = 'system'` and
`actor_code = 'local-development-break-glass'`; it does not invent an
administrator actor or place a temporary password/hash in audit details. The
audit table is owned by a dedicated non-login role. The runtime role has no
direct insert/update/delete/truncate permission; it can call only the
security-definer recovery-event writer, which accepts the fixed approved
target in the expected post-reset state. The existing `admin_audit_events`
table and normal authenticated-admin audit requirements remain unchanged.

The generated temporary password is held in process memory and displayed once
only after commit is acknowledged or a committed audit event is confirmed. Do
not capture terminal output or store the value in files, shell history,
environment variables, logs, or a clipboard. The next login requires a
password change. If commit succeeds but delivery is interrupted, the original
plaintext cannot be recovered; obtain authorization for a new recovery rather
than trying to retrieve it.

Command:

```text
npm run recover:local-admin-password -- --apply
```

This task only adds the implementation and draft migration. It does not apply
the migration or run the recovery command.
