import Link from "next/link";
import type { ReactNode } from "react";
import { ActionForm, AutoSubmitCheckbox } from "@/components/ui/action-form";
import { Badge, type Tone } from "@/components/ui/primitives";
import type { Difficulty, SkillStatus } from "@/db/schema";
import type { FormAction } from "@/lib/action";
import { formatDate } from "@/lib/dates";
import { DIFFICULTY_TONE, SKILL_STATUS_LABEL, SKILL_STATUS_TONE } from "@/lib/labels";
import { cn, titleCase } from "@/lib/utils";

export function SkillStatusBadge({ status }: { status: SkillStatus }) {
  return <Badge tone={SKILL_STATUS_TONE[status]}>{SKILL_STATUS_LABEL[status]}</Badge>;
}

export function DifficultyBadge({ difficulty }: { difficulty: Difficulty }) {
  return <Badge tone={DIFFICULTY_TONE[difficulty]}>{titleCase(difficulty)}</Badge>;
}

/** A checkbox row that saves on toggle. */
export function CheckRow({ action, fields, checked, label, children, disabled, strike = true }: { action: FormAction; fields: Record<string, string | number>; checked: boolean; label: string; children: ReactNode; disabled?: boolean; strike?: boolean }) {
  return (
    <ActionForm action={action} className="flex items-start gap-2.5">
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={String(v)} />
      ))}
      {disabled ? <input type="checkbox" checked={checked} disabled readOnly aria-label={label} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]" /> : <AutoSubmitCheckbox defaultChecked={checked} label={label} />}
      <div className={cn("min-w-0 flex-1 text-[13px]", checked && strike ? "text-fg-faint line-through decoration-fg-faint/50" : "text-fg")}>{children}</div>
    </ActionForm>
  );
}

const ACTIVITY_TONE: Record<string, Tone> = {
  lab_completed: "ok",
  lab_started: "info",
  assessment: "accent",
  skill_status: "info",
  criterion: "ok",
  project: "accent",
  project_task: "ok",
  application: "info",
  review: "warn",
  assignment: "ok",
  certification: "accent",
};

export type ActivityItem = { id: number; at: string; type: string; summary: string; minutes: number | null };

/** Activity feed: what actually happened, newest first. */
export function ActivityFeed({ items, empty }: { items: ActivityItem[]; empty: string }) {
  if (!items.length) return <p className="text-[13px] text-fg-muted">{empty}</p>;
  return (
    <ul className="space-y-3.5">
      {items.map((a) => (
        <li key={a.id} className="flex items-start gap-3">
          <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", { ok: "bg-ok", info: "bg-info", accent: "bg-accent", warn: "bg-warn", danger: "bg-danger", neutral: "bg-fg-faint" }[ACTIVITY_TONE[a.type] ?? "neutral"])} aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] leading-snug text-fg">{a.summary}</p>
            <p className="mt-0.5 text-[11.5px] text-fg-faint">
              {formatDate(a.at.slice(0, 10))}
              {a.minutes ? ` · ${a.minutes} min` : ""}
            </p>
          </div>
          <Badge tone={ACTIVITY_TONE[a.type] ?? "neutral"}>{titleCase(a.type)}</Badge>
        </li>
      ))}
    </ul>
  );
}

export function TextLink({ href, children, external }: { href: string; children: ReactNode; external?: boolean }) {
  return external ? (
    <a href={href} target="_blank" rel="noreferrer noopener" className="link">
      {children}
    </a>
  ) : (
    <Link href={href} className="link">
      {children}
    </Link>
  );
}
