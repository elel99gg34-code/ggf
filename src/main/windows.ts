import { app, BrowserWindow, Menu, nativeTheme, screen, shell, type BrowserWindowConstructorOptions } from 'electron'
import { join } from 'node:path'
import type { ToolPayload } from '@shared/types'
import { send } from './rpc'
import { settings } from './settings'
import { APP_ORIGIN } from './services/media-protocol'

const DEV = process.env.ELECTRON_RENDERER_URL
export const trusted = (url: string) => url.startsWith(`${APP_ORIGIN}/`) || (!!DEV && !app.isPackaged && url.startsWith(DEV))
export const iconPath = join(__dirname, '../renderer/icon.png')

export function load(win: BrowserWindow, page: string, query = '') {
  void win.loadURL(`${DEV && !app.isPackaged ? DEV : APP_ORIGIN}/${page}.html${query}`)
}
export function makeWindow(opts: BrowserWindowConstructorOptions): BrowserWindow {
  const win = new BrowserWindow({
    show: false, icon: iconPath, ...opts,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, autoplayPolicy: 'no-user-gesture-required', ...opts.webPreferences },
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:|^mailto:/.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => { if (!trusted(url)) e.preventDefault() })
  win.webContents.on('will-attach-webview', (e) => e.preventDefault())
  return win
}

let main: BrowserWindow | null = null
let quitting = false
let pending: { id: string; payload?: ToolPayload }[] = []
let ready = false
export const mainWindow = () => main
export const setQuitting = () => { quitting = true }

// 창 버튼은 투명하게 얹고, 뒤에 깔린 색에 맞춰 기호 색만 바꾼다. 처음 화면 위쪽은 늘 진한 초록이다.
let onMat = true
const bar = () => ({ color: '#00000000', symbolColor: onMat || nativeTheme.shouldUseDarkColors ? '#eef5f1' : '#1d2a24', height: 44 })
export const refreshTitleBar = () => { if (process.platform === 'win32') main?.setTitleBarOverlay(bar()) }
export function setTitleBar(mat: boolean) { onMat = mat; refreshTitleBar() }

export function createMain(show = true) {
  if (main) { if (show) showMain(); return main }
  const area = screen.getPrimaryDisplay().workAreaSize
  ready = false
  main = makeWindow({
    width: Math.min(1280, area.width), height: Math.min(840, area.height), minWidth: 860, minHeight: 560, title: '뚝딱', titleBarStyle: 'hidden', titleBarOverlay: process.platform === 'win32' ? bar() : false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#101512' : '#f6f8f6', webPreferences: { backgroundThrottling: false },
  })
  main.once('ready-to-show', () => { if (show) main?.show() })
  main.on('close', (e) => {
    if (quitting || !settings.get().closeToTray) return
    e.preventDefault()
    main?.hide()
  })
  main.on('closed', () => { main = null; ready = false; if (!settings.get().closeToTray) app.quit() })
  load(main, 'index')
  return main
}
export function showMain() {
  const w = createMain(false)
  if (w.isMinimized()) w.restore()
  w.show()
  w.focus()
}
/** 본창을 띄우고 도구를 연다. 아직 화면이 준비되지 않았으면 준비될 때까지 들고 있는다. */
export function openTool(id: string, payload?: ToolPayload) {
  pending.push({ id, payload })
  showMain()
  if (ready) flushPending()
}
function flushPending() {
  for (const p of pending) send(main?.webContents, 'open-tool', p)
  pending = []
}
export const rendererReady = () => { ready = true; flushPending() }

export function setupMenu() {
  // 메뉴 줄은 쓰지 않지만 복사·붙여넣기 단축키가 살아 있도록 역할만 남긴다
  Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: '편집', submenu: [{ role: 'undo' }, { role: 'redo' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] }]))
}
