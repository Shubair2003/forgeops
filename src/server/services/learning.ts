import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb, type DB } from "@/db/client";
import {
  assessmentAttempts,
  categories,
  evidence,
  labAttempts,
  labSkills,
  labs,
  learningMilestones,
  questions,
  resources,
  roadmaps,
  skillCriteria,
  skillPrerequisites,
  skills,
  SKILL_LEVELS,
  SKILL_STATUSES,
  WORK_STATUSES,
  type SkillStatus,
  type WorkStatus,
} from "@/db/schema";
import { addDays, nowIso, today } from "@/lib/dates";
import { AppError, notFound } from "@/lib/errors";
import { SKILL_STATUS_LABEL } from "@/lib/labels";
import { isHttpUrl, slugify } from "@/lib/utils";
import { logActivity, skillActivity } from "./activity";

export type Skill = typeof skills.$inferSelect;
export type Category = typeof categories.$inferSelect;

/** A prerequisite counts as met once hands-on practice has begun on it. */
export const PREREQ_MET: SkillStatus[] = ["practising", "assessment_pending", "competent", "needs_revision"];
/** A skill quiz is required for competency once this many questions are linked to the skill. */
export const MIN_QUIZ_QUESTIONS = 3;
/** Pass mark for skill quizzes and certification practice. */
export const QUIZ_PASS_MARK = 0.8;
/** First revision is due this many days after a skill becomes competent. */
export const FIRST_REVIEW_DAYS = 30;
export const MAX_REVIEW_DAYS = 180;

/* -------------------------------------------------------------------------- */
/* Roadmap                                                                    */
/* -------------------------------------------------------------------------- */

export type RoadmapSkill = Skill & {
  criteriaDone: number;
  criteriaTotal: number;
  prereqs: { id: number; slug: string; name: string; status: SkillStatus; met: boolean }[];
  ready: boolean;
  labCount: number;
  questionCount: number;
  reviewDue: boolean;
};
export type RoadmapCategory = Category & { skills: RoadmapSkill[]; competent: number; started: number; total: number };

export function listRoadmaps(db: DB = getDb()) {
  return db.select().from(roadmaps).orderBy(desc(roadmaps.isDefault), asc(roadmaps.id)).all();
}

export function listRoadmap(roadmapId?: number, db: DB = getDb()): RoadmapCategory[] {
  const all = listRoadmaps(db);
  const roadmap = roadmapId ? all.find((r) => r.id === roadmapId) : all[0];
  if (!roadmap) return [];
  const cats = db.select().from(categories).where(eq(categories.roadmapId, roadmap.id)).orderBy(asc(categories.position), asc(categories.id)).all();
  const allSkills = db.select().from(skills).orderBy(asc(skills.position), asc(skills.id)).all();
  const byId = new Map(allSkills.map((s) => [s.id, s]));
  const criteria = db.select({ skillId: skillCriteria.skillId, done: skillCriteria.done }).from(skillCriteria).all();
  const prereqRows = db.select().from(skillPrerequisites).all();
  const labLinks = db.select().from(labSkills).all();
  const questionLinks = db.select({ skillId: questions.skillId }).from(questions).all();
  const now = today();

  const count = <T,>(rows: T[], key: (r: T) => number | null) => {
    const m = new Map<number, number>();
    for (const r of rows) {
      const k = key(r);
      if (k != null) m.set(k, (m.get(k) ?? 0) + 1);
    }
    return m;
  };
  const criteriaTotal = count(criteria, (c) => c.skillId);
  const criteriaDone = count(
    criteria.filter((c) => c.done),
    (c) => c.skillId,
  );
  const labCount = count(labLinks, (l) => l.skillId);
  const questionCount = count(questionLinks, (q) => q.skillId);

  return cats.map((cat) => {
    const list = allSkills
      .filter((s) => s.categoryId === cat.id)
      .map((s): RoadmapSkill => {
        const prereqs = prereqRows
          .filter((p) => p.skillId === s.id)
          .map((p) => byId.get(p.prerequisiteId))
          .filter((p): p is Skill => Boolean(p))
          .map((p) => ({ id: p.id, slug: p.slug, name: p.name, status: p.status, met: PREREQ_MET.includes(p.status) }));
        return {
          ...s,
          criteriaDone: criteriaDone.get(s.id) ?? 0,
          criteriaTotal: criteriaTotal.get(s.id) ?? 0,
          prereqs,
          ready: prereqs.every((p) => p.met),
          labCount: labCount.get(s.id) ?? 0,
          questionCount: questionCount.get(s.id) ?? 0,
          reviewDue: s.status === "competent" && !!s.nextReviewAt && s.nextReviewAt <= now,
        };
      });
    return {
      ...cat,
      skills: list,
      total: list.length,
      competent: list.filter((s) => s.status === "competent").length,
      started: list.filter((s) => s.status !== "not_started").length,
    };
  });
}

