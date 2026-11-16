# Architecture

ForgeOps is one Next.js process serving both the interface and the API, reading and writing one SQLite file. There are no other services.

```mermaid
flowchart TB
  browser[Browser] -->|pages, forms| pages[src/app pages: React Server Components]
  browser -->|fetch| api[src/app/api: REST route handlers]
  pages --> actions[src/server/actions: Server Actions]
  pages --> services
  actions --> services[src/server/services: business rules]
  api --> services
  services --> lib[src/lib: pure logic]
  services --> db[(SQLite: data/forgeops.db)]
  api --> tools[src/server/tools.ts: optional real CLIs]
  api --> ai[src/server/ai: optional providers]
  seed[src/seed: starter content] --> db
```

## Layout

| Path | Contents | Rule |
|---|---|---|
| `src/app` | Pages and API routes | No business rules here. Pages read through services and submit through actions |
| `src/components` | Shared UI. `ui/` holds primitives | No database access |
| `src/server/services` | One file per module: all reads, writes and rules | Every function takes an optional `db` argument, which is how tests run against a temporary database |
| `src/server/actions` | Thin `"use server"` wrappers: read the form, call a service, return `{ok, message}` or `{ok: false, error}` | Never throw to the client |
| `src/server/ai` | Provider layer for the optional assistant | The rest of the app never imports it except Settings and the Assistant page |
| `src/server/tools.ts` | Runs `docker compose config`, `terraform fmt`, `hadolint` when installed | Fixed binaries, fixed arguments, no shell |
| `src/lib` | Pure functions: spaced repetition, scoring, priorities, CIDR, checkers, generators | No I/O. This is where most unit tests point |
| `src/db` | Drizzle schema and connection | |
| `src/seed` | Starter roadmap, labs, projects and questions as TypeScript | Matched by slug so content can be refreshed safely |
| `drizzle/` | Generated SQL migrations | Never edit a migration that has been applied |
| `tests/`, `e2e/` | Vitest suites and Playwright specs | |

## Request flow

**Reading.** A page is a server component. It calls a service function, which queries SQLite synchronously and returns plain objects. Every route is rendered on each request (`export const dynamic = "force-dynamic"` in the root layout), so pages always show current data. Next.js Cache Components and partial prefetching are turned off in `next.config.ts`: with one user and a local file there is nothing to gain from caching.

**Writing from the interface.** Forms use `ActionForm` (`src/components/ui/action-form.tsx`), which calls a Server Action. The action parses the form, calls a service and returns an `ActionResult`. On success it calls `revalidatePath("/", "layout")` so every derived figure refreshes. On failure the form keeps what was typed and shows the service's message inline and as a toast. A success message is only ever produced after the service call has returned.

**Writing from outside.** `src/app/api` exposes REST endpoints for scripts and for the parts of the interface that need `fetch` (uploads, import, the workbench, the assistant). Every handler is wrapped by `route()` in `src/server/api.ts`, which converts errors to JSON with a proper status code and rejects cross-site write requests.

## Rules each module enforces

These live in the services, so they hold for the interface, the API and tests alike.

| Rule | Where |
|---|---|
| A skill cannot be set to competent until all criteria are ticked, the skill quiz is passed (when 3 or more questions are linked) and a linked lab is completed (when labs are linked) | `learning.evaluateGate`, `learning.setSkillStatus` |
| Marking a resource as read never changes a skill's status | `learning.setResourceCompleted` |
| Reopening a criterion on a competent skill, or failing its quiz below 60%, moves it to needs revision | `learning.setCriterion`, `interview.finishAttempt` |
| Prerequisites and task dependencies cannot form a cycle | `learning.addPrerequisite`, `projects.addTaskDependency` |
| A lab that creates billable resources cannot start without acknowledgement | `labs.startAttempt` |
| A lab completes only with every validation check ticked, a reflection and a self-rating | `labs.completeAttempt` |
| Completing a lab logs practice on each linked skill, promotes not-started or learning skills to practising, and adds evidence to each linked project milestone | `labs.completeAttempt` |
| A project row that needs evidence counts toward the score only when ticked and evidenced. Automatic rows are checked from project data | `lib/project-score.ts` |
| A task cannot start while a task it depends on is open. A milestone cannot close with open tasks. A project cannot complete without a repository link and all milestones done | `projects.setTaskStatus`, `setMilestoneStatus`, `updateProjectMeta` |
| Answers are scored on the server. Written answers are scored from the rubric points ticked (75% correct, 40% partial) | `interview.recordAnswer`, `lib/srs.ts` |
| Every answer reschedules its question: wrong 1 day, partial 2 days, correct 7, 14, 30, 60 days | `lib/srs.ts` |
| Weak areas open below 60% on latest answers (or a lab self-rating of 2 or less) and clear at 75% | `interview.recomputeWeakAreas` |
| A resume bullet from a project can be saved only while its requirement is verified, and never with an unfilled `[placeholder]` | `career.saveBullet` |
| Import replaces data only after writing a backup, inside one transaction, and only with explicit confirmation | `data.importAll`, `api/import` |
| The stored AI key is encrypted, never returned to the browser and never exported | `server/secrets.ts`, `ai/service.ts`, `data.exportAll` |

