import { eq } from "drizzle-orm";
import { getDb, type DB } from "@/db/client";
import { applications, categories, certifications, companies, labs, projects, questions, skills } from "@/db/schema";
import { ALL_NAV_ITEMS } from "@/lib/nav";
import { TOOLS } from "@/lib/workbench/catalog";

/**
 * Search everything in one go, for the ⌘K box. The data is small (a few hundred
 * rows), so everything is read and ranked in memory: exact and prefix matches on
 * the title first, then words found anywhere.
 */
export type SearchKind = "page" | "skill" | "lab" | "tool" | "project" | "certification" | "question" | "application" | "company";
export type SearchHit = { kind: SearchKind; title: string; detail: string; href: string };

const KIND_ORDER: SearchKind[] = ["page", "skill", "lab", "tool", "project", "certification", "application", "company", "question"];
const MAX_PER_KIND = 6;

const EXTRA_PAGES = [
  { href: "/setup", label: "Welcome questions", words: "setup profile start" },
  { href: "/labs/new", label: "New lab", words: "create custom lab" },
  { href: "/interview/start?mode=mock", label: "Start a mock interview", words: "mock interview practice timed" },
  { href: "/interview/start?mode=review", label: "Review due questions", words: "revision spaced repetition due" },
  { href: "/settings#appearance", label: "Appearance: light or dark", words: "theme dark light mode system" },
  { href: "/?tab=today", label: "Today’s plan", words: "planner plan day schedule priorities weekly objectives" },
  { href: "/career/applications", label: "Applications", words: "jobs applied tracker pipeline" },
  { href: "/career/companies", label: "Companies", words: "employers target companies" },
  { href: "/career/jd", label: "Job description check", words: "jd analyser gap analysis job post" },
  { href: "/career/resume", label: "Resume", words: "cv versions bullets" },
  { href: "/career/compensation", label: "Pay and offers", words: "compensation salary ctc offer in-hand" },
  { href: "/career/goals", label: "Goals", words: "targets milestones" },
];

function norm(s: string): string {
  return s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
}

/** 0 when it does not match; higher is better. */
function score(query: string, words: string[], title: string, haystack: string): number {
  const t = norm(title);
  if (t === query) return 100;
  if (t.startsWith(query)) return 80;
  if (t.split(/[\s/:,()-]+/).some((w) => w.startsWith(query))) return 60;
  const all = norm(`${title} ${haystack}`);
  if (!words.every((w) => all.includes(w))) return 0;
  return words.every((w) => t.includes(w)) ? 40 : 20;
}

export function searchEverything(raw: string, db: DB = getDb()): SearchHit[] {
  const query = norm(raw.trim()).slice(0, 80);
  if (!query) return [];
  const words = query.split(/\s+/).filter(Boolean);
  const scored: (SearchHit & { score: number })[] = [];
  // matchTitle lets a result be matched on more than it shows: a skill on "Terraform State management".
  const consider = (hit: SearchHit, haystack = "", matchTitle = hit.title) => {
    const s = Math.max(score(query, words, hit.title, `${hit.detail} ${haystack}`), matchTitle === hit.title ? 0 : score(query, words, matchTitle, `${hit.detail} ${haystack}`));
    if (s) scored.push({ ...hit, score: s });
  };

  for (const n of ALL_NAV_ITEMS) consider({ kind: "page", title: n.label, detail: "Page", href: n.href });
  for (const p of EXTRA_PAGES) consider({ kind: "page", title: p.label, detail: "Page", href: p.href }, p.words);

  const areaName = new Map(db.select({ id: categories.id, name: categories.name }).from(categories).all().map((c) => [c.id, c.name]));
  for (const s of db.select({ slug: skills.slug, name: skills.name, description: skills.description, categoryId: skills.categoryId }).from(skills).all()) {
    const area = areaName.get(s.categoryId) ?? "";
    consider({ kind: "skill", title: s.name, detail: `Skill · ${area}`, href: `/learning/${s.slug}` }, s.description, `${area} ${s.name}`);
  }
  for (const l of db.select({ slug: labs.slug, title: labs.title, summary: labs.summary, estMinutes: labs.estMinutes }).from(labs).all()) {
    consider({ kind: "lab", title: l.title, detail: `Lab · about ${l.estMinutes} min`, href: `/labs/${l.slug}` }, l.summary);
  }
  for (const t of TOOLS) consider({ kind: "tool", title: t.name, detail: "Workbench tool", href: `/workbench/${t.slug}` }, t.summary);
  for (const p of db.select({ slug: projects.slug, title: projects.title, summary: projects.summary }).from(projects).all()) {
    consider({ kind: "project", title: p.title, detail: "Project", href: `/projects/${p.slug}` }, p.summary);
  }
  for (const c of db.select({ code: certifications.code, name: certifications.name }).from(certifications).all()) {
    consider({ kind: "certification", title: `${c.code} · ${c.name}`, detail: "Certification", href: `/certifications/${c.code.toLowerCase()}` });
  }
  for (const a of db
    .select({ id: applications.id, role: applications.role, status: applications.status, company: companies.name })
    .from(applications)
    .leftJoin(companies, eq(companies.id, applications.companyId))
    .all()) {
    consider({ kind: "application", title: `${a.role}${a.company ? ` · ${a.company}` : ""}`, detail: `Application · ${a.status}`, href: `/career/applications/${a.id}` });
  }
  for (const c of db.select({ name: companies.name, location: companies.location }).from(companies).all()) {
    consider({ kind: "company", title: c.name, detail: `Company${c.location ? ` · ${c.location}` : ""}`, href: `/career/companies?q=${encodeURIComponent(c.name)}` });
  }
  for (const q of db.select({ prompt: questions.prompt, category: questions.category }).from(questions).all()) {
    const short = q.prompt.length > 90 ? `${q.prompt.slice(0, 88)}…` : q.prompt;
    consider({ kind: "question", title: short, detail: `Interview question · ${q.category}`, href: `/interview/questions?q=${encodeURIComponent(q.prompt.split(/\s+/).slice(0, 6).join(" "))}` }, q.prompt);
  }

  // Best first within each kind, a few of each, kinds in a fixed order.
  return KIND_ORDER.flatMap((k) =>
    scored
      .filter((h) => h.kind === k)
      .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
      .slice(0, MAX_PER_KIND)
      .map(({ score: _s, ...h }) => h),
  ).sort((a, b) => topScore(b, scored) - topScore(a, scored));

  function topScore(h: SearchHit, all: (SearchHit & { score: number })[]) {
    // Keep kinds together, ordered by their best match, so the best answer is first.
    return Math.max(...all.filter((x) => x.kind === h.kind).map((x) => x.score)) * 10 - KIND_ORDER.indexOf(h.kind);
  }
}
