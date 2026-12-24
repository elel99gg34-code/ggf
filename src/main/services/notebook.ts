// 클립보드 기록, 메모(스티커), 상용구, 타이머, 알림: 앱이 창을 닫고 있어도 도는 것들
import { app, BrowserWindow, clipboard, nativeImage, Notification, screen } from 'electron'
import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fillSnippet } from '@shared/lib/text'
import type { Alarm, ClipItem, Note, NoteColor, Snippet, TimerItem } from '@shared/types'
import { clipboardSeq, focusWindow, foreground, pasteKeys } from '../native/win32'
import { broadcast, caller, callerWindow, UserError } from '../rpc'
import { alarms, clips, notes, settings, snippets, timers } from '../settings'
import { newId } from '../store'
import { load, makeWindow, openTool } from '../windows'
import { isSecret, readClipImage, writeClipImage } from './clip-io'

// ── 클립보드 ─────────────────────────────────────────────────
const clipDir = () => join(app.getPath('userData'), 'clips')
const clipFile = (id: string) => join(clipDir(), `${id.replace(/[^a-z0-9-]/gi, '')}.png`)
let seq = -2
let lastHash = ''
let polling = false
const digest = (b: Uint8Array | string) => createHash('sha1').update(b).digest('hex')

async function poll() {
  const cfg = settings.get().clipboard
  if (!cfg.enabled || polling) return
  const now = clipboardSeq()
  if (now !== -1 && now === seq) return
  polling = true
  try {
    seq = now
    if (await isSecret()) return
    const text = await clipboard.readText().catch(() => '')
    if (text) {
      const h = digest(text)
      if (h === lastHash || text.length > 1_000_000 || !text.trim()) return
      lastHash = h
      add({ id: newId(), kind: 'text', text, at: Date.now(), pinned: false, bytes: Buffer.byteLength(text) })
    } else if (cfg.images) {
      const png = await readClipImage()
      if (!png || png.length > 40e6) return
      const h = digest(png)
      if (h === lastHash) return
      lastHash = h
      const { width: w, height: h2 } = nativeImage.createFromBuffer(Buffer.from(png)).getSize(1)
      const id = newId()
      await mkdir(clipDir(), { recursive: true })
      await writeFile(clipFile(id), png)
      add({ id, kind: 'image', text: '', at: Date.now(), pinned: false, w, h: h2, bytes: png.length })
    }
  } finally { polling = false }
}
function add(item: ClipItem) {
  clips.update((list) => {
    const rest = item.kind === 'text' ? list.filter((c) => !(c.kind === 'text' && c.text === item.text) || c.pinned) : list
    if (item.kind === 'text' && rest.some((c) => c.pinned && c.text === item.text)) return rest
    const next = [item, ...rest]
    const loose = next.filter((c) => !c.pinned)
    const drop = new Set(loose.slice(settings.get().clipboard.max).map((c) => c.id))
    for (const c of next) if (drop.has(c.id) && c.kind === 'image') void rm(clipFile(c.id), { force: true })
    return next.filter((c) => !drop.has(c.id))
  })
  broadcast('clipboard', null)
}
let clipTimer: NodeJS.Timeout | undefined
export async function watchClipboard() {
  clearInterval(clipTimer)
  if (!settings.get().clipboard.enabled) return
  // 켜기 전에 복사해 둔 내용은 담지 않는다
  seq = clipboardSeq()
  lastHash = digest(await clipboard.readText().catch(() => ''))
  clipTimer = setInterval(() => void poll(), 500)
}
export async function sweepClips() {
  const keep = new Set(clips.get().map((c) => `${c.id}.png`))
  for (const f of await readdir(clipDir()).catch(() => [])) if (!keep.has(f)) await rm(join(clipDir(), f), { force: true })
}

/** 직전에 쓰던 창. 실행기에서 고른 글을 그 창에 붙여넣는다. */
let target: string | null = null
export const rememberTarget = () => { target = foreground() }
async function pasteInto(write: () => Promise<void>) {
  await write()
  const w = BrowserWindow.fromWebContents(caller())
  w?.hide()
  if (!target) return
  focusWindow(target)
  setTimeout(pasteKeys, 120)
}

export const clip = {
  list: (q = '', limit = 200): ClipItem[] => {
    const k = q.trim().toLowerCase()
    return clips.get().filter((c) => !k || c.text.toLowerCase().includes(k)).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at - a.at).slice(0, limit).map((c) => (c.text.length > 4000 ? { ...c, text: c.text.slice(0, 4000) } : c))
  },
  image: async (id: string) => new Uint8Array(await readFile(clipFile(id))),
  async copy(id: string) {
    const c = clips.get().find((x) => x.id === id)
    if (!c) throw new UserError('지워진 기록이에요')
    if (c.kind === 'text') { lastHash = digest(c.text); await clipboard.writeText(c.text) } else { const png = await readFile(clipFile(id)); lastHash = digest(png); await writeClipImage(png) }
    clips.update((l) => l.map((x) => (x.id === id ? { ...x, at: Date.now() } : x)))
    broadcast('clipboard', null)
  },
  paste: (id: string) => pasteInto(() => clip.copy(id)),
  pasteText: (text: string) => pasteInto(() => clipboard.writeText(text)),
  full: (id: string) => clips.get().find((x) => x.id === id)?.text ?? '',
  pin: (id: string, on: boolean) => { clips.update((l) => l.map((x) => (x.id === id ? { ...x, pinned: on } : x))); broadcast('clipboard', null) },
  async remove(ids: string[]) {
    clips.update((l) => l.filter((x) => !ids.includes(x.id)))
    await Promise.all(ids.map((i) => rm(clipFile(i), { force: true })))
    broadcast('clipboard', null)
  },
  async clear() { await clip.remove(clips.get().filter((c) => !c.pinned).map((c) => c.id)) },
}

