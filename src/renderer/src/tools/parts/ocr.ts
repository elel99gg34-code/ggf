import type { Worker } from 'tesseract.js'

export interface OcrLine { text: string; conf: number; x: number; y: number; w: number; h: number }
type Lang = 'kor+eng' | 'eng'
let current: { lang: Lang; worker: Promise<Worker>; report: (p: number, text: string) => void } | null = null

/** 언어 데이터가 설치본에 들어 있어 인터넷 없이 돈다. 한 번 띄운 엔진은 계속 쓴다. */
async function engine(lang: Lang, report: (p: number, text: string) => void) {
  if (current?.lang === lang) { current.report = report; return current.worker }
  if (current) void current.worker.then((w) => w.terminate(), () => {})
  const { createWorker, OEM } = await import('tesseract.js')
  const base = new URL('./ocr', document.baseURI).href
  const me = { lang, report, worker: null as unknown as Promise<Worker> }
  me.worker = createWorker(lang.split('+'), OEM.LSTM_ONLY, {
    workerPath: `${base}/worker.min.js`, corePath: base, langPath: base, workerBlobURL: false, gzip: true, cacheMethod: 'none',
    logger: (m) => me.report(m.status === 'recognizing text' ? 0.15 + m.progress * 0.85 : 0.05 + m.progress * 0.1, m.status === 'recognizing text' ? '글자를 읽는 중' : '준비하는 중'),
  })
  current = me
  me.worker.catch(() => { if (current === me) current = null })
  return me.worker
}
export function stopOcr() { const c = current; current = null; if (c) void c.worker.then((w) => w.terminate(), () => {}) }

/** 화면 글자는 작아서 그대로 읽히지 않는다. 키우고 흑백으로 바꾸고, 어두운 화면은 뒤집는다. */
function prepare(img: ImageBitmap): { canvas: HTMLCanvasElement; k: number } {
  const k = Math.min(3, Math.max(1, 2400 / Math.max(img.width, img.height)), Math.sqrt(1.6e7 / (img.width * img.height)))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, 0, 0, c.width, c.height)
  const d = g.getImageData(0, 0, c.width, c.height)
  const p = d.data
  const hist = new Uint32Array(256)
  for (let i = 0; i < p.length; i += 4) { const y = (p[i] * 77 + p[i + 1] * 150 + p[i + 2] * 29) >> 8; p[i] = y; hist[y]++ }
  const total = p.length / 4
  const cut = (from: number, dir: number) => { let n = 0; let i = from; while (i >= 0 && i < 256 && (n += hist[i]) < total * 0.005) i += dir; return i }
  const [lo, hi] = [cut(0, 1), Math.max(cut(255, -1), 1)]
  let mean = 0
  for (let i = 0; i < 256; i++) mean += (hist[i] * i) / total
  const flip = mean < (lo + hi) / 2 - 8
  const span = Math.max(24, hi - lo)
  for (let i = 0; i < p.length; i += 4) { let y = Math.min(255, Math.max(0, ((p[i] - lo) / span) * 255)); if (flip) y = 255 - y; p[i] = p[i + 1] = p[i + 2] = y; p[i + 3] = 255 }
  g.putImageData(d, 0, 0)
  return { canvas: c, k }
}
/** 글자 사이가 벌어진 한글('안 녕 하 세 요')을 붙인다 */
export const tidy = (t: string) => t.replace(/(?<=^|\s)((?:[가-힣] ){2,}[가-힣])(?=\s|$|[.,!?])/g, (m) => m.replace(/ /g, '')).replace(/[ \t]+$/gm, '').trim()

export async function readText(img: ImageBitmap, lang: Lang, report: (p: number, text: string) => void): Promise<{ text: string; lines: OcrLine[] }> {
  const w = await engine(lang, report)
  const { canvas, k } = prepare(img)
  await w.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '300' })
  const { data } = await w.recognize(canvas, {}, { text: true, blocks: true })
  const lines = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines)).map((l) => ({ text: tidy(l.text), conf: l.confidence, x: l.bbox.x0 / k, y: l.bbox.y0 / k, w: (l.bbox.x1 - l.bbox.x0) / k, h: (l.bbox.y1 - l.bbox.y0) / k })).filter((l) => l.text)
  return { text: (data.blocks ?? []).map((b) => b.paragraphs.map((p) => p.lines.map((l) => tidy(l.text)).join('\n')).join('\n')).join('\n\n').trim() || tidy(data.text), lines }
}
