import type { MainApi } from '../../../main/api'
import type { EventMap } from '@shared/types'

interface Bridge {
  call(group: string, method: string, args: unknown[]): Promise<{ ok: true; value: unknown } | { ok: false; error: string; aborted?: boolean }>
  on(name: string, fn: (data: unknown) => void): () => void
  overlayReady(): void
  pathOf(file: File): string
}
declare global { interface Window { bridge: Bridge } }

type Remote<F> = F extends (...a: infer A) => infer R ? (...a: A) => Promise<Awaited<R>> : never
type Client = { [G in keyof MainApi]: { [M in keyof MainApi[G]]: Remote<MainApi[G][M]> } }

export class AppError extends Error { aborted = false }

/** 메인 프로세스 기능을 함수처럼 부른다: api.files.pick() */
export const api = new Proxy({} as Client, {
  get: (_, group: string) => new Proxy({}, {
    get: (_t, method: string) => async (...args: unknown[]) => {
      const r = await window.bridge.call(group, method, args)
      if (r.ok) return r.value
      const e = new AppError(r.error)
      e.aborted = !!r.aborted
      throw e
    },
  }),
})
export const on = <K extends keyof EventMap>(name: K, fn: (d: EventMap[K]) => void) => window.bridge.on(name, fn as (d: unknown) => void)