/** The three steps every skill goes through, derived from its status. */
export type SkillStep = "learn" | "practise" | "prove" | "done";
export function skillStep(status: SkillStatus): SkillStep {
  if (status === "competent") return "done";
  if (status === "practising") return "practise";
  if (status === "assessment_pending" || status === "needs_revision") return "prove";
  return "learn";
}

export type NextUp = { skill: RoadmapSkill; area: RoadmapCategory; kind: "continue" | "start" };

/**
 * The one skill to work on now: the first skill already under way, in roadmap
 * order; otherwise the first skill whose prerequisites are met, preferring the
 * focus area. Null when everything is competent or locked.
 */
export function nextUp(areas: RoadmapCategory[], focusCategoryId: number | null = null): NextUp | null {
  for (const area of areas) {
    const skill = area.skills.find((s) => s.status !== "not_started" && s.status !== "competent");
    if (skill) return { skill, area, kind: "continue" };
  }
  const ordered = [...areas.filter((a) => a.id === focusCategoryId), ...areas.filter((a) => a.id !== focusCategoryId)];
  for (const area of ordered) {
    const skill = area.skills.find((s) => s.status === "not_started" && s.ready);
    if (skill) return { skill, area, kind: "start" };
  }
  return null;
}

/** The skill after this one in roadmap order, for a “Next skill” link. */
export function skillAfter(areas: RoadmapCategory[], skillId: number): RoadmapSkill | null {
  const flat = areas.flatMap((a) => a.skills);
  const i = flat.findIndex((s) => s.id === skillId);
  return i >= 0 ? (flat.slice(i + 1).find((s) => s.status !== "competent") ?? null) : null;
}

export function learningStats(db: DB = getDb()) {
  const rows = db.select({ status: skills.status }).from(skills).all();
  const byStatus = Object.fromEntries(SKILL_STATUSES.map((s) => [s, 0])) as Record<SkillStatus, number>;
  for (const r of rows) byStatus[r.status]++;
  return { total: rows.length, byStatus };
}

/* -------------------------------------------------------------------------- */
/* Competency gate                                                            */
/* -------------------------------------------------------------------------- */

export type GateCheck = { key: "criteria" | "assessment" | "lab"; label: string; required: boolean; met: boolean; detail: string };
export type Gate = { ready: boolean; checks: GateCheck[]; warnings: string[] };

/**
 * What must be true before a skill may be marked competent. Finishing a course
 * or a video is deliberately not on this list.
 */
