// 그림 줄이기·변환. 무거운 압축은 모두 여기서 돌아 화면이 멈추지 않는다.
import type { ImageJob, ImageOut } from './image'

const post = (m: unknown, t: Transferable[] = []) => (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(m, t)

function canvasOf(w: number, h: number) {
  const c = new OffscreenCanvas(w, h)
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.imageSmoothingEnabled = true
  g.imageSmoothingQuality = 'high'
  return { c, g }
}
/** 절반씩 줄여 가며 그려야 계단이 지지 않는다 */
function draw(src: ImageBitmap, sx: number, sy: number, sw: number, sh: number, w: number, h: number, rotate: number, bg: string | null) {
  let img: ImageBitmap | OffscreenCanvas = src
  let [x, y, cw, ch] = [sx, sy, sw, sh]
  while (cw / 2 > w && ch / 2 > h) {
    const s = canvasOf(Math.ceil(cw / 2), Math.ceil(ch / 2))
    s.g.drawImage(img, x, y, cw, ch, 0, 0, s.c.width, s.c.height)
    ;[img, x, y, cw, ch] = [s.c, 0, 0, s.c.width, s.c.height]
  }
  const side = rotate % 180 !== 0
  const out = canvasOf(side ? h : w, side ? w : h)
  if (bg) { out.g.fillStyle = bg; out.g.fillRect(0, 0, out.c.width, out.c.height) }
  out.g.translate(out.c.width / 2, out.c.height / 2)
  out.g.rotate((rotate * Math.PI) / 180)
  out.g.drawImage(img, x, y, cw, ch, -w / 2, -h / 2, w, h)
  return out
}
function hasAlpha(d: ImageData) { for (let i = 3; i < d.data.length; i += 4) if (d.data[i] < 255) return true; return false }

async function encode(d: ImageData, c: OffscreenCanvas, format: ImageJob['format'], q: number, fast = false): Promise<ArrayBuffer> {
  switch (format) {
    case 'jpg': return (await import('@jsquash/jpeg/encode.js')).default(d, { quality: q, chroma_subsample: q >= 90 ? 1 : 2 })
    case 'webp': return (await import('@jsquash/webp/encode.js')).default(d, q >= 100 ? { lossless: 1, quality: 80 } : { quality: q, method: 5, use_sharp_yuv: 1 })
    case 'avif': return (await import('@jsquash/avif/encode.js')).default(d, { quality: q, speed: d.width * d.height > 6e6 ? 8 : 6 })
    case 'ico': return ico(c)
    default: {
      const raw = await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer()
      if (fast) return raw
      const small = await (await import('@jsquash/oxipng/optimise.js')).default(raw, { level: d.width * d.height > 5e5 ? 1 : 2, optimiseAlpha: true })
      return small.byteLength < raw.byteLength ? small : raw
    }
  }
}
async function ico(c: OffscreenCanvas): Promise<ArrayBuffer> {
  const sizes = [16, 24, 32, 48, 64, 128, 256].filter((s) => s <= Math.max(c.width, 256))
  const bmp = c.transferToImageBitmap()
  const parts = await Promise.all(sizes.map(async (s) => {
    const k = Math.min(s / bmp.width, s / bmp.height)
    const [w, h] = [Math.max(1, Math.round(bmp.width * k)), Math.max(1, Math.round(bmp.height * k))]
    const one = draw(bmp, 0, 0, bmp.width, bmp.height, w, h, 0, null)
    const sq = canvasOf(s, s)
    sq.g.drawImage(one.c, Math.round((s - w) / 2), Math.round((s - h) / 2))
    return new Uint8Array(await (await sq.c.convertToBlob({ type: 'image/png' })).arrayBuffer())
  }))
  const head = new DataView(new ArrayBuffer(6 + 16 * sizes.length))
  head.setUint16(2, 1, true)
  head.setUint16(4, sizes.length, true)
  let at = head.byteLength
  sizes.forEach((s, i) => {
    const o = 6 + i * 16
    head.setUint8(o, s % 256); head.setUint8(o + 1, s % 256)
    head.setUint16(o + 4, 1, true); head.setUint16(o + 6, 32, true)
    head.setUint32(o + 8, parts[i].length, true); head.setUint32(o + 12, at, true)
    at += parts[i].length
  })
  return new Blob([head, ...(parts as BlobPart[])]).arrayBuffer()
}

/** 원본 크기와 설정으로 자를 곳과 결과 크기를 정한다 */
function plan(j: ImageJob, w0: number, h0: number) {
  const r = j.resize
  const side = j.rotate % 180 !== 0
  // 크기는 돌린 뒤의 모습을 기준으로 말한다
  const [W, H] = side ? [h0, w0] : [w0, h0]
  let [w, h] = [W, H]
  let crop: [number, number, number, number] = [0, 0, W, H]
  if (r.mode === 'long' && Math.max(W, H) > r.value) { const k = r.value / Math.max(W, H); [w, h] = [W * k, H * k] }
  if (r.mode === 'width' && W > r.value) [w, h] = [r.value, (H * r.value) / W]
  if (r.mode === 'height' && H > r.value) [w, h] = [(W * r.value) / H, r.value]
  if (r.mode === 'percent') [w, h] = [(W * r.value) / 100, (H * r.value) / 100]
  if (r.mode === 'exact') {
    ;[w, h] = [r.w, r.h]
    const k = Math.max(w / W, h / H)
    const [cw, ch] = [w / k, h / k]
    // 사람 사진은 얼굴이 위쪽에 있으므로 위아래로 자를 때는 위를 조금 더 남긴다
    crop = [(W - cw) / 2, (H - ch) * 0.35, cw, ch]
  }
  ;[w, h] = [Math.max(1, Math.round(w)), Math.max(1, Math.round(h))]
  if (!side) return { sx: crop[0], sy: crop[1], sw: crop[2], sh: crop[3], w, h }
  // 돌리기 전 좌표로 되돌린다
  const [cx, cy, cw, ch] = crop
  return j.rotate === 90 ? { sx: cy, sy: h0 - cx - cw, sw: ch, sh: cw, w: h, h: w } : { sx: w0 - cy - ch, sy: cx, sw: ch, sh: cw, w: h, h: w }
}

async function run(j: ImageJob): Promise<ImageOut> {
  const src = j.bitmap
  let p = plan(j, src.width, src.height)
  const bg = j.format === 'jpg' ? j.background : null
  let one = draw(src, p.sx, p.sy, p.sw, p.sh, p.w, p.h, j.rotate, bg)
  const lossy = j.format === 'jpg' || j.format === 'webp' || j.format === 'avif'
  let quality = j.quality
  const shot = () => one.g.getImageData(0, 0, one.c.width, one.c.height)
  let data = shot()
  let buf = await encode(data, one.c, j.format, quality, j.fast)
  const limit = j.targetKB ? j.targetKB * 1024 : 0
  let missed = false
  if (limit && lossy && buf.byteLength > limit) {
    // 먼저 품질을 낮춰 보고, 그래도 넘치면 크기를 조금씩 줄인다
    for (let round = 0; ; round++) {
      let [lo, hi] = [round ? 35 : 30, round ? 80 : quality]
      let best: ArrayBuffer | null = null
      while (hi - lo > 3) {
        const mid = Math.round((lo + hi) / 2)
        const b = await encode(data, one.c, j.format, mid)
        if (b.byteLength <= limit) { best = b; quality = mid; lo = mid } else hi = mid
      }
      if (!best) { const b = await encode(data, one.c, j.format, lo); if (b.byteLength <= limit) { best = b; quality = lo } else buf = b }
      if (best) { buf = best; break }
      const k = Math.min(0.85, Math.sqrt(limit / buf.byteLength) * 1.05)
      if (round > 7 || p.w * k < 16 || p.h * k < 16) { missed = true; break }
      p = { ...p, w: Math.max(1, Math.round(p.w * k)), h: Math.max(1, Math.round(p.h * k)) }
      one = draw(src, p.sx, p.sy, p.sw, p.sh, p.w, p.h, j.rotate, bg)
      data = shot()
    }
  } else if (limit && !lossy && buf.byteLength > limit) {
    for (let i = 0; i < 9 && buf.byteLength > limit; i++) {
      const k = Math.min(0.9, Math.sqrt(limit / buf.byteLength))
      p = { ...p, w: Math.max(1, Math.round(p.w * k)), h: Math.max(1, Math.round(p.h * k)) }
      one = draw(src, p.sx, p.sy, p.sw, p.sh, p.w, p.h, j.rotate, bg)
      data = shot()
      buf = await encode(data, one.c, j.format, quality)
    }
    missed = buf.byteLength > limit
  }
  return { data: new Uint8Array(buf), w: data.width, h: data.height, quality, missed, alpha: j.format !== 'jpg' && hasAlpha(data) }
}
self.addEventListener('message', (e: MessageEvent<{ id: number; job: ImageJob }>) => {
  const { id, job } = e.data
  run(job).then((out) => post({ id, out }, [out.data.buffer as ArrayBuffer]), (err: Error) => post({ id, error: err.message })).finally(() => job.bitmap.close())
})
