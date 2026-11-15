import { describe, expect, it } from "vitest";
import { rankBullets } from "@/lib/bullets";
import { parseCsv, parseCsvObjects, toCsv } from "@/lib/csv";
import { estimateInHand, newRegimeTax } from "@/lib/ctc";
import { addDays, daysBetween, formatDate, isValidDate, relativeDay, weekStart } from "@/lib/dates";
import { extractSkills } from "@/lib/jd";
import { generateReadme } from "@/lib/project-docs";
import { computeScore, rowState, type ScoreRow } from "@/lib/project-score";
import { credit, isMastered, nextSrs, resultFromRubric } from "@/lib/srs";
import { formatLpa, lines, slugify } from "@/lib/utils";

describe("dates", () => {
  it("adds days across month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetween("2026-11-01", "2026-11-15")).toBe(14);
  });
  it("finds the Monday of a week", () => {
    expect(weekStart("2026-11-15")).toBe("2026-11-09"); // Sunday belongs to the week that began on Monday the 9th
    expect(weekStart("2026-11-09")).toBe("2026-11-09");
  });
  it("validates and formats", () => {
    expect(isValidDate("2026-02-30")).toBe(false);
    expect(isValidDate("2026-02-28")).toBe(true);
    expect(isValidDate("28/02/2026")).toBe(false);
    expect(formatDate("2026-11-07")).toBe("7 Nov 2026");
    expect(relativeDay("2026-11-16", "2026-11-15")).toBe("tomorrow");
    expect(relativeDay("2026-11-10", "2026-11-15")).toBe("5 days ago");
  });
});

describe("utils", () => {
  it("slugifies, splits lines and formats pay", () => {
    expect(slugify("  Azure CNI: Overlay & more! ")).toBe("azure-cni-overlay-more");
    expect(lines(" a \n\n b\r\n")).toEqual(["a", "b"]);
    expect(formatLpa(3.95)).toBe("₹3.95 LPA");
    expect(formatLpa(100)).toBe("₹1 Cr");
    expect(formatLpa(null)).toBe("—");
  });
});

describe("spaced repetition", () => {
  it("follows 7, 14, 30, 60 days for consecutive correct answers", () => {
    let s = nextSrs(null, "correct", "2026-11-01");
    expect(s).toMatchObject({ streak: 1, intervalDays: 7, dueAt: "2026-11-08", reps: 1 });
    s = nextSrs(s, "correct", "2026-11-08");
    expect(s.intervalDays).toBe(14);
    s = nextSrs(s, "correct", "2026-11-22");
    expect(s.intervalDays).toBe(30);
    expect(isMastered(s.streak)).toBe(true);
    s = nextSrs(s, "correct", "2026-12-22");
    s = nextSrs(s, "correct", "2027-02-20");
    expect(s.intervalDays).toBe(60); // capped
  });
  it("resets the streak on a wrong or partial answer", () => {
    const good = nextSrs(nextSrs(null, "correct", "2026-11-01"), "correct", "2026-11-08");
    const wrong = nextSrs(good, "wrong", "2026-11-22");
    expect(wrong).toMatchObject({ streak: 0, intervalDays: 1, lapses: 1, dueAt: "2026-11-23", reps: 3 });
    const partial = nextSrs(good, "partial", "2026-11-22");
    expect(partial).toMatchObject({ streak: 0, intervalDays: 2, lapses: 0 });
  });
  it("turns rubric coverage into a result", () => {
    expect(resultFromRubric(3, 4)).toBe("correct");
    expect(resultFromRubric(2, 4)).toBe("partial");
    expect(resultFromRubric(1, 4)).toBe("wrong");
    expect(resultFromRubric(0, 0)).toBe("wrong");
    expect([credit("correct"), credit("partial"), credit("wrong"), credit("skipped")]).toEqual([1, 0.5, 0, 0]);
  });
});

