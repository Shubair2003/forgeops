import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, type DB } from "@/db/client";
import {
  applications,
  APPLICATION_STATUSES,
  careerGoals,
  categories,
  companies,
  COMPANY_TYPES,
  compensationRecords,
  evidence,
  GOAL_STATUSES,
  interviewStages,
  jobDescriptions,
  labAttempts,
  labSkills,
  labs,
  projectRequirements,
  projects,
  resumeBullets,
  resumeVersions,
  skills,
  type ApplicationStatus,
  type CompanyType,
  type ExtractedSkill,
  type GoalStatus,
  type SkillStatus,
} from "@/db/schema";
import { rankBullets, type BulletSource, type BulletSuggestion } from "@/lib/bullets";
import { parseCsvObjects, toCsv } from "@/lib/csv";
import { addDays, daysBetween, isValidDate, nowIso, today, weekStart } from "@/lib/dates";
import { AppError, notFound } from "@/lib/errors";
import { extractSkills, taxonomyEntry } from "@/lib/jd";
import { rowState } from "@/lib/project-score";
import { isHttpUrl } from "@/lib/utils";
import { logActivity } from "./activity";

export type Application = typeof applications.$inferSelect;
export type Company = typeof companies.$inferSelect;
export type ApplicationRow = Application & { company: string; companyType: CompanyType };

/** Statuses that mean the employer has responded in some way. */
export const RESPONDED: ApplicationStatus[] = ["screening", "interview", "offer", "accepted", "rejected"];
/** Statuses that count as an application actually sent. */
export const NOT_SENT: ApplicationStatus[] = ["wishlist", "skipped"];
export const CLOSED: ApplicationStatus[] = ["accepted", "rejected", "withdrawn", "no_response", "skipped"];
/** An application with no reply after this many days is suggested for follow-up. */
export const STALE_AFTER_DAYS = 14;

/* -------------------------------------------------------------------------- */
/* Companies                                                                  */
/* -------------------------------------------------------------------------- */

export function listCompanies(db: DB = getDb()) {
  const rows = db.select().from(companies).orderBy(asc(companies.name)).all();
  const apps = db.select({ companyId: applications.companyId, status: applications.status }).from(applications).all();
  return rows.map((c) => {
    const mine = apps.filter((a) => a.companyId === c.id);
    return { ...c, applications: mine.length, active: mine.filter((a) => !CLOSED.includes(a.status)).length };
  });
}

export function findOrCreateCompany(name: string, db: Pick<DB, "select" | "insert">): Company {
  const clean = name.trim().replace(/\s+/g, " ");
  if (!clean) throw new AppError("Company name is required.");
  const all = db.select().from(companies).all();
  const existing = all.find((c) => c.name.toLowerCase() === clean.toLowerCase());
  if (existing) return existing;
  return db.insert(companies).values({ name: clean, createdAt: nowIso() }).returning().get();
}

export function updateCompany(id: number, input: { name: string; type: CompanyType; website: string; location: string; notes: string }, db: DB = getDb()): void {
  if (!db.select().from(companies).where(eq(companies.id, id)).get()) throw notFound("Company");
  const name = input.name.trim();
  if (!name) throw new AppError("Company name is required.");
  if (!COMPANY_TYPES.includes(input.type)) throw new AppError("Unknown company type.");
  if (input.website && !isHttpUrl(input.website)) throw new AppError("Website must be a full http(s) URL.");
  const clash = db.select().from(companies).all().find((c) => c.id !== id && c.name.toLowerCase() === name.toLowerCase());
  if (clash) throw new AppError(`A company called “${clash.name}” already exists.`);
  db.update(companies).set({ name, type: input.type, website: input.website, location: input.location.trim(), notes: input.notes.trim() }).where(eq(companies.id, id)).run();
}

export function createCompany(input: { name: string; type: CompanyType; website: string; location: string; notes: string }, db: DB = getDb()): Company {
  const name = input.name.trim();
  if (!name) throw new AppError("Company name is required.");
  if (db.select().from(companies).all().some((c) => c.name.toLowerCase() === name.toLowerCase())) throw new AppError(`A company called “${name}” already exists.`);
  if (input.website && !isHttpUrl(input.website)) throw new AppError("Website must be a full http(s) URL.");
  return db.insert(companies).values({ name, type: input.type, website: input.website, location: input.location.trim(), notes: input.notes.trim(), createdAt: nowIso() }).returning().get();
}

