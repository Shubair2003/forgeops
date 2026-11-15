import fs from "node:fs";
import { notFound } from "@/lib/errors";
import { parseId, route } from "@/server/api";
import { evidenceFilePath, getEvidence } from "@/server/services/evidence";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (_request, { params }) => {
  const row = getEvidence(parseId((await params).id));
  const file = row ? evidenceFilePath(row) : null;
  if (!row || !file) throw notFound("Evidence file");
  const inline = (row.mime ?? "").startsWith("image/") || row.mime === "application/pdf" || (row.mime ?? "").startsWith("text/plain");
  return new Response(new Uint8Array(fs.readFileSync(file)), {
    headers: {
      "content-type": row.mime ?? "application/octet-stream",
      "content-disposition": `${inline ? "inline" : "attachment"}; filename="${(row.note || row.title).replace(/[^\w. -]/g, "_")}"`,
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      "cache-control": "private, max-age=60",
    },
  });
});
