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

## Phase 3: Command Centre and Learning Engine (15–16 Nov 2026)

**Done**
- Service layer for every module (`src/server/services`), each function taking an optional `db` so tests can run against a temporary database.
- Learning: roadmap view, skill pages, competency gate, criteria, notes, resources, assignments, prerequisites with cycle detection, revision schedule, custom skills and areas.
- Certifications: domain-to-skill mapping, weighted coverage, practice assessments.
- Command Centre: four measured progress figures, daily progress snapshots, deterministic priority engine, daily plan, weekly objectives, deadlines, analytics, activity feed.
- Design system reworked from a user-supplied reference: navy surfaces, score tiles, icon tabs, trend card, activity feed. No emoji icons, no invented numbers.

**Decisions**
| Decision | Reason |
|---|---|
| Competence is gated by criteria, quiz and lab | The brief required that finishing a course must not mark a skill competent |
| Prerequisites warn but do not block competence | They guide what to start next; blocking would punish people who already have the experience |
| Progress is four counts averaged, each explained on hover | The brief ruled out arbitrary percentages |
| One `progress_snapshots` row per day | Gives the trend chart real history without estimating the past |
| Chart colours taken from a validated palette | Checked for colour-blind separation on both themes |

## Phase 4: Lab Engine and Project Factory (16 Nov 2026)

**Done**
- 29 labs across Linux, networking, Git, Docker, Terraform, Azure, Kubernetes, CI/CD and monitoring, each with steps, commands, expected results, validation checks and troubleshooting.
- Attempts with step and check tracking, working notes, evidence (links, notes, files), reflection, self-rating.
- Completing a lab updates skill practice history, promotes the skill to practising, adds evidence to linked project milestones and recalculates weak areas.
- 3 flagship and 5 suggested projects with requirements, milestones, dependent tasks, testing, security, documentation and rubric checklists.
- Quality score from verified rows only, README and architecture document generation.

**Decisions**
| Decision | Reason |
|---|---|
| The app never runs lab commands | The brief forbids destructive automation and unapproved cloud spend |
| Labs with a cost note need a ticked acknowledgement | Explicit approval before anything billable |
| Rows that need evidence earn nothing until evidence exists | A score built on unverified ticks would be a subjective claim |

## Phase 5: Interview Engine and Career Tracker (16 Nov 2026)

**Done**
- 125 questions in 14 categories with model answers and rubrics. Practice, adaptive, due-review, timed, mock, skill-quiz and certification modes.
- Session runner with shuffled options, self-marking against the rubric, a countdown and resume after leaving.
- Spaced repetition (1, 2, 7, 14, 30, 60 days), readiness by category, weak-area tracking.
- Applications, companies, job descriptions, skill extraction, evidence-based gap analysis, interview stages, resume versions, bullet bank, goals, compensation with an in-hand estimator, CSV import and export.

**Decisions**
| Decision | Reason |
|---|---|
| The spaced-repetition intervals match the user's existing quiz log | Familiar schedule, no relearning |
| Skill extraction uses a fixed dictionary | Works offline and without AI; results are explainable |
| Bullets come only from verified requirements, with `[placeholders]` for numbers | Nothing is fabricated; the user supplies measurements |

## Phase 6: DevOps Workbench (16 Nov 2026)

**Done**
- YAML validator and formatter (real parser), Dockerfile, Compose, Kubernetes and Terraform checkers (static analysis), GitHub Actions and Azure DevOps generators, CIDR calculator, Linux and Bash references.
- Optional real tools (`docker compose config`, `terraform fmt`, `hadolint`) run with fixed arguments on a temporary file when installed. Every result is labelled real tool or static analysis.

**Defects found and fixed**
- Terraform checker read block labels from text with string contents stripped, producing a false “declared more than once”. Now reads the original line.
- Added a rule for a secret-looking variable with a literal default.

## Phase 7: AI assistant (16 Nov 2026)

**Done**
- Provider interface with Anthropic (official SDK), OpenAI-compatible and Ollama implementations.
- Eight tasks grounded in platform data, with a preview of exactly what is sent. Name, employer and pay are never included.
- Key encrypted with AES-256-GCM, never returned to the browser, never exported. Off by default.

**Not verified**
- No call was made to a real provider. The request and response handling is tested against local stand-in servers only.

## Phase 8: Testing and fixes (16 Nov 2026)

**Done**
- 147 Vitest tests (66 unit, 12 database, 52 integration, 17 API), 32 Playwright end-to-end tests, and a 6-step restart persistence check. All passing. Details and the list of what is not tested are in `docs/TESTING.md`.
- The end-to-end suite runs against a production build with its own empty database and drives the installed Chrome.

