import { and, asc, eq } from "drizzle-orm";
import { getDb, type DB } from "@/db/client";
import {
  evidence,
  labAttempts,
  labs,
  milestoneLabs,
  projectMilestones,
  projectRequirements,
  projects,
  PROJECT_STATUSES,
  REQUIREMENT_SECTIONS,
  taskDependencies,
  tasks,
  WORK_STATUSES,
  type ProjectStatus,
  type RequirementSection,
  type WorkStatus,
} from "@/db/schema";
import { nowIso, today } from "@/lib/dates";
import { AppError, notFound } from "@/lib/errors";
import { computeScore, rowState, type ProjectScore, type RowState } from "@/lib/project-score";
import { isHttpUrl, slugify } from "@/lib/utils";
import { logActivity } from "./activity";

export type Project = typeof projects.$inferSelect;
export type Requirement = typeof projectRequirements.$inferSelect;
export type Milestone = typeof projectMilestones.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type EvidenceRow = typeof evidence.$inferSelect;

export type TaskView = Task & { dependsOn: { id: number; title: string; done: boolean }[]; blocked: boolean };
export type RequirementView = Requirement & { state: RowState; evidence: EvidenceRow[] };

function loadProjectData(project: Project, db: DB) {
  const reqs = db.select().from(projectRequirements).where(eq(projectRequirements.projectId, project.id)).orderBy(asc(projectRequirements.position), asc(projectRequirements.id)).all();
  const milestones = db.select().from(projectMilestones).where(eq(projectMilestones.projectId, project.id)).orderBy(asc(projectMilestones.position), asc(projectMilestones.id)).all();
  const taskRows = db.select().from(tasks).where(eq(tasks.projectId, project.id)).orderBy(asc(tasks.position), asc(tasks.id)).all();
  const allEvidence = db.select().from(evidence).where(eq(evidence.projectId, project.id)).orderBy(asc(evidence.id)).all();
  const deps = taskRows.length ? db.select().from(taskDependencies).all() : [];
  const byTask = new Map(taskRows.map((t) => [t.id, t]));

  const ctx = { repoUrl: project.repoUrl, milestonesTotal: milestones.length, milestonesDone: milestones.filter((m) => m.status === "done").length };
  const requirements: RequirementView[] = reqs.map((r) => {
    const ev = allEvidence.filter((e) => e.requirementId === r.id);
    return { ...r, evidence: ev, state: rowState({ ...r, evidenceCount: ev.length }, ctx) };
  });
  const score = computeScore(
    reqs.map((r) => ({ ...r, evidenceCount: allEvidence.filter((e) => e.requirementId === r.id).length })),
    ctx,
  );
  const taskViews: TaskView[] = taskRows.map((t) => {
    const dependsOn = deps
      .filter((d) => d.taskId === t.id)
      .map((d) => byTask.get(d.dependsOnTaskId))
      .filter((d): d is Task => Boolean(d))
      .map((d) => ({ id: d.id, title: d.title, done: d.status === "done" }));
    return { ...t, dependsOn, blocked: t.status !== "done" && dependsOn.some((d) => !d.done) };
  });
  return { requirements, milestones, tasks: taskViews, evidence: allEvidence, score, ctx };
}

export type ProjectListItem = Project & {
  score: ProjectScore;
  milestonesDone: number;
  milestonesTotal: number;
  tasksDone: number;
  tasksTotal: number;
  nextTask: TaskView | null;
};

export function listProjects(db: DB = getDb()): ProjectListItem[] {
  return db
    .select()
    .from(projects)
    .orderBy(asc(projects.position), asc(projects.id))
    .all()
    .map((p) => {
      const d = loadProjectData(p, db);
      return {
        ...p,
        score: d.score,
        milestonesDone: d.ctx.milestonesDone,
        milestonesTotal: d.ctx.milestonesTotal,
        tasksDone: d.tasks.filter((t) => t.status === "done").length,
        tasksTotal: d.tasks.length,
        nextTask: d.tasks.find((t) => t.status === "in_progress") ?? d.tasks.find((t) => t.status === "todo" && !t.blocked) ?? null,
      };
    });
}

