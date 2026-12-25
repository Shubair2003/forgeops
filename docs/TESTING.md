# Testing

## Running the tests

| Command | What it runs | Time |
|---|---|---|
| `npm run typecheck` | TypeScript in strict mode over the whole project | about 10 s |
| `npm test` | Unit, database, integration and API tests (Vitest) | about 5 s |
| `npm run test:e2e` | End-to-end browser tests (Playwright). Builds the app first | about 2 min |
| `npm run verify:restart` | Proves data survives a server restart. Needs `npm run build` first | about 10 s |
| `npm run test:all` | Typecheck, Vitest, then end-to-end | about 3 min |

No test touches your real data. Vitest creates a temporary data directory per test file. The end-to-end suite starts its own server on port 3200 with an empty database in `.e2e/data`, and deletes it at the start of each run.

The end-to-end suite drives the installed Google Chrome (`channel: "chrome"` in `playwright.config.ts`), so no browser download is needed.

## What is covered

### Unit tests: `tests/unit` (66 tests)
Pure logic with no database.

| File | Covers |
|---|---|
| `cidr.test.ts` | Address conversion, ranges, Azure and AWS reservations, splitting, overlaps, sizing, malformed input |
| `core-logic.test.ts` | Dates, spaced repetition, project quality score, job-description extraction, resume bullet ranking, tax and in-hand estimate, CSV, README generation |
| `workbench.test.ts` | YAML, Dockerfile, Compose, Kubernetes and Terraform checkers against good and bad input; every generator option combination parsed as YAML; command references |
| `priorities.test.ts` | Ordering, reasons, limits on starting new work, determinism |

### Database tests: `tests/db` (12 tests)
Migrations apply, every expected table exists, WAL and foreign keys are on, starter content is complete (every skill has criteria, every lab has steps, checks and a cost note where needed, every question has a marking scheme), a fresh install claims no progress, re-seeding is idempotent and never overwrites user state, data survives closing and reopening the connection, foreign keys and unique constraints are enforced, deletes cascade.

### Integration tests: `tests/integration` (52 tests)
Services working together across modules.

| File | Covers |
|---|---|
| `learning.test.ts` | The competency gate end to end: refused, then opened by criteria plus quiz plus lab; reading resources changes nothing; reopening a criterion or failing a quiz withdraws competence; revision intervals; custom skills; circular prerequisites |
| `labs-projects.test.ts` | Cost acknowledgement, completion rules, and the cross-module effects of completing a lab (skill history, status, milestone evidence, weak areas, study time counted once); evidence-backed scoring; task dependencies; milestone and project completion rules |
| `interview-career.test.ts` | Sessions in every mode, server-side scoring, scheduling, weak areas opening and clearing; applications, statistics, follow-ups; CSV import with re-import and note preservation; gap analysis changing only with evidence; bullets only from verified work; Command Centre progress and planning |
| `data-ai.test.ts` | Export excludes the AI key; import round-trips exactly; bad imports change nothing; backup and restore; path traversal refused; encryption; context never contains name, employer or pay; each provider against a local stand-in server, including error mapping |

### API tests: `tests/api` (17 tests)
Route handlers called directly: health, roadmap, summary, skill status with gate refusal, application create, read, list, partial update and delete, validation errors as 400, missing records as 404, cross-site writes refused with 403, every workbench tool, file upload type, size and ownership rules, safe file serving, export and confirmed import, SQLite backup download, generated README, assistant status.

### End-to-end tests: `e2e` (32 tests)
A real browser against a production build.

| File | Covers |
|---|---|
| `01-navigation` | Every sidebar destination, every tab, every workbench tool and detail page renders with no console error or server error; not-found pages; honest zeros and empty states on a fresh install |
| `02-learning-labs` | Competency gate refusal; criteria, resources and notes persist across reload; cost acknowledgement; completing a lab and seeing it on the linked skill, the lab list and the Command Centre; adding a skill with validation that keeps what was typed |
| `03-projects-interview` | Ticked-without-evidence does not score, attaching evidence does; invalid evidence refused; task dependencies; automatic repository row; README download; verified work becomes a resume bullet; a full practice session with marking and review; resuming a session; adding a question |
| `04-career-workbench` | Application with job description and gap analysis; status, stages, statistics and the resulting Command Centre priority; rejected input keeps the form; CSV import twice; analyser and in-hand estimator; CIDR, all five checkers with engine labels, both generators, reference search |
| `05-data-responsive` | Planning a suggested priority; profile editing; assistant reported as not ready without a key; export, backup, import and rejected import; theme toggle; phone layout with the navigation drawer and no sideways scrolling on 21 pages |

### Restart check: `scripts/verify-restart.mjs` (6 checks)
Starts the production server on an empty data directory, writes through the API, stops the process, starts a new one and reads everything back.

## Latest results

Run on 16 November 2026, macOS 27 (arm64), Node 26.12, Chrome stable.

| Suite | Result |
|---|---|
| `npm run typecheck` | Passed, no errors |
| `npm test` | **147 passed**, 0 failed, 10 files |
| `npm run test:e2e` | **32 passed**, 0 failed |
| `npm run verify:restart` | **6 of 6 checks passed** |
| `npm run build` | Succeeded (run as part of the end-to-end suite) |

### Version 1.0.4, unreleased (25 December 2026)

