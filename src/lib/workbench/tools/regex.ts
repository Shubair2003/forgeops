import { need, type SimpleTool } from "./core";

export type RegexResult = { count: number; matches: { text: string; index: number; line: number; groups: (string | null)[] }[] };

/**
 * Every match of a pattern. Self-contained (no imports, no outer variables),
 * because the browser runs its source text in a worker that is stopped if a
 * pattern takes too long (catastrophic backtracking would freeze the page).
 */
export function listMatches(pattern: string, flags: string, text: string, limit: number): RegexResult | { error: string } {
  let re: RegExp;
  try {
    re = new RegExp(pattern, Array.from(new Set((flags.replace(/[^dgimsuvy]/g, "") + "g").split(""))).join(""));
  } catch (e) {
    return { error: (e as Error).message };
  }
  const matches: RegexResult["matches"] = [];
  let count = 0;
  for (const m of text.matchAll(re)) {
    count++;
    if (matches.length < limit) matches.push({ text: m[0], index: m.index ?? 0, line: text.slice(0, m.index).split("\n").length, groups: m.slice(1).map((g) => g ?? null) });
    if (m[0] === "" && count > 100000) break;
  }
  return { count, matches };
}

export function formatMatches(r: RegexResult): string {
  if (!r.count) return "No matches.";
  return `${r.count} match${r.count === 1 ? "" : "es"}${r.count > r.matches.length ? `. The first ${r.matches.length} are listed` : ""}\n\n${r.matches.map((m, i) => `${i + 1}. "${m.text}" on line ${m.line}` + m.groups.map((g, j) => `\n     group ${j + 1}: ${g ?? "(none)"}`).join("")).join("\n")}`;
}

/** In the browser: run in a worker with a time limit. In tests (no Worker): run directly. */
export async function runRegex(pattern: string, flags: string, text: string, limit = 500, timeoutMs = 2000): Promise<string> {
  need(pattern, "Enter a pattern.");
  if (typeof Worker === "undefined" || typeof Blob === "undefined" || typeof URL.createObjectURL !== "function") {
    const r = listMatches(pattern, flags, text, limit);
    need(!("error" in r), "error" in r ? `That pattern isn't valid: ${r.error}` : "");
    return formatMatches(r as RegexResult);
  }
  const src = `const listMatches = ${listMatches.toString()};\nself.onmessage = (e) => self.postMessage(listMatches(...e.data));`;
  const url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
  const worker = new Worker(url);
  try {
    const r = await new Promise<RegexResult | { error: string }>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error("timeout")), timeoutMs);
      worker.onmessage = (e) => (clearTimeout(t), resolve(e.data as RegexResult));
      worker.onerror = (e) => (clearTimeout(t), reject(new Error(e.message)));
      worker.postMessage([pattern, flags, text, limit]);
    }).catch((e: Error) => {
      need(e.message !== "timeout", `The pattern took longer than ${timeoutMs / 1000} seconds and was stopped. Nested repeats such as (a+)+ can take forever on some text: make the pattern more specific.`);
      throw e;
    });
    need(!("error" in r), "error" in r ? `That pattern isn't valid: ${r.error}` : "");
    return formatMatches(r as RegexResult);
  } finally {
    worker.terminate();
    URL.revokeObjectURL(url);
  }
}

export const regexTool: SimpleTool = {
  input: "text",
  inputLabel: "Text to search",
  sample: '2026-12-24T10:00:01Z ERROR payment-api timeout after 30s\n2026-12-24T10:00:02Z INFO  web GET /health 200\n2026-12-24T10:00:05Z ERROR web upstream 502 from 10.0.1.7',
  options: [
    { key: "pattern", label: "Pattern", type: "text", default: "ERROR\\s+(\\S+)\\s+(.*)" },
    { key: "flags", label: "Flags (i = ignore case, m = ^ and $ per line, s = . matches newlines)", type: "text", default: "" },
  ],
  note: "JavaScript regular expressions. grep -E, sed -E and awk are close but not identical: \\d, lookarounds and lazy +? don't work in plain grep -E.",
  run: (s, o) => runRegex(String(o.pattern), String(o.flags ?? ""), s),
};
