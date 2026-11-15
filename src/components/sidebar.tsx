"use client";

import {
  Award,
  Bot,
  Briefcase,
  Building2,
  CalendarCheck,
  FileSearch,
  FileText,
  FlaskConical,
  GraduationCap,
  Hammer,
  IndianRupee,
  LayoutDashboard,
  ListChecks,
  Menu,
  MessagesSquare,
  Moon,
  Send,
  Settings,
  Sun,
  Target,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { NAV } from "@/lib/nav";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  plan: CalendarCheck,
  learning: GraduationCap,
  cert: Award,
  labs: FlaskConical,
  projects: Hammer,
  interview: MessagesSquare,
  questions: ListChecks,
  career: Briefcase,
  applications: Send,
  companies: Building2,
  jd: FileSearch,
  resume: FileText,
  comp: IndianRupee,
  goals: Target,
  workbench: Wrench,
  assistant: Bot,
  settings: Settings,
};

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  if (pathname === href) return true;
  // "/interview" should not light up for "/interview/questions", which has its own entry.
  const moreSpecific = NAV.flatMap((g) => g.items).some((i) => i.href !== href && i.href.startsWith(href + "/") && (pathname === i.href || pathname.startsWith(i.href + "/")));
  return !moreSpecific && pathname.startsWith(href + "/");
}

function ThemeToggle({ initial }: { initial: "dark" | "light" }) {
  const [theme, setTheme] = useState(initial);
  return (
    <button
      type="button"
      onClick={() => {
        const next = theme === "dark" ? "light" : "dark";
        setTheme(next);
        document.documentElement.dataset.theme = next;
        document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`;
      }}
      className="flex h-7 w-7 items-center justify-center rounded-md text-fg-faint hover:bg-surface-2 hover:text-fg"
      aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
      title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
    >
      {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
    </button>
  );
}

function NavList({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  return (
    <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="Main">
      {NAV.map((group, gi) => (
        <div key={gi} className={cn(gi > 0 && "mt-4")}>
          {group.label ? <div className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-fg-faint">{group.label}</div> : null}
          <ul className="space-y-px">
            {group.items.map((item) => {
              const Icon = ICONS[item.icon] ?? LayoutDashboard;
              const active = isActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] transition-colors",
                      active ? "bg-accent-soft font-medium text-fg" : "text-fg-muted hover:bg-surface-2 hover:text-fg",
                    )}
                  >
                    <Icon size={15} className={active ? "text-accent" : "text-fg-faint"} aria-hidden />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2">
      <span className="flex h-6 w-6 items-center justify-center rounded bg-accent font-mono text-[12px] font-bold text-accent-fg" aria-hidden>
        F
      </span>
      <span className="text-[14px] font-semibold tracking-tight text-fg">ForgeOps</span>
    </Link>
  );
}

export function Sidebar({ theme, userName }: { theme: "dark" | "light"; userName: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const footer = (
    <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2.5">
      <Link href="/settings" className="min-w-0 truncate text-[12px] text-fg-muted hover:text-fg" title="Profile and settings">
        {userName || "Set up your profile"}
      </Link>
      <ThemeToggle initial={theme} />
    </div>
  );

  return (
    <>
      {/* Desktop */}
      <aside className="sticky top-0 hidden h-screen w-[224px] shrink-0 flex-col border-r border-border bg-surface md:flex">
        <div className="flex h-12 items-center border-b border-border px-3">
          <Brand />
        </div>
        <NavList pathname={pathname} />
        {footer}
      </aside>

      {/* Mobile top bar */}
      <header data-mobile-bar className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-border bg-surface px-3 md:hidden">
        <Brand />
        <button type="button" onClick={() => setOpen(true)} className="flex h-8 w-8 items-center justify-center rounded-md text-fg-muted hover:bg-surface-2" aria-label="Open navigation" aria-expanded={open}>
          <Menu size={18} />
        </button>
      </header>

      {/* Mobile drawer */}
      {open ? (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[260px] flex-col border-r border-border bg-surface">
            <div className="flex h-12 items-center justify-between border-b border-border px-3">
              <Brand />
              <button type="button" onClick={() => setOpen(false)} className="flex h-8 w-8 items-center justify-center rounded-md text-fg-muted hover:bg-surface-2" aria-label="Close navigation">
                <X size={18} />
              </button>
            </div>
            <NavList pathname={pathname} onNavigate={() => setOpen(false)} />
            {footer}
          </aside>
        </div>
      ) : null}
    </>
  );
}
