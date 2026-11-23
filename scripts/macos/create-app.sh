#!/bin/bash
# Create ForgeOps.app: a double-click launcher for macOS.
#
#   npm run app:mac                    # puts ForgeOps.app in the folder above the repository
#   npm run app:mac -- ~/Applications  # or wherever you like
#
# The app remembers where this repository is. If you move the repository, run this again.
#
# Why an AppleScript applet: macOS privacy protection attributes file access to the app's main
# program. If that program is a shell script, the request is attributed to /bin/bash, which macOS
# never prompts for, so access to the Documents folder is denied silently. An applet is a real
# program, so macOS asks "ForgeOps would like to access files in your Documents folder" once and
# remembers the answer. The applet only runs launch.sh, which does the actual work.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
DEST="${1:-$(dirname "$REPO")}"
APP="$DEST/ForgeOps.app"

if [[ "$REPO" == *'|'* ]]; then
  echo "The repository path contains '|', which this script cannot handle: $REPO" >&2
  exit 1
fi

rm -rf "$APP"
/usr/bin/osacompile -o "$APP" -e '
try
	do shell script quoted form of (POSIX path of (path to resource "launch.sh"))
end try'

RES="$APP/Contents/Resources"
sed "s|__FORGEOPS_DIR__|$REPO|" "$HERE/launch.sh" > "$RES/launch.sh"
chmod +x "$RES/launch.sh"

# Icon: osacompile names the icon "applet"; replace it, and drop the compiled default icon catalog.
cp "$HERE/AppIcon.icns" "$RES/applet.icns"
rm -f "$RES/Assets.car"

PLIST="$APP/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier local.forgeops.launcher" "$PLIST" 2>/dev/null \
  || /usr/libexec/PlistBuddy -c "Add :CFBundleIdentifier string local.forgeops.launcher" "$PLIST"
/usr/libexec/PlistBuddy -c "Set :CFBundleName ForgeOps" "$PLIST"
/usr/libexec/PlistBuddy -c "Delete :CFBundleIconName" "$PLIST" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :LSUIElement bool true" "$PLIST" 2>/dev/null || /usr/libexec/PlistBuddy -c "Set :LSUIElement true" "$PLIST"
/usr/libexec/PlistBuddy -c "Add :NSAppleEventsUsageDescription string 'ForgeOps uses this only to show its own messages.'" "$PLIST" 2>/dev/null || true

# Sign ad hoc (no developer account needed) so the identity, and therefore the permission, is stable.
# Hidden Finder and iCloud attributes block signing, so clear them first.
/usr/bin/xattr -cr "$APP"
/usr/bin/codesign --force --deep --sign - --identifier local.forgeops.launcher "$APP"
touch "$APP" # make Finder pick up the icon
echo "Created $APP"
echo "Double-click it to start ForgeOps and open it in your browser. The first time, macOS asks whether"
echo "ForgeOps may access your Documents folder: click Allow. Drag it to the Dock to keep it handy."
