import { sortFindings, type CheckResult, type Finding } from "./types";

type Scan = { depthBefore: number; depthAfter: number; code: string; opensHeredoc: string | null };

/**
 * Walk the file line by line, tracking nesting depth while ignoring braces
 * inside strings, comments and heredocs.
 */
function scan(lines: string[]): { rows: (Scan | null)[]; errors: Finding[] } {
  const rows: (Scan | null)[] = [];
  const errors: Finding[] = [];
  const stack: { ch: string; line: number }[] = [];
  let heredoc: string | null = null;
  let blockComment = false;
  const CLOSE: Record<string, string> = { "}": "{", "]": "[", ")": "(" };
  lines.forEach((line, idx) => {
    if (heredoc) {
      if (line.trim() === heredoc) heredoc = null;
      rows.push(null); // heredoc content is left exactly as written
      return;
    }
    const depthBefore = stack.length;
    let code = "";
    let inString = false;
    let leadingClosers = 0;
    let sawCode = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      const next = line[i + 1];
      if (blockComment) {
        if (c === "*" && next === "/") {
          blockComment = false;
          i++;
        }
        continue;
      }
      if (inString) {
        if (c === "\\") i++;
        else if (c === '"') inString = false;
        continue;
      }
      if (c === "#" || (c === "/" && next === "/")) break;
      if (c === "/" && next === "*") {
        blockComment = true;
        i++;
        continue;
      }
      if (c === '"') {
        inString = true;
        sawCode = true;
        code += '"';
        continue;
      }
      if (c === "{" || c === "[" || c === "(") {
        stack.push({ ch: c, line: idx + 1 });
        sawCode = true;
      } else if (c === "}" || c === "]" || c === ")") {
        const top = stack.pop();
        if (!top) errors.push({ severity: "error", rule: "TF001", message: `Unexpected “${c}” with nothing open to close.`, line: idx + 1 });
        else if (top.ch !== CLOSE[c]) errors.push({ severity: "error", rule: "TF001", message: `“${c}” closes “${top.ch}” opened on line ${top.line}: brackets do not match.`, line: idx + 1 });
        if (!sawCode) leadingClosers++;
      } else if (c.trim()) sawCode = true;
      code += c;
    }
    const hd = /<<-?\s*([A-Za-z_][A-Za-z0-9_]*)\s*$/.exec(code);
    if (hd) heredoc = hd[1];
    rows.push({ depthBefore: Math.max(0, depthBefore - leadingClosers), depthAfter: stack.length, code, opensHeredoc: heredoc });
  });
  for (const open of stack) errors.push({ severity: "error", rule: "TF001", message: `“${open.ch}” opened here is never closed.`, line: open.line });
  if (heredoc) errors.push({ severity: "error", rule: "TF001", message: `Heredoc “${heredoc}” is never terminated.` });
  return { rows, errors };
}

/**
 * Approximate `terraform fmt`: two-space indentation by nesting depth, aligned
 * “=” in runs of attribute lines, single blank lines, no trailing whitespace.
 * This is a static formatter, not HashiCorp's: when Terraform is installed the
 * API route uses the real `terraform fmt` instead.
 */
