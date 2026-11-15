import { AlertTriangle, Check, Clock, Wrench } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckRow, DifficultyBadge, SkillStatusBadge } from "@/components/common";
import { EvidenceForm, EvidenceList } from "@/components/evidence";
import { ActionButton, ActionForm } from "@/components/ui/action-form";
import { CodeBlock } from "@/components/ui/copy";
import { Badge, Button, Callout, Card, CardBody, CardHeader, Field, Input, PageHeader, ProgressBar, Select, Textarea } from "@/components/ui/primitives";
import { formatDate } from "@/lib/dates";
import { LAB_CATEGORY_LABEL } from "@/lib/labels";
import { abandonLabAction, completeLabAction, deleteLabAction, saveLabNotesAction, setLabCheckAction, setLabStepAction, startLabAction } from "@/server/actions/labs";
import { getLab } from "@/server/services/labs";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  return { title: getLab((await params).slug)?.lab.title ?? "Lab" };
}

export default async function LabPage({ params }: { params: Promise<{ slug: string }> }) {
  const d = getLab((await params).slug);
  if (!d) notFound();
  const { lab, current } = d;
  const completed = d.attempts.filter((a) => a.status === "completed");
  const stepsDone = current?.stepsDone.length ?? 0;
  const checksDone = current ? lab.validation.filter((v) => current.checklist[v.id]).length : 0;
  const unmet = d.requires.filter((r) => !r.done);
  const billable = Boolean(lab.costNote) && !lab.runsLocally;

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Command Centre", href: "/" }, { label: "Labs", href: "/labs" }, { label: lab.title }]}
        title={lab.title}
        description={lab.summary}
        actions={
          <>
            <Badge tone="info">{LAB_CATEGORY_LABEL[lab.category]}</Badge>
            <DifficultyBadge difficulty={lab.difficulty} />
            <Badge>
              <Clock size={10} /> {lab.estMinutes} min
            </Badge>
            {completed.length ? <Badge tone="ok">Completed ×{completed.length}</Badge> : null}
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {lab.costNote ? (
            <Callout tone={billable ? "warn" : "info"} title={billable ? "Cost and clean-up" : "Cost"}>
              {lab.costNote}
            </Callout>
          ) : null}
          {unmet.length ? (
            <Callout tone="neutral" title="Recommended first">
              {unmet.map((r, i) => (
                <span key={r.slug}>
                  {i ? ", " : ""}
                  <Link href={`/labs/${r.slug}`} className="link">
                    {r.title}
                  </Link>
                </span>
              ))}
              . You can still start this lab if you already have that experience.
            </Callout>
          ) : null}

          {!current ? (
            <Card>
              <CardHeader title={completed.length ? "Repeat this lab" : "Start this lab"} description="Starting an attempt lets you tick steps and validation checks, attach evidence and record a reflection." />
              <CardBody>
                <ActionForm action={startLabAction} className="space-y-3">
                  <input type="hidden" name="labId" value={lab.id} />
                  {billable ? (
                    <label className="flex items-start gap-2 text-[13px] text-fg">
                      <input type="checkbox" name="acknowledgeCost" className="mt-0.5 h-4 w-4 accent-[var(--accent)]" />
                      <span>I have read the cost note. I will create these cloud resources myself and delete them when I finish.</span>
                    </label>
                  ) : null}
                  <Button type="submit" variant="primary">
                    Start attempt
                  </Button>
                </ActionForm>
              </CardBody>
            </Card>
          ) : (
            <Card>
              <CardHeader title="Attempt in progress" description={`Started ${formatDate(current.startedAt.slice(0, 10))}`} />
              <CardBody className="grid gap-4 sm:grid-cols-2">
                <ProgressBar value={stepsDone} max={lab.steps.length} label="Steps done" />
                <ProgressBar value={checksDone} max={lab.validation.length} label="Validation checks passed" tone="ok" />
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title="Steps" description="Run each command yourself and read its output before moving on." />
            <CardBody>
              <ol className="space-y-6">
                {lab.steps.map((step, i) => {
                  const done = current?.stepsDone.includes(i) ?? false;
                  const heading = (
                    <span className="text-[14px] font-semibold text-fg">
                      <span className="num mr-2 text-fg-faint">{i + 1}.</span>
                      {step.title}
                    </span>
                  );
                  return (
                    <li key={i} data-step={i}>
                      {current ? (
                        <CheckRow action={setLabStepAction} fields={{ attemptId: current.id, index: i }} checked={done} label={`Step ${i + 1} done`} strike={false}>
                          {heading}
                        </CheckRow>
                      ) : (
                        heading
                      )}
                      <div className={current ? "ml-[26px]" : ""}>
                        {step.body ? <p className="mt-1.5 text-[13px] leading-relaxed text-fg-muted">{step.body}</p> : null}
                        {step.commands?.map((c, n) => <CodeBlock key={n} code={c} className="mt-2" />)}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Expected results" />
            <CardBody>
              <ul className="list-disc space-y-1 pl-5 text-[13px] text-fg-muted">
                {lab.expectedResults.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </CardBody>
          </Card>

          <Card data-testid="validation">
            <CardHeader title="Validation checklist" description="The lab is complete only when every check passes. Commands shown are safe, read-only checks for you to run." figure={current ? `${checksDone}/${lab.validation.length}` : undefined} figureLabel={current ? "passed" : undefined} />
            <CardBody>
              <ul className="space-y-4">
                {lab.validation.map((v) => (
                  <li key={v.id}>
                    {current ? (
                      <CheckRow action={setLabCheckAction} fields={{ attemptId: current.id, checkId: v.id }} checked={Boolean(current.checklist[v.id])} label={v.text} strike={false}>
                        {v.text}
                      </CheckRow>
                    ) : (
                      <p className="flex items-start gap-2 text-[13px] text-fg">
                        <Check size={14} className="mt-0.5 shrink-0 text-fg-faint" /> {v.text}
                      </p>
                    )}
                    {v.command ? <CodeBlock code={v.command} className="ml-[26px] mt-1.5" /> : null}
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Troubleshooting" />
            <CardBody>
              <dl className="space-y-3">
                {lab.troubleshooting.map((t) => (
                  <div key={t.problem}>
                    <dt className="flex items-start gap-2 text-[13px] font-medium text-fg">
                      <AlertTriangle size={14} className="mt-0.5 shrink-0 text-warn" /> {t.problem}
                    </dt>
                    <dd className="ml-[22px] mt-0.5 text-[13px] text-fg-muted">{t.fix}</dd>
                  </div>
                ))}
                {lab.troubleshooting.length === 0 ? <p className="text-[13px] text-fg-muted">No known problems recorded for this lab.</p> : null}
              </dl>
            </CardBody>
          </Card>

          {current ? (
            <>
              <Card>
                <CardHeader title="Working notes" description="Errors you hit, commands you changed, things to remember." />
                <CardBody>
                  <ActionForm action={saveLabNotesAction} className="space-y-2">
                    <input type="hidden" name="attemptId" value={current.id} />
                    <Textarea name="notes" defaultValue={current.notes} rows={5} aria-label="Working notes" className="font-mono text-[12.5px]" />
                    <Button type="submit">Save notes</Button>
                  </ActionForm>
                </CardBody>
              </Card>
              <Card data-testid="complete-lab">
                <CardHeader title="Complete the lab" description="Completing logs practice against each linked skill and adds evidence to linked project milestones." />
                <CardBody>
                  <ActionForm action={completeLabAction} className="space-y-3">
                    <input type="hidden" name="attemptId" value={current.id} />
                    <Field label="Reflection" hint="what you learned, what surprised you, what you would do differently">
                      <Textarea name="reflection" rows={4} required minLength={20} />
                    </Field>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Could you repeat this unaided?">
                        <Select name="selfRating" defaultValue="" required>
                          <option value="" disabled>
                            Rate yourself…
                          </option>
                          <option value="1">1 · No, I followed the steps blindly</option>
                          <option value="2">2 · Only with the guide open</option>
                          <option value="3">3 · Mostly, with a few look-ups</option>
                          <option value="4">4 · Yes, from memory</option>
                          <option value="5">5 · Yes, and I could teach it</option>
                        </Select>
                      </Field>
                      <Field label="Minutes spent">
                        <Input name="durationMinutes" type="number" min={1} max={1440} defaultValue={lab.estMinutes} required />
                      </Field>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button type="submit" variant="primary">
                        Complete lab
                      </Button>
                    </div>
                  </ActionForm>
                  <div className="mt-3">
                    <ActionButton action={abandonLabAction} fields={{ attemptId: current.id }} variant="ghost" confirm="Abandon this attempt? It stays in your history.">
                      Abandon attempt
                    </ActionButton>
                  </div>
                </CardBody>
              </Card>
            </>
          ) : null}
        </div>

        <aside className="space-y-6">
          <Card>
            <CardHeader title="Before you start" />
            <CardBody className="space-y-4">
              <div>
                <h3 className="mb-1 text-[12px] font-semibold uppercase tracking-wider text-fg-faint">Prerequisites</h3>
                <ul className="list-disc space-y-1 pl-5 text-[13px] text-fg-muted">
                  {lab.prerequisites.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                  {lab.prerequisites.length === 0 ? <li>None</li> : null}
                </ul>
              </div>
              <div>
                <h3 className="mb-1 text-[12px] font-semibold uppercase tracking-wider text-fg-faint">Learning objectives</h3>
                <ul className="list-disc space-y-1 pl-5 text-[13px] text-fg-muted">
                  {lab.objectives.map((o) => (
                    <li key={o}>{o}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="mb-1.5 text-[12px] font-semibold uppercase tracking-wider text-fg-faint">Tools</h3>
                <div className="flex flex-wrap gap-1.5">
                  {lab.tools.map((t) => (
                    <Badge key={t}>
                      <Wrench size={10} /> {t}
                    </Badge>
                  ))}
                </div>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Builds these skills" description="Completing the lab adds a practice entry to each." />
            <CardBody>
              <ul className="space-y-2">
                {d.skills.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2">
                    <Link href={`/learning/${s.slug}`} className="min-w-0 truncate text-[13px] text-fg hover:text-accent">
                      {s.name}
                    </Link>
                    <SkillStatusBadge status={s.status} />
                  </li>
                ))}
                {d.skills.length === 0 ? <li className="text-[13px] text-fg-muted">Not linked to any skill.</li> : null}
              </ul>
              {d.milestones.length ? (
                <div className="mt-4 border-t border-border pt-3">
                  <h3 className="mb-1.5 text-[12px] font-semibold uppercase tracking-wider text-fg-faint">Counts toward</h3>
                  <ul className="space-y-1.5 text-[13px]">
                    {d.milestones.map((m) => (
                      <li key={m.milestoneId}>
                        <Link href={`/projects/${m.projectSlug}?tab=plan`} className="link">
                          {m.project}
                        </Link>
                        <span className="block text-[12px] text-fg-muted">{m.milestone}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </CardBody>
          </Card>

          {current ? (
            <Card>
              <CardHeader title="Evidence" description="Screenshots, terminal output, a repository link." />
              <CardBody className="space-y-3">
                <EvidenceList items={d.evidence.filter((e) => e.labAttemptId === current.id)} />
                <EvidenceForm owner={{ labAttemptId: current.id }} compact />
              </CardBody>
            </Card>
          ) : null}

          <Card>
            <CardHeader title="Attempt history" />
            <CardBody>
              {d.attempts.length === 0 ? <p className="text-[13px] text-fg-muted">No attempts yet.</p> : null}
              <ul className="space-y-3">
                {d.attempts.map((a) => (
                  <li key={a.id} className="text-[13px]" data-attempt={a.status}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-fg">{formatDate((a.completedAt ?? a.startedAt).slice(0, 10))}</span>
                      <Badge tone={a.status === "completed" ? "ok" : a.status === "in_progress" ? "accent" : "neutral"}>{a.status === "completed" ? `Completed · ${a.selfRating}/5` : a.status === "in_progress" ? "In progress" : "Abandoned"}</Badge>
                    </div>
                    {a.reflection ? <p className="mt-1 text-[12.5px] text-fg-muted">{a.reflection}</p> : null}
                    {a.durationMinutes ? <p className="text-[11.5px] text-fg-faint">{a.durationMinutes} min</p> : null}
                    <EvidenceList items={d.evidence.filter((e) => e.labAttemptId === a.id && a.status !== "in_progress")} canDelete={false} />
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>

          {lab.isCustom ? (
            <ActionButton action={deleteLabAction} fields={{ labId: lab.id }} variant="danger" confirm={`Delete “${lab.title}” and all its attempts? This cannot be undone.`}>
              Delete this lab
            </ActionButton>
          ) : null}
        </aside>
      </div>
    </>
  );
}
