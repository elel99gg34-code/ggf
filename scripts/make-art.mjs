// 아이콘·설치 화면 그림을 SVG에서 뽑는다. 결과물은 저장소에 넣어 두므로 그림을 고쳤을 때만 돌리면 된다.
import { createRequire } from 'node:module'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? '@playwright/test')
const root = join(import.meta.dirname, '..')
const art = (f) => readFile(join(root, 'build/art', f), 'utf8')
const [big, small] = [await art('icon.svg'), await art('icon-small.svg')]
const font = (await readFile(join(root, 'node_modules/@fontsource/do-hyeon/files/do-hyeon-korean-400-normal.woff2'))).toString('base64')
const browser = await chromium.launch()
const page = await browser.newPage()

const png = async (html, w, h, transparent = true) => {
  await page.setViewportSize({ width: w, height: h })
  await page.setContent(`<style>@font-face{font-family:DH;src:url(data:font/woff2;base64,${font})}*{margin:0;box-sizing:border-box}body{width:${w}px;height:${h}px;overflow:hidden}svg{display:block}</style>${html}`)
  await page.evaluate(() => document.fonts.load('20px DH', '뚝딱'))
  return page.screenshot({ omitBackground: transparent })
}
const icon = (s) => png((s <= 32 ? small : big).replace('<svg ', `<svg width="${s}" height="${s}" `), s, s)
const ico = (list) => {
  const head = Buffer.alloc(6 + list.length * 16)
  head.writeUInt16LE(1, 2)
  head.writeUInt16LE(list.length, 4)
  let at = head.length
  list.forEach(([s, b], i) => {
    const o = 6 + i * 16
    head[o] = head[o + 1] = s % 256
    head.writeUInt16LE(1, o + 4)
    head.writeUInt16LE(32, o + 6)
    head.writeUInt32LE(b.length, o + 8)
    head.writeUInt32LE(at, o + 12)
    at += b.length
  })
  return Buffer.concat([head, ...list.map(([, b]) => b)])
}
// NSIS는 24비트 BMP만 받는다
const bmp = async (html, w, h) => {
  const data = (await png(html, w, h, false)).toString('base64')
  const px = await page.evaluate(async ([d, w, h]) => {
    const img = new Image()
    img.src = 'data:image/png;base64,' + d
    await img.decode()
    const c = new OffscreenCanvas(w, h).getContext('2d')
    c.drawImage(img, 0, 0)
    return Array.from(c.getImageData(0, 0, w, h).data)
  }, [data, w, h])
  const row = Math.ceil((w * 3) / 4) * 4
  const b = Buffer.alloc(54 + row * h)
  b.write('BM')
  b.writeUInt32LE(b.length, 2)
  b.writeUInt32LE(54, 10)
  b.writeUInt32LE(40, 14)
  b.writeInt32LE(w, 18)
  b.writeInt32LE(h, 22)
  b.writeUInt16LE(1, 26)
  b.writeUInt16LE(24, 28)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = (y * w + x) * 4; const t = 54 + (h - 1 - y) * row + x * 3; b[t] = px[s + 2]; b[t + 1] = px[s + 1]; b[t + 2] = px[s] }
  return b
}

const pub = join(root, 'src/renderer/public')
await mkdir(pub, { recursive: true })
const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256]
const all = []
for (const s of sizes) all.push([s, await icon(s)])
await writeFile(join(root, 'build/icon.ico'), ico(all))
await writeFile(join(root, 'build/icon.png'), await icon(512))
await writeFile(join(pub, 'icon.png'), await icon(256))
await writeFile(join(pub, 'tray.png'), await icon(32))
await writeFile(join(pub, 'tray.ico'), ico(all.slice(0, 6)))

const grid = (s) => `background-color:#0b6a50;background-image:linear-gradient(#ffffff1c 1px,transparent 1px),linear-gradient(90deg,#ffffff1c 1px,transparent 1px);background-size:${s}px ${s}px`
const side = (sub) => `<div style="width:328px;height:628px;${grid(41)};color:#fff;font-family:DH;position:relative">
  <div style="position:absolute;left:39px;top:117px;font-size:104px;line-height:1;color:#ffcd1c">뚝딱</div>
  <div style="position:absolute;left:41px;top:242px;font-size:27px;line-height:1.45;white-space:pre">${sub}</div>
  <svg style="position:absolute;left:0;bottom:0" width="328" height="40"><g stroke="#fff" stroke-opacity=".75" stroke-width="2">${Array.from({ length: 41 }, (_, i) => `<path d="M${i * 8.2} 40V${i % 5 ? 32 : 20}"/>`).join('')}</g></svg></div>`
await writeFile(join(root, 'build/installerSidebar.bmp'), await bmp(side('윈도우 도구 49개를\n한 프로그램에'), 328, 628))
await writeFile(join(root, 'build/uninstallerSidebar.bmp'), await bmp(side('그동안 써 주셔서\n고마워요'), 328, 628))
await writeFile(join(root, 'build/installerHeader.bmp'), await bmp(`<div style="width:300px;height:114px;background:#fff;display:flex;align-items:center;justify-content:flex-end;gap:16px;padding-right:20px;font:52px DH;color:#0b6a50"><span>뚝딱</span><div style="width:74px">${big}</div></div>`, 300, 114))
await browser.close()
