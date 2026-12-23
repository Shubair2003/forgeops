import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb, type DB } from "@/db/client";
import * as s from "@/db/schema";
import { anthropicProvider } from "@/server/ai/anthropic";
import { ollamaProvider, openAiCompatibleProvider } from "@/server/ai/http-providers";
import { buildContext, getAiStatus, runAssistant, updateAiSettings } from "@/server/ai/service";
import { SYSTEM_PROMPT, TASKS } from "@/server/ai/tasks";
import { decryptSecret, encryptSecret, maskSecret } from "@/server/secrets";
import { createApplication, listApplications } from "@/server/services/career";
import { backupDatabase, exportAll, importAll, inspectDatabaseFile, listBackups, restoreBackup, validateExport } from "@/server/services/data";
import { setSkillStatus } from "@/server/services/learning";
import { updateProfile, getProfile } from "@/server/services/profile";
import { freshDatabase } from "../helpers";

let db: DB;
let dir: string;
let cleanup: () => void;
beforeAll(() => ({ db, dir, cleanup } = freshDatabase()));
afterAll(() => cleanup());

/** A local stand-in for a provider's HTTP API. Records what it was sent. */
function fakeServer(reply: (path: string, body: any, headers: http.IncomingHttpHeaders) => { status?: number; json: unknown }) {
  const seen: { path: string; body: any; headers: http.IncomingHttpHeaders }[] = [];
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = raw ? JSON.parse(raw) : null;
      seen.push({ path: req.url ?? "", body, headers: req.headers });
      const r = reply(req.url ?? "", body, req.headers);
      res.writeHead(r.status ?? 200, { "content-type": "application/json" });
      res.end(JSON.stringify(r.json));
    });
  });
  return new Promise<{ url: string; seen: typeof seen; close: () => Promise<void> }>((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve({ url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen, close: () => new Promise((r) => server.close(() => r())) })),
  );
}

describe("export and import", () => {
  it("exports every table and never the AI key", () => {
    updateAiSettings({ enabled: false, provider: "anthropic", model: "", baseUrl: "", apiKey: "sk-ant-secret-value-1234" }, db);
    const data = exportAll(db);
    expect(data.format).toBe("forgeops-export");
    expect(Object.keys(data.tables)).toHaveLength(41);
    expect(data.counts.skills).toBe(70);
    expect(data.tables.ai_settings[0].apiKeyEnc).toBeNull();
    expect(JSON.stringify(data)).not.toContain("sk-ant-secret");
  });

  it("round-trips: import restores exactly what was exported, and keeps the local AI key", async () => {
    createApplication({ company: "Roundtrip Ltd", role: "DevOps", status: "applied" }, db);
    setSkillStatus(db.select().from(s.skills).where(eq(s.skills.slug, "git-fundamentals")).get()!.id, "learning", db);
    const snapshot = exportAll(db);

    createApplication({ company: "Added Later", role: "SRE", status: "wishlist" }, db);
    db.delete(s.questions).run();
    expect(db.select().from(s.questions).all()).toHaveLength(0);

    const result = await importAll(JSON.parse(JSON.stringify(snapshot)), db);
    expect(result.counts.questions).toBe(125);
    expect(fs.existsSync(path.join(dir, "backups", result.backupFile))).toBe(true); // safety backup written first
    expect(db.select().from(s.questions).all()).toHaveLength(125);
    expect(listApplications({}, db).map((a) => a.company)).toEqual(["Roundtrip Ltd"]);
    expect(db.select().from(s.skills).where(eq(s.skills.slug, "git-fundamentals")).get()!.status).toBe("learning");
    const again = exportAll(db);
    expect(again.counts).toEqual(snapshot.counts);
    expect(again.tables.skills).toEqual(snapshot.tables.skills);
    expect(again.tables.labs).toEqual(snapshot.tables.labs);
    expect(getAiStatus(db).keyHint).toBe("sk-ant…1234"); // the stored key survived the import
    expect(db.$client.pragma("foreign_keys", { simple: true })).toBe(1);
  });

  it("rejects bad files and leaves the database untouched", async () => {
    const before = exportAll(db).counts;
    await expect(importAll({ hello: "world" }, db)).rejects.toThrow(/not a ForgeOps export/);
    await expect(importAll({ format: "forgeops-export", version: 99, tables: {} }, db)).rejects.toThrow(/version 99/);
    expect(() => validateExport({ format: "forgeops-export", version: 1, tables: { made_up: [] } })).toThrow(/unknown table/);
    expect(() => validateExport({ format: "forgeops-export", version: 1, tables: { profile: [] } })).toThrow(/exactly one profile/);

    // Structurally valid but internally broken: an application pointing at a company that is not in the file.
    const broken = JSON.parse(JSON.stringify(exportAll(db)));
    broken.tables.companies = [];
    await expect(importAll(broken, db)).rejects.toThrow(/internally inconsistent/);
    // A row with a missing required column.
    const invalid = JSON.parse(JSON.stringify(exportAll(db)));
    delete invalid.tables.skills[0].name;
    await expect(importAll(invalid, db)).rejects.toThrow(/nothing was changed/);

    expect(exportAll(db).counts).toEqual(before);
    expect(db.$client.pragma("foreign_keys", { simple: true })).toBe(1);
  });
});

