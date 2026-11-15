import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { dbPath, migrationsDir } from "@/server/paths";
import { seedDatabase } from "@/seed/run";
import * as schema from "./schema";

export type DB = BetterSQLite3Database<typeof schema> & { $client: Database.Database };

/**
 * Open (or create) a database file, apply pending migrations and, when the
 * database is brand new, load the starter content. Safe to call repeatedly.
 */
export function openDatabase(file: string, opts: { seed?: boolean } = {}): DB {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  const db = drizzle(sqlite, { schema }) as DB;
  migrate(db, { migrationsFolder: migrationsDir() });
  if (opts.seed !== false) seedDatabase(db, { onlyIfEmpty: true });
  return db;
}

const globalForDb = globalThis as unknown as { __forgeopsDb?: { file: string; db: DB } };

/** Process-wide connection. Cached on globalThis so dev hot-reload does not leak handles. */
export function getDb(): DB {
  const file = dbPath();
  const cached = globalForDb.__forgeopsDb;
  if (cached && cached.file === file && cached.db.$client.open) return cached.db;
  const db = openDatabase(file);
  globalForDb.__forgeopsDb = { file, db };
  return db;
}

/** Close the shared connection (used by restore and by tests). */
export function closeDb(): void {
  const cached = globalForDb.__forgeopsDb;
  if (cached?.db.$client.open) cached.db.$client.close();
  globalForDb.__forgeopsDb = undefined;
}

export { schema };
