import { Cloud, Laptop, Plus } from "lucide-react";
import Link from "next/link";
import { DifficultyBadge } from "@/components/common";
import { Badge, Card, EmptyState, LinkButton, PageHeader, ScoreTile } from "@/components/ui/primitives";
import { DIFFICULTIES, LAB_CATEGORIES } from "@/db/schema";
import { LAB_CATEGORY_LABEL } from "@/lib/labels";
import { titleCase } from "@/lib/utils";
import { labStats, listLabs } from "@/server/services/labs";

export const metadata = { title: "Labs" };

export default async function LabsPage({ searchParams }: { searchParams: Promise<{ category?: string; difficulty?: string; state?: string }> }) {
  const f = await searchParams;
  const labs = listLabs(f);
  const stats = labStats();
  const chip = (active: boolean) => `rounded-full border px-3 py-1 text-[12.5px] ${active ? "border-accent bg-accent-soft text-fg" : "border-border text-fg-muted hover:text-fg"}`;
  const href = (patch: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...f, ...patch })) if (v) q.set(k, v);
    const s = q.toString();
    return s ? `/labs?${s}` : "/labs";
  };

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Command Centre", href: "/" }, { label: "Labs" }]}
        title="Hands-on labs"
        description="Step-by-step practice with a validation checklist. You run every command yourself: ForgeOps never executes anything or creates cloud resources."
        actions={
          <LinkButton href="/labs/new" variant="primary">
            <Plus size={14} /> New lab
          </LinkButton>
        }
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <ScoreTile label="Labs completed" value={stats.completed} max={stats.total} display={`${stats.completed}/${stats.total}`} caption="With every validation check ticked" />
        <ScoreTile label="In progress" value={stats.inProgress} max={stats.total} display={stats.inProgress} caption="Attempts started and not yet closed" tone="accent" />
        <ScoreTile label="Completed attempts" value={stats.attempts} max={Math.max(stats.attempts, 1)} display={stats.attempts} caption="Repeating a lab counts: fluency comes from repetition" tone="info" />
      </div>

      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filter by category">
        <Link href={href({ category: undefined })} className={chip(!f.category)}>
          All areas
        </Link>
        {LAB_CATEGORIES.filter((c) => c !== "other").map((c) => (
          <Link key={c} href={href({ category: c })} className={chip(f.category === c)}>
            {LAB_CATEGORY_LABEL[c]}
          </Link>
        ))}
      </div>
      <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Filter by difficulty and state">
        {DIFFICULTIES.map((d) => (
          <Link key={d} href={href({ difficulty: f.difficulty === d ? undefined : d })} className={chip(f.difficulty === d)}>
            {titleCase(d)}
          </Link>
        ))}
        <span className="mx-1 self-center text-fg-faint">·</span>
        {[
          ["todo", "Not started"],
          ["in_progress", "In progress"],
          ["done", "Completed"],
        ].map(([k, label]) => (
          <Link key={k} href={href({ state: f.state === k ? undefined : k })} className={chip(f.state === k)}>
            {label}
          </Link>
        ))}
      </div>

      {labs.length === 0 ? (
        <EmptyState title="No labs match these filters" action={<LinkButton href="/labs">Clear filters</LinkButton>}>
          Try a different area or difficulty.
        </EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {labs.map((lab) => (
            <Card key={lab.id} className="flex flex-col p-5 transition-colors hover:border-border-strong">
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <Badge tone="info">{LAB_CATEGORY_LABEL[lab.category]}</Badge>
                <DifficultyBadge difficulty={lab.difficulty} />
                <Badge title={lab.runsLocally ? "Runs on your own machine" : "Needs a cloud account"}>
                  {lab.runsLocally ? <Laptop size={10} /> : <Cloud size={10} />} {lab.runsLocally ? "Local" : "Cloud"}
                </Badge>
                {lab.costNote && !lab.runsLocally && !/free to create|None of these are billable/i.test(lab.costNote) ? <Badge tone="warn">Costs money</Badge> : null}
              </div>
              <Link href={`/labs/${lab.slug}`} className="text-[15px] font-semibold leading-snug text-fg hover:text-accent">
                {lab.title}
              </Link>
              <p className="mt-1.5 flex-1 text-[12.5px] leading-relaxed text-fg-muted">{lab.summary}</p>
              <div className="mt-3 flex items-center justify-between gap-2 text-[12px] text-fg-faint">
                <span>
                  {lab.estMinutes} min · {lab.steps.length} steps
                </span>
                {lab.completed ? <Badge tone="ok">Completed ×{lab.completed}</Badge> : lab.inProgressAttemptId ? <Badge tone="accent">In progress</Badge> : lab.requires.some((r) => !r.done) ? <Badge title={`Do first: ${lab.requires.filter((r) => !r.done).map((r) => r.title).join(", ")}`}>Has prerequisites</Badge> : <Badge>Not started</Badge>}
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
