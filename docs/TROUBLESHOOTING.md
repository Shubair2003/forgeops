# Troubleshooting

## The app will not start

**`Error: Cannot find module 'better-sqlite3'` or “Could not locate the bindings file”**
The native SQLite driver did not install for your Node version. Reinstall it:

```bash
npm rebuild better-sqlite3
```

Recent npm versions do not run install scripts until they are approved. If the rebuild does nothing, approve the package and rebuild:

```bash
npm install-scripts approve better-sqlite3
```

```bash
npm rebuild better-sqlite3
```

Compiling needs Xcode Command Line Tools on macOS (`xcode-select --install`) or `build-essential` and `python3` on Linux.

**`EADDRINUSE: address already in use :::3000`**
Something else is using the port. Start on another one with `PORT=3001 npm start`, or find the process with `lsof -i :3000`.

**`SqliteError: unable to open database file`**
The data directory is not writable, or the disk is full. Check `df -h .` and the permissions on `data/`. This error was seen during development when free space dropped below about 500 MB.

**`SqliteError: database is locked`**
Another process holds a write lock for longer than five seconds, usually a second copy of the app or a `sqlite3` shell with an open transaction. Close the other process.

**“Profile row is missing. Run `npm run db:seed`.”**
The database exists but was never seeded (for example a restored file from elsewhere). Run `npm run db:seed`.

**ForgeOps.app does nothing, or says it needs access to your Documents folder**
macOS protects the Documents folder. The first time you open ForgeOps, macOS asks whether ForgeOps may access files in your Documents folder: click Allow. If you clicked Don't Allow, open System Settings, then Privacy & Security, then Files and Folders, find ForgeOps and switch on Documents Folder.

- The app is an AppleScript applet that runs `Contents/Resources/launch.sh`. It has to be: when an app's main program is a shell script, macOS attributes the request to `/bin/bash`, never prompts, and ForgeOps does not appear in Files and Folders at all.
- Recreating the app with `npm run app:mac` keeps the same signed identity, so the permission normally survives. If it stops working after recreating the app, check the setting again.
- The launcher writes what it did to `~/Library/Logs/ForgeOps/launcher.log`, which is outside Documents and readable even when access is blocked.

## Pages

**A page shows “Something went wrong on this page”**
The message underneath is the actual error, and the server terminal has the stack trace. Your data has not been changed. Choose Try again; if it repeats, restore the most recent snapshot from Settings → Backups.

**Numbers look stale**
Every page is rendered on each request, so a reload shows current data. If a figure still looks wrong, it is computed, not stored: see the rule tables in [ARCHITECTURE.md](ARCHITECTURE.md) for how each one is derived.

**“cannot be marked competent yet”**
That is the competency gate working. The message lists what is missing. Open the skill and look at the Competency gate card.

**A lab will not complete**
Every validation check must be ticked, the reflection needs at least 20 characters, and a self-rating is required. The error names the first unticked check.

**A task will not start**
It depends on a task that is not done. The error lists the blockers, and the task row shows them after “After:”.

**The trend chart says “The trend starts today”**
The chart needs at least two days of history. One point is recorded per day the app is opened.

## Development server

**The `.next` directory is very large**
The development cache grew past 600 MB during this build. It is safe to delete while the server is stopped:

```bash
rm -rf .next
```

**Type errors mentioning `.next/dev/types`**
Generated files were being rewritten while the type check ran. Run `npm run typecheck` again.

**Changes to `src/db/schema.ts` have no effect**
Generate and apply a migration: `npm run db:generate`, then restart.

## Tests

**`npm run test:e2e` fails to launch a browser**
The suite drives the installed Google Chrome. Install Chrome, or change `channel` in `playwright.config.ts` and run `npx playwright install chromium` (about 300 MB).

**End-to-end tests fail on a port conflict**
They start their own server on port 3200. Stop anything using that port.

**Tests fail with “unable to open database file”**
Free disk space is too low for the temporary databases. Clear `.next` and try again.

## Workbench

**A checker says “Static analysis”**
The real tool is not installed. The result is still useful but is not a substitute for the tool. Install `docker` (for Compose), `terraform` or `hadolint`, restart the app, and the Workbench page will list them as detected and use them.

**The Terraform formatter changed something unexpectedly**
The built-in formatter is an approximation of `terraform fmt`. With Terraform installed the real formatter is used instead.

## Assistant

**“The AI assistant is turned off”**
It is off by default. Turn it on in Settings → AI assistant.

**“No API key is configured for this provider”**
Paste a key in Settings, or set `FORGEOPS_AI_API_KEY` in `.env.local` and restart. Ollama needs no key.

**“The stored API key could not be decrypted”**
`data/secret.key` or `FORGEOPS_SECRET` changed after the key was saved. Enter the key again.

**“Could not reach Ollama”**
Start Ollama and pull a model (`ollama pull llama3.1`), or correct the base URL in Settings.

## Data

**I imported the wrong file**
Settings → Backups lists a `pre-import` snapshot taken immediately before. Restore it.

**I want to start again from nothing**
Stop the app, move the `data` directory somewhere safe, and start the app. A new database with the starter content is created.

## Still stuck

Run the checks in order and read the first failure:

```bash
npm run typecheck
```

```bash
npm test
```

```bash
curl -s http://127.0.0.1:3000/api/health
```
