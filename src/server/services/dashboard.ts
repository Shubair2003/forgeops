import { and, asc, eq, gte } from "drizzle-orm";
import { getDb, type DB } from "@/db/client";
import { activityLog, assessmentAnswers, careerGoals, labAttempts, learningMilestones, progressSnapshots, projectMilestones, projects, skillCriteria, skills, tasks } from "@/db/schema";
import { addDays, today, weekStart } from "@/lib/dates";
import { buildPriorities, type Priority, type Snapshot } from "@/lib/priorities";
import { recentActivity } from "./activity";
import { applicationStats, upcomingInterviews } from "./career";
import { listCertifications } from "./certifications";
import { interviewReadiness, listWeakAreas } from "./interview";
import { labStats, listLabs } from "./labs";
import { evaluateGate, learningStats, listRoadmap } from "./learning";
import { getPlan, getWeeklyObjectives } from "./plan";
import { getProfile } from "./profile";
import { listProjects } from "./projects";

/** Minutes of logged study since a date. One activity (a lab, a quiz) is counted once even when it touches several skills. */
export function studyMinutesSince(since: string, db: DB = getDb()): number {
  const rows = db
    .select({ type: activityLog.type, refType: activityLog.refType, refId: activityLog.refId, minutes: activityLog.minutes, id: activityLog.id })
    .from(activityLog)
    .where(gte(activityLog.at, since))
    .all();
  const seen = new Map<string, number>();
  for (const r of rows) {
    if (!r.minutes) continue;
    const key = r.refId != null ? `${r.type}:${r.refType}:${r.refId}` : `row:${r.id}`;
    seen.set(key, Math.max(seen.get(key) ?? 0, r.minutes));
  }
  return [...seen.values()].reduce((a, b) => a + b, 0);
}

export type Deadline = { date: string; title: string; kind: string; href: string };

