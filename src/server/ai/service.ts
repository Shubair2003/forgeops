import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, type DB } from "@/db/client";
import { aiSettings } from "@/db/schema";
import { nowIso } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { SKILL_STATUS_LABEL } from "@/lib/labels";
import { applicationStats } from "@/server/services/career";
import { listCertifications } from "@/server/services/certifications";
import { getPriorities } from "@/server/services/dashboard";
import { listWeakAreas } from "@/server/services/interview";
import { listRoadmap } from "@/server/services/learning";
import { getProfile } from "@/server/services/profile";
import { listProjects } from "@/server/services/projects";
import { decryptSecret, encryptSecret, maskSecret } from "@/server/secrets";
import { anthropicProvider } from "./anthropic";
import { ollamaProvider, openAiCompatibleProvider } from "./http-providers";
import { SYSTEM_PROMPT, taskById, type ContextPart } from "./tasks";
import { PROVIDER_IDS, type AiProvider, type ChatResponse, type ProviderId } from "./types";

export const PROVIDERS: Record<ProviderId, AiProvider> = { anthropic: anthropicProvider, "openai-compatible": openAiCompatibleProvider, ollama: ollamaProvider };

export type AiStatus = {
  enabled: boolean;
  provider: ProviderId;
  providerLabel: string;
  model: string;
  defaultModel: string;
  baseUrl: string;
  defaultBaseUrl: string;
  needsKey: boolean;
  /** Masked form of the stored key, or null. The key itself never leaves the server. */
  keyHint: string | null;
  /** Where the key will come from when a request is made. */
  keySource: "stored" | "environment" | "none";
  ready: boolean;
  problem: string | null;
};

function row(db: DB) {
  const r = db.select().from(aiSettings).where(eq(aiSettings.id, 1)).get();
  if (!r) throw new AppError("AI settings are missing. Run `npm run db:seed`.");
  return r;
}

function envKey(provider: ProviderId): string | null {
  return process.env.FORGEOPS_AI_API_KEY || (provider === "anthropic" ? process.env.ANTHROPIC_API_KEY : provider === "openai-compatible" ? process.env.OPENAI_API_KEY : "") || null;
}

export function getAiStatus(db: DB = getDb()): AiStatus {
  const r = row(db);
  const provider = (PROVIDER_IDS.includes(r.provider as ProviderId) ? r.provider : "anthropic") as ProviderId;
  const p = PROVIDERS[provider];
  let keyHint: string | null = null;
  let problem: string | null = null;
  if (r.apiKeyEnc) {
    try {
      keyHint = maskSecret(decryptSecret(r.apiKeyEnc));
    } catch (e) {
      problem = e instanceof Error ? e.message : "The stored key is unreadable.";
    }
  }
  const keySource: AiStatus["keySource"] = keyHint ? "stored" : envKey(provider) ? "environment" : "none";
  if (!problem && r.enabled && p.needsKey && keySource === "none") problem = "No API key is configured for this provider.";
  return {
    enabled: r.enabled,
    provider,
    providerLabel: p.label,
    model: r.model,
    defaultModel: p.defaultModel,
    baseUrl: r.baseUrl,
    defaultBaseUrl: p.defaultBaseUrl,
    needsKey: p.needsKey,
    keyHint,
    keySource,
    ready: r.enabled && !problem,
    problem,
  };
}

