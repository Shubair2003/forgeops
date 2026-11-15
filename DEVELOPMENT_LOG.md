# Development log

Newest entries at the bottom. One entry per phase, written when the phase ended.

## Phase 1: Environment and architecture (15 Nov 2026)

**Environment found**
- macOS 27 (arm64), 8 cores, 8 GB RAM, **2.9 GB free disk** (99% full). Dependencies were kept lean for this reason: no ESLint, no bundled Playwright browsers (tests drive the installed Google Chrome).
- Node 26.12, npm 11.20, git 2.50, Docker CLI 29 (daemon not running), kubectl 1.34, Python 3.15.
- Not installed: terraform, helm, hadolint, yamllint, shellcheck, kind.

**Decisions**
| Decision | Reason |
|---|---|
| Next.js 16 App Router, React 19, TypeScript strict | Preferred stack; one process serves UI and API |
| Cache Components and partial prefetching **off**; root layout sets `dynamic = "force-dynamic"` | Single-user app over a local SQLite file: every page must show live data, and there is nothing to gain from prerendering |
| SQLite through `better-sqlite3` + Drizzle ORM | Synchronous, fast, zero services to run; Drizzle gives typed queries and SQL migrations that are readable in git |
| Migrations applied automatically at start-up | The user never has to remember a migrate step after pulling an update |
| Server Actions for UI mutations, REST route handlers for integration points | Actions keep forms simple; REST endpoints make export/import, the workbench and applications scriptable and testable |
| Service layer (`src/server/services`) takes a `db` argument | The same functions are used by actions, API routes and tests against a temporary database |
| Seed content in TypeScript, upserted by slug | Content can be improved later without touching user state |
| Dates stored as ISO strings | Human-readable in exports and in the sqlite3 shell |
| Personal details in git-ignored `data/profile.local.json` | Name and current pay never enter the repository |

## Phase 2: Foundation (15 Nov 2026)

**Done**
- Repository, `.gitignore`, npm scripts, Drizzle config, first migration (`drizzle/0000_init.sql`, 37 tables).
- Database client with WAL mode, foreign keys on, automatic migrate and first-run seed.
- Seed content: 15 roadmap areas, 70 skills, 210 completion criteria, 3 certifications with domain maps, 29 labs, 8 projects (3 flagship, 5 suggested), 125 interview questions.
- UI shell: design tokens (dark default, light optional), sidebar with mobile drawer, shared components, toasts, error and not-found pages.

**Known gaps at this point**
- Only the shell renders; module pages follow in later phases.
