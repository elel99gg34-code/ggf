// 전역 단축키, 트레이, 실행기 창
import { app, BrowserWindow, clipboard, globalShortcut, Menu, nativeImage, screen, Tray } from 'electron'
import { join } from 'node:path'
import { HOTKEYS, toolById, type HotkeyId } from '@shared/tools'
import { foreground, isTopmost, setTopmost, windowPid, windowTitle } from './native/win32'
import { broadcast, send } from './rpc'
import { captureFull, startOverlay } from './services/capture'
import { note, rememberTarget } from './services/notebook'
import { powerState, setPowerListener, system, toggleClicker } from './services/system'
import { settings } from './settings'
import { load, makeWindow, openTool, setQuitting, showMain } from './windows'

let launcher: BrowserWindow | null = null
function makeLauncher() {
  launcher = makeWindow({ width: 640, height: 460, frame: false, transparent: true, resizable: false, alwaysOnTop: true, skipTaskbar: true, fullscreenable: false, maximizable: false, title: '뚝딱 실행기' })
  launcher.setAlwaysOnTop(true, 'pop-up-menu')
  launcher.on('blur', () => { if (!process.env.TTUK_TEST) launcher?.hide() })
  launcher.on('closed', () => { launcher = null })
  load(launcher, 'launcher')
  return launcher
}
export const prepareLauncher = () => { if (!launcher) makeLauncher() }
export async function toggleLauncher() {
  if (launcher?.isVisible()) { launcher.hide(); return }
  rememberTarget()
  const fresh = !launcher
  const w = launcher ?? makeLauncher()
  const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
  w.setBounds({ x: Math.round(a.x + (a.width - 640) / 2), y: Math.round(a.y + a.height * 0.18), width: 640, height: 460 })
  if (fresh) await new Promise<void>((r) => w.webContents.once('did-finish-load', () => r()))
  w.show()
  w.focus()
  send(w.webContents, 'launcher', { clip: (await clipboard.readText().catch(() => '')).slice(0, 2000) })
}
export const hideLauncher = () => launcher?.hide()

function toast(text: string, tone?: 'ok' | 'bad') { broadcast('toast', { text, tone }) }

export const ACTIONS: Record<HotkeyId, () => unknown> = {
  launcher: toggleLauncher,
  capture: () => startOverlay('capture'),
  captureFull: async () => { await captureFull(); toast('전체 화면을 클립보드에 담았어요') },
  ocr: () => startOverlay('ocr'),
  picker: () => startOverlay('picker'),
  clipboard: () => openTool('clipboard'),
  note: () => { note.create('', 'yellow', true) },
  clicker: () => toggleClicker(),
  pinWindow: () => {
    const h = foreground()
    if (!h || windowPid(h) === process.pid) return
    const on = !isTopmost(h)
    setTopmost(h, on)
    toast(`${on ? '항상 위에 둬요' : '항상 위를 풀었어요'}: ${windowTitle(h).slice(0, 40)}`)
  },
}

/** 다른 프로그램이 이미 쓰고 있어서 등록하지 못한 단축키를 돌려준다 */
let failed: HotkeyId[] = []
export const failedHotkeys = () => failed
export function registerHotkeys(): HotkeyId[] {
  globalShortcut.unregisterAll()
  failed = []
  const keys = settings.get().hotkeys
  for (const { id } of HOTKEYS) {
    const k = keys[id]
    if (!k) continue
    let ok = false
    try { ok = globalShortcut.register(k, () => { Promise.resolve(ACTIONS[id]()).catch((e: Error) => toast(e.message, 'bad')) }) } catch { ok = false }
    if (!ok) failed.push(id)
  }
  return failed
}

let tray: Tray | null = null
export function setupTray() {
  tray = new Tray(nativeImage.createFromPath(join(__dirname, `../renderer/${process.platform === 'win32' ? 'tray.ico' : 'tray.png'}`)))
  tray.on('click', () => showMain())
  setPowerListener(refreshTray)
  refreshTray()
}
export function refreshTray() {
  if (!tray) return
  const s = settings.get()
  const k = s.hotkeys
  const p = powerState()
  tray.setToolTip(p.awake ? '뚝딱 (절전 방지 중)' : '뚝딱')
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '뚝딱 열기', click: () => showMain() },
    { label: '실행기', accelerator: k.launcher || undefined, registerAccelerator: false, click: () => void toggleLauncher() },
    { type: 'separator' },
    { label: '영역 캡처', accelerator: k.capture || undefined, registerAccelerator: false, click: () => void startOverlay('capture') },
    { label: '화면 글자 추출', accelerator: k.ocr || undefined, registerAccelerator: false, click: () => void startOverlay('ocr') },
    { label: '화면 색 뽑기', accelerator: k.picker || undefined, registerAccelerator: false, click: () => void startOverlay('picker') },
    { label: '새 메모 붙이기', accelerator: k.note || undefined, registerAccelerator: false, click: () => ACTIONS.note() },
    { type: 'separator' },
    ...s.favorites.map(toolById).filter((t) => !!t).slice(0, 8).map((t) => ({ label: t.name, click: () => openTool(t.id) })),
    { type: 'separator' as const },
    { label: '절전 방지', type: 'checkbox' as const, checked: p.awake, click: () => { system.setAwake(!p.awake) } },
    ...(p.plan ? [{ label: '예약 종료 취소', click: () => { system.planPower(null) } }] : []),
    { type: 'separator' as const },
    { label: '끝내기', click: () => { setQuitting(); app.quit() } },
  ]))
}
