import { revalidatePath } from "next/cache";
import { AppError } from "@/lib/errors";
import { json, route } from "@/server/api";
import { addFileEvidence } from "@/server/services/evidence";

const idField = (form: FormData, key: string): number | null => {
  const v = form.get(key);
  if (v == null || v === "") return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new AppError(`Invalid ${key}.`);
  return n;
};

export const POST = route(async (request) => {
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new AppError("Choose a file to upload.");
  const evidence = await addFileEvidence(file, String(form.get("title") ?? ""), {
    labAttemptId: idField(form, "labAttemptId"),
    projectId: idField(form, "projectId"),
    milestoneId: idField(form, "milestoneId"),
    requirementId: idField(form, "requirementId"),
    skillId: idField(form, "skillId"),
  });
  revalidatePath("/", "layout");
  return json({ evidence: { id: evidence.id, title: evidence.title } }, 201);
});
