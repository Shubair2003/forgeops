import { REQUIREMENT_SECTIONS, type RequirementSection } from "@/db/schema";

/**
 * Project quality score.
 *
 * The score is the weighted share of checklist rows that are VERIFIED:
 *  - a row that requires evidence only counts once evidence is attached;
 *  - "auto" rows are verified from project data (a repository link, all
 *    milestones done) and cannot be ticked by hand;
 *  - a ticked row without its evidence is reported as "claimed" and earns nothing.
 */
export type ScoreRow = {
  id: number;
  section: RequirementSection;
  weight: number;
  done: boolean;
  requiresEvidence: boolean;
  autoKey: string | null;
  evidenceCount: number;
};
export type ScoreContext = { repoUrl: string; milestonesTotal: number; milestonesDone: number };
export type RowState = "verified" | "claimed" | "open";

export function rowState(row: ScoreRow, ctx: ScoreContext): RowState {
  if (row.autoKey === "repo_url") return ctx.repoUrl.trim() ? "verified" : "open";
  if (row.autoKey === "all_milestones") return ctx.milestonesTotal > 0 && ctx.milestonesDone === ctx.milestonesTotal ? "verified" : "open";
  if (!row.done) return "open";
  if (row.requiresEvidence && row.evidenceCount === 0) return "claimed";
  return "verified";
}

export type SectionScore = { earned: number; possible: number; verified: number; claimed: number; total: number };
export type ProjectScore = { score: number; earned: number; possible: number; verified: number; claimed: number; total: number; bySection: Record<RequirementSection, SectionScore> };

export function computeScore(rows: ScoreRow[], ctx: ScoreContext): ProjectScore {
  const bySection = Object.fromEntries(REQUIREMENT_SECTIONS.map((s) => [s, { earned: 0, possible: 0, verified: 0, claimed: 0, total: 0 }])) as Record<RequirementSection, SectionScore>;
  for (const row of rows) {
    const sec = bySection[row.section];
    const state = rowState(row, ctx);
    sec.total++;
    sec.possible += row.weight;
    if (state === "verified") {
      sec.verified++;
      sec.earned += row.weight;
    } else if (state === "claimed") sec.claimed++;
  }
  const sum = (k: keyof SectionScore) => REQUIREMENT_SECTIONS.reduce((n, s) => n + bySection[s][k], 0);
  const earned = sum("earned");
  const possible = sum("possible");
  return { score: possible ? Math.round((earned / possible) * 100) : 0, earned, possible, verified: sum("verified"), claimed: sum("claimed"), total: sum("total"), bySection };
}

export const SECTION_LABEL: Record<RequirementSection, string> = {
  requirement: "Requirements",
  testing: "Testing",
  security: "Security",
  documentation: "Documentation",
  rubric: "Completion rubric",
};
