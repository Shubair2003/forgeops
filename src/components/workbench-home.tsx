"use client";

import { ArrowRight, Star, Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Card, CardBody, Textarea } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { TOOL_GROUPS, TOOLS, type ToolMeta } from "@/lib/workbench/catalog";
import { detectFile, HANDOFF_KEY, type Detection } from "@/lib/workbench/detect";

const MAX_CHARS = 200_000;
const STARRED = "forgeops-tools-starred";
const RECENT = "forgeops-tools-recent";
const known = new Set(TOOLS.map((t) => t.slug));

/** Starred and recent tools live in this browser's storage. Anything unknown is dropped, and blocked storage just means empty lists. */
function readList(key: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((s): s is string => typeof s === "string" && known.has(s)) : [];
  } catch {
    return [];
  }
}
function writeList(key: string, list: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    /* storage blocked */
  }
}

/** Remembers a visit to a tool page. */
export function TrackToolVisit({ slug }: { slug: string }) {
  useEffect(() => writeList(RECENT, [slug, ...readList(RECENT).filter((s) => s !== slug)].slice(0, 6)), [slug]);
  return null;
}

export function StarButton({ slug }: { slug: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(readList(STARRED).includes(slug)), [slug]);
  return (
    <Button
      size="sm"
      aria-pressed={on}
      onClick={() => {
        const next = !on;
        setOn(next);
        writeList(STARRED, next ? [slug, ...readList(STARRED)] : readList(STARRED).filter((s) => s !== slug));
      }}
      title={on ? "Remove from your starred tools" : "Keep this tool at the top of the Workbench"}
    >
      <Star size={13} className={on ? "fill-accent text-accent" : ""} /> {on ? "Starred" : "Star"}
    </Button>
  );
}

function Chips({ slugs }: { slugs: string[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {slugs.map((s) => {
        const t = TOOLS.find((x) => x.slug === s) as ToolMeta;
        return (
          <Link key={s} href={`/workbench/${s}`} className="rounded-full border border-border bg-surface-2 px-3 py-1 text-[12.5px] text-fg hover:border-accent">
            {t.name}
          </Link>
        );
      })}
    </div>
  );
}

export function ToolShelf() {
  const [starred, setStarred] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    setStarred(readList(STARRED));
    setRecent(readList(RECENT));
  }, []);
  if (!starred.length && !recent.length) return null;
  return (
    <div className="mb-6 grid gap-4 md:grid-cols-2" data-testid="tool-shelf">
      {starred.length ? (
        <div>
          <p className="mb-2 text-[12px] font-medium text-fg-muted">Starred</p>
          <Chips slugs={starred} />
        </div>
      ) : null}
      {recent.length ? (
        <div>
          <p className="mb-2 flex items-center gap-2 text-[12px] font-medium text-fg-muted">
            Recently used
            <button type="button" className="text-[11.5px] font-normal text-fg-faint hover:text-fg" onClick={() => (writeList(RECENT, []), setRecent([]))}>
              Clear
            </button>
          </p>
          <Chips slugs={recent} />
        </div>
      ) : null}
    </div>
  );
}

/** Paste or drop anything: ForgeOps works out what it is and opens the right checker with it. */
export function QuickCheck() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [dragging, setDragging] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const found: Detection | null = text.trim() ? detectFile(text, fileName) : null;
  // Workflows have no checker of their own; the YAML tool validates them.
  const target = found ? (found.tool === "github-actions" ? "yaml" : found.tool) : null;
  const targetName = target ? TOOLS.find((t) => t.slug === target)?.name : null;

  async function take(file: File) {
    setProblem(null);
    if (file.size > MAX_CHARS) return setProblem(`“${file.name}” is ${Math.round(file.size / 1000)} KB. The checkers take files up to 200 KB.`);
    const content = await file.text();
    if (content.includes("\u0000")) return setProblem(`“${file.name}” is not a text file.`);
    setFileName(file.name);
    setText(content);
  }

  function open() {
    if (!target) return;
    try {
      sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({ tool: target, text }));
    } catch {
      return setProblem("This browser is blocking storage, so the text can't be handed over. Open the checker and paste it there.");
    }
    router.push(`/workbench/${target}`);
  }

  return (
    <Card className="mb-6" data-testid="quick-check">
      <CardBody>
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[14px] font-semibold text-fg">Check a file</p>
          <p className="text-[12px] text-fg-muted">Paste it or drop it here. ForgeOps works out what it is and opens the right checker.</p>
        </div>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const f = e.dataTransfer.files[0];
            if (f) void take(f);
          }}
          className={cn("rounded-lg", dragging && "ring-2 ring-accent")}
        >
          <Textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setProblem(null);
              if (!e.target.value) setFileName("");
            }}
            maxLength={MAX_CHARS}
            rows={5}
            spellCheck={false}
            aria-label="File to check"
            placeholder={"A Dockerfile, compose.yaml, Kubernetes manifests, Terraform, a workflow or any YAML or JSON"}
            className="font-mono text-[12.5px]"
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {found && targetName ? (
            <Button variant="primary" onClick={open}>
              Check with the {targetName} <ArrowRight size={14} />
            </Button>
          ) : (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-[13px] text-fg hover:bg-surface-3">
              <Upload size={14} /> Choose a file
              <input type="file" className="sr-only" onChange={(e) => e.target.files?.[0] && void take(e.target.files[0])} />
            </label>
          )}
          <span className="text-[12.5px] text-fg-muted" aria-live="polite">
            {problem ?? (found ? `This looks like ${found.label}${fileName ? ` (${fileName})` : ""}.` : text.trim() ? "Not sure what this is. Pick a checker below." : "Nothing is sent anywhere: the checks run on this computer.")}
          </span>
        </div>
      </CardBody>
    </Card>
  );
}

const KIND_LABEL = { checker: "Checker", generator: "Generator", converter: "Converter", calculator: "Calculator", reference: "Reference" } as const;

/** Every tool, in sections, with a filter box. */
export function ToolDirectory() {
  const [q, setQ] = useState("");
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const match = (t: ToolMeta) => words.every((w) => `${t.name} ${t.summary} ${t.slug}`.toLowerCase().includes(w));
  const shown = TOOLS.filter(match);
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label htmlFor="tool-filter" className="sr-only">
          Filter tools
        </label>
        <input
          id="tool-filter"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Filter ${TOOLS.length} tools, for example “jwt” or “kubernetes”`}
          className="field h-9 w-full max-w-md"
          autoComplete="off"
          spellCheck={false}
        />
        {q ? <span className="text-[12.5px] text-fg-muted">{shown.length ? `${shown.length} shown` : "No tool matches. Try a shorter word."}</span> : null}
      </div>
      {TOOL_GROUPS.map((g) => {
        const list = shown.filter((t) => t.group === g.key);
        if (!list.length) return null;
        return (
          <section key={g.key} className="mb-7" data-group={g.key}>
            <h2 className="text-[15px] font-semibold text-fg">{g.label}</h2>
            <p className="mb-3 text-[12.5px] text-fg-muted">{g.blurb}</p>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {list.map((t) => (
                <Link key={t.slug} href={`/workbench/${t.slug}`} className="group">
                  <Card className="h-full p-4 transition-colors group-hover:border-accent">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <h3 className="text-[14px] font-semibold text-fg">{t.name}</h3>
                      <span className="shrink-0 text-[11px] text-fg-faint">{KIND_LABEL[t.kind]}</span>
                    </div>
                    <p className="text-[12.5px] leading-relaxed text-fg-muted">{t.summary}</p>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
