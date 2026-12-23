import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/* ------------------------------- Layout -------------------------------- */

export type Crumb = { label: string; href?: string };

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1.5 text-[12px] text-fg-faint">
      {items.map((c, i) => (
        <span key={i} className="flex items-center gap-1.5">
          {i > 0 ? <span aria-hidden>›</span> : null}
          {c.href ? (
            <Link href={c.href} className="hover:text-fg">
              {c.label}
            </Link>
          ) : (
            <span className="text-fg-muted">{c.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function PageHeader({ title, description, actions, eyebrow, crumbs, context }: { title: string; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode; crumbs?: Crumb[]; context?: ReactNode }) {
  return (
    <>
      {crumbs ? <Breadcrumbs items={crumbs} /> : null}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          {eyebrow ? <div className="mb-1.5 text-[12px] text-fg-faint">{eyebrow}</div> : null}
          <h1 className="text-[24px] font-bold leading-tight tracking-tight text-fg">{title}</h1>
          {description ? <p className="mt-1.5 max-w-3xl text-[14px] text-fg-muted">{description}</p> : null}
          {context ? <div className="mt-1 text-[12px] text-accent">{context}</div> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </>
  );
}

export function Card({ className, children, ...rest }: ComponentProps<"section">) {
  return (
    <section className={cn("rounded-xl border border-border bg-surface", className)} {...rest}>
      {children}
    </section>
  );
}

export function CardHeader({ title, description, actions, className, figure, figureLabel }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string; figure?: ReactNode; figureLabel?: string }) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3 px-5 pt-4 pb-3", className)}>
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold text-fg">{title}</h2>
        {description ? <p className="mt-0.5 text-[12.5px] text-fg-muted [overflow-wrap:anywhere]">{description}</p> : null}
      </div>
      {figure != null ? (
        <div className="text-right">
          <div className="num text-[22px] font-bold leading-none text-accent">{figure}</div>
          {figureLabel ? <div className="mt-1 text-[11.5px] text-fg-faint">{figureLabel}</div> : null}
        </div>
      ) : null}
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function CardBody({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("px-5 pb-5", className)}>{children}</div>;
}

/* ------------------------------- Badges -------------------------------- */

export type Tone = "neutral" | "accent" | "ok" | "warn" | "danger" | "info";

const TONES: Record<Tone, string> = {
  neutral: "bg-surface-3 text-fg-muted",
  accent: "bg-accent-soft text-accent",
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
};

export function Badge({ tone = "neutral", children, className, title }: { tone?: Tone; children: ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium leading-4", TONES[tone], className)}>
      {children}
    </span>
  );
}

/* ------------------------------- Buttons ------------------------------- */

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-accent text-accent-fg hover:bg-accent-hover border-transparent font-semibold",
  secondary: "bg-surface-2 text-fg hover:bg-surface-3 border-border",
  ghost: "bg-transparent text-fg-muted hover:text-fg hover:bg-surface-2 border-transparent",
  danger: "bg-transparent text-danger hover:bg-danger-soft border-border",
};
const SIZES: Record<Size, string> = { sm: "h-7 px-2 text-[12px]", md: "h-8 px-3 text-[13px]" };

export function buttonClass(variant: Variant = "secondary", size: Size = "md", className?: string): string {
  return cn(
    "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border font-medium transition-colors disabled:pointer-events-none disabled:opacity-50",
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}

export function Button({ variant, size, className, ...rest }: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClass(variant, size, className)} {...rest} />;
}

export function LinkButton({ variant, size, className, href, children, external }: { variant?: Variant; size?: Size; className?: string; href: string; children: ReactNode; external?: boolean }) {
  if (external) {
    return (
      <a href={href} target="_blank" rel="noreferrer noopener" className={buttonClass(variant, size, className)}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={buttonClass(variant, size, className)}>
      {children}
    </Link>
  );
}

/* -------------------------------- Forms -------------------------------- */

export function Label({ children, htmlFor, hint }: { children: ReactNode; htmlFor?: string; hint?: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 flex items-baseline justify-between gap-2 text-[12px] font-medium text-fg-muted">
      <span>{children}</span>
      {hint ? <span className="font-normal text-fg-faint">{hint}</span> : null}
    </label>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1 flex items-baseline justify-between gap-2 text-[12px] font-medium text-fg-muted">
        <span>{label}</span>
        {hint ? <span className="font-normal text-fg-faint">{hint}</span> : null}
      </span>
      {children}
    </label>
  );
}

export function Input({ className, ...rest }: ComponentProps<"input">) {
  return <input className={cn("field h-8", className)} {...rest} />;
}

export function Textarea({ className, ...rest }: ComponentProps<"textarea">) {
  return <textarea className={cn("field min-h-20 leading-relaxed", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: ComponentProps<"select">) {
  return (
    <select className={cn("field h-8 pr-7", className)} {...rest}>
      {children}
    </select>
  );
}

/* ------------------------------- Feedback ------------------------------ */

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-border-strong px-6 py-10 text-center">
      <p className="text-[13px] font-medium text-fg">{title}</p>
      {children ? <p className="mx-auto mt-1 max-w-md text-[13px] text-fg-muted">{children}</p> : null}
      {action ? <div className="mt-4 flex justify-center gap-2">{action}</div> : null}
    </div>
  );
}

export function Callout({ tone = "info", title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  const border: Record<Tone, string> = { neutral: "border-border-strong", accent: "border-accent", ok: "border-ok", warn: "border-warn", danger: "border-danger", info: "border-info" };
  return (
    <div className={cn("rounded-md border-l-2 bg-surface-2 px-3 py-2 text-[13px] text-fg-muted", border[tone])}>
      {title ? <p className="mb-0.5 font-medium text-fg">{title}</p> : null}
      {children}
    </div>
  );
}

/** A proportion bar. Always pass real counts: the label shows them, so the bar can be checked. */
export function ProgressBar({ value, max, tone = "accent", label, showCount = true, className }: { value: number; max: number; tone?: "accent" | "ok" | "warn" | "info"; label?: string; showCount?: boolean; className?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const fill = { accent: "bg-accent", ok: "bg-ok", warn: "bg-warn", info: "bg-info" }[tone];
  return (
    <div className={className}>
      {label || showCount ? (
        <div className="mb-1 flex items-baseline justify-between gap-2 text-[12px]">
          <span className="truncate text-fg-muted">{label}</span>
          {showCount ? (
            <span className="num shrink-0 text-fg-faint">
              {value}/{max}
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label={label}>
        <div className={cn("h-full rounded-full", fill)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Stat({ label, value, sub, href, tone }: { label: string; value: ReactNode; sub?: ReactNode; href?: string; tone?: Tone }) {
  const color = tone ? { neutral: "text-fg", accent: "text-accent", ok: "text-ok", warn: "text-warn", danger: "text-danger", info: "text-info" }[tone] : "text-fg";
  const body = (
    <>
      <div className="text-[11px] font-medium uppercase tracking-wider text-fg-faint">{label}</div>
      <div className={cn("num mt-1 text-[22px] font-semibold leading-none", color)}>{value}</div>
      {sub ? <div className="mt-1.5 text-[12px] text-fg-muted">{sub}</div> : null}
    </>
  );
  const cls = "block rounded-xl border border-border bg-surface px-5 py-4";
  return href ? (
    <Link href={href} className={cn(cls, "transition-colors hover:border-border-strong")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Link-based tabs: state lives in the URL, so they work without client JavaScript. */
export function Tabs({ tabs, current }: { tabs: { key: string; label: string; href: string; count?: number; icon?: ReactNode }[]; current: string }) {
  return (
    <nav className="mb-6 flex gap-2 overflow-x-auto border-b border-border" aria-label="Sections">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          scroll={false}
          aria-current={t.key === current ? "page" : undefined}
          className={cn(
            "-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-[13.5px] transition-colors",
            t.key === current ? "border-accent font-semibold text-accent" : "border-transparent text-fg-muted hover:text-fg",
          )}
        >
          {t.icon}
          {t.label}
          {t.count != null ? <span className="num rounded bg-surface-3 px-1 text-[11px] text-fg-muted">{t.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

export function KeyValue({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
      {items.map((i) => (
        <div key={i.label} className="contents">
          <dt className="text-fg-faint">{i.label}</dt>
          <dd className="min-w-0 text-fg">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Tone for a percentage: red below 34, amber below 67, green from there. */
export function toneForPercent(pct: number): "danger" | "warn" | "ok" {
  return pct < 34 ? "danger" : pct < 67 ? "warn" : "ok";
}

const TONE_TEXT: Record<Tone, string> = { neutral: "text-fg", accent: "text-accent", ok: "text-ok", warn: "text-warn", danger: "text-danger", info: "text-info" };
const TONE_FILL: Record<Tone, string> = { neutral: "bg-fg-faint", accent: "bg-accent", ok: "bg-ok", warn: "bg-warn", danger: "bg-danger", info: "bg-info" };

/**
 * Headline tile: icon, label, a counted figure and a thin bar. `value` and
 * `max` are real counts; the caption states them so the figure can be checked.
 */
export function ScoreTile({ icon, label, value, max, display, caption, href, tone, title }: { icon?: ReactNode; label: string; value: number; max: number; display?: ReactNode; caption?: ReactNode; href?: string; tone?: Tone; title?: string }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const t = tone ?? toneForPercent(pct);
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {icon ? <span className={cn("shrink-0", TONE_TEXT[t])}>{icon}</span> : null}
          <span className="truncate text-[14px] font-semibold text-fg">{label}</span>
        </div>
        <span className={cn("num text-[24px] font-bold leading-none", TONE_TEXT[t])}>{display ?? `${pct}%`}</span>
      </div>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label={label}>
        <div className={cn("h-full rounded-full", TONE_FILL[t])} style={{ width: `${pct}%` }} />
      </div>
      {caption ? <div className="mt-2 text-[12px] text-fg-muted">{caption}</div> : null}
    </>
  );
  const cls = "block rounded-xl border border-border bg-surface px-5 py-4";
  return href ? (
    <Link href={href} title={title} className={cn(cls, "transition-colors hover:border-border-strong")}>
      {body}
    </Link>
  ) : (
    <div className={cls} title={title}>
      {body}
    </div>
  );
}
