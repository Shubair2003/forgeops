/**
 * Loads the starter content. Idempotent: rows are matched by slug/key, content
 * fields are refreshed, and user state (status, notes, ticks, attempts,
 * evidence, anything the user created) is never overwritten or deleted.
 */
import fs from "node:fs";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import type { DB } from "@/db/client";
import * as s from "@/db/schema";
import { nowIso, today } from "@/lib/dates";
import { dataDir } from "@/server/paths";
import { LABS_PART_1, type SeedLab } from "./labs-1";
import { LABS_PART_2 } from "./labs-2";
import { PROJECTS } from "./projects";
import { QUESTIONS } from "./questions";
import { CERTIFICATIONS, ROADMAP } from "./roadmap";

export const SEED_VERSION = "1";

/** Optional, git-ignored personal overrides: data/profile.local.json */
type LocalProfile = Partial<{
  name: string;
  employer: string;
  location: string;
  careerStart: string;
  noticePeriodDays: number;
  weeklyStudyHours: number;
  currentCtcLpa: number;
  targetCtcLpa: number;
  targetDate: string;
}>;

function readLocalProfile(): LocalProfile {
  try {
    const file = path.join(dataDir(), "profile.local.json");
    if (!fs.existsSync(file)) return {};
    return JSON.parse(fs.readFileSync(file, "utf8")) as LocalProfile;
  } catch {
    return {};
  }
}

