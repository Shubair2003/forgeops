import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DB } from "@/db/client";
import * as s from "@/db/schema";
import { addDays, today } from "@/lib/dates";
import * as career from "@/server/services/career";
import { buildSnapshot, careerProgress, getDashboard, upcomingDeadlines } from "@/server/services/dashboard";
import { addEvidence } from "@/server/services/evidence";
import * as interview from "@/server/services/interview";
import * as plan from "@/server/services/plan";
import { setRequirementDone } from "@/server/services/projects";
import { freshDatabase } from "../helpers";

let db: DB;
let cleanup: () => void;
beforeAll(() => ({ db, cleanup } = freshDatabase()));
afterAll(() => cleanup());

const question = (id: number) => db.select().from(s.questions).where(eq(s.questions.id, id)).get()!;

function answer(attemptId: number, qid: number, how: "right" | "wrong" | "partial") {
  const q = question(qid);
  if (q.type === "mcq") return interview.recordAnswer(attemptId, qid, { selectedIndex: how === "right" ? q.correctIndex! : (q.correctIndex! + 1) % q.options!.length }, db);
  const hits = how === "right" ? q.rubric.map((_, i) => i) : how === "partial" ? q.rubric.slice(0, Math.ceil(q.rubric.length / 2)).map((_, i) => i) : [];
  return interview.recordAnswer(attemptId, qid, { answerText: "an answer", rubricHits: hits }, db);
}

