import { Activity, Award, BarChart3, CalendarCheck, FlaskConical, GraduationCap, Hammer, LayoutDashboard, MessagesSquare, Target } from "lucide-react";
import Link from "next/link";
import { BarChartSimple, TrendChart } from "@/components/charts";
import { ActivityFeed, SkillStatusBadge } from "@/components/common";
import { PlanList, PriorityList, WeeklyObjectives } from "@/components/plan";
import { ActionButton } from "@/components/ui/action-form";
import { Badge, Card, CardBody, CardHeader, EmptyState, LinkButton, PageHeader, ProgressBar, ScoreTile, Tabs } from "@/components/ui/primitives";
import { SKILL_STATUSES } from "@/db/schema";
import { formatDate, relativeDay, today } from "@/lib/dates";
import { CERT_STATUS_LABEL, CERT_STATUS_TONE, PROJECT_STATUS_LABEL, PROJECT_STATUS_TONE, SKILL_STATUS_LABEL } from "@/lib/labels";
import { pct } from "@/lib/utils";
import { carryOverAction } from "@/server/actions/plan";
import { recentActivity } from "@/server/services/activity";
import { getDashboard } from "@/server/services/dashboard";
import { isSetupDone } from "@/server/services/setup";

const TILE_ICON = { skills: <GraduationCap size={18} />, labs: <FlaskConical size={18} />, projects: <Hammer size={18} />, interview: <MessagesSquare size={18} /> } as const;

