import { planRename, type RenameInput, type RenameRule } from '@shared/lib/rename'

export interface Hit { text: string; index: number; groups: (string | undefined)[]; names: string[] }
export interface RegexJob { src: string; flags: string; text: string; to: string }
export const jobs = {
  /** 찾은 곳(5,000개까지)과 모두 바꾼 글 */
  regex({ src, flags, text, to }: RegexJob) {
    if (!src) return { hits: [] as Hit[], count: 0, replaced: text, text }
    const re = new RegExp(src, flags)
    const hits: Hit[] = []
    let count = 0
    const add = (m: RegExpExecArray) => { count++; if (hits.length < 5000) hits.push({ text: m[0], index: m.index, groups: m.slice(1), names: Object.keys(m.groups ?? {}) }) }
    if (re.global) for (const m of text.matchAll(re)) add(m)
    else { const m = re.exec(text); if (m) add(m) }
    return { hits, count, replaced: text.replace(re, to), text }
  },
  rename: ({ files, rules }: { files: RenameInput[]; rules: RenameRule[] }) => planRename(files, rules),
}
export type Jobs = typeof jobs

self.onmessage = (e: MessageEvent<{ id: number; kind: keyof Jobs; input: never }>) => {
  const { id, kind, input } = e.data
  try { self.postMessage({ id, value: jobs[kind](input) }) } catch (x) { self.postMessage({ id, error: (x as Error).message }) }
}