export function evaluateGate(skillId: number, db: DB = getDb()): Gate {
  const criteria = db.select().from(skillCriteria).where(eq(skillCriteria.skillId, skillId)).all();
  const done = criteria.filter((c) => c.done).length;
  const checks: GateCheck[] = [
    {
      key: "criteria",
      label: "All completion criteria met",
      required: true,
      met: criteria.length > 0 && done === criteria.length,
      detail: criteria.length === 0 ? "This skill has no completion criteria yet. Add at least one." : `${done} of ${criteria.length} ticked`,
    },
  ];

  const questionCount = db.select({ id: questions.id }).from(questions).where(eq(questions.skillId, skillId)).all().length;
  const lastQuiz = db
    .select()
    .from(assessmentAttempts)
    .where(and(eq(assessmentAttempts.skillId, skillId), eq(assessmentAttempts.mode, "skill_quiz")))
    .orderBy(desc(assessmentAttempts.finishedAt), desc(assessmentAttempts.id))
    .all()
    .find((a) => a.finishedAt);
  const quizRequired = questionCount >= MIN_QUIZ_QUESTIONS;
  const quizDetail = lastQuiz
    ? `Last quiz: ${Math.round(((lastQuiz.score ?? 0) / (lastQuiz.maxScore || 1)) * 100)}% on ${lastQuiz.finishedAt!.slice(0, 10)} (pass mark ${QUIZ_PASS_MARK * 100}%)`
    : quizRequired
      ? `No quiz taken yet. ${questionCount} questions available.`
      : `Only ${questionCount} linked ${questionCount === 1 ? "question" : "questions"}, so no quiz is required. Link ${MIN_QUIZ_QUESTIONS} or more in the question bank to enable one.`;
  checks.push({ key: "assessment", label: "Skill quiz passed", required: quizRequired, met: Boolean(lastQuiz?.passed), detail: quizDetail });

  const linkedLabs = db.select({ labId: labSkills.labId }).from(labSkills).where(eq(labSkills.skillId, skillId)).all();
  const labIds = linkedLabs.map((l) => l.labId);
  const completed = labIds.length
    ? db
        .select({ id: labAttempts.id })
        .from(labAttempts)
        .where(and(inArray(labAttempts.labId, labIds), eq(labAttempts.status, "completed")))
        .all().length
    : 0;
  checks.push({
    key: "lab",
    label: "At least one linked lab completed",
    required: labIds.length > 0,
    met: completed > 0,
    detail: labIds.length === 0 ? "No labs are linked to this skill." : completed > 0 ? `${completed} completed ${completed === 1 ? "attempt" : "attempts"} across ${labIds.length} linked ${labIds.length === 1 ? "lab" : "labs"}` : `None of the ${labIds.length} linked ${labIds.length === 1 ? "lab has" : "labs have"} been completed`,
  });

  const prereqs = db
    .select({ name: skills.name, status: skills.status })
    .from(skillPrerequisites)
    .innerJoin(skills, eq(skills.id, skillPrerequisites.prerequisiteId))
    .where(eq(skillPrerequisites.skillId, skillId))
    .all();
  const warnings = prereqs.filter((p) => p.status !== "competent").map((p) => `Prerequisite “${p.name}” is ${SKILL_STATUS_LABEL[p.status].toLowerCase()}, not competent.`);

  return { ready: checks.every((c) => !c.required || c.met), checks, warnings };
}

/* -------------------------------------------------------------------------- */
/* Skill detail                                                               */
/* -------------------------------------------------------------------------- */

export function getSkillBySlug(slug: string, db: DB = getDb()): Skill | undefined {
  return db.select().from(skills).where(eq(skills.slug, slug)).get();
}

export function getSkillDetail(slug: string, db: DB = getDb()) {
  const skill = getSkillBySlug(slug, db);
  if (!skill) return null;
  const category = db.select().from(categories).where(eq(categories.id, skill.categoryId)).get()!;
  const criteria = db.select().from(skillCriteria).where(eq(skillCriteria.skillId, skill.id)).orderBy(asc(skillCriteria.position), asc(skillCriteria.id)).all();
  const resourceRows = db.select().from(resources).where(eq(resources.skillId, skill.id)).orderBy(asc(resources.id)).all();
  const assignments = db.select().from(learningMilestones).where(eq(learningMilestones.skillId, skill.id)).orderBy(asc(learningMilestones.id)).all();
  const prereqs = db
    .select({ id: skills.id, slug: skills.slug, name: skills.name, status: skills.status })
    .from(skillPrerequisites)
    .innerJoin(skills, eq(skills.id, skillPrerequisites.prerequisiteId))
    .where(eq(skillPrerequisites.skillId, skill.id))
    .all();
  const unlocks = db
    .select({ id: skills.id, slug: skills.slug, name: skills.name, status: skills.status })
    .from(skillPrerequisites)
    .innerJoin(skills, eq(skills.id, skillPrerequisites.skillId))
    .where(eq(skillPrerequisites.prerequisiteId, skill.id))
    .all();
  const labRows = db
    .select({ id: labs.id, slug: labs.slug, title: labs.title, difficulty: labs.difficulty, estMinutes: labs.estMinutes })
    .from(labSkills)
    .innerJoin(labs, eq(labs.id, labSkills.labId))
    .where(eq(labSkills.skillId, skill.id))
    .orderBy(asc(labs.position))
    .all();
  const attempts = labRows.length
    ? db
        .select({ labId: labAttempts.labId, status: labAttempts.status })
        .from(labAttempts)
        .where(inArray(labAttempts.labId, labRows.map((l) => l.id)))
        .all()
    : [];
  const linkedLabs = labRows.map((l) => ({
    ...l,
    completed: attempts.filter((a) => a.labId === l.id && a.status === "completed").length,
    inProgress: attempts.some((a) => a.labId === l.id && a.status === "in_progress"),
  }));
  const questionCount = db.select({ id: questions.id }).from(questions).where(eq(questions.skillId, skill.id)).all().length;
  const quizzes = db
    .select()
    .from(assessmentAttempts)
    .where(and(eq(assessmentAttempts.skillId, skill.id), eq(assessmentAttempts.mode, "skill_quiz")))
    .orderBy(desc(assessmentAttempts.id))
    .limit(5)
    .all();
  const skillEvidence = db.select().from(evidence).where(eq(evidence.skillId, skill.id)).orderBy(desc(evidence.id)).all();
  return {
    skill,
    category,
    criteria,
    resources: resourceRows,
    assignments,
    prereqs: prereqs.map((p) => ({ ...p, met: PREREQ_MET.includes(p.status) })),
    unlocks,
    labs: linkedLabs,
    questionCount,
    quizzes,
    evidence: skillEvidence,
    gate: evaluateGate(skill.id, db),
    activity: skillActivity(skill.id, 15, db),
    reviewDue: skill.status === "competent" && !!skill.nextReviewAt && skill.nextReviewAt <= today(),
  };
}

