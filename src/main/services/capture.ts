import { BrowserWindow, clipboard, desktopCapturer, ipcMain, nativeImage, screen, session, type Display } from 'electron'
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app } from 'electron'
import { safeName, stamp } from '@shared/lib/format'
import type { CaptureItem, OverlayInit, OverlayMode, Rect, ScreenSource } from '@shared/types'
import { listWindows } from '../native/win32'
import { broadcast, callerWindow, send, UserError } from '../rpc'
import { colors } from '../settings'
import { load, mainWindow, makeWindow, openTool, showMain } from '../windows'
import { writeClipImage } from './clip-io'
import { freePath, saveFolder } from './files'

const overlays = new Map<number, BrowserWindow>()
let mode: OverlayMode = 'capture'
let restoreMain = false
let busy = false

async function grab(display: Display) {
  const size = { width: Math.round(display.size.width * display.scaleFactor), height: Math.round(display.size.height * display.scaleFactor) }
  const list = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size })
  const hit = list.find((s) => s.display_id === String(display.id)) ?? list[screen.getAllDisplays().findIndex((d) => d.id === display.id)] ?? list[0]
  if (!hit || hit.thumbnail.isEmpty()) throw new UserError('화면을 가져오지 못했어요')
  return hit.thumbnail
}

/** 화면을 먼저 얼려 찍은 다음 그 위에 고르는 창을 덮는다. 메뉴나 툴팁도 그대로 담긴다. */
export async function startOverlay(next: OverlayMode, hideMain = false) {
  if (busy || overlays.size) return
  busy = true
  mode = next
  try {
    const m = mainWindow()
    restoreMain = hideMain && !!m?.isVisible() && !m.isMinimized()
    if (restoreMain) { m!.hide(); await new Promise((r) => setTimeout(r, 220)) }
    const displays = screen.getAllDisplays()
    const wins = next === 'capture' || next === 'record' ? listWindows(process.pid).filter((w) => !w.minimized && w.rect.w > 40 && w.rect.h > 40) : []
    const cursor = screen.getCursorScreenPoint()
    const shots = await Promise.all(displays.map(async (d) => ({ d, img: await grab(d) })))
    for (const { d, img } of shots) {
      const win = makeWindow({
        ...d.bounds, frame: false, transparent: false, resizable: false, movable: false, minimizable: false, maximizable: false, skipTaskbar: true, alwaysOnTop: true, enableLargerThanScreen: true, hasShadow: false, backgroundColor: '#000', focusable: true,
      })
      overlays.set(d.id, win)
      win.setAlwaysOnTop(true, 'screen-saver')
      win.setBounds(d.bounds)
      const { width: pw, height: ph } = img.getSize(1)
      const init: OverlayInit = {
        mode, displayId: d.id, scale: d.scaleFactor, w: d.bounds.width, h: d.bounds.height, pw, ph, pixels: new Uint8Array(img.toBitmap({ scaleFactor: 1 })),
        windows: wins.map((w) => {
          const r = process.platform === 'win32' ? screen.screenToDipRect(null, { x: w.rect.x, y: w.rect.y, width: w.rect.w, height: w.rect.h }) : { x: w.rect.x, y: w.rect.y, width: w.rect.w, height: w.rect.h }
          return { title: w.title, x: r.x - d.bounds.x, y: r.y - d.bounds.y, w: r.width, h: r.height }
        }).filter((r) => r.x < d.bounds.width && r.y < d.bounds.height && r.x + r.w > 0 && r.y + r.h > 0),
        cursor: screen.getDisplayNearestPoint(cursor).id === d.id ? { x: cursor.x - d.bounds.x, y: cursor.y - d.bounds.y } : null,
      }
      win.on('closed', () => overlays.delete(d.id))
      const onReady = (e: Electron.IpcMainEvent) => {
        if (e.sender !== win.webContents) return
        ipcMain.off('overlay-ready', onReady)
        send(win.webContents, 'overlay', init)
      }
      ipcMain.on('overlay-ready', onReady)
      win.on('closed', () => ipcMain.off('overlay-ready', onReady))
      load(win, 'overlay')
    }
  } catch (e) {
    closeOverlays()
    throw e
  } finally {
    busy = false
  }
}
export function closeOverlays() {
  for (const w of overlays.values()) if (!w.isDestroyed()) w.destroy()
  overlays.clear()
  if (restoreMain) { restoreMain = false; mainWindow()?.show() }
}

