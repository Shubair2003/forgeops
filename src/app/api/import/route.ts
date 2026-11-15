import { revalidatePath } from "next/cache";
import { AppError } from "@/lib/errors";
import { json, route } from "@/server/api";
import { importAll } from "@/server/services/data";

/**
 * Replace the database with an export. The caller must send
 * `x-forgeops-confirm: replace` so this can never happen by accident.
 * A backup is written before anything changes.
 */
export const POST = route(async (request) => {
  if (request.headers.get("x-forgeops-confirm") !== "replace") {
    throw new AppError("Importing replaces all current data. Send the header x-forgeops-confirm: replace to confirm.", 400);
  }
  const result = await importAll(await request.json());
  revalidatePath("/", "layout");
  return json({ ok: true, ...result });
});
