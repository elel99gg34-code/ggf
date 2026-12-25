import { _electron, type ElectronApplication, type Locator, type Page } from '@playwright/test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const shots = process.env.TTUK_SHOTS ?? join(__dirname, '../../test-results/shots')
mkdirSync(shots, { recursive: true })
interface Raw { call(group: string, method: string, args: unknown[]): Promise<{ ok: boolean; value?: unknown; error?: string }> }

export interface Run { app: ElectronApplication; page: Page; data: string; errors: string[]; close(): Promise<void> }
/** 빈 사용자 폴더로 앱을 띄운다. TTUK_EXE가 있으면 설치된 앱을 시험한다. 가짜 마이크를 켜면 화면 녹화도 가짜 그림이 되므로, 녹화는 screen으로 띄운다. */
export async function launch(o: { data?: string; args?: string[]; screen?: boolean } = {}): Promise<Run> {
  const data = o.data ?? mkdtempSync(join(tmpdir(), 'ttuk-'))
  const exe = process.env.TTUK_EXE
  const app = await _electron.launch({
    ...(exe ? { executablePath: exe } : {}),
    args: [...(process.platform === 'linux' ? ['--no-sandbox'] : []), ...(process.env.TTUK_SCALE && process.platform === 'linux' ? [`--force-device-scale-factor=${process.env.TTUK_SCALE}`] : []), ...(exe ? [] : [join(__dirname, '../..')]), ...(o.screen ? [] : ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']), '--lang=ko', ...(o.args ?? [])],
    env: { ...(process.env as Record<string, string>), TTUK_TEST: '1', TTUK_DATA: data },
  })
  const errors: string[] = []
  const watch = (p: Page) => {
    p.setDefaultTimeout(10_000)
    p.on('pageerror', (e) => errors.push(`[오류] ${e.message}`))
    p.on('console', (m) => { if (m.type() === 'error') errors.push(`[콘솔] ${m.text()}`) })
  }
  app.on('window', watch)
  const page = await app.firstWindow()
  watch(page)
  await page.waitForSelector('.app')
  return { app, page, data, errors, close: async () => { await app.close().catch(() => {}); if (!o.data) rmSync(data, { recursive: true, force: true, maxRetries: 5 }) } }
}
/** 진짜 탐색기 대신 정한 파일을 고르게 한다 */
export const pickFiles = (r: Run, paths: string[]) => r.app.evaluate(({ dialog }, p) => { dialog.showOpenDialog = (async () => ({ canceled: !p.length, filePaths: p })) as never }, paths)
export const saveTo = (r: Run, path: string) => r.app.evaluate(({ dialog }, p) => { dialog.showSaveDialog = (async () => ({ canceled: false, filePath: p })) as never }, path)
/** 처음 화면의 목록에서 도구를 눌러 연다 */
export async function open(r: Run, id: string) {
  await r.page.locator('.nav').getByRole('button', { name: '처음 화면' }).click()
  await r.page.locator(`.toolrow[data-id="${id}"] > button`).first().click()
  const view = r.page.locator(`[data-tool="${id}"]`)
  await view.locator('.view-body > *').first().waitFor()
  return view
}
export const skipWelcome = (r: Run) => r.page.getByRole('button', { name: '시작하기' }).click()
export const shot = (r: Run, name: string) => r.page.screenshot({ path: join(shots, `${name}.png`) })
export const tempDir = () => mkdtempSync(join(tmpdir(), 'ttuk-files-'))
/** 시험에 쓸 그림을 앱 안의 캔버스로 만든다 */
export async function makeImage(r: Run, path: string, o: { w?: number; h?: number; text?: string; type?: string } = {}) {
  const b64 = await r.page.evaluate(async ({ w = 1200, h = 800, text = '', type = 'image/png' }) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h
    const g = c.getContext('2d')!
    const grad = g.createLinearGradient(0, 0, w, h); grad.addColorStop(0, '#f6d365'); grad.addColorStop(1, '#2a9d8f')
    g.fillStyle = text ? '#ffffff' : grad; g.fillRect(0, 0, w, h)
    if (text) { g.fillStyle = '#111111'; g.font = '600 44px Pretendard'; text.split('\n').forEach((t, i) => g.fillText(t, 40, 80 + i * 70)) }
    else for (let i = 0; i < 60; i++) { g.fillStyle = `hsl(${i * 37} 70% 55% / .8)`; g.beginPath(); g.arc((i * 193) % w, (i * 131) % h, 20 + (i % 7) * 14, 0, 7); g.fill() }
    const b = await new Promise<Blob>((ok) => c.toBlob((x) => ok(x!), type, 0.95))
    let s = ''; for (const x of new Uint8Array(await b.arrayBuffer())) s += String.fromCharCode(x)
    return btoa(s)
  }, o)
  writeFileSync(path, Buffer.from(b64, 'base64'))
  return path
}
/** 화면의 기능을 거치지 않고 메인 프로세스 기능을 바로 부른다 */
export async function call<T = unknown>(r: Run, path: string, ...args: unknown[]): Promise<T> {
  const [g, m] = path.split('.')
  const x = await r.page.evaluate(([g, m, a]) => (window as unknown as { bridge: Raw }).bridge.call(g as string, m as string, a as unknown[]), [g, m, args] as const)
  if (!x.ok) throw new Error(x.error)
  return x.value as T
}
/** 새 폴더와 앱 설정으로 시작한다. 결과물은 dir/out에 저장된다. */
export async function start(o: Parameters<typeof launch>[0] = {}) {
  const r = await launch(o)
  await skipWelcome(r)
  const dir = tempDir()
  await call(r, 'app.set', { saveDir: join(dir, 'out') })
  return { r, dir }
}
/** 나란히 놓인 선택지에서 하나를 고른다 */
export const seg = (v: Locator, text: string) => v.locator('.seg label').filter({ hasText: new RegExp(`^${text}$`) }).first().click()
/** 따로 뜨는 창(overlay, launcher, sticky, pin, recbar)을 기다린다 */
export async function other(r: Run, name: string): Promise<Page> {
  for (let i = 0; i < 100; i++) {
    const p = r.app.windows().find((w) => new RegExp(`/${name}\\.html`).test(w.url()) && !w.isClosed())
    if (p) { await p.waitForLoadState(); return p }
    await r.page.waitForTimeout(100)
  }
  throw new Error(`${name} 창이 뜨지 않았어요`)
}
export const gone = async (r: Run, name: string) => { for (let i = 0; i < 100; i++) { if (!r.app.windows().some((w) => w.url().includes(`/${name}.html`))) return; await r.page.waitForTimeout(50) } throw new Error(`${name} 창이 닫히지 않았어요`) }
