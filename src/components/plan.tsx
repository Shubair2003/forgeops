import Link from "next/link";
import { ArrowUpRight, Plus, X } from "lucide-react";
import { ActionButton, ActionForm } from "@/components/ui/action-form";
import { Badge, Button, Input, type Tone } from "@/components/ui/primitives";
import { CheckRow } from "@/components/common";
import type { Priority } from "@/lib/priorities";
import { addPlanItemAction, addWeeklyObjectiveAction, deletePlanItemAction, deleteWeeklyObjectiveAction, setPlanItemAction, setWeeklyObjectiveAction } from "@/server/actions/plan";
import type { PlanItem, WeeklyObjective } from "@/server/services/plan";

const KIND_TONE: Record<string, Tone> = { interview: "danger", followup: "warn", review: "accent", lab: "info", assess: "ok", revision: "warn", weak: "danger", learn: "info", project: "accent", cert: "warn", application: "neutral", setup: "neutral" };
const KIND_LABEL: Record<string, string> = { interview: "Interview", followup: "Follow-up", review: "Review", lab: "Lab", assess: "Assessment", revision: "Revision", weak: "Weak area", learn: "Learning", project: "Project", cert: "Exam", application: "Applications", setup: "Setup", custom: "Task" };

export function PriorityList({ priorities, date, planned }: { priorities: Priority[]; date: string; planned: Set<string> }) {
  if (!priorities.length) return <p className="text-[13px] text-fg-muted">Nothing is pending. Pick the next skill from the roadmap, or start a lab.</p>;
  return (
    <ol className="space-y-3">
      {priorities.map((p, i) => (
        <li key={p.key} className="flex items-start gap-3" data-priority={p.kind}>
          <span className="num mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface-3 text-[11px] text-fg-muted">{i + 1}</span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <Link href={p.href} className="text-[13.5px] font-medium text-fg hover:text-accent">
                {p.title}
              </Link>
              <Badge tone={KIND_TONE[p.kind] ?? "neutral"}>{KIND_LABEL[p.kind] ?? p.kind}</Badge>
            </div>
            <p className="mt-0.5 text-[12.5px] leading-snug text-fg-muted">{p.reason}</p>
            <p className="mt-0.5 text-[11.5px] text-fg-faint">About {p.minutes} min</p>
          </div>
          {planned.has(p.key) ? (
            <Badge tone="ok">Planned</Badge>
          ) : (
            <ActionButton action={addPlanItemAction} fields={{ date, title: p.title, reason: p.reason, href: p.href, refKey: p.key, kind: p.kind, minutes: p.minutes }} variant="ghost" ariaLabel={`Add “${p.title}” to today's plan`} title="Add to today's plan">
              <Plus size={14} /> Plan
            </ActionButton>
          )}
        </li>
      ))}
    </ol>
  );
}

export function PlanList({ items, date }: { items: PlanItem[]; date: string }) {
  return (
    <div>
      {items.length === 0 ? (
        <p className="mb-3 text-[13px] text-fg-muted">Nothing planned for this day yet. Add priorities from the list, or type your own below.</p>
      ) : (
        <ul className="mb-4 space-y-2.5">
          {items.map((item) => (
            <li key={item.id} className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <CheckRow action={setPlanItemAction} fields={{ id: item.id }} checked={item.done} label={`Done: ${item.title}`}>
                  <span>{item.title}</span>
                  {item.minutes ? <span className="ml-2 text-[11.5px] text-fg-faint no-underline">{item.minutes} min</span> : null}
                </CheckRow>
              </div>
              {item.href ? (
                <Link href={item.href} className="mt-0.5 text-fg-faint hover:text-accent" aria-label={`Open ${item.title}`}>
                  <ArrowUpRight size={15} />
                </Link>
              ) : null}
              <ActionButton action={deletePlanItemAction} fields={{ id: item.id }} variant="ghost" className="h-5 px-1" ariaLabel={`Remove ${item.title} from the plan`}>
                <X size={13} />
              </ActionButton>
            </li>
          ))}
        </ul>
      )}
      <ActionForm action={addPlanItemAction} resetOnSuccess className="flex gap-2">
        <input type="hidden" name="date" value={date} />
        <Input name="title" placeholder="Add a task for this day" aria-label="New plan item" required maxLength={240} />
        <Input name="minutes" type="number" min={1} max={600} placeholder="min" aria-label="Minutes" className="w-20" />
        <Button type="submit">Add</Button>
      </ActionForm>
    </div>
  );
}

export function WeeklyObjectives({ items, week }: { items: WeeklyObjective[]; week: string }) {
  return (
    <div>
      {items.length === 0 ? (
        <p className="mb-3 text-[13px] text-fg-muted">No objectives for this week. Two or three outcomes you can verify work best, for example “Complete the remote state lab”.</p>
      ) : (
        <ul className="mb-4 space-y-2.5">
          {items.map((o) => (
            <li key={o.id} className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <CheckRow action={setWeeklyObjectiveAction} fields={{ id: o.id }} checked={o.done} label={`Done: ${o.title}`}>
                  {o.title}
                </CheckRow>
              </div>
              <ActionButton action={deleteWeeklyObjectiveAction} fields={{ id: o.id }} variant="ghost" className="h-5 px-1" ariaLabel={`Remove objective ${o.title}`}>
                <X size={13} />
              </ActionButton>
            </li>
          ))}
        </ul>
      )}
      <ActionForm action={addWeeklyObjectiveAction} resetOnSuccess className="flex gap-2">
        <input type="hidden" name="weekStart" value={week} />
        <Input name="title" placeholder="Add an objective for this week" aria-label="New weekly objective" required />
        <Button type="submit">Add</Button>
      </ActionForm>
    </div>
  );
}