export function deleteCompany(id: number, db: DB = getDb()): void {
  const count = db.select({ id: applications.id }).from(applications).where(eq(applications.companyId, id)).all().length;
  if (count) throw new AppError(`This company has ${count} ${count === 1 ? "application" : "applications"}. Delete or move those first.`);
  db.delete(companies).where(eq(companies.id, id)).run();
}

/* -------------------------------------------------------------------------- */
/* Applications                                                               */
/* -------------------------------------------------------------------------- */

export type ApplicationFilter = { status?: string; q?: string; source?: string };

export function listApplications(filter: ApplicationFilter = {}, db: DB = getDb()): ApplicationRow[] {
  const needle = filter.q?.trim().toLowerCase();
  return db
    .select({ app: applications, company: companies.name, companyType: companies.type })
    .from(applications)
    .innerJoin(companies, eq(companies.id, applications.companyId))
    .orderBy(desc(applications.dateApplied), desc(applications.dateAdded), desc(applications.id))
    .all()
    .map((r) => ({ ...r.app, company: r.company, companyType: r.companyType }))
    .filter((a) => {
      if (filter.status === "active") {
        if (CLOSED.includes(a.status)) return false;
      } else if (filter.status && a.status !== filter.status) return false;
      if (filter.source && a.source !== filter.source) return false;
      if (needle && !`${a.company} ${a.role} ${a.location} ${a.notes}`.toLowerCase().includes(needle)) return false;
      return true;
    });
}

export const applicationInput = z.object({
  company: z.string().trim().min(1, "Company is required.").max(160),
  role: z.string().trim().min(2, "Role is required.").max(200),
  status: z.enum(APPLICATION_STATUSES, { error: "Choose a status." }),
  location: z.string().trim().max(120).default(""),
  workMode: z.enum(["", "onsite", "hybrid", "remote"]).default(""),
  source: z.string().trim().max(60).default(""),
  url: z.string().trim().max(1000).default("").refine((v) => !v || isHttpUrl(v), "Job link must be a full http(s) URL."),
  salaryListed: z.string().trim().max(80).default(""),
  expectedCtcLpa: z.number().min(0).max(1000).nullable().default(null),
  offeredFixedLpa: z.number().min(0, "Offered fixed pay cannot be negative.").max(1000).nullable().default(null),
  offeredVariableLpa: z.number().min(0).max(1000).nullable().default(null),
  fit: z.number().int().min(1, "Fit is a score from 1 to 5.").max(5, "Fit is a score from 1 to 5.").nullable().default(null),
  tier: z.string().trim().max(10).default(""),
  dateApplied: z.string().refine(isValidDate, "Date applied must be a valid date.").nullable().default(null),
  nextStep: z.string().trim().max(300).default(""),
  nextActionDate: z.string().refine(isValidDate, "Next action date must be a valid date.").nullable().default(null),
  notes: z.string().trim().max(10_000).default(""),
  resumeVersionId: z.number().int().positive().nullable().default(null),
});
export type ApplicationInput = z.input<typeof applicationInput>;

export function createApplication(input: ApplicationInput, db: DB = getDb()): Application {
  const data = applicationInput.parse(input);
  const now = today();
  return db.transaction((tx) => {
    const company = findOrCreateCompany(data.company, tx);
    const { company: _company, ...fields } = data;
    void _company;
    const row = tx
      .insert(applications)
      .values({
        ...fields,
        companyId: company.id,
        dateAdded: now,
        // An application recorded as sent without a date was sent today.
        dateApplied: fields.dateApplied ?? (NOT_SENT.includes(fields.status) ? null : now),
        updatedAt: nowIso(),
      })
      .returning()
      .get();
    logActivity(tx, { type: "application", summary: `Added application: ${data.role} at ${company.name} (${data.status})`, refType: "application", refId: row.id });
    return row;
  });
}