describe("project quality score", () => {
  const ctx = { repoUrl: "", milestonesTotal: 2, milestonesDone: 1 };
  const row = (over: Partial<ScoreRow>): ScoreRow => ({ id: 1, section: "requirement", weight: 1, done: false, requiresEvidence: false, autoKey: null, evidenceCount: 0, ...over });

  it("does not count a ticked row that needs evidence until evidence exists", () => {
    expect(rowState(row({ done: true, requiresEvidence: true }), ctx)).toBe("claimed");
    expect(rowState(row({ done: true, requiresEvidence: true, evidenceCount: 1 }), ctx)).toBe("verified");
    expect(rowState(row({ done: true }), ctx)).toBe("verified");
    expect(rowState(row({ requiresEvidence: true, evidenceCount: 3 }), ctx)).toBe("open"); // evidence alone is not a tick
  });
  it("verifies auto rows from project data only", () => {
    expect(rowState(row({ autoKey: "repo_url", done: true }), ctx)).toBe("open");
    expect(rowState(row({ autoKey: "repo_url" }), { ...ctx, repoUrl: "https://github.com/x/y" })).toBe("verified");
    expect(rowState(row({ autoKey: "all_milestones" }), ctx)).toBe("open");
    expect(rowState(row({ autoKey: "all_milestones" }), { ...ctx, milestonesDone: 2 })).toBe("verified");
    expect(rowState(row({ autoKey: "all_milestones" }), { repoUrl: "", milestonesTotal: 0, milestonesDone: 0 })).toBe("open");
  });
  it("weights rows and reports claimed rows separately", () => {
    const s = computeScore([row({ weight: 3, done: true }), row({ id: 2, weight: 2, done: true, requiresEvidence: true }), row({ id: 3, weight: 1, section: "testing" })], ctx);
    expect(s).toMatchObject({ earned: 3, possible: 6, score: 50, verified: 1, claimed: 1, total: 3 });
    expect(s.bySection.testing).toMatchObject({ earned: 0, possible: 1 });
    expect(computeScore([], ctx).score).toBe(0);
  });
});

describe("job description analysis", () => {
  const jd = `DevOps Engineer
Requirements:
- 3-5 years of experience with Azure and Terraform
- Strong Kubernetes (AKS) and Docker skills, CI/CD with Azure DevOps
- Scripting in Bash or Python
Nice to have:
- Jenkins and Ansible
- GitHub Actions is a plus`;

  it("extracts known skills and separates preferred ones", () => {
    const { skills, minYears } = extractSkills(jd);
    const keys = skills.map((s) => s.key);
    expect(keys).toEqual(expect.arrayContaining(["azure", "terraform", "kubernetes", "aks", "docker", "cicd", "azure-devops", "bash", "python", "jenkins", "ansible", "github-actions"]));
    expect(skills.find((s) => s.key === "terraform")?.preferred).toBe(false);
    expect(skills.find((s) => s.key === "jenkins")?.preferred).toBe(true);
    expect(skills.find((s) => s.key === "ansible")?.preferred).toBe(true);
    expect(minYears).toBe(3);
  });
  it("does not match short words inside longer ones", () => {
    const keys = extractSkills("We use GitHub and an avocado-based stack with gitlabish naming.").skills.map((s) => s.key);
    expect(keys).toContain("git"); // "GitHub" is an alias of the Git entry
    expect(keys).not.toContain("azure-devops"); // "ado" inside "avocado" must not match
    expect(extractSkills("Great communication skills and stakeholder management.").skills).toEqual([]);
  });
  it("takes the largest stated minimum for experience", () => {
    expect(extractSkills("5+ years overall, 2+ years with Kubernetes").minYears).toBe(5);
    expect(extractSkills("No experience figure given").minYears).toBeNull();
  });
});