describe("interview engine", () => {
  it("starts a practice session from one category and scores answers on the server", () => {
    const attempt = interview.startAttempt({ mode: "practice", category: "linux", count: 5 }, db);
    expect(attempt.questionIds).toHaveLength(5);
    expect(attempt.questionIds.every((id) => question(id).category === "linux")).toBe(true);
    const [a, b, c] = attempt.questionIds;
    expect(answer(attempt.id, a, "right")).toMatchObject({ result: "correct", dueAt: addDays(today(), 7) });
    expect(answer(attempt.id, b, "wrong")).toMatchObject({ result: "wrong", dueAt: addDays(today(), 1) });
    interview.recordAnswer(attempt.id, c, { skipped: true }, db);

    expect(() => interview.recordAnswer(attempt.id, 999999, { skipped: true }, db)).toThrow(/not part of this session/);
    const written = attempt.questionIds.map(question).find((q) => q.type !== "mcq");
    if (written && written.id !== a && written.id !== b && written.id !== c) expect(() => interview.recordAnswer(attempt.id, written.id, { answerText: "  " }, db)).toThrow(/Write your answer/);

    const summary = interview.finishAttempt(attempt.id, db);
    expect(summary).toMatchObject({ answered: 2, total: 5, percent: 20 });
    expect(summary.attempt.passed).toBeNull(); // practice has no pass mark
    // Unanswered questions are stored as skipped, not silently dropped.
    const loaded = interview.getAttempt(attempt.id, db)!;
    expect(loaded.answers).toHaveLength(5);
    expect(loaded.answers.filter((x) => x.result === "skipped")).toHaveLength(3);
    expect(() => interview.recordAnswer(attempt.id, a, { skipped: true }, db)).toThrow(/already been finished/);
    // Skipped questions are not scheduled.
    expect(db.select().from(s.questionProgress).all()).toHaveLength(2);
  });

  it("re-marking an answer in the same session does not advance the schedule twice", () => {
    const attempt = interview.startAttempt({ mode: "practice", category: "docker", count: 2 }, db);
    const qid = attempt.questionIds[0];
    answer(attempt.id, qid, "right");
    answer(attempt.id, qid, "wrong");
    const p = db.select().from(s.questionProgress).where(eq(s.questionProgress.questionId, qid)).get()!;
    expect(p).toMatchObject({ reps: 1, lastResult: "wrong" });
    interview.deleteAttempt(attempt.id, db);
  });

  it("refuses to finish an empty session and reports when nothing is due", () => {
    const attempt = interview.startAttempt({ mode: "timed", count: 3 }, db);
    expect(attempt.timeLimitSec).toBe(270);
    expect(() => interview.finishAttempt(attempt.id, db)).toThrow(/at least one question/);
    interview.deleteAttempt(attempt.id, db);
    expect(() => interview.startAttempt({ mode: "review", count: 5 }, db)).toThrow(/No questions are due/);
    expect(() => interview.startAttempt({ mode: "skill_quiz" }, db)).toThrow(/Choose a skill/);
    expect(() => interview.startAttempt({ mode: "practice", count: 0 }, db)).toThrow();
  });

  it("serves due questions in review mode", () => {
    db.update(s.questionProgress).set({ dueAt: addDays(today(), -1) }).run();
    const answered = db.select().from(s.questionProgress).all().length; // two Linux answers plus the re-marked Docker one
    expect(answered).toBe(3);
    const review = interview.startAttempt({ mode: "review", count: 10 }, db);
    expect(review.questionIds).toHaveLength(answered);
    expect(interview.dueQuestionCount(db)).toBe(answered);
    expect(interview.startAttempt({ mode: "review", category: "linux", count: 10 }, db).questionIds).toHaveLength(2);
    interview.deleteAttempt(review.id, db);
  });

  it("builds a mock interview without multiple choice, with behavioural, troubleshooting and design questions", () => {
    const mock = interview.startAttempt({ mode: "mock", count: 8 }, db);
    const qs = mock.questionIds.map(question);
    expect(qs).toHaveLength(8);
    expect(qs.some((q) => q.type === "mcq")).toBe(false);
    expect(qs.filter((q) => q.category === "behavioural")).toHaveLength(2);
    expect(qs.some((q) => q.category === "troubleshooting")).toBe(true);
    expect(qs.some((q) => q.category === "system-design")).toBe(true);
    expect(qs[0].category).toBe("behavioural"); // opens the way an interview does
    expect(mock.timeLimitSec).toBe(8 * 5 * 60);
    interview.deleteAttempt(mock.id, db);
  });

  it("flags a weak category, keeps it open between thresholds and clears it at 75%", () => {
    const run = (how: ("right" | "wrong")[]) => {
      const ids = interview.listQuestions({ category: "aws" }, db).slice(0, how.length).map((q) => q.id);
      const attempt = db.insert(s.assessmentAttempts).values({ mode: "practice", title: "AWS", category: "aws", questionIds: ids, startedAt: new Date().toISOString() }).returning().get();
      ids.forEach((id, i) => answer(attempt.id, id, how[i]));
      interview.finishAttempt(attempt.id, db);
    };
    run(["wrong", "wrong", "right", "wrong"]);
    let weak = interview.listWeakAreas(db).find((w) => w.scope === "category" && w.category === "aws");
    expect(weak).toMatchObject({ accuracy: 0.25, sampleSize: 4, status: "open" });
    run(["right", "right", "right", "wrong"]); // 75%: cleared
    weak = interview.listWeakAreas(db).find((w) => w.scope === "category" && w.category === "aws");
    expect(weak).toBeUndefined();
    const r = interview.interviewReadiness(db);
    expect(r.categories.find((c) => c.category === "aws")).toMatchObject({ answered: 4, correct: 3, wrong: 1 });
    expect(r.total).toBe(125);
  });

  it("offers adaptive practice only when the skill profile gives it something to draw on", () => {
    db.delete(s.weakAreas).run();
    expect(() => interview.startAttempt({ mode: "practice", adaptive: true, count: 5 }, db)).toThrow(/Nothing qualifies yet/);
    const skill = db.select().from(s.skills).where(eq(s.skills.slug, "k8s-troubleshooting")).get()!;
    db.update(s.skills).set({ status: "learning" }).where(eq(s.skills.id, skill.id)).run();
    const adaptive = interview.startAttempt({ mode: "practice", adaptive: true, count: 5 }, db);
    expect(adaptive.questionIds.length).toBeGreaterThan(0);
    expect(adaptive.questionIds.every((id) => question(id).skillId === skill.id)).toBe(true);
    interview.deleteAttempt(adaptive.id, db);
    db.update(s.skills).set({ status: "not_started" }).where(eq(s.skills.id, skill.id)).run(); // leave the profile as it was
  });

  it("validates custom questions and protects starter ones", () => {
    const base = { category: "linux" as const, difficulty: "medium" as const, type: "scenario" as const, prompt: "A server is out of file descriptors. What now?", options: [], correctIndex: null, modelAnswer: "Check ulimit and lsof, find the leak, raise the limit as a stopgap.", rubric: ["ulimit", "lsof"], skillId: null };
    expect(() => interview.createQuestion({ ...base, rubric: ["one"] }, db)).toThrow(/at least two rubric points/);
    expect(() => interview.createQuestion({ ...base, modelAnswer: "short" }, db)).toThrow(/model answer/);
    expect(() => interview.createQuestion({ ...base, type: "mcq", options: ["a", "b"], correctIndex: 5 }, db)).toThrow(/which option is correct/);
    expect(() => interview.createQuestion({ ...base, type: "mcq", options: ["a"], correctIndex: 0 }, db)).toThrow(/at least two options/);
    const q = interview.createQuestion(base, db);
    expect(q.isCustom).toBe(true);
    interview.updateQuestion(q.id, { ...base, difficulty: "hard" }, db);
    expect(interview.listQuestions({ q: "file descriptors" }, db)[0].difficulty).toBe("hard");
    interview.deleteQuestion(q.id, db);
    expect(() => interview.deleteQuestion(interview.listQuestions({}, db)[0].id, db)).toThrow(/cannot be deleted/);
  });
});

