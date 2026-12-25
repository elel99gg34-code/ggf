import { app, dialog, nativeTheme, shell } from 'electron'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { HOTKEYS, type HotkeyId } from '@shared/tools'
import type { Alarm, Note, Settings, Snippet, ToolPayload } from '@shared/types'
import { jobs } from './jobs'
import { broadcast, callerWindow, UserError, type ApiShape } from './rpc'
import { capture } from './services/capture'
import { files } from './services/files'
import { media } from './services/media'
import { apps, net } from './services/net'
import { alarm, clip, note, snippet, timer, watchClipboard } from './services/notebook'
import { system } from './services/system'
import { alarms, notes, settings, snippets } from './settings'
import { ACTIONS, failedHotkeys, hideLauncher, refreshTray, registerHotkeys } from './shell'
import { newId } from './store'
import { makeWindow, openTool, rendererReady, setQuitting, setTitleBar } from './windows'

function applySettings(next: Settings, prev?: Settings) {
  nativeTheme.themeSource = next.theme
  if (app.isPackaged && prev?.launchAtLogin !== next.launchAtLogin) app.setLoginItemSettings({ openAtLogin: next.launchAtLogin, args: ['--hidden'], name: '뚝딱' })
  if (!prev || prev.clipboard.enabled !== next.clipboard.enabled) void watchClipboard()
  if (!prev || JSON.stringify(prev.hotkeys) !== JSON.stringify(next.hotkeys)) registerHotkeys()
  refreshTray()
}
export const initSettings = () => applySettings(settings.get(), undefined)

const appApi = {
  info: () => ({ version: app.getVersion(), platform: process.platform, packaged: app.isPackaged, electron: process.versions.electron, chrome: process.versions.chrome, data: app.getPath('userData') }),
  ready: () => rendererReady(),
  titleBar: (onMat: boolean) => setTitleBar(onMat),
  settings: () => settings.get(),
  set(patch: Partial<Settings>) {
    const prev = settings.get()
    const next = settings.set({ ...prev, ...patch })
    applySettings(next, prev)
    broadcast('settings', next)
    return next
  },
  setHotkey(id: HotkeyId, key: string) {
    const prev = settings.get()
    const other = key && HOTKEYS.find((h) => h.id !== id && prev.hotkeys[h.id] === key)
    if (other) throw new UserError(`'${other.name}'에서 이미 쓰는 단축키예요`)
    appApi.set({ hotkeys: { ...prev.hotkeys, [id]: key } })
    if (registerHotkeys().includes(id)) {
      appApi.set({ hotkeys: prev.hotkeys })
      throw new UserError('다른 프로그램이 이미 쓰는 단축키예요')
    }
  },
  failedHotkeys: () => failedHotkeys(),
  /** 단축키를 새로 입력받는 동안에는 전역 단축키를 잠시 끈다 */
  pauseHotkeys: (on: boolean) => { if (on) void import('electron').then((e) => e.globalShortcut.unregisterAll()); else registerHotkeys() },
  async chooseSaveDir() {
    const r = await dialog.showOpenDialog(callerWindow(), { properties: ['openDirectory', 'createDirectory'], defaultPath: settings.get().saveDir })
    return r.filePaths[0] ? appApi.set({ saveDir: r.filePaths[0] }) : settings.get()
  },
  used: (id: string) => { appApi.set({ recents: [id, ...settings.get().recents.filter((x) => x !== id)].slice(0, 12) }) },
  run: (id: HotkeyId) => ACTIONS[id](),
  open: (id: string, payload?: ToolPayload) => { hideLauncher(); openTool(id, payload) },
  hideSelf: () => callerWindow().hide(),
  openData: () => shell.openPath(app.getPath('userData')),
  licenses: () => readFile(join(app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'build'), 'THIRD-PARTY.txt'), 'utf8').catch(() => ''),
  async exportData() {
    const r = await dialog.showSaveDialog(callerWindow(), { defaultPath: join(app.getPath('documents'), `뚝딱 백업 ${new Date().toISOString().slice(0, 10)}.json`), filters: [{ name: '뚝딱 백업', extensions: ['json'] }] })
    if (!r.filePath) return null
    // 클립보드 기록은 개인적인 내용이 많아 백업에 넣지 않는다
    await writeFile(r.filePath, JSON.stringify({ app: 'ttukttak', version: 1, notes: notes.get(), snippets: snippets.get(), alarms: alarms.get() }, null, 2))
    return r.filePath
  },
  async importData() {
    const r = await dialog.showOpenDialog(callerWindow(), { properties: ['openFile'], filters: [{ name: '뚝딱 백업', extensions: ['json'] }] })
    if (!r.filePaths[0]) return null
    let j: { app?: string; notes?: Note[]; snippets?: Snippet[]; alarms?: Alarm[] }
    try { j = JSON.parse(await readFile(r.filePaths[0], 'utf8')) } catch { throw new UserError('백업 파일을 읽을 수 없어요') }
    if (j.app !== 'ttukttak') throw new UserError('뚝딱에서 만든 백업 파일이 아니에요')
    const merge = <T extends { id: string }>(old: T[], add: unknown): T[] => {
      const list = (Array.isArray(add) ? add : []).filter((x): x is T => !!x && typeof x === 'object')
      const ids = new Set(old.map((x) => x.id))
      return [...old, ...list.filter((x) => !ids.has(x.id)).map((x) => ({ ...x, id: typeof x.id === 'string' ? x.id : newId() }))]
    }
    const count = (j.notes?.length ?? 0) + (j.snippets?.length ?? 0) + (j.alarms?.length ?? 0)
    notes.update((l) => merge(l, j.notes?.map((n) => ({ ...n, body: String(n.body ?? ''), sticky: undefined }))))
    snippets.update((l) => merge(l, j.snippets?.map((s) => ({ ...s, name: String(s.name), body: String(s.body) }))))
    alarms.update((l) => merge(l, j.alarms))
    broadcast('notes', null)
    broadcast('alarms', alarms.get())
    return count
  },
  /** HTML을 PDF로. 스크립트가 꺼진 숨은 창에서 인쇄한다. */
  async printPdf(html: string): Promise<Uint8Array> {
    const w = makeWindow({ webPreferences: { javascript: false, preload: undefined } })
    try {
      await w.loadURL(`data:text/html;charset=utf-8;base64,${Buffer.from(html).toString('base64')}`)
      return new Uint8Array(await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { top: 0.7, bottom: 0.7, left: 0.7, right: 0.7 } }))
    } finally { w.destroy() }
  },
  quit: () => { setQuitting(); app.quit() },
}

export const api = { app: appApi, jobs, files, media, system, capture, clip, note, snippet, timer, alarm, net, apps }
export type MainApi = typeof api
export const apiShape = api as unknown as ApiShape
