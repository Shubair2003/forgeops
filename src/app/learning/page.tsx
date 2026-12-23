import { ArrowRight, Check, ChevronRight, Lock, RefreshCw } from "lucide-react";
import Link from "next/link";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, Button, Card, CardBody, CardHeader, Field, Input, LinkButton, PageHeader, ProgressBar, Select, Textarea } from "@/components/ui/primitives";
import { SKILL_LEVELS } from "@/db/schema";
import { SKILL_STATUS_LABEL } from "@/lib/labels";
import { titleCase } from "@/lib/utils";
import { createCategoryAction, createRoadmapAction, createSkillAction, setFocusAreaAction } from "@/server/actions/learning";
import { learningStats, listRoadmap, listRoadmaps, nextUp, type RoadmapSkill, skillStep, type SkillStep } from "@/server/services/learning";
import { getProfile } from "@/server/services/profile";

export const metadata = { title: "Learning" };

const STEPS: { key: Exclude<SkillStep, "done">; label: string }[] = [
  { key: "learn", label: "Learn" },
  { key: "practise", label: "Practise" },
  { key: "prove", label: "Prove" },
];
const STEP_INDEX: Record<SkillStep, number> = { learn: 0, practise: 1, prove: 2, done: 3 };

/** Three small segments: how far through learn → practise → prove a skill is. */
function StepDots({ skill }: { skill: RoadmapSkill }) {
  const reached = skill.status === "not_started" ? -1 : STEP_INDEX[skillStep(skill.status)];
  return (
    <span className="flex shrink-0 gap-0.5" aria-hidden>
      {STEPS.map((s, i) => (
        <span key={s.key} className={`h-1.5 w-4 rounded-full ${reached > i || reached === 3 ? "bg-ok" : reached === i ? "bg-accent" : "bg-surface-3"}`} />
      ))}
    </span>
  );
}

function SkillState({ skill, isNext }: { skill: RoadmapSkill; isNext: boolean }) {
  if (skill.reviewDue)
    return (
      <Badge tone="warn">
        <RefreshCw size={10} /> Revision due
      </Badge>
    );
  if (skill.status === "competent")
    return (
      <Badge tone="ok">
        <Check size={10} /> Competent
      </Badge>
    );
  if (skill.status === "not_started" && !skill.ready)
    return (
      <span className="flex items-center gap-1 text-[12px] text-fg-faint" title={`Start after: ${skill.prereqs.filter((p) => !p.met).map((p) => p.name).join(", ")}`}>
        <Lock size={11} /> After {skill.prereqs.find((p) => !p.met)?.name}
      </span>
    );
  if (skill.status === "not_started") return isNext ? <Badge tone="accent">Start here</Badge> : <span className="text-[12px] text-fg-faint">Not started</span>;
  return <Badge tone={skill.status === "needs_revision" ? "danger" : "accent"}>{SKILL_STATUS_LABEL[skill.status]}</Badge>;
}

