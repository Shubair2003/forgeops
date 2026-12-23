// ForgeOps desktop app (Mac and Windows).
//
// Opens ForgeOps in its own window. Behind it runs the same ForgeOps server as the browser
// version, started from the copy bundled inside the app and bound to 127.0.0.1 only. The
// server runs on Electron's own Node.js, so the app needs nothing else installed.
//
// Closing the window quits ForgeOps completely: nothing keeps running and no port stays open.
// The server also stops by itself if this app ever crashes, because it watches the pipe this
// app holds open to it.
//
// Your data lives in the standard place for app data, outside the app, so updating or
// reinstalling never touches it:
//   Mac:     ~/Library/Application Support/ForgeOps/data
//   Windows: %APPDATA%\ForgeOps\data
//
// The window only loads the local ForgeOps server. Every other request it makes is blocked,
// and links to websites open in your normal browser.
'use strict'

const { app, BrowserWindow, Menu, dialog, nativeTheme, screen, session, shell } = require('electron')
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const net = require('node:net')
const os = require('node:os')
const path = require('node:path')

// A fixed port keeps the window's origin the same between launches, so anything the pages keep
// in local storage is kept. It is far from the 3000 used by `npm start`. If it is taken, any
// free port is used for that launch.
const PREFERRED_PORT = 47320
const START_TIMEOUT_MS = 90_000
const STOP_TIMEOUT_MS = 5_000
const LOG_LIMIT_BYTES = 1_000_000

app.setName('ForgeOps')
// Electron's own files (window cache, local storage) go in a folder of their own, next to the data.
app.setPath('userData', path.join(app.getPath('appData'), 'ForgeOps', 'Desktop'))
const DATA_DIR = path.join(app.getPath('appData'), 'ForgeOps', 'data')

let mainWindow = null
let server = null
let serverExited = false
let origin = ''
let quitting = false
let logStream = null
let logFile = ''

// --- logging ------------------------------------------------------------------------------

function openLog() {
  const folder = app.getPath('logs')
  fs.mkdirSync(folder, { recursive: true })
  logFile = path.join(folder, 'forgeops-desktop.log')
  try {
    if (fs.statSync(logFile).size > LOG_LIMIT_BYTES) fs.renameSync(logFile, `${logFile}.1`)
  } catch {
    // no log yet
  }
  logStream = fs.createWriteStream(logFile, { flags: 'a' })
  log(`== ${new Date().toISOString()}: ForgeOps ${app.getVersion()} starting on ${process.platform} ${process.arch} ==`)
}

function log(line) {
  if (logStream) logStream.write(line.endsWith('\n') ? line : `${line}\n`)
}

// --- the ForgeOps server ------------------------------------------------------------------

function serverDir() {
  if (app.isPackaged) return path.join(process.resourcesPath, 'runtime', 'server')
  // Development (`npx electron .` in desktop/): the runtime build.sh last prepared for this Mac.
  const work = process.env.FORGEOPS_BUILD_DIR || path.join(os.homedir(), 'Library', 'Caches', 'ForgeOps', 'desktop-build')
  return path.join(work, 'runtime', 'mac-arm64', 'server')
}

function portIsFree(port) {
  return new Promise((resolve) => {
    const probe = net.createServer()
    probe.once('error', () => resolve(false))
    probe.listen(port, '127.0.0.1', () => probe.close(() => resolve(true)))
  })
}

function anyFreePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address()
      probe.close(() => resolve(port))
    })
  })
}

async function choosePort() {
  if (await portIsFree(PREFERRED_PORT)) return PREFERRED_PORT
  const port = await anyFreePort()
  log(`Port ${PREFERRED_PORT} is in use by another program; using ${port} this time.`)
  return port
}

