import { create } from 'zustand'
import { toolById } from '@shared/tools'
import type { Settings, ToolPayload } from '@shared/types'
import { api, AppError } from './bridge'

export interface Toast { id: number; text: string; tone: 'ok' | 'bad' | 'plain'; action?: { label: string; run: () => void } }
export type View = 'home' | 'settings' | string
interface State {
  settings: Settings | null
  view: View
  opened: string[]
  payloads: Record<string, { n: number; data: ToolPayload } | undefined>
  busy: Record<string, boolean>
  toasts: Toast[]
  dropped: string[] | null
  homeQuery: string
}
export const useApp = create<State>(() => ({ settings: null, view: 'home', opened: [], payloads: {}, busy: {}, toasts: [], dropped: null, homeQuery: '' }))
const { getState: get, setState: set } = useApp

let n = 0
export function openTool(id: string, payload?: ToolPayload) {
  if (id === 'home') return set({ view: 'home' })
  if (id === 'settings') return set({ view: 'settings' })
  if (!toolById(id)) return
  const s = get()
  let opened = s.opened.includes(id) ? s.opened : [...s.opened, id]
  // 오래 켜 둔 화면이 쌓이지 않게, 쉬고 있는 것 중 가장 오래된 하나를 닫는다
  if (opened.length > 10) { const idle = opened.find((o) => o !== id && !s.busy[o]); opened = opened.filter((o) => o !== idle) }
  set({ view: id, opened, payloads: payload ? { ...s.payloads, [id]: { n: ++n, data: payload } } : s.payloads })
  void api.app.used(id)
}
export function closeTool(id: string) {
  const s = get()
  const at = s.opened.indexOf(id)
  const opened = s.opened.filter((o) => o !== id)
  set({ opened, view: s.view === id ? (opened[Math.min(at, opened.length - 1)] ?? 'home') : s.view, payloads: { ...s.payloads, [id]: undefined } })
}
export const setBusy = (id: string, on: boolean) => { if (!!get().busy[id] !== on) set((s) => ({ busy: { ...s.busy, [id]: on } })) }
export const patchSettings = async (p: Partial<Settings>) => set({ settings: await api.app.set(p) })
export function toggleFavorite(id: string) {
  const f = get().settings!.favorites
  void patchSettings({ favorites: f.includes(id) ? f.filter((x) => x !== id) : [...f, id] })
}

export function toast(text: string, tone: Toast['tone'] = 'ok', action?: Toast['action']) {
  const id = ++n
  set((s) => ({ toasts: [...s.toasts.filter((t) => t.text !== text), { id, text, tone, action }].slice(-3) }))
  setTimeout(() => dismiss(id), action ? 8000 : tone === 'bad' ? 7000 : 3200)
}
export const dismiss = (id: number) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
/** 실패하면 알림으로 보여 준다. 사용자가 멈춘 경우는 조용히 넘어간다. */
export async function attempt<T>(p: Promise<T> | (() => Promise<T>)): Promise<T | undefined> {
  try { return await (typeof p === 'function' ? p() : p) } catch (e) {
    if (!(e instanceof AppError && e.aborted)) toast((e as Error).message || '알 수 없는 문제가 생겼어요', 'bad')
    return undefined
  }
}
export async function copy(text: string, what = '복사했어요') {
  await attempt(api.files.copyText(text))
  toast(what)
}
