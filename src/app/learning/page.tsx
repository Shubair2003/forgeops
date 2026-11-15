import { Lock, RefreshCw } from "lucide-react";
import Link from "next/link";
import { SkillStatusBadge } from "@/components/common";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, Button, Card, CardBody, CardHeader, Field, Input, PageHeader, ProgressBar, ScoreTile, Select, Textarea } from "@/components/ui/primitives";
import { SKILL_LEVELS } from "@/db/schema";
import { titleCase } from "@/lib/utils";
import { createCategoryAction, createRoadmapAction, createSkillAction, setFocusAreaAction } from "@/server/actions/learning";
import { learningStats, listRoadmap, listRoadmaps } from "@/server/services/learning";
import { getProfile } from "@/server/services/profile";

export const metadata = { title: "Learning" };

export default async function LearningPage({ searchParams }: { searchParams: Promise<{ roadmap?: string }> }) {
  const sp = await searchParams;
  const roadmaps = listRoadmaps();
  const selected = roadmaps.find((r) => String(r.id) === sp.roadmap) ?? roadmaps[0];
  const areas = listRoadmap(selected?.id);
  const stats = learningStats();
  const profile = getProfile();
  const inProgress = stats.byStatus.learning + stats.byStatus.practising + stats.byStatus.assessment_pending;

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Command Centre", href: "/" }, { label: "Learning" }]}
        title="Learning roadmap"
        description={selected?.description}
        context={selected ? selected.name : undefined}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ScoreTile label="Competent" value={stats.byStatus.competent} max={stats.total} display={stats.byStatus.competent} caption={`of ${stats.total} skills, each through the competency gate`} tone="ok" />
        <ScoreTile label="In progress" value={inProgress} max={stats.total} display={inProgress} caption="Learning, practising or awaiting assessment" tone="accent" />
        <ScoreTile label="Needs revision" value={stats.byStatus.needs_revision} max={stats.total} display={stats.byStatus.needs_revision} caption="Withdrawn after a failed quiz or review" tone={stats.byStatus.needs_revision ? "warn" : "neutral"} />
        <ScoreTile label="Not started" value={stats.byStatus.not_started} max={stats.total} display={stats.byStatus.not_started} caption="Still ahead on the roadmap" tone="neutral" />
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

      <div className="space-y-5">
        {areas.map((area, i) => (
          <Card key={area.id} id={area.slug}>
            <CardHeader
              title={
                <span className="flex items-center gap-2">
                  <span className="num text-fg-faint">{String(i + 1).padStart(2, "0")}</span>
                  {area.name}
                  {profile.focusCategoryId === area.id ? <Badge tone="accent">Current focus</Badge> : null}
                </span>
              }
              description={area.description}
              actions={
                profile.focusCategoryId === area.id ? null : (
                  <ActionForm action={setFocusAreaAction}>
                    <input type="hidden" name="categoryId" value={area.id} />
                    <Button type="submit" size="sm" variant="ghost">
                      Set as focus
                    </Button>
                  </ActionForm>
                )
              }
            />
            <CardBody>
              <ProgressBar value={area.competent} max={area.total} label={`${area.started} of ${area.total} started`} tone="ok" className="mb-3" />
              {area.skills.length === 0 ? (
                <p className="text-[13px] text-fg-muted">No skills in this area yet. Add one below.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {area.skills.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                      <Link href={`/learning/${s.slug}`} className="min-w-0 flex-1 basis-64 text-[13.5px] font-medium text-fg hover:text-accent">
                        {s.name}
                        <span className="mt-0.5 block text-[12px] font-normal text-fg-muted">{s.description}</span>
                      </Link>
                      <div className="flex flex-wrap items-center gap-2">
                        {!s.ready && s.status === "not_started" ? (
                          <Badge tone="neutral" title={`Start after: ${s.prereqs.filter((p) => !p.met).map((p) => p.name).join(", ")}`}>
                            <Lock size={10} /> Prerequisites
                          </Badge>
                        ) : null}
                        {s.reviewDue ? (
                          <Badge tone="warn">
                            <RefreshCw size={10} /> Revision due
                          </Badge>
                        ) : null}
                        <span className="num text-[12px] text-fg-faint" title="Completion criteria met">
                          {s.criteriaDone}/{s.criteriaTotal}
                        </span>
                        <Badge>{titleCase(s.level)}</Badge>
                        <SkillStatusBadge status={s.status} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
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
    </>
  );
}
