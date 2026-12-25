import Link from "next/link";
import { Badge, Card, PageHeader } from "@/components/ui/primitives";
import { QuickCheck, ToolShelf } from "@/components/workbench-home";
import { TOOLS } from "@/lib/workbench/catalog";
import { availableTools } from "@/server/tools";

export const metadata = { title: "Workbench" };

const KIND_LABEL = { checker: "Checker", generator: "Generator", calculator: "Calculator", reference: "Reference" } as const;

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
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {TOOLS.map((t) => (
          <Link key={t.slug} href={`/workbench/${t.slug}`}>
            <Card className="h-full p-5 transition-colors hover:border-accent">
              <div className="mb-2 flex items-center justify-between gap-2">
                <Badge tone="info">{KIND_LABEL[t.kind]}</Badge>
                <span className="text-[11.5px] text-fg-faint">{t.engine}</span>
              </div>
              <h2 className="text-[15px] font-semibold text-fg">{t.name}</h2>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-fg-muted">{t.summary}</p>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
