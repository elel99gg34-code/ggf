import { app } from 'electron'
import { join } from 'node:path'
import { HOTKEYS, type HotkeyId } from '@shared/tools'
import type { Alarm, ClipItem, Note, Settings, Snippet, TimerItem, UndoEntry } from '@shared/types'
import { Store } from './store'

export const settings = new Store<Settings>('settings', () => ({
  theme: 'system',
  hotkeys: Object.fromEntries(HOTKEYS.map((h) => [h.id, h.def])) as Record<HotkeyId, string>,
  launchAtLogin: false,
  closeToTray: true,
  clipboard: { enabled: false, max: 200, images: true },
  saveDir: join(app.getPath('documents'), '뚝딱'),
  captureSound: true,
  favorites: ['capture', 'image', 'pdf', 'calc'],
  recents: [],
  welcomed: false,
}))
export const clips = new Store<ClipItem[]>('clipboard', () => [], true)
export const notes = new Store<Note[]>('notes', () => [])
export const snippets = new Store<Snippet[]>('snippets', () => [
  { id: 'hello', name: '메일 첫인사', body: '안녕하세요.\n\n', used: 0 },
  { id: 'today', name: '오늘 날짜', body: '{날짜한글} {요일}', used: 0 },
])
export const timers = new Store<TimerItem[]>('timers', () => [])
export const alarms = new Store<Alarm[]>('alarms', () => [])
export const undoLog = new Store<UndoEntry[]>('undo', () => [])
export const colors = new Store<string[]>('colors', () => [])
