import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb, type DB } from "@/db/client";
import {
  DIFFICULTIES,
  evidence,
  labAttempts,
  labPrerequisites,
  labSkills,
  labs,
  LAB_CATEGORIES,
  milestoneLabs,
  projectMilestones,
  projects,
  skills,
  type LabStep,
  type LabTrouble,
} from "@/db/schema";
import { nowIso, today } from "@/lib/dates";
import { AppError, notFound } from "@/lib/errors";
import { SKILL_STATUS_LABEL } from "@/lib/labels";
import { slugify } from "@/lib/utils";
import { logActivity } from "./activity";
import { recomputeWeakAreas } from "./interview";

export type Lab = typeof labs.$inferSelect;
export type LabAttempt = typeof labAttempts.$inferSelect;

export type LabListItem = Lab & {
  completed: number;
  inProgressAttemptId: number | null;
  lastRating: number | null;
  requires: { slug: string; title: string; done: boolean }[];
  skillNames: string[];
};

export function listLabs(filter: { category?: string; difficulty?: string; state?: string } = {}, db: DB = getDb()): LabListItem[] {
  const all = db.select().from(labs).orderBy(asc(labs.position), asc(labs.id)).all();
  const attempts = db.select().from(labAttempts).orderBy(asc(labAttempts.id)).all();
  const prereqs = db.select().from(labPrerequisites).all();
  const links = db.select({ labId: labSkills.labId, name: skills.name }).from(labSkills).innerJoin(skills, eq(skills.id, labSkills.skillId)).all();
  const byId = new Map(all.map((l) => [l.id, l]));
  const doneIds = new Set(attempts.filter((a) => a.status === "completed").map((a) => a.labId));

  return all
    .map((lab): LabListItem => {
      const mine = attempts.filter((a) => a.labId === lab.id);
      const completed = mine.filter((a) => a.status === "completed");
      return {
        ...lab,
        completed: completed.length,
        inProgressAttemptId: mine.find((a) => a.status === "in_progress")?.id ?? null,
        lastRating: completed.at(-1)?.selfRating ?? null,
        requires: prereqs
          .filter((p) => p.labId === lab.id)
          .map((p) => byId.get(p.requiredLabId))
          .filter((l): l is Lab => Boolean(l))
          .map((l) => ({ slug: l.slug, title: l.title, done: doneIds.has(l.id) })),
        skillNames: links.filter((l) => l.labId === lab.id).map((l) => l.name),
      };
    })
    .filter((l) => {
      if (filter.category && l.category !== filter.category) return false;
      if (filter.difficulty && l.difficulty !== filter.difficulty) return false;
      if (filter.state === "done" && l.completed === 0) return false;
      if (filter.state === "in_progress" && !l.inProgressAttemptId) return false;
      if (filter.state === "todo" && (l.completed > 0 || l.inProgressAttemptId)) return false;
      return true;
    });
}

export function labStats(db: DB = getDb()) {
  const all = listLabs({}, db);
  return {
    total: all.length,
    completed: all.filter((l) => l.completed > 0).length,
    inProgress: all.filter((l) => l.inProgressAttemptId).length,
    attempts: all.reduce((n, l) => n + l.completed, 0),
  };
}

export function getLab(slug: string, db: DB = getDb()) {
  const lab = db.select().from(labs).where(eq(labs.slug, slug)).get();
  if (!lab) return null;
  const item = listLabs({}, db).find((l) => l.id === lab.id)!;
  const linkedSkills = db
    .select({ id: skills.id, slug: skills.slug, name: skills.name, status: skills.status })
    .from(labSkills)
    .innerJoin(skills, eq(skills.id, labSkills.skillId))
    .where(eq(labSkills.labId, lab.id))
    .all();
  const attempts = db.select().from(labAttempts).where(eq(labAttempts.labId, lab.id)).orderBy(desc(labAttempts.id)).all();
  const attemptEvidence = attempts.length
    ? db
        .select()
        .from(evidence)
        .where(inArray(evidence.labAttemptId, attempts.map((a) => a.id)))
        .orderBy(desc(evidence.id))
        .all()
    : [];
  const milestones = db
    .select({ milestoneId: projectMilestones.id, milestone: projectMilestones.title, project: projects.title, projectSlug: projects.slug })
    .from(milestoneLabs)
    .innerJoin(projectMilestones, eq(projectMilestones.id, milestoneLabs.milestoneId))
    .innerJoin(projects, eq(projects.id, projectMilestones.projectId))
    .where(eq(milestoneLabs.labId, lab.id))
    .all();
  return {
    lab,
    requires: item.requires,
    skills: linkedSkills,
    attempts,
    current: attempts.find((a) => a.status === "in_progress") ?? null,
    // Evidence attached to this lab's attempts, excluding the copies generated for project milestones.
    evidence: attemptEvidence.filter((e) => e.source === "user"),
    milestones,
  };
}

