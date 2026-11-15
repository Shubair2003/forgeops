import { getDb } from "@/db/client";
import { meta } from "@/db/schema";
import { json, route } from "@/server/api";

export const GET = route(() => {
  const rows = getDb().select().from(meta).all();
  return json({ status: "ok", seedVersion: rows.find((r) => r.key === "seed_version")?.value ?? null, time: new Date().toISOString() });
});
