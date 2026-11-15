import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DB } from "@/db/client";
import * as s from "@/db/schema";
import { finishAttempt, recordAnswer, startAttempt } from "@/server/services/interview";
import { completeAttempt, setCheckDone, startAttempt as startLab } from "@/server/services/labs";
import * as learning from "@/server/services/learning";
import { freshDatabase } from "../helpers";

let db: DB;
let cleanup: () => void;
beforeAll(() => ({ db, cleanup } = freshDatabase()));
afterAll(() => cleanup());

const skillBy = (slug: string) => learning.getSkillBySlug(slug, db)!;
const criteriaOf = (skillId: number) => db.select().from(s.skillCriteria).where(eq(s.skillCriteria.skillId, skillId)).all();

function passQuiz(skillId: number, correct = true) {
  const attempt = startAttempt({ mode: "skill_quiz", skillId }, db);
  for (const qid of attempt.questionIds) {
    const q = db.select().from(s.questions).where(eq(s.questions.id, qid)).get()!;
    if (q.type === "mcq") recordAnswer(attempt.id, qid, { selectedIndex: correct ? q.correctIndex! : (q.correctIndex! + 1) % q.options!.length }, db);
    else recordAnswer(attempt.id, qid, { answerText: "my answer", rubricHits: correct ? q.rubric.map((_, i) => i) : [] }, db);
  }
  return finishAttempt(attempt.id, db);
}

function completeLab(slug: string, selfRating = 4) {
  const lab = db.select().from(s.labs).where(eq(s.labs.slug, slug)).get()!;
  const attempt = startLab(lab.id, { acknowledgeCost: true }, db);
  for (const v of lab.validation) setCheckDone(attempt.id, v.id, true, db);
  return completeAttempt(attempt.id, { reflection: "Learned how locking works and what breaks it.", selfRating, durationMinutes: 50 }, db);
}

describe("competency gate", () => {
  it("refuses to mark a skill competent while requirements are unmet, and says which", () => {
    const skill = skillBy("tf-state");
    const gate = learning.evaluateGate(skill.id, db);
    expect(gate.ready).toBe(false);
    expect(gate.checks.map((c) => [c.key, c.required, c.met])).toEqual([["criteria", true, false], ["assessment", true, false], ["lab", true, false]]);
    expect(() => learning.setSkillStatus(skill.id, "competent", db)).toThrow(/cannot be marked competent yet/);
    expect(skillBy("tf-state").status).toBe("not_started");
  });

  it("allows the other statuses freely", () => {
    const skill = skillBy("tf-state");
    for (const status of ["learning", "practising", "assessment_pending", "needs_revision", "not_started"] as const) {
      expect(learning.setSkillStatus(skill.id, status, db).status).toBe(status);
    }
  });

  it("does not move a skill forward when resources are marked as read", () => {
    const skill = skillBy("tf-state");
    for (const r of db.select().from(s.resources).where(eq(s.resources.skillId, skill.id)).all()) learning.setResourceCompleted(r.id, true, db);
    expect(skillBy("tf-state").status).toBe("not_started");
    expect(learning.evaluateGate(skill.id, db).ready).toBe(false);
  });

  it("opens only when criteria, quiz and lab are all satisfied", () => {
    const skill = skillBy("tf-state");
    for (const c of criteriaOf(skill.id)) learning.setCriterion(c.id, true, undefined, db);
    expect(skillBy("tf-state").status).toBe("learning"); // first real progress
    expect(learning.evaluateGate(skill.id, db).ready).toBe(false);

    expect(passQuiz(skill.id).attempt.passed).toBe(true);
    expect(learning.evaluateGate(skill.id, db).ready).toBe(false); // lab still missing

    completeLab("tf-local-workflow"); // links tf-core-workflow, not tf-state
    expect(learning.evaluateGate(skill.id, db).checks.find((c) => c.key === "lab")!.met).toBe(false);
    completeLab("tf-azure-remote-state");
    const gate = learning.evaluateGate(skill.id, db);
    expect(gate.ready).toBe(true);
    // Prerequisite not yet competent is a warning, not a block.
    expect(gate.warnings.join(" ")).toContain("Core workflow and HCL");

    const done = learning.setSkillStatus(skill.id, "competent", db);
    expect(done.status).toBe("competent");
    expect(done.reviewIntervalDays).toBe(learning.FIRST_REVIEW_DAYS);
    expect(done.nextReviewAt).toBeTruthy();
  });

  it("withdraws competence when a criterion is reopened", () => {
    const skill = skillBy("tf-state");
    const r = learning.setCriterion(criteriaOf(skill.id)[0].id, false, undefined, db);
    expect(r.demoted).toBe(true);
    expect(skillBy("tf-state").status).toBe("needs_revision");
    learning.setCriterion(criteriaOf(skill.id)[0].id, true, undefined, db);
    learning.setSkillStatus(skill.id, "competent", db);
  });

  it("withdraws competence when the skill quiz is failed", () => {
    const skill = skillBy("tf-state");
    const summary = passQuiz(skill.id, false);
    expect(summary.attempt.passed).toBe(false);
    expect(summary.skillDemoted).toBe(true);
    expect(skillBy("tf-state").status).toBe("needs_revision");
    expect(learning.evaluateGate(skill.id, db).ready).toBe(false); // latest quiz is a fail
  });

  it("schedules revisions: solid doubles the interval, shaky resets it", () => {
    const skill = skillBy("tf-core-workflow");
    db.update(s.skills).set({ status: "competent", reviewIntervalDays: 30 }).where(eq(s.skills.id, skill.id)).run();
    expect(learning.recordSkillReview(skill.id, "solid", db).reviewIntervalDays).toBe(60);
    expect(learning.recordSkillReview(skill.id, "solid", db).reviewIntervalDays).toBe(120);
    expect(learning.recordSkillReview(skill.id, "solid", db).reviewIntervalDays).toBe(180); // capped
    const shaky = learning.recordSkillReview(skill.id, "shaky", db);
    expect(shaky).toMatchObject({ status: "needs_revision", reviewIntervalDays: 7 });
  });
});