function requireAttempt(id: number, db: DB): { attempt: LabAttempt; lab: Lab } {
  const attempt = db.select().from(labAttempts).where(eq(labAttempts.id, id)).get();
  if (!attempt) throw notFound("Lab attempt");
  const lab = db.select().from(labs).where(eq(labs.id, attempt.labId)).get();
  if (!lab) throw notFound("Lab");
  return { attempt, lab };
}

function requireOpen(id: number, db: DB) {
  const found = requireAttempt(id, db);
  if (found.attempt.status !== "in_progress") throw new AppError("This attempt is already closed. Start a new attempt to repeat the lab.");
  return found;
}

/**
 * Begin a lab. Labs that create billable cloud resources need an explicit
 * acknowledgement first. ForgeOps never runs lab commands itself.
 */
export function startAttempt(labId: number, opts: { acknowledgeCost: boolean }, db: DB = getDb()): LabAttempt {
  const lab = db.select().from(labs).where(eq(labs.id, labId)).get();
  if (!lab) throw notFound("Lab");
  const open = db
    .select()
    .from(labAttempts)
    .where(and(eq(labAttempts.labId, labId), eq(labAttempts.status, "in_progress")))
    .get();
  if (open) return open;
  if (lab.costNote && !lab.runsLocally && !opts.acknowledgeCost) {
    throw new AppError("This lab creates cloud resources. Read the cost note and tick the confirmation box before starting.");
  }
  return db.transaction((tx) => {
    const attempt = tx.insert(labAttempts).values({ labId, startedAt: nowIso() }).returning().get();
    logActivity(tx, { type: "lab_started", summary: `Started lab: ${lab.title}`, category: lab.category, refType: "lab_attempt", refId: attempt.id });
    return attempt;
  });
}

export function setStepDone(attemptId: number, index: number, done: boolean, db: DB = getDb()): void {
  const { attempt, lab } = requireOpen(attemptId, db);
  if (!Number.isInteger(index) || index < 0 || index >= lab.steps.length) throw new AppError("That step does not exist.");
  const set = new Set(attempt.stepsDone);
  if (done) set.add(index);
  else set.delete(index);
  db.update(labAttempts)
    .set({ stepsDone: [...set].sort((a, b) => a - b) })
    .where(eq(labAttempts.id, attemptId))
    .run();
}

export function setCheckDone(attemptId: number, checkId: string, done: boolean, db: DB = getDb()): void {
  const { attempt, lab } = requireOpen(attemptId, db);
  if (!lab.validation.some((v) => v.id === checkId)) throw new AppError("That validation check does not exist.");
  db.update(labAttempts)
    .set({ checklist: { ...attempt.checklist, [checkId]: done } })
    .where(eq(labAttempts.id, attemptId))
    .run();
}

export function saveAttemptNotes(attemptId: number, notes: string, db: DB = getDb()): void {
  requireOpen(attemptId, db);
  if (notes.length > 20_000) throw new AppError("Notes are limited to 20,000 characters.");
  db.update(labAttempts).set({ notes }).where(eq(labAttempts.id, attemptId)).run();
}

export const completeInput = z.object({
  reflection: z.string().trim().min(20, "Write a reflection of at least 20 characters: what you learned, what surprised you, what you would do differently.").max(10_000),
  selfRating: z.number({ error: "Rate how well you could repeat this lab unaided (1 to 5)." }).int().min(1, "Rating must be between 1 and 5.").max(5, "Rating must be between 1 and 5."),
  durationMinutes: z.number({ error: "Enter how many minutes the lab took." }).int().min(1, "Duration must be at least 1 minute.").max(1440, "Duration must be under 24 hours."),
});

