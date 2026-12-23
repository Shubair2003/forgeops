import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DELETE as deleteApplication, GET as getApplication, PATCH as patchApplication } from "@/app/api/applications/[id]/route";
import { GET as exportCsv } from "@/app/api/applications/export/route";
import { GET as listApplications, POST as createApplication } from "@/app/api/applications/route";
import { GET as assistantInfo, POST as assistantRun } from "@/app/api/assistant/route";
import { GET as backup } from "@/app/api/backup/route";
import { GET as evidenceFile } from "@/app/api/evidence/[id]/file/route";
import { POST as upload } from "@/app/api/evidence/upload/route";
import { GET as exportAll } from "@/app/api/export/route";
import { GET as health } from "@/app/api/health/route";
import { POST as importAll } from "@/app/api/import/route";
import { GET as projectDocs } from "@/app/api/projects/[slug]/docs/route";
import { GET as gate, PATCH as patchSkill } from "@/app/api/skills/[id]/route";
import { GET as skills } from "@/app/api/skills/route";
import { GET as summary } from "@/app/api/summary/route";
import { GET as tools, POST as workbench } from "@/app/api/workbench/[tool]/route";
import { freshDatabase, jsonRequest } from "../helpers";

let dir: string;
let cleanup: () => void;
beforeAll(() => ({ dir, cleanup } = freshDatabase()));
afterAll(() => cleanup());

const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });
const get = (url: string) => new Request(`http://localhost${url}`);
const wb = async (tool: string, body: unknown) => {
  const res = await workbench(jsonRequest(`/api/workbench/${tool}`, "POST", body), ctx({ tool }));
  return { status: res.status, body: (await res.json()) as any };
};

describe("read endpoints", () => {
  it("reports health and the seed version", async () => {
    const res = await health(get("/api/health"), undefined as never);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: "ok", app: "ForgeOps", desktop: false, seedVersion: "1" });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("returns the roadmap, the summary and a competency gate", async () => {
    const roadmap = (await (await skills(get("/api/skills"), undefined as never)).json()) as any;
    expect(roadmap.areas).toHaveLength(15);
    const first = roadmap.areas[0].skills[0];
    expect(first).toMatchObject({ slug: "linux-filesystem-permissions", status: "not_started", ready: true });

    const sum = (await (await summary(get("/api/summary"), undefined as never)).json()) as any;
    expect(sum.progress.components).toHaveLength(4);
    expect(sum.progress.overall).toBe(0);
    expect(Array.isArray(sum.priorities)).toBe(true);

    const g = (await (await gate(get(`/api/skills/${first.id}`), ctx({ id: String(first.id) }))).json()) as any;
    expect(g.gate.ready).toBe(false);
    expect((await gate(get("/api/skills/abc"), ctx({ id: "abc" }))).status).toBe(400);
  });
});

describe("skills API", () => {
  it("changes status but refuses “competent” until the gate is satisfied", async () => {
    const roadmap = (await (await skills(get("/api/skills"), undefined as never)).json()) as any;
    const id = String(roadmap.areas[0].skills[0].id);
    const ok = await patchSkill(jsonRequest(`/api/skills/${id}`, "PATCH", { status: "learning" }), ctx({ id }));
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as any).skill.status).toBe("learning");

    const refused = await patchSkill(jsonRequest(`/api/skills/${id}`, "PATCH", { status: "competent" }), ctx({ id }));
    expect(refused.status).toBe(400);
    expect(((await refused.json()) as any).error).toMatch(/cannot be marked competent yet/);

    expect((await patchSkill(jsonRequest(`/api/skills/${id}`, "PATCH", { status: "expert" }), ctx({ id }))).status).toBe(400);
    expect((await patchSkill(jsonRequest("/api/skills/999999", "PATCH", { status: "learning" }), ctx({ id: "999999" }))).status).toBe(404);
    const malformed = new Request("http://localhost/api/skills/1", { method: "PATCH", headers: { host: "localhost", "content-type": "application/json" }, body: "{not json" });
    expect((await patchSkill(malformed, ctx({ id }))).status).toBe(400);
  });
});

