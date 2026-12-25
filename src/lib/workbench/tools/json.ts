import { parseAllDocuments, stringify as yamlStringify } from "yaml";
import { BOMB_MESSAGE, isAliasBomb, stringifyExact } from "../yaml-safe";
import { need, parseJsonExact, ToolInputError, type SimpleTool } from "./core";


function yamlToValue(text: string): unknown {
  const docs = parseAllDocuments(text, { uniqueKeys: true, intAsBigInt: true, prettyErrors: true });
  const docList = Array.isArray(docs) ? docs : [docs];
  for (const d of docList) {
    const e = d.errors[0];
    if (e) throw new ToolInputError(`YAML${e.linePos ? `, line ${e.linePos[0].line}` : ""}: ${e.message.split("\n")[0]}`);
  }
  try {
    const values = docList.map((d) => d.toJS({ maxAliasCount: 100 }));
    return values.length === 1 ? values[0] : values;
  } catch (e) {
    if (isAliasBomb(e)) throw new ToolInputError(BOMB_MESSAGE);
    throw e;
  }
}

export function convertJsonYaml(input: string, direction: string): string {
  need(input.trim(), "Paste some JSON or YAML.");
  const looksJson = /^\s*[[{]/.test(input);
  const toYaml = direction === "JSON to YAML" || (direction === "Work it out" && looksJson);
  if (toYaml) return yamlStringify(parseJsonExact(input), { lineWidth: 0 });
  return stringifyExact(yamlToValue(input));
}

export const jsonYamlTool: SimpleTool = {
  input: "text",
  inputLabel: "JSON or YAML",
  sample: '{"apiVersion":"v1","kind":"ConfigMap","metadata":{"name":"app-config"},"data":{"LOG_LEVEL":"info","MAX_CONNECTIONS":"100"}}',
  options: [{ key: "direction", label: "Convert", type: "select", default: "Work it out", choices: ["Work it out", "JSON to YAML", "YAML to JSON"] }],
  note: "Long numbers keep every digit. A YAML file with several documents (---) becomes a JSON list.",
  run: (s, o) => convertJsonYaml(s, String(o.direction)),
};

type Step = string | number | "*";

function parsePath(path: string): Step[] {
  const t = path.trim().replace(/^\$\.?/, "");
  const steps: Step[] = [];
  const r = /\.?(?:\[(\*|-?\d+)\]|\["((?:[^"\\]|\\.)*)"\]|\['([^']*)'\]|([^.[\]]+))/y;
  while (r.lastIndex < t.length) {
    const at = r.lastIndex;
    const m = r.exec(t);
    need(m, `The path can't be read from “${t.slice(at, at + 20)}”.`);
    steps.push(m[1] === "*" ? "*" : m[1] !== undefined ? Number(m[1]) : (m[2] ?? m[3] ?? (m[4] === "*" ? "*" : m[4])));
  }
  return steps;
}

/** Pick part of a JSON document with a path such as items[0].metadata.name or items[*].status. */
export function jsonPath(input: string, path: string): string {
  const data = parseJsonExact(input);
  let values: unknown[] = [data];
  let many = false;
  for (const k of parsePath(path)) {
    if (k === "*") {
      many = true;
      values = values.flatMap((x) => (x && typeof x === "object" ? Object.values(x) : []));
    } else
      values = values
        .filter((x) => x && typeof x === "object" && (Array.isArray(x) && typeof k === "number" ? x.at(k) !== undefined : Object.hasOwn(x as object, k)))
        .map((x) => (Array.isArray(x) && typeof k === "number" ? x.at(k) : (x as Record<string, unknown>)[k as string]));
  }
  need(values.length, "Nothing in the JSON matches that path.");
  return many ? stringifyExact(values) : typeof values[0] === "string" ? (values[0] as string) : stringifyExact(values[0]);
}

export const jsonPathTool: SimpleTool = {
  input: "text",
  inputLabel: "JSON (for example kubectl get pods -o json)",
  sample: '{"items":[{"metadata":{"name":"web-7d9f"},"status":{"phase":"Running"}},{"metadata":{"name":"worker-5c2a"},"status":{"phase":"Pending"}}]}',
  options: [{ key: "path", label: "Path (* for every item, [-1] for the last)", type: "text", default: "items[*].metadata.name" }],
  note: "The same idea as jq '.items[].metadata.name' or kubectl -o jsonpath='{.items[*].metadata.name}'.",
  run: (s, o) => jsonPath(s, String(o.path)),
};

function flatten(v: unknown, prefix = "", out: [string, unknown][] = []): [string, unknown][] {
  if (v && typeof v === "object" && Object.keys(v).length) {
    for (const [k, x] of Object.entries(v)) flatten(x, Array.isArray(v) ? `${prefix}[${k}]` : prefix ? `${prefix}.${k}` : k, out);
  } else out.push([prefix, v]);
  return out;
}

/** Which values were added (+), removed (-) or changed (~) between two JSON documents. */
export function jsonDiff(first: string, second: string): string {
  const a = new Map(flatten(parseJsonExact(first)));
  let bParsed: unknown;
  try {
    bParsed = parseJsonExact(second);
  } catch (e) {
    throw new ToolInputError(`The second JSON: ${(e as Error).message}`);
  }
  const b = new Map(flatten(bParsed));
  const w = (x: unknown) => stringifyExact(x, 0);
  const out: string[] = [];
  for (const [k, v] of a) if (!b.has(k)) out.push(`- ${k || "(all)"}: ${w(v)}`);
  else if (w(b.get(k)) !== w(v)) out.push(`~ ${k || "(all)"}: ${w(v)} → ${w(b.get(k))}`);
  for (const [k, v] of b) if (!a.has(k)) out.push(`+ ${k || "(all)"}: ${w(v)}`);
  return out.join("\n") || "Both hold the same data.";
}

export const jsonDiffTool: SimpleTool = {
  input: "text",
  inputLabel: "First JSON",
  sample: '{"replicas":2,"image":"web:1.4.0","port":80,"env":{"LOG_LEVEL":"info"}}',
  options: [{ key: "second", label: "Second JSON", type: "textarea", default: '{"replicas":3,"image":"web:1.5.0","env":{"LOG_LEVEL":"debug","TZ":"UTC"}}' }],
  note: "Key order doesn't matter; list order does.",
  run: (s, o) => jsonDiff(s, String(o.second)),
};
