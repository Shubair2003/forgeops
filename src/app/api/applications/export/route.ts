import { today } from "@/lib/dates";
import { route } from "@/server/api";
import { exportApplicationsCsv } from "@/server/services/career";

export const GET = route(
  () =>
    new Response(exportApplicationsCsv(), {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="forgeops-applications-${today()}.csv"`, "cache-control": "no-store" },
    }),
);
