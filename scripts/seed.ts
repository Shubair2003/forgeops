/** Re-apply starter content. Safe to run repeatedly: user state is never overwritten. */
import { closeDb, getDb } from "@/db/client";
import { seedDatabase } from "@/seed/run";
import { dbPath } from "@/server/paths";

const db = getDb();
const result = seedDatabase(db);
console.log(`Seed ${result.seeded ? "applied" : "skipped"} → ${dbPath()}`);
closeDb();