export function upcomingDeadlines(days = 30, db: DB = getDb()): Deadline[] {
  const now = today();
  const until = addDays(now, days);
  const out: Deadline[] = [];
  const inWindow = (d: string | null): d is string => Boolean(d && d.slice(0, 10) <= until);

  const projectRows = db.select().from(projects).all();
  const slugOf = new Map(projectRows.map((p) => [p.id, p.slug]));
  for (const t of db.select().from(tasks).all()) {
    if (t.status !== "done" && inWindow(t.dueDate)) out.push({ date: t.dueDate, title: t.title, kind: "Task", href: t.projectId ? `/projects/${slugOf.get(t.projectId)}?tab=plan` : "/plan" });
  }
  for (const m of db.select().from(projectMilestones).all()) {
    if (m.status !== "done" && inWindow(m.dueDate)) out.push({ date: m.dueDate, title: m.title, kind: "Milestone", href: `/projects/${slugOf.get(m.projectId)}?tab=plan` });
  }
  for (const p of projectRows) {
    if (p.status !== "completed" && inWindow(p.targetDate)) out.push({ date: p.targetDate, title: p.title, kind: "Project target", href: `/projects/${p.slug}` });
  }
  for (const c of listCertifications(db)) {
    if (c.status !== "passed" && inWindow(c.examDate)) out.push({ date: c.examDate, title: `${c.code} exam`, kind: "Exam", href: `/certifications/${c.code.toLowerCase()}` });
  }
  for (const s of upcomingInterviews(db)) {
    if (inWindow(s.scheduledAt)) out.push({ date: s.scheduledAt.slice(0, 10), title: `${s.name}: ${s.company}`, kind: "Interview", href: `/career/applications/${s.applicationId}` });
  }
  for (const g of db.select().from(careerGoals).where(eq(careerGoals.status, "active")).all()) {
    if (inWindow(g.targetDate)) out.push({ date: g.targetDate, title: g.title, kind: "Goal", href: "/career/goals" });
  }
  const skillSlug = new Map(db.select({ id: skills.id, slug: skills.slug }).from(skills).all().map((s) => [s.id, s.slug]));
  for (const a of db.select().from(learningMilestones).all()) {
    if (a.status !== "done" && inWindow(a.dueDate)) out.push({ date: a.dueDate, title: a.title, kind: "Assignment", href: `/learning/${skillSlug.get(a.skillId)}` });
  }
  for (const f of applicationStats(db).followUps) {
    out.push({ date: f.nextActionDate!, title: `${f.company}: ${f.nextStep || "follow up"}`, kind: "Follow-up", href: `/career/applications/${f.id}` });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Everything the priority engine needs, read from live data. */
export function buildSnapshot(db: DB = getDb()): Snapshot {
  const now = today();
  const profile = getProfile(db);
  const roadmap = listRoadmap(undefined, db);
  const allSkills = roadmap.flatMap((c) => c.skills.map((s) => ({ ...s, area: c.name, areaId: c.id })));
  const readiness = interviewReadiness(db);
  const apps = applicationStats(db);
  const labList = listLabs({}, db);
  const projectList = listProjects(db);

  const criteria = db.select().from(skillCriteria).orderBy(asc(skillCriteria.position), asc(skillCriteria.id)).all();
  const active = allSkills.filter((s) => ["learning", "practising", "assessment_pending"].includes(s.status));

  const readyForQuiz: Snapshot["readyForQuiz"] = [];
  const gateReady: Snapshot["gateReady"] = [];
  const inProgressSkills: Snapshot["inProgressSkills"] = [];
  for (const s of active) {
    const gate = evaluateGate(s.id, db);
    if (gate.ready) {
      gateReady.push({ slug: s.slug, name: s.name });
      continue;
    }
    const criteriaMet = gate.checks.find((c) => c.key === "criteria")?.met;
    const quiz = gate.checks.find((c) => c.key === "assessment");
    if (criteriaMet && quiz?.required && !quiz.met) {
      readyForQuiz.push({ slug: s.slug, name: s.name });
      continue;
    }
    inProgressSkills.push({
      slug: s.slug,
      name: s.name,
      nextCriterion: criteria.find((c) => c.skillId === s.id && !c.done)?.text ?? null,
      criteriaDone: s.criteriaDone,
      criteriaTotal: s.criteriaTotal,
    });
  }

  // The user's chosen focus area comes first when suggesting what to start next.
  const notStarted = allSkills.filter((s) => s.status === "not_started" && s.ready);
  const nextSkills = [...notStarted.filter((s) => s.areaId === profile.focusCategoryId), ...notStarted.filter((s) => s.areaId !== profile.focusCategoryId)]
    .slice(0, 3)
    .map((s) => ({ slug: s.slug, name: s.name, area: s.area }));

  const practising = new Set(allSkills.filter((s) => ["learning", "practising"].includes(s.status)).map((s) => s.name));
  const recommendedLabs = labList
    .filter((l) => l.completed === 0 && !l.inProgressAttemptId && l.requires.every((r) => r.done))
    .map((l) => ({ lab: l, forSkill: l.skillNames.find((n) => practising.has(n)) }))
    .filter((x): x is { lab: (typeof labList)[number]; forSkill: string } => Boolean(x.forSkill))
    .map((x) => ({ slug: x.lab.slug, title: x.lab.title, estMinutes: x.lab.estMinutes, forSkill: x.forSkill }));

  const projectTasks = projectList
    .filter((p) => p.status === "active" && p.nextTask)
    .map((p) => ({ projectSlug: p.slug, projectTitle: p.title, taskTitle: p.nextTask!.title, dueDate: p.nextTask!.dueDate, inProgress: p.nextTask!.status === "in_progress" }));

  const weak = listWeakAreas(db).map((w) => ({
    label: w.scope === "skill" ? (w.skillName ?? "Skill") : (readiness.categories.find((c) => c.category === w.category)?.label ?? w.category),
    href: w.scope === "skill" && w.skillSlug ? `/learning/${w.skillSlug}` : `/interview/start?mode=practice&category=${w.category}`,
    accuracy: w.accuracy,
    reason: w.reason,
  }));

  const certs = listCertifications(db)
    .filter((c) => c.examDate && c.status !== "passed")
    .map((c) => {
      const weakest = c.domains.filter((d) => d.total > 0).sort((a, b) => a.competent / a.total - b.competent / b.total)[0];
      return { code: c.code, examDate: c.examDate!, weakestDomain: weakest?.name ?? null };
    });

  return {
    today: now,
    dueQuestions: readiness.due,
    dueCategories: readiness.categories.filter((c) => c.due > 0).sort((a, b) => b.due - a.due).map((c) => c.label),
    upcomingInterviews: upcomingInterviews(db).map((s) => ({ applicationId: s.applicationId, company: s.company, stage: s.name, date: s.scheduledAt! })),
    followUps: apps.followUps.map((f) => ({ id: f.id, company: f.company, role: f.role, nextStep: f.nextStep, nextActionDate: f.nextActionDate! })),
    staleApplications: apps.stale.length,
    labsInProgress: labList.filter((l) => l.inProgressAttemptId).map((l) => ({ slug: l.slug, title: l.title })),
    recommendedLabs,
    readyForQuiz,
    gateReady,
    needsRevision: allSkills.filter((s) => s.status === "needs_revision").map((s) => ({ slug: s.slug, name: s.name })),
    reviewDue: allSkills.filter((s) => s.reviewDue).map((s) => ({ slug: s.slug, name: s.name, nextReviewAt: s.nextReviewAt! })),
    weak,
    inProgressSkills,
    nextSkills,
    projectTasks,
    activeProjects: projectList.filter((p) => p.status === "active").length,
    certs,
    profileIncomplete: !profile.name || !profile.location || !profile.weeklyStudyHours,
  };
}

export function getPriorities(db: DB = getDb()): Priority[] {
  return buildPriorities(buildSnapshot(db));
}

export type ProgressComponent = { key: string; label: string; value: number; max: number; unit: string; href: string; how: string };

/**
 * Career progress as four counted measures. The headline figure is their plain
 * average, and the page shows each one with how it was calculated.
 */
export function careerProgress(db: DB = getDb()): { components: ProgressComponent[]; overall: number } {
  const learn = learningStats(db);
  const lab = labStats(db);
  const readiness = interviewReadiness(db);
  const flagships = listProjects(db).filter((p) => p.kind === "flagship");
  const earned = flagships.reduce((n, p) => n + p.score.earned, 0);
  const possible = flagships.reduce((n, p) => n + p.score.possible, 0);
  const components: ProgressComponent[] = [
    { key: "skills", label: "Skills", value: learn.byStatus.competent, max: learn.total, unit: "skills", href: "/learning", how: "Skills marked competent after passing the competency gate (criteria, quiz, lab), out of all roadmap skills." },
    { key: "labs", label: "Labs", value: lab.completed, max: lab.total, unit: "labs", href: "/labs", how: "Labs with at least one completed attempt, out of all labs. An attempt completes only when every validation check is ticked." },
    { key: "projects", label: "Projects", value: earned, max: possible, unit: "points", href: "/projects", how: "Weighted checklist points verified across the three flagship projects. Rows needing evidence count only once evidence is attached." },
    { key: "interview", label: "Interview", value: readiness.correct, max: readiness.total, unit: "questions", href: "/interview", how: "Questions answered correctly the last time they were asked, out of the whole question bank." },
  ];
  const ratios = components.map((c) => (c.max ? c.value / c.max : 0));
  return { components, overall: Math.round((ratios.reduce((a, b) => a + b, 0) / ratios.length) * 100) };
}

/** Store today's measured figures (one row per day, updated in place) and return the history. */
export function recordProgressSnapshot(db: DB = getDb()) {
  const { components, overall } = careerProgress(db);
  const pctOf = (key: string) => {
    const c = components.find((x) => x.key === key);
    return c && c.max ? Math.round((c.value / c.max) * 100) : 0;
  };
  const row = { date: today(), overall, skills: pctOf("skills"), labs: pctOf("labs"), projects: pctOf("projects"), interview: pctOf("interview") };
  db.insert(progressSnapshots).values(row).onConflictDoUpdate({ target: progressSnapshots.date, set: row }).run();
  return db.select().from(progressSnapshots).orderBy(asc(progressSnapshots.date)).all().slice(-120);
}

/** Minutes studied and applications sent for each of the last `weeks` weeks, from the activity log. */
export function weeklyActivity(weeks = 8, db: DB = getDb()) {
  const thisWeek = weekStart();
  return Array.from({ length: weeks }, (_, i) => {
    const start = addDays(thisWeek, -7 * (weeks - 1 - i));
    const from = new Date(`${start}T00:00:00`).toISOString();
    const to = new Date(`${addDays(start, 7)}T00:00:00`).toISOString();
    return { week: start, minutes: studyMinutesSince(from, db) - studyMinutesSince(to, db) };
  });
}

export function weekSummary(db: DB = getDb()) {
  const start = weekStart();
  const profile = getProfile(db);
  const sinceIso = new Date(`${start}T00:00:00`).toISOString();
  const labsDone = db
    .select({ id: labAttempts.id })
    .from(labAttempts)
    .where(and(eq(labAttempts.status, "completed"), gte(labAttempts.completedAt, sinceIso)))
    .all().length;
  const answers = db.select({ id: assessmentAnswers.id, result: assessmentAnswers.result }).from(assessmentAnswers).where(gte(assessmentAnswers.createdAt, sinceIso)).all().filter((a) => a.result !== "skipped").length;
  return {
    weekStart: start,
    studyMinutes: studyMinutesSince(sinceIso, db),
    targetMinutes: Math.round(profile.weeklyStudyHours * 60),
    labsDone,
    questionsAnswered: answers,
    applicationsSent: applicationStats(db).sentThisWeek,
  };
}

export function getDashboard(db: DB = getDb()) {
  const roadmap = listRoadmap(undefined, db);
  const profile = getProfile(db);
  const focus = roadmap.find((c) => c.id === profile.focusCategoryId) ?? roadmap.find((c) => c.competent < c.total && c.started > 0) ?? roadmap.find((c) => c.competent < c.total) ?? null;
  return {
    profile,
    progress: careerProgress(db),
    history: recordProgressSnapshot(db),
    weeklyActivity: weeklyActivity(8, db),
    priorities: getPriorities(db),
    plan: getPlan(today(), db),
    weekly: getWeeklyObjectives(weekStart(), db),
    week: weekSummary(db),
    learning: learningStats(db),
    roadmap,
    focus,
    labs: labStats(db),
    projects: listProjects(db),
    readiness: interviewReadiness(db),
    weak: listWeakAreas(db),
    certifications: listCertifications(db),
    applications: applicationStats(db),
    deadlines: upcomingDeadlines(30, db),
    activity: recentActivity(12, db),
  };
}
