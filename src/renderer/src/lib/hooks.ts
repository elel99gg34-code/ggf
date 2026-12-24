import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { EventMap, JobProgress, ToolPayload } from '@shared/types'
import { api, AppError, on } from './bridge'
import { setBusy, toast, useApp } from './store'

export const ToolCtx = createContext<{ id: string; active: boolean }>({ id: '', active: true })
export const useTool = () => useContext(ToolCtx)

export function useEvent<K extends keyof EventMap>(name: K, fn: (d: EventMap[K]) => void) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => on(name, (d) => ref.current(d)), [name])
}
/** 다른 도구나 탐색기에서 넘겨받은 파일·글 */
export function usePayload(fn: (p: ToolPayload) => void) {
  const { id } = useTool()
  const p = useApp((s) => s.payloads[id])
  const seen = useRef(0)
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => { if (p && p.n !== seen.current) { seen.current = p.n; ref.current(p.data) } }, [p])
}
/** 앱을 껐다 켜도 남는 도구 설정 */
export function useSaved<T>(key: string, init: T): [T, (v: T | ((old: T) => T)) => void] {
  const k = `tt:${key}`
  const [v, set] = useState<T>(() => {
    try { const raw = localStorage.getItem(k); if (raw === null) return init; const got = JSON.parse(raw) as T; return init && typeof init === 'object' && !Array.isArray(init) ? { ...init, ...got } : got } catch { return init }
  })
  const save = useCallback((next: T | ((old: T) => T)) => set((old) => {
    const value = typeof next === 'function' ? (next as (o: T) => T)(old) : next
    try { localStorage.setItem(k, JSON.stringify(value)) } catch { /* 저장 공간이 없으면 이번에만 쓴다 */ }
    return value
  }), [k])
  return [v, save]
}
export function useJob() {
  const { id: tool } = useTool()
  const [progress, setProgress] = useState<JobProgress | null>(null)
  const current = useRef('')
  useEvent('job', (p) => { if (p.id === current.current) setProgress(p) })
  const run = useCallback(async <T,>(work: (id: string) => Promise<T>): Promise<T | undefined> => {
    const id = crypto.randomUUID()
    current.current = id
    setProgress({ id })
    setBusy(tool, true)
    try { return await work(id) } catch (e) {
      if (!(e instanceof AppError && e.aborted)) toast((e as Error).message, 'bad')
      return undefined
    } finally {
      if (current.current === id) { current.current = ''; setProgress(null); setBusy(tool, false) }
    }
  }, [tool])
  const cancel = useCallback(() => { if (current.current) void api.jobs.cancel(current.current) }, [])
  /** 화면 쪽에서 직접 도는 작업의 진행률 */
  const report = useCallback((p: Omit<JobProgress, 'id'>) => setProgress({ id: current.current, ...p }), [])
  return { progress, running: !!progress, run, cancel, report }
}
export function useInterval(fn: () => void, ms: number | null) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    if (ms === null) return
    const t = setInterval(() => ref.current(), ms)
    return () => clearInterval(t)
  }, [ms])
}
export function useNow(ms: number | null = 1000) {
  const [now, set] = useState(Date.now())
  useInterval(() => set(Date.now()), ms)
  return now
}
/** 붙여넣은 그림이나 파일을 받는다 */
export function usePaste(fn: (files: File[]) => void) {
  const { active } = useTool()
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    if (!active) return
    const h = (e: ClipboardEvent) => { const f = [...(e.clipboardData?.files ?? [])]; if (f.length) { e.preventDefault(); ref.current(f) } }
    window.addEventListener('paste', h)
    return () => window.removeEventListener('paste', h)
  }, [active])
}
export function useObjectUrl(data: Blob | Uint8Array | null | undefined, type = 'image/png') {
  const [url, set] = useState('')
  useEffect(() => {
    if (!data) { set(''); return }
    const u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data as BlobPart], { type }))
    set(u)
    return () => URL.revokeObjectURL(u)
  }, [data, type])
  return url
}