// ── 메모 ────────────────────────────────────────────────────
const stickies = new Map<string, BrowserWindow>()
function openSticky(n: Note) {
  const had = stickies.get(n.id)
  if (had) { had.show(); had.focus(); return }
  const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
  const step = (stickies.size % 8) * 28
  let s = n.sticky ?? { x: a.x + a.width - 320 - step, y: a.y + 60 + step, w: 280, h: 260, open: true }
  // 모니터를 뺐을 때 화면 밖에 남지 않게 한다
  const visible = screen.getAllDisplays().some(({ workArea: d }) => s.x < d.x + d.width - 40 && s.x + s.w > d.x + 40 && s.y < d.y + d.height - 30 && s.y >= d.y - 10)
  if (!visible) s = { ...s, x: a.x + a.width - s.w - 40, y: a.y + 60 }
  const win = makeWindow({ x: s.x, y: s.y, width: s.w, height: s.h, minWidth: 180, minHeight: 120, frame: false, alwaysOnTop: true, skipTaskbar: true, title: '메모', maximizable: false, fullscreenable: false })
  stickies.set(n.id, win)
  const save = (open = true) => {
    const b = win.getBounds()
    notes.update((l) => l.map((x) => (x.id === n.id ? { ...x, sticky: { x: b.x, y: b.y, w: b.width, h: b.height, open } } : x)))
  }
  win.on('moved', () => save()).on('resized', () => save())
  win.on('close', () => { if (!closingAll) save(false) })
  win.on('closed', () => { stickies.delete(n.id); broadcast('notes', null) })
  win.once('ready-to-show', () => win.show())
  load(win, 'sticky', `?id=${encodeURIComponent(n.id)}`)
  save()
}
let closingAll = false
export const freezeStickies = () => { closingAll = true }
export const restoreStickies = () => notes.get().filter((n) => n.sticky?.open).forEach(openSticky)

export const note = {
  list: () => [...notes.get()].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updated - a.updated),
  get: (id: string) => notes.get().find((n) => n.id === id) ?? null,
  create(body = '', color: NoteColor = 'yellow', stick = false): Note {
    const n: Note = { id: newId(), body, color, updated: Date.now(), pinned: false }
    notes.update((l) => [n, ...l])
    broadcast('notes', null)
    if (stick) openSticky(n)
    return n
  },
  update(id: string, patch: Partial<Pick<Note, 'body' | 'color' | 'pinned'>>) {
    notes.update((l) => l.map((n) => (n.id === id ? { ...n, ...patch, updated: patch.body !== undefined ? Date.now() : n.updated } : n)))
    broadcast('notes', null)
  },
  remove(id: string) {
    const n = notes.get().find((x) => x.id === id)
    stickies.get(id)?.destroy()
    notes.update((l) => l.filter((x) => x.id !== id))
    broadcast('notes', null)
    return n ?? null
  },
  restore: (n: Note) => { notes.update((l) => [n, ...l.filter((x) => x.id !== n.id)]); broadcast('notes', null) },
  stick: (id: string) => { const n = notes.get().find((x) => x.id === id); if (n) openSticky(n) },
  unstick: (id: string) => stickies.get(id)?.close(),
  closeSelf: () => callerWindow().close(),
}

export const snippet = {
  list: () => [...snippets.get()].sort((a, b) => b.used - a.used),
  save(s: Snippet) {
    if (!s.name.trim() || !s.body) throw new UserError('이름과 내용을 채워 주세요')
    const item = { ...s, id: s.id || newId() }
    snippets.update((l) => (l.some((x) => x.id === item.id) ? l.map((x) => (x.id === item.id ? item : x)) : [...l, item]))
    return item
  },
  remove: (id: string) => { snippets.update((l) => l.filter((x) => x.id !== id)) },
  async paste(id: string, onlyCopy = false) {
    const s = snippets.get().find((x) => x.id === id)
    if (!s) throw new UserError('지워진 상용구예요')
    const text = fillSnippet(s.body, { clipboard: await clipboard.readText().catch(() => '') })
    snippets.update((l) => l.map((x) => (x.id === id ? { ...x, used: x.used + 1 } : x)))
    if (onlyCopy) await clipboard.writeText(text)
    else await pasteInto(() => clipboard.writeText(text))
    return text
  },
}