describe("applications API", () => {
  let id = "";

  it("creates, reads, lists, updates and deletes an application", async () => {
    const created = await createApplication(jsonRequest("/api/applications", "POST", { company: "API Corp", role: "Platform Engineer", status: "applied", source: "api", url: "https://example.com/j/9" }), undefined as never);
    expect(created.status).toBe(201);
    id = String(((await created.json()) as any).application.id);

    const one = (await (await getApplication(get(`/api/applications/${id}`), ctx({ id }))).json()) as any;
    expect(one.application).toMatchObject({ company: "API Corp", role: "Platform Engineer", status: "applied" });

    const list = (await (await listApplications(get("/api/applications?q=api"), undefined as never)).json()) as any;
    expect(list.applications).toHaveLength(1);
    expect(list.stats).toMatchObject({ total: 1, sent: 1 });
    expect(((await (await listApplications(get("/api/applications?status=offer"), undefined as never)).json()) as any).applications).toEqual([]);

    // PATCH is partial: untouched fields keep their values.
    const patched = await patchApplication(jsonRequest(`/api/applications/${id}`, "PATCH", { status: "interview", nextStep: "Prepare" }), ctx({ id }));
    expect(patched.status).toBe(200);
    expect(((await patched.json()) as any).application).toMatchObject({ status: "interview", nextStep: "Prepare", role: "Platform Engineer", url: "https://example.com/j/9", source: "api" });

    const csv = await exportCsv(get("/api/applications/export"), undefined as never);
    expect(csv.headers.get("content-type")).toContain("text/csv");
    expect(await csv.text()).toContain("API Corp,Platform Engineer");
  });

  it("rejects invalid input with a 400 and a readable message", async () => {
    const bad = await createApplication(jsonRequest("/api/applications", "POST", { company: "", role: "x", status: "applied" }), undefined as never);
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as any).error).toMatch(/Company is required/);
    expect((await createApplication(jsonRequest("/api/applications", "POST", { company: "A", role: "B", status: "hired" }), undefined as never)).status).toBe(400);
    expect((await patchApplication(jsonRequest(`/api/applications/${id}`, "PATCH", { fit: 11 }), ctx({ id }))).status).toBe(400);
    expect((await getApplication(get("/api/applications/424242"), ctx({ id: "424242" }))).status).toBe(404);
  });

  it("refuses writes that come from another site", async () => {
    const body = { company: "Evil", role: "CSRF", status: "applied" };
    const crossOrigin = await createApplication(jsonRequest("/api/applications", "POST", body, { origin: "https://evil.example" }), undefined as never);
    expect(crossOrigin.status).toBe(403);
    const crossSite = await createApplication(jsonRequest("/api/applications", "POST", body, { "sec-fetch-site": "cross-site" }), undefined as never);
    expect(crossSite.status).toBe(403);
    const sameOrigin = await createApplication(jsonRequest("/api/applications", "POST", body, { origin: "http://localhost", "sec-fetch-site": "same-origin" }), undefined as never);
    expect(sameOrigin.status).toBe(201);
    const list = (await (await listApplications(get("/api/applications"), undefined as never)).json()) as any;
    expect(list.applications.filter((a: any) => a.company === "Evil")).toHaveLength(1);
  });

  it("deletes", async () => {
    expect((await deleteApplication(jsonRequest(`/api/applications/${id}`, "DELETE"), ctx({ id }))).status).toBe(200);
    expect((await getApplication(get(`/api/applications/${id}`), ctx({ id }))).status).toBe(404);
    expect((await deleteApplication(jsonRequest(`/api/applications/${id}`, "DELETE"), ctx({ id }))).status).toBe(404);
  });
});