export function updateApplication(id: number, input: ApplicationInput, db: DB = getDb()): Application {
  const existing = db.select().from(applications).where(eq(applications.id, id)).get();
  if (!existing) throw notFound("Application");
  const data = applicationInput.parse(input);
  return db.transaction((tx) => {
    const company = findOrCreateCompany(data.company, tx);
    const { company: _company, ...fields } = data;
    void _company;
    tx.update(applications)
      .set({ ...fields, companyId: company.id, dateApplied: fields.dateApplied ?? (existing.dateApplied || (NOT_SENT.includes(fields.status) ? null : today())), updatedAt: nowIso() })
      .where(eq(applications.id, id))
      .run();
    if (existing.status !== data.status) {
      logActivity(tx, { type: "application", summary: `${data.role} at ${company.name}: ${existing.status} → ${data.status}`, refType: "application", refId: id });
    }
    return tx.select().from(applications).where(eq(applications.id, id)).get()!;
  });
}

export function setApplicationStatus(id: number, status: ApplicationStatus, db: DB = getDb()): void {
  const existing = db.select().from(applications).where(eq(applications.id, id)).get();
  if (!existing) throw notFound("Application");
  if (!APPLICATION_STATUSES.includes(status)) throw new AppError("Unknown status.");
  if (existing.status === status) return;
  db.transaction((tx) => {
    tx.update(applications)
      .set({ status, dateApplied: existing.dateApplied ?? (NOT_SENT.includes(status) ? null : today()), updatedAt: nowIso() })
      .where(eq(applications.id, id))
      .run();
    logActivity(tx, { type: "application", summary: `${existing.role}: ${existing.status} → ${status}`, refType: "application", refId: id });
  });
}

export function deleteApplication(id: number, db: DB = getDb()): void {
  if (!db.select().from(applications).where(eq(applications.id, id)).get()) throw notFound("Application");
  db.delete(applications).where(eq(applications.id, id)).run();
}

export function getApplication(id: number, db: DB = getDb()) {
  const row = listApplications({}, db).find((a) => a.id === id);
  if (!row) return null;
  const jd = db.select().from(jobDescriptions).where(eq(jobDescriptions.applicationId, id)).get() ?? null;
  const stages = db.select().from(interviewStages).where(eq(interviewStages.applicationId, id)).orderBy(asc(interviewStages.scheduledAt), asc(interviewStages.id)).all();
  const company = db.select().from(companies).where(eq(companies.id, row.companyId)).get()!;
  return { application: row, company, jd, stages };
}

export function applicationStats(db: DB = getDb()) {
  const all = listApplications({}, db);
  const sent = all.filter((a) => !NOT_SENT.includes(a.status));
  const now = today();
  const byStatus = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s, 0])) as Record<ApplicationStatus, number>;
  for (const a of all) byStatus[a.status]++;
  const responded = sent.filter((a) => RESPONDED.includes(a.status)).length;
  const interviews = sent.filter((a) => ["interview", "offer", "accepted"].includes(a.status)).length;

  // Applications sent per week, last 8 weeks.
  const thisWeek = weekStart(now);
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(thisWeek, -7 * (7 - i)));
  const perWeek = weeks.map((w) => ({ week: w, sent: sent.filter((a) => a.dateApplied && a.dateApplied >= w && a.dateApplied < addDays(w, 7)).length }));

  const sources = [...new Set(sent.map((a) => a.source || "unknown"))];
  const bySource = sources
    .map((source) => {
      const rows = sent.filter((a) => (a.source || "unknown") === source);
      return { source, sent: rows.length, positive: rows.filter((a) => ["screening", "interview", "offer", "accepted"].includes(a.status)).length };
    })
    .sort((a, b) => b.sent - a.sent);

  const followUps = all.filter((a) => a.nextActionDate && a.nextActionDate <= now && !CLOSED.includes(a.status));
  const stale = all.filter((a) => a.status === "applied" && a.dateApplied && daysBetween(a.dateApplied, now) >= STALE_AFTER_DAYS && !a.nextActionDate);

  return {
    total: all.length,
    sent: sent.length,
    responded,
    interviews,
    offers: byStatus.offer + byStatus.accepted,
    active: all.filter((a) => !CLOSED.includes(a.status) && a.status !== "wishlist").length,
    byStatus,
    perWeek,
    bySource,
    followUps,
    stale,
    sentThisWeek: perWeek.at(-1)?.sent ?? 0,
  };
}

/* ------------------------------ interview stages --------------------------- */