function requireSkill(id: number, db: DB): Skill {
  const skill = db.select().from(skills).where(eq(skills.id, id)).get();
  if (!skill) throw notFound("Skill");
  return skill;
}

/* -------------------------------------------------------------------------- */
/* Status, criteria, notes, review                                            */
/* -------------------------------------------------------------------------- */

export function setSkillStatus(skillId: number, status: SkillStatus, db: DB = getDb()): Skill {
  if (!SKILL_STATUSES.includes(status)) throw new AppError("Unknown status.");
  const skill = requireSkill(skillId, db);
  if (skill.status === status) return skill;
  if (status === "competent") {
    const gate = evaluateGate(skillId, db);
    if (!gate.ready) {
      const missing = gate.checks.filter((c) => c.required && !c.met).map((c) => `${c.label} (${c.detail})`);
      throw new AppError(`“${skill.name}” cannot be marked competent yet. Still needed: ${missing.join("; ")}.`);
    }
  }
  const now = today();
  db.transaction((tx) => {
    tx.update(skills)
      .set({
        status,
        statusChangedAt: nowIso(),
        ...(status === "competent" ? { nextReviewAt: addDays(now, FIRST_REVIEW_DAYS), reviewIntervalDays: FIRST_REVIEW_DAYS, lastReviewedAt: now } : {}),
      })
      .where(eq(skills.id, skillId))
      .run();
    logActivity(tx, { type: "skill_status", summary: `${skill.name}: ${SKILL_STATUS_LABEL[skill.status]} → ${SKILL_STATUS_LABEL[status]}`, skillId, refType: "skill", refId: skillId });
  });
  return requireSkill(skillId, db);
}

/**
 * Tick or untick a completion criterion. Unticking a criterion on a competent
 * skill moves the skill to "needs revision", because the claim no longer holds.
 */
