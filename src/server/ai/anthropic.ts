import Anthropic from "@anthropic-ai/sdk";
import { AppError } from "@/lib/errors";
import type { AiProvider, ChatResponse } from "./types";

/** Model families that take adaptive thinking and the effort setting. Older models get a plain request. */
const CURRENT = /^claude-(opus-(5|4-[6-8])|sonnet-(5|4-6)|fable-5|mythos-5|haiku-5-5)/;
/** Models where a declined request can be re-run on a fallback model by the API itself. */
const HAS_FALLBACK = /^claude-(opus-5|sonnet-5-5|fable-5)/;

export const anthropicProvider: AiProvider = {
  id: "anthropic",
  label: "Anthropic (Claude)",
  defaultModel: "claude-opus-5-5",
  needsKey: true,
  defaultBaseUrl: "",

  async chat(config, request): Promise<ChatResponse> {
    // With no stored key the SDK resolves credentials itself (ANTHROPIC_API_KEY, or an `ant auth login` profile).
    const client = new Anthropic({ ...(config.apiKey ? { apiKey: config.apiKey } : {}), ...(config.baseUrl ? { baseURL: config.baseUrl } : {}), maxRetries: 1, timeout: 120_000 });
    const model = config.model || this.defaultModel;
    try {
      const response = await client.beta.messages.create({
        model,
        max_tokens: 16000,
        system: request.system,
        messages: [{ role: "user", content: request.user }],
        ...(CURRENT.test(model) ? { thinking: { type: "adaptive" as const }, output_config: { effort: "medium" as const } } : {}),
        // If the model declines on safety grounds, let the API retry on a suitable fallback model.
        ...(HAS_FALLBACK.test(model) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      });
      const text = response.content
        .filter((b) => b.type === "text")
        .map((b) => (b as { text: string }).text)
        .join("\n")
        .trim();
      let notice: string | undefined;
      if (response.stop_reason === "refusal") notice = "The model declined this request.";
      else if (response.stop_reason === "max_tokens") notice = "The answer was cut off at the length limit.";
      if (!text && !notice) notice = "The model returned no text.";
      return { text, model: response.model, usage: { inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens }, notice };
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) throw new AppError("Anthropic rejected the API key. Check it in Settings.", 401);
      if (e instanceof Anthropic.PermissionDeniedError) throw new AppError("This API key is not allowed to use that model.", 403);
      if (e instanceof Anthropic.NotFoundError) throw new AppError(`Anthropic does not recognise the model “${model}”. Check the model name in Settings.`, 404);
      if (e instanceof Anthropic.RateLimitError) throw new AppError("Anthropic rate limit reached. Wait a moment and try again.", 429);
      if (e instanceof Anthropic.BadRequestError) throw new AppError(`Anthropic rejected the request: ${e.message}`, 400);
      if (e instanceof Anthropic.APIConnectionError) throw new AppError("Could not reach Anthropic. Check your internet connection.", 502);
      if (e instanceof Anthropic.APIError) throw new AppError(`Anthropic returned an error (${e.status ?? "unknown"}): ${e.message}`, 502);
      if (e instanceof Error && /api[_ ]?key|credential|authentication/i.test(e.message)) throw new AppError("No Anthropic credentials found. Add an API key in Settings, or set ANTHROPIC_API_KEY.", 401);
      throw e;
    }
  },
};
