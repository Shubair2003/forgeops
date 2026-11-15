import Link from "next/link";
import { PlanList, PriorityList, WeeklyObjectives } from "@/components/plan";
import { ActionButton } from "@/components/ui/action-form";
import { Card, CardBody, CardHeader, PageHeader, ProgressBar } from "@/components/ui/primitives";
import { addDays, formatDate, isValidDate, today, weekStart } from "@/lib/dates";
import { carryOverAction } from "@/server/actions/plan";
import { getPriorities } from "@/server/services/dashboard";
import { getPlan, getWeeklyObjectives, planHistory } from "@/server/services/plan";

export const metadata = { title: "Planner" };

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const sp = await searchParams;
  const now = today();
  const date = isValidDate(sp.date) ? sp.date : now;
  const items = getPlan(date);
  const week = weekStart(date);
  const priorities = getPriorities();
  const planned = new Set(items.map((i) => i.refKey).filter(Boolean));
  const history = planHistory(14);
  const nav = "rounded-md border border-border bg-surface-2 px-2.5 py-1 text-[12.5px] text-fg-muted hover:text-fg";

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Command Centre", href: "/" }, { label: "Planner" }]}
        title="Planner"
        description="Plan a day from suggested priorities or your own tasks, and set a few objectives for the week."
        actions={
          <>
            <Link href={`/plan?date=${addDays(date, -1)}`} className={nav}>
              ← Previous day
            </Link>
            <Link href="/plan" className={nav}>
              Today
            </Link>
            <Link href={`/plan?date=${addDays(date, 1)}`} className={nav}>
              Next day →
            </Link>
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title={`${date === now ? "Today" : formatDate(date)}`} description={`${items.filter((i) => i.done).length} of ${items.length} done`} actions={date === now ? <ActionButton action={carryOverAction} variant="ghost">Carry over unfinished</ActionButton> : null} />
          <CardBody>
            <PlanList items={items} date={date} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Suggested priorities" description="From open work across learning, labs, projects, interview prep and applications" figure={priorities.length} figureLabel="open" />
          <CardBody>
            <PriorityList priorities={priorities.slice(0, 10)} date={date} planned={planned} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Weekly objectives" description={`Week of ${formatDate(week)}`} />
          <CardBody>
            <WeeklyObjectives items={getWeeklyObjectives(week)} week={week} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Recent days" description="How much of each plan was finished" />
          <CardBody className="space-y-3">
            {history.length === 0 ? <p className="text-[13px] text-fg-muted">No plans yet. Your history appears here once you have planned a day.</p> : null}
            {history.map((h) => (
              <Link key={h.date} href={`/plan?date=${h.date}`} className="block">
                <ProgressBar value={h.done} max={h.total} label={formatDate(h.date)} tone={h.done === h.total ? "ok" : "accent"} />
              </Link>
            ))}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
