/** Apply pending migrations (also happens automatically when the app starts). */
import { closeDb, getDb } from "@/db/client";
import { dbPath } from "@/server/paths";

getDb();
console.log(`Migrations applied → ${dbPath()}`);
closeDb();
