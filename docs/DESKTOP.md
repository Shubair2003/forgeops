# Desktop app (Mac and Windows)

ForgeOps also runs as a normal desktop app: its own window, its own icon, and nothing to install first. It is the same ForgeOps, with the same pages and features as the browser version.

| | Browser version (`npm start` or the `ForgeOps.app` launcher) | Desktop app |
|---|---|---|
| Needs Node.js installed | Yes | No: everything is inside the app |
| Opens in | Your web browser | Its own window |
| When you close it | The server keeps running until you stop it | ForgeOps quits completely |
| Data folder | `data/` in the repository | Mac: `~/Library/Application Support/ForgeOps/data`<br>Windows: `%APPDATA%\ForgeOps\data` |
| Port | 3000 | 47320 (another free port if that one is taken) |

The two keep **separate** data. Use one of them day to day. To move data from one to the other, export from Settings in one and import in the other, or see "Bringing your data across" below.

## Installing

### Mac (Apple silicon)
Open `ForgeOps-<version>-mac-arm64.dmg` and drag ForgeOps to Applications. The app is signed on the Mac that built it but not notarised by Apple, so on any other Mac the first open needs: right-click ForgeOps, choose **Open**, then **Open** again.

### Windows (64-bit)
Run `ForgeOps-Setup-<version>-windows-x64.exe`. It installs for your Windows user only, so no administrator password is needed, and adds Start menu and desktop shortcuts. The installer is not code-signed, so Windows SmartScreen may warn the first time: choose **More info**, then **Run anyway**. Uninstalling never deletes your data.

## Using it
- Double-click ForgeOps. The window opens when the server inside it is ready, usually within a few seconds.
- Close the window to quit. The server stops with it, so no port stays open.
- **Help → Show Data Folder** opens the folder holding your database, uploads and backups.
- **Help → Show ForgeOps Log** shows what happened at start-up, the first place to look if it will not open.
- Links to websites open in your normal browser. The window itself only ever loads the local ForgeOps server, and any other request it makes is blocked.
- Exports and backups ask where to save, starting in Downloads.

## Bringing your data across
On the Mac that built it, `desktop/build.sh install` copies the browser version's database and uploads into the desktop app's data folder the first time it installs the app, if that folder has no database yet. It never overwrites desktop data that already exists.

Anywhere else: in the browser version open **Settings → Export everything (JSON)**, then in the desktop app open **Settings → Import an export**. Copy the `uploads` folder by hand if you attached files as evidence.

## Building it
Needs a Mac with Node.js and an internet connection the first time.

```bash
cd desktop
./build.sh mac       # desktop/dist/ForgeOps-<version>-mac-arm64.dmg
./build.sh win       # desktop/dist/ForgeOps-Setup-<version>-windows-x64.exe
./build.sh all       # both
./build.sh install   # copy the built Mac app into ~/Applications
```

What the build does:

1. Copies the source to `~/Library/Caches/ForgeOps/desktop-build/src` and installs dependencies there. It never builds inside `~/Documents`: iCloud may sync that folder and move files to the cloud to save space, which stalls builds, and macOS code signing refuses files there.
2. Builds a standalone ForgeOps server (`DESKTOP_BUILD=1 next build`, written to `.next-desktop` so it never replaces the `npm start` build).
3. Assembles a runtime for each system: the standalone server, its static files, the database migrations, and the database driver with only that system's prebuilt binary. It refuses to continue if any other compiled code is present, since that would be built for the wrong system.
4. On a Mac build, starts the runtime with Electron's own Node.js on a temporary database and checks it serves ForgeOps before packaging.
5. Packages with electron-builder: a DMG for Mac and a per-user NSIS installer for Windows, copied to `desktop/dist`.

How the app works: `desktop/main.js` starts the bundled server by running the app's own executable as Node.js (`ELECTRON_RUN_AS_NODE=1`), so no separate Node.js is shipped, then opens a window on it. The database driver works here because it is built on Node's stable add-on interface (N-API).

## Releasing a new version

1. Bump `version` in `desktop/package.json` and add an entry to `CHANGELOG.md`.
2. Run `desktop/build.sh all`, then install and open the Mac app (`desktop/build.sh install`).
3. Tag and publish. Upload the installers twice: once with the version in the name, and once with the fixed names the README's download buttons point at (`ForgeOps-mac-arm64.dmg`, `ForgeOps-Setup-windows-x64.exe`), so those buttons always give the latest version.

```bash
git tag -a v1.2.3 -m "ForgeOps 1.2.3" && git push origin v1.2.3
```

```bash
gh release create v1.2.3 --title "ForgeOps 1.2.3" --notes-file notes.md desktop/dist/ForgeOps-1.2.3-mac-arm64.dmg desktop/dist/ForgeOps-Setup-1.2.3-windows-x64.exe desktop/dist/ForgeOps-mac-arm64.dmg desktop/dist/ForgeOps-Setup-windows-x64.exe SHA256SUMS.txt
```

To refresh the README screenshots, see `scripts/screenshots.mjs`.

## What has and has not been tested
See [TESTING.md](TESTING.md) for the latest results. In short: the Mac app is built, installed and opened on a Mac. The Windows installer is built on a Mac and its contents checked, but it has **not been run on Windows**.
