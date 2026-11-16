/**
 * Proves that data survives a full server restart.
 *
 * Starts the production server on a spare port with an empty temporary data
 * directory, writes data through the API, stops the process, starts a new one
 * on the same directory and reads the data back. Requires `npm run build` first.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const PORT = Number(process.env.VERIFY_PORT ?? 3290);
const BASE = `http://127.0.0.1:${PORT}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "forgeops-restart-"));

if (!fs.existsSync(".next/BUILD_ID")) {
  console.error("No production build found. Run `npm run build` first.");
  process.exit(2);
}

function start() {
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(PORT)], { env: { ...process.env, FORGEOPS_DATA_DIR: dir }, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  return { child, log: () => log };
}

async function waitUntilUp(server) {
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Server did not start:\n${server.log()}`);
}

function stop(server) {
  return new Promise((resolve) => {
    server.child.once("exit", resolve);
    server.child.kill("SIGTERM");
  });
}

const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  if (!ok) process.exitCode = 1;
};

let server = start();
try {
  await waitUntilUp(server);
  const post = (url, body, method = "POST") => fetch(`${BASE}${url}`, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

  const created = await (await post("/api/applications", { company: "Restart Test Ltd", role: "Persistence Engineer", status: "applied" })).json();
  const roadmap = await (await fetch(`${BASE}/api/skills`)).json();
  const skill = roadmap.areas[0].skills[0];
  await post(`/api/skills/${skill.id}`, { status: "learning" }, "PATCH");
  const before = await (await fetch(`${BASE}/api/export`)).json();
  check("data written before restart", created.application?.id > 0 && before.counts.applications === 1);

  await stop(server);
  let down = false;
  try {
    await fetch(`${BASE}/api/health`);
  } catch {
    down = true;
  }
  check("server process stopped", down);

  server = start();
  await waitUntilUp(server);
  const app = await (await fetch(`${BASE}/api/applications/${created.application.id}`)).json();
  check("application survives restart", app.application?.company === "Restart Test Ltd", app.application?.role);
  const after = await (await fetch(`${BASE}/api/skills`)).json();
  check("skill status survives restart", after.areas[0].skills[0].status === "learning");
  const exported = await (await fetch(`${BASE}/api/export`)).json();
  check("row counts are identical after restart", JSON.stringify(exported.counts) === JSON.stringify({ ...before.counts, progress_snapshots: exported.counts.progress_snapshots }));
  check("starter content was not seeded twice", exported.counts.skills === 70 && exported.counts.questions === 125);
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await stop(server);
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(process.exitCode ? "\nRestart persistence check FAILED" : "\nRestart persistence check passed");