describe("backup and restore", () => {
  it("writes a usable snapshot and restores it over later changes", async () => {
    const file = await backupDatabase("manual", db);
    expect(file).toMatch(/^forgeops-\d{8}-\d{6}-manual\.db$/);
    expect(inspectDatabaseFile(path.join(dir, "backups", file))).toMatchObject({ skills: 70, applications: 1 });

    createApplication({ company: "After Backup", role: "Cloud Engineer", status: "applied" }, db);
    expect(listApplications({}, db)).toHaveLength(2);

    const { safetyBackup } = await restoreBackup(file);
    db = getDb(); // restore reopens the connection
    expect(listApplications({}, db).map((a) => a.company)).toEqual(["Roundtrip Ltd"]);
    // The state from just before the restore is itself recoverable.
    expect(inspectDatabaseFile(path.join(dir, "backups", safetyBackup)).applications).toBe(2);
    expect(listBackups().length).toBeGreaterThanOrEqual(3);
  });

  it("refuses files that are not ForgeOps databases", async () => {
    await expect(restoreBackup("../../etc/passwd")).rejects.toThrow(/Unknown backup file/);
    await expect(restoreBackup("forgeops-missing.db")).rejects.toThrow(/no longer exists/);
    const junk = path.join(dir, "backups", "forgeops-junk.db");
    fs.writeFileSync(junk, "this is not a database");
    await expect(restoreBackup("forgeops-junk.db")).rejects.toThrow(/not a usable ForgeOps database/);
    expect(listApplications({}, db)).toHaveLength(1);
  });
});

