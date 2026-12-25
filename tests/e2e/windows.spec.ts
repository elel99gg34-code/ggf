import { expect, test } from '@playwright/test'
import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, gone, open, other, shot, shots, start, type Run } from './app'

// 윈도우 기능을 직접 부르는 도구들. 진짜 윈도우에서만 돈다.
test.skip(process.platform !== 'win32', '윈도우에서만')
interface Win { hwnd: string; title: string; exe: string; topmost: boolean; minimized: boolean; opacity: number; rect: { x: number; y: number; w: number; h: number } }
interface State { clicks: number; text: string; button: [number, number]; box: [number, number]; focused: boolean }

let r: Run
let dir: string
let peer: ChildProcess
let file: string
const TITLE = '뚝딱 시험 상대'
const state = (): State => JSON.parse(readFileSync(file, 'utf8'))
const peerWin = async () => (await call<Win[]>(r, 'system.windows')).find((w) => w.title === TITLE)!
const reg = (...a: string[]) => { try { return execFileSync('reg', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }) } catch { return '' } }
const sendKeys = (k: string) => execFileSync('pwsh', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('${k}')`])
const tap = (p: [number, number], n = 1) => call(r, 'system.clickerStart', { action: 'left', key: '', interval: 60, jitter: 0, count: n, points: [{ x: p[0], y: p[1] }] })

test.beforeAll(async () => {
  ({ r, dir } = await start())
  file = join(dir, 'state.json')
  peer = spawn('pwsh', ['-NoProfile', '-STA', '-File', join(__dirname, '../installer/target.ps1'), '-State', file], { stdio: 'inherit' })
  await expect.poll(() => existsSync(file) && state().button.length, { timeout: 40_000 }).toBe(2)
})
test.afterAll(async () => { peer?.kill(); await r?.close() })
test.beforeEach(() => { r.errors.length = 0 })
test.afterEach(() => { expect(r.errors).toEqual([]) })

test('PC 사양, 상태, 드라이브를 읽는다', async () => {
  const specs = Object.fromEntries(await call<[string, string][]>(r, 'system.specs'))
  console.log(specs)
  expect(specs['운영체제']).toMatch(/Windows.*빌드 \d{5}/)
  expect(specs['프로세서']).toBeTruthy(); expect(specs['메모리']).toMatch(/^\d+ GB$/)
  await call(r, 'system.processes'); await r.page.waitForTimeout(700)
  const procs = await call<{ name: string; mem: number; cpu: number }[]>(r, 'system.processes')
  expect(procs.length).toBeGreaterThan(20)
  expect(procs.find((p) => /pwsh/i.test(p.name))!.mem).toBeGreaterThan(10e6)
  expect(procs.some((p) => p.cpu > 0)).toBe(true)
  const s = await call<{ memTotal: number; cores: number[]; rx: number }>(r, 'system.snap')
  expect(s.cores.length).toBeGreaterThan(0); expect(s.memTotal).toBeGreaterThan(1e9)
  expect((await call<{ mount: string; total: number }[]>(r, 'system.drives')).find((d) => d.mount.startsWith('C:'))!.total).toBeGreaterThan(1e9)
  await expect(call(r, 'system.kill', 'csrss.exe')).rejects.toThrow('꼭 필요한')
  for (const id of ['monitor', 'specs', 'startup', 'cleaner']) { await open(r, id); await r.page.waitForTimeout(900); await shot(r, `w-${id}`) }
})
test('다른 창을 위에 두고, 비치게 하고, 화면 반쪽에 붙인다', async () => {
  const v = await open(r, 'window')
  await expect(v.getByText(TITLE).first()).toBeVisible()
  const { hwnd } = await peerWin()
  await call(r, 'system.setTopmost', hwnd, true); expect((await peerWin()).topmost).toBe(true)
  await call(r, 'system.setTopmost', hwnd, false); expect((await peerWin()).topmost).toBe(false)
  await call(r, 'system.setOpacity', hwnd, 60); expect((await peerWin()).opacity).toBe(60)
  await call(r, 'system.setOpacity', hwnd, 100); expect((await peerWin()).opacity).toBe(100)
  const area = await r.app.evaluate(({ screen }) => { const d = screen.getPrimaryDisplay(); const k = d.scaleFactor; const a = d.workArea; return { x: a.x * k, y: a.y * k, w: a.width * k, h: a.height * k } })
  for (const [spot, x, y, w, h] of [['left', 0, 0, 0.5, 1], ['br', 0.5, 0.5, 0.5, 0.5], ['third2', 1 / 3, 0, 1 / 3, 1]] as const) {
    await call(r, 'system.snapWindow', hwnd, spot)
    const t = (await peerWin()).rect
    for (const [got, want] of [[t.x, area.x + x * area.w], [t.y, area.y + y * area.h], [t.w, w * area.w], [t.h, h * area.h]]) expect(Math.abs(got - want), `${spot} ${JSON.stringify(t)} ${JSON.stringify(area)}`).toBeLessThanOrEqual(3)
  }
  await shot(r, 'w-window')
  await call(r, 'system.windowAction', hwnd, 'minimize'); expect((await peerWin()).minimized).toBe(true)
  await call(r, 'system.windowAction', hwnd, 'focus'); expect((await peerWin()).minimized).toBe(false)
  await call(r, 'system.snapWindow', hwnd, 'left')
})
test('정한 자리를 정한 만큼 누른다', async () => {
  await call(r, 'system.setTopmost', (await peerWin()).hwnd, true)
  await r.page.waitForTimeout(300)
  await tap(state().button, 5)
  await expect.poll(() => state().clicks).toBe(5)
  await r.page.waitForTimeout(400)
  expect(state().clicks).toBe(5)
})
test('실행기에서 고른 상용구를 쓰던 창에 붙여 넣는다', async () => {
  await call(r, 'snippet.save', { id: '', name: '인사말', body: '안녕하세요, 뚝딱이에요', used: 0 })
  await tap(state().box)
  await expect.poll(() => state().focused).toBe(true)
  sendKeys('% ') // Alt+Space
  const l = await other(r, 'launcher')
  await expect.poll(() => r.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.webContents.getURL().includes('/launcher.html') && w.isVisible()))).toBe(true)
  await l.locator('input').fill('인사말')
  await expect(l.locator('[role="option"]').first()).toContainText('인사말')
  await l.screenshot({ path: join(shots, 'w-launcher.png') })
  await l.locator('input').press('Enter')
  await expect.poll(() => state().text, { timeout: 8000 }).toBe('안녕하세요, 뚝딱이에요')
})
test('전역 단축키로 캡처와 메모를 연다', async () => {
  expect(await call<string[]>(r, 'app.failedHotkeys')).toEqual([])
  sendKeys('^+1')
  const o = await other(r, 'overlay')
  await o.waitForFunction(() => (document.querySelector('#view') as HTMLCanvasElement).width > 400)
  // 창 위에 올려놓으면 그 창이 골라진다
  const k = await r.app.evaluate(({ screen }) => screen.getPrimaryDisplay().scaleFactor)
  const w = (await peerWin()).rect
  await o.mouse.move((w.x + w.w / 2) / k, (w.y + w.h / 2) / k); await o.waitForTimeout(200)
  await o.screenshot({ path: join(shots, 'w-overlay.png') })
  await o.mouse.down(); await o.mouse.up()
  await o.keyboard.press('Control+c')
  await gone(r, 'overlay')
  const size = await r.app.evaluate(async ({ clipboard }) => { const i = (clipboard as unknown as { readImage?(): { getSize(): { width: number; height: number } } }).readImage?.(); return i?.getSize() ?? null })
  if (size) expect(Math.abs(size.width - w.w)).toBeLessThanOrEqual(2)
  sendKeys('^+n')
  const s = await other(r, 'sticky')
  await expect(s.locator('textarea')).toBeVisible()
  await s.close()
  // 항상 위 단축키: 쓰던 창에 걸린다
  await call(r, 'system.setTopmost', (await peerWin()).hwnd, false)
  await tap(state().box)
  await r.page.waitForTimeout(300)
  sendKeys('^+t')
  await expect.poll(async () => (await peerWin()).topmost).toBe(true)
})
test('다른 프로그램이 잡고 있는 파일이 끼어 있어도 이름 바꾸기가 파일을 잃지 않는다', async () => {
  const d = join(dir, '잠긴 파일'); mkdirSync(d)
  for (const n of ['1', '2', '3', '4']) writeFileSync(join(d, `${n}.txt`), `내용 ${n}`)
  const hold = spawn('pwsh', ['-NoProfile', '-Command', `$f = [IO.File]::Open('${join(d, '3.txt')}', 'Open', 'Read', 'None'); 'held'; Start-Sleep 60`])
  await new Promise<void>((ok) => hold.stdout.on('data', (b: Buffer) => { if (String(b).includes('held')) ok() }))
  const x = await call<{ done: number; failed: unknown[] }>(r, 'files.rename', [['1', '2'], ['2', '3'], ['3', '9'], ['4', '5']].map(([a, b]) => [join(d, `${a}.txt`), `${b}.txt`]))
  const gone = new Promise((ok) => hold.once('exit', ok)); hold.kill(); await gone
  expect(x.done).toBe(1); expect(x.failed.length).toBe(3)
  expect(Object.fromEntries(readdirSync(d).sort().map((n) => [n, readFileSync(join(d, n), 'utf8')]))).toEqual({ '1.txt': '내용 1', '2.txt': '내용 2', '3.txt': '내용 3', '5.txt': '내용 4' })
})
test('시작 프로그램을 끄고 켠다', async () => {
  const RUN = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'
  reg('add', RUN, '/v', 'TtukTest', '/d', 'notepad.exe', '/f')
  try {
    const find = async () => (await call<{ id: string; name: string; enabled: boolean }[]>(r, 'system.startup')).find((x) => x.name === 'TtukTest')!
    expect((await find()).enabled).toBe(true)
    await call(r, 'system.setStartup', (await find()).id, false); expect((await find()).enabled).toBe(false)
    expect(reg('query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run', '/v', 'TtukTest')).toContain('REG_BINARY    03')
    await call(r, 'system.setStartup', (await find()).id, true); expect((await find()).enabled).toBe(true)
  } finally { reg('delete', RUN, '/v', 'TtukTest', '/f'); reg('delete', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run', '/v', 'TtukTest', '/f') }
})
test('자동 시작과 오른쪽 클릭 메뉴를 등록하고 지운다', async () => {
  test.skip(!process.env.TTUK_EXE, '설치한 앱에서만')
  const RUN = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'
  await call(r, 'app.set', { launchAtLogin: true })
  expect(reg('query', RUN, '/v', '뚝딱')).toContain('--hidden')
  await call(r, 'app.set', { launchAtLogin: false })
  expect(reg('query', RUN, '/v', '뚝딱')).toBe('')
  const KEY = 'HKCU\\Software\\Classes\\*\\shell\\Ttukttak\\command'
  await call(r, 'system.setContextMenu', false); expect(reg('query', KEY)).toBe(''); expect(await call(r, 'system.contextMenu')).toBe(false)
  await call(r, 'system.setContextMenu', true); expect(reg('query', KEY)).toContain('Ttukttak.exe" "%1"'); expect(await call(r, 'system.contextMenu')).toBe(true)
})
test('탐색기에서 연 파일을 켜져 있는 뚝딱이 받는다', async () => {
  test.skip(!process.env.TTUK_EXE, '설치한 앱에서만')
  const p = join(dir, '탐색기에서 연 글.txt'); writeFileSync(p, '안녕')
  spawn(process.env.TTUK_EXE!, [p], { env: { ...process.env, TTUK_TEST: '1', TTUK_DATA: r.data } })
  await expect(r.page.getByText('탐색기에서 연 글.txt').first()).toBeVisible({ timeout: 15_000 })
  await shot(r, 'w-open')
  await r.page.keyboard.press('Escape')
})
test('화면이 꺼지지 않게 하고, 예약 종료를 걸었다 푼다', async () => {
  await call(r, 'system.setAwake', true)
  const req = () => { try { return execFileSync('powercfg', ['/requests'], { encoding: 'utf8' }) } catch { return '' } }
  if (req()) expect(req()).toMatch(/Ttukttak|electron/i)
  await call(r, 'system.setAwake', false)
  const at = Date.now() + 3 * 3600_000
  expect(await call(r, 'system.planPower', { action: 'shutdown', at })).toMatchObject({ plan: { at } })
  expect(await call(r, 'system.planPower', null)).toMatchObject({ plan: null })
})
test('설치된 프로그램을 실행기가 찾고, 와이파이 목록은 없어도 멈추지 않는다', async () => {
  await call(r, 'system.wifi').catch((e: Error) => expect(e.message).toMatch(/[가-힣]/))
  await call(r, 'app.run', 'launcher')
  const l = await other(r, 'launcher')
  await l.locator('input').fill('powershell')
  await expect(l.getByText(/PowerShell/i).nth(0)).toBeVisible({ timeout: 10_000 })
  await l.locator('input').press('Escape')
})
test('클립보드 기록은 암호화해 둔다', async () => {
  await call(r, 'app.set', { clipboard: { enabled: true, images: true, max: 200 } })
  await call(r, 'files.copyText', '비밀스러운 글 7391')
  await expect.poll(async () => (await call<{ text: string }[]>(r, 'clip.list')).some((c) => c.text.includes('7391'))).toBe(true)
  await r.page.waitForTimeout(1500)
  const { execSync } = await import('node:child_process')
  let hit = ''
  try { hit = execSync(`findstr /s /m /c:"7391" "${r.data}\\*.json" "${r.data}\\*.bin" "${r.data}\\*.dat"`, { encoding: 'utf8' }) } catch { /* 없으면 1로 끝난다 */ }
  expect(hit).toBe('')
})
