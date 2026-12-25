import { sortFindings, type CheckResult, type Finding } from "./types";

/**
 * Recognise real secrets by what they look like, whatever the setting is called.
 *
 * The checkers already flag settings with secret-sounding names (PASSWORD, API_KEY…).
 * This catches the ones they miss: an Azure connection string in STORAGE, a GitHub
 * token in GH, a bearer token inside a curl command, a SAS link, a private key.
 * It works from known formats, so an unusual secret can still slip through.
 */
type Pattern = { label: string; re: RegExp };

const PATTERNS: Pattern[] = [
  { label: "A private key", re: /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/ },
  { label: "An AWS access key ID", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { label: "An AWS secret access key", re: /aws.{0,30}?(?:secret|key)\w*["']?\s*[:=]\s*["']?[A-Za-z0-9/+]{40}(?![A-Za-z0-9/+])/i },
  { label: "An Azure storage account key", re: /AccountKey=[A-Za-z0-9+/]{20,}={0,2}/ },
  { label: "An Azure shared access key", re: /SharedAccessKey=[A-Za-z0-9+/]{20,}={0,2}/ },
  { label: "A signed Azure link (SAS token)", re: /[?&]sig=[A-Za-z0-9%+/]{10,}/ },
  { label: "A GitHub token", re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36}\b|\bgithub_pat_[A-Za-z0-9_]{50,}/ },
  { label: "A GitLab token", re: /\bglpat-[A-Za-z0-9_-]{20}\b/ },
  { label: "A Slack token", re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/ },
  { label: "A Stripe live key", re: /\b(?:sk|rk)_live_[A-Za-z0-9]{16,}/ },
  { label: "A Google API key", re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { label: "An npm token", re: /\bnpm_[A-Za-z0-9]{36}\b/ },
  { label: "A bearer token", re: /\bBearer\s+(?!\$)[A-Za-z0-9._~+/-]{20,}=*/ },
  { label: "A password inside a link", re: /\b[a-z][a-z0-9+.-]*:\/\/[^\s:@/"']+:(?![$<{])[^\s@/"']{3,}@/i },
  { label: "A password in a connection string", re: /(?:^|[;\s"'])(?:Password|Pwd)=(?![$<{])[^;"'\s]{3,}/i },
];

export type SecretHit = { line: number; label: string };

/** Every line that contains something shaped like a real secret. Placeholders such as ${VAR} or <password> are ignored. */
export function findSecrets(text: string): SecretHit[] {
  const hits: SecretHit[] = [];
  text.split("\n").forEach((line, i) => {
    if (line.length > 4000) line = line.slice(0, 4000); // keeps every pattern fast on huge lines
    const p = PATTERNS.find((x) => x.re.test(line));
    if (p) hits.push({ line: i + 1, label: p.label });
  });
  return hits;
}

const SECRETISH = /secret|password|credential|token|literal|key/i;

/**
 * Add a finding for each secret the checker's own rules did not already report.
 * A line counts as reported when a secret-related finding points at it, or, for
 * checkers without line numbers, names the setting on that line.
 */
export function withSecretScan<T extends CheckResult>(result: T, text: string): T {
  const lines = text.split("\n");
  const extra: Finding[] = [];
  for (const hit of findSecrets(text)) {
    const key = lines[hit.line - 1].match(/^\s*(?:-\s*)?(?:ENV\s+|ARG\s+|export\s+)?["']?([\w.-]+)["']?\s*[:=]/i)?.[1];
    const reported = result.findings.some((f) => SECRETISH.test(f.message) && (f.line === hit.line || (key != null && f.message.includes(key))));
    if (!reported) {
      extra.push({
        severity: "error",
        rule: "SEC001",
        message: `${hit.label} is written in this file. Anyone who can read the file, or the image or repository it ends up in, can use it.`,
        line: hit.line,
        fix: "Remove it, revoke it if it was ever committed or shared, and pass it in at run time from a secret store or a pipeline secret.",
      });
    }
  }
  if (!extra.length) return result;
  return { ...result, ok: false, findings: sortFindings([...result.findings, ...extra]) };
}
