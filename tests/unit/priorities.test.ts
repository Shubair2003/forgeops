import { describe, expect, it } from "vitest";
import { buildPriorities, type Snapshot } from "@/lib/priorities";

const empty: Snapshot = {
  today: "2026-11-15",
  dueQuestions: 0,
  dueCategories: [],
  upcomingInterviews: [],
  followUps: [],
  staleApplications: 0,
  labsInProgress: [],
  recommendedLabs: [],
  readyForQuiz: [],
  gateReady: [],
  needsRevision: [],
  reviewDue: [],
  weak: [],
  inProgressSkills: [],
  nextSkills: [],
  projectTasks: [],
  activeProjects: 1,
  certs: [],
  profileIncomplete: false,
};

describe("daily priority engine", () => {
  it("suggests nothing when nothing is open", () => {
    expect(buildPriorities(empty)).toEqual([]);
  });

  it("puts an imminent interview ahead of everything else", () => {
    const p = buildPriorities({
      ...empty,
      dueQuestions: 12,
      dueCategories: ["Linux"],
      upcomingInterviews: [{ applicationId: 7, company: "Acme", stage: "Technical round", date: "2026-11-16" }],
      inProgressSkills: [{ slug: "tf-state", name: "State", nextCriterion: "Import a resource", criteriaDone: 1, criteriaTotal: 3 }],
    });
    expect(p.map((x) => x.kind)).toEqual(["interview", "review", "learn"]);
    expect(p[0].href).toBe("/career/applications/7");
    expect(p[0].reason).toContain("tomorrow");
    expect(p[1].title).toBe("Review 12 due questions");
    expect(p[2].reason).toContain("Import a resource");
  });

  it("ignores interviews that are past or more than a week away", () => {
    const p = buildPriorities({ ...empty, upcomingInterviews: [{ applicationId: 1, company: "A", stage: "s", date: "2026-11-01" }, { applicationId: 2, company: "B", stage: "s", date: "2026-12-20" }] });
    expect(p).toEqual([]);
  });

  it("ranks an overdue follow-up above routine learning and explains why", () => {
    const p = buildPriorities({ ...empty, followUps: [{ id: 3, company: "Beta", role: "SRE", nextStep: "Email recruiter", nextActionDate: "2026-11-12" }], nextSkills: [{ slug: "x", name: "X", area: "Linux" }] });
    expect(p[0]).toMatchObject({ kind: "followup", title: "Beta: Email recruiter" });
    expect(p[0].reason).toContain("3 days ago");
    expect(p.at(-1)?.kind).toBe("learn");
  });

  it("only suggests starting new skills when fewer than three are in progress", () => {
    const inProgress = [1, 2, 3].map((n) => ({ slug: `s${n}`, name: `S${n}`, nextCriterion: null, criteriaDone: 0, criteriaTotal: 2 }));
    const next = [{ slug: "new", name: "New", area: "Docker" }];
    expect(buildPriorities({ ...empty, inProgressSkills: inProgress, nextSkills: next }).some((p) => p.key === "start:new")).toBe(false);
    expect(buildPriorities({ ...empty, inProgressSkills: inProgress.slice(0, 1), nextSkills: next }).some((p) => p.key === "start:new")).toBe(true);
  });

  it("raises a project task that is overdue", () => {
    const base = { projectSlug: "p", projectTitle: "P", inProgress: false };
    const p = buildPriorities({ ...empty, projectTasks: [{ ...base, taskTitle: "late", dueDate: "2026-11-10" }, { ...base, taskTitle: "later", dueDate: null }] });
    expect(p[0].title).toBe("P: late");
    expect(p[0].reason).toContain("overdue by 5 days");
  });

  it("covers setup, stale applications, exams, weak areas and gate-ready skills", () => {
    const p = buildPriorities({
      ...empty,
      activeProjects: 0,
      profileIncomplete: true,
      staleApplications: 4,
      certs: [{ code: "AZ-104", examDate: "2026-11-25", weakestDomain: "Storage" }],
      weak: [{ label: "Networking", href: "/x", accuracy: 0.3, reason: "30% on 4 questions" }],
      gateReady: [{ slug: "g", name: "G" }],
      readyForQuiz: [{ slug: "q", name: "Q" }],
      needsRevision: [{ slug: "r", name: "R" }],
      reviewDue: [{ slug: "d", name: "D", nextReviewAt: "2026-11-14" }],
      labsInProgress: [{ slug: "l", title: "L" }],
      recommendedLabs: [{ slug: "rl", title: "RL", estMinutes: 45, forSkill: "S" }],
    });
    expect(new Set(p.map((x) => x.kind))).toEqual(new Set(["cert", "lab", "assess", "revision", "weak", "project", "application", "setup"]));
    expect(p[0].kind).toBe("cert");
    expect(p[0].reason).toContain("Storage");
    expect(p.at(-1)?.kind).toBe("setup");
    // Keys are unique, so a suggestion cannot be planned twice.
    expect(new Set(p.map((x) => x.key)).size).toBe(p.length);
  });

  it("is deterministic", () => {
    const s = { ...empty, dueQuestions: 3, nextSkills: [{ slug: "a", name: "A", area: "Git" }, { slug: "b", name: "B", area: "Git" }] };
    expect(buildPriorities(s)).toEqual(buildPriorities(s));
  });
});
