/** Restore a snapshot from data/backups. The current database is backed up first. */
import { closeDb } from "@/db/client";
import { AppError } from "@/lib/errors";
import { listBackups, restoreBackup } from "@/server/services/data";

const file = process.argv[2];
if (!file) {
  console.error("Usage: npm run db:restore -- <file in data/backups>\n\nAvailable snapshots:");
  for (const b of listBackups()) console.error(`  ${b.file}  (${b.createdAt})`);
  process.exit(2);
}

restoreBackup(file.split("/").pop()!)
  .then((r) => {
    console.log(`Restored ${file}.\nThe previous state was saved as ${r.safetyBackup}.\nRestart the app if it is running.`);
    closeDb();
  })
  .catch((e) => {
    console.error(e instanceof AppError ? e.message : e);
    closeDb();
    process.exit(1);
  });
