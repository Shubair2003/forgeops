export type ProviderId = "anthropic" | "openai-compatible" | "ollama";

export type ChatRequest = { system: string; user: string };

export type ChatResponse = {
  text: string;
  /** The model that actually answered. */
  model: string;
  usage?: { inputTokens?: number; outputTokens?: number };
  /** Set when the provider declined or cut the answer short. */
  notice?: string;
};

export type ProviderConfig = { model: string; baseUrl: string; apiKey: string | null };

export interface AiProvider {
  id: ProviderId;
  label: string;
  /** Used when the user leaves the model field empty. */
  defaultModel: string;
  /** Whether an API key is needed. Local providers do not need one. */
  needsKey: boolean;
  defaultBaseUrl: string;
  chat(config: ProviderConfig, request: ChatRequest): Promise<ChatResponse>;
}

export const PROVIDER_IDS: ProviderId[] = ["anthropic", "openai-compatible", "ollama"];
