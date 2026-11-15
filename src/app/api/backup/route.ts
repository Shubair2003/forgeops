import fs from "node:fs";
import { route } from "@/server/api";
import { backupDatabase, backupPath } from "@/server/services/data";

/** Create a consistent snapshot of the SQLite database and download it. */
export const GET = route(async () => {
  const file = await backupDatabase("download");
  const bytes = fs.readFileSync(backupPath(file));
  return new Response(new Uint8Array(bytes), {
    headers: { "content-type": "application/vnd.sqlite3", "content-disposition": `attachment; filename="${file}"`, "cache-control": "no-store" },
  });
});
