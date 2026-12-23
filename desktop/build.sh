#!/usr/bin/env bash
# Build the ForgeOps desktop app, on a Mac, for Mac (Apple silicon) and Windows (64-bit).
#
#   desktop/build.sh mac       # desktop/dist/ForgeOps-<version>-mac-arm64.dmg
#   desktop/build.sh win       # desktop/dist/ForgeOps-Setup-<version>-windows-x64.exe
#   desktop/build.sh all       # both
#   desktop/build.sh install   # put the built Mac app in ~/Applications, and on first install
#                              # copy the browser version's data into the app's data folder
#
# Each app carries everything it needs: a standalone build of the ForgeOps server, the
# database driver built for that system, and the database migrations. The server runs on
# Electron's own Node.js, so nothing else has to be installed on the computer.
#
# All work happens in ~/Library/Caches/ForgeOps/desktop-build, never in ~/Documents: iCloud may
# sync that folder and move files to the cloud to save space, which stalls builds, and codesign
# refuses files there. The source is copied over, dependencies are installed fresh, and only the
# finished installers come back to desktop/dist. Needs the internet the first time.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(dirname "$HERE")"
export FORGEOPS_BUILD_DIR="${FORGEOPS_BUILD_DIR:-$HOME/Library/Caches/ForgeOps/desktop-build}"
WORK="$FORGEOPS_BUILD_DIR"
SRC="$WORK/src"
SHELL_DIR="$WORK/shell"
RUNTIME="$WORK/runtime"
OUT="$WORK/dist"

say() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
die() { printf '\033[1;31mError: %s\033[0m\n' "$*" >&2; exit 1; }

prebuild_name() { case "$1" in mac-arm64) echo darwin-arm64 ;; win-x64) echo win32-x64 ;; esac; }

sync_source() {
  say "Copying the source to $SRC"
  mkdir -p "$SRC"
  rsync -a --delete \
    --exclude node_modules --exclude '.next' --exclude '.next-desktop' --exclude data --exclude .git \
    --exclude test-results --exclude playwright-report --exclude .e2e --exclude desktop \
    --exclude '*.tsbuildinfo' --exclude next-env.d.ts \
    "$REPO/" "$SRC/"
  mkdir -p "$SRC/data"
}

install_dependencies() {
  # Reinstall only when package-lock.json changed since the last install.
  if [ ! -d "$SRC/node_modules" ] || ! cmp -s "$SRC/package-lock.json" "$SRC/node_modules/.forgeops-lock"; then
    say "Installing the server's dependencies"
    (cd "$SRC" && npm ci --no-audit --no-fund)
    cp "$SRC/package-lock.json" "$SRC/node_modules/.forgeops-lock"
  fi
}

install_shell() {  # Electron and electron-builder, in the work folder
  mkdir -p "$SHELL_DIR"
  cp "$HERE/package.json" "$HERE/main.js" "$HERE/electron-builder.config.cjs" "$SHELL_DIR/"
  rsync -a --delete "$HERE/build/" "$SHELL_DIR/build/"
  if [ -f "$HERE/package-lock.json" ]; then
    cp "$HERE/package-lock.json" "$SHELL_DIR/"
  fi
  if [ ! -d "$SHELL_DIR/node_modules" ] || ! cmp -s "$SHELL_DIR/package-lock.json" "$SHELL_DIR/node_modules/.forgeops-lock" 2>/dev/null; then
    say "Installing Electron"
    if [ -f "$SHELL_DIR/package-lock.json" ]; then
      (cd "$SHELL_DIR" && npm ci --no-audit --no-fund)
    else
      (cd "$SHELL_DIR" && npm install --no-audit --no-fund)
      cp "$SHELL_DIR/package-lock.json" "$HERE/package-lock.json"  # keep the lock with the source
    fi
    cp "$SHELL_DIR/package-lock.json" "$SHELL_DIR/node_modules/.forgeops-lock"
  fi
  # This Electron downloads its own binary on first use, not at install: fetch it now.
  # (Its installer checks the download against the checksums shipped in the package.)
  if [ ! -f "$SHELL_DIR/node_modules/electron/path.txt" ]; then
    say "Downloading the Electron binary"
    (cd "$SHELL_DIR" && node node_modules/electron/install.js)
  fi
}

build_server() {
  say "Building the ForgeOps server"
  (cd "$SRC" && rm -rf .next-desktop && DESKTOP_BUILD=1 NEXT_TELEMETRY_DISABLED=1 npx next build)
  [ -f "$SRC/.next-desktop/standalone/server.js" ] || die "the standalone server was not produced"
}

