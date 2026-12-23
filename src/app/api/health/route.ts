import { getDb } from "@/db/client";
import { meta } from "@/db/schema";
import { json, route } from "@/server/api";

export const GET = route(() => {
  const rows = getDb().select().from(meta).all();
  return json({
    status: "ok",
    app: "ForgeOps",
    // True inside the desktop app, so its window never attaches to a ForgeOps started some other way.
    desktop: process.env.FORGEOPS_DESKTOP === "1",
    seedVersion: rows.find((r) => r.key === "seed_version")?.value ?? null,
    time: new Date().toISOString(),
  });
});