const KEEP = 40
const dir = () => join(app.getPath('userData'), 'captures')
async function remember(png: Uint8Array): Promise<CaptureItem> {
  await mkdir(dir(), { recursive: true })
  const { width: w, height: h } = nativeImage.createFromBuffer(Buffer.from(png)).getSize(1)
  const at = Date.now()
  const name = `${at}_${w}x${h}.png`
  await writeFile(join(dir(), name), png)
  const old = (await readdir(dir())).filter((f) => f.endsWith('.png')).sort().reverse().slice(KEEP)
  await Promise.all(old.map((f) => rm(join(dir(), f), { force: true })))
  return { id: name, at, w, h, path: join(dir(), name), name: `캡처 ${stamp(new Date(at))}.png` }
}
const itemPath = (id: string) => { if (!/^\d+_\d+x\d+\.png$/.test(id)) throw new UserError('없는 캡처예요'); return join(dir(), id) }

export async function captureFull() {
  const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const png = new Uint8Array((await grab(d)).toPNG({ scaleFactor: 1 }))
  const item = await remember(png)
  await writeClipImage(png)
  broadcast('captured', item)
  return item
}
export function pinImage(png: Uint8Array, at?: { x: number; y: number }) {
  const img = nativeImage.createFromBuffer(Buffer.from(png))
  const scale = screen.getDisplayNearestPoint(at ?? screen.getCursorScreenPoint()).scaleFactor
  const { width, height } = img.getSize(1)
  const [w, h] = [Math.round(width / scale), Math.round(height / scale)]
  const win = makeWindow({ width: Math.max(60, w), height: Math.max(40, h), ...at, frame: false, alwaysOnTop: true, skipTaskbar: true, resizable: true, minWidth: 40, minHeight: 30, backgroundColor: '#fff', hasShadow: true, title: '고정한 그림' })
  win.setAspectRatio(w / h)
  win.setAlwaysOnTop(true, 'floating')
  win.webContents.once('did-finish-load', () => { send(win.webContents, 'pin', { png, w, h }); win.showInactive() })
  load(win, 'pin')
}

// ── 녹화 ────────────────────────────────────────────────────
let armed: { sourceId: string; audio: boolean } | null = null
let recbar: BrowserWindow | null = null
export function setupRecorder() {
  session.defaultSession.setDisplayMediaRequestHandler((_req, cb) => {
    const a = armed
    armed = null
    if (!a) return cb(null)
    void desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 0, height: 0 } }).then((l) => {
      const video = l.find((s) => s.id === a.sourceId)
      cb(video ? { video, ...(a.audio && process.platform === 'win32' ? { audio: 'loopback' as const } : {}) } : null)
    }, () => cb(null))
  })
}