describe("workbench API", () => {
  it("reports which real tools are installed", async () => {
    const body = (await (await tools(get("/api/workbench/x"), ctx({ tool: "x" }))).json()) as any;
    expect(Object.keys(body.tools).sort()).toEqual(["compose", "hadolint", "terraform"]);
  });

  it("runs each checker and labels how the result was produced", async () => {
    const yaml = await wb("yaml", { text: "a: 1\na: 2\n" });
    expect(yaml.body).toMatchObject({ ok: false, summary: { errors: 1 } });
    expect(yaml.body.engines[0].kind).toBe("real");

    const docker = await wb("dockerfile", { text: "FROM node:latest\nCMD npm start\n" });
    expect(docker.body.findings.map((f: any) => f.rule)).toEqual(expect.arrayContaining(["DF002", "DF003", "DF009"]));
    expect(docker.body.engines.some((e: any) => e.kind === "static")).toBe(true);

    const k8s = await wb("kubernetes", { text: "apiVersion: v1\nkind: Pod\nmetadata:\n  name: p\nspec:\n  containers:\n    - name: c\n      image: nginx:1.27\n" });
    expect(k8s.body.resources).toEqual([{ kind: "Pod", name: "p" }]);
    expect(k8s.body.ok).toBe(true);

    const tf = await wb("terraform", { text: 'resource "a" "b" {\nx = 1\n}\n' });
    expect(tf.body.output).toContain("  x = 1");

    const compose = await wb("compose", { text: "services:\n  web:\n    image: nginx:1.27\n    restart: always\n" });
    expect(compose.body.ok).toBe(true);
  });

  it("calculates subnets and generates pipelines", async () => {
    const cidr = await wb("cidr", { cidr: "10.0.0.0/24", newPrefix: 26, list: ["10.0.0.0/24", "10.0.1.0/24"], hosts: 20, reserved: 5 });
    expect(cidr.body.info.usable).toBe(254);
    expect(cidr.body.subnets).toHaveLength(4);
    expect(cidr.body.overlaps).toEqual([]);
    expect(cidr.body.prefixForHosts).toBe(27);
    expect((await wb("github-actions", { stack: "python" })).body.output).toContain("actions/setup-python");
    expect((await wb("azure-devops", { deploy: "none" })).body.output).toContain("stages:");
  });

  it("returns clear errors for bad input and unknown tools", async () => {
    const bad = await wb("cidr", { cidr: "10.0.0.0/99" });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toMatch(/between 0 and 32/);
    expect((await wb("nope", { text: "x" })).status).toBe(404);
    expect((await wb("yaml", { text: 5 })).status).toBe(400);
    expect((await wb("yaml", { text: "x".repeat(200_001) })).status).toBe(400);
  });
});

describe("evidence files", () => {
  const uploadFile = async (name: string, content: string, fields: Record<string, string>) => {
    const form = new FormData();
    form.set("file", new File([content], name));
    for (const [k, v] of Object.entries(fields)) form.set(k, v);
    return upload(new Request("http://localhost/api/evidence/upload", { method: "POST", headers: { host: "localhost" }, body: form }), undefined as never);
  };

  it("stores an upload under a generated name and serves it back safely", async () => {
    const roadmap = (await (await skills(get("/api/skills"), undefined as never)).json()) as any;
    const skillId = String(roadmap.areas[0].skills[0].id);
    const res = await uploadFile("../../etc/terminal output.txt", "kubectl get pods\nweb-1 Running", { skillId, title: "Pods running" });
    expect(res.status).toBe(201);
    const id = String(((await res.json()) as any).evidence.id);

    const stored = fs.readdirSync(path.join(dir, "uploads"));
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatch(/^[a-f0-9-]{36}\.txt$/); // the client's file name and path are not used on disk

    const served = await evidenceFile(get(`/api/evidence/${id}/file`), ctx({ id }));
    expect(served.status).toBe(200);
    expect(await served.text()).toContain("web-1 Running");
    expect(served.headers.get("x-content-type-options")).toBe("nosniff");
    expect(served.headers.get("content-security-policy")).toContain("sandbox");
    expect(served.headers.get("content-disposition")).not.toContain("/");
  });

  it("rejects disallowed types, empty files, oversized files and uploads with no owner", async () => {
    expect((await uploadFile("run.sh", "#!/bin/sh", { skillId: "1" })).status).toBe(400);
    expect((await uploadFile("page.html", "<script>", { skillId: "1" })).status).toBe(400);
    expect((await uploadFile("empty.txt", "", { skillId: "1" })).status).toBe(400);
    expect((await uploadFile("big.txt", "x".repeat(10 * 1024 * 1024 + 1), { skillId: "1" })).status).toBe(400);
    expect((await uploadFile("orphan.txt", "data", {})).status).toBe(400);
    expect((await uploadFile("ghost.txt", "data", { skillId: "999999" })).status).toBe(404);
    expect(fs.readdirSync(path.join(dir, "uploads"))).toHaveLength(1); // nothing was left behind by the rejects
    expect((await evidenceFile(get("/api/evidence/999/file"), ctx({ id: "999" }))).status).toBe(404);
  });
});