export function getProject(slug: string, db: DB = getDb()) {
  const project = db.select().from(projects).where(eq(projects.slug, slug)).get();
  if (!project) return null;
  const d = loadProjectData(project, db);
  const labLinks = d.milestones.length
    ? db
        .select({ milestoneId: milestoneLabs.milestoneId, labId: labs.id, slug: labs.slug, title: labs.title })
        .from(milestoneLabs)
        .innerJoin(labs, eq(labs.id, milestoneLabs.labId))
        .all()
        .filter((l) => d.milestones.some((m) => m.id === l.milestoneId))
    : [];
  const completedLabIds = new Set(
    db
      .select({ labId: labAttempts.labId })
      .from(labAttempts)
      .where(eq(labAttempts.status, "completed"))
      .all()
      .map((a) => a.labId),
  );
  const milestones = d.milestones.map((m) => ({
    ...m,
    tasks: d.tasks.filter((t) => t.milestoneId === m.id),
    labs: labLinks.filter((l) => l.milestoneId === m.id).map((l) => ({ slug: l.slug, title: l.title, done: completedLabIds.has(l.labId) })),
    evidence: d.evidence.filter((e) => e.milestoneId === m.id),
  }));
  return {
    project,
    requirements: d.requirements,
    milestones,
    tasks: d.tasks,
    unassignedTasks: d.tasks.filter((t) => !t.milestoneId),
    evidence: d.evidence,
    generalEvidence: d.evidence.filter((e) => !e.requirementId && !e.milestoneId),
    score: d.score,
  };
}

function requireProject(id: number, db: DB): Project {
  const p = db.select().from(projects).where(eq(projects.id, id)).get();
  if (!p) throw notFound("Project");
  return p;
}

/* ------------------------------ project fields ----------------------------- */

export function updateProjectMeta(id: number, input: { status: ProjectStatus; repoUrl: string; liveUrl: string; targetDate: string | null }, db: DB = getDb()): Project {
  const project = requireProject(id, db);
  if (!PROJECT_STATUSES.includes(input.status)) throw new AppError("Unknown project status.");
  if (input.repoUrl && !isHttpUrl(input.repoUrl)) throw new AppError("Repository link must be a full http(s) URL.");
  if (input.liveUrl && !isHttpUrl(input.liveUrl)) throw new AppError("Live link must be a full http(s) URL.");
  if (input.status === "completed") {
    const d = loadProjectData({ ...project, repoUrl: input.repoUrl }, db);
    const open = d.milestones.filter((m) => m.status !== "done").length;
    const problems: string[] = [];
    if (!input.repoUrl) problems.push("link the repository");
    if (open) problems.push(`finish ${open} open ${open === 1 ? "milestone" : "milestones"}`);
    if (problems.length) throw new AppError(`A project is completed when the work can be inspected. First ${problems.join(" and ")}.`);
  }
  const now = today();
  db.transaction((tx) => {
    tx.update(projects)
      .set({
        status: input.status,
        repoUrl: input.repoUrl,
        liveUrl: input.liveUrl,
        targetDate: input.targetDate,
        startedAt: project.startedAt ?? (input.status === "active" || input.status === "completed" ? now : null),
        completedAt: input.status === "completed" ? (project.completedAt ?? now) : null,
      })
      .where(eq(projects.id, id))
      .run();
    if (project.status !== input.status) {
      logActivity(tx, { type: "project", summary: `${project.title}: ${project.status} → ${input.status}`, refType: "project", refId: id });
    }
  });
  return requireProject(id, db);
}

export function updateProjectDocs(id: number, input: { summary: string; architecture: string; implementation: string }, db: DB = getDb()): void {
  requireProject(id, db);
  if (input.architecture.length > 40_000 || input.implementation.length > 40_000) throw new AppError("Each section is limited to 40,000 characters.");
  db.update(projects).set({ summary: input.summary.trim(), architecture: input.architecture, implementation: input.implementation }).where(eq(projects.id, id)).run();
}

