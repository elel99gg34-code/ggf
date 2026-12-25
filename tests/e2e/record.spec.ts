import { expect, test } from '@playwright/test'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { call, open, other, seg, shot, shots, start, type Run } from './app'

let r: Run
let dir: string
test.beforeAll(async () => { ({ r, dir } = await start({ screen: true })) })
test.afterAll(() => r?.close())

test('화면의 영역을 녹화해 MP4와 GIF로 저장한다', async () => {
  // 바탕에 파란 창을 띄워 두고 그 안쪽을 녹화한다
  await r.app.evaluate(async ({ BrowserWindow }) => {
    const w = new BrowserWindow({ x: 60, y: 60, width: 760, height: 460, frame: false, show: false, backgroundColor: '#2060c0' })
    await w.loadURL('data:text/html,<body style="background:%232060c0;margin:0"><h1 style="color:white">test</h1>')
    w.showInactive()
  })
  const v = await open(r, 'recorder')
  await seg(v, '바로')
  await v.getByLabel('PC 소리').uncheck()
  for (const type of ['MP4', 'GIF']) {
    await seg(v, type)
    await v.getByRole('button', { name: '영역 고르고 녹화' }).click()
    const o = await other(r, 'overlay')
    await o.waitForFunction(() => (document.querySelector('#view') as HTMLCanvasElement).width > 400)
    await o.mouse.move(100, 120); await o.mouse.down(); await o.mouse.move(740, 480, { steps: 4 }); await o.mouse.up()
    const bar = await other(r, 'recbar')
    await expect(bar.locator('output')).toHaveText(/00:0[1-9]/, { timeout: 15_000 })
    await bar.waitForTimeout(1200)
    if (type === 'MP4') await bar.screenshot({ path: join(shots, 's-recbar.png') })
    await bar.locator('#stop').click()
    await expect(v.locator('.done')).toContainText('녹화를 저장했어요', { timeout: 40_000 })
    await shot(r, `s-recorder-${type}`)
    const f = join(dir, 'out', readdirSync(join(dir, 'out'), { recursive: true }).map(String).find((x) => x.endsWith(`.${type.toLowerCase()}`))!)
    const info = await call<{ duration: number; video?: { w: number; h: number } }>(r, 'media.probe', f)
    const k = await r.app.evaluate(({ screen }) => screen.getPrimaryDisplay().scaleFactor)
    if (type === 'MP4') expect(info.video).toMatchObject({ w: 640 * k, h: 360 * k })
    expect(info.duration).toBeGreaterThan(1.2); expect(info.duration).toBeLessThan(8)
    // 가운데 색이 띄워 둔 창의 파랑과 같아야 진짜 화면을 담은 것이다
    const view = v.locator('.view-body :is(video, img)').first()
    await view.evaluate(async (e: HTMLVideoElement | HTMLImageElement) => { if (e instanceof HTMLVideoElement ? e.readyState < 2 : !e.complete) await new Promise((ok) => e.addEventListener(e instanceof HTMLVideoElement ? 'loadeddata' : 'load', ok, { once: true })) })
    const rgb = await r.page.evaluate(async (b64) => {
      const b = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob())
      const g = new OffscreenCanvas(b.width, b.height).getContext('2d')!
      g.drawImage(b, 0, 0)
      return [...g.getImageData(b.width / 2, b.height / 2, 1, 1).data].slice(0, 3)
    }, (await view.screenshot()).toString('base64'))
    for (const [i, want] of [0x20, 0x60, 0xc0].entries()) expect(Math.abs(rgb[i] - want), `${type} ${rgb}`).toBeLessThan(26)
  }
  expect(r.errors).toEqual([])
})
test('PC 소리를 켜고 화면 전체를 녹화한다', async () => {
  const v = await open(r, 'recorder')
  await v.getByLabel('PC 소리').check()
  await seg(v, 'MP4')
  // 녹화하는 동안 앱에서 소리를 낸다
  await r.page.evaluate(() => { const c = new AudioContext(); const o = c.createOscillator(); o.frequency.value = 440; o.connect(c.destination); o.start(); setTimeout(() => { o.stop(); void c.close() }, 6000) })
  await v.locator('.srcs').getByRole('radio').nth(1).click()
  await v.getByRole('button', { name: '녹화 시작' }).click()
  const bar = await other(r, 'recbar')
  await expect(bar.locator('output')).toHaveText(/00:0[2-9]/, { timeout: 15_000 })
  await bar.locator('#stop').click()
  await expect(v.locator('.done')).toContainText('녹화를 저장했어요', { timeout: 40_000 })
  const at = join(dir, 'out')
  const f = readdirSync(at, { recursive: true }).map(String).filter((x) => x.endsWith('.mp4')).map((x) => join(at, x)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0]
  const info = await call<{ duration: number; video?: { w: number; h: number }; audio?: unknown }>(r, 'media.probe', f)
  console.log('화면 전체 녹화', JSON.stringify(info))
  expect(info.duration).toBeGreaterThan(1.5)
  const d = await r.app.evaluate(({ screen }) => { const x = screen.getPrimaryDisplay(); return { w: Math.round(x.size.width * x.scaleFactor), h: Math.round(x.size.height * x.scaleFactor) } })
  expect(Math.abs(info.video!.w - d.w)).toBeLessThanOrEqual(2); expect(Math.abs(info.video!.h - d.h)).toBeLessThanOrEqual(2)
  expect(r.errors).toEqual([])
})