**Defects found and fixed**
- No success feedback when an action removed its own form (completing a lab, starting an attempt, deleting a row).
- Sideways scrolling at phone width on the Command Centre and Settings.
- Missing favicon producing a console 404 on every page.
- Multi-document YAML reformatting added an empty document.
- Follow-ups outranked interview preparation.
- Application page offered to save a bullet that was already saved.

**Environment problem**
- Free disk space fell to about 450 MB mid-run because the development cache (`.next/dev`) had grown to 656 MB, and tests began failing with “unable to open database file”. Cleared the cache and the npx cache entries this session had created; space recovered to 3.2 GB. The user's global npm cache (3.1 GB) was left alone.

## Phase 9: Documentation and handover (16 Nov 2026)

**Done**
- README, architecture, database, backup, testing, deployment, troubleshooting and roadmap documents; `.env.example`; `TODO.md`.
- Scripts: `db:backup`, `db:restore`, `db:seed`, `import:tracker`, `verify:restart`.
- Dockerfile and compose file, written but not built.
- The existing `applications/tracker.csv` imported into the real database: 124 rows read, 123 applications created, one merged with an earlier row for the same job link, 100 companies. The CSV was not modified.
- Production server checked against the real database: all key pages returned 200.

**Outstanding**
- See `TODO.md`. The two that matter most: the Docker image is unbuilt, and no AI provider has been called for real.

## Follow-up: macOS launcher (19–20 Nov 2026)

**Done**
- `ForgeOps.app`, a double-click launcher modelled on the existing Job Hunt HQ app: starts the production server in the background if it is not already running, waits for `/api/health`, then opens the browser. It checks that the process on the port really is ForgeOps, and shows a clear message if Node.js, the build or the folder is missing.
- Source in `scripts/macos` (launcher script, icon SVG, icon build script, app creation script) and `npm run app:mac` to create the app anywhere.

**Verified**
- Already-running case: opens the browser without starting a second server.
- Cold start with the minimal environment Finder gives an app: the server came up and served the real data in about 11 seconds.
- Opening the app through macOS (`open ForgeOps.app`) completed without errors.

## Fix: launcher failed from a cold start (23 Nov 2026)

**Cause.** Opened from Finder, the launcher runs as its own app, and macOS privacy protection blocked it from the Documents folder, so the server log could not be opened and the server never started ("Operation not permitted"). The earlier tests missed it: the run through `open` hit a server already started from Terminal, which has Documents access, and the cold-start test ran the script directly, not as an app. Regenerating the app on 20 Nov with a new bundle identifier, unsigned, also discarded any permission granted before.

**Fix.**
- `create-app.sh` now signs the app ad hoc with a fixed identifier (`local.forgeops.launcher`), so macOS can remember a permission across regenerations. Finder and iCloud attributes are cleared first because they block signing.
- The launcher checks it can really read and write in the repository before starting, and if not, explains how to grant access and offers to open System Settings, instead of quitting silently.
- The launcher logs each step to `~/Library/Logs/ForgeOps/launcher.log`, outside Documents.

**Lesson.** Test a launcher the way a user starts it: from cold, through Finder or `open`, with nothing already running.

**Follow-up the same day.** Signing alone did not help: ForgeOps never appeared in Files and Folders. Watching the privacy daemon showed why: the request came from `/bin/bash` (`identifier=com.apple.bash`), because the bundle's main program was a shell script, and macOS never prompts for system binaries. `create-app.sh` now builds an AppleScript applet (a real program) that runs `launch.sh`. The request is then attributed to `local.forgeops.launcher`, macOS shows its prompt, and the answer is remembered. Verified with real `open` launches from cold: the first showed the prompt and started after Allow; the second started in 3 seconds with no prompt.

## Desktop app for Mac and Windows (23 Dec 2026)

**Done**
- `desktop/`: an Electron app that opens ForgeOps in its own window, modelled on the LifeOS desktop app. It starts a standalone build of the ForgeOps server bundled inside the app, on 127.0.0.1 only, using Electron's own Node.js, so nothing needs installing. Closing the window quits the app and stops the server; the server also stops if the app dies, because it watches a pipe the app holds open.
- Data lives in the system's app-data folder (`~/Library/Application Support/ForgeOps/data`, `%APPDATA%\ForgeOps\data`), so the app never needs access to Documents and reinstalling never touches it.
- The window only loads the local server; other requests are blocked and website links open in the normal browser. One copy at a time; window size and position remembered; a log and the data folder are reachable from the Help menu.
- `desktop/build.sh` builds the Mac DMG and the Windows installer, outside `~/Documents`. Each runtime contains only that system's database driver binary, and the build stops if any other compiled code is present. Next.js's image optimiser (sharp) is left out: ForgeOps does not use it, and its binary is for one system only.
- `next.config.ts`: `DESKTOP_BUILD=1` builds into `.next-desktop` so it never replaces the `npm start` build; the file-tracing root is pinned to the project, because a stray `package-lock.json` in the home folder had been changing it.
- `/api/health` now also reports `app` and `desktop`, so the desktop app never attaches to a ForgeOps started some other way.