export function setCriterion(criterionId: number, done: boolean, evidenceNote: string | undefined, db: DB = getDb()): { demoted: boolean; allDone: boolean; skill: Skill } {
  const criterion = db.select().from(skillCriteria).where(eq(skillCriteria.id, criterionId)).get();
  if (!criterion) throw notFound("Criterion");
  const skill = requireSkill(criterion.skillId, db);
  let demoted = false;
  db.transaction((tx) => {
    tx.update(skillCriteria)
      .set({ done, doneAt: done ? nowIso() : null, ...(evidenceNote !== undefined ? { evidenceNote } : {}) })
      .where(eq(skillCriteria.id, criterionId))
      .run();
    if (done !== criterion.done) {
      logActivity(tx, { type: "criterion", summary: `${done ? "Met" : "Reopened"}: ${criterion.text}`, skillId: skill.id, refType: "skill", refId: skill.id });
    }
    if (!done && skill.status === "competent") {
      demoted = true;
      tx.update(skills).set({ status: "needs_revision", statusChangedAt: nowIso() }).where(eq(skills.id, skill.id)).run();
      logActivity(tx, { type: "skill_status", summary: `${skill.name}: Competent → Needs revision (a completion criterion was reopened)`, skillId: skill.id, refType: "skill", refId: skill.id });
    }
    // First real progress on an untouched skill moves it to "learning".
    if (done && skill.status === "not_started") {
      tx.update(skills).set({ status: "learning", statusChangedAt: nowIso() }).where(eq(skills.id, skill.id)).run();
    }
  });
  const all = db.select({ done: skillCriteria.done }).from(skillCriteria).where(eq(skillCriteria.skillId, skill.id)).all();
  return { demoted, allDone: all.every((c) => c.done), skill: requireSkill(skill.id, db) };
}

export function addCriterion(skillId: number, text: string, db: DB = getDb()) {
  requireSkill(skillId, db);
  const clean = text.trim();
  if (clean.length < 8) throw new AppError("Write the criterion as something you can check, for example “Deploy X without notes”. At least 8 characters.");
  if (clean.length > 300) throw new AppError("A criterion must be 300 characters or fewer.");
  const position = db.select({ id: skillCriteria.id }).from(skillCriteria).where(eq(skillCriteria.skillId, skillId)).all().length;
  return db.insert(skillCriteria).values({ skillId, text: clean, position }).returning().get();
}

export function deleteCriterion(criterionId: number, db: DB = getDb()): void {
  const criterion = db.select().from(skillCriteria).where(eq(skillCriteria.id, criterionId)).get();
  if (!criterion) throw notFound("Criterion");
  const remaining = db.select({ id: skillCriteria.id }).from(skillCriteria).where(eq(skillCriteria.skillId, criterion.skillId)).all().length;
  if (remaining <= 1) throw new AppError("Every skill needs at least one completion criterion. Add another before deleting this one.");
  db.delete(skillCriteria).where(eq(skillCriteria.id, criterionId)).run();
}

export function updateSkillNotes(skillId: number, notes: string, db: DB = getDb()): void {
  requireSkill(skillId, db);
  if (notes.length > 50_000) throw new AppError("Notes are limited to 50,000 characters.");
  db.update(skills).set({ notes }).where(eq(skills.id, skillId)).run();
}

export function setSelfRating(skillId: number, rating: number, db: DB = getDb()): void {
  requireSkill(skillId, db);
  if (!Number.isInteger(rating) || rating < 0 || rating > 5) throw new AppError("Self-rating must be a whole number from 0 to 5.");
  db.update(skills).set({ selfRating: rating }).where(eq(skills.id, skillId)).run();
}

/**
 * Record a revision. "solid" doubles the interval (up to 180 days).
 * "shaky" moves the skill to "needs revision" with a one-week follow-up.
 */
export function recordSkillReview(skillId: number, outcome: "solid" | "shaky", db: DB = getDb()): Skill {
  const skill = requireSkill(skillId, db);
  const now = today();
  db.transaction((tx) => {
    if (outcome === "solid") {
      const interval = Math.min(MAX_REVIEW_DAYS, Math.max(FIRST_REVIEW_DAYS, skill.reviewIntervalDays * 2 || FIRST_REVIEW_DAYS));
      tx.update(skills)
        .set({ lastReviewedAt: now, reviewIntervalDays: interval, nextReviewAt: addDays(now, interval) })
        .where(eq(skills.id, skillId))
        .run();
      logActivity(tx, { type: "review", summary: `Revised ${skill.name}: still solid. Next review in ${interval} days.`, skillId });
    } else {
      tx.update(skills)
        .set({ lastReviewedAt: now, reviewIntervalDays: 7, nextReviewAt: addDays(now, 7), status: "needs_revision", statusChangedAt: nowIso() })
        .where(eq(skills.id, skillId))
        .run();
      logActivity(tx, { type: "review", summary: `Revised ${skill.name}: shaky. Marked as needs revision.`, skillId });
    }
  });
  return requireSkill(skillId, db);
}

/* -------------------------------------------------------------------------- */
/* Resources and assignments                                                  */
/* -------------------------------------------------------------------------- */

