#!/bin/bash
# ForgeOps launcher, installed as ForgeOps.app/Contents/MacOS/launch by create-app.sh.
# Starts the local server in the background (if it isn't already running) and opens ForgeOps
# in your default browser. No Terminal window needed. The server keeps running after the tab
# is closed; it stops when you log out or restart, or when you quit "node" in Activity Monitor.
PORT=3000
URL="http://127.0.0.1:$PORT"
APPDIR="__FORGEOPS_DIR__" # replaced with the repository path by create-app.sh
LOG="$APPDIR/data/server.log"

alert() { /usr/bin/osascript -e "display alert \"ForgeOps could not start\" message \"$1\"" >/dev/null; }

# Up means ForgeOps itself answers, not just anything on the port.
up() { /usr/bin/curl -s --max-time 1 "$URL/api/health" 2>/dev/null | /usr/bin/grep -q '"seedVersion"'; }

if ! up; then
  if /usr/sbin/lsof -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then
    alert "Another program is already using port $PORT. Close it and try again."
    exit 1
  fi
  if [ ! -d "$APPDIR" ]; then
    alert "The ForgeOps folder was not found at $APPDIR. If you moved it, run scripts/macos/create-app.sh again."
    exit 1
  fi
  NODE=""
  for n in /opt/homebrew/bin/node /usr/local/bin/node "$HOME"/.nvm/versions/node/*/bin/node; do
    [ -x "$n" ] && { NODE="$n"; break; }
  done
  if [ -z "$NODE" ]; then
    alert "Node.js was not found. Install it from nodejs.org or with Homebrew, then try again."
    exit 1
  fi
  if [ ! -f "$APPDIR/.next/BUILD_ID" ] || [ ! -d "$APPDIR/node_modules" ]; then
    alert "ForgeOps has not been built yet. In Terminal run: cd \\\"$APPDIR\\\" && npm install && npm run build"
    exit 1
  fi
  cd "$APPDIR" || exit 1
  mkdir -p "$APPDIR/data"
  export PATH="$(dirname "$NODE"):/usr/bin:/bin:/usr/sbin:/sbin"
  # First run: macOS may ask once whether node may read the Documents folder. Click Allow.
  nohup "$NODE" node_modules/next/dist/bin/next start -H 127.0.0.1 -p $PORT >>"$LOG" 2>&1 &
  for _ in $(seq 1 240); do up && break; sleep 0.25; done
  if ! up; then
    alert "The server did not respond within 60 seconds. See the log: $LOG"
    exit 1
  fi
fi
[ -n "${FORGEOPS_NO_OPEN:-}" ] || /usr/bin/open "$URL"