prepare_runtime() {  # target
  local target="$1" out="$RUNTIME/$1/server" prebuild
  prebuild="$(prebuild_name "$target")"
  say "Preparing the $target runtime"
  rm -rf "$RUNTIME/$target" && mkdir -p "$out"
  rsync -a "$SRC/.next-desktop/standalone/" "$out/"
  mkdir -p "$out/.next-desktop"
  rsync -a "$SRC/.next-desktop/static" "$out/.next-desktop/"
  [ -d "$SRC/public" ] && rsync -a "$SRC/public" "$out/"
  rsync -a "$SRC/drizzle" "$out/"
  rm -rf "$out/data" "$out/desktop" "$out/.env"*
  # Next.js brings its image optimiser (sharp, with compiled code for this Mac only). ForgeOps
  # never uses next/image, and on Windows the Mac binary would be wrong, so leave it out.
  rm -rf "$out/node_modules/sharp" "$out/node_modules/@img"

  # The database driver: its JavaScript plus only this system's prebuilt binary.
  local driver="$out/node_modules/better-sqlite3"
  rm -rf "$driver" && mkdir -p "$driver/prebuilds"
  rsync -a "$SRC/node_modules/better-sqlite3/lib" "$SRC/node_modules/better-sqlite3/package.json" "$SRC/node_modules/better-sqlite3/LICENSE" "$driver/"
  cp "$SRC/node_modules/better-sqlite3/prebuilds/$prebuild.node" "$driver/prebuilds/"

  # No other compiled code may ride along: it would be built for the wrong system.
  local stray
  stray="$(find "$out" -name '*.node' -not -path "$driver/prebuilds/*" | head -5)"
  [ -z "$stray" ] || die "unexpected native files in the $target runtime: $stray"

  cat > "$out/start.js" <<'JS'
'use strict'
// Starts the ForgeOps server inside the desktop app. The app runs this file with its own
// executable as Node.js (ELECTRON_RUN_AS_NODE=1) and sets the data and migrations folders.
const path = require('node:path')

process.chdir(__dirname)
process.env.NODE_ENV = 'production'
if (!process.env.FORGEOPS_MIGRATIONS_DIR) process.env.FORGEOPS_MIGRATIONS_DIR = path.join(__dirname, 'drizzle')

// The app holds this pipe open. When it closes, because the app quit or crashed, stop.
if (process.env.FORGEOPS_WATCH_STDIN === '1') {
  const stop = () => process.exit(0)
  process.stdin.on('end', stop)
  process.stdin.on('close', stop)
  process.stdin.resume()
}

require('./server.js')
JS
  du -sh "$RUNTIME/$target" | awk '{print "Runtime size: " $1}'
}

check_runtime() {  # only the Mac runtime can be run here: start it with Electron's Node and ask its health
  local electron="$SHELL_DIR/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron" tmp port server="$RUNTIME/mac-arm64/server"
  say "Checking the Mac runtime with Electron's Node.js"
  tmp="$(mktemp -d)"
  port="$(ELECTRON_RUN_AS_NODE=1 "$electron" -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')"
  (cd "$server" && env -i HOME="$HOME" PATH=/usr/bin:/bin ELECTRON_RUN_AS_NODE=1 FORGEOPS_DESKTOP=1 FORGEOPS_DATA_DIR="$tmp/data" \
    HOSTNAME=127.0.0.1 PORT="$port" "$electron" start.js >"$tmp/log" 2>&1) &
  local pid=$! ok=""
  for _ in $(seq 1 200); do
    if curl -fsS "http://127.0.0.1:$port/api/health" 2>/dev/null | grep -q '"desktop":true'; then ok=1; break; fi
    sleep 0.25
  done
  local page="000"
  [ -n "$ok" ] && page="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port/")"
  pkill -P "$pid" 2>/dev/null || true; kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true
  if [ -z "$ok" ] || [ "$page" != 200 ]; then cat "$tmp/log"; rm -rf "$tmp"; die "the bundled server did not run (health ok: ${ok:-no}, page: $page)"; fi
  [ -f "$tmp/data/forgeops.db" ] || die "the bundled server did not create its database"
  rm -rf "$tmp"
  echo "The bundled server runs on Electron's Node.js and serves ForgeOps."
}

package() {  # mac | win
  say "Packaging for $1"
  (cd "$SHELL_DIR" && npx electron-builder --config electron-builder.config.cjs "--$1" --publish never)
  mkdir -p "$HERE/dist"
  local pattern; [ "$1" = mac ] && pattern='ForgeOps-*-mac-arm64.dmg' || pattern='ForgeOps-Setup-*-windows-x64.exe'
  find "$OUT" -maxdepth 1 -name "$pattern" -exec cp {} "$HERE/dist/" \;
}

install_mac() {
  local app="$OUT/mac-arm64/ForgeOps.app" dest="$HOME/Applications/ForgeOps.app"
  local data="$HOME/Library/Application Support/ForgeOps/data" old="$REPO/data"
  [ -d "$app" ] || die "build the Mac app first: desktop/build.sh mac"
  if pgrep -f "$dest/Contents/MacOS/ForgeOps" >/dev/null; then die "quit ForgeOps first, then run this again"; fi
  mkdir -p "$HOME/Applications"
  rm -rf "$dest"
  ditto "$app" "$dest"
  touch "$dest"
  echo "Installed: $dest"

  # First install only: bring the browser version's data across, so nothing has to be re-entered.
  if [ ! -f "$data/forgeops.db" ] && [ -f "$old/forgeops.db" ]; then
    mkdir -p "$data"
    sqlite3 "$old/forgeops.db" ".backup '$data/forgeops.db'"  # a consistent copy, even while in use
    [ -d "$old/uploads" ] && rsync -a "$old/uploads" "$data/"
    echo "Copied your data from $old to $data"
  fi
}

case "${1:-}" in
  mac)
    sync_source; install_dependencies; install_shell; build_server
    prepare_runtime mac-arm64; check_runtime; package mac ;;
  win)
    sync_source; install_dependencies; install_shell; build_server
    prepare_runtime win-x64; package win ;;
  all)
    sync_source; install_dependencies; install_shell; build_server
    prepare_runtime mac-arm64; check_runtime; package mac
    prepare_runtime win-x64; package win ;;
  install) install_mac ;;
  *) sed -n '2,10p' "$0"; exit 1 ;;
esac
say "Done. Output is in desktop/dist"
