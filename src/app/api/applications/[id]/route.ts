import { revalidatePath } from "next/cache";
import { notFound } from "@/lib/errors";
import { json, parseId, route } from "@/server/api";
import { deleteApplication, getApplication, updateApplication } from "@/server/services/career";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (_request, { params }) => {
  const found = getApplication(parseId((await params).id));
  if (!found) throw notFound("Application");
  return json(found);
});

/** Partial update: fields that are not sent keep their current values. */
export const PATCH = route<Ctx>(async (request, { params }) => {
  const id = parseId((await params).id);
  const found = getApplication(id);
  if (!found) throw notFound("Application");
  const a = found.application;
  const patch = (await request.json()) as Record<string, unknown>;
  const application = updateApplication(id, {
    company: a.company,
    role: a.role,
    status: a.status,
    location: a.location,
    workMode: a.workMode as "" | "onsite" | "hybrid" | "remote",
    source: a.source,
    url: a.url,
    salaryListed: a.salaryListed,
    expectedCtcLpa: a.expectedCtcLpa,
    offeredFixedLpa: a.offeredFixedLpa,
    offeredVariableLpa: a.offeredVariableLpa,
    fit: a.fit,
    tier: a.tier,
    dateApplied: a.dateApplied,
    nextStep: a.nextStep,
    nextActionDate: a.nextActionDate,
    notes: a.notes,
    resumeVersionId: a.resumeVersionId,
    ...patch,
  });
  revalidatePath("/", "layout");
  return json({ application });
});

export const DELETE = route<Ctx>(async (_request, { params }) => {
  deleteApplication(parseId((await params).id));
  revalidatePath("/", "layout");
  return json({ ok: true });
});
