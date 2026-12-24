export interface TextStats {
  chars: number; charsNoSpace: number; words: number; lines: number; paragraphs: number; sentences: number
  utf8: number; euckr: number; manuscript: number; readSec: number; hangul: number; latin: number; digits: number
}
const seg = new Intl.Segmenter('ko', { granularity: 'grapheme' })
export const graphemes = (s: string) => [...seg.segment(s)].map((x) => x.segment)

export function textStats(text: string): TextStats {
  const g = graphemes(text.replace(/\r\n?/g, '\n'))
  const visible = g.filter((c) => c !== '\n')
  const noSpace = visible.filter((c) => !/^\s$/.test(c))
  let utf8 = 0
  let euckr = 0
  for (const ch of text) {
    const c = ch.codePointAt(0)!
    utf8 += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4
    euckr += c < 0x80 ? 1 : 2
  }
  const lines = text ? text.split(/\r\n?|\n/) : []
  const count = (re: RegExp) => (text.match(re) ?? []).length
  // 200자 원고지: 줄마다 20칸, 빈 줄도 한 줄
  const rows = lines.reduce((n, l) => n + Math.max(1, Math.ceil(graphemes(l).length / 20)), 0)
  return {
    chars: visible.length, charsNoSpace: noSpace.length, words: text.trim() ? text.trim().split(/\s+/).length : 0,
    lines: lines.length, paragraphs: text.split(/\n\s*\n/).filter((p) => p.trim()).length,
    sentences: (text.match(/[^.!?。…\n]+[.!?。…]+|[^.!?。…\n]+(?=\n|$)/g) ?? []).filter((s) => s.trim()).length,
    utf8, euckr, manuscript: Math.ceil(rows / 10), readSec: Math.round((noSpace.length / 500) * 60),
    hangul: count(/[가-힣ㄱ-ㅎㅏ-ㅣ]/g), latin: count(/[A-Za-z]/g), digits: count(/\d/g),
  }
}

export type CleanStep =
  | 'trim' | 'squeeze' | 'noBlank' | 'oneBlank' | 'join' | 'dedupe' | 'sortAsc' | 'sortDesc' | 'reverse' | 'shuffle'
  | 'number' | 'bullet' | 'unbullet' | 'upper' | 'lower' | 'title' | 'sentence' | 'camel' | 'pascal' | 'snake' | 'kebab' | 'half' | 'full'
  | 'noHtml' | 'noEmoji' | 'nfc' | 'digits' | 'noSpace' | 'quotes' | 'tab2space'

const byLine = (f: (l: string, i: number) => string) => (s: string) => s.split('\n').map(f).join('\n')
const wordsOf = (s: string) => s.replace(/([a-z\d])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9가-힣]+/).filter(Boolean)
const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
const collator = new Intl.Collator('ko', { numeric: true })

