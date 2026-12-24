// 화면이 디스크 파일(동영상·그림 미리보기)을 읽는 통로. 사용자가 고른 파일만 토큰으로 열어 준다.
import { protocol, session } from 'electron'
import { randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'
import { Readable } from 'node:stream'

const byToken = new Map<string, string>()
const byPath = new Map<string, string>()
export function allow(path: string): string {
  let t = byPath.get(path)
  if (!t) { t = randomUUID(); byPath.set(path, t); byToken.set(t, path) }
  return `ttfile://f/${t}`
}
const MIME: Record<string, string> = {
  html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon', woff2: 'font/woff2', woff: 'font/woff', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska',
  mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', flac: 'audio/flac', gz: 'application/gzip',
}
const mime = (p: string) => MIME[extname(p).slice(1).toLowerCase()] ?? 'application/octet-stream'

export const APP_ORIGIN = 'app://ttukttak'
export const registerSchemes = () =>
  protocol.registerSchemesAsPrivileged([
    { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } },
    { scheme: 'ttfile', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
  ])

export function serveProtocols(root: string) {
  const base = normalize(root + sep)
  session.defaultSession.protocol.handle('app', async (req) => {
    const file = normalize(join(root, decodeURIComponent(new URL(req.url).pathname)))
    if (!file.startsWith(base)) return new Response('', { status: 403 })
    try { return new Response(new Uint8Array(await readFile(file)), { headers: { 'content-type': mime(file) } }) } catch { return new Response('', { status: 404 }) }
  })
  session.defaultSession.protocol.handle('ttfile', async (req) => {
    const path = byToken.get(new URL(req.url).pathname.slice(1))
    if (!path) return new Response('', { status: 404 })
    const st = await stat(path).catch(() => null)
    if (!st) return new Response('', { status: 404 })
    const headers: Record<string, string> = { 'content-type': mime(path), 'accept-ranges': 'bytes', 'access-control-allow-origin': '*' }
    const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') ?? '')
    const start = m ? (m[1] ? Number(m[1]) : Math.max(0, st.size - Number(m[2]))) : 0
    const end = m && m[1] && m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1
    if (start > end && st.size) return new Response('', { status: 416, headers: { 'content-range': `bytes */${st.size}` } })
    headers['content-length'] = String(Math.max(0, end - start + 1))
    if (m) headers['content-range'] = `bytes ${start}-${end}/${st.size}`
    if (!st.size) return new Response('', { headers })
    return new Response(Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream, { status: m ? 206 : 200, headers })
  })
}
