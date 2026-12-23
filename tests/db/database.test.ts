import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeDb, getDb, openDatabase, type DB } from "@/db/client";
import * as s from "@/db/schema";
import { seedDatabase } from "@/seed/run";
import { freshDatabase } from "../helpers";

let db: DB;
let dir: string;
let cleanup: () => void;

beforeAll(() => ({ db, dir, cleanup } = freshDatabase()));
afterAll(() => cleanup());

const count = (table: Parameters<DB["select"]>[0] extends never ? never : any) => (db.select().from(table).all() as unknown[]).length;

describe("migrations and seed", () => {
  it("creates the database file and applies every migration", () => {
    expect(fs.existsSync(path.join(dir, "forgeops.db"))).toBe(true);
    const tables = (db.$client.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((t) => t.name);
    for (const t of ["profile", "skills", "skill_prerequisites", "resources", "learning_milestones", "certifications", "labs", "lab_attempts", "evidence", "projects", "project_milestones", "tasks", "questions", "assessment_attempts", "weak_areas", "applications", "companies", "job_descriptions", "resume_versions", "career_goals", "ai_settings", "progress_snapshots"]) {
      expect(tables, `table ${t}`).toContain(t);
    }
    expect(db.$client.pragma("foreign_keys", { simple: true })).toBe(1);
    expect(db.$client.pragma("journal_mode", { simple: true })).toBe("wal");
  });

  it("loads the starter content", () => {
    expect(count(s.categories)).toBe(15);
    expect(count(s.skills)).toBe(70);
    expect(count(s.labs)).toBe(29);
    expect(count(s.projects)).toBe(8);
    expect(count(s.questions)).toBe(125);
    expect(count(s.certifications)).toBe(3);
    expect(count(s.profile)).toBe(1);
  });

  it("gives every skill at least one completion criterion", () => {
    const withCriteria = new Set(db.select({ id: s.skillCriteria.skillId }).from(s.skillCriteria).all().map((r) => r.id));
    for (const skill of db.select().from(s.skills).all()) expect(withCriteria.has(skill.id), skill.slug).toBe(true);
  });

  it("gives every lab steps, a validation checklist and at least one skill", () => {
    const linked = new Set(db.select({ id: s.labSkills.labId }).from(s.labSkills).all().map((r) => r.id));
    for (const lab of db.select().from(s.labs).all()) {
      expect(lab.steps.length, lab.slug).toBeGreaterThan(2);
      expect(lab.validation.length, lab.slug).toBeGreaterThan(1);
      expect(lab.objectives.length, lab.slug).toBeGreaterThan(0);
      expect(linked.has(lab.id), lab.slug).toBe(true);
      // Anything that is not local must say what it costs.
      if (!lab.runsLocally) expect(lab.costNote.length, lab.slug).toBeGreaterThan(20);
    }
  });

  it("gives every question a model answer, and a usable marking scheme", () => {
    for (const q of db.select().from(s.questions).all()) {
      expect(q.modelAnswer.length, q.slug ?? "").toBeGreaterThan(40);
      if (q.type === "mcq") {
        expect(q.options?.length, q.slug ?? "").toBeGreaterThanOrEqual(3);
        expect(q.correctIndex).not.toBeNull();
        expect(q.correctIndex!).toBeLessThan(q.options!.length);
      } else expect(q.rubric.length, q.slug ?? "").toBeGreaterThanOrEqual(3);
    }
  });

  it("covers all fourteen interview categories", () => {
    const cats = new Set(db.select({ c: s.questions.category }).from(s.questions).all().map((r) => r.c));
    expect([...cats].sort()).toEqual([...s.QUESTION_CATEGORIES].sort());
  });

  it("starts with no claimed progress", () => {
    expect(db.select().from(s.skills).all().every((k) => k.status === "not_started")).toBe(true);
    expect(count(s.labAttempts)).toBe(0);
    expect(count(s.questionProgress)).toBe(0);
    // Nothing about the user is assumed: no certification is passed until they say so (with a date).
    expect(db.select().from(s.certifications).all().map((c) => c.status)).toEqual(["planned", "planned", "planned"]);
  });

  it("re-seeding is idempotent and never touches user state", () => {
    const skill = db.select().from(s.skills).where(eq(s.skills.slug, "tf-state")).get()!;
    db.update(s.skills).set({ status: "practising", notes: "my notes", selfRating: 3 }).where(eq(s.skills.id, skill.id)).run();
    const criterion = db.select().from(s.skillCriteria).where(eq(s.skillCriteria.skillId, skill.id)).all()[0];
    db.update(s.skillCriteria).set({ done: true }).where(eq(s.skillCriteria.id, criterion.id)).run();
    db.update(s.projects).set({ repoUrl: "https://github.com/me/repo", status: "active" }).where(eq(s.projects.slug, "azure-terraform-platform")).run();
    const before = { skills: count(s.skills), criteria: count(s.skillCriteria), labs: count(s.labs), reqs: count(s.projectRequirements), questions: count(s.questions), resources: count(s.resources), prereqs: count(s.skillPrerequisites), goals: count(s.careerGoals) };

    expect(seedDatabase(db).seeded).toBe(true);
    expect(seedDatabase(db, { onlyIfEmpty: true }).seeded).toBe(false);

    const after = { skills: count(s.skills), criteria: count(s.skillCriteria), labs: count(s.labs), reqs: count(s.projectRequirements), questions: count(s.questions), resources: count(s.resources), prereqs: count(s.skillPrerequisites), goals: count(s.careerGoals) };
    expect(after).toEqual(before);
    const again = db.select().from(s.skills).where(eq(s.skills.id, skill.id)).get()!;
    expect(again).toMatchObject({ status: "practising", notes: "my notes", selfRating: 3 });
    expect(db.select().from(s.skillCriteria).where(eq(s.skillCriteria.id, criterion.id)).get()!.done).toBe(true);
    expect(db.select().from(s.projects).where(eq(s.projects.slug, "azure-terraform-platform")).get()).toMatchObject({ repoUrl: "https://github.com/me/repo", status: "active" });
  });
});

describe("persistence and integrity", () => {
  it("keeps data after the connection is closed and reopened", () => {
    db.insert(s.companies).values({ name: "Persistence Ltd", createdAt: new Date().toISOString() }).run();
    closeDb();
    db = getDb();
    expect(db.select().from(s.companies).where(eq(s.companies.name, "Persistence Ltd")).get()).toBeTruthy();
    expect(count(s.skills)).toBe(70); // reopening does not seed twice
  });

  it("can be opened by a second, independent connection", () => {
    const other = openDatabase(path.join(dir, "forgeops.db"), { seed: false });
    expect((other.select().from(s.companies).all() as unknown[]).length).toBeGreaterThan(0);
    other.$client.close();
  });

  it("enforces foreign keys and cascades deletes", () => {
    expect(() => db.insert(s.applications).values({ companyId: 99999, role: "x", dateAdded: "2026-01-01", updatedAt: "x" }).run()).toThrow(/FOREIGN KEY/);
    const company = db.insert(s.companies).values({ name: "Cascade Co", createdAt: "x" }).returning().get();
    const app = db.insert(s.applications).values({ companyId: company.id, role: "SRE", dateAdded: "2026-01-01", updatedAt: "x" }).returning().get();
    db.insert(s.interviewStages).values({ applicationId: app.id, name: "Screen" }).run();
    db.insert(s.jobDescriptions).values({ applicationId: app.id, rawText: "text", createdAt: "x" }).run();
    db.delete(s.applications).where(eq(s.applications.id, app.id)).run();
    expect(db.select().from(s.interviewStages).where(eq(s.interviewStages.applicationId, app.id)).all()).toEqual([]);
    expect(db.select().from(s.jobDescriptions).where(eq(s.jobDescriptions.applicationId, app.id)).all()).toEqual([]);
  });

  it("enforces unique slugs and names", () => {
    expect(() => db.insert(s.companies).values({ name: "Cascade Co", createdAt: "x" }).run()).toThrow(/UNIQUE/);
    const cat = db.select().from(s.categories).all()[0];
    expect(() => db.insert(s.skills).values({ categoryId: cat.id, slug: "tf-state", name: "dup", createdAt: "x" }).run()).toThrow(/UNIQUE/);
  });
});