export function createProject(input: { title: string; summary: string; stack: string[] }, db: DB = getDb()): Project {
  const title = input.title.trim();
  if (title.length < 4) throw new AppError("Project title must be at least 4 characters.");
  let slug = slugify(title) || "project";
  for (let n = 2; db.select().from(projects).where(eq(projects.slug, slug)).get(); n++) slug = `${slugify(title)}-${n}`;
  return db.transaction((tx) => {
    const position = tx.select({ id: projects.id }).from(projects).all().length;
    const project = tx
      .insert(projects)
      .values({ slug, title, summary: input.summary.trim(), stack: input.stack, kind: "custom", status: "planned", position, createdAt: nowIso() })
      .returning()
      .get();
    // Every project starts with the same honest baseline. Add project-specific rows afterwards.
    const base: { section: RequirementSection; text: string; weight: number; requiresEvidence?: boolean; autoKey?: string }[] = [
      { section: "requirement", text: "Public repository linked on this project", weight: 1, autoKey: "repo_url" },
      { section: "testing", text: "Automated checks run on every change", weight: 2, requiresEvidence: true },
      { section: "security", text: "No secrets in the repository or its history", weight: 2 },
      { section: "documentation", text: "README with purpose, architecture and quick start", weight: 2 },
      { section: "rubric", text: "Every milestone is marked done", weight: 1, autoKey: "all_milestones" },
      { section: "rubric", text: "Someone else can run it using only the README", weight: 2, requiresEvidence: true },
    ];
    base.forEach((r, i) => tx.insert(projectRequirements).values({ projectId: project.id, section: r.section, text: r.text, weight: r.weight, requiresEvidence: r.requiresEvidence ?? false, autoKey: r.autoKey ?? null, position: i }).run());
    return project;
  });
}

export function deleteProject(id: number, db: DB = getDb()): void {
  const project = requireProject(id, db);
  if (project.kind !== "custom") throw new AppError("Starter projects cannot be deleted. Set the status to Paused if you do not plan to build one.");
  db.delete(projects).where(eq(projects.id, id)).run();
}

/* ------------------------------- requirements ------------------------------ */

export function setRequirementDone(id: number, done: boolean, db: DB = getDb()): { state: RowState } {
  const req = db.select().from(projectRequirements).where(eq(projectRequirements.id, id)).get();
  if (!req) throw notFound("Requirement");
  if (req.autoKey) throw new AppError("This row is verified automatically from project data and cannot be ticked by hand.");
  db.update(projectRequirements)
    .set({ done, doneAt: done ? nowIso() : null })
    .where(eq(projectRequirements.id, id))
    .run();
  const evidenceCount = db.select({ id: evidence.id }).from(evidence).where(eq(evidence.requirementId, id)).all().length;
  return { state: rowState({ ...req, done, evidenceCount }, { repoUrl: "", milestonesDone: 0, milestonesTotal: 0 }) };
}

export function addRequirement(projectId: number, input: { section: RequirementSection; text: string; weight: number; requiresEvidence: boolean }, db: DB = getDb()): Requirement {
  requireProject(projectId, db);
  if (!REQUIREMENT_SECTIONS.includes(input.section)) throw new AppError("Unknown checklist section.");
  const text = input.text.trim();
  if (text.length < 6) throw new AppError("Describe the requirement in at least 6 characters.");
  if (!Number.isInteger(input.weight) || input.weight < 1 || input.weight > 3) throw new AppError("Weight must be 1, 2 or 3.");
  const position = db.select({ id: projectRequirements.id }).from(projectRequirements).where(eq(projectRequirements.projectId, projectId)).all().length;
  return db.insert(projectRequirements).values({ projectId, section: input.section, text, weight: input.weight, requiresEvidence: input.requiresEvidence, position }).returning().get();
}