export function formatTerraform(text: string): string {
  const lines = text.replace(/\r\n/g, "\n").replace(/\t/g, "  ").split("\n");
  const { rows } = scan(lines);
  const out: string[] = [];
  lines.forEach((line, i) => {
    const row = rows[i];
    if (!row) return void out.push(line);
    const trimmed = line.trim();
    if (!trimmed) {
      if (out.length && out.at(-1) !== "") out.push("");
      return;
    }
    out.push("  ".repeat(row.depthBefore) + trimmed);
  });
  // Align "=" across consecutive single-line attribute assignments at the same depth.
  const attr = /^(\s*)([A-Za-z_][\w-]*|"[^"]+")\s*=(?!=)\s*(.*)$/;
  let i = 0;
  while (i < out.length) {
    if (rows[i] === null || !attr.test(out[i])) {
      i++;
      continue;
    }
    let j = i;
    const indent = attr.exec(out[i])![1];
    while (j < out.length && rows[j] !== null && attr.test(out[j]) && attr.exec(out[j])![1] === indent) {
      j++;
      // A line that opens a block ends the run after itself.
      if (/[{[(]\s*$/.test(out[j - 1])) break;
    }
    const group = out.slice(i, j).map((l) => attr.exec(l)!);
    const width = Math.max(...group.map((m) => m[2].length));
    group.forEach((m, k) => (out[i + k] = `${m[1]}${m[2].padEnd(width)} = ${m[3]}`));
    i = j;
  }
  while (out.length && out.at(-1) === "") out.pop();
  return out.join("\n") + "\n";
}

const SECRET_ATTR = /^\s*(\w*(password|secret|client_secret|access_key|secret_key|private_key|api_key|token)\w*)\s*=\s*"([^"$]{4,})"/i;
const TAGGABLE = /^azurerm_(resource_group|virtual_network|storage_account|kubernetes_cluster|linux_virtual_machine|windows_virtual_machine|key_vault|container_registry|public_ip|network_security_group|app_service|linux_web_app|mssql_server)$/;

/**
 * Terraform configuration checks. Static analysis only: bracket balance,
 * version pinning, hard-coded secrets, variable hygiene and a few risky
 * settings. It cannot replace `terraform validate`, which needs initialised
 * providers, or a scanner such as Checkov.
 */
export function checkTerraform(text: string): CheckResult {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const f: Finding[] = [];
  const engines = [{ name: "ForgeOps Terraform rules", kind: "static" as const, note: "Pattern-based checks and a simple formatter. Run terraform validate and a scanner such as Checkov or Trivy before applying." }];
  if (!text.trim()) return { ok: false, engines, findings: [{ severity: "error", rule: "TF000", message: "Nothing to check: the input is empty." }] };
  const { rows, errors } = scan(lines);
  f.push(...errors);
  const add = (severity: Finding["severity"], rule: string, message: string, line?: number, fix?: string) => f.push({ severity, rule, message, line, fix });

  type Block = { type: string; labels: string[]; start: number; end: number; body: string[] };
  const blocks: Block[] = [];
  const open: Block[] = [];
  lines.forEach((_, i) => {
    const row = rows[i];
    if (!row) return;
    // Headers and bodies are read from the original text: `row.code` has string contents removed.
    const code = lines[i].replace(/\s+(#|\/\/).*$/, "").trim();
    const m = /^([A-Za-z_][\w-]*)((?:\s+"[^"]*")*)\s*\{\s*$/.exec(code);
    if (m && row.depthBefore === open.length && row.depthAfter === row.depthBefore + 1) {
      const b = { type: m[1], labels: [...m[2].matchAll(/"([^"]*)"/g)].map((x) => x[1]), start: i + 1, end: i + 1, body: [] };
      open.push(b);
      blocks.push(b);
      return;
    }
    for (const b of open) b.body.push(lines[i]);
    while (open.length && row.depthAfter < open.length) open.pop()!.end = i + 1;
  });
  const top = blocks.filter((b) => rows[b.start - 1]?.depthBefore === 0);
  const bodyText = (b: Block) => b.body.join("\n");

  const terraformBlocks = top.filter((b) => b.type === "terraform");
  const hasResources = top.some((b) => b.type === "resource" || b.type === "module" || b.type === "data");
  const allTf = terraformBlocks.map(bodyText).join("\n");
  if (hasResources) {
    if (!/required_version\s*=/.test(allTf)) add("warning", "TF002", "No required_version. A newer or older Terraform may behave differently.", terraformBlocks[0]?.start, 'Add required_version = ">= 1.6" inside the terraform block.');
    if (!/required_providers\s*\{/.test(allTf)) add("warning", "TF003", "No required_providers block, so provider versions are not constrained.", terraformBlocks[0]?.start, "Declare each provider with a source and a version constraint.");
    if (!/backend\s+"/.test(allTf) && !/cloud\s*\{/.test(allTf)) add("info", "TF011", "No backend is configured in this file, so state would be stored locally. This is fine if the backend is declared in another file.", undefined, "Use a remote backend with locking for anything shared.");
  }
  for (const p of top.filter((b) => b.type === "provider")) {
    if (/^\s*version\s*=/m.test(bodyText(p))) add("info", "TF003", `Provider “${p.labels[0]}” sets version inside the provider block, which is deprecated.`, p.start, "Move it to required_providers.");
  }

  lines.forEach((line, i) => {
    if (!rows[i]) return;
    const code = rows[i]!.code;
    const s = SECRET_ATTR.exec(line);
    if (s && !/^(var|local|data|module)\./.test(s[3])) add("error", "TF004", `“${s[1]}” is set to a literal value. It will be stored in version control and in state.`, i + 1, "Use a variable marked sensitive, fed from a secret store or the pipeline, and never commit the value.");
    if (/=\s*"\$\{[^}"]+\}"\s*$/.test(line)) add("info", "TF009", "Interpolation-only expression. The quotes and ${ } are unnecessary.", i + 1, 'Write var.name instead of "${var.name}".');
    if (/\bcount\s*=\s*length\(/.test(code)) add("info", "TF012", "count over a list length: removing an item renumbers the rest and can recreate resources.", i + 1, "Use for_each over a map or set.");
    if (/min_tls_version\s*=\s*"(TLS1_0|TLS1_1|1\.0|1\.1)"/.test(line)) add("warning", "TF014", "TLS below 1.2 is allowed.", i + 1, 'Set the minimum to "TLS1_2".');
    if (/(allow_nested_items_to_be_public|allow_blob_public_access)\s*=\s*true/.test(code)) add("warning", "TF014", "Public blob access is enabled.", i + 1, "Set it to false unless the data is meant to be public.");
  });

  const addresses = new Set<string>();
  for (const b of top) {
    const body = bodyText(b);
    if (b.type === "variable") {
      if (!/^\s*type\s*=/m.test(body)) add("warning", "TF005", `Variable “${b.labels[0]}” has no type, so any value is accepted.`, b.start, "Add a type.");
      if (!/^\s*description\s*=/m.test(body)) add("info", "TF005", `Variable “${b.labels[0]}” has no description.`, b.start);
      if (/(password|secret|token|key)/i.test(b.labels[0] ?? "") && /^\s*default\s*=\s*"[^"$]+"/m.test(body)) add("error", "TF004", `Variable “${b.labels[0]}” has a literal default that looks like a secret. It will be committed with the code.`, b.start, "Remove the default and supply the value from a secret store or the pipeline.");
      if (/(password|secret|token|key)/i.test(b.labels[0] ?? "") && !/sensitive\s*=\s*true/.test(body)) add("warning", "TF006", `Variable “${b.labels[0]}” looks sensitive but is not marked sensitive, so its value is printed in plans.`, b.start, "Add sensitive = true.");
    }
    if (b.type === "output" && /(password|secret|token|key|connection_string)/i.test(b.labels[0] ?? "") && !/sensitive\s*=\s*true/.test(body)) {
      add("warning", "TF006", `Output “${b.labels[0]}” looks sensitive but is not marked sensitive.`, b.start, "Add sensitive = true.");
    }
    if (b.type === "module") {
      const source = /^\s*source\s*=\s*"([^"]+)"/m.exec(body)?.[1] ?? "";
      const local = source.startsWith("./") || source.startsWith("../");
      if (source && !local) {
        const git = /^(git::|github\.com|git@|https?:\/\/)/.test(source);
        if (git && !/[?&]ref=/.test(source)) add("warning", "TF008", `Module “${b.labels[0]}” uses a Git source with no ref, so it tracks the default branch.`, b.start, "Pin with ?ref=<tag or commit>.");
        if (!git && !/^\s*version\s*=/m.test(body)) add("warning", "TF008", `Module “${b.labels[0]}” has no version constraint.`, b.start, "Add version to pin the registry module.");
      }
    }
    if (b.type === "resource") {
      const address = `${b.labels[0]}.${b.labels[1]}`;
      if (addresses.has(address)) add("error", "TF015", `Resource “${address}” is declared more than once.`, b.start);
      addresses.add(address);
      if (TAGGABLE.test(b.labels[0] ?? "") && !/^\s*tags\s*=/m.test(body)) add("info", "TF010", `${address} has no tags. Tags are how cost and ownership are traced.`, b.start, "Add a tags argument, ideally from a shared local.");
      if (/security_rule|azurerm_network_security_rule|aws_security_group/.test(`${b.labels[0]} ${body}`) && /access\s*=\s*"Allow"|ingress\s*\{/i.test(body) && /direction\s*=\s*"Inbound"|ingress\s*\{/i.test(body)) {
        if (/(source_address_prefix\s*=\s*"(\*|0\.0\.0\.0\/0|Internet)"|cidr_blocks\s*=\s*\[\s*"0\.0\.0\.0\/0")/.test(body)) {
          add("warning", "TF007", `${address} allows inbound traffic from any address.`, b.start, "Restrict the source to the ranges that need access.");
        }
      }
    }
  }

  const findings = sortFindings(f);
  const ok = !findings.some((x) => x.severity === "error");
  const balanced = !errors.length;
  return { ok, engines, findings, output: balanced ? formatTerraform(text) : undefined };
}
