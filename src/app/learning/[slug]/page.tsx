import { ArrowRight, BookOpen, Check, CircleDashed, ExternalLink, FlaskConical, Lock, ShieldCheck, X } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ActivityFeed, CheckRow, DifficultyBadge, SkillStatusBadge } from "@/components/common";
import { EvidenceForm, EvidenceList } from "@/components/evidence";
import { ActionButton, ActionForm, AutoSubmitSelect } from "@/components/ui/action-form";
import { Markdown } from "@/components/ui/markdown";
import { Badge, Button, Callout, Card, CardBody, CardHeader, Field, Input, LinkButton, PageHeader, Select, Textarea } from "@/components/ui/primitives";
import { SKILL_LEVELS, SKILL_STATUSES, WORK_STATUSES } from "@/db/schema";
import { formatDate } from "@/lib/dates";
import { SKILL_STATUS_LABEL, WORK_STATUS_LABEL } from "@/lib/labels";
import { titleCase } from "@/lib/utils";
import {
  addAssignmentAction,
  addCriterionAction,
  addPrerequisiteAction,
  addResourceAction,
  deleteAssignmentAction,
  deleteCriterionAction,
  deleteResourceAction,
  deleteSkillAction,
  removePrerequisiteAction,
  reviewSkillAction,
  saveSkillNotesAction,
  setCriterionAction,
  setResourceAction,
  setSelfRatingAction,
  setSkillStatusAction,
  startSkillQuizAction,
  updateAssignmentAction,
  updateSkillAction,
} from "@/server/actions/learning";
import { toolsForSkill } from "@/lib/workbench/catalog";
import { allSkillOptions, getSkillDetail, listRoadmap, RESOURCE_KINDS, skillAfter, skillStep, type SkillStep } from "@/server/services/learning";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  return { title: getSkillDetail((await params).slug)?.skill.name ?? "Skill" };
}

const STEP_ORDER: SkillStep[] = ["learn", "practise", "prove", "done"];

