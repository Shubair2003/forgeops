# Running ForgeOps

ForgeOps is designed to run on your own computer. This guide covers running it every day, running it in Docker, and what to consider before exposing it to anything other than localhost.

## Every day, on your machine

```bash
npm run build
```

```bash
npm start
```

Open http://127.0.0.1:3000. A production build starts in about a second and uses far less memory than the development server.

Change the port with `PORT`:

```bash
PORT=4000 npm start
```

After pulling an update: `npm install`, `npm run build`, `npm start`. Database migrations are applied automatically at start-up.

### A double-click launcher on macOS

`npm run app:mac` creates `ForgeOps.app`, which starts the production server in the background when needed and opens ForgeOps in the browser. See the README for details. It is the simplest way to run ForgeOps day to day, and it was tested both when the server is already running and from a cold start.

### Starting it automatically at login on macOS

The launcher above starts ForgeOps when you open it. To have it running from the moment you log in instead, use a LaunchAgent.

Create `~/Library/LaunchAgents/local.forgeops.plist`, replacing both paths (find Node's with `which node`):

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>local.forgeops</string>
  <key>WorkingDirectory</key><string>/absolute/path/to/forgeops</string>
  <key>ProgramArguments</key>
  <array>
    <string>/absolute/path/to/node</string>
    <string>node_modules/next/dist/bin/next</string>
    <string>start</string>
    <string>-H</string><string>127.0.0.1</string>
    <string>-p</string><string>3000</string>
  </array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardErrorPath</key><string>/tmp/forgeops.err.log</string>
  <key>StandardOutPath</key><string>/tmp/forgeops.out.log</string>
</dict>
</plist>
```

```bash
launchctl load ~/Library/LaunchAgents/local.forgeops.plist
```

Stop it with `launchctl unload` on the same file. This configuration has not been tested as part of the build: check the logs if it does not start.

## Docker (optional)

A `Dockerfile` and `compose.yaml` are included. **They were written but not built or run**, because the Docker daemon was not available on the development machine and free disk space was very limited. Treat them as a starting point and expect to adjust.

```bash
docker compose up -d --build
```

What the setup does:

- Builds a standalone Next.js server in a multi-stage image and runs it as a non-root user.
- Stores all data in a named volume mounted at `/app/data`.
- Publishes the port on `127.0.0.1` only.
- Uses the image's own health check against `/api/health`.

Back up from the container with:

```bash
docker compose exec forgeops node -e "fetch('http://127.0.0.1:3000/api/backup').then(r=>console.log(r.status))"
```

The snapshot is written into the volume under `backups/`. Copy the volume or use `docker compose cp forgeops:/app/data ./data-backup`.

Things most likely to need attention on first build: `better-sqlite3` needs a prebuilt binary for the image's platform (the image uses Debian slim so the standard glibc prebuild applies), and the standalone output must include the `drizzle/` migrations directory, which the Dockerfile copies explicitly.

## Security

ForgeOps has **no login**. It assumes one trusted user on one machine. The defaults protect that assumption:

- `npm run dev` and `npm start` bind to `127.0.0.1`, so other devices on your network cannot reach it.
- Write requests to the API are rejected when they come from another website (`Origin` and `Sec-Fetch-Site` are checked), so a page you visit cannot quietly change or wipe your data.
- Uploaded files are stored under generated names, limited to a list of safe types and 10 MB, and served with `nosniff` and a sandboxing Content-Security-Policy.
- Workbench tools run fixed binaries with fixed arguments on a temporary file, never through a shell, and never build, apply or start anything.
- A stored AI key is encrypted at rest, never sent to the browser and never exported.

Do not expose ForgeOps to the internet or a shared network as it is. If you want to reach it from another device, the safe options are:

- an SSH tunnel: `ssh -L 3000:127.0.0.1:3000 your-machine`, or
- a private network such as Tailscale, plus a reverse proxy that adds authentication.

Putting it behind a public reverse proxy without authentication would give anyone full read and write access to your career data.

## Environment variables

All are optional. See `.env.example`.

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | 3000 | Port for `dev` and `start` |
| `FORGEOPS_DATA_DIR` | `./data` | Where the database, uploads, backups and key live |
| `FORGEOPS_DB_PATH` | `<data dir>/forgeops.db` | A specific database file |
| `FORGEOPS_MIGRATIONS_DIR` | `./drizzle` | Where migration files are read from |
| `FORGEOPS_AI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` | unset | AI key used when none is stored in Settings |
| `FORGEOPS_SECRET` | unset | Passphrase for encrypting a stored AI key, in place of `data/secret.key` |
| `BUILD_STANDALONE` | unset | Set to 1 at build time to produce the standalone server used by Docker |