export const CLEAN: Record<CleanStep, { name: string; hint: string; run: (s: string) => string }> = {
  trim: { name: '줄 앞뒤 공백 지우기', hint: '각 줄의 양 끝 공백', run: byLine((l) => l.trim()) },
  squeeze: { name: '연속 공백 하나로', hint: '띄어쓰기 여러 칸 → 한 칸', run: (s) => s.replace(/[^\S\n]+/g, ' ') },
  noBlank: { name: '빈 줄 지우기', hint: '내용 없는 줄 모두', run: (s) => s.split('\n').filter((l) => l.trim()).join('\n') },
  oneBlank: { name: '빈 줄은 하나만', hint: '연속된 빈 줄을 하나로', run: (s) => s.replace(/\n\s*\n(\s*\n)+/g, '\n\n') },
  join: { name: '줄바꿈 없애고 잇기', hint: 'PDF에서 복사한 글에 좋아요', run: (s) => s.split(/\n\s*\n/).map((p) => p.replace(/-\n(?=[a-z])/g, '').replace(/\s*\n\s*/g, ' ')).join('\n\n') },
  dedupe: { name: '겹치는 줄 지우기', hint: '처음 나온 것만 남겨요', run: (s) => [...new Set(s.split('\n'))].join('\n') },
  sortAsc: { name: '가나다순 정렬', hint: '숫자는 크기순', run: (s) => s.split('\n').sort(collator.compare).join('\n') },
  sortDesc: { name: '역순 정렬', hint: '하파타 순', run: (s) => s.split('\n').sort((a, b) => collator.compare(b, a)).join('\n') },
  reverse: { name: '줄 순서 뒤집기', hint: '아래에서 위로', run: (s) => s.split('\n').reverse().join('\n') },
  shuffle: { name: '줄 섞기', hint: '무작위 순서', run: (s) => { const a = s.split('\n'); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a.join('\n') } },
  number: { name: '번호 매기기', hint: '1. 2. 3.', run: byLine((l, i) => `${i + 1}. ${l}`) },
  bullet: { name: '글머리 붙이기', hint: '줄마다 - ', run: byLine((l) => (l.trim() ? `- ${l}` : l)) },
  unbullet: { name: '번호·글머리 떼기', hint: '1. - • 등', run: byLine((l) => l.replace(/^\s*(?:\d+[.)]|[-*•·▪◦‣])\s+/, '')) },
  upper: { name: '대문자로', hint: 'HELLO', run: (s) => s.toUpperCase() },
  lower: { name: '소문자로', hint: 'hello', run: (s) => s.toLowerCase() },
  title: { name: '단어 첫 글자 대문자', hint: 'Hello World', run: (s) => s.replace(/[A-Za-z][A-Za-z']*/g, cap) },
  sentence: { name: '문장 첫 글자 대문자', hint: 'Hello world.', run: (s) => s.toLowerCase().replace(/(^|[.!?]\s+|\n)([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase()) },
  camel: { name: 'camelCase', hint: 'helloWorld', run: byLine((l) => wordsOf(l).map((w, i) => (i ? cap(w) : w.toLowerCase())).join('')) },
  pascal: { name: 'PascalCase', hint: 'HelloWorld', run: byLine((l) => wordsOf(l).map(cap).join('')) },
  snake: { name: 'snake_case', hint: 'hello_world', run: byLine((l) => wordsOf(l).join('_').toLowerCase()) },
  kebab: { name: 'kebab-case', hint: 'hello-world', run: byLine((l) => wordsOf(l).join('-').toLowerCase()) },
  half: { name: '전각 → 반각', hint: 'ＡＢ１２ → AB12', run: (s) => s.replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/　/g, ' ') },
  full: { name: '반각 → 전각', hint: 'AB12 → ＡＢ１２', run: (s) => s.replace(/[!-~]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0)) },
  noHtml: { name: 'HTML 태그 지우기', hint: '글자만 남겨요', run: (s) => s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/p>|<\/div>|<\/li>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') },
  noEmoji: { name: '이모지 지우기', hint: '😀 같은 그림 글자', run: (s) => s.replace(/\p{Extended_Pictographic}(\u200d\p{Extended_Pictographic}|\ufe0f|\p{Emoji_Modifier})*/gu, '') },
  nfc: { name: '풀린 자모 붙이기', hint: '맥에서 온 ㅎㅏㄴ → 한', run: (s) => s.normalize('NFC') },
  digits: { name: '숫자만 남기기', hint: '줄마다 숫자만', run: byLine((l) => l.replace(/\D/g, '')) },
  noSpace: { name: '공백 모두 지우기', hint: '띄어쓰기 전부', run: (s) => s.replace(/[^\S\n]+/g, '') },
  quotes: { name: '둥근따옴표 → 곧은따옴표', hint: '“ ” → "', run: (s) => s.replace(/[“”„]/g, '"').replace(/[‘’‚]/g, "'") },
  tab2space: { name: '탭 → 공백 2칸', hint: '들여쓰기 맞추기', run: (s) => s.replace(/\t/g, '  ') },
}

// ── 비교(Myers) ─────────────────────────────────────────────
export interface DiffPart { type: 'same' | 'add' | 'del'; items: string[] }
export function diffSeq(a: string[], b: string[]): DiffPart[] {
  let s = 0
  while (s < a.length && s < b.length && a[s] === b[s]) s++
  let e = 0
  while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++
  const A = a.slice(s, a.length - e)
  const B = b.slice(s, b.length - e)
  const mid = myers(A, B)
  const out: DiffPart[] = []
  const push = (type: DiffPart['type'], items: string[]) => {
    if (!items.length) return
    const last = out.at(-1)
    if (last?.type === type) last.items.push(...items)
    else out.push({ type, items: [...items] })
  }
  push('same', a.slice(0, s))
  mid.forEach((p) => push(p.type, p.items))
  push('same', a.slice(a.length - e))
  return out
}
function myers(a: string[], b: string[]): DiffPart[] {
  const N = a.length
  const M = b.length
  if (!N) return M ? [{ type: 'add', items: b }] : []
  if (!M) return [{ type: 'del', items: a }]
  const max = N + M
  const limit = Math.min(max, 4000)
  const V = new Int32Array(2 * limit + 2)
  const trace: Int32Array[] = []
  for (let d = 0; d <= limit; d++) {
    trace.push(V.slice(limit - d, limit + d + 2))
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && V[limit + k - 1] < V[limit + k + 1]) ? V[limit + k + 1] : V[limit + k - 1] + 1
      let y = x - k
      while (x < N && y < M && a[x] === b[y]) { x++; y++ }
      V[limit + k] = x
      if (x >= N && y >= M) return backtrack(trace, a, b, d)
    }
  }
  // 너무 다르면 통째로 바뀐 것으로 본다
  return [{ type: 'del', items: a }, { type: 'add', items: b }]
}
function backtrack(trace: Int32Array[], a: string[], b: string[], D: number): DiffPart[] {
  const ops: [DiffPart['type'], string][] = []
  let x = a.length
  let y = b.length
  for (let d = D; d > 0; d--) {
    const v = trace[d]
    const at = (k: number) => v[k + d]
    const k = x - y
    const pk = k === -d || (k !== d && at(k - 1) < at(k + 1)) ? k + 1 : k - 1
    const px = at(pk)
    const py = px - pk
    while (x > px && y > py) { ops.push(['same', a[--x]]); y-- }
    if (x === px) ops.push(['add', b[--y]])
    else ops.push(['del', a[--x]])
  }
  while (x > 0 && y > 0) { ops.push(['same', a[--x]]); y-- }
  const out: DiffPart[] = []
  for (const [type, item] of ops.reverse()) {
    const last = out.at(-1)
    if (last?.type === type) last.items.push(item)
    else out.push({ type, items: [item] })
  }
  return out
}
export const splitWords = (s: string) => s.match(/[가-힣]+|[A-Za-z0-9_]+|\s+|[^\s]/g) ?? []

// ── 상용구 변수 ──────────────────────────────────────────────
export function fillSnippet(body: string, ctx: { now?: Date; clipboard?: string } = {}) {
  const now = ctx.now ?? new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  const vars: Record<string, string> = {
    날짜: `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`,
    날짜한글: `${now.getFullYear()}년 ${now.getMonth() + 1}월 ${now.getDate()}일`,
    시간: `${p(now.getHours())}:${p(now.getMinutes())}`,
    요일: '일월화수목금토'[now.getDay()] + '요일',
    클립보드: ctx.clipboard ?? '',
  }
  return body.replace(/\{([^{}]+)\}/g, (m, k: string) => vars[k.trim()] ?? m)
}
