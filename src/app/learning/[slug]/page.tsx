import { Check, CircleDashed, ExternalLink, X } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActivityFeed, CheckRow, DifficultyBadge, SkillStatusBadge } from "@/components/common";
import { EvidenceForm, EvidenceList } from "@/components/evidence";
import { ActionButton, ActionForm, AutoSubmitSelect } from "@/components/ui/action-form";
import { Markdown } from "@/components/ui/markdown";
import { Badge, Button, Callout, Card, CardBody, CardHeader, Field, Input, PageHeader, Select, Textarea } from "@/components/ui/primitives";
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
import { allSkillOptions, getSkillDetail, RESOURCE_KINDS } from "@/server/services/learning";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  return { title: getSkillDetail((await params).slug)?.skill.name ?? "Skill" };
}

export default async function SkillPage({ params }: { params: Promise<{ slug: string }> }) {
  const d = getSkillDetail((await params).slug);
  if (!d) notFound();
  const { skill, gate } = d;
  const others = allSkillOptions().filter((o) => o.id !== skill.id && !d.prereqs.some((p) => p.id === o.id));

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Command Centre", href: "/" }, { label: "Learning", href: "/learning" }, { label: d.category.name, href: `/learning#${d.category.slug}` }, { label: skill.name }]}
        title={skill.name}
        description={skill.description}
        actions={
          <>
            <Badge>{titleCase(skill.level)}</Badge>
            <SkillStatusBadge status={skill.status} />
            <ActionForm action={setSkillStatusAction}>
              <input type="hidden" name="skillId" value={skill.id} />
              <AutoSubmitSelect name="status" defaultValue={skill.status} aria-label="Skill status" className="field h-8 w-auto pr-7">
                {SKILL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {SKILL_STATUS_LABEL[s]}
                  </option>
                ))}
              </AutoSubmitSelect>
            </ActionForm>
          </>
        }
      />

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card data-testid="competency-gate">
            <CardHeader title="Competency gate" description="What must be true before this skill can be marked competent. Finishing a course or video is not on the list." />
            <CardBody>
              <ul className="space-y-2.5">
                {gate.checks.map((c) => (
                  <li key={c.key} className="flex items-start gap-2.5" data-gate={c.key} data-met={c.met}>
                    <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${c.met ? "bg-ok-soft text-ok" : c.required ? "bg-danger-soft text-danger" : "bg-surface-3 text-fg-faint"}`}>{c.met ? <Check size={12} /> : c.required ? <X size={12} /> : <CircleDashed size={12} />}</span>
                    <div className="min-w-0">
                      <p className="text-[13.5px] text-fg">
                        {c.label} {!c.required ? <span className="text-[12px] text-fg-faint">(not required)</span> : null}
                      </p>
                      <p className="text-[12.5px] text-fg-muted">{c.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
              {gate.warnings.length ? (
                <div className="mt-3">
                  <Callout tone="warn">{gate.warnings.join(" ")}</Callout>
                </div>
              ) : null}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {skill.status === "competent" ? (
                  <>
                    <span className="text-[13px] text-fg-muted">
                      Competent. Next revision {skill.nextReviewAt ? formatDate(skill.nextReviewAt) : "not scheduled"}
                      {d.reviewDue ? " (due now)" : ""}.
                    </span>
                    <ActionButton action={reviewSkillAction} fields={{ skillId: skill.id, outcome: "solid" }} variant="secondary" size="md">
                      Revised: still solid
                    </ActionButton>
                    <ActionButton action={reviewSkillAction} fields={{ skillId: skill.id, outcome: "shaky" }} variant="danger" size="md">
                      Revised: shaky
                    </ActionButton>
                  </>
                ) : (
                  <ActionForm action={setSkillStatusAction}>
                    <input type="hidden" name="skillId" value={skill.id} />
                    <input type="hidden" name="status" value="competent" />
                    <Button type="submit" variant={gate.ready ? "primary" : "secondary"}>
                      Mark competent
                    </Button>
                  </ActionForm>
                )}
                {d.questionCount > 0 ? (
                  <ActionForm action={startSkillQuizAction}>
                    <input type="hidden" name="skillId" value={skill.id} />
                    <Button type="submit">Take skill quiz ({d.questionCount})</Button>
                  </ActionForm>
                ) : null}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Completion criteria" description="Tick a criterion only when you could demonstrate it right now." figure={`${d.criteria.filter((c) => c.done).length}/${d.criteria.length}`} figureLabel="met" />
            <CardBody>
              <ul className="space-y-3">
                {d.criteria.map((c) => (
                  <li key={c.id} className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <CheckRow action={setCriterionAction} fields={{ id: c.id }} checked={c.done} label={c.text} strike={false}>
                        <Markdown source={c.text} className="[&_code]:rounded [&_code]:bg-surface-3 [&_code]:px-1 [&_code]:font-mono [&_code]:text-[12px] [&_p]:m-0" />
                      </CheckRow>
                    </div>
                    <ActionButton action={deleteCriterionAction} fields={{ id: c.id }} variant="ghost" className="h-5 px-1" confirm="Delete this criterion?" ariaLabel="Delete criterion">
                      <X size={12} />
                    </ActionButton>
                  </li>
                ))}
              </ul>
              <ActionForm action={addCriterionAction} resetOnSuccess className="mt-4 flex gap-2">
                <input type="hidden" name="skillId" value={skill.id} />
                <Input name="text" required minLength={8} placeholder="Add your own measurable criterion" aria-label="New criterion" />
                <Button type="submit">Add</Button>
              </ActionForm>
            </CardBody>
          </Card>

          {skill.objectives.length ? (
            <Card>
              <CardHeader title="Learning objectives" />
              <CardBody>
                <ul className="list-disc space-y-1 pl-5 text-[13px] text-fg-muted">
                  {skill.objectives.map((o) => (
                    <li key={o}>{o}</li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ) : null}

          <Card>
            <CardHeader title="Study notes" description="Markdown. Write it the way you would explain it in an interview: what it is, why it is used, how you used it, follow-up questions." />
            <CardBody>
              {skill.notes.trim() ? <Markdown source={skill.notes} /> : <p className="text-[13px] text-fg-muted">No notes yet.</p>}
              <details className="mt-3" open={!skill.notes.trim()}>
                <summary className="cursor-pointer text-[12.5px] text-accent">Edit notes</summary>
                <ActionForm action={saveSkillNotesAction} className="mt-2 space-y-2">
                  <input type="hidden" name="skillId" value={skill.id} />
                  <Textarea name="notes" defaultValue={skill.notes} rows={10} aria-label="Study notes" className="font-mono text-[12.5px]" />
                  <Button type="submit">Save notes</Button>
                </ActionForm>
              </details>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Assignments" description="Small pieces of real work. Marking one done needs a link or a note about what you produced." />
            <CardBody>
              {d.assignments.length === 0 ? <p className="mb-3 text-[13px] text-fg-muted">No assignments yet.</p> : null}
              <ul className="space-y-4">
                {d.assignments.map((a) => (
                  <li key={a.id} className="rounded-lg bg-surface-2 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[13.5px] font-medium text-fg">{a.title}</p>
                        {a.description ? <p className="mt-0.5 text-[12.5px] text-fg-muted">{a.description}</p> : null}
                        {a.dueDate ? <p className="mt-0.5 text-[11.5px] text-fg-faint">Due {formatDate(a.dueDate)}</p> : null}
                      </div>
                      <ActionButton action={deleteAssignmentAction} fields={{ id: a.id }} variant="ghost" className="h-5 px-1" confirm="Delete this assignment?" ariaLabel="Delete assignment">
                        <X size={12} />
                      </ActionButton>
                    </div>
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
              <details className="mt-4">
                <summary className="cursor-pointer text-[12.5px] text-accent">Add an assignment</summary>
                <ActionForm action={addAssignmentAction} resetOnSuccess className="mt-2 grid gap-2 sm:grid-cols-[1fr_10rem]">
                  <input type="hidden" name="skillId" value={skill.id} />
                  <Input name="title" required placeholder="Title" aria-label="Assignment title" />
                  <Input name="dueDate" type="date" aria-label="Due date" />
                  <Textarea name="description" rows={2} placeholder="What to build or write" aria-label="Assignment description" className="sm:col-span-2" />
                  <div>
                    <Button type="submit">Add assignment</Button>
                  </div>
                </ActionForm>
              </details>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Practice history" description="Labs, quizzes and status changes recorded for this skill" />
            <CardBody>
              <ActivityFeed items={d.activity} empty="Nothing recorded yet. Completing a linked lab or the skill quiz adds an entry here." />
            </CardBody>
          </Card>
        </div>

        <aside className="space-y-6">
          <Card>
            <CardHeader title="Prerequisites" description="Start once each is at Practising or beyond." />
            <CardBody>
              {d.prereqs.length === 0 ? <p className="text-[13px] text-fg-muted">None. You can start this now.</p> : null}
              <ul className="space-y-2">
                {d.prereqs.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2">
                    <Link href={`/learning/${p.slug}`} className="min-w-0 truncate text-[13px] text-fg hover:text-accent">
                      {p.name}
                    </Link>
                    <span className="flex items-center gap-1">
                      <SkillStatusBadge status={p.status} />
                      <ActionButton action={removePrerequisiteAction} fields={{ skillId: skill.id, prerequisiteId: p.id }} variant="ghost" className="h-5 px-1" ariaLabel={`Remove prerequisite ${p.name}`}>
                        <X size={12} />
                      </ActionButton>
                    </span>
                  </li>
                ))}
              </ul>
              <ActionForm action={addPrerequisiteAction} className="mt-3 flex gap-2">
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
              {d.unlocks.length ? (
                <p className="mt-3 text-[12px] text-fg-muted">
                  Unlocks:{" "}
                  {d.unlocks.map((u, i) => (
                    <span key={u.id}>
                      {i ? ", " : ""}
                      <Link href={`/learning/${u.slug}`} className="link">
                        {u.name}
                      </Link>
                    </span>
                  ))}
                </p>
              ) : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Hands-on labs" />
            <CardBody>
              {d.labs.length === 0 ? (
                <p className="text-[13px] text-fg-muted">
                  No labs are linked to this skill. <Link href="/labs/new" className="link">Create one</Link>.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {d.labs.map((l) => (
                    <li key={l.id} className="flex items-center justify-between gap-2">
                      <Link href={`/labs/${l.slug}`} className="min-w-0 text-[13px] text-fg hover:text-accent">
                        {l.title}
                        <span className="block text-[11.5px] text-fg-faint">{l.estMinutes} min</span>
                      </Link>
                      <span className="flex shrink-0 items-center gap-1">
                        <DifficultyBadge difficulty={l.difficulty} />
                        {l.completed ? <Badge tone="ok">Done ×{l.completed}</Badge> : l.inProgress ? <Badge tone="accent">In progress</Badge> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Skill quiz" description={`${d.questionCount} linked ${d.questionCount === 1 ? "question" : "questions"} · pass mark 80%`} />
            <CardBody>
              {d.quizzes.filter((q) => q.finishedAt).length === 0 ? (
                <p className="text-[13px] text-fg-muted">No quiz taken yet.</p>
              ) : (
                <ul className="space-y-1.5">
                  {d.quizzes
                    .filter((q) => q.finishedAt)
                    .map((q) => (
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
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Resources" description="Starter links to official documentation. Reading them does not change the skill's status." />
            <CardBody>
              <ul className="space-y-2.5">
                {d.resources.map((r) => (
                  <li key={r.id} className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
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
                    </div>
                    <ActionButton action={deleteResourceAction} fields={{ id: r.id }} variant="ghost" className="h-5 px-1" ariaLabel={`Remove resource ${r.title}`}>
                      <X size={12} />
                    </ActionButton>
                  </li>
                ))}
              </ul>
              <details className="mt-3">
                <summary className="cursor-pointer text-[12.5px] text-accent">Add a resource</summary>
                <ActionForm action={addResourceAction} resetOnSuccess className="mt-2 space-y-2">
                  <input type="hidden" name="skillId" value={skill.id} />
                  <Input name="title" required placeholder="Title" aria-label="Resource title" />
                  <Input name="url" type="url" placeholder="https://…" aria-label="Resource link" />
                  <div className="flex gap-2">
                    <Select name="kind" aria-label="Resource type">
                      {RESOURCE_KINDS.map((k) => (
                        <option key={k} value={k}>
                          {titleCase(k)}
                        </option>
                      ))}
                    </Select>
                    <Button type="submit">Add</Button>
                  </div>
                </ActionForm>
              </details>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Evidence" description="Proof for this skill: a repository, a write-up, a screenshot." />
            <CardBody className="space-y-3">
              <EvidenceList items={d.evidence} />
              <EvidenceForm owner={{ skillId: skill.id }} compact />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Self-rating and details" description="Your own estimate. It is shown for reference and never counts as proof." />
            <CardBody className="space-y-4">
              <ActionForm action={setSelfRatingAction} className="flex items-center gap-2">
                <input type="hidden" name="skillId" value={skill.id} />
                <span className="text-[12.5px] text-fg-muted">Proficiency</span>
                <AutoSubmitSelect name="rating" defaultValue={skill.selfRating} aria-label="Self-rated proficiency">
                  {["0 · none", "1 · aware", "2 · can follow a guide", "3 · can do unaided", "4 · can debug it", "5 · can teach it"].map((label, i) => (
                    <option key={i} value={i}>
                      {label}
                    </option>
                  ))}
                </AutoSubmitSelect>
              </ActionForm>
              <details>
                <summary className="cursor-pointer text-[12.5px] text-accent">Edit skill details</summary>
                <ActionForm action={updateSkillAction} className="mt-2 space-y-2">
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
              </details>
              {skill.isCustom ? (
                <ActionButton action={deleteSkillAction} fields={{ skillId: skill.id }} variant="danger" confirm={`Delete “${skill.name}” and its criteria, notes and resources? This cannot be undone.`}>
                  Delete this skill
                </ActionButton>
              ) : null}
            </CardBody>
          </Card>
        </aside>
      </div>
    </>
  );
}