export function deleteRequirement(id: number, db: DB = getDb()): void {
  const req = db.select().from(projectRequirements).where(eq(projectRequirements.id, id)).get();
  if (!req) throw notFound("Requirement");
  if (req.key) throw new AppError("Starter checklist rows cannot be deleted. Rows you add yourself can.");
  db.delete(projectRequirements).where(eq(projectRequirements.id, id)).run();
}

/* -------------------------------- milestones ------------------------------- */

export function setMilestoneStatus(id: number, status: WorkStatus, db: DB = getDb()): void {
  const ms = db.select().from(projectMilestones).where(eq(projectMilestones.id, id)).get();
  if (!ms) throw notFound("Milestone");
  if (!WORK_STATUSES.includes(status)) throw new AppError("Unknown status.");
  if (status === "done") {
    const open = db.select().from(tasks).where(eq(tasks.milestoneId, id)).all().filter((t) => t.status !== "done");
    if (open.length) throw new AppError(`This milestone still has ${open.length} open ${open.length === 1 ? "task" : "tasks"}, starting with “${open[0].title}”. Finish or delete them first.`);
  }
  db.transaction((tx) => {
    tx.update(projectMilestones)
      .set({ status, completedAt: status === "done" ? (ms.completedAt ?? nowIso()) : null })
      .where(eq(projectMilestones.id, id))
      .run();
    if (status === "done" && ms.status !== "done") logActivity(tx, { type: "project", summary: `Milestone done: ${ms.title}`, refType: "milestone", refId: id });
  });
}

export function setMilestoneDue(id: number, dueDate: string | null, db: DB = getDb()): void {
  if (!db.select().from(projectMilestones).where(eq(projectMilestones.id, id)).get()) throw notFound("Milestone");
  db.update(projectMilestones).set({ dueDate }).where(eq(projectMilestones.id, id)).run();
}

export function addMilestone(projectId: number, input: { title: string; description: string; dueDate: string | null }, db: DB = getDb()): Milestone {
  requireProject(projectId, db);
  const title = input.title.trim();
  if (title.length < 3) throw new AppError("Milestone title must be at least 3 characters.");
  const position = db.select({ id: projectMilestones.id }).from(projectMilestones).where(eq(projectMilestones.projectId, projectId)).all().length;
  return db.insert(projectMilestones).values({ projectId, title, description: input.description.trim(), dueDate: input.dueDate, position }).returning().get();
}

export function deleteMilestone(id: number, db: DB = getDb()): void {
  const ms = db.select().from(projectMilestones).where(eq(projectMilestones.id, id)).get();
  if (!ms) throw notFound("Milestone");
  if (ms.key) throw new AppError("Starter milestones cannot be deleted.");
  db.delete(projectMilestones).where(eq(projectMilestones.id, id)).run();
}

/* ---------------------------------- tasks ---------------------------------- */

function requireTask(id: number, db: DB): Task {
  const t = db.select().from(tasks).where(eq(tasks.id, id)).get();
  if (!t) throw notFound("Task");
  return t;
}

/** A task cannot be started or finished while something it depends on is still open. */
export function setTaskStatus(id: number, status: WorkStatus, db: DB = getDb()): void {
  const task = requireTask(id, db);
  if (!WORK_STATUSES.includes(status)) throw new AppError("Unknown status.");
  if (status !== "todo") {
    const blockers = db
      .select({ title: tasks.title, status: tasks.status })
      .from(taskDependencies)
      .innerJoin(tasks, eq(tasks.id, taskDependencies.dependsOnTaskId))
      .where(eq(taskDependencies.taskId, id))
      .all()
      .filter((b) => b.status !== "done");
    if (blockers.length) throw new AppError(`“${task.title}” is blocked by ${blockers.length === 1 ? "a task" : `${blockers.length} tasks`} that must be done first: ${blockers.map((b) => `“${b.title}”`).join(", ")}.`);
  }
  db.transaction((tx) => {
    tx.update(tasks)
      .set({ status, completedAt: status === "done" ? (task.completedAt ?? nowIso()) : null })
      .where(eq(tasks.id, id))
      .run();
    if (status === "done" && task.status !== "done") {
      logActivity(tx, { type: "project_task", summary: `Task done: ${task.title}`, skillId: task.skillId, refType: "task", refId: id });
      // Finishing the first task of a planned project means work has started.
      if (task.projectId) {
        const project = tx.select().from(projects).where(eq(projects.id, task.projectId)).get();
        if (project?.status === "planned") tx.update(projects).set({ status: "active", startedAt: project.startedAt ?? today() }).where(eq(projects.id, project.id)).run();
      }
      if (task.milestoneId) {
        const ms = tx.select().from(projectMilestones).where(eq(projectMilestones.id, task.milestoneId)).get();
        if (ms?.status === "todo") tx.update(projectMilestones).set({ status: "in_progress" }).where(eq(projectMilestones.id, ms.id)).run();
      }
    }
  });
}

