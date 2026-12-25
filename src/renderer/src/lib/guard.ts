import { useEffect, useRef, useState } from 'react'
import type { Jobs } from './guard.worker'

export interface Guarded<T> { value?: T; error?: string; slow?: boolean; busy: boolean }
/**
 * 사람이 적은 정규식은 영영 끝나지 않을 수 있다((a+)+ 같은 것). 따로 띄운 스레드에서 돌리고
 * 시간을 넘기면 스레드를 버려서 화면이 멈추지 않게 한다. 새 결과가 올 때까지는 앞의 결과를 준다.
 */
export function useGuarded<K extends keyof Jobs>(kind: K, input: Parameters<Jobs[K]>[0] | null, deps: unknown[], limit = 1500): Guarded<ReturnType<Jobs[K]>> {
  const [r, set] = useState<Guarded<ReturnType<Jobs[K]>>>({ busy: input !== null })
  const worker = useRef<Worker | null>(null)
  const running = useRef(false)
  const n = useRef(0)
  const drop = () => { worker.current?.terminate(); worker.current = null; running.current = false }
  useEffect(() => drop, [])
  useEffect(() => {
    if (input === null) return set({ busy: false })
    if (running.current) drop()
    const id = ++n.current
    const w = (worker.current ??= new Worker(new URL('./guard.worker.ts', import.meta.url), { type: 'module' }))
    running.current = true
    set((old) => ({ ...old, busy: true }))
    const timer = setTimeout(() => { drop(); set({ slow: true, busy: false }) }, limit)
    w.onmessage = (e: MessageEvent<{ id: number; value?: ReturnType<Jobs[K]>; error?: string }>) => {
      if (e.data.id !== id) return
      clearTimeout(timer)
      running.current = false
      set({ value: e.data.value, error: e.data.error, busy: false })
    }
    w.postMessage({ id, kind, input })
    return () => clearTimeout(timer)
  }, deps)
  return r
}
export const SLOW = '패턴이 너무 오래 걸려서 도중에 멈췄어요. 겹친 반복(예: (a+)+)이 있는지 살펴보세요.'
