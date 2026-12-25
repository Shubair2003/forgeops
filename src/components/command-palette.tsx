"use client";

import { CornerDownLeft, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ALL_NAV_ITEMS } from "@/lib/nav";
import { cn } from "@/lib/utils";
import type { SearchHit, SearchKind } from "@/server/services/search";

const KIND_LABEL: Record<SearchKind, string> = {
  page: "Pages",
  skill: "Skills",
  lab: "Labs",
  tool: "Workbench",
  project: "Projects",
  certification: "Certifications",
  application: "Applications",
  company: "Companies",
  question: "Interview questions",
};
const RECENT_KEY = "forgeops-recent-search";

function readRecent(): SearchHit[] {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as SearchHit[];
    return Array.isArray(list) ? list.filter((h) => h && typeof h.href === "string" && h.href.startsWith("/")).slice(0, 6) : [];
  } catch {
    return []; // storage blocked or corrupt: just show no recents
  }
}

function remember(hit: SearchHit) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([hit, ...readRecent().filter((h) => h.href !== hit.href)].slice(0, 6)));
  } catch {
    /* storage blocked */
  }
}

export function isMac(): boolean {
  return typeof navigator !== "undefined" && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);
}

const OPEN_EVENT = "forgeops:search";

/** A button that opens the search box. */
export function SearchButton({ compact = false }: { compact?: boolean }) {
  const [mac, setMac] = useState(true);
  useEffect(() => setMac(isMac()), []);
  if (compact)
    return (
      <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))} className="flex h-8 w-8 items-center justify-center rounded-md text-fg-muted hover:bg-surface-2" aria-label="Search everything">
        <Search size={17} />
      </button>
    );
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))} className="flex w-full items-center gap-2 rounded-lg border border-border bg-surface-2 px-2.5 py-1.5 text-[12.5px] text-fg-muted hover:border-border-strong hover:text-fg" aria-label="Search everything" data-testid="search-trigger">
      <Search size={14} />
      <span className="flex-1 text-left">Search</span>
      <kbd className="rounded border border-border bg-surface px-1.5 font-sans text-[11px] text-fg-muted">{mac ? "⌘K" : "Ctrl K"}</kbd>
    </button>
  );
}

/** Search everything: ⌘K or Ctrl+K anywhere, / when not typing, or a SearchButton. Render once per page. */
export function CommandPalette() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchHit[]>([]);
  const [recent, setRecent] = useState<SearchHit[]>([]);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const [mac, setMac] = useState(true);

  const open = useCallback(() => {
    setRecent(readRecent());
    setQuery("");
    setResults([]);
    setActive(0);
    if (!dialog.current?.open) dialog.current?.showModal();
    requestAnimationFrame(() => input.current?.focus());
  }, []);

  useEffect(() => {
    setMac(isMac());
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        open();
      } else if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, open);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, open);
    };
  }, [open]);

  // Ask the server, a moment after typing stops. Older answers never replace newer ones.
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        .then((r) => r.json() as Promise<{ results?: SearchHit[] }>)
        .then((d) => {
          setResults(d.results ?? []);
          setActive(0);
          setLoading(false);
        })
        .catch(() => {});
    }, 120);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query]);

  const shown: SearchHit[] = useMemo(() => {
    if (query.trim()) return results;
    const pages = ALL_NAV_ITEMS.map((n) => ({ kind: "page" as const, title: n.label, detail: "Page", href: n.href }));
    return [...recent.map((r) => ({ ...r, detail: `Recent · ${r.detail}` })), ...pages.filter((p) => !recent.some((r) => r.href === p.href))];
  }, [query, results, recent]);

  function go(hit: SearchHit) {
    remember(hit);
    dialog.current?.close();
    router.push(hit.href);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(shown.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && shown[active]) {
      e.preventDefault();
      go(shown[active]);
    }
  }

  useEffect(() => {
    document.getElementById(`cp-item-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  return (
    <>
      <dialog
        ref={dialog}
        aria-label="Search everything"
        className="m-0 mx-auto mt-[12vh] w-[min(640px,calc(100vw-24px))] max-w-none rounded-xl border border-border bg-surface p-0 text-fg shadow-2xl backdrop:bg-black/50"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close(); // click outside
        }}
      >
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search size={16} className="shrink-0 text-fg-faint" />
          <input
            ref={input}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search skills, labs, tools, questions, applications…"
            aria-label="Search"
            aria-controls="cp-list"
            aria-activedescendant={shown[active] ? `cp-item-${active}` : undefined}
            role="combobox"
            aria-expanded="true"
            autoComplete="off"
            spellCheck={false}
            maxLength={80}
            className="h-12 w-full border-0 bg-transparent text-[14.5px] text-fg placeholder:text-fg-faint"
            style={{ outline: "none" }} // the dialog itself shows where focus is
          />
          <kbd className="shrink-0 rounded border border-border px-1.5 text-[11px] text-fg-muted">Esc</kbd>
        </div>

        <ul id="cp-list" role="listbox" aria-label="Results" className="max-h-[min(60vh,460px)] overflow-y-auto p-1.5">
          {shown.length === 0 ? (
            <li className="px-3 py-6 text-center text-[13px] text-fg-muted">{loading ? "Searching…" : `Nothing matches “${query.trim()}”. Try a shorter word.`}</li>
          ) : (
            shown.map((hit, i) => {
              const header = i === 0 || (query.trim() ? shown[i - 1].kind !== hit.kind : (i === recent.length && recent.length > 0) || false);
              const label = query.trim() ? KIND_LABEL[hit.kind] : i < recent.length ? "Recent" : "Pages";
              return (
                <li key={`${hit.href}-${i}`} role="presentation">
                  {header ? <div className="px-2.5 pb-1 pt-2 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-fg-faint">{label}</div> : null}
                  <div
                    id={`cp-item-${i}`}
                    role="option"
                    aria-selected={i === active}
                    onMouseMove={() => setActive(i)}
                    onClick={() => go(hit)}
                    className={cn("flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2", i === active ? "bg-accent-soft" : "")}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] text-fg">{hit.title}</div>
                      <div className="truncate text-[11.5px] text-fg-muted">{hit.detail}</div>
                    </div>
                    {i === active ? <CornerDownLeft size={13} className="shrink-0 text-fg-muted" /> : null}
                  </div>
                </li>
              );
            })
          )}
        </ul>
        <div className="flex items-center gap-3 border-t border-border px-3 py-2 text-[11.5px] text-fg-muted">
          <span className="hidden sm:inline">↑ ↓ to move</span>
          <span>Enter to open</span>
          <span className="ml-auto hidden sm:inline">Press / or {mac ? "⌘K" : "Ctrl K"} on any page</span>
        </div>
      </dialog>
    </>
  );
}