describe("resume bullets", () => {
  it("ranks by overlap with the job and flags placeholders", () => {
    const ranked = rankBullets(
      [
        { requirementId: 1, text: "Cut image size from [before] to [after]", tags: ["docker"], projectTitle: "P", projectSlug: "p", requirementText: "r" },
        { requirementId: 2, text: "Configured Terraform remote state", tags: ["terraform", "azure"], projectTitle: "P", projectSlug: "p", requirementText: "r" },
        { requirementId: 3, text: "", tags: ["azure"], projectTitle: "P", projectSlug: "p", requirementText: "r" },
      ],
      ["terraform", "azure"],
    );
    expect(ranked.map((b) => b.requirementId)).toEqual([2, 1]); // the empty bullet is dropped
    expect(ranked[0].matched).toEqual(expect.arrayContaining(["terraform", "azure"]));
    expect(ranked[1].needsNumbers).toBe(true);
  });
});

describe("in-hand estimate", () => {
  it("charges no income tax up to 12 lakh of taxable income", () => {
    expect(newRegimeTax(1_200_000)).toBe(0);
    expect(newRegimeTax(395_000)).toBe(0);
  });
  it("applies marginal relief just above the rebate limit", () => {
    expect(newRegimeTax(1_210_000)).toBe(Math.round(10_000 * 1.04));
  });
  it("applies the slabs above that", () => {
    // 16 lakh: 4L×0 + 4L×5% + 4L×10% + 4L×15% = 1,20,000 plus 4% cess
    expect(newRegimeTax(1_600_000)).toBe(124_800);
  });
  it("estimates a monthly figure and states its assumptions", () => {
    const e = estimateInHand({ fixedLpa: 10 });
    expect(e.incomeTax).toBe(0);
    expect(e.employeePf).toBe(21_600);
    expect(e.inHandMonthly).toBeGreaterThan(70_000);
    expect(e.inHandMonthly).toBeLessThan(80_000);
    expect(e.assumptions.length).toBeGreaterThan(3);
    expect(estimateInHand({ fixedLpa: 10, pfMode: "none", gratuityInCtc: false, employerPfInCtc: false }).inHandMonthly).toBeGreaterThan(e.inHandMonthly);
    expect(estimateInHand({ fixedLpa: 0 }).inHandMonthly).toBe(0);
  });
});

describe("CSV", () => {
  it("round-trips quotes, commas and newlines", () => {
    const text = toCsv(["a", "b"], [["plain", 'has "quotes", commas'], ["multi\nline", null]]);
    expect(parseCsv(text)).toEqual([["a", "b"], ["plain", 'has "quotes", commas'], ["multi\nline", ""]]);
  });
  it("reads objects with normalised headers and skips blank lines", () => {
    const { headers, rows } = parseCsvObjects("﻿Company, Role \r\nAcme,DevOps\r\n\r\nBeta,SRE\r\n");
    expect(headers).toEqual(["company", "role"]);
    expect(rows).toEqual([{ company: "Acme", role: "DevOps" }, { company: "Beta", role: "SRE" }]);
  });
});

describe("README generator", () => {
  it("ticks only verified rows and leaves unknowns as TODO", () => {
    const md = generateReadme(
      { title: "Demo", summary: "", whyItMatters: "", stack: ["Terraform"], repoUrl: "", liveUrl: "", architecture: "", implementation: "" },
      [
        { section: "requirement", text: "Remote state", state: "verified" },
        { section: "requirement", text: "Modules", state: "claimed" },
        { section: "testing", text: "CI passes", state: "open" },
      ],
      [{ title: "M1", description: "", status: "done" }],
    );
    expect(md).toContain("# Demo");
    expect(md).toContain("- [x] Remote state");
    expect(md).toContain("- [ ] Modules"); // ticked without evidence is not presented as done
    expect(md).toContain("- [ ] CI passes");
    expect(md).toContain("**TODO:** Add the repository URL.");
    expect(md).toContain("- [x] M1");
  });
});
