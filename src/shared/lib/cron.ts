const RANGE: [number, number][] = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 7]]
const NAMES = ['분', '시', '일', '월', '요일']
const MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
const DOW = 'sun mon tue wed thu fri sat'.split(' ')
const MACRO: Record<string, string> = { '@yearly': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@hourly': '0 * * * *' }

export interface Cron { sets: Set<number>[]; star: boolean[]; fields: string[] }

export function parseCron(expr: string): Cron {
  const fields = (MACRO[expr.trim().toLowerCase()] ?? expr.trim()).split(/\s+/)
  if (fields.length !== 5) throw new Error(`칸이 5개여야 해요 (지금 ${expr.trim() ? fields.length : 0}개)`)
  const sets = fields.map((f, i) => {
    const [lo, hi] = RANGE[i]
    const set = new Set<number>()
    const toNum = (s: string) => {
      const k = s.toLowerCase()
      const n = i === 3 && MON.includes(k) ? MON.indexOf(k) + 1 : i === 4 && DOW.includes(k) ? DOW.indexOf(k) : /^\d+$/.test(s) ? Number(s) : NaN
      if (Number.isNaN(n) || n < lo || n > hi) throw new Error(`${NAMES[i]} 칸의 '${s}'는 ${lo}~${hi} 사이여야 해요`)
      return n
    }
    for (const part of f.split(',')) {
      const [range, stepRaw] = part.split('/')
      const step = stepRaw === undefined ? 1 : Number(stepRaw)
      if (!Number.isInteger(step) || step < 1) throw new Error(`${NAMES[i]} 칸의 간격 '/${stepRaw}'이 이상해요`)
      let a = lo
      let b = i === 4 ? 6 : hi
      if (range !== '*') {
        const m = range.split('-')
        a = toNum(m[0])
        b = m[1] !== undefined ? toNum(m[1]) : stepRaw !== undefined ? b : a
        if (b < a) throw new Error(`${NAMES[i]} 칸의 범위 '${range}'가 거꾸로예요`)
      }
      for (let n = a; n <= b; n += step) set.add(i === 4 ? n % 7 : n)
    }
    return set
  })
  return { sets, star: fields.map((f) => f.startsWith('*')), fields }
}

export function nextRuns(cron: Cron, from: Date, count: number): Date[] {
  const [mi, ho, da, mo, dw] = cron.sets
  const out: Date[] = []
  const d = new Date(from)
  d.setSeconds(0, 0)
  d.setMinutes(d.getMinutes() + 1)
  const limit = from.getTime() + 366 * 5 * 86400000
  while (out.length < count && d.getTime() < limit) {
    const dayOk = cron.star[2] || cron.star[4] ? da.has(d.getDate()) && dw.has(d.getDay()) : da.has(d.getDate()) || dw.has(d.getDay())
    if (!mo.has(d.getMonth() + 1)) { d.setMonth(d.getMonth() + 1, 1); d.setHours(0, 0); continue }
    if (!dayOk) { d.setDate(d.getDate() + 1); d.setHours(0, 0); continue }
    if (!ho.has(d.getHours())) { d.setHours(d.getHours() + 1, 0); continue }
    if (!mi.has(d.getMinutes())) { d.setMinutes(d.getMinutes() + 1); continue }
    out.push(new Date(d))
    d.setMinutes(d.getMinutes() + 1)
  }
  return out
}

export function describeCron(c: Cron): string {
  const [mi, ho, da, mo, dw] = c.fields
  const list = (s: Set<number>) => [...s].sort((a, b) => a - b)
  const every = (f: string) => /^\*\/(\d+)$/.exec(f)?.[1]
  const days = list(c.sets[4])
  const dowText = dw === '*' ? '' : days.join() === '1,2,3,4,5' ? '평일' : days.join() === '0,6' ? '주말' : `매주 ${days.map((d) => '일월화수목금토'[d]).join('·')}요일`
  const domText = da === '*' ? '' : every(da) ? `${every(da)}일마다` : `매월 ${list(c.sets[2]).join('·')}일`
  const monText = mo === '*' ? '' : every(mo) ? `${every(mo)}개월마다` : `${list(c.sets[3]).join('·')}월`
  const dayText = [dowText, domText].filter(Boolean).join(' 또는 ') || (ho === '*' || every(ho) ? '' : '매일')
  let time: string
  const hours = list(c.sets[1])
  const mins = list(c.sets[0])
  if (mi === '*') time = ho === '*' ? '1분마다' : `${hours.join('·')}시에 1분마다`
  else if (every(mi)) time = ho === '*' ? `${every(mi)}분마다` : `${hoursText(hours)} ${every(mi)}분마다`
  else if (ho === '*') time = `매시 ${mins.join('·')}분`
  else if (every(ho)) time = `${every(ho)}시간마다 ${mins.join('·')}분`
  else if (hours.length * mins.length <= 4) time = hours.flatMap((h) => mins.map((m) => `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시${m ? ` ${m}분` : ''}`)).join(', ')
  else time = `${hoursText(hours)} 매시 ${mins.join('·')}분`
  return [monText, dayText, time].filter(Boolean).join(' ') + (/마다$/.test(time) ? '' : '에')
}
const hoursText = (h: number[]) => (h.length > 2 && h.at(-1)! - h[0] === h.length - 1 ? `${h[0]}~${h.at(-1)}시 사이` : `${h.join('·')}시에`)