**Verified** (details in `docs/TESTING.md`): type check and 147 tests; the bundled server on its own; the installed Mac app from a cold `open`, a second open, Quit and a terminate signal; the server with the build folder hidden; the Windows installer's contents.

**Not verified**: the Windows app has not been run on Windows.

**Problems met**
- iCloud had moved about 30,000 files of `node_modules` and some source files to the cloud, which stalled a build for over ten minutes. Source files were downloaded again; builds now happen in `~/Library/Caches`.
- The first build stopped on sharp's Mac binary inside the runtime, caught by the check for stray compiled code.
- Electron 45 downloads its binary on first use rather than at install, so the build fetches it explicitly.

## 1.0.1: nothing assumed on a fresh install, and a guided learning flow (23 Dec 2026)

**Reported.** A fresh install on another laptop showed a certification as passed that its user had never taken. The starter data had been written for one person and pre-filled their progress: a certification marked passed (with no date, which the app refuses everywhere else), a job title, a salary target and career goals. The learning section was also hard to follow.

**Fixed: fresh installs assume nothing.**
- The starter data now has every certification as planned, no goals, no salary records and an empty profile.
- A welcome step (`/setup`) asks for name, current and target role, study hours, certifications (Passed needs a date, and not one in the future) and an optional salary goal. The Command Centre shows a welcome card until it is completed or skipped; Settings links back to it.
- Databases created before this change are marked as set up when opened, so existing users never see the welcome step.

**Fixed: the learning flow.**
- The Learning page leads with one "Start here" / "Continue where you left off" card for the next skill, then a compact progress card. Areas fold away, opening only where work is under way, and locked skills say what they wait for. "Focus on this area" now explains what it does. Adding skills and areas moved into "Customise the roadmap".
- Each skill page is three numbered steps, Learn, Practise and Prove it, with the current step highlighted and a button to move on. Previously the page opened with the competency gate and you set a six-option status by hand. Editing tools (status override, checklist, links, prerequisites, details) are in a folded "Edit this skill" section. A "Next on the roadmap" link and a plain "Where this fits" panel replace the prerequisites editor in the sidebar.
- "Assessment pending" is now "Ready to check". The rules for competency are unchanged.

**Verified:** type check; 155 unit and integration tests (new: fresh-install defaults, welcome-step rules, the existing-database path, next skill); 34 end-to-end tests (new: the guided steps, first run); the packaged Mac app on an empty database (welcome card, nothing passed) and on the real database (no welcome card, 123 applications intact). The first install exposed that opening an existing database skipped the "already set up" marker; it was fixed and given its own test before release.

## 1.0.2: light and dark mode (23 Dec 2026)

**Before.** Light mode existed but was an unlabelled sun icon in the sidebar, there was no way to follow the computer's setting, and the desktop window's title bar stayed dark.

**Done.**
- A System / Light / Dark switch at the bottom of the sidebar and, with words, in a new Appearance card at the top of Settings. System is the default: no theme is forced and the colours follow the computer through `prefers-color-scheme`, switching live when it changes. The choice is kept in the `theme` cookie (an old `light` or `dark` value still works).
- The desktop app reads the same cookie and sets Electron's `nativeTheme`, so the title bar and the background shown while a page loads match the page.
- Contrast: a script measured every text element against its real background on 21 pages in both themes (42 page views). Faint grey text was 3.4 to 3.9:1 in both themes and the light accent 4.25:1, under the 4.5:1 needed for small text. The faint grey, muted grey, accent and badge colours were adjusted, and two counters moved to a darker grey; the re-run found nothing under the threshold. The current step number on a skill page was white on orange in dark mode (2.6:1) and now uses the accent's own text colour.

**Verified:** 155 unit and integration tests; 34 end-to-end tests (new: System follows the computer, Light and Dark survive a reload, the Settings switch; two older tests updated for the new switch); the installed Mac app switched to Light, with the title bar following.

## 1.0.4 (unreleased): search, quicker Workbench, and a safety pass (25 Dec 2026)

**Why.** Ideas carried over from building a large browser-tools site (Fernbox): a ⌘K search box, paste-or-drop detection that opens the right tool, starred and recent tools, and a safety pass that feeds every tool hostile input.

