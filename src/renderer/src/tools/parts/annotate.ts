// 캡처에 그려 넣는 도형. 화면에 보일 때와 저장할 때 같은 함수로 그린다.
export type ShapeKind = 'arrow' | 'line' | 'rect' | 'oval' | 'pen' | 'mark' | 'text' | 'num' | 'mosaic' | 'cover'
export interface Shape { id: string; kind: ShapeKind; color: string; size: number; x: number; y: number; x2: number; y2: number; pts?: [number, number][]; text?: string; n?: number }
export interface Doc { crop: { x: number; y: number; w: number; h: number }; shapes: Shape[] }

const box = (s: Shape) => ({ x: Math.min(s.x, s.x2), y: Math.min(s.y, s.y2), w: Math.abs(s.x2 - s.x), h: Math.abs(s.y2 - s.y) })
export const textSize = (s: Shape) => 12 + s.size * 5
const FONT = "Pretendard, 'Malgun Gothic', sans-serif"
const probe = new OffscreenCanvas(1, 1).getContext('2d')!
const onDark = (hex: string) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 < 150 }

export function bounds(s: Shape) {
  if (s.kind === 'text') { const f = textSize(s); probe.font = `700 ${f}px ${FONT}`; const l = (s.text || ' ').split('\n'); return { x: s.x, y: s.y, w: Math.max(12, ...l.map((t) => probe.measureText(t).width)), h: l.length * f * 1.35 } }
  if (s.kind === 'num') { const r = 10 + s.size * 3; return { x: s.x - r, y: s.y - r, w: r * 2, h: r * 2 } }
  if (s.pts) { const xs = s.pts.map((p) => p[0]); const ys = s.pts.map((p) => p[1]); const x = Math.min(...xs); const y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y } }
  return box(s)
}
const toLine = (x: number, y: number, a: [number, number], b: [number, number]) => { const [dx, dy] = [b[0] - a[0], b[1] - a[1]]; const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) }
/** 누른 곳에 있는 맨 위 도형 */
export function hitTest(shapes: Shape[], x: number, y: number, slack: number): Shape | null {
  for (const s of [...shapes].reverse()) {
    const pad = slack + s.size
    if (s.pts) { if (s.pts.some((p, i) => i > 0 && toLine(x, y, s.pts![i - 1], p) < pad + (s.kind === 'mark' ? s.size * 3 : 0))) return s; continue }
    if (s.kind === 'arrow' || s.kind === 'line') { if (toLine(x, y, [s.x, s.y], [s.x2, s.y2]) < pad) return s; continue }
    const b = bounds(s)
    const inside = x > b.x - pad && y > b.y - pad && x < b.x + b.w + pad && y < b.y + b.h + pad
    if (!inside) continue
    // 빈 상자는 테두리를 눌러야 잡힌다. 안쪽에 있는 다른 도형을 고를 수 있게.
    if ((s.kind === 'rect' || s.kind === 'oval') && x > b.x + pad && y > b.y + pad && x < b.x + b.w - pad && y < b.y + b.h - pad) continue
    return s
  }
  return null
}
export const moveShape = (s: Shape, dx: number, dy: number): Shape => ({ ...s, x: s.x + dx, y: s.y + dy, x2: s.x2 + dx, y2: s.y2 + dy, pts: s.pts?.map(([a, b]) => [a + dx, b + dy]) })

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
function drawOne(g: Ctx, img: ImageBitmap, s: Shape) {
  const b = box(s)
  const w = s.size * 1.5
  g.save()
  g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = s.color; g.fillStyle = s.color; g.lineWidth = w
  switch (s.kind) {
    case 'mosaic': {
      const [x, y] = [Math.max(0, Math.round(b.x)), Math.max(0, Math.round(b.y))]
      const [bw, bh] = [Math.min(img.width - x, Math.round(b.w)), Math.min(img.height - y, Math.round(b.h))]
      if (bw < 2 || bh < 2) break
      // 칸이 작으면 글자를 되살릴 수 있으므로 최소 크기를 둔다
      const cell = Math.max(14, 8 + s.size * 5)
      const [cw, ch] = [Math.max(1, Math.round(bw / cell)), Math.max(1, Math.round(bh / cell))]
      const small = new OffscreenCanvas(cw, ch)
      const sg = small.getContext('2d')!
      sg.imageSmoothingQuality = 'high'
      sg.drawImage(img, x, y, bw, bh, 0, 0, cw, ch)
      g.imageSmoothingEnabled = false
      g.drawImage(small, x, y, bw, bh)
      break
    }
    case 'cover': g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, Math.min(6, b.w / 2, b.h / 2)); g.fill(); break
    case 'rect': g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, Math.min(w * 1.6, b.w / 2, b.h / 2)); g.stroke(); break
    case 'oval': g.beginPath(); g.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2, 0, 0, 7); g.stroke(); break
    case 'line': g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x2, s.y2); g.stroke(); break
    case 'arrow': {
      const len = Math.hypot(s.x2 - s.x, s.y2 - s.y)
      if (len < 2) break
      const a = Math.atan2(s.y2 - s.y, s.x2 - s.x)
      const head = Math.min(len * 0.6, 9 + w * 3)
      g.translate(s.x2, s.y2); g.rotate(a)
      // 꼬리에서 머리로 갈수록 굵어진다
      g.beginPath(); g.moveTo(-len, -w * 0.2); g.lineTo(-head * 0.86, -w * 0.62); g.lineTo(-head, -head * 0.52); g.lineTo(0, 0); g.lineTo(-head, head * 0.52); g.lineTo(-head * 0.86, w * 0.62); g.lineTo(-len, w * 0.2); g.closePath()
      g.lineWidth = Math.max(1, w * 0.25); g.stroke(); g.fill()
      break
    }
    case 'pen': case 'mark': {
      const p = s.pts ?? []
      if (s.kind === 'mark') { g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.75; g.lineWidth = 6 + s.size * 5; g.lineCap = 'butt' }
      g.beginPath()
      if (p.length === 1) { g.lineCap = 'round'; g.moveTo(...p[0]); g.lineTo(p[0][0] + 0.1, p[0][1]) } else p.forEach((q, i) => { if (!i) g.moveTo(...q); else if (i < p.length - 1) g.quadraticCurveTo(q[0], q[1], (q[0] + p[i + 1][0]) / 2, (q[1] + p[i + 1][1]) / 2); else g.lineTo(...q) })
      g.stroke()
      break
    }
    case 'text': {
      const f = textSize(s)
      g.font = `700 ${f}px ${FONT}`; g.textBaseline = 'middle'
      // 어떤 배경에서도 읽히게 반대색 테두리를 두른다
      g.strokeStyle = onDark(s.color) ? '#ffffff' : '#17221d'; g.lineWidth = Math.max(3, f * 0.17)
      const lines = (s.text ?? '').split('\n')
      lines.forEach((t, i) => g.strokeText(t, s.x, s.y + f * 1.35 * (i + 0.5)))
      lines.forEach((t, i) => g.fillText(t, s.x, s.y + f * 1.35 * (i + 0.5)))
      break
    }
    case 'num': {
      const r = 10 + s.size * 3
      g.beginPath(); g.arc(s.x, s.y, r, 0, 7); g.fill()
      g.lineWidth = Math.max(1.5, r * 0.12); g.strokeStyle = onDark(s.color) ? '#ffffff' : '#17221d'; g.stroke()
      g.fillStyle = g.strokeStyle; g.font = `700 ${r * 1.15}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'
      g.fillText(String(s.n), s.x, s.y + r * 0.05)
    }
  }
  g.restore()
}
/** 모자이크는 원본에서 떠 오므로 늘 먼저 그린다 */
export function paint(g: Ctx, img: ImageBitmap, d: Doc) {
  g.save()
  g.translate(-d.crop.x, -d.crop.y)
  g.drawImage(img, 0, 0)
  for (const s of d.shapes) if (s.kind === 'mosaic') drawOne(g, img, s)
  for (const s of d.shapes) if (s.kind !== 'mosaic') drawOne(g, img, s)
  g.restore()
}
export async function toPng(img: ImageBitmap, d: Doc): Promise<Uint8Array> {
  const c = new OffscreenCanvas(d.crop.w, d.crop.h)
  paint(c.getContext('2d')!, img, d)
  return new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer())
}