describe("AI assistant layer", () => {
  it("encrypts stored keys and masks them for display", () => {
    const enc = encryptSecret("sk-test-abcdefghijklmnop");
    expect(enc).not.toContain("abcdefgh");
    expect(decryptSecret(enc)).toBe("sk-test-abcdefghijklmnop");
    expect(encryptSecret("sk-test-abcdefghijklmnop")).not.toBe(enc); // random IV
    expect(maskSecret("sk-test-abcdefghijklmnop")).toBe("sk-tes…mnop");
    expect(() => decryptSecret(enc.slice(0, -4) + "AAAA")).toThrow(/could not be decrypted/);
    expect((fs.statSync(path.join(dir, "secret.key")).mode & 0o077).toString(8)).toBe("0"); // owner-only
  });

  it("is off by default and says so without calling anyone", async () => {
    updateAiSettings({ enabled: false, provider: "ollama", model: "", baseUrl: "", clearKey: true }, db);
    expect(getAiStatus(db)).toMatchObject({ enabled: false, ready: false, keyHint: null });
    await expect(runAssistant("explain", "terraform state", db)).rejects.toThrow(/turned off/);
  });

  it("reports a missing key instead of failing later", () => {
    const saved = { ...process.env };
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.FORGEOPS_AI_API_KEY;
    const status = updateAiSettings({ enabled: true, provider: "anthropic", model: "", baseUrl: "" }, db);
    expect(status).toMatchObject({ enabled: true, ready: false, keySource: "none" });
    expect(status.problem).toMatch(/No API key/);
    process.env.FORGEOPS_AI_API_KEY = "from-env";
    expect(getAiStatus(db)).toMatchObject({ ready: true, keySource: "environment" });
    process.env = saved;
    expect(() => updateAiSettings({ enabled: true, provider: "ollama", model: "", baseUrl: "localhost:11434" }, db)).toThrow(/http/);
    expect(() => updateAiSettings({ enabled: true, provider: "anthropic", model: "", baseUrl: "", apiKey: "has space" }, db)).toThrow(/spaces/);
  });

  it("builds context from platform data and leaves out name, employer and pay", () => {
    const { id: _i, updatedAt: _u, ...p } = getProfile(db);
    updateProfile({ ...p, name: "Private Person", employer: "Secret Employer Ltd", location: "Pune", targetRole: "DevOps / Cloud Engineer" }, db);
    const context = buildContext(["profile", "skills", "weak", "projects", "priorities", "certifications", "applications"], db);
    expect(context).toContain("Target role: DevOps / Cloud Engineer");
    expect(context).toContain("Git fundamentals [Learning");
    expect(context).toContain("AZ-104");
    expect(context).toContain("1 applications sent");
    expect(context).not.toContain("Private Person");
    expect(context).not.toContain("Secret Employer");
    expect(context).not.toMatch(/LPA|CTC|₹/);
    expect(buildContext([], db)).toBe("");
    expect(SYSTEM_PROMPT).toMatch(/Never invent sources/);
    expect(new Set(TASKS.map((t) => t.id)).size).toBe(8);
  });

  it("validates input and never truncates it silently", async () => {
    updateAiSettings({ enabled: true, provider: "ollama", model: "", baseUrl: "http://127.0.0.1:9" }, db);
    await expect(runAssistant("nope", "x", db)).rejects.toThrow(/Unknown assistant task/);
    await expect(runAssistant("explain", "", db)).rejects.toThrow(/Concept is required/);
    await expect(runAssistant("jd", "x".repeat(30_001), db)).rejects.toThrow(/30,001 characters/);
  });

  it("talks to an Ollama-style server and returns its answer with the context that was sent", async () => {
    const srv = await fakeServer(() => ({ json: { model: "llama3.1", message: { role: "assistant", content: "## Plan\n- Do the lab" }, prompt_eval_count: 120, eval_count: 30 } }));
    updateAiSettings({ enabled: true, provider: "ollama", model: "", baseUrl: srv.url }, db);
    const r = await runAssistant("priorities", "", db);
    expect(r).toMatchObject({ text: "## Plan\n- Do the lab", model: "llama3.1", provider: "Ollama (local, free)", usage: { inputTokens: 120, outputTokens: 30 } });
    const sent = srv.seen[0];
    expect(sent.path).toBe("/api/chat");
    expect(sent.body).toMatchObject({ model: "llama3.1", stream: false });
    expect(sent.body.messages[0]).toEqual({ role: "system", content: SYSTEM_PROMPT });
    expect(sent.body.messages[1].content).toContain("<forgeops_data>");
    expect(sent.body.messages[1].content).toContain(r.context);
    expect(sent.body.messages[1].content).not.toContain("Private Person");
    await srv.close();
    await expect(runAssistant("priorities", "", db)).rejects.toThrow(/Could not reach Ollama/);
  });

  it("talks to an OpenAI-compatible server and maps its errors", async () => {
    let mode: "ok" | "401" | "429" | "empty" = "ok";
    const srv = await fakeServer(() =>
      mode === "401" ? { status: 401, json: { error: { message: "bad key" } } } : mode === "429" ? { status: 429, json: { error: "slow down" } } : mode === "empty" ? { json: { choices: [{ message: { content: "" } }] } } : { json: { model: "gpt-x", choices: [{ message: { content: "Answer" }, finish_reason: "length" }], usage: { prompt_tokens: 10, completion_tokens: 5 } } },
    );
    const cfg = { model: "", baseUrl: `${srv.url}/v1/`, apiKey: "sk-test" };
    const r = await openAiCompatibleProvider.chat(cfg, { system: "S", user: "U" });
    expect(r).toMatchObject({ text: "Answer", model: "gpt-x", notice: "The answer was cut off at the length limit.", usage: { inputTokens: 10, outputTokens: 5 } });
    expect(srv.seen[0].path).toBe("/v1/chat/completions");
    expect(srv.seen[0].headers.authorization).toBe("Bearer sk-test");
    expect(srv.seen[0].body.messages).toEqual([{ role: "system", content: "S" }, { role: "user", content: "U" }]);
    mode = "401";
    await expect(openAiCompatibleProvider.chat(cfg, { system: "S", user: "U" })).rejects.toThrow(/rejected the API key/);
    mode = "429";
    await expect(openAiCompatibleProvider.chat(cfg, { system: "S", user: "U" })).rejects.toThrow(/rate limit/);
    mode = "empty";
    expect((await openAiCompatibleProvider.chat(cfg, { system: "S", user: "U" })).notice).toBe("The model returned no text.");
    await expect(openAiCompatibleProvider.chat({ ...cfg, apiKey: null }, { system: "S", user: "U" })).rejects.toThrow(/needs an API key/);
    await expect(ollamaProvider.chat({ model: "", baseUrl: "ftp://x", apiKey: null }, { system: "S", user: "U" })).rejects.toThrow(/not a valid http/);
    await srv.close();
  });

  it("sends a well-formed Messages request through the Anthropic SDK and reads the reply", async () => {
    let mode: "ok" | "refusal" | "401" = "ok";
    const srv = await fakeServer(() =>
      mode === "401"
        ? { status: 401, json: { type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } } }
        : { json: { id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5", content: mode === "refusal" ? [] : [{ type: "thinking", thinking: "", signature: "x" }, { type: "text", text: "Explained." }], stop_reason: mode === "refusal" ? "refusal" : "end_turn", stop_sequence: null, usage: { input_tokens: 50, output_tokens: 9 } } },
    );
    const cfg = { model: "", baseUrl: srv.url, apiKey: "sk-ant-test" };
    const r = await anthropicProvider.chat(cfg, { system: "SYS", user: "USER" });
    expect(r).toMatchObject({ text: "Explained.", model: "claude-opus-5-5", usage: { inputTokens: 50, outputTokens: 9 } });
    expect(r.notice).toBeUndefined();
    const sent = srv.seen[0];
    expect(sent.path).toContain("/v1/messages");
    expect(sent.headers.authorization).toBe("Bearer sk-ant-test"); // SDK 1.x sends the key as a bearer token
    expect(sent.body).toMatchObject({ model: "claude-opus-5-5", max_tokens: 16000, system: "SYS", messages: [{ role: "user", content: "USER" }], thinking: { type: "adaptive" }, output_config: { effort: "medium" }, fallbacks: "default" });
    expect(String(sent.headers["anthropic-beta"])).toContain("server-side-fallback-2026-07-01");

    // An older model gets a plain request: no thinking, effort or fallback fields it would reject.
    await anthropicProvider.chat({ ...cfg, model: "claude-haiku-4-5" }, { system: "SYS", user: "USER" });
    expect(srv.seen[1].body.thinking).toBeUndefined();
    expect(srv.seen[1].body.output_config).toBeUndefined();
    expect(srv.seen[1].body.fallbacks).toBeUndefined();

    mode = "refusal";
    expect(await anthropicProvider.chat(cfg, { system: "SYS", user: "USER" })).toMatchObject({ text: "", notice: "The model declined this request." });
    mode = "401";
    await expect(anthropicProvider.chat(cfg, { system: "SYS", user: "USER" })).rejects.toThrow(/rejected the API key/);
    await srv.close();
  });
});
