import { baseName } from './format'

export type RenameRule =
  | { id: string; kind: 'replace'; find: string; to: string; regex: boolean; matchCase: boolean }
  | { id: string; kind: 'insert'; text: string; at: 'start' | 'end' | 'index'; index: number }
  | { id: string; kind: 'number'; start: number; step: number; digits: number; at: 'start' | 'end' | 'only'; sep: string }
  | { id: string; kind: 'case'; mode: 'upper' | 'lower' | 'title' }
  | { id: string; kind: 'date'; at: 'start' | 'end'; format: 'YYYY-MM-DD' | 'YYYYMMDD' | 'YYMMDD' | 'YYYY-MM-DD_HHmm'; sep: string }
  | { id: string; kind: 'remove'; what: 'brackets' | 'digits' | 'special' | 'spaces' | 'copy' }
  | { id: string; kind: 'cut'; from: 'start' | 'end'; count: number }
  | { id: string; kind: 'ext'; to: string }
  | { id: string; kind: 'nfc' }
export type RuleKind = RenameRule['kind']

export const RULE_NAMES: Record<RuleKind, string> = {
  replace: '글자 바꾸기', insert: '글자 넣기', number: '번호 매기기', date: '날짜 넣기', case: '대소문자', remove: '골라 지우기', cut: '앞뒤 자르기', ext: '확장자 바꾸기', nfc: '풀린 한글 붙이기',
}
let seq = 0
export function newRule(kind: RuleKind): RenameRule {
  const id = `${Date.now()}-${seq++}`
  switch (kind) {
    case 'replace': return { id, kind, find: '', to: '', regex: false, matchCase: true }
    case 'insert': return { id, kind, text: '', at: 'start', index: 1 }
    case 'number': return { id, kind, start: 1, step: 1, digits: 3, at: 'end', sep: '_' }
    case 'case': return { id, kind, mode: 'lower' }
    case 'date': return { id, kind, at: 'start', format: 'YYYY-MM-DD', sep: '_' }
    case 'remove': return { id, kind, what: 'copy' }
    case 'cut': return { id, kind, from: 'start', count: 1 }
    case 'ext': return { id, kind, to: '' }
    case 'nfc': return { id, kind }
  }
}

export interface RenameInput { path: string; mtime: number; dir?: boolean }
export interface RenamePlan { path: string; from: string; to: string; changed: boolean; problem?: string }

const p2 = (n: number) => String(n).padStart(2, '0')
function fmtDate(t: number, f: string) {
  const d = new Date(t)
  return f.replace('YYYY', String(d.getFullYear())).replace('YY', String(d.getFullYear()).slice(2)).replace('MM', p2(d.getMonth() + 1)).replace('DD', p2(d.getDate())).replace('HH', p2(d.getHours())).replace('mm', p2(d.getMinutes()))
}
const REMOVE = {
  brackets: /\s*[([{【［（][^)\]}】］）]*[)\]}】］）]/g,
  digits: /\d+/g,
  special: /[^\p{L}\p{N}\s._-]/gu,
  spaces: /\s+/g,
  copy: /(?:\s*-\s*(?:복사본|Copy|사본))?(?:\s*\(\d+\))?$/i,
}
const place = (name: string, piece: string, at: 'start' | 'end', sep: string) => (at === 'start' ? piece + sep + name : name + sep + piece)

export function applyRules(input: RenameInput, index: number, rules: RenameRule[]): string {
  const full = baseName(input.path)
  const dot = input.dir ? -1 : full.lastIndexOf('.')
  let name = dot > 0 ? full.slice(0, dot) : full
  let ext = dot > 0 ? full.slice(dot + 1) : ''
  for (const r of rules) {
    switch (r.kind) {
      case 'replace':
        if (!r.find) break
        try {
          const src = r.regex ? r.find : r.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
          const re = new RegExp(src, r.matchCase ? 'gu' : 'giu')
          name = r.regex ? name.replace(re, r.to) : name.replace(re, () => r.to)
        } catch { /* 정규식을 쓰는 중이면 그냥 둔다 */ }
        break
      case 'insert':
        if (r.at === 'index') name = name.slice(0, r.index) + r.text + name.slice(r.index)
        else name = place(name, r.text, r.at, '')
        break
      case 'number': {
        const n = String(r.start + index * r.step).padStart(r.digits, '0')
        name = r.at === 'only' ? n : place(name, n, r.at, r.sep)
        break
      }
      case 'case':
        name = r.mode === 'upper' ? name.toUpperCase() : r.mode === 'lower' ? name.toLowerCase() : name.replace(/[A-Za-z]+/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
        break
      case 'date': name = place(name, fmtDate(input.mtime, r.format), r.at, r.sep); break
      case 'remove': name = name.replace(REMOVE[r.what], '').trim(); break
      case 'cut': name = r.from === 'start' ? name.slice(r.count) : r.count ? name.slice(0, -r.count) : name; break
      case 'ext': ext = r.to.replace(/^\./, ''); break
      case 'nfc':
        name = name.normalize('NFC')
        ext = ext.normalize('NFC')
        break
    }
  }
  return ext ? `${name}.${ext}` : name
}

const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i
export function planRename(files: RenameInput[], rules: RenameRule[]): RenamePlan[] {
  const plans = files.map((f, i): RenamePlan => {
    const from = baseName(f.path)
    const to = applyRules(f, i, rules)
    return { path: f.path, from, to, changed: from !== to }
  })
  const seen = new Map<string, number>()
  const key = (p: RenamePlan) => (p.path.slice(0, -p.from.length) + p.to).toLowerCase()
  for (const p of plans) seen.set(key(p), (seen.get(key(p)) ?? 0) + 1)
  for (const p of plans) {
    const bare = p.to.replace(/\.[^.]*$/, '')
    if (!p.to || !bare.trim()) p.problem = '이름이 비어요'
    else if (/[<>:"/\\|?*\u0000-\u001f]/.test(p.to)) p.problem = '쓸 수 없는 글자가 있어요'
    else if (/[. ]$/.test(p.to)) p.problem = '점이나 공백으로 끝날 수 없어요'
    else if (RESERVED.test(p.to)) p.problem = '윈도우 예약 이름이에요'
    else if (p.to.length > 240) p.problem = '이름이 너무 길어요'
    else if (seen.get(key(p))! > 1) p.problem = '같은 이름이 생겨요'
  }
  return plans
}
