import { BrowserWindow, ipcMain, type WebContents } from 'electron'
import { AsyncLocalStorage } from 'node:async_hooks'
import type { EventMap } from '@shared/types'

const callers = new AsyncLocalStorage<WebContents>()
/** 지금 처리 중인 요청을 보낸 창 */
export const caller = () => callers.getStore()!
export const callerWindow = () => BrowserWindow.fromWebContents(caller())!

const CODES: Record<string, string> = {
  ENOENT: '파일이나 폴더를 찾을 수 없어요', EACCES: '권한이 없어서 열 수 없어요', EPERM: '권한이 없거나 다른 프로그램이 쓰는 중이에요', EBUSY: '다른 프로그램이 쓰는 중이에요',
  ENOSPC: '디스크에 남은 공간이 없어요', EEXIST: '같은 이름이 이미 있어요', ENOTDIR: '폴더가 아니에요', ENAMETOOLONG: '경로가 너무 길어요', ENOTFOUND: '주소를 찾을 수 없어요',
  ECONNREFUSED: '연결을 거절당했어요', ETIMEDOUT: '응답이 없어요', ENOTEMPTY: '폴더가 비어 있지 않아요',
}
export class UserError extends Error {}
export function explain(e: unknown): string {
  if (e instanceof UserError) return e.message
  const err = e as NodeJS.ErrnoException
  if (err?.code && CODES[err.code]) return CODES[err.code] + (err.path ? `: ${err.path}` : '')
  const m = err?.message ?? String(e)
  if (/net::ERR_(INTERNET_DISCONNECTED|NAME_NOT_RESOLVED|ADDRESS_UNREACHABLE)/.test(m)) return '인터넷에 연결되어 있지 않거나 주소를 찾을 수 없어요'
  if (/net::ERR_CONNECTION/.test(m)) return '서버에 연결하지 못했어요'
  if (/net::ERR_CERT/.test(m)) return '보안 인증서를 믿을 수 없어요'
  return m
}

type Fn = (...args: never[]) => unknown
export type ApiShape = Record<string, Record<string, Fn>>

export function serve(api: ApiShape, trusted: (url: string) => boolean) {
  ipcMain.handle('rpc', (e, group: string, method: string, args: unknown[]) => {
    if (!e.senderFrame || !trusted(e.senderFrame.url)) return { ok: false, error: '허용되지 않은 요청이에요' }
    const g = Object.hasOwn(api, group) ? api[group] : undefined
    const fn = g && Object.hasOwn(g, method) ? g[method] : undefined
    if (!fn) return { ok: false, error: `없는 기능이에요: ${group}.${method}` }
    return callers.run(e.sender, async () => {
      try {
        return { ok: true, value: await (fn as (...a: unknown[]) => unknown)(...args) }
      } catch (err) {
        const quiet = err instanceof UserError || (err as Error)?.name === 'AbortError'
        if (!quiet) console.error(`[${group}.${method}]`, err)
        return { ok: false, error: explain(err), aborted: (err as Error)?.name === 'AbortError' }
      }
    })
  })
}

export function send<K extends keyof EventMap>(to: WebContents | undefined | null, event: K, data: EventMap[K]) {
  if (to && !to.isDestroyed()) to.send('event', event, data)
}
export function broadcast<K extends keyof EventMap>(event: K, data: EventMap[K]) {
  for (const w of BrowserWindow.getAllWindows()) send(w.webContents, event, data)
}