export function seedDatabase(db: DB, opts: { onlyIfEmpty?: boolean } = {}): { seeded: boolean } {
  const existing = db.select().from(s.meta).where(eq(s.meta.key, "seed_version")).get();
  if (opts.onlyIfEmpty && existing) return { seeded: false };
  const firstRun = !existing;
  const now = nowIso();

  db.transaction((tx) => {
    /* ------------------------------ profile ------------------------------ */
    const local = readLocalProfile();
    if (!tx.select().from(s.profile).where(eq(s.profile.id, 1)).get()) {
      tx.insert(s.profile)
        .values({
          id: 1,
          name: local.name ?? "",
          currentRole: "Associate Systems Engineer",
          employer: local.employer ?? "",
          targetRole: "DevOps / Cloud Engineer",
          location: local.location ?? "",
          primaryCloud: "Azure",
          secondaryClouds: ["GCP", "AWS"],
          careerStart: local.careerStart ?? null,
          weeklyStudyHours: local.weeklyStudyHours ?? 8,
          noticePeriodDays: local.noticePeriodDays ?? null,
          longTermGoal: "Become a highly capable cloud and DevOps engineer with strong engineering fundamentals, eventually reaching a ₹1 Cr package.",
          updatedAt: now,
        })
        .run();
    }
    if (!tx.select().from(s.aiSettings).where(eq(s.aiSettings.id, 1)).get()) {
      tx.insert(s.aiSettings).values({ id: 1, enabled: false, provider: "anthropic", model: "", baseUrl: "", updatedAt: now }).run();
    }

    /* ------------------------------ roadmap ------------------------------ */
    let roadmap = tx.select().from(s.roadmaps).where(eq(s.roadmaps.slug, ROADMAP.slug)).get();
    if (!roadmap) {
      roadmap = tx.insert(s.roadmaps).values({ slug: ROADMAP.slug, name: ROADMAP.name, description: ROADMAP.description, isDefault: true, createdAt: now }).returning().get();
    } else {
      tx.update(s.roadmaps).set({ name: ROADMAP.name, description: ROADMAP.description }).where(eq(s.roadmaps.id, roadmap.id)).run();
    }

    const skillIds = new Map<string, number>();
    ROADMAP.categories.forEach((cat, ci) => {
      let category = tx.select().from(s.categories).where(eq(s.categories.slug, cat.slug)).get();
      if (!category) {
        category = tx.insert(s.categories).values({ roadmapId: roadmap!.id, slug: cat.slug, name: cat.name, description: cat.description, position: ci }).returning().get();
      } else {
        tx.update(s.categories).set({ name: cat.name, description: cat.description }).where(eq(s.categories.id, category.id)).run();
      }
      cat.skills.forEach((sk, si) => {
        let skill = tx.select().from(s.skills).where(eq(s.skills.slug, sk.slug)).get();
        if (!skill) {
          skill = tx
            .insert(s.skills)
            .values({ categoryId: category!.id, slug: sk.slug, name: sk.name, level: sk.level, description: sk.description, objectives: sk.objectives, position: si, createdAt: now })
            .returning()
            .get();
        } else {
          tx.update(s.skills).set({ name: sk.name, level: sk.level, description: sk.description, objectives: sk.objectives }).where(eq(s.skills.id, skill.id)).run();
        }
        skillIds.set(sk.slug, skill.id);

        const haveCriteria = new Set(tx.select().from(s.skillCriteria).where(eq(s.skillCriteria.skillId, skill.id)).all().map((c) => c.text));
        sk.criteria.forEach((text, i) => {
          if (!haveCriteria.has(text)) tx.insert(s.skillCriteria).values({ skillId: skill!.id, text, position: i }).run();
        });

        const haveResources = new Set(tx.select().from(s.resources).where(eq(s.resources.skillId, skill.id)).all().map((r) => r.url || r.title));
        for (const r of sk.resources ?? []) {
          if (!haveResources.has(r.url)) tx.insert(s.resources).values({ skillId: skill.id, title: r.title, url: r.url, kind: r.kind ?? "docs" }).run();
        }

        if (sk.assignment) {
          const have = tx
            .select()
            .from(s.learningMilestones)
            .where(and(eq(s.learningMilestones.skillId, skill.id), eq(s.learningMilestones.title, sk.assignment.title)))
            .get();
          if (!have) tx.insert(s.learningMilestones).values({ skillId: skill.id, kind: "assignment", title: sk.assignment.title, description: sk.assignment.description }).run();
        }
      });
    });

    // Prerequisites: add any seeded link that is missing (never removes user-added links).
    for (const cat of ROADMAP.categories) {
      for (const sk of cat.skills) {
        const skillId = skillIds.get(sk.slug)!;
        for (const pre of sk.prereqs ?? []) {
          const prerequisiteId = skillIds.get(pre);
          if (!prerequisiteId) throw new Error(`Seed error: skill ${sk.slug} has unknown prerequisite ${pre}`);
          tx.insert(s.skillPrerequisites).values({ skillId, prerequisiteId }).onConflictDoNothing().run();
        }
      }
    }

    /* --------------------------- certifications -------------------------- */
    CERTIFICATIONS.forEach((c, ci) => {
      let cert = tx.select().from(s.certifications).where(eq(s.certifications.code, c.code)).get();
      if (!cert) {
        cert = tx.insert(s.certifications).values({ code: c.code, name: c.name, provider: c.provider, status: c.status, studyGuideUrl: c.studyGuideUrl, notes: c.notes, position: ci }).returning().get();
      }
      c.domains.forEach((d, di) => {
        let domain = tx
          .select()
          .from(s.certDomains)
          .where(and(eq(s.certDomains.certificationId, cert!.id), eq(s.certDomains.name, d.name)))
          .get();
        if (!domain) {
          domain = tx.insert(s.certDomains).values({ certificationId: cert!.id, name: d.name, weightMin: d.weightMin ?? null, weightMax: d.weightMax ?? null, position: di }).returning().get();
        }
        for (const slug of d.skills) {
          const skillId = skillIds.get(slug);
          if (!skillId) throw new Error(`Seed error: certification ${c.code} references unknown skill ${slug}`);
          tx.insert(s.certDomainSkills).values({ domainId: domain.id, skillId }).onConflictDoNothing().run();
        }
      });
    });

    /* -------------------------------- labs ------------------------------- */
    const allLabs: SeedLab[] = [...LABS_PART_1, ...LABS_PART_2];
    const labIds = new Map<string, number>();
    allLabs.forEach((l, li) => {
      const content = {
        title: l.title,
        category: l.category,
        difficulty: l.difficulty,
        estMinutes: l.estMinutes,
        summary: l.summary,
        prerequisites: l.prerequisites,
        objectives: l.objectives,
        tools: l.tools,
        steps: l.steps,
        expectedResults: l.expectedResults,
        validation: l.validation.map((v, i) => ({ id: `v${i + 1}`, text: v.text, command: v.command })),
        troubleshooting: l.troubleshooting,
        costNote: l.costNote ?? "",
        runsLocally: l.runsLocally ?? true,
        position: li,
      };
      let lab = tx.select().from(s.labs).where(eq(s.labs.slug, l.slug)).get();
      if (!lab) lab = tx.insert(s.labs).values({ slug: l.slug, ...content, createdAt: now }).returning().get();
      else tx.update(s.labs).set(content).where(eq(s.labs.id, lab.id)).run();
      labIds.set(l.slug, lab.id);
      for (const slug of l.skills) {
        const skillId = skillIds.get(slug);
        if (!skillId) throw new Error(`Seed error: lab ${l.slug} references unknown skill ${slug}`);
        tx.insert(s.labSkills).values({ labId: lab.id, skillId }).onConflictDoNothing().run();
      }
    });
    for (const l of allLabs) {
      for (const req of l.requires ?? []) {
        const requiredLabId = labIds.get(req);
        if (!requiredLabId) throw new Error(`Seed error: lab ${l.slug} requires unknown lab ${req}`);
        tx.insert(s.labPrerequisites).values({ labId: labIds.get(l.slug)!, requiredLabId }).onConflictDoNothing().run();
      }
    }

    /* ------------------------------ projects ----------------------------- */
    PROJECTS.forEach((p, pi) => {
      const content = { title: p.title, summary: p.summary, kind: p.kind, whyItMatters: p.whyItMatters, stack: p.stack };
      let project = tx.select().from(s.projects).where(eq(s.projects.slug, p.slug)).get();
      if (!project) {
        project = tx
          .insert(s.projects)
          .values({ slug: p.slug, ...content, architecture: p.architecture, implementation: p.implementation, status: "planned", position: pi, createdAt: now })
          .returning()
          .get();
      } else {
        // Architecture and implementation notes are user-editable, so they are only set on creation.
        tx.update(s.projects).set(content).where(eq(s.projects.id, project.id)).run();
      }
      const projectId = project.id;

      p.requirements.forEach((r, ri) => {
        const content = { section: r.section, text: r.text, weight: r.weight ?? 1, requiresEvidence: r.ev ?? false, autoKey: r.autoKey ?? null, bullet: r.bullet ?? "", tags: r.tags ?? [], position: ri };
        const have = tx
          .select()
          .from(s.projectRequirements)
          .where(and(eq(s.projectRequirements.projectId, projectId), eq(s.projectRequirements.key, r.key)))
          .get();
        if (!have) tx.insert(s.projectRequirements).values({ projectId, key: r.key, ...content }).run();
        else tx.update(s.projectRequirements).set(content).where(eq(s.projectRequirements.id, have.id)).run();
      });

      const milestoneIds = new Map<string, number>();
      p.milestones.forEach((m, mi) => {
        let ms = tx
          .select()
          .from(s.projectMilestones)
          .where(and(eq(s.projectMilestones.projectId, projectId), eq(s.projectMilestones.key, m.key)))
          .get();
        if (!ms) ms = tx.insert(s.projectMilestones).values({ projectId, key: m.key, title: m.title, description: m.description, position: mi }).returning().get();
        else tx.update(s.projectMilestones).set({ title: m.title, description: m.description }).where(eq(s.projectMilestones.id, ms.id)).run();
        milestoneIds.set(m.key, ms.id);
        for (const labSlug of m.labs ?? []) {
          const labId = labIds.get(labSlug);
          if (!labId) throw new Error(`Seed error: project ${p.slug} milestone ${m.key} references unknown lab ${labSlug}`);
          tx.insert(s.milestoneLabs).values({ milestoneId: ms.id, labId }).onConflictDoNothing().run();
        }
      });

      const taskIds = new Map<string, number>();
      p.tasks.forEach((t, ti) => {
        const milestoneId = milestoneIds.get(t.milestone);
        if (!milestoneId) throw new Error(`Seed error: project ${p.slug} task ${t.key} references unknown milestone ${t.milestone}`);
        let task = tx
          .select()
          .from(s.tasks)
          .where(and(eq(s.tasks.projectId, projectId), eq(s.tasks.key, t.key)))
          .get();
        if (!task) {
          task = tx.insert(s.tasks).values({ projectId, milestoneId, key: t.key, title: t.title, details: t.details, priority: t.priority ?? 2, position: ti, createdAt: now }).returning().get();
        } else {
          tx.update(s.tasks).set({ title: t.title, details: t.details }).where(eq(s.tasks.id, task.id)).run();
        }
        taskIds.set(t.key, task.id);
      });
      for (const t of p.tasks) {
        for (const dep of t.dependsOn ?? []) {
          const dependsOnTaskId = taskIds.get(dep);
          if (!dependsOnTaskId) throw new Error(`Seed error: project ${p.slug} task ${t.key} depends on unknown task ${dep}`);
          tx.insert(s.taskDependencies).values({ taskId: taskIds.get(t.key)!, dependsOnTaskId }).onConflictDoNothing().run();
        }
      }
    });

    /* ----------------------------- questions ----------------------------- */
    for (const q of QUESTIONS) {
      const skillId = q.skill ? skillIds.get(q.skill) : undefined;
      if (q.skill && !skillId) throw new Error(`Seed error: question ${q.slug} references unknown skill ${q.skill}`);
      const content = {
        category: q.category,
        skillId: skillId ?? null,
        difficulty: q.difficulty,
        type: q.type,
        prompt: q.prompt,
        options: q.options ?? null,
        correctIndex: q.correct ?? null,
        modelAnswer: q.answer,
        rubric: q.rubric ?? [],
        tags: q.tags ?? [],
      };
      const have = tx.select().from(s.questions).where(eq(s.questions.slug, q.slug)).get();
      if (!have) tx.insert(s.questions).values({ slug: q.slug, ...content, createdAt: now }).run();
      else tx.update(s.questions).set(content).where(eq(s.questions.id, have.id)).run();
    }

    /* ------------------- first-run career starting point ----------------- */
    if (firstRun) {
      const targetLpa = local.targetCtcLpa ?? 10;
      tx.insert(s.careerGoals)
        .values([
          { kind: "goal", area: "role", title: `DevOps / Cloud Engineer offer at ₹${targetLpa}+ LPA`, notes: "Short-term objective. Judge offers on fixed in-hand pay, not headline CTC.", targetDate: local.targetDate ?? null, position: 0, createdAt: now },
          { kind: "milestone", area: "certification", title: "Pass AZ-104 (Azure Administrator)", position: 1, createdAt: now },
          { kind: "milestone", area: "career", title: "Three flagship portfolio projects published with evidence", position: 2, createdAt: now },
          { kind: "milestone", area: "certification", title: "Pass AZ-400 (DevOps Engineer Expert)", position: 3, createdAt: now },
          { kind: "goal", area: "compensation", title: "Reach a ₹1 Cr package", notes: "Long-term objective.", position: 4, createdAt: now },
        ])
        .run();
      tx.insert(s.compensationRecords).values({ kind: "target", effectiveDate: today(), label: "Short-term target", fixedLpa: targetLpa, createdAt: now }).run();
      if (local.currentCtcLpa) {
        tx.insert(s.compensationRecords).values({ kind: "current", effectiveDate: today(), label: local.employer ?? "Current role", fixedLpa: local.currentCtcLpa, createdAt: now }).run();
      }
    }

    tx.insert(s.meta).values({ key: "seed_version", value: SEED_VERSION }).onConflictDoUpdate({ target: s.meta.key, set: { value: SEED_VERSION } }).run();
    tx.insert(s.meta).values({ key: "seeded_at", value: now }).onConflictDoUpdate({ target: s.meta.key, set: { value: now } }).run();
  });

  return { seeded: true };
}
