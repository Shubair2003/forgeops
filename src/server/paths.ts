import fs from "node:fs";
import path from "node:path";

/** All mutable local state lives under one directory so it is easy to back up. */
export function dataDir(): string {
  const dir = process.env.FORGEOPS_DATA_DIR ? path.resolve(process.env.FORGEOPS_DATA_DIR) : path.join(process.cwd(), "data");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function dbPath(): string {
  return process.env.FORGEOPS_DB_PATH ? path.resolve(process.env.FORGEOPS_DB_PATH) : path.join(dataDir(), "forgeops.db");
}

export function uploadsDir(): string {
  const dir = path.join(dataDir(), "uploads");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function backupsDir(): string {
  const dir = path.join(dataDir(), "backups");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function migrationsDir(): string {
  return process.env.FORGEOPS_MIGRATIONS_DIR ?? path.join(process.cwd(), "drizzle");
}
