// electron-builder settings for the ForgeOps desktop app.
// All build work happens in FORGEOPS_BUILD_DIR (set by build.sh), outside ~/Documents:
// iCloud may sync that folder and move files to the cloud, and codesign refuses files there.
'use strict'
const os = require('node:os')
const path = require('node:path')

const work = process.env.FORGEOPS_BUILD_DIR || path.join(os.homedir(), 'Library', 'Caches', 'ForgeOps', 'desktop-build')

module.exports = {
  appId: 'local.forgeops.desktop',
  productName: 'ForgeOps',
  copyright: 'ForgeOps. Your data stays on this computer.',
  directories: { output: path.join(work, 'dist'), buildResources: 'build' },
  files: ['main.js', 'package.json'],
  asar: true,
  electronLanguages: ['en', 'en-US', 'en-GB', 'en_GB'],
  mac: {
    target: [{ target: 'dmg', arch: ['arm64'] }],
    category: 'public.app-category.productivity',
    icon: 'build/icon.png',
    identity: '-', // signed on this Mac only (no Apple developer account)
    hardenedRuntime: false,
    gatekeeperAssess: false,
    extraResources: [{ from: path.join(work, 'runtime', 'mac-arm64'), to: 'runtime' }],
  },
  dmg: { title: 'ForgeOps', artifactName: 'ForgeOps-${version}-mac-arm64.dmg' },
  win: {
    target: [{ target: 'nsis', arch: ['x64'] }],
    icon: 'build/icon-win.png',
    extraResources: [{ from: path.join(work, 'runtime', 'win-x64'), to: 'runtime' }],
  },
  nsis: {
    artifactName: 'ForgeOps-Setup-${version}-windows-x64.exe',
    oneClick: false,
    perMachine: false, // installs for this Windows user only: no administrator needed
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: 'ForgeOps',
    runAfterFinish: true,
    deleteAppDataOnUninstall: false, // uninstalling never deletes your ForgeOps data
  },
}
