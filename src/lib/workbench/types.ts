export type Severity = "error" | "warning" | "info";

export type Finding = {
  severity: Severity;
  /** Stable rule id, for example DF004. */
  rule: string;
  message: string;
  line?: number;
  /** What to do about it. */
  fix?: string;
};

/**
 * How a result was produced. "real" means an actual tool or a full parser ran.
 * "static" means pattern-based analysis written for ForgeOps: useful, but not
 * a substitute for the real tool, and always labelled as such in the UI.
 */
export type Engine = { name: string; kind: "real" | "static"; note?: string };

export type CheckResult = {
  ok: boolean;
  engines: Engine[];
  findings: Finding[];
  /** Formatted or converted output, when the tool produces one. */
  output?: string;
};

export function summarise(findings: Finding[]): { errors: number; warnings: number; infos: number } {
  return {
    errors: findings.filter((f) => f.severity === "error").length,
    warnings: findings.filter((f) => f.severity === "warning").length,
    infos: findings.filter((f) => f.severity === "info").length,
  };
}

const ORDER: Record<Severity, number> = { error: 0, warning: 1, info: 2 };
export function sortFindings(findings: Finding[]): Finding[] {
  return [...findings].sort((a, b) => ORDER[a.severity] - ORDER[b.severity] || (a.line ?? 0) - (b.line ?? 0));
}