function startServer(port) {
  const dir = serverDir()
  const start = path.join(dir, 'start.js')
  if (!fs.existsSync(start)) throw new Error(`The bundled ForgeOps server is missing: ${start}`)
  fs.mkdirSync(DATA_DIR, { recursive: true })

  const env = { ...process.env }
  // Never let settings from the user's shell or a browser-version setup redirect the server.
  for (const name of ['FORGEOPS_DB_PATH', 'FORGEOPS_MIGRATIONS_DIR', 'NODE_OPTIONS', 'NODE_PATH', '__NEXT_PRIVATE_ORIGIN']) delete env[name]
  Object.assign(env, {
    ELECTRON_RUN_AS_NODE: '1', // run this app's own executable as plain Node.js
    NODE_ENV: 'production',
    NEXT_TELEMETRY_DISABLED: '1',
    FORGEOPS_DESKTOP: '1',
    FORGEOPS_WATCH_STDIN: '1',
    FORGEOPS_DATA_DIR: DATA_DIR,
    FORGEOPS_MIGRATIONS_DIR: path.join(dir, 'drizzle'),
    HOSTNAME: '127.0.0.1',
    PORT: String(port),
  })
  log(`Starting the ForgeOps server on 127.0.0.1:${port} with data in ${DATA_DIR}`)
  server = spawn(process.execPath, [start], { cwd: dir, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
  server.stdout.on('data', (chunk) => log(chunk.toString()))
  server.stderr.on('data', (chunk) => log(chunk.toString()))
  server.stdin.on('error', () => {}) // the server may already be gone when we close the pipe
  server.on('error', (error) => log(`Could not start the ForgeOps server: ${error.message}`))
  server.on('exit', (code, signal) => {
    serverExited = true
    log(`The ForgeOps server stopped (code ${code}${signal ? `, signal ${signal}` : ''}).`)
    if (quitting) return
    dialog.showErrorBox('ForgeOps stopped unexpectedly', `Your data is safe. Details are in the log:\n${logFile}`)
    app.quit()
  })
}

async function waitUntilReady() {
  const deadline = Date.now() + START_TIMEOUT_MS
  while (Date.now() < deadline) {
    if (serverExited) throw new Error('The ForgeOps server stopped while starting.')
    try {
      const response = await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(2000) })
      const data = await response.json()
      if (data.app === 'ForgeOps' && data.desktop === true) return
      if (data.app === 'ForgeOps') throw new Error('Another copy of ForgeOps is using this port.')
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Another copy')) throw error
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error('The ForgeOps server took too long to start.')
}

function stopServer() {
  return new Promise((resolve) => {
    if (!server || serverExited) return resolve()
    const force = setTimeout(() => {
      log('The ForgeOps server did not stop in time; ending it.')
      server.kill()
    }, STOP_TIMEOUT_MS)
    server.once('exit', () => {
      clearTimeout(force)
      resolve()
    })
    server.stdin.end() // the server stops when this pipe closes
  })
}

// --- the window ---------------------------------------------------------------------------

const stateFile = () => path.join(app.getPath('userData'), 'window-state.json')

function loadWindowState() {
  try {
    const state = JSON.parse(fs.readFileSync(stateFile(), 'utf8'))
    const area = screen.getDisplayMatching(state).workArea
    const visible =
      state.x < area.x + area.width - 100 && state.x + state.width > area.x + 100 && state.y >= area.y - 10 && state.y < area.y + area.height - 100
    if (visible && state.width >= 400 && state.height >= 500) return state
  } catch {
    // first launch, or the saved place is no longer on any screen
  }
  return { width: 1360, height: 880 }
}

function saveWindowState(win) {
  try {
    const bounds = win.getNormalBounds()
    fs.writeFileSync(stateFile(), JSON.stringify({ ...bounds, maximized: win.isMaximized() }))
  } catch (error) {
    log(`Could not save the window position: ${error.message}`)
  }
}

function isLocal(url) {
  return url === origin || url.startsWith(`${origin}/`)
}

// --- light and dark ---------------------------------------------------------------------
// The page stores its choice (System, Light or Dark) in a `theme` cookie. The window frame
// (title bar, and the background shown while a page loads) follows the same choice.

const BACKGROUND = { dark: '#0a0e1a', light: '#f6f7f8' }

function applyTheme(value) {
  nativeTheme.themeSource = value === 'light' || value === 'dark' ? value : 'system'
}

async function followThemeCookie() {
  const ses = session.defaultSession
  try {
    const [cookie] = await ses.cookies.get({ url: origin, name: 'theme' })
    applyTheme(cookie?.value)
  } catch (error) {
    log(`Could not read the theme setting: ${error.message}`)
  }
  ses.cookies.on('changed', (_event, cookie, _cause, removed) => {
    if (cookie.name === 'theme') applyTheme(removed ? 'system' : cookie.value)
  })
  nativeTheme.on('updated', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setBackgroundColor(nativeTheme.shouldUseDarkColors ? BACKGROUND.dark : BACKGROUND.light)
  })
}

function lockDown() {
  const ses = session.defaultSession
  // Only the local ForgeOps server, plus data: and blob: URLs and the developer tools.
  // Everything else, any website, is blocked. (The optional AI assistant calls its provider
  // from the server, not from this window, so it is unaffected.)
  ses.webRequest.onBeforeRequest((details, callback) => {
    const url = details.url
    const allowed = isLocal(url) || url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('devtools:')
    if (!allowed) log(`Blocked a request to ${url}`)
    callback({ cancel: !allowed })
  })
  ses.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  ses.setPermissionCheckHandler(() => false)
  if (process.platform !== 'darwin') ses.setSpellCheckerDictionaryDownloadURL('http://127.0.0.1:9/')
  // Exports and backups: ask where to save, starting in Downloads.
  ses.on('will-download', (_event, item) => {
    item.setSaveDialogOptions({ defaultPath: path.join(app.getPath('downloads'), item.getFilename()) })
  })
}

function createWindow() {
  const state = loadWindowState()
  const win = new BrowserWindow({
    ...state,
    minWidth: 400,
    minHeight: 500,
    show: false,
    title: 'ForgeOps',
    backgroundColor: nativeTheme.shouldUseDarkColors ? BACKGROUND.dark : BACKGROUND.light,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: true,
      devTools: !app.isPackaged,
    },
  })
  mainWindow = win
  if (state.maximized) win.maximize()

  // Links that open a new tab: websites go to the normal browser; ForgeOps's own pages (an
  // evidence file, for example) open in the browser too, from this app's local server.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    if (isLocal(url)) return
    event.preventDefault()
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
  })
  win.webContents.on('render-process-gone', (_event, details) => {
    log(`The window's page stopped (${details.reason}); reloading it.`)
    if (!win.isDestroyed()) win.reload()
  })
  win.webContents.on('did-finish-load', () => log('The window finished loading ForgeOps.'))
  win.once('ready-to-show', () => win.show())
  win.on('close', () => saveWindowState(win))
  win.on('closed', () => {
    mainWindow = null
  })

  void win.loadURL(`${origin}/`)
}

