import { Activity, ArrowRight, Award, BarChart3, CalendarCheck, FlaskConical, GraduationCap, Hammer, LayoutDashboard, MessagesSquare, Send, Target, Wrench } from "lucide-react";
import Link from "next/link";
import { BarChartSimple, TrendChart } from "@/components/charts";
import { ActivityFeed, SkillStatusBadge } from "@/components/common";
import { PlanList, PriorityList, WeeklyObjectives } from "@/components/plan";
import { ActionButton } from "@/components/ui/action-form";
import { Badge, Card, CardBody, CardHeader, EmptyState, LinkButton, PageHeader, ProgressBar, ScoreTile, Tabs } from "@/components/ui/primitives";
import { SKILL_STATUSES } from "@/db/schema";
import { addDays, formatDate, isValidDate, relativeDay, today } from "@/lib/dates";
import { CERT_STATUS_LABEL, CERT_STATUS_TONE, PROJECT_STATUS_LABEL, PROJECT_STATUS_TONE, SKILL_STATUS_LABEL } from "@/lib/labels";
import { pct } from "@/lib/utils";
import { carryOverAction } from "@/server/actions/plan";
import { recentActivity } from "@/server/services/activity";
import { getDashboard } from "@/server/services/dashboard";
import { nextUp } from "@/server/services/learning";
import { getPlan, planHistory } from "@/server/services/plan";
import { isSetupDone } from "@/server/services/setup";

const TILE_ICON = { skills: <GraduationCap size={18} />, labs: <FlaskConical size={18} />, projects: <Hammer size={18} />, interview: <MessagesSquare size={18} /> } as const;

