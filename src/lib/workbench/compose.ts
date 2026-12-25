import { parseDocument } from "yaml";
import { BOMB_MESSAGE, safeToJS } from "./yaml-safe";
import { sortFindings, type CheckResult, type Finding } from "./types";

type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => typeof v === "object" && v !== null && !Array.isArray(v);
const SECRET_NAME = /(PASSWORD|PASSWD|SECRET|TOKEN|API_?KEY|ACCESS_?KEY|PRIVATE_?KEY)/i;
const DB_IMAGE = /(postgres|mysql|mariadb|mongo|redis|elasticsearch|rabbitmq|mssql|cassandra)/i;
const DB_PORTS = new Set(["5432", "3306", "27017", "6379", "9200", "1433", "5672", "9042"]);

/**
 * Docker Compose configuration checks. Static analysis of the parsed YAML:
 * structure, references between services and volumes, and common security and
 * reliability problems. When Docker is installed the API route also runs
 * `docker compose config`, which is the authoritative schema check.
 */
export function checkCompose(text: string): CheckResult {
  const f: Finding[] = [];
  const add = (severity: Finding["severity"], rule: string, message: string, fix?: string) => f.push({ severity, rule, message, fix });
  const engines = [{ name: "ForgeOps Compose rules", kind: "static" as const, note: "Checks structure, references and best practice from the parsed file. No containers are started." }];

  const doc = parseDocument(text, { prettyErrors: true, uniqueKeys: true });
  if (doc.errors.length) {
    return { ok: false, engines, findings: doc.errors.map((e) => ({ severity: "error" as const, rule: "CP001", message: `YAML: ${e.message.split("\n")[0]}`, line: e.linePos?.[0].line })) };
  }
  const parsed = safeToJS(doc);
  if (!parsed) return { ok: false, engines, findings: [{ severity: "error", rule: "CP000", message: BOMB_MESSAGE }] };
  const root = parsed.value;
  if (!isDict(root)) return { ok: false, engines, findings: [{ severity: "error", rule: "CP002", message: "A compose file must be a mapping with a top-level “services” key." }] };
  if (!isDict(root.services) || Object.keys(root.services).length === 0) {
    return { ok: false, engines, findings: [{ severity: "error", rule: "CP002", message: "No services defined. A compose file needs a top-level “services” mapping." }] };
  }
  if ("version" in root) add("info", "CP013", "The top-level “version” key is obsolete and ignored by current Docker Compose.", "Remove it.");

  const services = root.services as Dict;
  const names = new Set(Object.keys(services));
  const declaredVolumes = new Set(isDict(root.volumes) ? Object.keys(root.volumes) : []);
  const declaredSecrets = new Set(isDict(root.secrets) ? Object.keys(root.secrets) : []);
  const declaredNetworks = new Set(isDict(root.networks) ? Object.keys(root.networks) : []);

  for (const [name, raw] of Object.entries(services)) {
    if (!isDict(raw)) {
      add("error", "CP003", `Service “${name}” is not a mapping.`);
      continue;
    }
    const s = raw;
    const image = typeof s.image === "string" ? s.image : "";
    if (!image && !s.build) add("error", "CP003", `Service “${name}” has neither “image” nor “build”.`, "Add one of them.");
    if (image && !image.includes("$") && !image.includes("@sha256:")) {
      const last = image.split("/").pop() ?? "";
      const tag = last.includes(":") ? last.split(":").pop() : "";
      if (!tag) add("warning", "CP004", `Service “${name}” uses image “${image}” with no tag, which means :latest.`, "Pin a version.");
      else if (tag === "latest") add("warning", "CP004", `Service “${name}” uses the :latest tag, so deployments are not repeatable.`, "Pin a version.");
    }
    if (s.privileged === true) add("error", "CP005", `Service “${name}” runs privileged, which gives the container almost full control of the host.`, "Remove privileged, or grant only the capability needed with cap_add.");
    if (s.network_mode === "host") add("warning", "CP006", `Service “${name}” uses host networking, which removes network isolation.`, "Publish only the ports needed.");
    if (s.pid === "host") add("warning", "CP006", `Service “${name}” shares the host PID namespace.`);

    const volumes = Array.isArray(s.volumes) ? s.volumes : [];
    for (const v of volumes) {
      const source = typeof v === "string" ? v.split(":")[0] : isDict(v) ? String(v.source ?? "") : "";
      const type = isDict(v) ? String(v.type ?? "") : "";
      if (source.includes("docker.sock")) add("warning", "CP007", `Service “${name}” mounts the Docker socket. Anything that can write to it controls the host.`, "Avoid it, or mount it read-only behind a socket proxy.");
      const named = source && !source.startsWith(".") && !source.startsWith("/") && !source.startsWith("~") && !source.includes("$") && type !== "bind" && type !== "tmpfs" && (typeof v !== "string" || v.includes(":"));
      if (named && !declaredVolumes.has(source)) add("error", "CP015", `Service “${name}” uses the named volume “${source}”, which is not declared under top-level “volumes”.`, `Add “${source}:” under volumes.`);
    }

    const env = s.environment;
    const pairs: [string, string][] = Array.isArray(env) ? env.map((e) => String(e).split(/=(.*)/s).slice(0, 2) as [string, string]) : isDict(env) ? Object.entries(env).map(([k, v]) => [k, v == null ? "" : String(v)]) : [];
    for (const [key, value] of pairs) {
      if (SECRET_NAME.test(key) && !/_FILE$/.test(key) && value && !value.includes("$")) {
        add("warning", "CP008", `Service “${name}” sets “${key}” to a literal value in the compose file.`, "Use a secrets entry with a *_FILE variable, or an env file kept out of version control.");
      }
    }

    if (!("restart" in s) && !isDict(s.deploy)) add("info", "CP009", `Service “${name}” has no restart policy, so it stays down after a crash or a reboot.`, "Add restart: unless-stopped.");
    if (DB_IMAGE.test(image) && !("healthcheck" in s)) add("info", "CP010", `Service “${name}” looks like a data store with no healthcheck, so dependants cannot wait for it to be ready.`, "Add a healthcheck.");

    const deps = s.depends_on;
    const depNames = Array.isArray(deps) ? deps.map(String) : isDict(deps) ? Object.keys(deps) : [];
    for (const d of depNames) {
      if (!names.has(d)) add("error", "CP014", `Service “${name}” depends on “${d}”, which is not defined.`);
      else if (Array.isArray(deps) && isDict(services[d]) && "healthcheck" in (services[d] as Dict)) {
        add("info", "CP011", `Service “${name}” waits only for “${d}” to start, not to be healthy.`, `Use depends_on: { ${d}: { condition: service_healthy } }.`);
      }
    }

    const ports = Array.isArray(s.ports) ? s.ports : [];
    for (const p of ports) {
      const spec = typeof p === "string" || typeof p === "number" ? String(p) : isDict(p) ? `${p.host_ip ? `${p.host_ip}:` : ""}${p.published ?? ""}:${p.target ?? ""}` : "";
      const parts = spec.replace(/\/(tcp|udp)$/, "").split(":");
      const target = parts.at(-1) ?? "";
      const hostIp = parts.length === 3 ? parts[0] : "";
      if (parts.length >= 2 && DB_PORTS.has(target) && !hostIp) add("warning", "CP012", `Service “${name}” publishes port ${target} on every network interface.`, `Bind to localhost: "127.0.0.1:${parts.at(-2)}:${target}", or do not publish it at all.`);
    }

    for (const sec of Array.isArray(s.secrets) ? s.secrets : []) {
      const secName = typeof sec === "string" ? sec : isDict(sec) ? String(sec.source ?? "") : "";
      if (secName && !declaredSecrets.has(secName)) add("error", "CP016", `Service “${name}” uses the secret “${secName}”, which is not declared under top-level “secrets”.`);
    }
    const nets = Array.isArray(s.networks) ? s.networks.map(String) : isDict(s.networks) ? Object.keys(s.networks) : [];
    for (const n of nets) if (n !== "default" && !declaredNetworks.has(n)) add("error", "CP017", `Service “${name}” joins the network “${n}”, which is not declared under top-level “networks”.`);
  }

  const findings = sortFindings(f);
  return { ok: !findings.some((x) => x.severity === "error"), engines, findings };
}