export const RESOURCE_KINDS = ["docs", "course", "video", "book", "article", "practice"] as const;

export function addResource(skillId: number, input: { title: string; url: string; kind: string }, db: DB = getDb()) {
  requireSkill(skillId, db);
  const title = input.title.trim();
  const url = input.url.trim();
  if (!title) throw new AppError("Resource title is required.");
  if (url && !isHttpUrl(url)) throw new AppError("Resource link must be a full http(s) URL.");
  if (!RESOURCE_KINDS.includes(input.kind as (typeof RESOURCE_KINDS)[number])) throw new AppError("Unknown resource type.");
  return db.insert(resources).values({ skillId, title, url, kind: input.kind }).returning().get();
}

/** Marking a resource as done never changes the skill's status. Competence is shown by criteria, labs and quizzes. */
export function setResourceCompleted(resourceId: number, completed: boolean, db: DB = getDb()): void {
  const row = db.select().from(resources).where(eq(resources.id, resourceId)).get();
  if (!row) throw notFound("Resource");
  db.update(resources)
    .set({ completed, completedAt: completed ? nowIso() : null })
    .where(eq(resources.id, resourceId))
    .run();
}

export function deleteResource(resourceId: number, db: DB = getDb()): void {
  db.delete(resources).where(eq(resources.id, resourceId)).run();
}

export function addAssignment(skillId: number, input: { title: string; description: string; dueDate: string | null; kind?: "assignment" | "milestone" }, db: DB = getDb()) {
  requireSkill(skillId, db);
  if (!input.title.trim()) throw new AppError("Assignment title is required.");
  return db
    .insert(learningMilestones)
    .values({ skillId, title: input.title.trim(), description: input.description.trim(), dueDate: input.dueDate, kind: input.kind ?? "assignment" })
    .returning()
    .get();
}

export function updateAssignment(id: number, input: { status: WorkStatus; submission: string }, db: DB = getDb()): void {
  const row = db.select().from(learningMilestones).where(eq(learningMilestones.id, id)).get();
  if (!row) throw notFound("Assignment");
  if (!WORK_STATUSES.includes(input.status)) throw new AppError("Unknown status.");
  if (input.status === "done" && !input.submission.trim()) {
    throw new AppError("Add a link or a short note describing what you produced before marking the assignment done.");
  }
  db.transaction((tx) => {
    tx.update(learningMilestones)
      .set({ status: input.status, submission: input.submission.trim(), completedAt: input.status === "done" ? (row.completedAt ?? nowIso()) : null })
      .where(eq(learningMilestones.id, id))
      .run();
    if (input.status === "done" && row.status !== "done") {
      logActivity(tx, { type: "assignment", summary: `Completed assignment: ${row.title}`, skillId: row.skillId, refType: "assignment", refId: id });
    }
  });
}

export function deleteAssignment(id: number, db: DB = getDb()): void {
  db.delete(learningMilestones).where(eq(learningMilestones.id, id)).run();
}

/* -------------------------------------------------------------------------- */
/* Customising the roadmap                                                    */
/* -------------------------------------------------------------------------- */

function uniqueSlug(base: string, exists: (slug: string) => boolean): string {
  const root = slugify(base) || "item";
  let slug = root;
  let n = 2;
  while (exists(slug)) slug = `${root}-${n++}`;
  return slug;
}

export function createRoadmap(input: { name: string; description: string }, db: DB = getDb()) {
  const name = input.name.trim();
  if (name.length < 3) throw new AppError("Roadmap name must be at least 3 characters.");
  const slug = uniqueSlug(name, (s) => Boolean(db.select().from(roadmaps).where(eq(roadmaps.slug, s)).get()));
  return db.insert(roadmaps).values({ slug, name, description: input.description.trim(), createdAt: nowIso() }).returning().get();
}

export function createCategory(input: { roadmapId: number; name: string; description: string }, db: DB = getDb()) {
  const name = input.name.trim();
  if (name.length < 2) throw new AppError("Area name must be at least 2 characters.");
  if (!db.select().from(roadmaps).where(eq(roadmaps.id, input.roadmapId)).get()) throw notFound("Roadmap");
  const slug = uniqueSlug(name, (s) => Boolean(db.select().from(categories).where(eq(categories.slug, s)).get()));
  const position = db.select({ id: categories.id }).from(categories).where(eq(categories.roadmapId, input.roadmapId)).all().length;
  return db.insert(categories).values({ roadmapId: input.roadmapId, slug, name, description: input.description.trim(), position }).returning().get();
}

