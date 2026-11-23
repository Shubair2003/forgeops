#!/bin/bash
# ForgeOps launcher, installed as ForgeOps.app/Contents/Resources/launch.sh by create-app.sh and run by the app.
# Starts the local server in the background (if it isn't already running) and opens ForgeOps
# in your default browser. No Terminal window needed. The server keeps running after the tab
# is closed; it stops when you log out or restart, or when you quit "node" in Activity Monitor.
PORT=3000
URL="http://127.0.0.1:$PORT"
APPDIR="__FORGEOPS_DIR__" # replaced with the repository path by create-app.sh
LOG="$APPDIR/data/server.log"

# The launcher's own log lives outside Documents, so it can be written even before macOS grants access.
LAUNCH_LOG="$HOME/Library/Logs/ForgeOps/launcher.log"
/bin/mkdir -p "$(/usr/bin/dirname "$LAUNCH_LOG")"
note() { echo "$(/bin/date '+%F %T') $*" >>"$LAUNCH_LOG"; }

alert() {
  note "could not start: $1"
  /usr/bin/osascript -e "display alert \"ForgeOps could not start\" message \"$1\"" >/dev/null
}

# macOS protects the Documents folder. An app opened from Finder needs your permission to use it,
# even though Terminal already has it. Without it the server cannot read or write its files.
access_alert() {
  note "no access to $APPDIR (macOS privacy protection)"
  local answer
  answer=$(/usr/bin/osascript -e 'button returned of (display alert "ForgeOps needs access to your Documents folder" message "macOS is blocking ForgeOps from the folder where its files are kept.

In System Settings, open Privacy & Security, then Files and Folders. Find ForgeOps and switch on Documents Folder. Then open ForgeOps again.

If ForgeOps is not in that list, open it once more and click Allow when macOS asks." buttons {"Cancel", "Open System Settings"} default button "Open System Settings")' 2>/dev/null)
  if [ "$answer" = "Open System Settings" ]; then
    /usr/bin/open "x-apple.systempreferences:com.apple.preference.security?Privacy_FilesAndFolders"
  fi
}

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
  # Reading and writing a file is the real test: macOS lets the app see that files exist even when it blocks access.
  if ! { cd "$APPDIR" && /bin/mkdir -p data && : >>"$LOG" && /bin/cat package.json >/dev/null; } 2>/dev/null; then
    access_alert
    exit 1
  fi
  export PATH="$(dirname "$NODE"):/usr/bin:/bin:/usr/sbin:/sbin"
  # First run: macOS may ask once whether node may read the Documents folder. Click Allow.
  note "starting server with $NODE"
  nohup "$NODE" node_modules/next/dist/bin/next start -H 127.0.0.1 -p $PORT >>"$LOG" 2>&1 &
  for _ in $(seq 1 240); do up && break; sleep 0.25; done
  if ! up; then
    alert "The server did not respond within 60 seconds. See the log: $LOG"
    exit 1
  fi
fi
note "ForgeOps is running at $URL"
[ -n "${FORGEOPS_NO_OPEN:-}" ] || /usr/bin/open "$URL"
