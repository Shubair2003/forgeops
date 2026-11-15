import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Engine, Finding } from "@/lib/workbench/types";

/**
 * Optional real tools. Each runs a fixed binary with fixed arguments on a
 * temporary file. Nothing the user types is ever interpreted by a shell,
 * no network or cloud call is made, and nothing is built, applied or started.
 */
type Run = { code: number | null; stdout: string; stderr: string; missing: boolean };

function run(bin: string, args: string[], opts: { input?: string; cwd?: string } = {}): Promise<Run> {
  return new Promise((resolve) => {
    const child = execFile(
      bin,
      args,
      // A minimal environment: tools must not see or echo the server's variables.
      { timeout: 10_000, maxBuffer: 2_000_000, cwd: opts.cwd, env: { PATH: process.env.PATH ?? "", HOME: opts.cwd ?? os.tmpdir(), LANG: "C" } as unknown as NodeJS.ProcessEnv },
      (error: Error | null, stdout: string | Buffer, stderr: string | Buffer) => {
        const missing = Boolean(error && (error as NodeJS.ErrnoException).code === "ENOENT");
        resolve({ code: error ? ((error as { code?: number | string }).code as number | null) ?? 1 : 0, stdout: String(stdout), stderr: String(stderr), missing });
      },
    );
    if (opts.input != null) child.stdin?.end(opts.input);
  });
}

async function withTempFile<T>(name: string, content: string, fn: (file: string, dir: string) => Promise<T>): Promise<T> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `forgeops-${randomUUID().slice(0, 8)}-`));
  const file = path.join(dir, name);
  fs.writeFileSync(file, content, { mode: 0o600 });
  try {
    return await fn(file, dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const cache = new Map<string, Promise<string | null>>();
/** Version string of a tool, or null when it is not installed. Cached for the life of the process. */
export function toolVersion(tool: "terraform" | "docker-compose" | "hadolint"): Promise<string | null> {
  if (!cache.has(tool)) {
    const probe = tool === "terraform" ? run("terraform", ["version"]) : tool === "hadolint" ? run("hadolint", ["--version"]) : run("docker", ["compose", "version", "--short"]);
    cache.set(
      tool,
      probe.then((r) => (r.missing || r.code !== 0 ? null : (r.stdout.split("\n")[0] ?? "").trim() || "installed")),
    );
  }
  return cache.get(tool)!;
}

export async function availableTools() {
  const [terraform, compose, hadolint] = await Promise.all([toolVersion("terraform"), toolVersion("docker-compose"), toolVersion("hadolint")]);
  return { terraform, compose, hadolint };
}

export type RealResult = { engine: Engine; findings: Finding[]; output?: string } | null;

/** `docker compose config`: the authoritative Compose schema check. Parses only; starts nothing. */
export async function realComposeConfig(text: string): Promise<RealResult> {
  const version = await toolVersion("docker-compose");
  if (!version) return null;
  return withTempFile("compose.yaml", text, async (file, dir) => {
    const r = await run("docker", ["compose", "-f", file, "--project-directory", dir, "config", "--quiet", "--no-interpolate"], { cwd: dir });
    const messages = r.stderr.split("\n").map((l) => l.trim()).filter(Boolean);
    return {
      engine: { name: `docker compose config (v${version.replace(/^v/, "")})`, kind: "real", note: "The real Compose parser checked the file against the Compose specification." },
      findings: r.code === 0 ? [] : messages.slice(0, 10).map((m) => ({ severity: "error" as const, rule: "compose", message: m.replace(file, "compose.yaml") })),
    };
  });
}

/** `terraform fmt`: canonical formatting from the real binary. It needs no providers and makes no network calls. */
export async function realTerraformFmt(text: string): Promise<RealResult> {
  const version = await toolVersion("terraform");
  if (!version) return null;
  const r = await run("terraform", ["fmt", "-no-color", "-"], { input: text });
  return {
    engine: { name: `terraform fmt (${version})`, kind: "real", note: "Formatting and syntax come from the real Terraform binary. terraform validate was not run: it needs initialised providers." },
    findings: r.code === 0 ? [] : r.stderr.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("│") && !l.startsWith("╷") && !l.startsWith("╵")).slice(0, 8).map((m) => ({ severity: "error" as const, rule: "terraform", message: m })),
    output: r.code === 0 ? r.stdout : undefined,
  };
}

/** hadolint: a real Dockerfile linter, used when installed. */
export async function realHadolint(text: string): Promise<RealResult> {
  const version = await toolVersion("hadolint");
  if (!version) return null;
  const r = await run("hadolint", ["--no-color", "-f", "json", "-"], { input: text });
  let findings: Finding[] = [];
  try {
    const rows = JSON.parse(r.stdout || "[]") as { line: number; code: string; message: string; level: string }[];
    findings = rows.map((x) => ({ severity: x.level === "error" ? "error" : x.level === "warning" ? "warning" : "info", rule: x.code, message: x.message, line: x.line }));
  } catch {
    findings = [{ severity: "error", rule: "hadolint", message: r.stderr.trim() || "hadolint could not parse the file." }];
  }
  return { engine: { name: `hadolint (${version})`, kind: "real" }, findings };
}
