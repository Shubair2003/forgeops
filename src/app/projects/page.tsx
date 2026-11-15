import Link from "next/link";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, Button, Card, CardBody, CardHeader, Field, Input, PageHeader, ProgressBar, Textarea } from "@/components/ui/primitives";
import { PROJECT_STATUS_LABEL, PROJECT_STATUS_TONE } from "@/lib/labels";
import { createProjectAction } from "@/server/actions/projects";
import { listProjects, type ProjectListItem } from "@/server/services/projects";

export const metadata = { title: "Projects" };

function ProjectCard({ p }: { p: ProjectListItem }) {
  return (
    <Card className="flex flex-col p-5 transition-colors hover:border-border-strong" data-project={p.slug}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <Badge tone={PROJECT_STATUS_TONE[p.status]}>{PROJECT_STATUS_LABEL[p.status]}</Badge>
        <span className="num text-[22px] font-bold leading-none text-fg" title="Quality score: weighted share of verified checklist rows">
          {p.score.score}
          <span className="text-[13px] font-medium text-fg-faint">%</span>
        </span>
      </div>
      <Link href={`/projects/${p.slug}`} className="text-[15px] font-semibold leading-snug text-fg hover:text-accent">
        {p.title}
      </Link>
      <p className="mt-1.5 flex-1 text-[12.5px] leading-relaxed text-fg-muted">{p.summary}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {p.stack.slice(0, 6).map((s) => (
          <Badge key={s}>{s}</Badge>
        ))}
      </div>
      <div className="mt-4 space-y-2.5">
        <ProgressBar value={p.score.verified} max={p.score.total} label="Checklist rows verified" tone="info" />
        <ProgressBar value={p.milestonesDone} max={p.milestonesTotal} label="Milestones" tone="ok" />
      </div>
      {p.score.claimed ? <p className="mt-2 text-[12px] text-warn">{p.score.claimed} ticked without evidence (not counted)</p> : null}
      {p.nextTask ? <p className="mt-2 truncate text-[12px] text-fg-faint">Next: {p.nextTask.title}</p> : null}
    </Card>
  );
}

export default function ProjectsPage() {
  const all = listProjects();
  const flagship = all.filter((p) => p.kind === "flagship");
  const suggested = all.filter((p) => p.kind === "suggested");
  const custom = all.filter((p) => p.kind === "custom");
  return (
    <>
      <PageHeader crumbs={[{ label: "Command Centre", href: "/" }, { label: "Projects" }]} title="Portfolio projects" description="Each project has requirements, milestones with dependent tasks, and testing, security and documentation checklists. The quality score counts only what is verified: rows that need evidence earn nothing until evidence is attached." />
      <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-wider text-fg-faint">Flagship projects</h2>
      <div className="mb-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {flagship.map((p) => (
          <ProjectCard key={p.id} p={p} />
        ))}
      </div>
      <h2 className="mb-1 text-[13px] font-semibold uppercase tracking-wider text-fg-faint">Suggested next</h2>
      <p className="mb-3 text-[12.5px] text-fg-muted">Worth building after the flagships, chosen to fill common gaps in DevOps job descriptions.</p>
      <div className="mb-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {suggested.map((p) => (
          <ProjectCard key={p.id} p={p} />
        ))}
      </div>
      {custom.length ? (
        <>
          <h2 className="mb-3 text-[13px] font-semibold uppercase tracking-wider text-fg-faint">Your projects</h2>
          <div className="mb-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {custom.map((p) => (
              <ProjectCard key={p.id} p={p} />
            ))}
          </div>
        </>
      ) : null}
      <Card className="max-w-2xl">
        <CardHeader title="Start your own project" description="Creates a project with a baseline checklist. Add requirements, milestones and tasks afterwards." />
        <CardBody>
          <ActionForm action={createProjectAction} className="space-y-3">
            <Field label="Title">
              <Input name="title" required minLength={4} />
            </Field>
            <Field label="Summary">
              <Textarea name="summary" rows={2} />
            </Field>
            <Field label="Tech stack" hint="comma separated">
              <Input name="stack" placeholder="Terraform, Azure, GitHub Actions" />
            </Field>
            <Button type="submit" variant="primary">
              Create project
            </Button>
          </ActionForm>
        </CardBody>
      </Card>
    </>
  );
}
