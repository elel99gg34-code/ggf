import { app, net as enet, shell } from 'electron'
import { execFile } from 'node:child_process'
import { promises as dns } from 'node:dns'
import { existsSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { connect } from 'node:net'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { AppEntry, HttpRequest, HttpResponse, Rates } from '@shared/types'
import { UserError } from '../rpc'
import { Store } from '../store'

const exec = promisify(execFile)
const isWin = process.platform === 'win32'
const rates = new Store<Rates | null>('rates', () => null)
const cleanHost = (h: string) => {
  const s = h.trim().replace(/^[a-z]+:\/\//i, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '')
  if (!s || !/^[\p{L}\p{N}.:_-]+$/u.test(s) || s.startsWith('-')) throw new UserError('주소를 확인해 주세요')
  return s
}

export const net = {
  async publicIp(): Promise<string> {
    for (const u of ['https://api.ipify.org', 'https://checkip.amazonaws.com']) {
      try {
        const r = await enet.fetch(u, { signal: AbortSignal.timeout(6000) })
        const t = (await r.text()).trim()
        if (r.ok && /^[\d.a-f:]+$/i.test(t)) return t
      } catch { /* 다음 주소로 */ }
    }
    throw new UserError('인터넷에서 내 주소를 확인하지 못했어요')
  },
  /** 응답 시간(ms). 응답이 없으면 null */
  async ping(host: string): Promise<number | null> {
    const h = cleanHost(host)
    const t = performance.now()
    try {
      const { stdout } = await exec('ping', isWin ? ['-n', '1', '-w', '2000', h] : ['-c', '1', '-W', '2', h], { windowsHide: true, timeout: 5000, encoding: 'latin1' })
      const m = /[=<]\s*([\d.]+)\s*ms/i.exec(stdout)
      return m ? Number(m[1]) : null
    } catch (e) {
      // ping 명령이 없는 환경에서는 443 포트에 붙는 시간으로 대신한다
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') return null
      return (await net.port(h, 443)) ? Math.round(performance.now() - t) : null
    }
  },
  port: (host: string, port: number) => new Promise<boolean>((resolve, reject) => {
    if (!Number.isInteger(port) || port < 1 || port > 65535) return reject(new UserError('포트는 1~65535 사이예요'))
    const s = connect({ host: cleanHost(host), port, timeout: 2500 })
    const end = (ok: boolean) => { s.destroy(); resolve(ok) }
    s.once('connect', () => end(true)).once('timeout', () => end(false)).once('error', () => end(false))
  }),
  async dns(host: string): Promise<{ type: string; value: string }[]> {
    const h = cleanHost(host)
    const get = async (type: string, f: () => Promise<string[]>) => (await f().catch(() => [])).map((value) => ({ type, value }))
    const all = (await Promise.all([
      get('A', () => dns.resolve4(h)), get('AAAA', () => dns.resolve6(h)), get('CNAME', () => dns.resolveCname(h)),
      get('MX', async () => (await dns.resolveMx(h)).sort((a, b) => a.priority - b.priority).map((m) => `${m.exchange} (${m.priority})`)),
      get('NS', () => dns.resolveNs(h)), get('TXT', async () => (await dns.resolveTxt(h)).map((t) => t.join(''))),
    ])).flat()
    if (!all.length) for (const a of await dns.lookup(h, { all: true }).catch(() => [])) all.push({ type: a.family === 6 ? 'AAAA' : 'A', value: a.address })
    if (!all.length) throw new UserError('이 주소의 기록을 찾을 수 없어요')
    return all
  },
  async rates(force = false): Promise<Rates> {
    const saved = rates.get()
    if (saved && !force && Date.now() - saved.fetched < 3600_000 * 3) return saved
    try {
      const r = await enet.fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(8000) })
      const j = (await r.json()) as { result: string; rates: Record<string, number>; time_last_update_unix: number }
      if (j.result !== 'success' || !j.rates.KRW) throw new Error('bad')
      return rates.set({ base: 'USD', rates: j.rates, at: j.time_last_update_unix * 1000, fetched: Date.now() })!
    } catch {
      if (saved) return saved
      throw new UserError('환율을 받아오지 못했어요. 인터넷 연결을 확인해 주세요')
    }
  },
  async request(r: HttpRequest): Promise<HttpResponse> {
    let url: URL
    try { url = new URL(/^[a-z]+:\/\//i.test(r.url) ? r.url : `https://${r.url}`) } catch { throw new UserError('주소를 확인해 주세요') }
    if (!/^https?:$/.test(url.protocol)) throw new UserError('http와 https 주소만 보낼 수 있어요')
    const headers = new Headers()
    for (const [k, v] of r.headers) if (k.trim()) try { headers.append(k.trim(), v) } catch { throw new UserError(`머리말이 올바르지 않아요: ${k}`) }
    const hasBody = !['GET', 'HEAD'].includes(r.method) && r.body
    const t = performance.now()
    const res = await enet.fetch(url.href, { method: r.method, headers, body: hasBody ? r.body : undefined, signal: AbortSignal.timeout(30000), credentials: 'omit' })
    const buf = Buffer.from(await res.arrayBuffer())
    const type = res.headers.get('content-type') ?? ''
    const binary = !/text|json|xml|javascript|urlencoded|^$/.test(type)
    return { status: res.status, statusText: res.statusText, headers: [...res.headers], bytes: buf.length, ms: Math.round(performance.now() - t), binary, body: binary ? '' : buf.toString('utf8').slice(0, 3_000_000) }
  },
  openUrl: (url: string) => { if (/^(https?|mailto):/i.test(url)) return shell.openExternal(url); throw new UserError('열 수 없는 주소예요') },
}

// ── 설치된 프로그램(실행기용) ─────────────────────────────────────
let cache: { at: number; list: AppEntry[] } | null = null
async function scan(): Promise<AppEntry[]> {
  if (!isWin) return []
  // 시작 메뉴 전체(스토어 앱 포함)를 한 번에 얻는다. 막혀 있으면 바로가기 폴더를 직접 훑는다.
  try {
    const { stdout } = await exec('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-StartApps | ConvertTo-Json -Compress'], { windowsHide: true, timeout: 15000, maxBuffer: 1e7 })
    const j = JSON.parse(stdout) as { Name: string; AppID: string } | { Name: string; AppID: string }[]
    const list = (Array.isArray(j) ? j : [j]).filter((a) => a.Name && a.AppID && !/^https?:/.test(a.AppID)).map((a): AppEntry => ({ name: a.Name, target: a.AppID, kind: 'uwp' }))
    if (list.length) return list
  } catch { /* 아래로 */ }
  const out = new Map<string, AppEntry>()
  const visit = async (dir: string, depth = 0): Promise<void> => {
    for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
      const p = join(dir, e.name)
      if (e.isDirectory() && depth < 4) await visit(p, depth + 1)
      else if (/\.lnk$/i.test(e.name) && !/uninstall|제거|삭제/i.test(e.name)) out.set(e.name.toLowerCase(), { name: e.name.replace(/\.lnk$/i, ''), target: p, kind: 'lnk' })
    }
  }
  for (const d of [join(process.env.ProgramData ?? 'C:\\ProgramData', 'Microsoft\\Windows\\Start Menu\\Programs'), join(app.getPath('appData'), 'Microsoft\\Windows\\Start Menu\\Programs')]) await visit(d)
  return [...out.values()]
}
export const apps = {
  async list(): Promise<AppEntry[]> {
    if (cache && Date.now() - cache.at < 600_000) return cache.list
    const list = await scan()
    cache = { at: Date.now(), list }
    return list
  },
  async launch(a: AppEntry) {
    if (!(await apps.list()).some((x) => x.target === a.target)) throw new UserError('목록에 없는 프로그램이에요')
    if (a.kind === 'uwp') { await exec('explorer.exe', [`shell:AppsFolder\\${a.target}`], { windowsHide: true }).catch(() => { /* 탐색기는 성공해도 1을 돌려준다 */ }); return }
    if (!existsSync(a.target)) throw new UserError('바로가기가 사라졌어요')
    await shell.openPath(a.target)
  },
}