export default async function LearningPage({ searchParams }: { searchParams: Promise<{ roadmap?: string }> }) {
  const sp = await searchParams;
  const roadmaps = listRoadmaps();
  const selected = roadmaps.find((r) => String(r.id) === sp.roadmap) ?? roadmaps[0];
  const areas = listRoadmap(selected?.id);
  const stats = learningStats();
  const profile = getProfile();
  const next = nextUp(areas, profile.focusCategoryId);
  const due = areas.flatMap((a) => a.skills).filter((s) => s.reviewDue);
  const underWay = stats.byStatus.learning + stats.byStatus.practising + stats.byStatus.assessment_pending + stats.byStatus.needs_revision;

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Command Centre", href: "/" }, { label: "Learning" }]}
        title="Learning"
        description="Work through the roadmap one skill at a time. Every skill has the same three steps: learn it, practise it hands-on, then prove it with a short checklist and quiz."
        context={selected?.name}
      />

      <div className="mb-6 grid gap-5 lg:grid-cols-3">
        <Card className="border-accent/40 lg:col-span-2" data-testid="up-next">
          <CardBody>
            {next ? (
              <>
                <p className="text-[12px] font-medium uppercase tracking-wide text-accent">{next.kind === "continue" ? "Continue where you left off" : stats.byStatus.competent === 0 && underWay === 0 ? "Start here" : "Up next"}</p>
                <h2 className="mt-1.5 text-[20px] font-semibold leading-tight text-fg">{next.skill.name}</h2>
                <p className="mt-1 text-[13.5px] text-fg-muted">{next.skill.description}</p>
                <p className="mt-1 text-[12px] text-fg-faint">
                  {next.area.name} · {titleCase(next.skill.level)}
                  {next.skill.labCount ? ` · ${next.skill.labCount} hands-on ${next.skill.labCount === 1 ? "lab" : "labs"}` : ""}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-4">
                  <LinkButton href={`/learning/${next.skill.slug}`} variant="primary">
                    {next.kind === "continue" ? "Continue" : "Start this skill"} <ArrowRight size={14} />
                  </LinkButton>
                  <span className="flex items-center gap-2 text-[12px] text-fg-muted">
                    {STEPS.map((s, i) => {
                      const at = next.skill.status === "not_started" ? 0 : STEP_INDEX[skillStep(next.skill.status)];
                      return (
                        <span key={s.key} className="flex items-center gap-2">
                          {i ? <ChevronRight size={12} className="text-fg-faint" /> : null}
                          <span className={at === i ? "font-medium text-fg" : at > i ? "text-ok" : ""}>
                            {i + 1}. {s.label}
                          </span>
                        </span>
                      );
                    })}
                  </span>
                </div>
              </>
            ) : (
              <>
                <h2 className="text-[18px] font-semibold text-fg">{stats.total && stats.byStatus.competent === stats.total ? "Every skill on the roadmap is competent" : "Nothing is ready to start"}</h2>
                <p className="mt-1 text-[13px] text-fg-muted">{stats.total && stats.byStatus.competent === stats.total ? "Keep up the revision reminders, or add a new area below." : "Each remaining skill is waiting on a prerequisite. Open an area below to see which."}</p>
              </>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardBody>
            <p className="text-[13px] font-medium text-fg">Your progress</p>
            <ProgressBar value={stats.byStatus.competent} max={stats.total} label={`${stats.byStatus.competent} of ${stats.total} skills competent`} tone="ok" className="mt-3" />
            <dl className="mt-3 grid grid-cols-2 gap-2 text-[12.5px]">
              <div>
                <dt className="text-fg-faint">Under way</dt>
                <dd className="num text-fg">{underWay}</dd>
              </div>
              <div>
                <dt className="text-fg-faint">Not started</dt>
                <dd className="num text-fg">{stats.byStatus.not_started}</dd>
              </div>
            </dl>
            {due.length ? (
              <div className="mt-3 border-t border-border pt-3">
                <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-warn">
                  <RefreshCw size={12} /> Revision due
                </p>
                <ul className="mt-1 space-y-0.5">
                  {due.slice(0, 4).map((s) => (
                    <li key={s.id}>
                      <Link href={`/learning/${s.slug}`} className="link text-[12.5px]">
                        {s.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </CardBody>
        </Card>
      </div>

      {roadmaps.length > 1 ? (
        <div className="mb-5 flex flex-wrap gap-2">
          {roadmaps.map((r) => (
            <Link key={r.id} href={`/learning?roadmap=${r.id}`} className={`rounded-full border px-3 py-1 text-[12.5px] ${r.id === selected?.id ? "border-accent bg-accent-soft text-fg" : "border-border text-fg-muted hover:text-fg"}`}>
              {r.name}
            </Link>
          ))}
        </div>
      ) : null}

      <h2 className="mb-3 text-[15px] font-semibold text-fg">The roadmap</h2>
      <div className="space-y-3">
        {areas.map((area, i) => {
          const open = area.id === next?.area.id || area.skills.some((s) => s.status !== "not_started" && s.status !== "competent") || area.skills.some((s) => s.reviewDue);
          const complete = area.total > 0 && area.competent === area.total;
          const isFocus = profile.focusCategoryId === area.id;
          return (
            <details key={area.id} id={area.slug} open={open} className="group rounded-xl border border-border bg-surface">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <ChevronRight size={15} className="shrink-0 text-fg-faint transition-transform group-open:rotate-90" />
                <span className="num text-[12px] text-fg-faint">{String(i + 1).padStart(2, "0")}</span>
                <span className="min-w-0 flex-1 basis-40">
                  <span className="text-[14px] font-medium text-fg">{area.name}</span>
                  {isFocus ? (
                    <Badge tone="accent" className="ml-2">
                      Focus
                    </Badge>
                  ) : null}
                  <span className="block text-[12px] text-fg-muted">{area.description}</span>
                </span>
                <span className="flex items-center gap-2 text-[12px] text-fg-muted">
                  {complete ? (
                    <Badge tone="ok">
                      <Check size={10} /> Complete
                    </Badge>
                  ) : (
                    <span className="num">
                      {area.competent}/{area.total} competent
                    </span>
                  )}
                </span>
              </summary>
              <div className="border-t border-border px-4 pb-3">
                {area.skills.length === 0 ? (
                  <p className="py-3 text-[13px] text-fg-muted">No skills in this area yet. Add one under “Customise the roadmap”.</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {area.skills.map((s) => {
                      const locked = s.status === "not_started" && !s.ready;
                      const isNext = next?.skill.id === s.id;
                      return (
                        <li key={s.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 ${isNext ? "-mx-2 rounded-lg bg-accent-soft/40 px-2" : ""}`}>
                          <StepDots skill={s} />
                          <Link href={`/learning/${s.slug}`} className={`min-w-0 flex-1 basis-64 text-[13.5px] font-medium hover:text-accent ${locked ? "text-fg-muted" : "text-fg"}`}>
                            {s.name}
                            <span className="mt-0.5 block text-[12px] font-normal text-fg-muted">{s.description}</span>
                          </Link>
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge>{titleCase(s.level)}</Badge>
                            <SkillState skill={s} isNext={isNext} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {isFocus || complete ? null : (
                  <ActionForm action={setFocusAreaAction} className="mt-2 flex items-center gap-2 text-[12px] text-fg-faint">
                    <input type="hidden" name="categoryId" value={area.id} />
                    <Button type="submit" size="sm" variant="ghost">
                      Focus on this area
                    </Button>
                    <span>Up next and your daily priorities will suggest skills from here first.</span>
                  </ActionForm>
                )}
              </div>
            </details>
          );
        })}
      </div>

      <details className="mt-8 rounded-xl border border-border bg-surface" data-testid="customise-roadmap">
        <summary className="cursor-pointer px-4 py-3 text-[13.5px] font-medium text-fg">Customise the roadmap: add a skill, an area or a roadmap</summary>
        <div className="grid gap-5 border-t border-border p-4 lg:grid-cols-2">
          <Card>
            <CardHeader title="Add a skill" description="Every skill needs at least one completion criterion you can check off." />
            <CardBody>
              <ActionForm action={createSkillAction} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Area">
                    <Select name="categoryId" required>
                      {areas.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Level">
                    <Select name="level" defaultValue="beginner">
                      {SKILL_LEVELS.map((l) => (
                        <option key={l} value={l}>
                          {titleCase(l)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <Field label="Skill name">
                  <Input name="name" required minLength={3} placeholder="For example: Ansible playbooks" />
                </Field>
                <Field label="Description">
                  <Input name="description" placeholder="One line on what this covers" />
                </Field>
                <Field label="Learning objectives" hint="one per line">
                  <Textarea name="objectives" rows={2} />
                </Field>
                <Field label="Completion criteria" hint="one per line, each something observable">
                  <Textarea name="criteria" rows={3} required placeholder={"Write a playbook that configures nginx idempotently\nExplain handlers and when they run"} />
                </Field>
                <Button type="submit" variant="primary">
                  Add skill
                </Button>
              </ActionForm>
            </CardBody>
          </Card>

          <div className="space-y-5">
            <Card>
              <CardHeader title="Add a roadmap area" description="A new stage on this roadmap, such as Ansible or GCP." />
              <CardBody>
                <ActionForm action={createCategoryAction} resetOnSuccess className="space-y-3">
                  <input type="hidden" name="roadmapId" value={selected?.id ?? ""} />
                  <Field label="Area name">
                    <Input name="name" required minLength={2} />
                  </Field>
                  <Field label="Description">
                    <Input name="description" />
                  </Field>
                  <Button type="submit">Add area</Button>
                </ActionForm>
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Create another roadmap" description="For a separate track, for example a certification or a second cloud." />
              <CardBody>
                <ActionForm action={createRoadmapAction} className="space-y-3">
                  <Field label="Roadmap name">
                    <Input name="name" required minLength={3} />
                  </Field>
                  <Field label="Description">
                    <Input name="description" />
                  </Field>
                  <Button type="submit">Create roadmap</Button>
                </ActionForm>
              </CardBody>
            </Card>
          </div>
        </div>
      </details>
    </>
  );
}