describe("career tracker", () => {
  it("creates applications, reuses companies and stamps the applied date", () => {
    const a = career.createApplication({ company: "Acme Cloud", role: "DevOps Engineer", status: "applied", url: "https://jobs.example.com/1", salaryListed: "10-14 LPA" }, db);
    const b = career.createApplication({ company: "  acme cloud ", role: "SRE", status: "wishlist" }, db);
    expect(a.companyId).toBe(b.companyId);
    expect(a.dateApplied).toBe(today());
    expect(b.dateApplied).toBeNull();
    expect(career.listCompanies(db).find((c) => c.name === "Acme Cloud")).toMatchObject({ applications: 2, active: 2 });
    expect(() => career.createApplication({ company: "", role: "x", status: "applied" }, db)).toThrow(/Company is required/);
    expect(() => career.createApplication({ company: "X", role: "Y", status: "applied", url: "javascript:alert(1)" }, db)).toThrow(/http/);
    expect(() => career.createApplication({ company: "X", role: "Y", status: "applied", fit: 9 }, db)).toThrow(/1 to 5/);
    expect(() => career.createApplication({ company: "X", role: "Y", status: "applied", offeredFixedLpa: -1 }, db)).toThrow(/negative/);
  });

  it("moves an application through stages and computes honest statistics", () => {
    const [a] = career.listApplications({ q: "DevOps Engineer" }, db);
    career.addStage(a.id, { name: "Technical round 1", scheduledAt: addDays(today(), 3), notes: "" }, db);
    expect(career.getApplication(a.id, db)!.application.status).toBe("interview");
    expect(career.upcomingInterviews(db)).toHaveLength(1);
    const stats = career.applicationStats(db);
    expect(stats).toMatchObject({ total: 2, sent: 1, responded: 1, interviews: 1, offers: 0 });
    expect(stats.byStatus.wishlist).toBe(1);
    expect(stats.perWeek.at(-1)!.sent).toBe(1);
    career.updateApplication(a.id, { company: "Acme Cloud", role: "DevOps Engineer", status: "offer", offeredFixedLpa: 11.5, offeredVariableLpa: 1 }, db);
    expect(career.compensationOverview(db).offers).toEqual([expect.objectContaining({ company: "Acme Cloud", fixedLpa: 11.5, variableLpa: 1 })]);
  });

  it("surfaces follow-ups and stale applications", () => {
    const old = career.createApplication({ company: "Quiet Corp", role: "Cloud Engineer", status: "applied", dateApplied: addDays(today(), -20) }, db);
    const due = career.createApplication({ company: "Chase Ltd", role: "Platform Engineer", status: "screening", nextStep: "Email recruiter", nextActionDate: addDays(today(), -1) }, db);
    const stats = career.applicationStats(db);
    expect(stats.stale.map((x) => x.id)).toEqual([old.id]);
    expect(stats.followUps.map((x) => x.id)).toEqual([due.id]);
    const snapshot = buildSnapshot(db);
    expect(snapshot.staleApplications).toBe(1);
    expect(snapshot.followUps[0]).toMatchObject({ company: "Chase Ltd", nextStep: "Email recruiter" });
    expect(snapshot.upcomingInterviews[0].company).toBe("Acme Cloud");
    expect(upcomingDeadlines(30, db).map((d) => d.kind)).toEqual(expect.arrayContaining(["Interview", "Follow-up"]));
  });

  it("imports a tracker CSV, matches on re-import and keeps notes written here", () => {
    const csv = `date_added,date_applied,company,role,location,salary_listed,fit,tier,source,url,status,next_step,notes
2026-11-09,2026-11-09,PMS Consulting,DevOps Engineer,Bengaluru,10-16 LPA,4,C,naukri,https://example.com/job/1,applied,,"Docker, Terraform, K8s"
2026-11-09,,HMG Technology,Senior DevOps Engineer,Remote,8-18 LPA,5,C,linkedin,https://example.com/job/2,manual,Apply on site,
2026-11-10,2026-11-10,No Link Ltd,Cloud Engineer,Pune,,3,B,hirist,,shortlisted,,
2026-11-10,2026-11-10,,Missing Company,,,,,,,applied,,
2026-11-10,bad-date,Bad Date Co,Role,,,,,,,applied,,
2026-11-10,2026-11-10,Odd Status Co,Role,,,,,,,pondering,,`;
    const first = career.importApplicationsCsv(csv, db);
    expect(first).toMatchObject({ created: 3, updated: 0, unchanged: 0, companiesCreated: 3 });
    expect(first.skipped.map((x) => x.reason)).toEqual(["missing company or role", "date_applied is not YYYY-MM-DD", "unknown status “pondering”"]);
    const imported = career.listApplications({ q: "PMS" }, db)[0];
    expect(imported).toMatchObject({ status: "applied", fit: 4, tier: "C", source: "naukri", notes: "Docker, Terraform, K8s", dateApplied: "2026-11-09" });
    expect(career.listApplications({ q: "HMG" }, db)[0].status).toBe("wishlist"); // "manual" means still to apply
    expect(career.listApplications({ q: "No Link" }, db)[0].status).toBe("screening");

    expect(career.importApplicationsCsv(csv, db)).toMatchObject({ created: 0, updated: 0, unchanged: 3 });

    career.updateApplication(imported.id, { company: imported.company, role: imported.role, status: "applied", url: imported.url, notes: "My own note", fit: 4, tier: "C", source: "naukri", location: "Bengaluru", salaryListed: "10-16 LPA", dateApplied: "2026-11-09" }, db);
    const changed = csv.replace("https://example.com/job/1,applied", "https://example.com/job/1,rejected").replace("No Link Ltd,Cloud Engineer,Pune,,3,B,hirist,,shortlisted", "No Link Ltd,Cloud Engineer,Pune,,3,B,hirist,,interview");
    expect(career.importApplicationsCsv(changed, db)).toMatchObject({ created: 0, updated: 2, unchanged: 1 });
    const after = career.listApplications({ q: "PMS" }, db)[0];
    expect(after.status).toBe("rejected");
    expect(after.notes).toBe("My own note"); // not overwritten by the CSV

    expect(() => career.importApplicationsCsv("name,title\na,b", db)).toThrow(/needs at least/);
    expect(() => career.importApplicationsCsv("", db)).toThrow(/empty/);
    const exported = career.exportApplicationsCsv(db);
    expect(exported.split("\n")[0]).toContain("company,role");
    expect(exported).toContain("PMS Consulting");
  });

  it("analyses a job description against evidence, and the result changes only when evidence does", () => {
    const jd = "Requirements:\n- Terraform and Azure experience\n- Kubernetes and Docker\n- Jenkins pipelines\nNice to have: Helm";
    const before = career.analyseJobText(jd, db);
    const level = (g: typeof before, key: string) => g.rows.find((r) => r.key === key)!.level;
    expect(level(before, "terraform")).toBe("gap");
    expect(level(before, "jenkins")).toBe("untracked");
    expect(before.rows.find((r) => r.key === "helm")!.preferred).toBe(true);
    expect(before.matchPercent).toBe(0);
    expect(() => career.analyseJobText("too short", db)).toThrow(/full job description/);

    // Learning a Terraform skill moves it to "learning"; nothing else changes.
    const tf = db.select().from(s.skills).where(eq(s.skills.slug, "tf-core-workflow")).get()!;
    db.update(s.skills).set({ status: "learning" }).where(eq(s.skills.id, tf.id)).run();
    expect(level(career.analyseJobText(jd, db), "terraform")).toBe("learning");

    // A verified, evidenced project requirement tagged terraform makes it "demonstrated".
    const req = db.select().from(s.projectRequirements).all().find((r) => r.key === "r1" && r.tags.includes("terraform"))!;
    setRequirementDone(req.id, true, db);
    expect(level(career.analyseJobText(jd, db), "terraform")).toBe("learning"); // ticked without evidence proves nothing
    addEvidence({ kind: "link", title: "State backend", url: "https://github.com/me/infra/pull/3", requirementId: req.id }, db);
    const after = career.analyseJobText(jd, db);
    expect(level(after, "terraform")).toBe("demonstrated");
    expect(level(after, "azure")).toBe("demonstrated"); // the same requirement is tagged azure
    expect(level(after, "docker")).toBe("gap");
    expect(after.matchPercent).toBeGreaterThan(before.matchPercent);
    expect(after.rows.find((r) => r.key === "terraform")!.proof.join(" ")).toContain("Azure Infrastructure Automation");
  });

  it("offers resume bullets only for verified work and refuses unmeasured numbers", () => {
    const bullets = career.suggestBullets(["terraform"], db);
    expect(bullets).toHaveLength(1);
    expect(bullets[0].text).toContain("remote state");
    expect(bullets[0].matched).toContain("terraform");
    career.saveBullet({ text: bullets[0].text, sourceType: "project", sourceId: bullets[0].requirementId, tags: bullets[0].tags }, db);
    expect(() => career.saveBullet({ text: bullets[0].text, sourceType: "project", sourceId: bullets[0].requirementId, tags: [] }, db)).toThrow(/already in your bank/);
    expect(() => career.saveBullet({ text: "Cut image size from [before] to [after] with multi-stage builds", sourceType: "manual", sourceId: null, tags: [] }, db)).toThrow(/placeholders/);
    const unverified = db.select().from(s.projectRequirements).all().find((r) => r.key === "r7")!;
    expect(() => career.saveBullet({ text: "Implemented a pull-request pipeline for Terraform", sourceType: "project", sourceId: unverified.id, tags: [] }, db)).toThrow(/not verified/);
    expect(career.listBullets(db)).toHaveLength(1);
  });

  it("saves a job description on an application and manages goals, pay and resume versions", () => {
    const [a] = career.listApplications({ q: "Quiet" }, db);
    const r = career.saveJobDescription(a.id, "We need Azure, Terraform and Kubernetes. 4+ years of experience required for this role.", db);
    expect(r.minYears).toBe(4);
    expect(career.getApplication(a.id, db)!.jd!.extractedSkills.map((k) => k.key)).toEqual(expect.arrayContaining(["azure", "terraform", "kubernetes"]));
    career.saveJobDescription(a.id, "Updated text that only mentions Docker and nothing else at all here.", db);
    expect(db.select().from(s.jobDescriptions).where(eq(s.jobDescriptions.applicationId, a.id)).all()).toHaveLength(1);

    expect(() => career.addCompensationRecord({ kind: "current", effectiveDate: today(), label: "", fixedLpa: 0, variableLpa: 0, notes: "" }, db)).toThrow(/positive/);
    career.addCompensationRecord({ kind: "current", effectiveDate: today(), label: "Now", fixedLpa: 4.5, variableLpa: 0, notes: "" }, db);
    career.addCompensationRecord({ kind: "target", effectiveDate: today(), label: "Target", fixedLpa: 10, variableLpa: 0, notes: "" }, db);
    expect(career.compensationOverview(db)).toMatchObject({ current: { fixedLpa: 4.5 }, target: { fixedLpa: 10 } });

    const goal = career.addGoal({ kind: "milestone", area: "certification", title: "Pass CKA", notes: "", targetDate: addDays(today(), 60) }, db);
    career.updateGoal(goal.id, { status: "achieved", targetDate: null, achievedDate: null, notes: "" }, db);
    expect(career.listGoals(db).find((g) => g.id === goal.id)).toMatchObject({ status: "achieved", achievedDate: today() });

    const v1 = career.addResumeVersion({ label: "v4", targetRole: "", fileUrl: "", notes: "", isCurrent: true }, db);
    const v2 = career.addResumeVersion({ label: "v5", targetRole: "DevOps", fileUrl: "resume/v5.pdf", notes: "", isCurrent: true }, db);
    expect(career.listResumeVersions(db).filter((v) => v.isCurrent).map((v) => v.id)).toEqual([v2.id]);
    career.setCurrentResume(v1.id, db);
    expect(career.listResumeVersions(db).find((v) => v.isCurrent)!.id).toBe(v1.id);
    expect(() => career.deleteCompany(a.companyId, db)).toThrow(/has 1 application/);
  });
});