// ── 타이머 ───────────────────────────────────────────────────
const alive = new Map<string, NodeJS.Timeout>()
const pushTimers = () => broadcast('timers', timers.get())
const notify = (title: string, body: string, tool: string) => {
  if (!Notification.isSupported()) return
  const n = new Notification({ title, body, silent: true })
  n.on('click', () => openTool(tool))
  n.show()
}
function schedule(t: TimerItem) {
  clearTimeout(alive.get(t.id))
  alive.delete(t.id)
  if (t.endsAt === null) return
  const left = t.endsAt - Date.now()
  // setTimeout은 24.8일을 넘기면 바로 울리므로 나눠 기다린다
  alive.set(t.id, setTimeout(() => { if (t.endsAt! > Date.now() + 500) return schedule(t); fire(t.id) }, Math.max(0, Math.min(left, 86400000))))
}
function fire(id: string) {
  const t = timers.get().find((x) => x.id === id)
  alive.delete(id)
  if (!t) return
  broadcast('chime', { kind: 'timer' })
  const say = { timer: ['시간이 다 됐어요', t.label || '타이머'], focus: [`집중 ${t.round ?? 1}회 끝`, '쉬는 시간이에요. 잠깐 일어나 볼까요?'], rest: ['쉬는 시간 끝', '다시 집중할 시간이에요'] }[t.kind]
  notify(say[0], say[1], 'timer')
  timers.update((l) => l.map((x) => (x.id === id ? { ...x, done: true, endsAt: null, left: 0 } : x)))
  pushTimers()
}
export const timer = {
  list: () => timers.get(),
  add(label: string, ms: number, kind: TimerItem['kind'] = 'timer', round?: number) {
    if (!(ms > 0) || ms > 30 * 86400000) throw new UserError('시간을 1초에서 30일 사이로 정해 주세요')
    const t: TimerItem = { id: newId(), label, total: ms, endsAt: Date.now() + ms, left: ms, done: false, kind, round }
    timers.update((l) => [...l.filter((x) => kind === 'timer' || x.kind === 'timer'), t])
    schedule(t)
    pushTimers()
    return t
  },
  toggle(id: string) {
    timers.update((l) => l.map((t) => {
      if (t.id !== id) return t
      const n = t.endsAt !== null ? { ...t, left: Math.max(0, t.endsAt - Date.now()), endsAt: null } : { ...t, done: false, endsAt: Date.now() + (t.left || t.total), left: t.left || t.total }
      schedule(n)
      return n
    }))
    pushTimers()
  },
  reset(id: string) {
    timers.update((l) => l.map((t) => { if (t.id !== id) return t; const n = { ...t, left: t.total, endsAt: null, done: false }; schedule(n); return n }))
    pushTimers()
  },
  extend(id: string, ms: number) {
    timers.update((l) => l.map((t) => { if (t.id !== id) return t; const n = t.endsAt ? { ...t, endsAt: t.endsAt + ms, total: t.total + ms } : { ...t, left: t.left + ms, total: Math.max(t.total, t.left + ms), done: false }; schedule(n); return n }))
    pushTimers()
  },
  remove(id: string) {
    clearTimeout(alive.get(id))
    timers.update((l) => l.filter((t) => t.id !== id))
    pushTimers()
  },
}
export function resumeTimers() {
  for (const t of timers.get()) if (t.endsAt !== null) { if (t.endsAt < Date.now() - 60000) timers.update((l) => l.map((x) => (x.id === t.id ? { ...x, endsAt: null, left: 0, done: true } : x))); else schedule(t) }
}

export const alarm = {
  list: () => alarms.get(),
  save(a: Alarm) {
    if (!/^\d{2}:\d{2}$/.test(a.time)) throw new UserError('시각을 골라 주세요')
    const n = { ...a, id: a.id || newId(), lastFired: undefined }
    alarms.update((l) => (l.some((x) => x.id === n.id) ? l.map((x) => (x.id === n.id ? n : x)) : [...l, n]))
    broadcast('alarms', alarms.get())
    return n
  },
  remove: (id: string) => { alarms.update((l) => l.filter((x) => x.id !== id)); broadcast('alarms', alarms.get()) },
}
export function tickAlarms(now = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  const day = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
  const time = `${p(now.getHours())}:${p(now.getMinutes())}`
  for (const a of alarms.get()) {
    if (!a.on || a.time !== time || a.lastFired === `${day} ${time}`) continue
    if (a.date ? a.date !== day : a.days.length > 0 && !a.days.includes(now.getDay())) continue
    broadcast('chime', { kind: 'alarm' })
    notify(a.label || '알림', `${time}이에요`, 'alarm')
    // 요일을 고르지 않은 알림은 한 번만 울린다
    alarms.update((l) => l.map((x) => (x.id === a.id ? { ...x, lastFired: `${day} ${time}`, on: a.days.length > 0 } : x)))
    broadcast('alarms', alarms.get())
  }
}
