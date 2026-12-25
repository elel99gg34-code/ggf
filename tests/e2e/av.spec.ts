import { expect, test } from '@playwright/test'
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { call, makeImage, open, pickFiles, shot, start, type Run } from './app'

let r: Run
let dir: string
test.beforeAll(async () => { ({ r, dir } = await start()) })
test.afterAll(() => r?.close())
test.beforeEach(() => { r.errors.length = 0 })
test.afterEach(() => { expect(r.errors).toEqual([]) })
const files = (d: string) => (existsSync(d) ? readdirSync(d, { recursive: true }).map(String).filter((p) => statSync(join(d, p)).isFile()) : [])
const magic = (p: string, n = 12) => readFileSync(p).subarray(0, n)

test('그림 속 한글과 영어를 읽는다', async () => {
  const p = await makeImage(r, join(dir, '글.png'), { w: 1300, h: 420, text: '오늘 회의는 오후 세 시에 시작합니다\nPlease bring your laptop\n장소는 삼층 회의실입니다' })
  const v = await open(r, 'ocr')
  await pickFiles(r, [p])
  await v.getByText('글자가 있는 그림을 놓거나').click()
  const out = v.getByLabel('꺼낸 글')
  await expect(out).toHaveValue(/laptop/, { timeout: 50_000 })
  const t = (await out.inputValue()).replace(/\s/g, '')
  expect(t).toContain('회의')
  expect(t).toContain('Pleasebringyourlaptop')
  expect(t).toContain('장소는')
  await expect(v.locator('.ocrpic button')).toHaveCount(3)
  await shot(r, 'm-ocr')
})

test('영상을 만들어 자르고 줄이고 GIF로 바꾼다', async () => {
  // 앱 안에서 3초짜리 영상을 만든다
  const b64 = await r.page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 640; c.height = 360
    const g = c.getContext('2d')!
    const ac = new AudioContext(); const osc = ac.createOscillator(); const out = ac.createMediaStreamDestination(); osc.connect(out); osc.start()
    const rec = new MediaRecorder(new MediaStream([...c.captureStream(30).getTracks(), ...out.stream.getTracks()]), { mimeType: 'video/webm' })
    const parts: Blob[] = []
    rec.ondataavailable = (e) => parts.push(e.data)
    rec.start(200)
    const t0 = performance.now()
    await new Promise<void>((ok) => { const f = () => { const t = performance.now() - t0; g.fillStyle = `hsl(${t / 10} 60% 50%)`; g.fillRect(0, 0, 640, 360); g.fillStyle = '#fff'; g.fillRect(t / 5, 100, 80, 80); if (t < 3000) requestAnimationFrame(f); else ok() }; f() })
    await new Promise<void>((ok) => { rec.onstop = () => ok(); rec.stop() })
    void ac.close()
    let s = ''; for (const x of new Uint8Array(await new Blob(parts).arrayBuffer())) s += String.fromCharCode(x)
    return btoa(s)
  })
  const src = join(dir, '영상.webm'); writeFileSync(src, Buffer.from(b64, 'base64'))
  const v = await open(r, 'video')
  await pickFiles(r, [src])
  await v.getByText('영상이나 소리 파일을 놓으세요').click()
  await expect(v.locator('.trimbar')).toBeVisible()
  await v.getByLabel('끝', { exact: true }).fill('00:01.5'); await v.getByLabel('끝', { exact: true }).blur()
  await shot(r, 'm-video')
  const make = async (label: string) => { await v.getByLabel('형식').selectOption({ label }); await v.getByRole('button', { name: /만들기$/ }).last().click(); await expect(v.locator('.done')).toBeVisible({ timeout: 50_000 }); const t = await v.locator('.done').getAttribute('data-path').catch(() => null); await v.locator('.done').getByRole('button', { name: '닫기' }).click(); return t }
  await make('MP4 영상'); await make('움직이는 GIF'); await make('MP3 소리')
  const made = [...files(join(dir, 'out')).map((f) => join(dir, 'out', f)), ...files(dir).filter((f) => !f.includes('out')).map((f) => join(dir, f))]
  const mp4 = made.find((f) => f.endsWith('.mp4'))!; const gif = made.find((f) => f.endsWith('.gif'))!; const mp3 = made.find((f) => f.endsWith('.mp3'))!
  expect(magic(mp4).toString('latin1')).toContain('ftyp')
  expect(magic(gif, 6).toString()).toBe('GIF89a')
  const info = await call<{ duration: number; video?: { w: number; h: number }; audio?: unknown }>(r, 'media.probe', mp4)
  expect(info.duration).toBeGreaterThan(1.2); expect(info.duration).toBeLessThan(1.9)
  expect((await call<{ duration: number }>(r, 'media.probe', mp3)).duration).toBeLessThan(1.9)
})

test('마이크 소리를 녹음한다', async () => {
  const v = await open(r, 'voice')
  await v.getByRole('button', { name: '녹음 시작' }).click()
  await expect(v.locator('.voice-face[data-state="on"]')).toBeVisible()
  await r.page.waitForTimeout(1800)
  await shot(r, 'm-voice')
  await v.getByRole('button', { name: '끝내고 저장' }).click()
  await expect(v.locator('.done')).toContainText('저장했어요', { timeout: 20_000 })
  const f = files(join(dir, 'out')).find((x) => /녹음/.test(x) && x.endsWith('.mp3'))!
  const info = await call<{ duration: number }>(r, 'media.probe', join(dir, 'out', f))
  expect(info.duration).toBeGreaterThan(1.2); expect(info.duration).toBeLessThan(3.5)
})
