# ForgeOps

A personal DevOps career operating system. One local app for the whole path from "learning Azure" to "offer in hand": a roadmap with measurable skills, hands-on labs, portfolio projects, interview practice, a job application tracker and a set of everyday DevOps utilities.

Everything runs on your own machine against a single SQLite file. No account, no cloud service and no AI subscription is needed.

ForgeOps is a personal project by Basheer Ahmed Shubair. I built it for my own use while working towards a DevOps role, and I'm sharing it as it is in case it helps someone on the same path. It is not a product and comes with no support or warranty, but issues and suggestions are welcome.

## Download

Get the latest installer from the [Releases page](https://github.com/Shubair2003/forgeops/releases/latest):

| System | File | First open |
|---|---|---|
| Mac with Apple silicon (M1 or newer) | `ForgeOps-<version>-mac-arm64.dmg` | Drag ForgeOps to Applications. The app is not notarised by Apple, so the first time right-click it, choose **Open**, then **Open** again |
| Windows 10 or 11, 64-bit | `ForgeOps-Setup-<version>-windows-x64.exe` | The installer is not code-signed, so Windows SmartScreen may warn: choose **More info**, then **Run anyway**. No administrator password is needed |

The desktop app needs nothing else installed. Your data stays on your computer, in `~/Library/Application Support/ForgeOps` on a Mac or `%APPDATA%\ForgeOps` on Windows. Intel Macs and Linux are not packaged; run it from source instead (below). The Windows build has been checked but not yet tested on a Windows PC, so please open an issue if something goes wrong.

## What makes it different from a checklist

ForgeOps only counts what can be checked.

- A skill becomes **competent** when its completion criteria are ticked, its quiz is passed and a linked lab is completed. Finishing a course or reading a resource never changes a skill's status.
- A lab is **complete** when every validation check is ticked and a reflection is written.
- A project's **quality score** counts checklist rows that are verified. A row that needs evidence earns nothing until evidence is attached.
- **Interview readiness** is the number of questions answered correctly the last time they were asked.
- Job-description **gap analysis** compares the advert with competent skills, completed labs and verified project requirements, not with what a profile claims.
- Resume **bullets** are offered only for verified project work, and numbers are never invented.

## Modules

| Module | What it does |
|---|---|
| Command Centre | Measured progress, ranked daily priorities with reasons, daily plan, weekly objectives, deadlines, trends |
| Learning | Azure-first roadmap of 15 areas and 70 skills with prerequisites, criteria, notes, resources, assignments and revision schedules |
| Certifications | AZ-900, AZ-104 and AZ-400 with exam domains mapped to roadmap skills |
| Labs | 29 step-by-step labs with validation checklists, troubleshooting, cost warnings, evidence and reflection |
| Projects | 3 flagship and 5 suggested portfolio projects with milestones, dependent tasks, checklists, evidence and README generation |
| Interview | 125 questions with model answers and rubrics, practice, timed and mock sessions, spaced repetition, weak-area tracking |
| Career | Applications, companies, job descriptions, gap analysis, interview stages, resume versions, compensation, goals |
| Workbench | YAML, Dockerfile, Compose, Kubernetes and Terraform checkers, pipeline generators, CIDR calculator, command references |
| Assistant | Optional AI help (Anthropic, any OpenAI-compatible API, or local Ollama). Off by default |

## Quick start

Requirements: Node.js 22.12 or newer and npm. Nothing else.

```bash
npm install
```

```bash
npm run dev
```

Open http://127.0.0.1:3000. The first start creates `data/forgeops.db`, applies the migrations and loads the starter content.

For everyday use, a production build starts faster and uses less memory:

```bash
npm run build
```

```bash
npm start
```

To use a different port, set `PORT`, for example `PORT=4000 npm start`.

### Desktop app for Mac and Windows

ForgeOps also comes as a desktop app with its own window, needing nothing installed first. Closing the window quits it completely. Build it with `desktop/build.sh` (`mac`, `win` or `all`); the installers land in `desktop/dist`. See [docs/DESKTOP.md](docs/DESKTOP.md) for installing, where data is kept and how it works.

### Open it with a double-click (macOS)

After `npm run build`, create a launcher app:

```bash
npm run app:mac
```

This puts `ForgeOps.app` in the folder above the repository. To put it somewhere else, pass the folder: `npm run app:mac -- ~/Applications`. Double-click it to start ForgeOps in the background (if it isn't already running) and open it in your browser. No Terminal window stays open. Drag it to the Dock to keep it one click away.

- The first time, macOS asks whether ForgeOps may access files in your Documents folder. Click Allow.
- The server keeps running after you close the tab, and stops when you log out or restart. To stop it sooner, quit `node` in Activity Monitor.
- If it cannot start, it shows a message saying why. Server output goes to `data/server.log`.
- The app remembers where the repository is. If you move the repository, run `npm run app:mac` again.

The launcher's source is in `scripts/macos`: `create-app.sh` builds a small AppleScript app that runs `launch.sh`, which does the work; `icon.svg` is the icon, and `build-icon.sh` rebuilds `AppIcon.icns` from it.

The server listens on 127.0.0.1 only. ForgeOps has no login, so it is not reachable from other machines unless you change that deliberately (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)).

### Personal details

The starter profile contains only what is common to the roadmap. To pre-fill your own details on first start, create `data/profile.local.json` before starting the app:

```json
{
  "name": "Your Name",
  "employer": "Your employer",
  "location": "Your city",
  "careerStart": "2024-01-15",
  "noticePeriodDays": 30,
  "weeklyStudyHours": 8,
  "currentCtcLpa": 6,
  "targetCtcLpa": 12,
  "targetDate": "2027-06-30"
}
```

The `data` directory is ignored by git, so nothing personal enters the repository. You can also edit everything later under Settings.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Development server with hot reload |
| `npm run build` then `npm start` | Production build and server |
| `npm test` | Unit, database, integration and API tests |
| `npm run test:e2e` | End-to-end browser tests (builds first, uses installed Chrome) |
| `npm run typecheck` | TypeScript check |
| `npm run db:backup` | Write a snapshot to `data/backups` |
| `npm run db:restore -- <file>` | Restore a snapshot |
| `npm run db:seed` | Re-apply starter content without touching your progress |
| `npm run db:generate` | Create a migration after changing `src/db/schema.ts` |
| `npm run import:tracker -- <csv>` | Import applications from a CSV file |
| `npm run verify:restart` | Prove data survives a server restart |
| `npm run app:mac` | Create `ForgeOps.app`, a double-click launcher for macOS |

## Your data

- Database: `data/forgeops.db`
- Uploaded evidence: `data/uploads/`
- Backups: `data/backups/`
- Encryption key for a stored AI key: `data/secret.key`

Copy the whole `data` directory to back everything up. Settings also offers a JSON export, a database download and one-click backup and restore. See [docs/BACKUP.md](docs/BACKUP.md).

## Documentation

| Document | Contents |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Structure, data flow, the rules each module enforces, how to extend |
| [docs/DATABASE.md](docs/DATABASE.md) | Schema, relationships, migrations |
| [docs/BACKUP.md](docs/BACKUP.md) | Backup, restore, export, import, moving to another machine |
| [docs/TESTING.md](docs/TESTING.md) | Test suites, how to run them, latest results |
| [docs/DESKTOP.md](docs/DESKTOP.md) | Desktop app for Mac and Windows: installing, data, building |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Running permanently, Docker, security notes |
| [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | Common problems and fixes |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Known limitations and future work |
| [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md) | What was built in each phase and why |
| [TODO.md](TODO.md) | Outstanding tasks by priority |

## Honest limits

- The Dockerfile and Kubernetes checkers and the Terraform helper are static analysis written for this app. They are labelled as such in the interface and do not replace hadolint, `kubectl --dry-run=server`, `terraform validate` or a security scanner. When `docker compose`, `terraform` or `hadolint` is installed, the app uses the real tool as well and says so.
- Labs never run commands for you and never create cloud resources. Labs that cost money say so and require a confirmation before an attempt can start.
- The AI providers are tested against local stand-in servers. They have not been run against the real provider services from the machine this was built on.
- The Docker image has not been built or run: the Docker daemon was not available during development.
- Certification domain weights were entered from the Microsoft study guides and should be checked against the current guide before booking an exam.
- The in-hand pay estimator uses FY 2025-26 new-regime tax slabs and is an estimate, not tax advice.

## Licence

[MIT](LICENSE). Use it, change it and share it; keep the copyright notice.
