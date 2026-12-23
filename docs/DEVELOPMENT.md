# Developing ForgeOps

How to run ForgeOps from source, the project's commands, and where the browser version keeps its data. For how the code is organised, read [ARCHITECTURE.md](ARCHITECTURE.md); for the desktop app, [DESKTOP.md](DESKTOP.md).

## Run it from source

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

### Build the desktop app

See [DESKTOP.md](DESKTOP.md): `desktop/build.sh mac`, `win` or `all`.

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

Copy the whole `data` directory to back everything up. Settings also offers a JSON export, a database download and one-click backup and restore. See [docs/BACKUP.md](BACKUP.md).