export const skillInput = z.object({
  categoryId: z.number().int().positive(),
  name: z.string().trim().min(3, "Skill name must be at least 3 characters.").max(120),
  level: z.enum(SKILL_LEVELS),
  description: z.string().trim().max(500),
  objectives: z.array(z.string().trim().min(1)).max(10),
  criteria: z.array(z.string().trim().min(8, "Each completion criterion must be at least 8 characters.")).min(1, "Add at least one measurable completion criterion.").max(12),
});

export function createSkill(input: z.infer<typeof skillInput>, db: DB = getDb()): Skill {
  const data = skillInput.parse(input);
  if (!db.select().from(categories).where(eq(categories.id, data.categoryId)).get()) throw notFound("Roadmap area");
  const slug = uniqueSlug(data.name, (s) => Boolean(getSkillBySlug(s, db)));
  return db.transaction((tx) => {
    const position = tx.select({ id: skills.id }).from(skills).where(eq(skills.categoryId, data.categoryId)).all().length;
    const skill = tx
      .insert(skills)
      .values({ categoryId: data.categoryId, slug, name: data.name, level: data.level, description: data.description, objectives: data.objectives, position, isCustom: true, createdAt: nowIso() })
      .returning()
      .get();
    data.criteria.forEach((text, i) => tx.insert(skillCriteria).values({ skillId: skill.id, text, position: i }).run());
    return skill;
  });
}

export function updateSkill(skillId: number, input: { name: string; level: string; description: string; objectives: string[] }, db: DB = getDb()): void {
  requireSkill(skillId, db);
  const name = input.name.trim();
  if (name.length < 3) throw new AppError("Skill name must be at least 3 characters.");
  if (!SKILL_LEVELS.includes(input.level as (typeof SKILL_LEVELS)[number])) throw new AppError("Unknown level.");
  db.update(skills)
    .set({ name, level: input.level as (typeof SKILL_LEVELS)[number], description: input.description.trim(), objectives: input.objectives.map((o) => o.trim()).filter(Boolean) })
    .where(eq(skills.id, skillId))
    .run();
}

export function deleteSkill(skillId: number, db: DB = getDb()): void {
  const skill = requireSkill(skillId, db);
  if (!skill.isCustom) throw new AppError("Starter skills cannot be deleted because labs, questions and certifications refer to them. You can edit them instead.");
  db.delete(skills).where(eq(skills.id, skillId)).run();
}

export function addPrerequisite(skillId: number, prerequisiteId: number, db: DB = getDb()): void {
  if (skillId === prerequisiteId) throw new AppError("A skill cannot be its own prerequisite.");
  requireSkill(skillId, db);
  requireSkill(prerequisiteId, db);
  // Reject cycles: walk the prerequisite's own prerequisites looking for this skill.
  const edges = db.select().from(skillPrerequisites).all();
  const stack = [prerequisiteId];
  const seen = new Set<number>();
  while (stack.length) {
    const current = stack.pop()!;
    if (current === skillId) throw new AppError("That would create a circular prerequisite chain.");
    if (seen.has(current)) continue;
    seen.add(current);
    for (const e of edges) if (e.skillId === current) stack.push(e.prerequisiteId);
  }
  db.insert(skillPrerequisites).values({ skillId, prerequisiteId }).onConflictDoNothing().run();
}

export function removePrerequisite(skillId: number, prerequisiteId: number, db: DB = getDb()): void {
  db.delete(skillPrerequisites)
    .where(and(eq(skillPrerequisites.skillId, skillId), eq(skillPrerequisites.prerequisiteId, prerequisiteId)))
    .run();
}

export function allSkillOptions(db: DB = getDb()) {
  return db
    .select({ id: skills.id, slug: skills.slug, name: skills.name, category: categories.name, categorySlug: categories.slug })
    .from(skills)
    .innerJoin(categories, eq(categories.id, skills.categoryId))
    .orderBy(asc(categories.position), asc(skills.position))
    .all();
}
