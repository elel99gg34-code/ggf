// 여러 줄 계산기 엔진. 줄마다 식을 계산하고, 앞줄 결과와 변수를 이어 쓸 수 있다.
import { convertUnit, findUnit, fmtNum, type Unit } from './units'

type Tok = { t: 'num'; v: number } | { t: 'id'; v: string } | { t: 'op'; v: string }
export type Value = { n: number; unit?: Unit; groupId?: string; pct?: boolean; won?: boolean }
export class CalcError extends Error {}

const SCALE: Record<string, number> = { 십: 10, 백: 100, 천: 1e3, 만: 1e4, 십만: 1e5, 백만: 1e6, 천만: 1e7, 억: 1e8, 조: 1e12 }
const FUNCS: Record<string, (...a: number[]) => number> = {
  sqrt: Math.sqrt, 루트: Math.sqrt, abs: Math.abs, round: (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d, 반올림: (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d,
  floor: Math.floor, 내림: Math.floor, ceil: Math.ceil, 올림: Math.ceil, sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  ln: Math.log, log: Math.log10, log2: Math.log2, exp: Math.exp, min: Math.min, max: Math.max, 최소: Math.min, 최대: Math.max, pow: Math.pow,
  avg: (...a) => a.reduce((x, y) => x + y, 0) / a.length, 평균: (...a) => a.reduce((x, y) => x + y, 0) / a.length,
  sum: (...a) => a.reduce((x, y) => x + y, 0), 합: (...a) => a.reduce((x, y) => x + y, 0), rad: (x) => (x * Math.PI) / 180, deg: (x) => (x * 180) / Math.PI,
}
const CONST: Record<string, number> = { pi: Math.PI, 파이: Math.PI, e: Math.E }

function tokenize(src: string): Tok[] {
  const s = src.replace(/×/g, '*').replace(/[÷∕]/g, '/').replace(/[−–]/g, '-').replace(/（/g, '(').replace(/）/g, ')').replace(/₩/g, '')
  const out: Tok[] = []
  let i = 0
  while (i < s.length) {
    const rest = s.slice(i)
    let m = /^\s+/.exec(rest)
    if (m) { i += m[0].length; continue }
    m = /^0x[0-9a-f]+|^0b[01]+/i.exec(rest)
    if (m) { out.push({ t: 'num', v: Number(m[0]) }); i += m[0].length; continue }
    m = /^(?:\d{1,3}(?:,\d{3})+(?!\d)|\d+)(?:\.\d+)?(?:e[+-]?\d+)?|^\.\d+/i.exec(rest)
    if (m) {
      let v = Number(m[0].replace(/,/g, ''))
      i += m[0].length
      // 3만, 1억 2천만 같은 한글 단위
      const k = /^\s?(천만|백만|십만|조|억|만|천|백|십)/.exec(s.slice(i))
      if (k) {
        v *= SCALE[k[1]]
        i += k[0].length
        const prev = out.at(-1)
        const prevScaled = prev?.t === 'num' && (prev as { scaled?: boolean }).scaled
        if (prevScaled) { (prev as { v: number }).v += v; continue }
        out.push({ t: 'num', v, scaled: true } as Tok)
        continue
      }
      const prev = out.at(-1) as (Tok & { scaled?: boolean }) | undefined
      if (prev?.t === 'num' && prev.scaled) { prev.v += v; prev.scaled = false; continue }
      out.push({ t: 'num', v })
      continue
    }
    m = /^(\*\*|<<|>>|->|[-+*/^%(),=])/.exec(rest)
    if (m) { out.push({ t: 'op', v: m[0] === '**' ? '^' : m[0] }); i += m[0].length; continue }
    m = /^(?:km\/h|m\/s|km\/l|fl oz)/i.exec(rest) ?? /^[A-Za-z_가-힣㎡°µ][A-Za-z0-9_가-힣²³]*/.exec(rest)
    if (m) { out.push({ t: 'id', v: m[0] }); i += m[0].length; continue }
    throw new CalcError(`'${rest[0]}' 기호를 알 수 없어요`)
  }
  return out
}

class Parser {
  private p = 0
  constructor(private toks: Tok[], private vars: Map<string, Value>) {}
  private peek = () => this.toks[this.p]
  private isOp = (v: string) => { const t = this.peek(); return t?.t === 'op' && t.v === v }
  private eat(v: string) { if (!this.isOp(v)) throw new CalcError(`'${v}'가 빠졌어요`); this.p++ }

  parse(): Value {
    let v = this.sum()
    const t = this.peek()
    if ((t?.t === 'op' && t.v === '->') || (t?.t === 'id' && (['to', '를', '을', '으로', '로'].includes(t.v) || this.isInWord()))) {
      this.p++
      const target = this.toks[this.p++]
      const name = target?.t === 'id' ? target.v.replace(/(으로|로)$/, '') : ''
      const hit = findUnit(name)
      if (!hit) throw new CalcError(`'${name}' 단위를 모르겠어요`)
      if (!v.unit || v.groupId !== hit.group.id) throw new CalcError('서로 바꿀 수 없는 단위예요')
      v = { n: convertUnit(v.n, v.unit, hit.unit), unit: hit.unit, groupId: hit.group.id }
    }
    if (this.p < this.toks.length) {
      const x = this.toks[this.p]
      throw new CalcError(`'${x.v}' 부분을 이해하지 못했어요`)
    }
    return v
  }
  /** 'in'은 뒤에 단위가 오면 '~로 바꾸기', 아니면 인치 */
  private isInWord() {
    const [t, next] = [this.peek(), this.toks[this.p + 1]]
    return t?.t === 'id' && t.v === 'in' && next?.t === 'id' && next.v !== 'to'
  }
  private align(a: Value, b: Value): [number, number, Partial<Value>] {
    if (a.unit && b.unit) {
      if (a.groupId !== b.groupId) throw new CalcError('단위 종류가 달라요')
      return [a.n, convertUnit(b.n, b.unit, a.unit), { unit: a.unit, groupId: a.groupId }]
    }
    const w = a.unit ? a : b
    return [a.n, b.n, { unit: w.unit, groupId: w.groupId, won: a.won || b.won }]
  }
  private sum(): Value {
    let a = this.mul()
    while (this.isOp('+') || this.isOp('-')) {
      const op = (this.toks[this.p++] as { v: string }).v
      const b = this.mul()
      if (b.pct && !a.pct) { a = { ...a, n: a.n * (1 + (op === '+' ? 1 : -1) * b.n) }; continue }
      const [x, y, extra] = this.align(a, b)
      a = { n: op === '+' ? x + y : x - y, ...extra, pct: a.pct && b.pct }
    }
    return a
  }
  private mul(): Value {
    let a = this.unary()
    for (;;) {
      const t = this.peek()
      if (this.isOp('*') || this.isOp('/')) {
        const op = (this.toks[this.p++] as { v: string }).v
        const b = this.unary()
        if (op === '/' && b.n === 0) throw new CalcError('0으로 나눌 수 없어요')
        if (op === '/' && a.unit && b.unit) { const [x, y] = this.align(a, b); a = { n: x / y }; continue }
        const w = a.unit ? a : b
        a = { n: op === '*' ? a.n * b.n : a.n / b.n, unit: w.unit, groupId: w.groupId, won: a.won || b.won }
      } else if (t?.t === 'id' && (t.v === '의' || t.v === 'of')) {
        this.p++
        const b = this.unary()
        a = { ...b, n: a.n * b.n, pct: false }
      } else if (t?.t === 'id' && t.v === 'mod') {
        this.p++
        a = { ...a, n: a.n % this.unary().n }
      } else if (this.isOp('(') || (t?.t === 'id' && !findUnit(t.v) && (FUNCS[t.v] || CONST[t.v.toLowerCase()] !== undefined))) {
        const b = this.unary()
        a = { ...a, n: a.n * b.n }
      } else return a
    }
  }
  private unary(): Value {
    if (this.isOp('-')) { this.p++; const v = this.unary(); return { ...v, n: -v.n } }
    if (this.isOp('+')) { this.p++; return this.unary() }
    return this.power()
  }
  private power(): Value {
    const a = this.postfix()
    if (this.isOp('^')) { this.p++; return { ...a, n: a.n ** this.unary().n } }
    return a
  }
  private postfix(): Value {
    let v = this.atom()
    for (;;) {
      const t = this.peek()
      if (this.isOp('%')) {
        const nx = this.toks[this.p + 1]
        // 10 % 3 은 나머지, 10% 는 백분율
        if (nx && (nx.t === 'num' || (nx.t === 'op' && nx.v === '('))) { this.p++; return { ...v, n: v.n % this.unary().n } }
        this.p++
        v = { n: v.n / 100, pct: true }
      } else if (t?.t === 'id' && t.v.startsWith('원')) { this.p++; v = { ...v, won: true } }
      else if (t?.t === 'id' && !v.unit && !['의', 'of', 'to', 'mod'].includes(t.v) && !this.isInWord() && !this.vars.has(t.v)) {
        const bare = t.v.replace(/(을|를)$/, '')
        const hit = findUnit(t.v) ?? findUnit(bare)
        if (!hit) return v
        this.p++
        v = { n: v.n, unit: hit.unit, groupId: hit.group.id }
      } else return v
    }
  }
  private atom(): Value {
    const t = this.toks[this.p++]
    if (!t) throw new CalcError('식이 덜 끝났어요')
    if (t.t === 'num') return { n: t.v }
    if (t.t === 'op' && t.v === '(') { const v = this.sum(); this.eat(')'); return v }
    if (t.t === 'id') {
      const known = this.vars.get(t.v)
      if (known) return known
      const f = FUNCS[t.v] ?? FUNCS[t.v.toLowerCase()]
      if (f) {
        this.eat('(')
        const args: Value[] = [this.sum()]
        while (this.isOp(',')) { this.p++; args.push(this.sum()) }
        this.eat(')')
        const n = f(...args.map((a) => a.n))
        if (Number.isNaN(n)) throw new CalcError('계산할 수 없는 값이에요')
        return { ...args[0], n, pct: false }
      }
      const c = CONST[t.v.toLowerCase()]
      if (c !== undefined) return { n: c }
      throw new CalcError(`'${t.v}'가 뭔지 모르겠어요`)
    }
    throw new CalcError(`'${t.v}' 자리가 이상해요`)
  }
}

export function evaluate(src: string, vars = new Map<string, Value>()): Value {
  const v = new Parser(tokenize(src), vars).parse()
  if (Number.isNaN(v.n)) throw new CalcError('계산할 수 없는 값이에요')
  return v
}

export function formatValue(v: Value): string {
  if (v.pct) return fmtNum(v.n * 100) + '%'
  // 0.1+0.2 같은 이진 오차를 걷어낸다
  const n = Number(v.n.toPrecision(14))
  return fmtNum(n, 12) + (v.unit ? ' ' + v.unit.sym : v.won ? '원' : '')
}

export interface LineResult { src: string; value?: Value; text?: string; error?: string; name?: string }

export function evaluateSheet(source: string): LineResult[] {
  const vars = new Map<string, Value>()
  const block: Value[] = []
  return source.split('\n').map((raw) => {
    const src = raw.replace(/(\/\/|#).*$/, '').trim()
    if (!src) { block.length = 0; return { src: raw } }
    const total = /^(합계|총합|total)$/i.test(src)
    const average = /^(평균|average)$/i.test(src)
    try {
      let value: Value
      let name: string | undefined
      if (total || average) {
        if (!block.length) throw new CalcError('위에 더할 줄이 없어요')
        const unit = block[0].unit
        const sum = block.reduce((acc, b) => acc + (unit && b.unit && b.groupId === block[0].groupId ? convertUnit(b.n, b.unit, unit) : b.n), 0)
        value = { ...block[0], n: average ? sum / block.length : sum }
      } else {
        const m = /^([A-Za-z_가-힣][A-Za-z0-9_가-힣 ]*?)\s*[=:]\s*(.+)$/.exec(src)
        name = m?.[1].trim().replace(/\s+/g, '_')
        value = evaluate(rewriteNames(m ? m[2] : src, vars), vars)
        if (name) vars.set(name, value)
        block.push(value)
      }
      vars.set('ans', value)
      vars.set('이전', value)
      return { src: raw, value, text: formatValue(value), name }
    } catch (e) {
      // 그냥 적어 둔 글은 오류로 보지 않는다
      const plain = !/\d/.test(src) && !/[=+*/^()]/.test(src)
      return plain ? { src: raw } : { src: raw, error: (e as Error).message }
    }
  })
}

// '월 급여' 처럼 띄어 쓴 변수 이름을 하나로 묶는다
function rewriteNames(src: string, vars: Map<string, Value>) {
  let s = src
  for (const name of [...vars.keys()].filter((k) => k.includes('_')).sort((a, b) => b.length - a.length)) s = s.replaceAll(name.replace(/_/g, ' '), name)
  return s
}
