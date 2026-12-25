// JSON·CSV 변환
export function parseCsv(text: string, sep = guessSep(text)): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const s = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n')
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') { cell += '"'; i++ } else quoted = false
      } else cell += c
    } else if (c === '"' && !cell) quoted = true
    else if (c === sep) { row.push(cell); cell = '' }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = '' }
    else cell += c
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows
}
export function guessSep(text: string) {
  const line = text.split('\n', 1)[0] ?? ''
  return ['\t', ';', '|', ','].reduce((best, c) => (line.split(c).length > line.split(best).length ? c : best), ',')
}
export function csvToJson(text: string): Record<string, unknown>[] {
  const [head = [], ...rows] = parseCsv(text)
  return rows.filter((r) => r.some((c) => c !== '')).map((r) => Object.fromEntries(head.map((h, i) => [h || `열${i + 1}`, coerce(r[i] ?? '')])))
}
// 010..., 00123 처럼 0으로 시작하는 값은 숫자로 바꾸지 않는다
const coerce = (v: string) => (v === 'true' ? true : v === 'false' ? false : /^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(v) ? Number(v) : v)

export function jsonToCsv(data: unknown, sep = ','): string {
  const rows = (Array.isArray(data) ? data : [data]).map((r) => (r && typeof r === 'object' && !Array.isArray(r) ? flatten(r as Record<string, unknown>) : { 값: r }))
  const head = [...new Set(rows.flatMap((r) => Object.keys(r)))]
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)
    return /["\n\r]/.test(s) || s.includes(sep) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [head, ...rows.map((r) => head.map((h) => (r as Record<string, unknown>)[h]))].map((r) => r.map(esc).join(sep)).join('\n')
}
function flatten(o: Record<string, unknown>, prefix = ''): Record<string, unknown> {
  return Object.entries(o).reduce<Record<string, unknown>>((acc, [k, v]) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) Object.assign(acc, flatten(v as Record<string, unknown>, `${prefix}${k}.`))
    else acc[prefix + k] = v
    return acc
  }, {})
}

export function jsonToTs(data: unknown, root = 'Root'): string {
  const out: string[] = []
  const used = new Set<string>()
  const pascal = (s: string) => s.replace(/(^|[^A-Za-z0-9가-힣]+)([A-Za-z0-9가-힣])/g, (_, __, c: string) => c.toUpperCase()) || 'Item'
  const nameFor = (s: string) => { let n = pascal(s); for (let i = 2; used.has(n); i++) n = pascal(s) + i; used.add(n); return n }
  const typeOf = (v: unknown, hint: string): string => {
    if (v === null) return 'null'
    if (Array.isArray(v)) {
      const objs = v.filter((x) => x && typeof x === 'object' && !Array.isArray(x)) as Record<string, unknown>[]
      const rest = v.filter((x) => !objs.includes(x as Record<string, unknown>)).map((x) => typeOf(x, hint))
      const types = [...new Set([...(objs.length ? [iface(objs, hint.replace(/s$/, ''))] : []), ...rest])]
      return types.length === 0 ? 'unknown[]' : types.length === 1 ? `${types[0]}[]` : `(${types.join(' | ')})[]`
    }
    if (typeof v === 'object') return iface([v as Record<string, unknown>], hint)
    return typeof v
  }
  const iface = (objs: Record<string, unknown>[], hint: string): string => {
    const name = nameFor(hint)
    const at = out.push('') - 1
    const keys = [...new Set(objs.flatMap((o) => Object.keys(o)))]
    const lines = keys.map((k) => {
      const have = objs.filter((o) => k in o)
      const kids = have.map((o) => o[k])
      const plain = kids.filter((x) => x && typeof x === 'object' && !Array.isArray(x)) as Record<string, unknown>[]
      const types = new Set(kids.filter((x) => !plain.includes(x as Record<string, unknown>)).map((x) => typeOf(x, k)))
      if (plain.length) types.add(iface(plain, k))
      return `  ${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}${have.length < objs.length ? '?' : ''}: ${[...types].join(' | ')}`
    })
    out[at] = `export interface ${name} {\n${lines.join('\n')}\n}`
    return name
  }
  const t = typeOf(data, root)
  return (t === root ? '' : `export type ${root}${used.has(root) ? 'Data' : ''} = ${t}\n\n`) + out.join('\n\n')
}

/** 엄격한 JSON으로 읽다가 처음 막히는 자리. 멀쩡하면 -1. (엔진의 오류 글에는 자리가 없을 때가 있다) */
export function jsonErrorAt(text: string): number {
  const TOKEN = /\s*(?:([{}[\],:])|("(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*")|(-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?(?![\w.])|(?:true|false|null)(?!\w)))/y
  const stack: string[] = []
  // v 값, V 값 또는 닫기, k 이름 또는 닫기, K 이름, c 쌍점, n 쉼표 또는 닫기, e 끝
  let want = 'v'
  for (let at = 0; ;) {
    TOKEN.lastIndex = at
    const m = TOKEN.exec(text)
    const start = m ? at + m[0].search(/\S/) : at + /^\s*/.exec(text.slice(at))![0].length
    if (!m) return start >= text.length && want === 'e' ? -1 : Math.min(start, text.length)
    at = TOKEN.lastIndex
    const [, sign, str, lit] = m
    const after = () => (stack.length ? 'n' : 'e')
    if ((want === 'v' || want === 'V') && (str || lit)) want = after()
    else if ((want === 'v' || want === 'V') && (sign === '{' || sign === '[')) { stack.push(sign); want = sign === '{' ? 'k' : 'V' }
    else if ((want === 'k' || want === 'K') && str) want = 'c'
    else if (want === 'c' && sign === ':') want = 'v'
    else if (want === 'n' && sign === ',') want = stack.at(-1) === '{' ? 'K' : 'v'
    else if ((sign === '}' && 'kn'.includes(want) && stack.at(-1) === '{') || (sign === ']' && 'Vn'.includes(want) && stack.at(-1) === '[')) { stack.pop(); want = after() }
    else return start
  }
}
/** JSON 오류 위치를 줄·칸으로 */
export function jsonError(text: string, e: Error) {
  const at = jsonErrorAt(text)
  if (at < 0) return { message: e.message }
  if (at >= text.length) return { message: '닫는 괄호나 따옴표가 빠졌어요' }
  const before = text.slice(0, at).split('\n')
  const ch = text[at]
  return { line: before.length, col: before.at(-1)!.length + 1, message: `${before.length}번째 줄 ${before.at(-1)!.length + 1}번째 칸${ch ? `의 '${ch}'` : ''} 근처가 잘못됐어요` }
}
/** 주석·끝 쉼표·작은따옴표를 봐주고 읽기 */
export function looseJson(text: string): unknown {
  try { return JSON.parse(text) } catch (first) {
    const fixed = text
      .replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_, s: string) => s ?? '')
      .replace(/("(?:\\.|[^"\\])*")|'((?:\\.|[^'\\])*)'/g, (_, d: string, s: string) => d ?? JSON.stringify(s))
      .replace(/("(?:\\.|[^"\\])*")|([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, (_, s: string, pre: string, k: string) => s ?? `${pre}"${k}":`)
      .replace(/("(?:\\.|[^"\\])*")|,(\s*[}\]])/g, (_, s: string, end: string) => s ?? end)
    try { return JSON.parse(fixed) } catch { throw first }
  }
}