export default async function Home({ searchParams }: { searchParams: Promise<{ tab?: string; date?: string }> }) {
  const sp = await searchParams;
  const tab = sp.tab ?? "overview";
  const d = getDashboard();
  const now = today();
  // The Today tab is also the day planner: ?date= shows another day.
  const day = tab === "today" && isValidDate(sp.date) ? sp.date : now;
  const dayPlan = day === now ? d.plan : getPlan(day);
  const planned = new Set(dayPlan.map((p) => p.refKey).filter(Boolean));
  const studyPct = pct(d.week.studyMinutes, d.week.targetMinutes);
  const trend = d.history.map((h) => ({ ...h, day: formatDate(h.date).replace(/ \d{4}$/, "") }));
  const next = d.priorities[0];
  const nextSkill = nextUp(d.roadmap, d.profile.focusCategoryId);
  const quick = [
    nextSkill ? { href: `/learning/${nextSkill.skill.slug}`, label: `${nextSkill.kind === "continue" ? "Continue" : "Start"}: ${nextSkill.skill.name}`, icon: <GraduationCap size={14} /> } : null,
    d.readiness.due > 0
      ? { href: "/interview/start?mode=review", label: `Review ${d.readiness.due} due ${d.readiness.due === 1 ? "question" : "questions"}`, icon: <MessagesSquare size={14} /> }
      : { href: "/interview/start", label: "Practise interview questions", icon: <MessagesSquare size={14} /> },
    { href: "/labs", label: "Do a hands-on lab", icon: <FlaskConical size={14} /> },
    { href: "/career/applications#add", label: "Add a job application", icon: <Send size={14} /> },
    { href: "/workbench", label: "Check a file", icon: <Wrench size={14} /> },
    { href: "/?tab=today", label: "Plan today", icon: <CalendarCheck size={14} /> },
  ]
    .filter((x) => x !== null)
    .filter((x) => x.href !== next?.href); // no need to repeat the next step

  return (
    <>
      <PageHeader
        title="Home"
        description="What to do next, and where you stand. Everything here is counted from work you've finished."
        context={`${d.profile.targetRole || "Target role not set"} · ${d.profile.primaryCloud}-first${d.profile.name ? ` · ${d.profile.name}` : ""}`}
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
          { key: "today", label: "Today’s plan", href: "/?tab=today", icon: <CalendarCheck size={15} />, count: d.plan.filter((p) => !p.done).length || undefined },
          { key: "analytics", label: "Progress charts", href: "/?tab=analytics", icon: <BarChart3 size={15} /> },
          { key: "activity", label: "Activity", href: "/?tab=activity", icon: <Activity size={15} /> },
        ]}
      />

      {tab === "overview" ? (
        <div className="space-y-6">
          <Card className="border-accent/40" data-testid="next-step">
            <CardBody className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <div className="min-w-0 flex-1 basis-80">
                <p className="text-[12px] font-medium uppercase tracking-wide text-accent">Your next step</p>
                {next ? (
                  <>
                    <h2 className="mt-1 text-[19px] font-semibold leading-snug text-fg">{next.title}</h2>
                    <p className="mt-1 text-[13px] text-fg-muted">
                      {next.reason.replace(/`/g, "")} <span className="text-fg-faint">· about {next.minutes} min</span>
                    </p>
                  </>
                ) : (
                  <h2 className="mt-1 text-[17px] font-semibold text-fg">Nothing urgent. Pick something below.</h2>
                )}
              </div>
              {next ? (
                <LinkButton href={next.href} variant="primary">
                  Start <ArrowRight size={14} />
                </LinkButton>
              ) : null}
            </CardBody>
          </Card>

          <nav aria-label="Quick actions" className="flex flex-wrap gap-2" data-testid="quick-actions">
            {quick.map((q) => (
              <Link key={q.href} href={q.href} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-[13px] text-fg hover:border-accent hover:text-fg">
                <span className="text-accent">{q.icon}</span>
                {q.label}
              </Link>
            ))}
          </nav>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <ScoreTile icon={<Target size={18} />} label="Overall" value={d.progress.overall} max={100} caption="Average of the four measures" title="The plain average of the four measures to the right. Each is counted from completed, checkable work." />
            {d.progress.components.map((c) => (
              <ScoreTile key={c.key} icon={TILE_ICON[c.key as keyof typeof TILE_ICON]} label={c.label} value={c.value} max={c.max} href={c.href} caption={`${c.value} of ${c.max} ${c.unit}`} title={c.how} />
            ))}
          </div>

          <div className="grid gap-6 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader title="After that" description="The next most useful things, each with the reason" actions={<Link href="/?tab=today" className="text-[12px] text-accent hover:underline">Plan your day</Link>} />
              <CardBody>
                <PriorityList priorities={d.priorities.slice(1, 6)} date={now} planned={planned} />
              </CardBody>
            </Card>
            {d.history.length >= 3 ? (
              <Card>
                <CardHeader title="Progress over time" description="One point for each day you opened ForgeOps" figure={d.history.length} figureLabel="days tracked" />
                <CardBody>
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
                </CardBody>
              </Card>
            ) : (
              <Card>
                <CardHeader title="Progress over time" />
                <CardBody>
                  <p className="text-[13px] text-fg-muted">A chart appears here after three days of use. One point is recorded each day from your real progress; nothing is estimated.</p>
                </CardBody>
              </Card>
            )}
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
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2 text-[12.5px]" data-testid="day-nav">
            <Link href={`/?tab=today&date=${addDays(day, -1)}`} className="rounded-md border border-border bg-surface-2 px-2.5 py-1 text-fg-muted hover:text-fg">
              ← Previous day
            </Link>
            <Link href="/?tab=today" className="rounded-md border border-border bg-surface-2 px-2.5 py-1 text-fg-muted hover:text-fg">
              Today
            </Link>
            <Link href={`/?tab=today&date=${addDays(day, 1)}`} className="rounded-md border border-border bg-surface-2 px-2.5 py-1 text-fg-muted hover:text-fg">
              Next day →
            </Link>
          </div>
          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader title={day === now ? `Plan for today, ${formatDate(now)}` : `Plan for ${formatDate(day)}`} description={`${dayPlan.filter((p) => p.done).length} of ${dayPlan.length} done`} actions={day === now ? <ActionButton action={carryOverAction} variant="ghost">Carry over unfinished</ActionButton> : null} />
              <CardBody>
                <PlanList items={dayPlan} date={day} />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Suggested priorities" description="Ranked by urgency. Each one points at real open work." figure={d.priorities.length} figureLabel="open" />
              <CardBody>
                <PriorityList priorities={d.priorities.slice(0, 12)} date={day} planned={planned} />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Weekly objectives" description={`Week of ${formatDate(d.week.weekStart)} · ${d.week.studyMinutes} of ${d.week.targetMinutes} study minutes logged`} />
              <CardBody>
                <WeeklyObjectives items={d.weekly} week={d.week.weekStart} />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Recent days" description="How much of each plan was finished" />
              <CardBody className="space-y-3">
                {planHistory(14).length === 0 ? <p className="text-[13px] text-fg-muted">No plans yet. Your history appears here once you have planned a day.</p> : null}
                {planHistory(14).map((h) => (
                  <Link key={h.date} href={`/?tab=today&date=${h.date}`} className="block">
                    <ProgressBar value={h.done} max={h.total} label={formatDate(h.date)} tone={h.done === h.total ? "ok" : "accent"} />
                  </Link>
                ))}
              </CardBody>
            </Card>
          </div>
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