export function addStage(applicationId: number, input: { name: string; scheduledAt: string | null; notes: string }, db: DB = getDb()) {
  const app = db.select().from(applications).where(eq(applications.id, applicationId)).get();
  if (!app) throw notFound("Application");
  const name = input.name.trim();
  if (!name) throw new AppError("Stage name is required, for example “Technical round 1”.");
  return db.transaction((tx) => {
    const stage = tx.insert(interviewStages).values({ applicationId, name, scheduledAt: input.scheduledAt, notes: input.notes.trim() }).returning().get();
    // Booking an interview stage moves an earlier-stage application forward.
    if (["wishlist", "applied", "screening", "no_response"].includes(app.status)) {
      tx.update(applications).set({ status: "interview", updatedAt: nowIso() }).where(eq(applications.id, applicationId)).run();
    }
    return stage;
  });
}

export function updateStage(id: number, input: { status: "scheduled" | "completed" | "cancelled"; outcome: "pending" | "passed" | "failed"; notes: string; questionsAsked: string; scheduledAt: string | null }, db: DB = getDb()): void {
  if (!db.select().from(interviewStages).where(eq(interviewStages.id, id)).get()) throw notFound("Interview stage");
  db.update(interviewStages).set({ ...input, notes: input.notes.trim(), questionsAsked: input.questionsAsked.trim() }).where(eq(interviewStages.id, id)).run();
}

export function deleteStage(id: number, db: DB = getDb()): void {
  db.delete(interviewStages).where(eq(interviewStages.id, id)).run();
}

export function upcomingInterviews(db: DB = getDb()) {
  const now = today();
  return db
    .select({ stage: interviewStages, role: applications.role, company: companies.name })
    .from(interviewStages)
    .innerJoin(applications, eq(applications.id, interviewStages.applicationId))
    .innerJoin(companies, eq(companies.id, applications.companyId))
    .where(eq(interviewStages.status, "scheduled"))
    .all()
    .filter((r) => r.stage.scheduledAt && r.stage.scheduledAt.slice(0, 10) >= now)
    .sort((a, b) => a.stage.scheduledAt!.localeCompare(b.stage.scheduledAt!))
    .map((r) => ({ ...r.stage, role: r.role, company: r.company }));
}

/* -------------------------------------------------------------------------- */
/* Job descriptions and gap analysis                                          */
/* -------------------------------------------------------------------------- */

export type EvidenceLevel = "demonstrated" | "practised" | "learning" | "gap" | "untracked";
export type GapRow = {
  key: string;
  label: string;
  preferred: boolean;
  mentions: number;
  level: EvidenceLevel;
  /** What the level is based on: competent skills, completed labs, verified project requirements. */
  proof: string[];
  /** Roadmap skills to work on next for this requirement. */
  next: { slug: string; name: string; status: SkillStatus }[];
};
export type GapAnalysis = {
  rows: GapRow[];
  counts: Record<EvidenceLevel, number>;
  /** Weighted share of the job's skills you can back with evidence. See GAP_WEIGHTS. */
  matchPercent: number;
  minYears: number | null;
};

/** How much each evidence level counts toward the match figure. Preferred skills count half. */
export const GAP_WEIGHTS: Record<EvidenceLevel, number> = { demonstrated: 1, practised: 0.6, learning: 0.25, gap: 0, untracked: 0 };

/**
 * Compare a job's skills with what the platform can prove: competent skills,
 * completed labs and verified project requirements. Profile claims do not count.
 */