export default async function CommandCentre({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const tab = (await searchParams).tab ?? "overview";
  const d = getDashboard();
  const now = today();
  const planned = new Set(d.plan.map((p) => p.refKey).filter(Boolean));
  const studyPct = pct(d.week.studyMinutes, d.week.targetMinutes);
  const trend = d.history.map((h) => ({ ...h, day: formatDate(h.date).replace(/ \d{4}$/, "") }));

  return (
    <>
      <PageHeader
        title="Command Centre"
        description="Where you stand, measured from completed work, and what to do next."
        context={`${d.profile.targetRole || "Target role not set"} · ${d.profile.primaryCloud}-first${d.profile.name ? ` · ${d.profile.name}` : ""}`}
        actions={
          <>
            <LinkButton href="/?tab=today">
              <CalendarCheck size={14} /> Plan today
            </LinkButton>
            {d.readiness.due > 0 ? (
              <LinkButton href="/interview/start?mode=review" variant="primary">
                Review {d.readiness.due} due
              </LinkButton>
            ) : (
              <LinkButton href="/interview" variant="primary">
                Practise questions
              </LinkButton>
            )}
          </>
        }
      />

      {isSetupDone() ? null : (
        <Card className="mb-6 border-accent/40 bg-accent-soft/40" data-testid="welcome-card">
          <CardBody className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-fg">Welcome to ForgeOps</p>
              <p className="mt-1 max-w-2xl text-[13px] text-fg-muted">Tell ForgeOps where you are starting from: your target role, any certifications you have passed and how much time you have. It takes about a minute, and nothing is assumed until you do.</p>
            </div>
            <LinkButton href="/setup" variant="primary">
              Set up ForgeOps
            </LinkButton>
          </CardBody>
        </Card>
      )}

      <Tabs
        current={tab}
        tabs={[
          { key: "overview", label: "Overview", href: "/", icon: <LayoutDashboard size={15} /> },
          { key: "today", label: "Today", href: "/?tab=today", icon: <CalendarCheck size={15} />, count: d.plan.filter((p) => !p.done).length || undefined },
          { key: "analytics", label: "Analytics", href: "/?tab=analytics", icon: <BarChart3 size={15} /> },
          { key: "activity", label: "Activity", href: "/?tab=activity", icon: <Activity size={15} /> },
        ]}
      />

      {tab === "overview" ? (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <ScoreTile icon={<Target size={18} />} label="Overall readiness" value={d.progress.overall} max={100} caption="Average of the four measures" title="The plain average of the four measures to the right. Each is counted from completed, checkable work." />
            {d.progress.components.map((c) => (
              <ScoreTile key={c.key} icon={TILE_ICON[c.key as keyof typeof TILE_ICON]} label={c.label} value={c.value} max={c.max} href={c.href} caption={`${c.value} of ${c.max} ${c.unit}`} title={c.how} />
            ))}
          </div>

          <div className="grid gap-6 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader title="Progress over time" description="Measured readiness on each day you opened ForgeOps" figure={d.history.length} figureLabel={d.history.length === 1 ? "day tracked" : "days tracked"} />
              <CardBody>
                {d.history.length < 2 ? (
                  <div className="flex h-[260px] flex-col items-center justify-center rounded-lg border border-dashed border-border text-center">
                    <p className="text-[13px] font-medium text-fg">The trend starts today</p>
                    <p className="mt-1 max-w-sm text-[12.5px] text-fg-muted">One point is recorded per day from your real progress. Come back tomorrow and a line will start to form. Nothing here is estimated.</p>
                  </div>
                ) : (
                  <TrendChart
                    data={trend}
                    xKey="day"
                    series={[
                      { key: "skills", label: "Skills", color: "var(--series-1)" },
                      { key: "labs", label: "Labs", color: "var(--series-2)" },
                      { key: "projects", label: "Projects", color: "var(--series-3)" },
                      { key: "interview", label: "Interview", color: "var(--series-4)" },
                    ]}
                  />
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Today's priorities" description="Chosen from open work, with the reason for each" actions={<Link href="/?tab=today" className="text-[12px] text-accent hover:underline">All</Link>} />
              <CardBody>
                <PriorityList priorities={d.priorities.slice(0, 5)} date={now} planned={planned} />
              </CardBody>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
            <Card>
              <CardHeader title="Current learning path" description={d.focus ? d.focus.name : "No area in progress"} actions={<Link href="/learning" className="text-[12px] text-accent hover:underline">Roadmap</Link>} />
              <CardBody>
                {d.focus ? (
                  <>
                    <ProgressBar value={d.focus.competent} max={d.focus.total} label="Skills competent in this area" tone="ok" className="mb-4" />
                    <ul className="space-y-2">
                      {d.focus.skills.map((s) => (
                        <li key={s.id} className="flex items-center justify-between gap-2">
                          <Link href={`/learning/${s.slug}`} className="min-w-0 truncate text-[13px] text-fg hover:text-accent">
                            {s.name}
                          </Link>
                          <SkillStatusBadge status={s.status} />
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="text-[13px] text-fg-muted">Every skill is competent. Add a new roadmap area to keep growing.</p>
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Weekly objectives" description={`Week of ${formatDate(d.week.weekStart)}`} />
              <CardBody>
                <ProgressBar value={d.week.studyMinutes} max={d.week.targetMinutes} label={`Study time logged (target ${Math.round(d.week.targetMinutes / 60)} h)`} tone={studyPct >= 100 ? "ok" : "accent"} showCount={false} className="mb-1" />
                <p className="mb-4 text-[12px] text-fg-muted">
                  <span className="num text-fg">{d.week.studyMinutes}</span> of {d.week.targetMinutes} min · {d.week.labsDone} labs · {d.week.questionsAnswered} answers · {d.week.applicationsSent} applications
                </p>
                <WeeklyObjectives items={d.weekly} week={d.week.weekStart} />
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Upcoming deadlines" description="Next 30 days, including anything overdue" />
              <CardBody>
                {d.deadlines.length === 0 ? (
                  <p className="text-[13px] text-fg-muted">No dated items. Add an exam date, a project target or a follow-up date and it will appear here.</p>
                ) : (
                  <ul className="space-y-2.5">
                    {d.deadlines.slice(0, 7).map((x, i) => (
                      <li key={i} className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <Link href={x.href} className="block truncate text-[13px] text-fg hover:text-accent">
                            {x.title}
                          </Link>
                          <span className="text-[11.5px] text-fg-faint">{x.kind}</span>
                        </div>
                        <Badge tone={x.date < now ? "danger" : x.date === now ? "warn" : "neutral"}>{x.date < now ? `Overdue · ${formatDate(x.date)}` : relativeDay(x.date, now)}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
            <Card>
              <CardHeader title="Portfolio projects" description="Quality score counts verified checklist rows only" actions={<Link href="/projects" className="text-[12px] text-accent hover:underline">All</Link>} />
              <CardBody className="space-y-4">
                {d.projects
                  .filter((p) => p.kind === "flagship" || p.status === "active")
                  .map((p) => (
                    <div key={p.id}>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <Link href={`/projects/${p.slug}`} className="min-w-0 truncate text-[13px] font-medium text-fg hover:text-accent">
                          {p.title}
                        </Link>
                        <Badge tone={PROJECT_STATUS_TONE[p.status]}>{PROJECT_STATUS_LABEL[p.status]}</Badge>
                      </div>
                      <ProgressBar value={p.score.earned} max={p.score.possible} label={`Score ${p.score.score}% · milestones ${p.milestonesDone}/${p.milestonesTotal}`} tone="info" />
                    </div>
                  ))}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Certifications" actions={<Link href="/certifications" className="text-[12px] text-accent hover:underline">All</Link>} />
              <CardBody className="space-y-4">
                {d.certifications.map((c) => (
                  <div key={c.id}>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <Link href={`/certifications/${c.code.toLowerCase()}`} className="flex min-w-0 items-center gap-2 text-[13px] font-medium text-fg hover:text-accent">
                        <Award size={14} className="shrink-0 text-fg-faint" />
                        <span className="truncate">
                          {c.code} · {c.name}
                        </span>
                      </Link>
                      <Badge tone={CERT_STATUS_TONE[c.status]}>{CERT_STATUS_LABEL[c.status]}</Badge>
                    </div>
                    {c.status === "passed" ? (
                      <p className="text-[12px] text-fg-muted">{c.passedDate ? `Passed ${formatDate(c.passedDate)}` : "Passed. Add the date in the certification page."}</p>
                    ) : c.skillsTotal ? (
                      <ProgressBar value={c.skillsCompetent} max={c.skillsTotal} label={`Mapped skills competent${c.examDate ? ` · exam ${formatDate(c.examDate)}` : ""}`} tone="ok" />
                    ) : (
                      <p className="text-[12px] text-fg-muted">No domains mapped yet.</p>
                    )}
                  </div>
                ))}
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Job applications" actions={<Link href="/career/applications" className="text-[12px] text-accent hover:underline">Tracker</Link>} />
              <CardBody>
                {d.applications.total === 0 ? (
                  <p className="text-[13px] text-fg-muted">
                    No applications tracked yet. <Link href="/career/applications" className="link">Add one or import a CSV</Link>.
                  </p>
                ) : (
                  <>
                    <dl className="grid grid-cols-3 gap-3 text-center">
                      {[
                        ["Sent", d.applications.sent],
                        ["Responses", d.applications.responded],
                        ["Interviews", d.applications.interviews],
                        ["Active", d.applications.active],
                        ["Offers", d.applications.offers],
                        ["This week", d.applications.sentThisWeek],
                      ].map(([label, value]) => (
                        <div key={label} className="rounded-lg bg-surface-2 px-2 py-2.5">
                          <dd className="num text-[18px] font-semibold text-fg">{value}</dd>
                          <dt className="text-[11px] text-fg-faint">{label}</dt>
                        </div>
                      ))}
                    </dl>
                    <p className="mt-3 text-[12px] text-fg-muted">
                      Response rate {pct(d.applications.responded, d.applications.sent)}% ({d.applications.responded} of {d.applications.sent} sent).
                      {d.applications.followUps.length ? ` ${d.applications.followUps.length} follow-up${d.applications.followUps.length === 1 ? "" : "s"} due.` : ""}
                    </p>
                  </>
                )}
              </CardBody>
            </Card>
          </div>
        </div>
      ) : null}

      {tab === "today" ? (
        <div className="grid gap-6 xl:grid-cols-2">
          <Card>
            <CardHeader title={`Plan for ${formatDate(now)}`} description={`${d.plan.filter((p) => p.done).length} of ${d.plan.length} done`} actions={<ActionButton action={carryOverAction} variant="ghost">Carry over unfinished</ActionButton>} />
            <CardBody>
              <PlanList items={d.plan} date={now} />
              <p className="mt-4 text-[12px] text-fg-faint">
                Plan other days and review past days in the <Link href="/plan" className="link">Planner</Link>.
              </p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Suggested priorities" description="Ranked by urgency. Each one points at real open work." figure={d.priorities.length} figureLabel="open" />
            <CardBody>
              <PriorityList priorities={d.priorities.slice(0, 12)} date={now} planned={planned} />
            </CardBody>
          </Card>
          <Card className="xl:col-span-2">
            <CardHeader title="Weekly objectives" description={`Week of ${formatDate(d.week.weekStart)} · ${d.week.studyMinutes} of ${d.week.targetMinutes} study minutes logged`} />
            <CardBody>
              <WeeklyObjectives items={d.weekly} week={d.week.weekStart} />
            </CardBody>
          </Card>
        </div>
      ) : null}

      {tab === "analytics" ? (
        <div className="grid gap-6 xl:grid-cols-2">
          <Card>
            <CardHeader title="Study time per week" description="Minutes logged by completed labs and assessments" figure={d.week.studyMinutes} figureLabel="min this week" />
            <CardBody>
              <BarChartSimple data={d.weeklyActivity.map((w) => ({ week: formatDate(w.week).replace(/ \d{4}$/, ""), minutes: w.minutes }))} xKey="week" yKey="minutes" label="Minutes" unit=" min" />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Applications sent per week" description="By date applied" figure={d.applications.sent} figureLabel="sent in total" />
            <CardBody>
              <BarChartSimple data={d.applications.perWeek.map((w) => ({ week: formatDate(w.week).replace(/ \d{4}$/, ""), sent: w.sent }))} xKey="week" yKey="sent" label="Applications" color="var(--series-2)" />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Skills by status" description={`${d.learning.total} skills on the roadmap`} />
            <CardBody className="space-y-3">
              {SKILL_STATUSES.map((s) => (
                <ProgressBar key={s} value={d.learning.byStatus[s]} max={d.learning.total} label={SKILL_STATUS_LABEL[s]} tone={s === "competent" ? "ok" : s === "needs_revision" ? "warn" : "info"} />
              ))}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Interview readiness by category" description="Questions answered correctly the last time they were asked" figure={`${d.readiness.correct}/${d.readiness.total}`} figureLabel="correct" />
            <CardBody className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {d.readiness.categories.map((c) => (
                <ProgressBar key={c.category} value={c.correct} max={c.total} label={c.label} tone="accent" />
              ))}
            </CardBody>
          </Card>
          <Card className="xl:col-span-2">
            <CardHeader title="Weak areas" description="Flagged below 60% on recent answers, or from a low lab self-rating. Cleared at 75%." />
            <CardBody>
              {d.weak.length === 0 ? (
                <p className="text-[13px] text-fg-muted">No weak areas detected. They appear once you have answered a few questions in a category.</p>
              ) : (
                <ul className="grid gap-3 md:grid-cols-2">
                  {d.weak.map((w) => (
                    <li key={w.id} className="rounded-lg bg-surface-2 px-3 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-medium text-fg">{w.scope === "skill" ? w.skillName : d.readiness.categories.find((c) => c.category === w.category)?.label ?? w.category}</span>
                        <Badge tone="danger">{Math.round(w.accuracy * 100)}%</Badge>
                      </div>
                      <p className="mt-0.5 text-[12px] text-fg-muted">{w.reason}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      ) : null}

      {tab === "activity" ? (
        <Card>
          <CardHeader title="Recent activity" description="A record of work actually completed" />
          <CardBody>
            <ActivityFeed items={recentActivity(60)} empty="No activity yet. Complete a lab, answer some questions or tick a completion criterion and it will show up here." />
          </CardBody>
        </Card>
      ) : null}

      {!["overview", "today", "analytics", "activity"].includes(tab) ? <EmptyState title="Unknown tab" action={<LinkButton href="/">Back to overview</LinkButton>} /> : null}
    </>
  );
}