## How modules share data

```mermaid
flowchart LR
  lab[Lab attempt completed] --> hist[Skill practice history]
  lab --> promote[Skill status: practising]
  lab --> ev[Evidence on project milestone]
  lab --> weak[Weak areas]
  quiz[Assessment finished] --> srs[Question review dates]
  quiz --> weak
  quiz --> gate[Skill competency gate]
  crit[Criteria ticked] --> gate
  gate --> cert[Certification domain coverage]
  req[Requirement verified with evidence] --> score[Project quality score]
  req --> gap[Job description gap analysis]
  req --> bullets[Resume bullets]
  gate --> gap
  weak --> prio[Daily priorities]
  srs --> prio
  apps[Applications and interview stages] --> prio
  score --> progress[Command Centre progress]
  gate --> progress
```

Nothing is stored twice. Readiness, scores, coverage and priorities are computed from attempts, checklists and evidence each time a page loads. The two exceptions are deliberate: `weak_areas` is a summary rebuilt after every assessment and lab, and `progress_snapshots` records one row per day so the trend chart has history.

## The priority engine

`src/lib/priorities.ts` is a pure function from a snapshot of open work to a ranked list. Each kind of item has a base score (an interview this week 86 to 100, an exam within 30 days, overdue follow-ups, due reviews, labs in progress, skills ready for their quiz, revision, weak areas, skills in progress, project tasks, new skills, housekeeping). Every suggestion carries the reason it was chosen and a stable key so it cannot be added to a plan twice. New skills are suggested only while fewer than three are in progress. `dashboard.buildSnapshot` gathers the inputs.

## The optional AI layer

`src/server/ai` defines an `AiProvider` interface with three implementations: Anthropic through the official SDK, any OpenAI-compatible chat endpoint over HTTP, and a local Ollama server. `service.ts` holds settings, builds the context block from platform data (never name, employer or pay) and runs one of eight tasks defined in `tasks.ts`. The Assistant page shows exactly which data a task would send before anything is sent.

With the assistant off, nothing in `src/server/ai` runs. Priorities, gap analysis, bullets and the workbench are all deterministic code.

## Extending

**Add a lab, skill, question or project to the starter content.** Edit the file in `src/seed`, keep the slug unique, run `npm run db:seed`. Existing progress is untouched. The seed fails loudly if a reference (a prerequisite, a linked skill or lab) does not exist.

**Change the schema.** Edit `src/db/schema.ts`, run `npm run db:generate`, review the SQL written to `drizzle/`, and add the table to the `TABLES` list in `src/server/services/data.ts` in dependency order so export and import include it. Migrations are applied automatically at start-up.

**Add a workbench checker rule.** Add it to the relevant file in `src/lib/workbench` with a new rule id, and a test in `tests/unit/workbench.test.ts`.

**Add an AI provider.** Implement `AiProvider`, register it in `PROVIDERS` in `ai/service.ts` and add its id to `PROVIDER_IDS`.

**Add a page.** Create it under `src/app`, add it to `src/lib/nav.ts`. The navigation test walks that list, so a broken page fails the end-to-end suite.

## Next.js 16 notes

This version differs from older Next.js in ways that matter here: `params` and `searchParams` are promises, and middleware is called proxy. `AGENTS.md` at the repository root tells coding agents to read the documentation bundled at `node_modules/next/dist/docs` before changing framework-level code. Do the same when in doubt.
