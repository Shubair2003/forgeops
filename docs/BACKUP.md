# Backup and restore

All of your data is in one directory, `data/` (or wherever `FORGEOPS_DATA_DIR` points):

| Path | Contents |
|---|---|
| `data/forgeops.db` | The database |
| `data/uploads/` | Files attached as evidence |
| `data/backups/` | Snapshots written by the app |
| `data/secret.key` | Key that encrypts a stored AI API key |
| `data/profile.local.json` | Optional first-run profile values |

## The simplest complete backup

Stop the app, then copy the directory:

```bash
cp -R data ~/Backups/forgeops-data-$(date +%Y%m%d)
```

That copy contains everything. To restore, stop the app and copy it back.

If the app is running, do not copy `forgeops.db` on its own: recent writes may still be in `forgeops.db-wal`. Use one of the methods below, which produce a consistent snapshot while the app runs.

## Snapshots while the app is running

Any of these writes a consistent copy of the database:

- **Settings → Backups → Back up now.** Writes `data/backups/forgeops-<timestamp>-manual.db`.
- **Settings → Download database backup.** Same, and downloads it.
- From a terminal:

```bash
npm run db:backup
```

The 30 most recent snapshots are kept. Snapshots contain the database only. Evidence files are small and change rarely: copy `data/uploads/` when you copy snapshots elsewhere.

A snapshot is also written automatically before every import (`…-pre-import.db`) and before every restore (`…-pre-restore.db`), so neither can lose data.

## Restoring a snapshot

- **Settings → Backups → Restore** next to the snapshot, or
- from a terminal, with the app stopped or running:

```bash
npm run db:restore -- forgeops-20261116-101500-manual.db
```

The file name is relative to `data/backups/`. Before replacing anything the app checks the file is a ForgeOps database and saves the current state as a `pre-restore` snapshot. If the snapshot is older than the app, pending migrations are applied when it is opened.

## JSON export and import

**Settings → Export everything (JSON)** downloads every table as readable JSON. Use it to inspect your data, keep it in another tool, or move it to a new machine.

- The AI API key is never included.
- Evidence files are not included (only their records). Copy `data/uploads/` separately.

**Settings → Import an export** replaces all current data with the contents of an export. It asks for confirmation, writes a `pre-import` snapshot first, and runs as a single transaction: a file that is malformed, the wrong version or internally inconsistent is rejected and nothing changes. An AI key already stored on the machine is kept.

From a script:

```bash
curl -o forgeops-export.json http://127.0.0.1:3000/api/export
```

```bash
curl -X POST http://127.0.0.1:3000/api/import -H 'content-type: application/json' -H 'x-forgeops-confirm: replace' --data-binary @forgeops-export.json
```

The `x-forgeops-confirm: replace` header is required so an import can never happen by accident.

## Applications as CSV

**Career → Applications → Export CSV** (or `GET /api/applications/export`) writes a spreadsheet-friendly file. The same page imports CSV; rows are matched by job link, or by company and role, so importing the same file twice does not create duplicates.

```bash
npm run import:tracker -- ../../applications/tracker.csv
```

## Moving to another machine

1. On the old machine, stop the app and copy the `data` directory.
2. On the new machine, clone the repository and run `npm install`.
3. Put the copied `data` directory in the repository root.
4. Run `npm run dev` or `npm run build && npm start`.

If you move only the JSON export instead, start the app once on the new machine so it creates a database, then import the export in Settings. Enter the AI key again if you use one: it is tied to `data/secret.key`, which the export does not contain.

## Recommended routine

- Leave automatic `pre-import` and `pre-restore` snapshots alone: they are your undo.
- Once a week, copy `data/` to a different disk or a private cloud folder.
- Before upgrading the app or changing the schema, run `npm run db:backup`.
