import { Worker } from 'node:worker_threads'
import workerPath from './worker?modulePath'
import type { JobProgress } from '@shared/types'
import { caller, send, UserError } from './rpc'

const running = new Map<string, AbortController>()
export type Report = (p: Omit<JobProgress, 'id'>) => void

export const abortError = () => Object.assign(new Error('멈췄어요'), { name: 'AbortError' })

/** 오래 걸리는 일을 묶어 진행률과 취소를 붙인다 */
export async function job<T>(id: string, work: (signal: AbortSignal, report: Report) => Promise<T>): Promise<T> {
  const ctl = new AbortController()
  running.get(id)?.abort()
  running.set(id, ctl)
  const to = caller()
  let last = 0
  try {
    return await work(ctl.signal, (p) => {
      const now = Date.now()
      if (now - last < 80 && p.ratio !== 1) return
      last = now
      send(to, 'job', { id, ...p })
    })
  } finally {
    if (running.get(id) === ctl) running.delete(id)
  }
}
export const jobs = { cancel: (id: string) => { running.get(id)?.abort() } }
export const cancelAllJobs = () => running.forEach((c) => c.abort())

type Msg = { type: 'progress'; data: Omit<JobProgress, 'id'> } | { type: 'done'; value: unknown } | { type: 'error'; message: string; user: boolean; code?: string; path?: string; aborted: boolean }

/** 무거운 파일 작업은 별도 스레드에서 돌려 화면이 멈추지 않게 한다 */
export function inWorker<T>(task: string, data: unknown, signal: AbortSignal, report: Report): Promise<T> {
  return new Promise((resolve, reject) => {
    const w = new Worker(workerPath, { workerData: { task, data } })
    const stop = () => {
      w.postMessage('cancel')
      setTimeout(() => void w.terminate(), 3000).unref()
    }
    signal.addEventListener('abort', stop, { once: true })
    const finish = () => { signal.removeEventListener('abort', stop); void w.terminate() }
    w.on('message', (m: Msg) => {
      if (m.type === 'progress') return report(m.data)
      finish()
      if (m.type === 'done') resolve(m.value as T)
      else reject(m.aborted ? abortError() : m.user ? new UserError(m.message) : Object.assign(new Error(m.message), { code: m.code, path: m.path }))
    })
    w.on('error', (e) => { finish(); reject(e) })
    w.on('exit', () => reject(signal.aborted ? abortError() : new Error('작업이 갑자기 끝났어요')))
  })
}
