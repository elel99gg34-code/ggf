import { clipboard, ClipboardItem } from 'electron'

export const writeClipImage = (png: Uint8Array) => clipboard.write([new ClipboardItem({ 'image/png': new Blob([new Uint8Array(png)], { type: 'image/png' }) })])
export async function readClipImage(): Promise<Uint8Array | null> {
  for (const item of await clipboard.read().catch(() => [])) {
    if (!item.types.includes('image/png')) continue
    const blob = (await item.getType('image/png')) as Blob
    const data = new Uint8Array(await blob.arrayBuffer())
    if (data.length) return data
  }
  return null
}
const raw = (format: string) => `electron application/osclipboard;format="${format}"`
/** 비밀번호 관리 프로그램이 '기록하지 말라'고 표시해 둔 내용인지 */
export async function isSecret(): Promise<boolean> {
  if (process.platform !== 'win32') return false
  const marks = await Promise.all(['ExcludeClipboardContentFromMonitorProcessing', 'Clipboard Viewer Ignore'].map((f) => clipboard.has(raw(f)).catch(() => false)))
  return marks.some(Boolean)
}