export function analyseGap(extracted: ExtractedSkill[], minYears: number | null = null, db: DB = getDb()): GapAnalysis {
  const allSkills = db
    .select({ id: skills.id, slug: skills.slug, name: skills.name, status: skills.status, area: categories.slug })
    .from(skills)
    .innerJoin(categories, eq(categories.id, skills.categoryId))
    .all();
  const completedLabs = db
    .select({ skillId: labSkills.skillId, title: labs.title })
    .from(labAttempts)
    .innerJoin(labs, eq(labs.id, labAttempts.labId))
    .innerJoin(labSkills, eq(labSkills.labId, labs.id))
    .where(eq(labAttempts.status, "completed"))
    .all();
  const verified = verifiedRequirements(db);

  const rows: GapRow[] = extracted.map((x) => {
    const entry = taxonomyEntry(x.key);
    const mapped = allSkills.filter((s) => entry?.areas?.includes(s.area) || entry?.skills?.includes(s.slug));
    const tags = entry ? (entry.tags ?? [entry.key]) : [x.key];
    const reqProof = verified.filter((v) => v.tags.some((t) => tags.includes(t)));
    const competent = mapped.filter((s) => s.status === "competent");
    const practising = mapped.filter((s) => ["practising", "assessment_pending", "needs_revision"].includes(s.status));
    const learning = mapped.filter((s) => s.status === "learning");
    const labsDone = [...new Set(completedLabs.filter((l) => mapped.some((s) => s.id === l.skillId)).map((l) => l.title))];

    const proof: string[] = [];
    let level: EvidenceLevel;
    if (competent.length || reqProof.length) {
      level = "demonstrated";
      proof.push(...competent.map((s) => `Competent: ${s.name}`), ...reqProof.map((r) => `${r.projectTitle}: ${r.requirementText}`));
      proof.push(...labsDone.map((t) => `Lab: ${t}`));
    } else if (practising.length || labsDone.length) {
      level = "practised";
      proof.push(...labsDone.map((t) => `Lab: ${t}`), ...practising.map((s) => `Practising: ${s.name}`));
    } else if (learning.length) {
      level = "learning";
      proof.push(...learning.map((s) => `Learning: ${s.name}`));
    } else {
      level = mapped.length ? "gap" : "untracked";
    }
    const next = mapped.filter((s) => s.status !== "competent").slice(0, 3).map((s) => ({ slug: s.slug, name: s.name, status: s.status }));
    return { key: x.key, label: x.label, preferred: x.preferred, mentions: x.count, level, proof: proof.slice(0, 5), next };
  });

  const counts: Record<EvidenceLevel, number> = { demonstrated: 0, practised: 0, learning: 0, gap: 0, untracked: 0 };
  let earned = 0;
  let possible = 0;
  for (const r of rows) {
    counts[r.level]++;
    const importance = r.preferred ? 0.5 : 1;
    earned += GAP_WEIGHTS[r.level] * importance;
    possible += importance;
  }
  return { rows, counts, matchPercent: possible ? Math.round((earned / possible) * 100) : 0, minYears };
}

export function analyseJobText(text: string, db: DB = getDb()): GapAnalysis & { extracted: ExtractedSkill[] } {
  const clean = text.trim();
  if (clean.length < 40) throw new AppError("Paste the full job description (at least a few lines) so skills can be extracted.");
  const { skills: extracted, minYears } = extractSkills(clean);
  return { ...analyseGap(extracted, minYears, db), extracted };
}

export function saveJobDescription(applicationId: number, rawText: string, db: DB = getDb()) {
  const app = db.select().from(applications).where(eq(applications.id, applicationId)).get();
  if (!app) throw notFound("Application");
  const text = rawText.trim();
  if (text.length < 40) throw new AppError("Paste the full job description (at least a few lines).");
  if (text.length > 60_000) throw new AppError("Job descriptions are limited to 60,000 characters.");
  const { skills: extracted, minYears } = extractSkills(text);
  const existing = db.select().from(jobDescriptions).where(eq(jobDescriptions.applicationId, applicationId)).get();
  if (existing) {
    db.update(jobDescriptions).set({ rawText: text, extractedSkills: extracted, minYears, title: app.role }).where(eq(jobDescriptions.id, existing.id)).run();
  } else {
    db.insert(jobDescriptions).values({ applicationId, rawText: text, extractedSkills: extracted, minYears, title: app.role, createdAt: nowIso() }).run();
  }
  return { extracted, minYears };
}

/* -------------------------------------------------------------------------- */
/* Resume versions and evidence-backed bullets                                */
/* -------------------------------------------------------------------------- */

/** Project requirements that are verified (done, with evidence where required) and have resume wording. */
export function verifiedRequirements(db: DB = getDb()): BulletSource[] {
  const reqs = db
    .select({ req: projectRequirements, projectTitle: projects.title, projectSlug: projects.slug })
    .from(projectRequirements)
    .innerJoin(projects, eq(projects.id, projectRequirements.projectId))
    .all();
  if (!reqs.length) return [];
  const withEvidence = new Set(
    db
      .select({ requirementId: evidence.requirementId })
      .from(evidence)
      .all()
      .map((e) => e.requirementId),
  );
  return reqs
    .filter((r) => !r.req.autoKey && rowState({ ...r.req, evidenceCount: withEvidence.has(r.req.id) ? 1 : 0 }, { repoUrl: "", milestonesDone: 0, milestonesTotal: 0 }) === "verified")
    .map((r) => ({ requirementId: r.req.id, text: r.req.bullet, tags: r.req.tags, projectTitle: r.projectTitle, projectSlug: r.projectSlug, requirementText: r.req.text }));
}

