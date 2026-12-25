import { parseAllDocuments, type Document } from "yaml";
import { sortFindings, type CheckResult, type Finding } from "./types";
import { BOMB_MESSAGE, isAliasBomb, stringifyExact } from "./yaml-safe";

export type YamlOptions = { indent?: number; output?: "yaml" | "json" };

/**
 * Validate and format YAML with the `yaml` library, a complete YAML 1.2
 * parser. This is real syntax validation; it does not know any schema
 * (Kubernetes, Compose and so on have their own checkers).
 */
export function checkYaml(text: string, opts: YamlOptions = {}): CheckResult & { documents: number } {
  const findings: Finding[] = [];
  const indent = Math.min(8, Math.max(2, opts.indent ?? 2));
  if (!text.trim()) return { ok: false, engines: [{ name: "yaml (YAML 1.2 parser)", kind: "real" }], findings: [{ severity: "error", rule: "Y000", message: "Nothing to validate: the input is empty." }], documents: 0 };

  const docs = parseAllDocuments(text, { prettyErrors: true, uniqueKeys: true, intAsBigInt: true }) as unknown as Document.Parsed[];
  for (const doc of docs) {
    for (const e of doc.errors) findings.push({ severity: "error", rule: e.code, message: e.message.split("\n")[0], line: e.linePos?.[0].line });
    for (const w of doc.warnings) findings.push({ severity: "warning", rule: w.code, message: w.message.split("\n")[0], line: w.linePos?.[0].line });
  }
  text.split("\n").forEach((line, i) => {
    if (/^\t+/.test(line)) findings.push({ severity: "error", rule: "Y001", message: "Tab character used for indentation. YAML allows spaces only.", line: i + 1, fix: "Replace leading tabs with spaces." });
    else if (/[ \t]+$/.test(line) && line.trim()) findings.push({ severity: "info", rule: "Y002", message: "Trailing whitespace.", line: i + 1 });
  });

  let output: string | undefined;
  if (!findings.some((f) => f.severity === "error")) {
    try {
      output =
        opts.output === "json"
          ? stringifyExact(docs.length === 1 ? docs[0].toJS({ maxAliasCount: 100 }) : docs.map((d) => d.toJS({ maxAliasCount: 100 })))
          : // A document that began with "---" prints its own marker; strip it so the separator is not doubled.
            docs.map((d) => d.toString({ indent, lineWidth: 0 }).replace(/^---\n/, "")).join(docs.length > 1 ? "---\n" : "");
    } catch (e) {
      if (!isAliasBomb(e)) throw e;
      findings.push({ severity: "error", rule: "Y003", message: BOMB_MESSAGE, fix: "Write the values out instead of nesting aliases inside aliases." });
    }
  }
  const ok = !findings.some((f) => f.severity === "error");
  // De-duplicate the tab finding, which the parser also reports.
  const seen = new Set<string>();
  const unique = findings.filter((f) => {
    const k = `${f.line}:${f.severity}:${f.message}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return { ok, engines: [{ name: "yaml (YAML 1.2 parser)", kind: "real", note: "Checks syntax, duplicate keys and structure. It does not check any schema." }], findings: sortFindings(unique), output, documents: docs.length };
}