| Check | Result |
|---|---|
| `npm run typecheck` | Passed, no errors |
| `npm test` | **215 passed**, 14 files (new: hostile inputs, file detection, 31 tests for the 22 new tools) |
| `npm run test:e2e` | **42 passed** (new: search, paste-to-check, stars, YAML bomb, skill ↔ tool links, generators, filter; Home and Job search redesign) |
| Browser, desktop and phone width | Search, paste-to-check, stars and all 22 new tools work on their samples; regex time limit stops `(a+)+$` without freezing the page |

### Version 1.0.2 (23 December 2026)

| Check | Result |
|---|---|
| `npm run typecheck` | Passed, no errors |
| `npm test` | **155 passed** |
| `npm run test:e2e` | **34 passed** |
| Text contrast, 21 pages × light and dark | No text under 4.5:1 (3:1 for large text) after the colour changes |
| Installed Mac app | Light chosen in the sidebar: page and title bar both turn light |

### Version 1.0.1 (23 December 2026)

| Check | Result |
|---|---|
| `npm run typecheck` | Passed, no errors |
| `npm test` | **155 passed**, 0 failed, 11 files |
| `npm run test:e2e` | **34 passed**, 0 failed |
| Packaged Mac app on an empty database | Welcome card shown; no certification passed; no goals, salary or role |
| Packaged Mac app on an existing database | No welcome card; data intact; integrity check `ok` |

The Windows installer was rebuilt but, as before, not run on Windows.

### Desktop app (23 December 2026)

After adding the desktop app (and an `app` and `desktop` field to `/api/health`), on macOS 27 (arm64):

| Check | Result |
|---|---|
| `npm run typecheck` | Passed, no errors |
| `npm test` | **147 passed**, 0 failed |
| Bundled server started by `build.sh` with Electron's Node.js on an empty database | Health check and Command Centre both answered; database created |
| Installed Mac app opened with `open`, from cold | Window loaded the real data in about 3–5 seconds; five main pages returned 200 |
| Opening it a second time while running | No second copy started |
| Quit from the ForgeOps menu, and separately a terminate signal | App and server both stopped; port 47320 closed; database integrity check `ok` |
| Bundled server run with the build folder hidden | All pages returned 200, so the app does not depend on the build machine's folders |
| Windows installer contents | 64-bit Windows program, the Windows build of the database driver, migrations and server present |

Not run: the end-to-end suite was not re-run (no page changed), and **the Windows installer has not been run on Windows**.

The type check and tests ran on the build folder's copy of the source, which matched the repository file for file. In the repository itself they stalled, because iCloud had moved most of `node_modules` to the cloud to save space.

The end-to-end suite took five runs to reach a clean pass. The earlier runs are worth recording because they are how the defects below were found.

## Defects found by testing, and fixed

| Found by | Defect | Fix |
|---|---|---|
| Manual API check | Terraform checker reported a false “declared more than once” and missed variable checks, because block labels were read from text with string contents removed | Read block headers and bodies from the original line |
| Unit test | Reformatting multi-document YAML produced an extra empty document | Strip each document's own `---` marker before joining |
| Integration test | An overdue follow-up outranked preparing for an interview three days away | Interview scores raised so one within a week always leads |
| End-to-end | **No success message when an action removed its own form from the page** (completing a lab, starting an attempt, deleting a row). The action succeeded silently | `ActionForm` now reports the result where the action is awaited, not in an effect |
| End-to-end | **Command Centre scrolled sideways by 196 px on a phone**; Settings by 141 px | Grid children may shrink below content width; long header text wraps |
| End-to-end | Browser console 404 for a missing favicon on every page | Added `src/app/icon.svg` |
| End-to-end | An application page offered “Save to bank” for a bullet already saved, which could only fail | Shows “In your bank” instead |
| Test run | “unable to open database file” when free disk space fell under about 500 MB | Cleared the 656 MB development cache; noted in troubleshooting |

Other end-to-end failures in the early runs were faults in the tests themselves (ambiguous selectors, a wrong expected total, checking a URL before navigation finished, reloading before a save completed) and were corrected in the tests.

## Not tested

Stated plainly so nothing here is mistaken for verified:

- **Docker.** The image has never been built. No daemon was available and disk space was short.
- **Real AI providers.** No request was sent to Anthropic, OpenAI or a running Ollama. The provider code is exercised against local stand-in HTTP servers that return responses in each provider's documented shape.
- **Real CLI tools in the workbench.** `terraform`, `hadolint` and a working `docker compose` were not installed, so the code paths that call them ran only as far as detecting their absence. The static analysis paths are fully tested.
- **Lab commands.** The labs were written from knowledge of the tools and reviewed, but not executed.
- **The Windows desktop app.** The installer was built on a Mac and its contents inspected, but it has never been installed or opened on Windows.
- **Browsers other than Chrome**, and screen readers.
- **Large data volumes.** Tested with the starter content and about 125 applications. Queries load whole tables and filter in memory, which is fine at this size.
- **Linting.** ESLint is not installed; type checking is the only static analysis.

## Adding tests

- Pure logic: add to `tests/unit`. No setup needed.
- Anything touching the database: call `freshDatabase()` from `tests/helpers.ts` in `beforeAll` and `cleanup()` in `afterAll`. Pass `db` to service functions.
- Route handlers: import the handler and call it with a `Request`; see `tests/api/routes.test.ts`. `next/cache` is mocked in `tests/setup.ts`.
- Browser flows: add a spec to `e2e`. Specs run in file order on one worker and share a database, so later specs can rely on earlier ones. Prefer role and label selectors, wait for a visible result before reloading, and use the `data-*` hooks already on the pages for state.