**Safety pass first.** A probe fed the Workbench and the CSV export the inputs that had broken the tools site:
- **YAML bombs:** the Compose and Kubernetes checkers (and YAML to JSON) threw on a "billion laughs" file. `yaml-safe.ts` turns it into an error finding.
- **Long numbers:** YAML to JSON turned `1234567890123456789` into `1234567890123456800`. YAML is now parsed with `intAsBigInt`, and `stringifyExact` writes BigInts back as their digits.
- **Secrets:** the checkers only knew secret-sounding names. `secrets.ts` recognises 15 secret formats by shape and adds `SEC001` for anything a checker's own rules missed, without repeating them. Placeholders such as `${VAR}` and `<password>` are ignored.
- **CSV formulas:** the applications export could carry formulas into spreadsheets. Formula-like text now gets a leading `'`, removed on import.
- Already fine: input is capped at 200,000 characters, huge or pathological lines are fast, and `__proto__` keys don't change the app's objects.
`tests/unit/hostile.test.ts` keeps all of these covered (22 tests).

**Search.** `searchEverything` ranks pages, skills (matched with their area, so "terraform state" finds State management), labs, tools, projects, certifications, applications, companies and questions in memory, best first, a few of each. The palette is a native `<dialog>` with keyboard navigation and recents in local storage. It opens with ⌘K, Ctrl+K, / or the sidebar and phone buttons.

**Workbench.** `detect.ts` recognises a file by name, then content. The paste box hands text to the checker through session storage (not the address bar), and the checker checks it on arrival. Checkers accept dropped files up to 200 KB. Stars and recents are kept in local storage; unknown or corrupt entries are dropped, and blocked storage only means empty lists.

**Also found:** macOS had cleared the desktop build folder in `~/Library/Caches` on 24 Dec, and iCloud had offloaded 354 repository files again. Nothing was lost (everything is in git). The files were downloaded and the build folder recreated. `npm run dev` through `npm --prefix` hung once without output, so the preview starts Next.js directly.

**Verified:** type check; 182 unit and integration tests (new: hostile inputs, file detection); 39 end-to-end tests (new: search, paste-to-check with a token caught, stars and recents, YAML bomb message); manual check in the browser at desktop and phone width, with no console errors.

### Same day: 22 tools from Fernbox, linked to skills

**Chosen from Fernbox's 632 tools:** the ones a DevOps learner or job-seeker uses weekly. Image, PDF, video, social and design tools were left out as off-topic.

**How:** each tool is a pure function in `src/lib/workbench/tools/`, rewritten in TypeScript from the Fernbox code, with Fernbox's worked answers carried over as tests. They share one runner (`components/simple-tool.tsx`): input, options, a live result with Copy, file drop, and nothing sent to the server. `tools/index.ts` loads each tool on demand. The catalogue now gives every tool a section and the roadmap skills it supports. `toolsForSkill` feeds the skill page's Practise step, and each tool page links back.

**Kept from the Fernbox safety work:**
- The regex tester runs in a worker that is stopped after 2 seconds, so a pattern like `(a+)+$` can't freeze the window (checked in the browser).
- JSON tools keep big integers exact.
- The YAML converter reports bombs.
- Generators validate every field that is written into YAML.

**Found by the new tests:**
- Hide secrets masked `[AWS KEY ID]` a second time, as `[REDACTED] KEY ID]`.
- The Deployment generator accepted a health path containing a line break, which could add YAML to the file.
Both were fixed, and the hostile sweep now feeds all 22 tools broken, huge and odd input.

**Verified:** 215 unit and integration tests (31 for the tools, including that generated Deployments and Ingresses pass ForgeOps' own Kubernetes validator and that every linked skill exists); 42 end-to-end tests (new: skill → tool → result → back, generator validation, filter, Compensation links; the navigation test opens all 32 tool pages); a browser sweep of every new tool on its sample.

### Same day: what makes Fernbox feel easier, applied to ForgeOps

**Compared side by side:**
- Fernbox opens a tool with its sample and result already showing.
- Its home page leads with one action, and its shortcuts are named after goals.
- Its navigation is small, and every result has Copy and Download plus related tools.
- ForgeOps opened tools empty, greeted new users with five 0% scores and a blank chart, had 20 sidebar links, and used names like "Command Centre" and "JD analyser".

**Changed:**
- **Home** leads with the top priority as "Your next step", then quick actions, then the scores. The chart appears after three days of data.
- The **Planner** moved into Home's "Today's plan" tab, with day navigation and recent days; `/plan` redirects there.
- **Career** is one "Job search" entry. `app/career/layout.tsx` adds section tabs, and each page keeps its own address and stays in search.
- **Tools** open with their sample filled in, or checked for the checkers, with Clear, Copy and Download (`DownloadButton`), plus related tools (`relatedTools`: shared skills first, then the same section).
- **Plain names** throughout.

**Verified:** 215 unit and integration tests; 42 end-to-end tests (two updated for the new wording and the next-step card); browser check of Home, Today's plan through `/plan`, Job search tabs, tools opening with results, and related tools; README screenshots retaken from an empty demo database.