export function suggestBullets(jdKeys: string[] = [], db: DB = getDb()): BulletSuggestion[] {
  return rankBullets(verifiedRequirements(db), jdKeys);
}

export function listResumeVersions(db: DB = getDb()) {
  const rows = db.select().from(resumeVersions).orderBy(desc(resumeVersions.isCurrent), desc(resumeVersions.id)).all();
  const used = db.select({ resumeVersionId: applications.resumeVersionId }).from(applications).all();
  return rows.map((r) => ({ ...r, usedIn: used.filter((u) => u.resumeVersionId === r.id).length }));
}

export function addResumeVersion(input: { label: string; targetRole: string; fileUrl: string; notes: string; isCurrent: boolean }, db: DB = getDb()) {
  const label = input.label.trim();
  if (!label) throw new AppError("Give the version a label, for example “v5.0 DevOps”.");
  return db.transaction((tx) => {
    if (input.isCurrent) tx.update(resumeVersions).set({ isCurrent: false }).run();
    return tx.insert(resumeVersions).values({ label, targetRole: input.targetRole.trim(), fileUrl: input.fileUrl.trim(), notes: input.notes.trim(), isCurrent: input.isCurrent, createdAt: nowIso() }).returning().get();
  });
}

export function setCurrentResume(id: number, db: DB = getDb()): void {
  if (!db.select().from(resumeVersions).where(eq(resumeVersions.id, id)).get()) throw notFound("Resume version");
  db.transaction((tx) => {
    tx.update(resumeVersions).set({ isCurrent: false }).run();
    tx.update(resumeVersions).set({ isCurrent: true }).where(eq(resumeVersions.id, id)).run();
  });
}

export function deleteResumeVersion(id: number, db: DB = getDb()): void {
  db.delete(resumeVersions).where(eq(resumeVersions.id, id)).run();
}

export function listBullets(db: DB = getDb()) {
  return db.select().from(resumeBullets).orderBy(desc(resumeBullets.id)).all();
}

export function saveBullet(input: { text: string; sourceType: "project" | "lab" | "work" | "manual"; sourceId: number | null; tags: string[] }, db: DB = getDb()) {
  const text = input.text.trim();
  if (text.length < 15) throw new AppError("A bullet should be a full statement of at least 15 characters.");
  if (/\[[^\]]+\]/.test(text)) throw new AppError("Replace the [placeholders] with numbers you measured before saving this bullet.");
  if (input.sourceType === "project") {
    // A project bullet may only be saved while its requirement is still verified.
    const ok = verifiedRequirements(db).some((v) => v.requirementId === input.sourceId);
    if (!ok) throw new AppError("That requirement is not verified yet, so it cannot back a resume bullet.");
  }
  if (db.select().from(resumeBullets).all().some((b) => b.text === text)) throw new AppError("That bullet is already in your bank.");
  return db.insert(resumeBullets).values({ text, sourceType: input.sourceType, sourceId: input.sourceId, tags: input.tags, createdAt: nowIso() }).returning().get();
}

export function deleteBullet(id: number, db: DB = getDb()): void {
  db.delete(resumeBullets).where(eq(resumeBullets.id, id)).run();
}

/* -------------------------------------------------------------------------- */
/* Goals and compensation                                                     */
/* -------------------------------------------------------------------------- */

export function listGoals(db: DB = getDb()) {
  return db.select().from(careerGoals).orderBy(asc(careerGoals.status), asc(careerGoals.position), asc(careerGoals.id)).all();
}

export function addGoal(input: { kind: "goal" | "milestone"; area: string; title: string; notes: string; targetDate: string | null }, db: DB = getDb()) {
  const title = input.title.trim();
  if (title.length < 4) throw new AppError("Goal title must be at least 4 characters.");
  const position = db.select({ id: careerGoals.id }).from(careerGoals).all().length;
  return db.insert(careerGoals).values({ kind: input.kind, area: input.area || "career", title, notes: input.notes.trim(), targetDate: input.targetDate, position, createdAt: nowIso() }).returning().get();
}