export type CompletionEffects = {
  attempt: LabAttempt;
  skillsPractised: string[];
  skillsPromoted: string[];
  milestones: { project: string; milestone: string }[];
};

/**
 * Close a lab attempt. This is where modules connect:
 *  - each linked skill gets a practice-history entry and, if it was only being
 *    read about, moves to "practising";
 *  - each project milestone the lab builds toward receives an evidence record;
 *  - weak areas are recalculated from the self-rating.
 */
export function completeAttempt(attemptId: number, input: z.input<typeof completeInput>, db: DB = getDb()): CompletionEffects {
  const data = completeInput.parse(input);
  const { attempt, lab } = requireOpen(attemptId, db);
  const unticked = lab.validation.filter((v) => !attempt.checklist[v.id]);
  if (unticked.length) {
    throw new AppError(`${unticked.length} validation ${unticked.length === 1 ? "check is" : "checks are"} not ticked: “${unticked[0].text}”${unticked.length > 1 ? " and others" : ""}. A lab is complete when every check passes.`);
  }

  const effects: CompletionEffects = { attempt, skillsPractised: [], skillsPromoted: [], milestones: [] };
  const completedAt = nowIso();

  db.transaction((tx) => {
    tx.update(labAttempts)
      .set({ status: "completed", completedAt, reflection: data.reflection, selfRating: data.selfRating, durationMinutes: data.durationMinutes })
      .where(eq(labAttempts.id, attemptId))
      .run();

    const linked = tx
      .select({ id: skills.id, name: skills.name, status: skills.status })
      .from(labSkills)
      .innerJoin(skills, eq(skills.id, labSkills.skillId))
      .where(eq(labSkills.labId, lab.id))
      .all();
    for (const skill of linked) {
      effects.skillsPractised.push(skill.name);
      logActivity(tx, {
        type: "lab_completed",
        summary: `Completed lab “${lab.title}” (self-rating ${data.selfRating}/5)`,
        skillId: skill.id,
        category: lab.category,
        refType: "lab_attempt",
        refId: attemptId,
        minutes: data.durationMinutes,
      });
      const promote = skill.status === "not_started" || skill.status === "learning";
      tx.update(skills)
        .set({ lastPractisedAt: today(), ...(promote ? { status: "practising" as const, statusChangedAt: completedAt } : {}) })
        .where(eq(skills.id, skill.id))
        .run();
      if (promote) {
        effects.skillsPromoted.push(skill.name);
        logActivity(tx, { type: "skill_status", summary: `${skill.name}: ${SKILL_STATUS_LABEL[skill.status]} → Practising (lab completed)`, skillId: skill.id, refType: "skill", refId: skill.id });
      }
    }
    if (linked.length === 0) {
      logActivity(tx, { type: "lab_completed", summary: `Completed lab “${lab.title}” (self-rating ${data.selfRating}/5)`, category: lab.category, refType: "lab_attempt", refId: attemptId, minutes: data.durationMinutes });
    }

    const targets = tx
      .select({ milestoneId: projectMilestones.id, milestone: projectMilestones.title, status: projectMilestones.status, projectId: projects.id, project: projects.title })
      .from(milestoneLabs)
      .innerJoin(projectMilestones, eq(projectMilestones.id, milestoneLabs.milestoneId))
      .innerJoin(projects, eq(projects.id, projectMilestones.projectId))
      .where(eq(milestoneLabs.labId, lab.id))
      .all();
    for (const t of targets) {
      tx.insert(evidence)
        .values({
          kind: "note",
          source: "lab",
          title: `Lab completed: ${lab.title}`,
          note: `Self-rating ${data.selfRating}/5 after ${data.durationMinutes} minutes. Reflection: ${data.reflection.slice(0, 400)}`,
          labAttemptId: attemptId,
          projectId: t.projectId,
          milestoneId: t.milestoneId,
          createdAt: completedAt,
        })
        .run();
      if (t.status === "todo") tx.update(projectMilestones).set({ status: "in_progress" }).where(eq(projectMilestones.id, t.milestoneId)).run();
      effects.milestones.push({ project: t.project, milestone: t.milestone });
    }
  });

  recomputeWeakAreas(db);
  effects.attempt = db.select().from(labAttempts).where(eq(labAttempts.id, attemptId)).get()!;
  return effects;
}