export const aiSettingsInput = z.object({
  enabled: z.boolean(),
  provider: z.enum(["anthropic", "openai-compatible", "ollama"]),
  model: z.string().trim().max(120),
  baseUrl: z
    .string()
    .trim()
    .max(300)
    .refine((v) => !v || /^https?:\/\//.test(v), "Base URL must start with http:// or https://."),
  /** Empty keeps the stored key. */
  apiKey: z.string().trim().max(500).optional(),
  clearKey: z.boolean().optional(),
});

export function updateAiSettings(input: z.input<typeof aiSettingsInput>, db: DB = getDb()): AiStatus {
  const data = aiSettingsInput.parse(input);
  const current = row(db);
  let apiKeyEnc = current.apiKeyEnc;
  if (data.clearKey) apiKeyEnc = null;
  if (data.apiKey) {
    if (/\s/.test(data.apiKey)) throw new AppError("The API key contains spaces or line breaks. Paste it again.");
    apiKeyEnc = encryptSecret(data.apiKey);
  }
  db.update(aiSettings).set({ enabled: data.enabled, provider: data.provider, model: data.model, baseUrl: data.baseUrl, apiKeyEnc, updatedAt: nowIso() }).where(eq(aiSettings.id, 1)).run();
  return getAiStatus(db);
}

/**
 * The slice of platform data sent with a request. Name, employer and pay are
 * never included. The same text is shown to the user as "context sent".
 */
export function buildContext(parts: ContextPart[], db: DB = getDb()): string {
  const out: string[] = [];
  if (parts.includes("profile")) {
    const p = getProfile(db);
    out.push(`## Profile\n- Current role: ${p.currentRole || "not set"}\n- Target role: ${p.targetRole || "not set"}\n- Primary cloud: ${p.primaryCloud}; secondary: ${p.secondaryClouds.join(", ") || "none"}\n- Study time: ${p.weeklyStudyHours} hours a week`);
  }
  if (parts.includes("skills")) {
    const areas = listRoadmap(undefined, db);
    out.push(
      "## Roadmap skills (status set through evidence, not self-report)\n" +
        areas.map((a) => `- ${a.name}: ${a.skills.map((s) => `${s.name} [${SKILL_STATUS_LABEL[s.status]}, ${s.criteriaDone}/${s.criteriaTotal} criteria]`).join("; ")}`).join("\n"),
    );
  }
  if (parts.includes("weak")) {
    const weak = listWeakAreas(db);
    out.push("## Weak areas from assessments and labs\n" + (weak.length ? weak.map((w) => `- ${w.scope === "skill" ? w.skillName : w.category}: ${w.reason}`).join("\n") : "- None recorded yet (few or no questions answered)."));
  }
  if (parts.includes("projects")) {
    const projects = listProjects(db).filter((p) => p.kind === "flagship" || p.status !== "planned");
    out.push("## Portfolio projects\n" + projects.map((p) => `- ${p.title}: status ${p.status}, quality score ${p.score.score}% (${p.score.verified}/${p.score.total} checklist rows verified), milestones ${p.milestonesDone}/${p.milestonesTotal}${p.repoUrl ? "" : ", no repository linked"}`).join("\n"));
  }
  if (parts.includes("certifications")) {
    out.push("## Certifications\n" + listCertifications(db).map((c) => `- ${c.code} (${c.name}): ${c.status}${c.examDate ? `, exam ${c.examDate}` : ""}${c.skillsTotal ? `, ${c.skillsCompetent}/${c.skillsTotal} mapped skills competent` : ""}`).join("\n"));
  }
  if (parts.includes("applications")) {
    const s = applicationStats(db);
    out.push(`## Job search\n- ${s.sent} applications sent, ${s.responded} responses, ${s.interviews} reached interview, ${s.offers} offers`);
  }
  if (parts.includes("priorities")) {
    const pr = getPriorities(db).slice(0, 8);
    out.push("## Current priorities computed by ForgeOps\n" + (pr.length ? pr.map((p) => `- ${p.title}: ${p.reason}`).join("\n") : "- None."));
  }
  return out.join("\n\n");
}

export const MAX_INPUT_CHARS = 30_000;

export type AssistantResult = ChatResponse & { task: string; context: string; provider: string };

export async function runAssistant(taskId: string, input: string, db: DB = getDb()): Promise<AssistantResult> {
  const task = taskById(taskId);
  if (!task) throw new AppError("Unknown assistant task.");
  const text = input.trim();
  if (task.inputRequired && text.length < 3) throw new AppError(`${task.inputLabel} is required for this task.`);
  // Too long is reported, never silently trimmed: a truncated job description would give a wrong analysis.
  if (text.length > MAX_INPUT_CHARS) throw new AppError(`The text is ${text.length.toLocaleString()} characters. The limit is ${MAX_INPUT_CHARS.toLocaleString()}: shorten it or split it into parts.`);
  const status = getAiStatus(db);
  if (!status.enabled) throw new AppError("The AI assistant is turned off. Turn it on in Settings. Everything else in ForgeOps works without it.", 409);
  if (status.problem) throw new AppError(status.problem, 409);

  const r = row(db);
  const provider = PROVIDERS[status.provider];
  const apiKey = r.apiKeyEnc ? decryptSecret(r.apiKeyEnc) : envKey(status.provider);
  const context = buildContext(task.context, db);
  const user = `${task.instruction}\n\n<forgeops_data>\n${context}\n</forgeops_data>\n\n<user_input label="${task.inputLabel}">\n${text || "(nothing provided)"}\n</user_input>`;
  const response = await provider.chat({ model: r.model, baseUrl: r.baseUrl, apiKey }, { system: SYSTEM_PROMPT, user });
  return { ...response, task: task.id, context, provider: provider.label };
}
