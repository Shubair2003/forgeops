import { revalidatePath } from "next/cache";
import { z } from "zod";
import { SKILL_STATUSES } from "@/db/schema";
import { json, parseId, route } from "@/server/api";
import { evaluateGate, setSkillStatus } from "@/server/services/learning";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (_request, { params }) => json({ gate: evaluateGate(parseId((await params).id)) }));

/** Change a skill's status. Setting "competent" is refused until the competency gate is satisfied. */
export const PATCH = route<Ctx>(async (request, { params }) => {
  const body = z.object({ status: z.enum(SKILL_STATUSES) }).parse(await request.json());
  const skill = setSkillStatus(parseId((await params).id), body.status);
  revalidatePath("/", "layout");
  return json({ skill: { id: skill.id, slug: skill.slug, status: skill.status } });
});