describe("command centre", () => {
  it("measures progress from recorded work and plans a day without duplicates", () => {
    const progress = careerProgress(db);
    const byKey = Object.fromEntries(progress.components.map((c) => [c.key, c]));
    expect(byKey.skills).toMatchObject({ value: 0, max: 70 });
    expect(byKey.labs).toMatchObject({ value: 0, max: 29 });
    expect(byKey.projects.value).toBe(3); // the one verified weight-3 requirement
    expect(byKey.interview.max).toBe(125);
    expect(byKey.interview.value).toBeGreaterThan(0);
    expect(progress.overall).toBe(Math.round((progress.components.reduce((n, c) => n + c.value / c.max, 0) / 4) * 100));

    const d = getDashboard(db);
    expect(d.history).toHaveLength(1);
    expect(d.history[0].date).toBe(today());
    getDashboard(db);
    expect(db.select().from(s.progressSnapshots).all()).toHaveLength(1); // one row per day, updated in place
    expect(d.priorities.length).toBeGreaterThan(3);
    expect(d.priorities[0].kind).toBe("interview");

    const p = d.priorities[0];
    plan.addPlanItem({ date: today(), title: p.title, refKey: p.key, href: p.href, source: "generated" }, db);
    expect(() => plan.addPlanItem({ date: today(), title: p.title, refKey: p.key }, db)).toThrow(/already on the plan/);
    expect(() => plan.addPlanItem({ date: "tomorrow", title: "x y z" }, db)).toThrow(/valid date/);
    const y = addDays(today(), -1);
    plan.addPlanItem({ date: y, title: "Unfinished from yesterday" }, db);
    const done = plan.addPlanItem({ date: y, title: "Finished yesterday" }, db);
    plan.setPlanItemDone(done.id, true, db);
    expect(plan.carryOver(today(), db)).toBe(1);
    expect(plan.carryOver(today(), db)).toBe(0);
    expect(plan.getPlan(today(), db).map((i) => i.title)).toContain("Unfinished from yesterday");
    expect(plan.getPlan(y, db)).toHaveLength(2); // nothing is removed from the earlier day

    for (let i = 0; i < 7; i++) plan.addWeeklyObjective(`Objective ${i}`, undefined, db);
    expect(() => plan.addWeeklyObjective("One too many", undefined, db)).toThrow(/Seven objectives/);
  });
});
