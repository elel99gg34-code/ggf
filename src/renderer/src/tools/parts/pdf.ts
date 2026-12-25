import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'

let lib: Promise<typeof import('pdfjs-dist')> | null = null
const pdfjs = () => (lib ??= import('pdfjs-dist').then((m) => { m.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href; return m }))
export class NeedPassword extends Error { constructor(public wrong: boolean) { super(wrong ? '비밀번호가 달라요' : '비밀번호가 걸린 PDF예요') } }

export async function openPdf(data: Uint8Array, password?: string): Promise<PDFDocumentProxy> {
  const m = await pdfjs()
  const base = new URL('./pdf/', document.baseURI).href
  try { return await m.getDocument({ data: data.slice(), password, cMapUrl: `${base}cmaps/`, cMapPacked: true, standardFontDataUrl: `${base}standard_fonts/`, wasmUrl: `${base}wasm/`, isEvalSupported: false } as Parameters<typeof m.getDocument>[0]).promise } catch (e) {
    const x = e as { name: string; code?: number }
    if (x.name === 'PasswordException') throw new NeedPassword(x.code === 2)
    throw new Error('PDF를 읽지 못했어요. 파일이 손상됐을 수 있어요')
  }
}
export async function renderPage(page: PDFPageProxy, scale: number, rotate = 0, background = '#fff'): Promise<HTMLCanvasElement> {
  const v = page.getViewport({ scale, rotation: (page.rotate + rotate) % 360 })
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(v.width)); c.height = Math.max(1, Math.round(v.height))
  await page.render({ canvas: c, viewport: v, background }).promise
  return c
}
export const toBytes = (c: HTMLCanvasElement, type: string, q?: number) => new Promise<Uint8Array>((ok, no) => c.toBlob((b) => (b ? b.arrayBuffer().then((a) => ok(new Uint8Array(a)), no) : no(new Error('그림을 만들지 못했어요'))), type, q))
/** "1-3, 5, 8-" 같은 말을 쪽 번호로 */
export function parsePages(text: string, total: number): number[] | null {
  if (!text.trim()) return Array.from({ length: total }, (_, i) => i + 1)
  const out: number[] = []
  for (const part of text.split(/[,\s]+/).filter(Boolean)) {
    const m = /^(\d*)(?:\s*[-~]\s*(\d*))?$/.exec(part)
    if (!m || (!m[1] && !m[2])) return null
    const a = Number(m[1] || 1)
    const b = part.match(/[-~]/) ? Number(m[2] || total) : a
    if (a < 1 || b > total || a > b) return null
    for (let i = a; i <= b; i++) if (!out.includes(i)) out.push(i)
  }
  return out
}