function buildMenu() {
  const mac = process.platform === 'darwin'
  const view = [
    { role: 'reload' },
    { type: 'separator' },
    { role: 'resetZoom' },
    { role: 'zoomIn' },
    { role: 'zoomOut' },
    { type: 'separator' },
    { role: 'togglefullscreen' },
  ]
  if (!app.isPackaged) view.push({ type: 'separator' }, { role: 'toggleDevTools' })
  const help = {
    role: 'help',
    submenu: [
      { label: 'Show ForgeOps Log', click: () => shell.showItemInFolder(logFile) },
      { label: 'Show Data Folder', click: () => void shell.openPath(DATA_DIR) },
    ],
  }
  const template = mac
    ? [{ role: 'appMenu' }, { role: 'editMenu' }, { label: 'View', submenu: view }, { role: 'windowMenu' }, help]
    : [{ role: 'fileMenu' }, { role: 'editMenu' }, { label: 'View', submenu: view }, help]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

// --- app lifecycle ------------------------------------------------------------------------

async function launch() {
  openLog()
  buildMenu()
  app.setAboutPanelOptions({
    applicationName: 'ForgeOps',
    applicationVersion: app.getVersion(),
    credits: 'Your DevOps career operating system, on this computer only: no account, no cloud, no tracking.',
  })
  try {
    const port = await choosePort()
    origin = `http://127.0.0.1:${port}`
    lockDown()
    await followThemeCookie()
    startServer(port)
    await waitUntilReady()
    log('ForgeOps is ready.')
    createWindow()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    log(`ForgeOps could not start: ${message}`)
    quitting = true
    await stopServer()
    dialog.showErrorBox('ForgeOps could not start', `${message}\n\nDetails are in the log:\n${logFile}`)
    app.quit()
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit() // ForgeOps is already open: the copy already running shows its window
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  })
  app.whenReady().then(launch)

  // Closing the window quits ForgeOps, on Mac too.
  app.on('window-all-closed', () => app.quit())
  app.on('before-quit', () => {
    quitting = true
  })
  app.on('will-quit', (event) => {
    if (server && !serverExited) {
      event.preventDefault()
      void stopServer().then(() => app.quit())
      return
    }
    if (logStream) logStream.end()
  })
}
