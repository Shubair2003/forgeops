import { Assistant } from "@/components/assistant";
import { Callout, LinkButton, PageHeader } from "@/components/ui/primitives";
import { getAiStatus } from "@/server/ai/service";
import { TASKS } from "@/server/ai/tasks";

export const metadata = { title: "Assistant" };

export default function AssistantPage() {
  const s = getAiStatus();
  return (
    <>
      <PageHeader
        crumbs={[{ label: "Command Centre", href: "/" }, { label: "Assistant" }]}
        title="AI career assistant"
        description="Optional. It explains concepts and errors, writes exercises and interview questions, analyses job descriptions and reviews your documentation, using your ForgeOps data as context."
        actions={<LinkButton href="/settings#ai">AI settings</LinkButton>}
      />
      {!s.enabled ? (
        <div className="mb-6" data-testid="assistant-disabled">
          <Callout tone="neutral" title="The assistant is turned off">
            Nothing is sent to any AI provider, and every other part of ForgeOps works without it: priorities, gap analysis, resume bullets and the workbench are all computed locally. To use the assistant, choose a provider in Settings. Ollama runs models on your own machine at no cost; Anthropic and OpenAI-compatible providers need an API key and charge for use.
          </Callout>
        </div>
      ) : s.problem ? (
        <div className="mb-6">
          <Callout tone="warn" title="The assistant is on but not ready">
            {s.problem} Fix it in Settings.
          </Callout>
        </div>
      ) : null}
      <Assistant tasks={TASKS.map(({ id, label, description, inputLabel, placeholder, inputRequired }) => ({ id, label, description, inputLabel, placeholder, inputRequired }))} ready={s.ready} providerLabel={s.providerLabel} model={s.model || s.defaultModel} />
    </>
  );
}