export function updateGoal(id: number, input: { status: GoalStatus; targetDate: string | null; achievedDate: string | null; notes: string }, db: DB = getDb()): void {
  const goal = db.select().from(careerGoals).where(eq(careerGoals.id, id)).get();
  if (!goal) throw notFound("Goal");
  if (!GOAL_STATUSES.includes(input.status)) throw new AppError("Unknown status.");
  const achievedDate = input.status === "achieved" ? (input.achievedDate ?? goal.achievedDate ?? today()) : null;
  db.update(careerGoals).set({ status: input.status, targetDate: input.targetDate, achievedDate, notes: input.notes.trim() }).where(eq(careerGoals.id, id)).run();
}

export function deleteGoal(id: number, db: DB = getDb()): void {
  db.delete(careerGoals).where(eq(careerGoals.id, id)).run();
}

export function addCompensationRecord(input: { kind: "current" | "target" | "expectation"; effectiveDate: string; label: string; fixedLpa: number; variableLpa: number; notes: string }, db: DB = getDb()) {
  if (!["current", "target", "expectation"].includes(input.kind)) throw new AppError("Unknown record type.");
  if (!isValidDate(input.effectiveDate)) throw new AppError("Effective date must be a valid date.");
  if (!(input.fixedLpa > 0) || input.fixedLpa > 1000) throw new AppError("Fixed pay must be a positive number of lakhs per annum.");
  if (input.variableLpa < 0 || input.variableLpa > 1000) throw new AppError("Variable pay cannot be negative.");
  return db.insert(compensationRecords).values({ ...input, label: input.label.trim(), notes: input.notes.trim(), createdAt: nowIso() }).returning().get();
}

export function deleteCompensationRecord(id: number, db: DB = getDb()): void {
  db.delete(compensationRecords).where(eq(compensationRecords.id, id)).run();
}

export function compensationOverview(db: DB = getDb()) {
  const records = db.select().from(compensationRecords).orderBy(asc(compensationRecords.effectiveDate), asc(compensationRecords.id)).all();
  const latest = (kind: string) => records.filter((r) => r.kind === kind).at(-1) ?? null;
  const offers = listApplications({}, db)
    .filter((a) => a.offeredFixedLpa != null)
    .map((a) => ({ id: a.id, company: a.company, role: a.role, status: a.status, fixedLpa: a.offeredFixedLpa!, variableLpa: a.offeredVariableLpa ?? 0, date: a.dateApplied }));
  return { records, current: latest("current"), target: latest("target"), expectation: latest("expectation"), offers };
}

/* -------------------------------------------------------------------------- */
/* CSV import and export                                                      */
/* -------------------------------------------------------------------------- */

/** Status words used by other trackers, mapped to ForgeOps statuses. */
const STATUS_ALIASES: Record<string, ApplicationStatus> = {
  applied: "applied",
  already_applied: "applied",
  manual: "wishlist",
  to_apply: "wishlist",
  saved: "wishlist",
  wishlist: "wishlist",
  skipped: "skipped",
  shortlisted: "screening",
  recruiter_call: "screening",
  screening: "screening",
  interview: "interview",
  interviewing: "interview",
  offer: "offer",
  accepted: "accepted",
  rejected: "rejected",
  withdrawn: "withdrawn",
  no_response: "no_response",
  ghosted: "no_response",
};

const pick = (row: Record<string, string>, ...names: string[]) => {
  for (const n of names) if (row[n]) return row[n];
  return "";
};

export type ImportReport = { created: number; updated: number; unchanged: number; skipped: { line: number; reason: string }[]; companiesCreated: number };

/**
 * Import applications from CSV. Rows are matched to existing applications by
 * job link, or by company and role when there is no link. Matching rows are
 * updated from the CSV; notes edited inside ForgeOps are kept.
 */
