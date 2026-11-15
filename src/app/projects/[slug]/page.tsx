import { CircleCheck, CircleDashed, Download, ExternalLink, FileText, Layers, ListChecks, Lock, Paperclip, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckRow } from "@/components/common";
import { EvidenceForm, EvidenceList } from "@/components/evidence";
import { ActionButton, ActionForm, AutoSubmitSelect } from "@/components/ui/action-form";
import { CodeBlock } from "@/components/ui/copy";
import { Markdown } from "@/components/ui/markdown";
import { Badge, Button, Callout, Card, CardBody, CardHeader, Field, Input, LinkButton, PageHeader, ProgressBar, ScoreTile, Select, Tabs, Textarea } from "@/components/ui/primitives";
import { PROJECT_STATUSES, REQUIREMENT_SECTIONS, WORK_STATUSES } from "@/db/schema";
import { formatDate } from "@/lib/dates";
import { PROJECT_STATUS_LABEL, PROJECT_STATUS_TONE, WORK_STATUS_LABEL, WORK_STATUS_TONE } from "@/lib/labels";
import { generateArchitectureDoc, generateReadme } from "@/lib/project-docs";
import { SECTION_LABEL } from "@/lib/project-score";
import {
  addMilestoneAction,
  addRequirementAction,
  createTaskAction,
  deleteMilestoneAction,
  deleteProjectAction,
  deleteRequirementAction,
  deleteTaskAction,
  setMilestoneDueAction,
  setMilestoneStatusAction,
  setRequirementAction,
  setTaskStatusAction,
  updateProjectDocsAction,
  updateProjectMetaAction,
} from "@/server/actions/projects";
import { getProject, type TaskView } from "@/server/services/projects";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  return { title: getProject((await params).slug)?.project.title ?? "Project" };
}

function TaskRow({ t }: { t: TaskView }) {
  return (
    <li className="rounded-lg bg-surface-2 px-3 py-2.5" data-task={t.status} data-blocked={t.blocked}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className={`text-[13.5px] font-medium ${t.status === "done" ? "text-fg-faint line-through" : "text-fg"}`}>{t.title}</p>
          {t.dependsOn.length ? (
            <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[11.5px] text-fg-faint">
              {t.blocked ? <Lock size={11} className="text-warn" /> : null}
              After:{" "}
              {t.dependsOn.map((d, i) => (
                <span key={d.id} className={d.done ? "line-through" : "text-warn"}>
                  {i ? ", " : ""}
                  {d.title}
                </span>
              ))}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5">
          {t.dueDate ? <Badge>{formatDate(t.dueDate)}</Badge> : null}
          {t.priority === 1 ? <Badge tone="accent">High</Badge> : null}
          <ActionForm action={setTaskStatusAction}>
            <input type="hidden" name="id" value={t.id} />
            <AutoSubmitSelect name="status" defaultValue={t.status} aria-label={`Status of ${t.title}`}>
              {WORK_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {WORK_STATUS_LABEL[s]}
                </option>
              ))}
            </AutoSubmitSelect>
          </ActionForm>
          {!t.key ? (
            <ActionButton action={deleteTaskAction} fields={{ id: t.id }} variant="ghost" className="h-5 px-1" confirm="Delete this task?" ariaLabel={`Delete task ${t.title}`}>
              <X size={12} />
            </ActionButton>
          ) : null}
        </div>
      </div>
      {t.details ? (
        <details className="mt-1.5">
          <summary className="cursor-pointer text-[12px] text-accent">How to do it</summary>
          <Markdown source={t.details} className="prose-fo mt-1" />
        </details>
      ) : null}
    </li>
  );
}