describe("export, import, backup and documents", () => {
  it("downloads an export and imports it back only with explicit confirmation", async () => {
    const res = await exportAll(get("/api/export"), undefined as never);
    expect(res.headers.get("content-disposition")).toMatch(/forgeops-export-\d{4}-\d{2}-\d{2}\.json/);
    const payload = JSON.parse(await res.text());
    expect(payload.counts.questions).toBe(125);

    const unconfirmed = await importAll(jsonRequest("/api/import", "POST", payload), undefined as never);
    expect(unconfirmed.status).toBe(400);
    expect(((await unconfirmed.json()) as any).error).toMatch(/x-forgeops-confirm/);

    const confirmed = await importAll(jsonRequest("/api/import", "POST", payload, { "x-forgeops-confirm": "replace" }), undefined as never);
    expect(confirmed.status).toBe(200);
    expect(((await confirmed.json()) as any).backupFile).toMatch(/pre-import\.db$/);

    const garbage = await importAll(jsonRequest("/api/import", "POST", { nope: true }, { "x-forgeops-confirm": "replace" }), undefined as never);
    expect(garbage.status).toBe(400);
    const crossSite = await importAll(jsonRequest("/api/import", "POST", payload, { "x-forgeops-confirm": "replace", origin: "https://evil.example" }), undefined as never);
    expect(crossSite.status).toBe(403);
  });

  it("downloads a SQLite backup", async () => {
    const res = await backup(get("/api/backup"), undefined as never);
    expect(res.headers.get("content-type")).toBe("application/vnd.sqlite3");
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 15))).toBe("SQLite format 3");
  });

  it("generates a README and an architecture document for a project", async () => {
    const readme = await projectDocs(get("/api/projects/aks-production-platform/docs?file=readme"), ctx({ slug: "aks-production-platform" }));
    expect(readme.headers.get("content-disposition")).toContain("README.md");
    const text = await readme.text();
    expect(text).toContain("# Production-style Kubernetes Deployment on AKS with Helm and Monitoring");
    expect(text).toContain("```mermaid");
    expect(text).not.toContain("- [x]"); // nothing is verified, so nothing is ticked
    const arch = await projectDocs(get("/api/projects/aks-production-platform/docs?file=architecture"), ctx({ slug: "aks-production-platform" }));
    expect(arch.headers.get("content-disposition")).toContain("ARCHITECTURE.md");
    expect((await projectDocs(get("/api/projects/nope/docs"), ctx({ slug: "nope" }))).status).toBe(404);
  });
});

describe("assistant API", () => {
  it("describes itself and previews context, and refuses to run while turned off", async () => {
    const info = (await (await assistantInfo(get("/api/assistant?task=gaps"), undefined as never)).json()) as any;
    expect(info.status).toMatchObject({ enabled: false, ready: false });
    expect(info.tasks).toHaveLength(8);
    expect(info.context).toContain("## Roadmap skills");
    const run = await assistantRun(jsonRequest("/api/assistant", "POST", { task: "explain", input: "terraform state" }), undefined as never);
    expect(run.status).toBe(409);
    expect(((await run.json()) as any).error).toMatch(/turned off/);
  });
});