export function importApplicationsCsv(text: string, db: DB = getDb()): ImportReport {
  const { headers, rows } = parseCsvObjects(text);
  if (!headers.length) throw new AppError("The file is empty.");
  if (!headers.includes("company") || !(headers.includes("role") || headers.includes("title") || headers.includes("position"))) {
    throw new AppError("The CSV needs at least “company” and “role” columns. Found: " + headers.join(", "));
  }
  const report: ImportReport = { created: 0, updated: 0, unchanged: 0, skipped: [], companiesCreated: 0 };
  const now = today();
  db.transaction((tx) => {
    const companiesBefore = tx.select({ id: companies.id }).from(companies).all().length;
    const existing = tx.select().from(applications).all();
    const companyNames = new Map(tx.select().from(companies).all().map((c) => [c.id, c.name.toLowerCase()]));
    rows.forEach((row, i) => {
      const line = i + 2;
      const companyName = pick(row, "company");
      const role = pick(row, "role", "title", "position");
      if (!companyName || !role) return void report.skipped.push({ line, reason: "missing company or role" });
      const url = pick(row, "url", "link");
      if (url && !isHttpUrl(url)) return void report.skipped.push({ line, reason: "job link is not a valid URL" });
      const rawStatus = pick(row, "status").toLowerCase().replace(/[\s-]+/g, "_");
      const status = STATUS_ALIASES[rawStatus] ?? (rawStatus ? null : "wishlist");
      if (!status) return void report.skipped.push({ line, reason: `unknown status “${row.status}”` });
      const dateAdded = pick(row, "date_added");
      const dateApplied = pick(row, "date_applied");
      if (dateAdded && !isValidDate(dateAdded)) return void report.skipped.push({ line, reason: "date_added is not YYYY-MM-DD" });
      if (dateApplied && !isValidDate(dateApplied)) return void report.skipped.push({ line, reason: "date_applied is not YYYY-MM-DD" });
      const fitRaw = Number(pick(row, "fit"));
      const fit = Number.isInteger(fitRaw) && fitRaw >= 1 && fitRaw <= 5 ? fitRaw : null;

      const company = findOrCreateCompany(companyName, tx);
      companyNames.set(company.id, company.name.toLowerCase());
      const match = existing.find((a) => (url ? a.url === url : !a.url && companyNames.get(a.companyId) === company.name.toLowerCase() && a.role.toLowerCase() === role.toLowerCase()));
      const fields = {
        role,
        status,
        location: pick(row, "location"),
        salaryListed: pick(row, "salary_listed", "salary"),
        fit,
        tier: pick(row, "tier"),
        source: pick(row, "source").toLowerCase(),
        url,
        nextStep: pick(row, "next_step"),
        dateApplied: dateApplied || null,
      };
      const notes = pick(row, "notes");
      if (!match) {
        const created = tx.insert(applications).values({ ...fields, companyId: company.id, notes, dateAdded: dateAdded || now, updatedAt: nowIso() }).returning().get();
        existing.push(created);
        report.created++;
        return;
      }
      const changed = (Object.keys(fields) as (keyof typeof fields)[]).some((k) => (match[k] ?? null) !== (fields[k] ?? null));
      // Notes: take the CSV's only while ForgeOps holds nothing of its own.
      const takeNotes = notes && !match.notes;
      if (!changed && !takeNotes) return void report.unchanged++;
      tx.update(applications)
        .set({ ...fields, companyId: company.id, ...(takeNotes ? { notes } : {}), updatedAt: nowIso() })
        .where(eq(applications.id, match.id))
        .run();
      report.updated++;
    });
    report.companiesCreated = tx.select({ id: companies.id }).from(companies).all().length - companiesBefore;
    if (report.created || report.updated) {
      logActivity(tx, { type: "application", summary: `Imported applications from CSV: ${report.created} new, ${report.updated} updated`, refType: "import" });
    }
  });
  return report;
}

export function exportApplicationsCsv(db: DB = getDb()): string {
  const rows = listApplications({}, db);
  return toCsv(
    ["date_added", "date_applied", "company", "role", "location", "salary_listed", "fit", "tier", "source", "url", "status", "next_step", "next_action_date", "expected_ctc_lpa", "offered_fixed_lpa", "offered_variable_lpa", "notes"],
    rows.map((a) => [a.dateAdded, a.dateApplied, a.company, a.role, a.location, a.salaryListed, a.fit, a.tier, a.source, a.url, a.status, a.nextStep, a.nextActionDate, a.expectedCtcLpa, a.offeredFixedLpa, a.offeredVariableLpa, a.notes]),
  );
}

export function applicationSources(db: DB = getDb()): string[] {
  return [...new Set(db.select({ source: applications.source }).from(applications).all().map((r) => r.source).filter(Boolean))].sort();
}