export const capture = {
  start: (m: OverlayMode, delay = 0) => new Promise<void>((ok, no) => setTimeout(() => startOverlay(m, true).then(ok, no), delay * 1000)),
  full: async (delay = 0) => {
    const m = mainWindow()
    const back = !!m?.isVisible()
    if (back) m!.hide()
    try {
      await new Promise((r) => setTimeout(r, 250 + delay * 1000))
      return await captureFull()
    } finally { if (back) showMain() }
  },
  show: () => { const w = callerWindow(); w.show(); if (overlays.size && w === [...overlays.values()][0]) w.focus() },
  cancel: () => closeOverlays(),
  async finish(action: 'copy' | 'save' | 'edit' | 'pin' | 'ocr', png: Uint8Array, at?: { x: number; y: number }) {
    const b = callerWindow().getBounds()
    closeOverlays()
    if (action === 'ocr') { openTool('ocr', { png }); return null }
    const item = await remember(png)
    if (action === 'copy') await writeClipImage(png)
    if (action === 'pin') pinImage(png, at && { x: b.x + Math.round(at.x), y: b.y + Math.round(at.y) })
    if (action === 'edit') openTool('capture', { captureId: item.id })
    broadcast('captured', item)
    if (action === 'save') {
      const path = await freePath(join(await saveFolder('캡처'), safeName(item.name)))
      await writeFile(path, png)
      broadcast('toast', { text: `저장했어요: ${path}` })
      return path
    }
    return null
  },
  async picked(hex: string) {
    closeOverlays()
    colors.update((l) => [hex, ...l.filter((c) => c !== hex)].slice(0, 36))
    await clipboard.writeText(hex)
    broadcast('picked', { hex })
  },
  measured: (w: number, h: number) => broadcast('measured', { w, h }),
  area(rect: Rect | null) {
    const w = callerWindow()
    const id = [...overlays].find(([, o]) => o === w)?.[0]
    const d = screen.getAllDisplays().find((x) => x.id === id)
    closeOverlays()
    send(mainWindow()?.webContents, 'record-area', rect && d ? { displayId: d.id, rect, scale: d.scaleFactor } : null)
  },
  colors: () => colors.get(),
  clearColors: () => colors.set([]),
  async list(): Promise<CaptureItem[]> {
    const names = (await readdir(dir()).catch(() => [])).filter((f) => /^\d+_\d+x\d+\.png$/.test(f)).sort().reverse()
    return names.map((id) => { const [, at, w, h] = /^(\d+)_(\d+)x(\d+)/.exec(id)!; return { id, at: Number(at), w: Number(w), h: Number(h), path: join(dir(), id), name: `캡처 ${stamp(new Date(Number(at)))}.png` } })
  },
  read: async (id: string) => new Uint8Array(await readFile(itemPath(id))),
  remove: (id: string) => rm(itemPath(id), { force: true }),
  keep: (png: Uint8Array) => remember(png),
  pin: (png: Uint8Array) => pinImage(png),
  closePin: () => callerWindow().close(),

  async sources(): Promise<ScreenSource[]> {
    const mine = mainWindow()?.getMediaSourceId()
    const l = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 480, height: 300 }, fetchWindowIcons: true })
    const ds = screen.getAllDisplays()
    return l.filter((s) => s.id !== mine && !s.thumbnail.isEmpty()).map((s) => {
      const disp = s.id.startsWith('screen:')
      const d = disp ? (ds.find((x) => String(x.id) === s.display_id) ?? ds[0]) : undefined
      return {
        id: s.id, display: disp, name: disp ? (ds.length > 1 ? `모니터 ${ds.indexOf(d!) + 1}` : '전체 화면') : s.name, thumb: s.thumbnail.toDataURL(), icon: s.appIcon && !s.appIcon.isEmpty() ? s.appIcon.toDataURL() : undefined,
        w: d ? Math.round(d.size.width * d.scaleFactor) : 0, h: d ? Math.round(d.size.height * d.scaleFactor) : 0,
      }
    })
  },
  sourceOfDisplay: async (displayId: number) => {
    const l = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } })
    return (l.find((s) => s.display_id === String(displayId)) ?? l[0])?.id ?? null
  },
  arm: (sourceId: string, audio: boolean) => { armed = { sourceId, audio } },
  /** 녹화 중에 떠 있는 작은 조작 막대. 녹화본에는 찍히지 않는다. */
  recbar(on: boolean) {
    recbar?.destroy()
    recbar = null
    if (!on) return
    const { workArea: a } = screen.getPrimaryDisplay()
    recbar = makeWindow({ width: 236, height: 52, x: a.x + a.width - 256, y: a.y + a.height - 72, frame: false, transparent: true, resizable: false, alwaysOnTop: true, skipTaskbar: true, focusable: true, hasShadow: false, title: '녹화 조작' })
    recbar.setAlwaysOnTop(true, 'screen-saver')
    recbar.setContentProtection(true)
    recbar.webContents.once('did-finish-load', () => recbar?.showInactive())
    load(recbar, 'recbar')
  },
  recState: (state: 'recording' | 'paused' | 'saving', ms: number) => send(recbar?.webContents, 'rec-state', { state, ms }),
  recCommand: (c: 'stop' | 'pause' | 'resume' | 'cancel') => send(mainWindow()?.webContents, 'rec-command', c),
  size: async (id: string) => (await stat(itemPath(id))).size,
}
