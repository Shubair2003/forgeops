import { route } from "@/server/api";
import { exportAll } from "@/server/services/data";

/** Download everything as JSON. The stored AI key is never included. */
export const GET = route(() => {
  const payload = exportAll();
  const name = `forgeops-export-${payload.exportedAt.slice(0, 10)}.json`;
  return new Response(JSON.stringify(payload, null, 2), {
    headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" },
  });
});
