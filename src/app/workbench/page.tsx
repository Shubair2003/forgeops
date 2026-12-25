import { Badge, PageHeader } from "@/components/ui/primitives";
import { QuickCheck, ToolDirectory, ToolShelf } from "@/components/workbench-home";
import { availableTools } from "@/server/tools";

export const metadata = { title: "Workbench" };

export default async function WorkbenchPage() {
  const tools = await availableTools();
  const detected = [
    ["docker compose", tools.compose],
    ["terraform", tools.terraform],
    ["hadolint", tools.hadolint],
  ] as const;
  return (
    <>
      <PageHeader crumbs={[{ label: "Command Centre", href: "/" }, { label: "Workbench" }]} title="DevOps workbench" description="Everyday utilities that run on this machine. Checkers read what you paste and never build, apply or execute it. Each result says whether a real tool or ForgeOps' own static analysis produced it." />
      <div className="mb-6 flex flex-wrap items-center gap-2 text-[12.5px] text-fg-muted" data-testid="detected-tools">
        Real tools detected on this machine:
        {detected.map(([name, version]) => (
          <Badge key={name} tone={version ? "ok" : "neutral"}>
            {name}: {version ? version : "not installed"}
          </Badge>
        ))}
      </div>
      <QuickCheck />
      <ToolShelf />
      <ToolDirectory />
    </>
  );
}