export function abandonAttempt(attemptId: number, db: DB = getDb()): void {
  requireOpen(attemptId, db);
  db.update(labAttempts).set({ status: "abandoned", completedAt: nowIso() }).where(eq(labAttempts.id, attemptId)).run();
}

/* -------------------------------------------------------------------------- */
/* Custom labs                                                                */
/* -------------------------------------------------------------------------- */

export const labInput = z.object({
  title: z.string().trim().min(5, "Lab title must be at least 5 characters.").max(140),
  category: z.enum(LAB_CATEGORIES, { error: "Choose a category." }),
  difficulty: z.enum(DIFFICULTIES, { error: "Choose a difficulty." }),
  estMinutes: z.number({ error: "Estimated duration is required." }).int().min(5, "Estimated duration must be at least 5 minutes.").max(600),
  summary: z.string().trim().max(600),
  prerequisites: z.array(z.string()).max(12),
  objectives: z.array(z.string()).min(1, "Add at least one learning objective.").max(12),
  tools: z.array(z.string()).max(20),
  steps: z.array(z.object({ title: z.string().min(1), body: z.string(), commands: z.array(z.string()).optional() })).min(1, "Add at least one step."),
  expectedResults: z.array(z.string()).max(12),
  validation: z.array(z.string()).min(1, "Add at least one validation check, so there is a clear definition of done."),
  troubleshooting: z.array(z.object({ problem: z.string(), fix: z.string() })).max(12),
  costNote: z.string().trim().max(600),
  skillIds: z.array(z.number().int().positive()).max(8),
});
export type LabInput = z.infer<typeof labInput>;

/**
 * Parse the "steps" textarea. Steps are separated by a blank line. The first
 * line of a block is the title, lines starting with "$ " are commands, the
 * rest is the explanation.
 */
export function parseSteps(text: string): LabStep[] {
  return text
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((block) => block.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim() !== ""))
    .filter((ls) => ls.length > 0)
    .map((ls) => {
      const commands = ls.slice(1).filter((l) => l.startsWith("$ ")).map((l) => l.slice(2));
      const body = ls.slice(1).filter((l) => !l.startsWith("$ ")).join(" ");
      return { title: ls[0].replace(/^\d+[.)]\s*/, ""), body, ...(commands.length ? { commands } : {}) };
    });
}

/** Parse "problem :: fix" lines. */
export function parseTroubleshooting(text: string): LabTrouble[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [problem, ...rest] = l.split("::");
      return { problem: problem.trim(), fix: rest.join("::").trim() };
    })
    .filter((t) => t.problem && t.fix);
}

export function createLab(input: LabInput, db: DB = getDb()): Lab {
  const data = labInput.parse(input);
  let slug = slugify(data.title) || "lab";
  for (let n = 2; db.select().from(labs).where(eq(labs.slug, slug)).get(); n++) slug = `${slugify(data.title)}-${n}`;
  return db.transaction((tx) => {
    const position = tx.select({ id: labs.id }).from(labs).all().length;
    const lab = tx
      .insert(labs)
      .values({
        slug,
        title: data.title,
        category: data.category,
        difficulty: data.difficulty,
        estMinutes: data.estMinutes,
        summary: data.summary,
        prerequisites: data.prerequisites,
        objectives: data.objectives,
        tools: data.tools,
        steps: data.steps,
        expectedResults: data.expectedResults,
        validation: data.validation.map((text, i) => ({ id: `v${i + 1}`, text })),
        troubleshooting: data.troubleshooting,
        costNote: data.costNote,
        runsLocally: !data.costNote,
        isCustom: true,
        position,
        createdAt: nowIso(),
      })
      .returning()
      .get();
    for (const skillId of new Set(data.skillIds)) {
      if (!tx.select().from(skills).where(eq(skills.id, skillId)).get()) throw notFound("Skill");
      tx.insert(labSkills).values({ labId: lab.id, skillId }).run();
    }
    return lab;
  });
}

export function deleteLab(labId: number, db: DB = getDb()): void {
  const lab = db.select().from(labs).where(eq(labs.id, labId)).get();
  if (!lab) throw notFound("Lab");
  if (!lab.isCustom) throw new AppError("Starter labs cannot be deleted because skills and project milestones refer to them.");
  db.delete(labs).where(eq(labs.id, labId)).run();
}