export function createTask(
  input: { projectId: number | null; milestoneId: number | null; title: string; details: string; priority: number; dueDate: string | null; dependsOn: number[] },
  db: DB = getDb(),
): Task {
  const title = input.title.trim();
  if (title.length < 3) throw new AppError("Task title must be at least 3 characters.");
  if (![1, 2, 3].includes(input.priority)) throw new AppError("Priority must be 1 (high), 2 (normal) or 3 (low).");
  if (input.projectId) requireProject(input.projectId, db);
  if (input.milestoneId) {
    const ms = db.select().from(projectMilestones).where(eq(projectMilestones.id, input.milestoneId)).get();
    if (!ms || ms.projectId !== input.projectId) throw new AppError("That milestone does not belong to this project.");
  }
  return db.transaction((tx) => {
    const position = tx.select({ id: tasks.id }).from(tasks).all().length;
    const task = tx
      .insert(tasks)
      .values({ projectId: input.projectId, milestoneId: input.milestoneId, title, details: input.details.trim(), priority: input.priority, dueDate: input.dueDate, position, createdAt: nowIso() })
      .returning()
      .get();
    for (const dep of new Set(input.dependsOn)) {
      const other = tx.select().from(tasks).where(eq(tasks.id, dep)).get();
      if (!other || other.projectId !== input.projectId) throw new AppError("A task can only depend on tasks in the same project.");
      tx.insert(taskDependencies).values({ taskId: task.id, dependsOnTaskId: dep }).run();
    }
    return task;
  });
}

export function setTaskDue(id: number, dueDate: string | null, db: DB = getDb()): void {
  requireTask(id, db);
  db.update(tasks).set({ dueDate }).where(eq(tasks.id, id)).run();
}

export function deleteTask(id: number, db: DB = getDb()): void {
  const task = requireTask(id, db);
  if (task.key) throw new AppError("Starter tasks cannot be deleted. Mark them done, or leave them if they do not apply.");
  db.delete(tasks).where(eq(tasks.id, id)).run();
}

export function addTaskDependency(taskId: number, dependsOnTaskId: number, db: DB = getDb()): void {
  if (taskId === dependsOnTaskId) throw new AppError("A task cannot depend on itself.");
  const task = requireTask(taskId, db);
  const other = requireTask(dependsOnTaskId, db);
  if (task.projectId !== other.projectId) throw new AppError("A task can only depend on tasks in the same project.");
  const edges = db.select().from(taskDependencies).all();
  const stack = [dependsOnTaskId];
  const seen = new Set<number>();
  while (stack.length) {
    const current = stack.pop()!;
    if (current === taskId) throw new AppError("That would create a circular dependency.");
    if (seen.has(current)) continue;
    seen.add(current);
    for (const e of edges) if (e.taskId === current) stack.push(e.dependsOnTaskId);
  }
  db.insert(taskDependencies).values({ taskId, dependsOnTaskId }).onConflictDoNothing().run();
}

export function removeTaskDependency(taskId: number, dependsOnTaskId: number, db: DB = getDb()): void {
  db.delete(taskDependencies)
    .where(and(eq(taskDependencies.taskId, taskId), eq(taskDependencies.dependsOnTaskId, dependsOnTaskId)))
    .run();
}
