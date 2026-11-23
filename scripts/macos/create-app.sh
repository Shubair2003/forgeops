#!/bin/bash
# Create ForgeOps.app: a double-click launcher for macOS.
#
#   npm run app:mac                    # puts ForgeOps.app in the folder above the repository
#   npm run app:mac -- ~/Applications  # or wherever you like
#
# The app remembers where this repository is. If you move the repository, run this again.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
DEST="${1:-$(dirname "$REPO")}"
APP="$DEST/ForgeOps.app"

if [[ "$REPO" == *'|'* ]]; then
  echo "The repository path contains '|', which this script cannot handle: $REPO" >&2
  exit 1
fi

mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>ForgeOps</string>
  <key>CFBundleDisplayName</key><string>ForgeOps</string>
  <key>CFBundleIdentifier</key><string>local.forgeops.launcher</string>
  <key>CFBundleVersion</key><string>1.0</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleExecutable</key><string>launch</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>LSUIElement</key><true/>
</dict></plist>
PLIST
sed "s|__FORGEOPS_DIR__|$REPO|" "$HERE/launch.sh" > "$APP/Contents/MacOS/launch"
chmod +x "$APP/Contents/MacOS/launch"
cp "$HERE/AppIcon.icns" "$APP/Contents/Resources/AppIcon.icns"
# Sign the app (ad hoc, no developer account needed). This gives it a stable identity, so macOS can ask
# once for permission to use the Documents folder and remember the answer. Unsigned, the request is
# denied without a prompt and the server cannot start.
# Hidden Finder and iCloud attributes block signing, so clear them first.
/usr/bin/xattr -cr "$APP"
/usr/bin/codesign --force --sign - --identifier local.forgeops.launcher "$APP"
touch "$APP" # make Finder pick up the icon
echo "Created $APP"
echo "Double-click it to start ForgeOps and open it in your browser. Drag it to the Dock to keep it handy."
