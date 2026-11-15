import { sortFindings, type CheckResult, type Finding } from "./types";

type Instruction = { name: string; args: string; line: number };

/** Split a Dockerfile into instructions, joining continuation lines and skipping comments and heredoc bodies. */
export function parseDockerfile(text: string): Instruction[] {
  const out: Instruction[] = [];
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  let buffer = "";
  let start = 0;
  let heredoc: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (heredoc) {
      if (raw.trim() === heredoc) heredoc = null;
      continue;
    }
    const line = raw.trim();
    if (!buffer && (line === "" || line.startsWith("#"))) continue;
    if (buffer && line.startsWith("#")) continue;
    if (!buffer) start = i + 1;
    const continued = /\\\s*$/.test(line);
    buffer += (buffer ? " " : "") + line.replace(/\\\s*$/, "").trim();
    if (continued) continue;
    const m = /^(\w+)\s*(.*)$/s.exec(buffer);
    if (m) out.push({ name: m[1].toUpperCase(), args: m[2].trim(), line: start });
    const hd = /<<-?\s*['"]?(\w+)['"]?/.exec(buffer);
    if (hd) heredoc = hd[1];
    buffer = "";
  }
  if (buffer) {
    const m = /^(\w+)\s*(.*)$/s.exec(buffer);
    if (m) out.push({ name: m[1].toUpperCase(), args: m[2].trim(), line: start });
  }
  return out;
}

const KNOWN = new Set(["FROM", "RUN", "CMD", "LABEL", "MAINTAINER", "EXPOSE", "ENV", "ADD", "COPY", "ENTRYPOINT", "VOLUME", "USER", "WORKDIR", "ARG", "ONBUILD", "STOPSIGNAL", "HEALTHCHECK", "SHELL"]);
const SECRET_NAME = /(PASSWORD|PASSWD|SECRET|TOKEN|API_?KEY|ACCESS_?KEY|PRIVATE_?KEY|CLIENT_SECRET)/i;
const BUILD_IMAGES = /^(golang|maven|gradle|rust|node|mcr\.microsoft\.com\/dotnet\/sdk|openjdk|eclipse-temurin)\b/i;

/**
 * Dockerfile best-practice checks. Static analysis written for ForgeOps: it
 * reads the file and never builds or runs anything. It covers common problems
 * but is not a replacement for hadolint or an image scanner.
 */