/** One numbered step of the skill. The current step is highlighted; finished steps are ticked. */
function Step({ n, title, intro, state, icon, children, footer, testId }: { n: number; title: string; intro: string; state: "current" | "done" | "upcoming"; icon: ReactNode; children: ReactNode; footer?: ReactNode; testId?: string }) {
  return (
    <section data-testid={testId} data-step-state={state} className={`rounded-xl border bg-surface ${state === "current" ? "border-accent/60 shadow-[0_0_0_1px_var(--color-accent-soft)]" : "border-border"}`}>
      <header className="flex items-start gap-3 px-5 pt-4">
        <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold ${state === "done" ? "bg-ok-soft text-ok" : state === "current" ? "bg-accent text-accent-fg" : "bg-surface-3 text-fg-muted"}`}>{state === "done" ? <Check size={14} /> : n}</span>
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-fg">
            <span className="text-fg-faint">{icon}</span>
            {title}
            {state === "current" ? <Badge tone="accent">You are here</Badge> : null}
          </h2>
          <p className="mt-0.5 text-[12.5px] text-fg-muted">{intro}</p>
        </div>
      </header>
      <div className="px-5 pb-4 pl-[3.75rem] pt-3">{children}</div>
      {footer ? <div className="flex flex-wrap items-center gap-2 border-t border-border px-5 py-3 pl-[3.75rem]">{footer}</div> : null}
    </section>
  );
}

function StatusButton({ skillId, status, children, variant = "primary" }: { skillId: number; status: string; children: ReactNode; variant?: "primary" | "secondary" }) {
  return (
    <ActionForm action={setSkillStatusAction}>
      <input type="hidden" name="skillId" value={skillId} />
      <input type="hidden" name="status" value={status} />
      <Button type="submit" variant={variant}>
        {children}
      </Button>
    </ActionForm>
  );
}

export default async function SkillPage({ params }: { params: Promise<{ slug: string }> }) {
  const d = getSkillDetail((await params).slug);
  if (!d) notFound();
  const { skill, gate } = d;
  const others = allSkillOptions().filter((o) => o.id !== skill.id && !d.prereqs.some((p) => p.id === o.id));
  const next = skillAfter(listRoadmap(), skill.id);

  const step = skillStep(skill.status);
  const at = STEP_ORDER.indexOf(step);
  const stateOf = (s: SkillStep) => (STEP_ORDER.indexOf(s) < at ? "done" : s === step ? "current" : "upcoming") as "current" | "done" | "upcoming";
  const unmet = d.prereqs.filter((p) => !p.met);
  const criteriaDone = d.criteria.filter((c) => c.done).length;
  const finishedQuizzes = d.quizzes.filter((q) => q.finishedAt);
  const tools = toolsForSkill(skill.slug);

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Command Centre", href: "/" }, { label: "Learning", href: "/learning" }, { label: d.category.name, href: `/learning#${d.category.slug}` }, { label: skill.name }]}
        title={skill.name}
        description={skill.description}
        context={`${d.category.name} · ${titleCase(skill.level)}`}
        actions={<SkillStatusBadge status={skill.status} />}
      />

      {skill.status === "competent" ? (
        <div className="mb-5">
          <Callout tone={d.reviewDue ? "warn" : "ok"} title={d.reviewDue ? "Time to revise this skill" : "You are competent in this skill"}>
            <span className="block">
              {d.reviewDue ? "Skim your notes and re-check the list below, then say how it went." : `Next revision ${skill.nextReviewAt ? formatDate(skill.nextReviewAt) : "not scheduled"}.`}
            </span>
            <span className="mt-2 flex flex-wrap gap-2">
              <ActionButton action={reviewSkillAction} fields={{ skillId: skill.id, outcome: "solid" }} variant="secondary" size="md">
                Revised: still solid
              </ActionButton>
              <ActionButton action={reviewSkillAction} fields={{ skillId: skill.id, outcome: "shaky" }} variant="danger" size="md">
                Revised: shaky
              </ActionButton>
              {next ? (
                <LinkButton href={`/learning/${next.slug}`} variant="primary">
                  Next skill: {next.name} <ArrowRight size={14} />
                </LinkButton>
              ) : null}
            </span>
          </Callout>
        </div>
      ) : skill.status === "needs_revision" ? (
        <div className="mb-5">
          <Callout tone="danger" title="This skill needs revisiting">
            A check no longer holds, so it is back to the last step. Revisit your notes and the lab, then prove it again below.
          </Callout>
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          {/* ------------------------------- 1 Learn ------------------------------ */}
          <Step
            n={1}
            title="Learn"
            icon={<BookOpen size={15} />}
            intro="Understand what it is, why it is used and how it works. Read the material, then write it up in your own words."
            state={stateOf("learn")}
            testId="step-learn"
            footer={
              skill.status === "not_started" ? (
                <>
                  <StatusButton skillId={skill.id} status="learning">
                    Start this skill
                  </StatusButton>
                  <span className="text-[12px] text-fg-muted">Marks it as under way, so it shows as “Continue” on the Learning page.</span>
                </>
              ) : skill.status === "learning" ? (
                <>
                  <StatusButton skillId={skill.id} status="practising">
                    I have studied this: go to practice <ArrowRight size={14} />
                  </StatusButton>
                  <span className="text-[12px] text-fg-muted">Finishing reading does not make a skill competent; the next steps do.</span>
                </>
              ) : null
            }
          >
            {unmet.length ? (
              <div className="mb-4">
                <Callout tone="warn" title="Recommended first">
                  {unmet.map((p, i) => (
                    <span key={p.id}>
                      {i ? ", " : ""}
                      <Link href={`/learning/${p.slug}`} className="link">
                        {p.name}
                      </Link>
                    </span>
                  ))}
                  . This skill builds on {unmet.length === 1 ? "it" : "them"}; you can still start here if you already know {unmet.length === 1 ? "it" : "them"}.
                </Callout>
              </div>
            ) : null}

            {skill.objectives.length ? (
              <>
                <h3 className="text-[13px] font-medium text-fg">By the end you should be able to</h3>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px] text-fg-muted">
                  {skill.objectives.map((o) => (
                    <li key={o}>{o}</li>
                  ))}
                </ul>
              </>
            ) : null}

            <h3 className="mt-4 text-[13px] font-medium text-fg">Study material</h3>
            {d.resources.length === 0 ? (
              <p className="mt-1 text-[13px] text-fg-muted">No links yet. Add your own under “Edit this skill”.</p>
            ) : (
              <ul className="mt-1.5 space-y-2">
                {d.resources.map((r) => (
                  <li key={r.id}>
                    <CheckRow action={setResourceAction} fields={{ id: r.id }} checked={r.completed} label={`Read: ${r.title}`} strike={false}>
                      {r.url ? (
                        <a href={r.url} target="_blank" rel="noreferrer noopener" className="link inline-flex items-center gap-1">
                          {r.title} <ExternalLink size={11} />
                        </a>
                      ) : (
                        r.title
                      )}
                      <span className="ml-2 text-[11px] text-fg-faint">{r.kind}</span>
                    </CheckRow>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-1 text-[11.5px] text-fg-faint">Tick a link once you have read it. It helps you keep your place; it never counts as proof.</p>

            <h3 className="mt-4 text-[13px] font-medium text-fg">Your notes</h3>
            {skill.notes.trim() ? <Markdown source={skill.notes} className="mt-1" /> : <p className="mt-1 text-[13px] text-fg-muted">Explain it the way you would in an interview: what it is, why it is used, an example, and the follow-up questions you would expect.</p>}
            <details className="mt-2" open={!skill.notes.trim()}>
              <summary className="cursor-pointer text-[12.5px] text-accent">{skill.notes.trim() ? "Edit notes" : "Write notes"}</summary>
              <ActionForm action={saveSkillNotesAction} className="mt-2 space-y-2">
                <input type="hidden" name="skillId" value={skill.id} />
                <Textarea name="notes" defaultValue={skill.notes} rows={9} aria-label="Study notes" className="font-mono text-[12.5px]" placeholder={"## What it is\n\n## Why it is used\n\n## Example\n\n## Likely follow-up questions"} />
                <Button type="submit">Save notes</Button>
              </ActionForm>
            </details>
          </Step>

          {/* ------------------------------ 2 Practise ----------------------------- */}
          <Step
            n={2}
            title="Practise"
            icon={<FlaskConical size={15} />}
            intro="Do it for real. Labs walk you through it step by step; assignments are small pieces of your own work."
            state={stateOf("practise")}
            testId="step-practise"
            footer={
              skill.status === "practising" ? (
                <>
                  <StatusButton skillId={skill.id} status="assessment_pending">
                    I have practised: check myself <ArrowRight size={14} />
                  </StatusButton>
                  {d.labs.length && !d.labs.some((l) => l.completed) ? <span className="text-[12px] text-fg-muted">Finishing this skill needs the lab completed, so do that first.</span> : null}
                </>
              ) : null
            }
          >
            <h3 className="text-[13px] font-medium text-fg">Hands-on labs</h3>
            {d.labs.length === 0 ? (
              <p className="mt-1 text-[13px] text-fg-muted">
                No lab for this skill yet. Practise with the assignment below, or <Link href="/labs/new" className="link">create a lab</Link>.
              </p>
            ) : (
              <ul className="mt-1.5 space-y-2">
                {d.labs.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-2 px-3 py-2">
                    <span className="min-w-0">
                      <span className="block text-[13.5px] font-medium text-fg">{l.title}</span>
                      <span className="text-[11.5px] text-fg-faint">About {l.estMinutes} min</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <DifficultyBadge difficulty={l.difficulty} />
                      {l.completed ? <Badge tone="ok">Done ×{l.completed}</Badge> : l.inProgress ? <Badge tone="accent">In progress</Badge> : null}
                      <LinkButton href={`/labs/${l.slug}`} size="sm" variant={l.completed ? "secondary" : "primary"}>
                        {l.completed ? "Open" : l.inProgress ? "Continue lab" : "Open lab"}
                      </LinkButton>
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {tools.length ? (
              <>
                <h3 className="mt-4 text-[13px] font-medium text-fg">Workbench tools for this skill</h3>
                <p className="text-[12px] text-fg-faint">Try what you are learning on real input. They run on this computer.</p>
                <ul className="mt-1.5 flex flex-wrap gap-2" data-testid="skill-tools">
                  {tools.map((t) => (
                    <li key={t.slug}>
                      <Link href={`/workbench/${t.slug}`} className="inline-flex flex-col rounded-lg border border-border bg-surface-2 px-3 py-1.5 hover:border-accent" title={t.summary}>
                        <span className="text-[12.5px] font-medium text-fg">{t.name}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}

            {d.assignments.length ? (
              <>
                <h3 className="mt-4 text-[13px] font-medium text-fg">Assignments</h3>
                <p className="text-[12px] text-fg-faint">Marking one done needs a link or a note about what you produced.</p>
                <ul className="mt-1.5 space-y-3">
                  {d.assignments.map((a) => (
                    <li key={a.id} className="rounded-lg bg-surface-2 p-3">
                      <p className="text-[13.5px] font-medium text-fg">{a.title}</p>
                      {a.description ? <p className="mt-0.5 text-[12.5px] text-fg-muted">{a.description}</p> : null}
                      {a.dueDate ? <p className="mt-0.5 text-[11.5px] text-fg-faint">Due {formatDate(a.dueDate)}</p> : null}
                      <ActionForm action={updateAssignmentAction} className="mt-2 flex flex-wrap gap-2">
                        <input type="hidden" name="id" value={a.id} />
                        <Select name="status" defaultValue={a.status} aria-label="Assignment status" className="w-32">
                          {WORK_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {WORK_STATUS_LABEL[s]}
                            </option>
                          ))}
                        </Select>
                        <Input name="submission" defaultValue={a.submission} placeholder="Link or note on what you produced" aria-label="Submission" className="min-w-48 flex-1" />
                        <Button type="submit" size="md">
                          Save
                        </Button>
                      </ActionForm>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </Step>

          {/* -------------------------------- 3 Prove ------------------------------ */}
          <Step
            n={3}
            title="Prove it"
            icon={<ShieldCheck size={15} />}
            intro="A skill counts as competent only when you can show it. Tick each item only if you could do it right now, without notes."
            state={stateOf("prove")}
            testId="step-prove"
            footer={
              skill.status === "competent" ? null : (
                <>
                  <ActionForm action={setSkillStatusAction}>
                    <input type="hidden" name="skillId" value={skill.id} />
                    <input type="hidden" name="status" value="competent" />
                    <Button type="submit" variant={gate.ready ? "primary" : "secondary"} disabled={!gate.ready} title={gate.ready ? undefined : "Finish the checks above first"}>
                      Mark competent
                    </Button>
                  </ActionForm>
                  {d.questionCount > 0 ? (
                    <ActionForm action={startSkillQuizAction}>
                      <input type="hidden" name="skillId" value={skill.id} />
                      <Button type="submit">Take the quiz ({d.questionCount} {d.questionCount === 1 ? "question" : "questions"})</Button>
                    </ActionForm>
                  ) : null}
                  <span className="text-[12px] text-fg-muted">{gate.ready ? "Everything required is done." : "Unlocks when the required checks are done."}</span>
                </>
              )
            }
          >
            <h3 className="text-[13px] font-medium text-fg">
              Can you do this? <span className="num font-normal text-fg-faint">{criteriaDone}/{d.criteria.length}</span>
            </h3>
            <ul className="mt-1.5 space-y-2.5">
              {d.criteria.map((c) => (
                <li key={c.id}>
                  <CheckRow action={setCriterionAction} fields={{ id: c.id }} checked={c.done} label={c.text} strike={false}>
                    <Markdown source={c.text} className="[&_code]:rounded [&_code]:bg-surface-3 [&_code]:px-1 [&_code]:font-mono [&_code]:text-[12px] [&_p]:m-0" />
                  </CheckRow>
                </li>
              ))}
            </ul>

            <h3 className="mt-5 text-[13px] font-medium text-fg">What is needed to finish</h3>
            <ul className="mt-1.5 space-y-2" data-testid="competency-gate">
              {gate.checks.map((c) => (
                <li key={c.key} className="flex items-start gap-2.5" data-gate={c.key} data-met={c.met}>
                  <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${c.met ? "bg-ok-soft text-ok" : c.required ? "bg-danger-soft text-danger" : "bg-surface-3 text-fg-faint"}`}>{c.met ? <Check size={12} /> : c.required ? <X size={12} /> : <CircleDashed size={12} />}</span>
                  <div className="min-w-0">
                    <p className="text-[13px] text-fg">
                      {c.label} {!c.required ? <span className="text-[12px] text-fg-faint">(optional here)</span> : null}
                    </p>
                    <p className="text-[12px] text-fg-muted">{c.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
            {gate.warnings.length ? <p className="mt-2 text-[12px] text-warn">{gate.warnings.join(" ")}</p> : null}

            {finishedQuizzes.length ? (
              <>
                <h3 className="mt-5 text-[13px] font-medium text-fg">Quiz results</h3>
                <ul className="mt-1 space-y-1">
                  {finishedQuizzes.map((q) => (
                    <li key={q.id} className="flex items-center justify-between text-[13px]">
                      <Link href={`/interview/attempts/${q.id}`} className="link">
                        {formatDate(q.finishedAt!.slice(0, 10))}
                      </Link>
                      <span className="flex items-center gap-2">
                        <span className="num text-fg-muted">{Math.round(((q.score ?? 0) / (q.maxScore || 1)) * 100)}%</span>
                        <Badge tone={q.passed ? "ok" : "danger"}>{q.passed ? "Passed" : "Not passed"}</Badge>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </Step>

          {/* ------------------------------ Edit this skill ------------------------------ */}
          <details className="rounded-xl border border-border bg-surface" data-testid="edit-skill">
            <summary className="cursor-pointer px-5 py-3 text-[13.5px] font-medium text-fg">Edit this skill</summary>
            <div className="grid gap-6 border-t border-border p-5 lg:grid-cols-2">
              <div className="space-y-5">
                <ActionForm action={setSkillStatusAction} className="flex items-center gap-2">
                  <input type="hidden" name="skillId" value={skill.id} />
                  <span className="text-[12.5px] text-fg-muted">Status</span>
                  <AutoSubmitSelect name="status" defaultValue={skill.status} aria-label="Skill status" className="field h-8 w-auto pr-7">
                    {SKILL_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {SKILL_STATUS_LABEL[s]}
                      </option>
                    ))}
                  </AutoSubmitSelect>
                </ActionForm>

                <div>
                  <h3 className="text-[13px] font-medium text-fg">Checklist items</h3>
                  <ul className="mt-1.5 space-y-1">
                    {d.criteria.map((c) => (
                      <li key={c.id} className="flex items-start justify-between gap-2 text-[12.5px] text-fg-muted">
                        <span className="min-w-0">{c.text}</span>
                        <ActionButton action={deleteCriterionAction} fields={{ id: c.id }} variant="ghost" className="h-5 px-1" confirm="Delete this item?" ariaLabel="Delete criterion">
                          <X size={12} />
                        </ActionButton>
                      </li>
                    ))}
                  </ul>
                  <ActionForm action={addCriterionAction} resetOnSuccess className="mt-2 flex gap-2">
                    <input type="hidden" name="skillId" value={skill.id} />
                    <Input name="text" required minLength={8} placeholder="Add something you can check you can do" aria-label="New criterion" />
                    <Button type="submit">Add</Button>
                  </ActionForm>
                </div>

                <div>
                  <h3 className="text-[13px] font-medium text-fg">Study links</h3>
                  <ul className="mt-1.5 space-y-1">
                    {d.resources.map((r) => (
                      <li key={r.id} className="flex items-center justify-between gap-2 text-[12.5px] text-fg-muted">
                        <span className="min-w-0 truncate">{r.title}</span>
                        <ActionButton action={deleteResourceAction} fields={{ id: r.id }} variant="ghost" className="h-5 px-1" ariaLabel={`Remove resource ${r.title}`}>
                          <X size={12} />
                        </ActionButton>
                      </li>
                    ))}
                  </ul>
                  <ActionForm action={addResourceAction} resetOnSuccess className="mt-2 space-y-2">
                    <input type="hidden" name="skillId" value={skill.id} />
                    <Input name="title" required placeholder="Title" aria-label="Resource title" />
                    <div className="flex gap-2">
                      <Input name="url" type="url" placeholder="https://…" aria-label="Resource link" />
                      <Select name="kind" aria-label="Resource type" className="w-28">
                        {RESOURCE_KINDS.map((k) => (
                          <option key={k} value={k}>
                            {titleCase(k)}
                          </option>
                        ))}
                      </Select>
                      <Button type="submit">Add</Button>
                    </div>
                  </ActionForm>
                </div>

                <div>
                  <h3 className="text-[13px] font-medium text-fg">Assignments</h3>
                  <ul className="mt-1.5 space-y-1">
                    {d.assignments.map((a) => (
                      <li key={a.id} className="flex items-center justify-between gap-2 text-[12.5px] text-fg-muted">
                        <span className="min-w-0 truncate">{a.title}</span>
                        <ActionButton action={deleteAssignmentAction} fields={{ id: a.id }} variant="ghost" className="h-5 px-1" confirm="Delete this assignment?" ariaLabel="Delete assignment">
                          <X size={12} />
                        </ActionButton>
                      </li>
                    ))}
                  </ul>
                  <ActionForm action={addAssignmentAction} resetOnSuccess className="mt-2 grid gap-2 sm:grid-cols-[1fr_10rem]">
                    <input type="hidden" name="skillId" value={skill.id} />
                    <Input name="title" required placeholder="Title" aria-label="Assignment title" />
                    <Input name="dueDate" type="date" aria-label="Due date" />
                    <Textarea name="description" rows={2} placeholder="What to build or write" aria-label="Assignment description" className="sm:col-span-2" />
                    <div>
                      <Button type="submit">Add assignment</Button>
                    </div>
                  </ActionForm>
                </div>
              </div>

              <div className="space-y-5">
                <div>
                  <h3 className="text-[13px] font-medium text-fg">Prerequisites</h3>
                  <ul className="mt-1.5 space-y-1">
                    {d.prereqs.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-2 text-[12.5px] text-fg-muted">
                        <span className="min-w-0 truncate">{p.name}</span>
                        <ActionButton action={removePrerequisiteAction} fields={{ skillId: skill.id, prerequisiteId: p.id }} variant="ghost" className="h-5 px-1" ariaLabel={`Remove prerequisite ${p.name}`}>
                          <X size={12} />
                        </ActionButton>
                      </li>
                    ))}
                  </ul>
                  <ActionForm action={addPrerequisiteAction} className="mt-2 flex gap-2">
                    <input type="hidden" name="skillId" value={skill.id} />
                    <Select name="prerequisiteId" aria-label="Add prerequisite" required defaultValue="">
                      <option value="" disabled>
                        Add a prerequisite…
                      </option>
                      {others.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.category}: {o.name}
                        </option>
                      ))}
                    </Select>
                    <Button type="submit">Add</Button>
                  </ActionForm>
                </div>

                <ActionForm action={setSelfRatingAction} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="skillId" value={skill.id} />
                  <span className="text-[12.5px] text-fg-muted">Self-rating (for reference only)</span>
                  <AutoSubmitSelect name="rating" defaultValue={skill.selfRating} aria-label="Self-rated proficiency">
                    {["0 · none", "1 · aware", "2 · can follow a guide", "3 · can do unaided", "4 · can debug it", "5 · can teach it"].map((label, i) => (
                      <option key={i} value={i}>
                        {label}
                      </option>
                    ))}
                  </AutoSubmitSelect>
                </ActionForm>

                <ActionForm action={updateSkillAction} className="space-y-2">
                  <input type="hidden" name="skillId" value={skill.id} />
                  <Field label="Name">
                    <Input name="name" defaultValue={skill.name} required />
                  </Field>
                  <Field label="Level">
                    <Select name="level" defaultValue={skill.level}>
                      {SKILL_LEVELS.map((l) => (
                        <option key={l} value={l}>
                          {titleCase(l)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Description">
                    <Input name="description" defaultValue={skill.description} />
                  </Field>
                  <Field label="Objectives" hint="one per line">
                    <Textarea name="objectives" defaultValue={skill.objectives.join("\n")} rows={3} />
                  </Field>
                  <Button type="submit">Save details</Button>
                </ActionForm>
                {skill.isCustom ? (
                  <ActionButton action={deleteSkillAction} fields={{ skillId: skill.id }} variant="danger" confirm={`Delete “${skill.name}” and its criteria, notes and resources? This cannot be undone.`}>
                    Delete this skill
                  </ActionButton>
                ) : null}
              </div>
            </div>
          </details>
        </div>

        <aside className="space-y-5">
          <Card>
            <CardHeader title="Where this fits" />
            <CardBody className="space-y-3 text-[13px]">
              {d.prereqs.length ? (
                <div>
                  <p className="text-[12px] text-fg-faint">Builds on</p>
                  <ul className="mt-1 space-y-1">
                    {d.prereqs.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-2">
                        <Link href={`/learning/${p.slug}`} className="min-w-0 truncate text-fg hover:text-accent">
                          {p.met ? null : <Lock size={11} className="mr-1 inline text-fg-faint" />}
                          {p.name}
                        </Link>
                        <SkillStatusBadge status={p.status} />
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-fg-muted">No prerequisites: you can start this now.</p>
              )}
              {d.unlocks.length ? (
                <div>
                  <p className="text-[12px] text-fg-faint">Leads to</p>
                  <ul className="mt-1 space-y-1">
                    {d.unlocks.map((u) => (
                      <li key={u.id}>
                        <Link href={`/learning/${u.slug}`} className="link">
                          {u.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {next ? (
                <div className="border-t border-border pt-3">
                  <p className="text-[12px] text-fg-faint">Next on the roadmap</p>
                  <Link href={`/learning/${next.slug}`} className="link inline-flex items-center gap-1">
                    {next.name} <ArrowRight size={12} />
                  </Link>
                </div>
              ) : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Evidence" description="Optional proof you can show later: a repository, a write-up, a screenshot." />
            <CardBody className="space-y-3">
              <EvidenceList items={d.evidence} />
              <EvidenceForm owner={{ skillId: skill.id }} compact />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="History" description="Labs, quizzes and status changes for this skill" />
            <CardBody>
              <ActivityFeed items={d.activity} empty="Nothing yet. Starting the skill, completing its lab or taking the quiz adds an entry here." />
            </CardBody>
          </Card>
        </aside>
      </div>
    </>
  );
}
