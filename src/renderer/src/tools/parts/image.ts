import { extName } from '@shared/lib/format'
import { api } from '../../lib/bridge'

export type ImageFormat = 'jpg' | 'png' | 'webp' | 'avif' | 'ico'
export interface Resize { mode: 'none' | 'long' | 'width' | 'height' | 'percent' | 'exact'; value: number; w: number; h: number }
export interface ImageJob { bitmap: ImageBitmap; format: ImageFormat; quality: number; resize: Resize; rotate: number; background: string; targetKB: number }
export interface ImageOut { data: Uint8Array; w: number; h: number; quality: number; missed: boolean; alpha: boolean }
export const MIME: Record<ImageFormat, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif', ico: 'image/x-icon' }

/** 어떤 그림이든 비트맵으로. 사진의 회전 정보도 여기서 적용한다. */
export async function decode(blob: Blob, ext = ''): Promise<ImageBitmap> {
  if (/^hei[cf]$/.test(ext)) {
    const { heicTo } = await import('heic-to/csp')
    try { return (await heicTo({ blob, type: 'bitmap' })) as ImageBitmap } catch { throw new Error('HEIC 사진을 읽지 못했어요. 파일이 손상됐을 수 있어요') }
  }
  if (ext === 'svg') {
    const url = URL.createObjectURL(new Blob([blob], { type: 'image/svg+xml' }))
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      const [w, h] = [img.naturalWidth || 1024, img.naturalHeight || 1024]
      // 벡터라서 키워도 깨지지 않는다. 작은 아이콘은 넉넉한 크기로 그린다.
      const k = Math.max(1, 1024 / Math.max(w, h))
      return await createImageBitmap(img, { resizeWidth: Math.round(w * k), resizeHeight: Math.round(h * k) })
    } catch { throw new Error('SVG를 그리지 못했어요') } finally { URL.revokeObjectURL(url) }
  }
  try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }) } catch { throw new Error('읽을 수 없는 그림이에요') }
}
export const readImage = async (path: string) => decode(new Blob([(await api.files.read(path)) as BlobPart]), extName(path))

let worker: Worker | null = null
let n = 0
const waiting = new Map<number, { ok: (o: ImageOut) => void; no: (e: Error) => void }>()
export function encodeImage(job: ImageJob): Promise<ImageOut> {
  if (!worker) {
    worker = new Worker(new URL('./image.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<{ id: number; out?: ImageOut; error?: string }>) => { const w = waiting.get(e.data.id); waiting.delete(e.data.id); if (e.data.out) w?.ok(e.data.out); else w?.no(new Error(/memory|allocation/i.test(e.data.error ?? '') ? '그림이 너무 커서 처리하지 못했어요' : `그림을 바꾸지 못했어요: ${e.data.error}`)) }
    worker.onerror = () => { for (const w of waiting.values()) w.no(new Error('그림을 바꾸다가 멈췄어요')); waiting.clear(); worker?.terminate(); worker = null }
  }
  return new Promise((ok, no) => { const id = ++n; waiting.set(id, { ok, no }); worker!.postMessage({ id, job }, [job.bitmap]) })
}
/** 압축은 중간에 끊을 수 없어서 스레드를 통째로 새로 띄운다 */
export function stopImages() {
  worker?.terminate()
  worker = null
  for (const w of waiting.values()) w.no(new DOMException('멈춤', 'AbortError'))
  waiting.clear()
}
