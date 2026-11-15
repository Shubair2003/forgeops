import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeDb, getDb, type DB } from "@/db/client";

/**
 * A fresh, migrated and seeded database in a temporary data directory.
 * Services called without a `db` argument use it too, because the shared
 * connection reads FORGEOPS_DATA_DIR.
 */
export function freshDatabase(): { db: DB; dir: string; cleanup: () => void } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "forgeops-test-"));
  process.env.FORGEOPS_DATA_DIR = dir;
  delete process.env.FORGEOPS_DB_PATH;
  closeDb();
  const db = getDb();
  return {
    db,
    dir,
    cleanup: () => {
      closeDb();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

export function jsonRequest(url: string, method: string, body?: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`http://localhost${url}`, { method, headers: { "content-type": "application/json", host: "localhost", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
}