describe("roadmap", () => {
  it("lists areas in order with prerequisite readiness", () => {
    const areas = learning.listRoadmap(undefined, db);
    expect(areas.map((a) => a.slug).slice(0, 5)).toEqual(["linux", "networking", "git", "scripting", "azure-admin"]);
    const troubleshooting = areas[0].skills.find((k) => k.slug === "linux-troubleshooting")!;
    expect(troubleshooting.prereqs.length).toBe(3);
    expect(troubleshooting.ready).toBe(false);
    expect(areas[0].skills.find((k) => k.slug === "linux-filesystem-permissions")!.ready).toBe(true);
  });

  it("creates a custom skill and insists on a completion criterion", () => {
    const area = learning.listRoadmap(undefined, db)[0];
    expect(() => learning.createSkill({ categoryId: area.id, name: "Custom", level: "beginner", description: "", objectives: [], criteria: [] }, db)).toThrow();
    expect(() => learning.createSkill({ categoryId: area.id, name: "Custom", level: "beginner", description: "", objectives: [], criteria: ["short"] }, db)).toThrow();
    const a = learning.createSkill({ categoryId: area.id, name: "Ansible playbooks", level: "intermediate", description: "x", objectives: ["o"], criteria: ["Write an idempotent playbook"] }, db);
    const b = learning.createSkill({ categoryId: area.id, name: "Ansible playbooks", level: "intermediate", description: "x", objectives: [], criteria: ["Write an idempotent playbook"] }, db);
    expect(a.slug).toBe("ansible-playbooks");
    expect(b.slug).toBe("ansible-playbooks-2");
    expect(a.isCustom).toBe(true);
    // A custom skill with no quiz and no lab needs only its criteria.
    const c = criteriaOf(a.id)[0];
    learning.setCriterion(c.id, true, undefined, db);
    expect(learning.setSkillStatus(a.id, "competent", db).status).toBe("competent");
    expect(() => learning.deleteCriterion(c.id, db)).toThrow(/at least one/);
    learning.deleteSkill(b.id, db);
    expect(learning.getSkillBySlug("ansible-playbooks-2", db)).toBeUndefined();
    expect(() => learning.deleteSkill(skillBy("tf-state").id, db)).toThrow(/cannot be deleted/);
  });

  it("rejects circular and self prerequisites", () => {
    const a = skillBy("tf-core-workflow");
    const b = skillBy("tf-state"); // already requires tf-core-workflow
    const c = skillBy("tf-cicd"); // requires tf-state
    expect(() => learning.addPrerequisite(a.id, a.id, db)).toThrow(/own prerequisite/);
    expect(() => learning.addPrerequisite(a.id, b.id, db)).toThrow(/circular/);
    expect(() => learning.addPrerequisite(a.id, c.id, db)).toThrow(/circular/);
    learning.addPrerequisite(c.id, a.id, db); // fine: same direction as the existing chain
    learning.removePrerequisite(c.id, a.id, db);
  });

  it("validates assignments, resources and notes", () => {
    const skill = skillBy("bash-scripting");
    const assignment = db.select().from(s.learningMilestones).where(eq(s.learningMilestones.skillId, skill.id)).all()[0];
    expect(() => learning.updateAssignment(assignment.id, { status: "done", submission: "" }, db)).toThrow(/link or a short note/);
    learning.updateAssignment(assignment.id, { status: "done", submission: "https://github.com/me/backup-script" }, db);
    expect(db.select().from(s.learningMilestones).where(eq(s.learningMilestones.id, assignment.id)).get()!.completedAt).toBeTruthy();
    expect(() => learning.addResource(skill.id, { title: "x", url: "notaurl", kind: "docs" }, db)).toThrow(/http/);
    expect(() => learning.setSelfRating(skill.id, 9, db)).toThrow();
    learning.updateSkillNotes(skill.id, "# Notes", db);
    expect(learning.getSkillDetail("bash-scripting", db)!.skill.notes).toBe("# Notes");
    expect(learning.getSkillDetail("nope", db)).toBeNull();
  });
});
