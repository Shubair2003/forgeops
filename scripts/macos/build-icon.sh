#!/bin/bash
# Rebuild AppIcon.icns from icon.svg. Needs Google Chrome (to render with transparency), sips and iconutil.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/AppIcon.iconset"
printf '<!doctype html><html><head><style>html,body{margin:0;background:transparent}</style></head><body>%s</body></html>' "$(cat "$HERE/icon.svg")" > "$WORK/icon.html"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --disable-gpu --hide-scrollbars \
  --default-background-color=00000000 --window-size=1024,1024 --screenshot="$WORK/icon.png" "file://$WORK/icon.html" >/dev/null 2>&1
for s in 16 32 128 256 512; do
  sips -z $s $s "$WORK/icon.png" --out "$WORK/AppIcon.iconset/icon_${s}x${s}.png" >/dev/null
  sips -z $((s * 2)) $((s * 2)) "$WORK/icon.png" --out "$WORK/AppIcon.iconset/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$WORK/AppIcon.iconset" -o "$HERE/AppIcon.icns"
echo "Wrote $HERE/AppIcon.icns"
