/** Write a consistent snapshot of the database to data/backups. Safe while the app is running. */
import { closeDb } from "@/db/client";
import { backupsDir } from "@/server/paths";
import { backupDatabase } from "@/server/services/data";

backupDatabase("manual").then((file) => {
  console.log(`Backup written: ${backupsDir()}/${file}`);
  closeDb();
});
