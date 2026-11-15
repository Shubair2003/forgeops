import Link from "next/link";
import { BarChartSimple } from "@/components/charts";
import { Badge, Card, CardBody, CardHeader, LinkButton, PageHeader, ProgressBar, ScoreTile } from "@/components/ui/primitives";
import { APPLICATION_STATUSES } from "@/db/schema";
import { formatDate, relativeDay } from "@/lib/dates";
import { APPLICATION_STATUS_LABEL, CERT_STATUS_LABEL, CERT_STATUS_TONE } from "@/lib/labels";
import { formatLpa, pct } from "@/lib/utils";
import { applicationStats, compensationOverview, listGoals, upcomingInterviews } from "@/server/services/career";
import { listCertifications } from "@/server/services/certifications";

export const metadata = { title: "Career" };

export default function CareerPage() {
  const s = applicationStats();
  const comp = compensationOverview();
  const goals = listGoals().filter((g) => g.status === "active");
  const interviews = upcomingInterviews();
  const certs = listCertifications();
  return (
    <>
      <PageHeader crumbs={[{ label: "Command Centre", href: "/" }, { label: "Career" }]} title="Career overview" description="The job search as a pipeline: what has been sent, what came back and what needs action." actions={<LinkButton href="/career/applications" variant="primary">Open applications</LinkButton>} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ScoreTile label="Response rate" value={s.responded} max={s.sent} caption={`${s.responded} replies from ${s.sent} sent`} />
        <ScoreTile label="Interview rate" value={s.interviews} max={s.sent} caption={`${s.interviews} of ${s.sent} reached interview`} />
        <ScoreTile label="Current CTC" value={comp.current?.fixedLpa ?? 0} max={comp.target?.fixedLpa ?? Math.max(comp.current?.fixedLpa ?? 1, 1)} display={comp.current ? formatLpa(comp.current.fixedLpa + comp.current.variableLpa).replace(" LPA", "") : "—"} caption={comp.target ? `Target ${formatLpa(comp.target.fixedLpa)}` : "Set a target in Compensation"} href="/career/compensation" tone="accent" />
        <ScoreTile label="Offers" value={s.offers} max={Math.max(s.interviews, 1)} display={s.offers} caption={comp.offers.length ? `Best fixed ${formatLpa(Math.max(...comp.offers.map((o) => o.fixedLpa)))}` : "None recorded yet"} tone={s.offers ? "ok" : "neutral"} />
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Applications sent per week" description="Last eight weeks, by date applied" figure={s.sentThisWeek} figureLabel="this week" />
          <CardBody>
            <BarChartSimple data={s.perWeek.map((w) => ({ week: formatDate(w.week).replace(/ \d{4}$/, ""), sent: w.sent }))} xKey="week" yKey="sent" label="Applications" color="var(--series-2)" />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Pipeline" description="Applications by stage" />
          <CardBody className="space-y-3">
            {s.total === 0 ? <p className="text-[13px] text-fg-muted">No applications tracked yet.</p> : null}
            {APPLICATION_STATUSES.filter((st) => s.byStatus[st] > 0).map((st) => (
              <Link key={st} href={`/career/applications?status=${st}`} className="block">
                <ProgressBar value={s.byStatus[st]} max={s.total} label={APPLICATION_STATUS_LABEL[st]} tone={st === "offer" || st === "accepted" ? "ok" : "info"} />
              </Link>
            ))}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Needs action" description="Follow-ups due and applications gone quiet" />
          <CardBody>
            {s.followUps.length + s.stale.length === 0 ? <p className="text-[13px] text-fg-muted">Nothing is waiting on you.</p> : null}
            <ul className="space-y-2.5">
              {s.followUps.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-2 text-[13px]">
                  <Link href={`/career/applications/${a.id}`} className="min-w-0 text-fg hover:text-accent">
                    {a.company}
                    <span className="block text-[12px] text-fg-muted">{a.nextStep || "Follow up"}</span>
                  </Link>
                  <Badge tone="warn">{relativeDay(a.nextActionDate!)}</Badge>
                </li>
              ))}
              {s.stale.slice(0, 6).map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-2 text-[13px]">
                  <Link href={`/career/applications/${a.id}`} className="min-w-0 text-fg hover:text-accent">
                    {a.company}
                    <span className="block text-[12px] text-fg-muted">{a.role}</span>
                  </Link>
                  <Badge>No reply since {formatDate(a.dateApplied!).replace(/ \d{4}$/, "")}</Badge>
                </li>
              ))}
            </ul>
            {s.stale.length > 6 ? <p className="mt-2 text-[12px] text-fg-faint">and {s.stale.length - 6} more quiet applications</p> : null}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Upcoming interviews" />
          <CardBody>
            {interviews.length === 0 ? <p className="text-[13px] text-fg-muted">None scheduled. Add interview stages on an application.</p> : null}
            <ul className="space-y-2.5">
              {interviews.map((i) => (
                <li key={i.id} className="flex items-start justify-between gap-2 text-[13px]">
                  <Link href={`/career/applications/${i.applicationId}`} className="min-w-0 text-fg hover:text-accent">
                    {i.company}
                    <span className="block text-[12px] text-fg-muted">
                      {i.name} · {i.role}
                    </span>
                  </Link>
                  <Badge tone="warn">{relativeDay(i.scheduledAt!.slice(0, 10))}</Badge>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Response by source" description="Where replies come from" />
          <CardBody className="space-y-3">
            {s.bySource.length === 0 ? <p className="text-[13px] text-fg-muted">No sent applications yet.</p> : null}
            {s.bySource.map((b) => (
              <ProgressBar key={b.source} value={b.positive} max={b.sent} label={`${b.source} · ${pct(b.positive, b.sent)}% positive`} tone="accent" />
            ))}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Goals and milestones" actions={<Link href="/career/goals" className="text-[12px] text-accent hover:underline">All</Link>} />
          <CardBody>
            <ul className="space-y-2.5">
              {goals.map((g) => (
                <li key={g.id} className="flex items-start justify-between gap-2 text-[13px]">
                  <span className="text-fg">{g.title}</span>
                  {g.targetDate ? <Badge>{formatDate(g.targetDate)}</Badge> : null}
                </li>
              ))}
              {goals.length === 0 ? <li className="text-[13px] text-fg-muted">No active goals.</li> : null}
            </ul>
          </CardBody>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title="Certifications" actions={<Link href="/certifications" className="text-[12px] text-accent hover:underline">Manage</Link>} />
          <CardBody className="grid gap-4 sm:grid-cols-3">
            {certs.map((c) => (
              <Link key={c.id} href={`/certifications/${c.code.toLowerCase()}`} className="rounded-lg bg-surface-2 p-3 hover:bg-surface-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-semibold text-fg">{c.code}</span>
                  <Badge tone={CERT_STATUS_TONE[c.status]}>{CERT_STATUS_LABEL[c.status]}</Badge>
                </div>
                <p className="mt-1 text-[12px] text-fg-muted">{c.status === "passed" ? (c.passedDate ? `Passed ${formatDate(c.passedDate)}` : "Passed") : c.examDate ? `Exam ${formatDate(c.examDate)}` : `${c.skillsCompetent}/${c.skillsTotal} mapped skills competent`}</p>
              </Link>
            ))}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
