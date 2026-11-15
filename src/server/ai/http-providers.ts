import { AppError } from "@/lib/errors";
import type { AiProvider, ChatResponse } from "./types";

/**
 * Providers reached over plain HTTP: any OpenAI-compatible chat endpoint, and
 * a local Ollama server. Neither needs an SDK.
 */
async function postJson(url: string, body: unknown, headers: Record<string, string>, label: string): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(120_000) });
  } catch (e) {
    throw new AppError(`Could not reach ${label} at ${new URL(url).origin}. ${e instanceof Error && e.name === "TimeoutError" ? "The request timed out." : "Check the address and that the service is running."}`, 502);
  }
  const raw = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    if (res.ok) throw new AppError(`${label} returned a response that is not JSON.`, 502);
  }
  if (!res.ok) {
    const err = data.error;
    const detail = typeof err === "string" ? err : err && typeof err === "object" ? String((err as { message?: unknown }).message ?? "") : raw.slice(0, 200);
    if (res.status === 401 || res.status === 403) throw new AppError(`${label} rejected the API key. Check it in Settings.`, 401);
    if (res.status === 404) throw new AppError(`${label} did not find that model or endpoint. ${detail}`.trim(), 404);
    if (res.status === 429) throw new AppError(`${label} rate limit reached. Wait a moment and try again.`, 429);
    throw new AppError(`${label} returned an error (${res.status}). ${detail}`.trim(), 502);
  }
  return data;
}

function baseOf(url: string, fallback: string): string {
  const base = (url || fallback).replace(/\/+$/, "");
  try {
    const u = new URL(base);
    if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error();
  } catch {
    throw new AppError("The AI base URL in Settings is not a valid http(s) address.");
  }
  return base;
}

export const openAiCompatibleProvider: AiProvider = {
  id: "openai-compatible",
  label: "OpenAI-compatible API",
  defaultModel: "gpt-4o-mini",
  needsKey: true,
  defaultBaseUrl: "https://api.openai.com/v1",

  async chat(config, request): Promise<ChatResponse> {
    if (!config.apiKey) throw new AppError("This provider needs an API key. Add one in Settings.", 401);
    const model = config.model || this.defaultModel;
    const data = await postJson(
      `${baseOf(config.baseUrl, this.defaultBaseUrl)}/chat/completions`,
      { model, messages: [{ role: "system", content: request.system }, { role: "user", content: request.user }] },
      { authorization: `Bearer ${config.apiKey}` },
      "The AI provider",
    );
    const choice = (data.choices as { message?: { content?: string }; finish_reason?: string }[] | undefined)?.[0];
    const text = (choice?.message?.content ?? "").trim();
    const usage = data.usage as { prompt_tokens?: number; completion_tokens?: number } | undefined;
    return {
      text,
      model: typeof data.model === "string" ? data.model : model,
      usage: usage ? { inputTokens: usage.prompt_tokens, outputTokens: usage.completion_tokens } : undefined,
      notice: !text ? "The model returned no text." : choice?.finish_reason === "length" ? "The answer was cut off at the length limit." : undefined,
    };
  },
};

export const ollamaProvider: AiProvider = {
  id: "ollama",
  label: "Ollama (local, free)",
  defaultModel: "llama3.1",
  needsKey: false,
  defaultBaseUrl: "http://127.0.0.1:11434",

  async chat(config, request): Promise<ChatResponse> {
    const model = config.model || this.defaultModel;
    const data = await postJson(
      `${baseOf(config.baseUrl, this.defaultBaseUrl)}/api/chat`,
      { model, stream: false, messages: [{ role: "system", content: request.system }, { role: "user", content: request.user }] },
      {},
      "Ollama",
    );
    const text = String((data.message as { content?: string } | undefined)?.content ?? "").trim();
    return { text, model: typeof data.model === "string" ? data.model : model, usage: { inputTokens: data.prompt_eval_count as number | undefined, outputTokens: data.eval_count as number | undefined }, notice: text ? undefined : "The model returned no text." };
  },
};
