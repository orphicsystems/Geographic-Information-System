# Local cold backup and restore

This implements a bounded Linux recovery path for the existing native Ledger
PGlite storage. It creates no alternate canonical journal, grant, admission or
remote endpoint. It is a trusted local operator command, not an untrusted database
image sandbox or production infrastructure qualification.

1. Stop the read service and close Ledger cleanly. Resolve a crashed owner through
   the existing explicit `tools/recover_ledger.mjs` process first. Backup refuses
   live owners and any remaining owner marker; it cannot silently steal ownership.
2. Run `.venv/bin/python tools/ledger_snapshot.py backup LEDGER_ROOT NEW_BACKUP_DIR`.
   The target must not exist. Retain the returned `manifestDigest` separately from
   the archive under the operator's approved integrity/backup policy.
3. Restore with `.venv/bin/python tools/ledger_snapshot.py restore BACKUP_DIR NEW_LEDGER_ROOT --manifest-digest sha256:...`.
   The target must not exist. The program checks the entire inventory, copies into
   a private staging directory, opens the native database, verifies every retained
   row/artifact, closes and syncs it, then publishes with Linux create-only rename.
4. Reopen the restored Ledger through the ordinary reader with the original
   pinned bindings. Current rights and revocation still apply. Reopening is not a
   new analytical execution. Explicit NCP replay remains a separately identified
   operation and is not performed by the backup command.

Copies are private (directories 0700, files 0600). The current ownership lock and
`ui-state/native-capability.json` are excluded; a backup must not replay the UI
session capability. Saved view/evidence data remain private. No credential is
created, configured or copied into a running service by this tool.

Limits: 10,000 combined files/directories, 64 MiB per file, 256 MiB total, 4 MiB
manifest, 60-second native verification. Symlinks, special files, unlisted/missing
files, changed bytes and existing destinations are refused. A failed backup can
leave an incomplete directory without its final manifest; it is not restorable.
Failed restore staging is removed without touching source or existing targets.

The lock protects against cooperative Ledger processes. It is not protection from
an administrator or hostile process that ignores the lock or modifies the trusted
manifest pin. Hashes prove byte identity, not publisher truth. Only trusted backups
from the owner's Ledger are supported. Node 24.19.0 and the built pinned native
Ledger bundle are required for verification. Linux renameat2 and filesystem fsync
semantics are required; no Windows or arbitrary network filesystem claim is made.

Independent work now covered: cold-copy creation, create-only verified restore,
private file permissions, omission of session capability, preservation of existing
revocation, and interruption/tamper refusal. Still requiring owner input or an
approved environment: production PostgreSQL/PostGIS topology, service identities,
off-host encrypted storage and key custody, retention, RPO/RTO targets, independent
host-loss testing and hosted CI. No backup was transmitted or deployed.