export function checkDockerfile(text: string): CheckResult {
  const f: Finding[] = [];
  const add = (severity: Finding["severity"], rule: string, message: string, line?: number, fix?: string) => f.push({ severity, rule, message, line, fix });
  const ins = parseDockerfile(text);
  const engines = [{ name: "ForgeOps Dockerfile rules", kind: "static" as const, note: "Pattern-based checks. Nothing is built or executed. hadolint is more thorough if you have it installed." }];
  if (!ins.length) return { ok: false, engines, findings: [{ severity: "error", rule: "DF000", message: "No instructions found. Paste a Dockerfile." }] };

  for (const i of ins) if (!KNOWN.has(i.name)) add("error", "DF000", `“${i.name}” is not a Dockerfile instruction.`, i.line);

  const firstReal = ins.find((i) => i.name !== "ARG");
  if (!firstReal || firstReal.name !== "FROM") add("error", "DF001", "The first instruction must be FROM (only ARG may come before it).", firstReal?.line ?? 1);

  const froms = ins.filter((i) => i.name === "FROM");
  const stageNames = new Set<string>();
  for (const from of froms) {
    const parts = from.args.split(/\s+/).filter((p) => !p.startsWith("--"));
    const image = parts[0] ?? "";
    const alias = /\bAS\s+(\S+)/i.exec(from.args)?.[1];
    const isStage = stageNames.has(image.toLowerCase());
    if (alias) stageNames.add(alias.toLowerCase());
    if (!image || image === "scratch" || isStage || image.includes("$")) continue;
    if (image.includes("@sha256:")) continue;
    const tag = image.includes(":") ? image.slice(image.lastIndexOf(":") + 1) : "";
    if (!tag || tag.includes("/")) add("warning", "DF002", `Base image “${image}” has no tag, so it means :latest and builds are not repeatable.`, from.line, "Pin a specific version, for example node:22-alpine, or a digest.");
    else if (tag === "latest") add("warning", "DF002", `Base image “${image}” uses :latest, so builds are not repeatable.`, from.line, "Pin a specific version or a digest.");
  }

  // USER: the last one in the final stage decides who the container runs as.
  const lastFrom = froms.at(-1);
  const finalStage = lastFrom ? ins.filter((i) => i.line >= lastFrom.line) : ins;
  const users = finalStage.filter((i) => i.name === "USER");
  const lastUser = users.at(-1);
  if (!lastUser) add("warning", "DF003", "No USER instruction in the final stage: the container runs as root.", lastFrom?.line, "Create an unprivileged user and switch to it with USER before CMD.");
  else if (/^(root|0)(:|$)/.test(lastUser.args)) add("warning", "DF003", "The final USER is root.", lastUser.line, "Switch to an unprivileged user for the running container.");

  const cmds = finalStage.filter((i) => i.name === "CMD");
  const entries = finalStage.filter((i) => i.name === "ENTRYPOINT");
  if (cmds.length > 1) add("warning", "DF008", `${cmds.length} CMD instructions in one stage: only the last takes effect.`, cmds[0].line);
  if (entries.length > 1) add("warning", "DF008", `${entries.length} ENTRYPOINT instructions in one stage: only the last takes effect.`, entries[0].line);
  for (const i of [...cmds, ...entries]) {
    if (i.args && !i.args.startsWith("[")) add("warning", "DF009", `${i.name} uses shell form, so the process runs under /bin/sh and does not receive signals such as SIGTERM.`, i.line, `Use exec form: ${i.name} ["executable", "arg"].`);
  }
  if (!finalStage.some((i) => i.name === "HEALTHCHECK")) add("info", "DF018", "No HEALTHCHECK. Fine when an orchestrator probes the container (Kubernetes ignores HEALTHCHECK); useful for plain Docker and Compose.");

  let sawDepsInstall = false;
  let copyAllLine: number | null = null;
  for (const i of ins) {
    const a = i.args;
    if (i.name === "MAINTAINER") add("warning", "DF019", "MAINTAINER is deprecated.", i.line, 'Use LABEL org.opencontainers.image.authors="…".');
    if (i.name === "ADD") {
      const src = a.split(/\s+/).filter((p) => !p.startsWith("--"))[0] ?? "";
      if (!/^https?:\/\//.test(src) && !/\.(tar|tar\.gz|tgz|tar\.bz2|tar\.xz)$/.test(src)) add("warning", "DF007", "ADD used for a plain local file. ADD also unpacks archives and fetches URLs, which is rarely intended.", i.line, "Use COPY.");
    }
    if (i.name === "ENV" || i.name === "ARG") {
      for (const pair of a.split(/\s+(?=[A-Za-z_][A-Za-z0-9_]*=)/)) {
        const [key, value] = pair.split(/=(.*)/s);
        if (SECRET_NAME.test(key ?? "") && value && !/^\$|^["']?\$\{?/.test(value.trim()) && value.replace(/["']/g, "").trim() !== "") {
          add("error", "DF012", `${i.name} “${key}” looks like a secret with a literal value. It is stored in the image and visible to anyone who can pull it.`, i.line, "Supply secrets at run time, or use a BuildKit secret mount (RUN --mount=type=secret).");
        }
      }
    }
    if (i.name === "WORKDIR" && a && !a.startsWith("/") && !a.startsWith("$") && !/^[A-Za-z]:\\/.test(a)) add("warning", "DF013", `WORKDIR “${a}” is relative, so its meaning depends on earlier instructions.`, i.line, "Use an absolute path.");
    if (i.name === "EXPOSE" && /\b22\b/.test(a)) add("warning", "DF020", "Port 22 is exposed. Containers should not run an SSH server.", i.line, "Use docker exec or kubectl exec for access.");
    if (i.name === "COPY" && /^(--\S+\s+)*\.\s+\S+/.test(a) && copyAllLine == null) copyAllLine = i.line;
    if (i.name === "RUN") {
      if (/\bapt-get\s+(-\S+\s+)*install\b/.test(a)) {
        if (!/\s(-y|--yes|-qy|-yq|--assume-yes)\b/.test(a)) add("error", "DF004", "apt-get install without -y waits for confirmation and the build hangs or fails.", i.line, "Add -y.");
        if (!a.includes("--no-install-recommends")) add("info", "DF005", "apt-get install without --no-install-recommends pulls in extra packages.", i.line, "Add --no-install-recommends.");
        if (!/apt-get\s+(-\S+\s+)*update/.test(a)) add("warning", "DF006", "apt-get install without apt-get update in the same RUN can use a stale, cached package index.", i.line, "Combine: RUN apt-get update && apt-get install -y … ");
        if (!/rm\s+-rf\s+\/var\/lib\/apt\/lists/.test(a)) add("info", "DF006", "The apt package lists are left in the layer.", i.line, "End the RUN with && rm -rf /var/lib/apt/lists/*");
      }
      if (/\bapk\s+add\b/.test(a) && !a.includes("--no-cache")) add("info", "DF021", "apk add without --no-cache leaves the package index in the layer.", i.line, "Use apk add --no-cache.");
      if (/\bsudo\b/.test(a)) add("warning", "DF010", "sudo in RUN. Builds already run as root unless USER says otherwise, and sudo behaves unpredictably without a TTY.", i.line, "Remove sudo, or change USER around the commands that need root.");
      if (/(curl|wget)[^|;&]*\|\s*(sudo\s+)?(ba|z|da)?sh\b/.test(a)) add("warning", "DF011", "A script is downloaded and piped straight into a shell. The build trusts whatever that URL serves today.", i.line, "Download a pinned version, verify its checksum, then run it.");
      if (/\bchmod\s+(-R\s+)?777\b/.test(a)) add("warning", "DF023", "chmod 777 makes files writable by every user.", i.line, "Grant only the permissions the application user needs.");
      if (/^\s*cd\s+\S+\s*(&&|;)/.test(a)) add("info", "DF014", "cd inside RUN only affects that one instruction.", i.line, "Use WORKDIR.");
      if (/\bpip3?\s+install\b/.test(a) && !a.includes("--no-cache-dir")) add("info", "DF015", "pip install without --no-cache-dir keeps the download cache in the layer.", i.line, "Add --no-cache-dir.");
      if (/\bnpm\s+install\b(?!\s+-g)/.test(a) && !/\bnpm\s+install\s+\S/.test(a.replace(/\bnpm\s+install\s+(--\S+\s*)*/g, "npm install "))) add("info", "DF016", "npm install can change the lock file. npm ci installs exactly what is locked.", i.line, "Use npm ci in builds.");
      if (/\b(npm\s+(ci|install)|pip3?\s+install|go\s+mod\s+download|mvn\s|yarn\s+install|pnpm\s+install|bundle\s+install)\b/.test(a)) {
        if (copyAllLine != null && !sawDepsInstall) add("info", "DF017", "The whole build context is copied before dependencies are installed, so any source change invalidates the dependency layer.", copyAllLine, "Copy the dependency manifest first, install, then COPY the rest.");
        sawDepsInstall = true;
      }
    }
  }

  if (froms.length === 1) {
    const image = froms[0].args.split(/\s+/).filter((p) => !p.startsWith("--"))[0] ?? "";
    const builds = ins.some((i) => i.name === "RUN" && /\b(go\s+build|mvn\s+(package|install)|gradle\s+build|cargo\s+build|npm\s+run\s+build|dotnet\s+publish)\b/.test(i.args));
    if (BUILD_IMAGES.test(image) && builds) add("info", "DF022", "A single stage compiles the application, so compilers and build dependencies ship in the final image.", froms[0].line, "Use a multi-stage build and copy only the build output into a small runtime image.");
  }

  const findings = sortFindings(f);
  return { ok: !findings.some((x) => x.severity === "error"), engines, findings };
}