export default async function ProjectPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ tab?: string }> }) {
  const d = getProject((await params).slug);
  if (!d) notFound();
  const tab = (await searchParams).tab ?? "overview";
  const { project: p, score } = d;
  const base = `/projects/${p.slug}`;
  const docProject = { title: p.title, summary: p.summary, whyItMatters: p.whyItMatters, stack: p.stack, repoUrl: p.repoUrl, liveUrl: p.liveUrl, architecture: p.architecture, implementation: p.implementation };
  const docReqs = d.requirements.map((r) => ({ section: r.section, text: r.text, state: r.state }));

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Command Centre", href: "/" }, { label: "Projects", href: "/projects" }, { label: p.title }]}
        title={p.title}
        description={p.summary}
        actions={
          <>
            <Badge tone={PROJECT_STATUS_TONE[p.status]}>{PROJECT_STATUS_LABEL[p.status]}</Badge>
            {p.repoUrl ? (
              <LinkButton href={p.repoUrl} external>
                Repository <ExternalLink size={12} />
              </LinkButton>
            ) : null}
          </>
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ScoreTile label="Quality score" value={score.earned} max={score.possible} caption={`${score.earned} of ${score.possible} weighted points verified`} title="Weighted share of checklist rows that are verified. Rows that need evidence count only once evidence is attached." />
        <ScoreTile label="Rows verified" value={score.verified} max={score.total} display={`${score.verified}/${score.total}`} caption={score.claimed ? `${score.claimed} ticked without evidence` : "Across all five checklists"} />
        <ScoreTile label="Milestones" value={d.milestones.filter((m) => m.status === "done").length} max={d.milestones.length} display={`${d.milestones.filter((m) => m.status === "done").length}/${d.milestones.length}`} caption="Done" />
        <ScoreTile label="Tasks" value={d.tasks.filter((t) => t.status === "done").length} max={d.tasks.length} display={`${d.tasks.filter((t) => t.status === "done").length}/${d.tasks.length}`} caption={`${d.tasks.filter((t) => t.blocked).length} blocked by dependencies`} />
      </div>

      <Tabs
        current={tab}
        tabs={[
          { key: "overview", label: "Overview", href: base, icon: <Layers size={15} /> },
          { key: "plan", label: "Milestones and tasks", href: `${base}?tab=plan`, icon: <ListChecks size={15} /> },
          { key: "checklist", label: "Checklists", href: `${base}?tab=checklist`, icon: <CircleCheck size={15} />, count: score.total - score.verified || undefined },
          { key: "evidence", label: "Evidence", href: `${base}?tab=evidence`, icon: <Paperclip size={15} />, count: d.evidence.length || undefined },
          { key: "docs", label: "README and docs", href: `${base}?tab=docs`, icon: <FileText size={15} /> },
        ]}
      />

      {tab === "overview" ? (
        <div className="grid gap-6 xl:grid-cols-3">
          <div className="space-y-6 xl:col-span-2">
            {p.whyItMatters ? <Callout tone="accent" title="Why this project">{p.whyItMatters}</Callout> : null}
            <Card>
              <CardHeader title="Architecture" />
              <CardBody>{p.architecture ? <Markdown source={p.architecture} /> : <p className="text-[13px] text-fg-muted">No architecture written yet. Add it under “Edit project text”.</p>}</CardBody>
            </Card>
            <Card>
              <CardHeader title="Implementation approach" />
              <CardBody>{p.implementation ? <Markdown source={p.implementation} /> : <p className="text-[13px] text-fg-muted">No implementation notes yet.</p>}</CardBody>
            </Card>
            <Card>
              <CardHeader title="Edit project text" description="Markdown. Mermaid diagrams in fenced blocks render on GitHub when you export the README." />
              <CardBody>
                <ActionForm action={updateProjectDocsAction} className="space-y-3">
                  <input type="hidden" name="projectId" value={p.id} />
                  <Field label="Summary">
                    <Textarea name="summary" defaultValue={p.summary} rows={2} />
                  </Field>
                  <Field label="Architecture">
                    <Textarea name="architecture" defaultValue={p.architecture} rows={10} className="font-mono text-[12.5px]" />
                  </Field>
                  <Field label="Implementation approach">
                    <Textarea name="implementation" defaultValue={p.implementation} rows={6} className="font-mono text-[12.5px]" />
                  </Field>
                  <Button type="submit">Save text</Button>
                </ActionForm>
              </CardBody>
            </Card>
          </div>
          <aside className="space-y-6">
            <Card>
              <CardHeader title="Status and links" />
              <CardBody>
                <ActionForm action={updateProjectMetaAction} className="space-y-3">
                  <input type="hidden" name="projectId" value={p.id} />
                  <Field label="Status">
                    <Select name="status" defaultValue={p.status}>
                      {PROJECT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {PROJECT_STATUS_LABEL[s]}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Repository link">
                    <Input name="repoUrl" type="url" defaultValue={p.repoUrl} placeholder="https://github.com/you/project" />
                  </Field>
                  <Field label="Live link">
                    <Input name="liveUrl" type="url" defaultValue={p.liveUrl} />
                  </Field>
                  <Field label="Target date">
                    <Input name="targetDate" type="date" defaultValue={p.targetDate ?? ""} />
                  </Field>
                  <Button type="submit" variant="primary">
                    Save
                  </Button>
                </ActionForm>
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Score by checklist" description="Verified weighted points in each" />
              <CardBody className="space-y-3">
                {REQUIREMENT_SECTIONS.map((s) => (
                  <ProgressBar key={s} value={score.bySection[s].earned} max={score.bySection[s].possible} label={SECTION_LABEL[s]} tone="info" />
                ))}
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Tech stack" />
              <CardBody className="flex flex-wrap gap-1.5">
                {p.stack.map((s) => (
                  <Badge key={s}>{s}</Badge>
                ))}
              </CardBody>
            </Card>
            {p.kind === "custom" ? (
              <ActionButton action={deleteProjectAction} fields={{ projectId: p.id }} variant="danger" confirm={`Delete “${p.title}” with its tasks, checklists and evidence? This cannot be undone.`}>
                Delete this project
              </ActionButton>
            ) : null}
          </aside>
        </div>
      ) : null}

      {tab === "plan" ? (
        <div className="space-y-5">
          {d.milestones.map((m, i) => (
            <Card key={m.id} data-milestone={m.status}>
              <CardHeader
                title={
                  <span className="flex items-center gap-2">
                    <span className="num text-fg-faint">M{i + 1}</span> {m.title}
                  </span>
                }
                description={m.description}
                actions={
                  <>
                    <Badge tone={WORK_STATUS_TONE[m.status]}>{WORK_STATUS_LABEL[m.status]}</Badge>
                    <ActionForm action={setMilestoneStatusAction}>
                      <input type="hidden" name="id" value={m.id} />
                      <AutoSubmitSelect name="status" defaultValue={m.status} aria-label={`Status of milestone ${m.title}`}>
                        {WORK_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {WORK_STATUS_LABEL[s]}
                          </option>
                        ))}
                      </AutoSubmitSelect>
                    </ActionForm>
                    {!m.key ? (
                      <ActionButton action={deleteMilestoneAction} fields={{ id: m.id }} variant="ghost" confirm="Delete this milestone?" ariaLabel={`Delete milestone ${m.title}`}>
                        <X size={13} />
                      </ActionButton>
                    ) : null}
                  </>
                }
              />
              <CardBody className="space-y-4">
                {m.labs.length ? (
                  <div className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-fg-muted">
                    Labs that build toward this:
                    {m.labs.map((l) => (
                      <Link key={l.slug} href={`/labs/${l.slug}`}>
                        <Badge tone={l.done ? "ok" : "neutral"}>
                          {l.done ? <CircleCheck size={10} /> : <CircleDashed size={10} />} {l.title}
                        </Badge>
                      </Link>
                    ))}
                  </div>
                ) : null}
                <ul className="space-y-2">
                  {m.tasks.map((t) => (
                    <TaskRow key={t.id} t={t} />
                  ))}
                  {m.tasks.length === 0 ? <li className="text-[13px] text-fg-muted">No tasks in this milestone yet.</li> : null}
                </ul>
                {m.evidence.length ? (
                  <div>
                    <h3 className="mb-1.5 text-[12px] font-semibold uppercase tracking-wider text-fg-faint">Evidence</h3>
                    <EvidenceList items={m.evidence} />
                  </div>
                ) : null}
                <div className="flex flex-wrap items-start gap-4">
                  <details>
                    <summary className="cursor-pointer text-[12.5px] text-accent">Attach evidence</summary>
                    <div className="mt-2 w-[min(28rem,80vw)]">
                      <EvidenceForm owner={{ milestoneId: m.id }} compact />
                    </div>
                  </details>
                  <ActionForm action={setMilestoneDueAction} className="flex items-center gap-2">
                    <input type="hidden" name="id" value={m.id} />
                    <span className="text-[12.5px] text-fg-muted">Due</span>
                    <Input name="dueDate" type="date" defaultValue={m.dueDate ?? ""} aria-label={`Due date for ${m.title}`} className="w-40" />
                    <Button type="submit" size="sm">
                      Set
                    </Button>
                  </ActionForm>
                </div>
              </CardBody>
            </Card>
          ))}
          {d.unassignedTasks.length ? (
            <Card>
              <CardHeader title="Other tasks" />
              <CardBody>
                <ul className="space-y-2">
                  {d.unassignedTasks.map((t) => (
                    <TaskRow key={t.id} t={t} />
                  ))}
                </ul>
              </CardBody>
            </Card>
          ) : null}
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader title="Add a task" />
              <CardBody>
                <ActionForm action={createTaskAction} resetOnSuccess className="space-y-3">
                  <input type="hidden" name="projectId" value={p.id} />
                  <Field label="Title">
                    <Input name="title" required minLength={3} />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Milestone">
                      <Select name="milestoneId" defaultValue="">
                        <option value="">None</option>
                        {d.milestones.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.title}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Priority">
                      <Select name="priority" defaultValue="2">
                        <option value="1">High</option>
                        <option value="2">Normal</option>
                        <option value="3">Low</option>
                      </Select>
                    </Field>
                    <Field label="Due date">
                      <Input name="dueDate" type="date" />
                    </Field>
                  </div>
                  <Field label="Depends on" hint="tasks that must be done first">
                    <select name="dependsOn" multiple size={4} className="field h-auto">
                      {d.tasks.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="How to do it">
                    <Textarea name="details" rows={3} />
                  </Field>
                  <Button type="submit">Add task</Button>
                </ActionForm>
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Add a milestone" />
              <CardBody>
                <ActionForm action={addMilestoneAction} resetOnSuccess className="space-y-3">
                  <input type="hidden" name="projectId" value={p.id} />
                  <Field label="Title">
                    <Input name="title" required minLength={3} />
                  </Field>
                  <Field label="What done looks like">
                    <Textarea name="description" rows={2} />
                  </Field>
                  <Field label="Due date">
                    <Input name="dueDate" type="date" className="w-44" />
                  </Field>
                  <Button type="submit">Add milestone</Button>
                </ActionForm>
              </CardBody>
            </Card>
          </div>
        </div>
      ) : null}

      {tab === "checklist" ? (
        <div className="space-y-5">
          <Callout tone="info" title="How the quality score works">
            Each row has a weight of 1 to 3. A row counts when it is verified: ticked, and with evidence attached if it is marked “needs evidence”. Rows marked “auto” are checked from project data and cannot be ticked. Score = verified weight ÷ total weight.
          </Callout>
          {REQUIREMENT_SECTIONS.map((section) => {
            const rows = d.requirements.filter((r) => r.section === section);
            const s = score.bySection[section];
            return (
              <Card key={section} data-section={section}>
                <CardHeader title={SECTION_LABEL[section]} figure={`${s.earned}/${s.possible}`} figureLabel="points verified" />
                <CardBody>
                  {rows.length === 0 ? <p className="text-[13px] text-fg-muted">No rows in this checklist yet.</p> : null}
                  <ul className="space-y-4">
                    {rows.map((r) => (
                      <li key={r.id} data-req-state={r.state}>
                        <div className="flex items-start gap-2">
                          <div className="min-w-0 flex-1">
                            <CheckRow action={setRequirementAction} fields={{ id: r.id }} checked={r.autoKey ? r.state === "verified" : r.done} label={r.text} disabled={Boolean(r.autoKey)} strike={false}>
                              {r.text}
                            </CheckRow>
                          </div>
                          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                            {r.autoKey ? <Badge title="Checked automatically from project data">Auto</Badge> : null}
                            {r.requiresEvidence ? <Badge tone="info">Needs evidence</Badge> : null}
                            <Badge title="Weight">×{r.weight}</Badge>
                            {r.state === "verified" ? (
                              <Badge tone="ok">Verified</Badge>
                            ) : r.state === "claimed" ? (
                              <Badge tone="warn">
                                <TriangleAlert size={10} /> No evidence
                              </Badge>
                            ) : (
                              <Badge>Open</Badge>
                            )}
                            {!r.key ? (
                              <ActionButton action={deleteRequirementAction} fields={{ id: r.id }} variant="ghost" className="h-5 px-1" confirm="Delete this row?" ariaLabel="Delete checklist row">
                                <X size={12} />
                              </ActionButton>
                            ) : null}
                          </div>
                        </div>
                        {!r.autoKey ? (
                          <div className="ml-[26px] mt-1.5 space-y-1.5">
                            <EvidenceList items={r.evidence} />
                            <details>
                              <summary className="cursor-pointer text-[12px] text-accent">Attach evidence</summary>
                              <div className="mt-2 max-w-xl">
                                <EvidenceForm owner={{ requirementId: r.id }} compact />
                              </div>
                            </details>
                          </div>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </CardBody>
              </Card>
            );
          })}
          <Card className="max-w-2xl">
            <CardHeader title="Add a checklist row" />
            <CardBody>
              <ActionForm action={addRequirementAction} resetOnSuccess className="space-y-3">
                <input type="hidden" name="projectId" value={p.id} />
                <Field label="Requirement">
                  <Input name="text" required minLength={6} />
                </Field>
                <div className="flex flex-wrap items-end gap-3">
                  <Field label="Checklist">
                    <Select name="section">
                      {REQUIREMENT_SECTIONS.map((s) => (
                        <option key={s} value={s}>
                          {SECTION_LABEL[s]}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Weight">
                    <Select name="weight" defaultValue="1">
                      <option value="1">1</option>
                      <option value="2">2</option>
                      <option value="3">3</option>
                    </Select>
                  </Field>
                  <label className="flex h-8 items-center gap-2 text-[13px] text-fg">
                    <input type="checkbox" name="requiresEvidence" className="h-4 w-4 accent-[var(--accent)]" /> Needs evidence
                  </label>
                  <Button type="submit">Add row</Button>
                </div>
              </ActionForm>
            </CardBody>
          </Card>
        </div>
      ) : null}

      {tab === "evidence" ? (
        <div className="grid gap-6 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader title="All evidence for this project" description="Links, files and notes attached to the project, its milestones and its checklist rows. Entries from completed labs are added automatically." figure={d.evidence.length} figureLabel="items" />
            <CardBody>{d.evidence.length ? <EvidenceList items={d.evidence} /> : <p className="text-[13px] text-fg-muted">No evidence yet. Screenshots, pipeline run links and pull requests all count.</p>}</CardBody>
          </Card>
          <Card>
            <CardHeader title="Attach to the project" description="General evidence such as an architecture screenshot or a demo recording." />
            <CardBody>
              <EvidenceForm owner={{ projectId: p.id }} />
            </CardBody>
          </Card>
        </div>
      ) : null}

      {tab === "docs" ? (
        <div className="space-y-6">
          <Callout tone="info" title="Generated from what is recorded here">
            Checkboxes reflect verified rows only, and anything unknown is left as an explicit TODO. Replace every TODO with what you actually built and measured before publishing.
          </Callout>
          <Card>
            <CardHeader
              title="README.md"
              actions={
                <LinkButton href={`/api/projects/${p.slug}/docs?file=readme`} size="sm">
                  <Download size={13} /> Download
                </LinkButton>
              }
            />
            <CardBody>
              <CodeBlock code={generateReadme(docProject, docReqs, d.milestones)} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader
              title="docs/ARCHITECTURE.md"
              actions={
                <LinkButton href={`/api/projects/${p.slug}/docs?file=architecture`} size="sm">
                  <Download size={13} /> Download
                </LinkButton>
              }
            />
            <CardBody>
              <CodeBlock code={generateArchitectureDoc(docProject, docReqs)} />
            </CardBody>
          </Card>
        </div>
      ) : null}
    </>
  );
}
