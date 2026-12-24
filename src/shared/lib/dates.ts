// 날짜 계산. 모두 '그 지역의 달력 날짜'만 다루므로 UTC 자정에 맞춰 시차 문제를 피한다.
const DAY = 86400000
export type Ymd = string // YYYY-MM-DD

export const parseYmd = (s: Ymd) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}
export const toYmd = (d: Date): Ymd => d.toISOString().slice(0, 10)
export const todayYmd = (now = new Date()): Ymd =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
export const isYmd = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && toYmd(parseYmd(s)) === s

export const addDays = (s: Ymd, n: number) => toYmd(new Date(parseYmd(s).getTime() + n * DAY))
/** 말일을 넘기면 그 달 말일로 맞춘다 (1/31 + 1개월 = 2/28) */
export function addMonths(s: Ymd, n: number): Ymd {
  const d = parseYmd(s)
  const day = d.getUTCDate()
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1))
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate()
  t.setUTCDate(Math.min(day, last))
  return toYmd(t)
}
export const diffDays = (a: Ymd, b: Ymd) => Math.round((parseYmd(b).getTime() - parseYmd(a).getTime()) / DAY)
export const weekday = (s: Ymd) => '일월화수목금토'[parseYmd(s).getUTCDay()]

export function diffYmd(a: Ymd, b: Ymd) {
  if (a > b) [a, b] = [b, a]
  let months = 0
  while (addMonths(a, months + 1) <= b) months++
  return { years: Math.floor(months / 12), months: months % 12, days: diffDays(addMonths(a, months), b) }
}

export function koreanAge(birth: Ymd, on: Ymd) {
  const [by, bm, bd] = birth.split('-').map(Number)
  const [y, m, d] = on.split('-').map(Number)
  const passed = m > bm || (m === bm && d >= bd)
  return { full: y - by - (passed ? 0 : 1), year: y - by, korean: y - by + 1 }
}
export const zodiac = (year: number) => ['원숭이', '닭', '개', '돼지', '쥐', '소', '호랑이', '토끼', '용', '뱀', '말', '양'][year % 12]
export const starSign = (s: Ymd) => {
  const md = Number(s.slice(5, 7)) * 100 + Number(s.slice(8, 10))
  const t: [number, string][] = [[119, '염소자리'], [218, '물병자리'], [320, '물고기자리'], [419, '양자리'], [520, '황소자리'], [621, '쌍둥이자리'], [722, '게자리'], [822, '사자자리'], [923, '처녀자리'], [1022, '천칭자리'], [1122, '전갈자리'], [1224, '사수자리'], [1231, '염소자리']]
  return t.find(([end]) => md <= end)![1]
}

// ── 음력(한국 역법, ICU dangi) ─────────────────────────────────
const lunarFmt = new Intl.DateTimeFormat('en-u-ca-dangi', { timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' })
export interface Lunar { year: number; month: number; day: number; leap: boolean }

export function toLunar(s: Ymd): Lunar {
  const parts = lunarFmt.formatToParts(parseYmd(s)) as { type: string; value: string }[]
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  const month = get('month')
  return { year: Number(get('relatedYear')), month: parseInt(month, 10), day: Number(get('day')), leap: /bis/i.test(month) }
}

export function fromLunar(l: Lunar): Ymd | null {
  // 음력 날짜는 같은 해 양력보다 약 20~50일 늦다. 그 근처만 훑는다.
  const start = addDays(`${l.year}-01-01`, (l.month - 1) * 29 + l.day + 12)
  for (let i = 0; i < 75; i++) {
    const s = addDays(start, i)
    const x = toLunar(s)
    if (x.year === l.year && x.month === l.month && x.day === l.day && x.leap === l.leap) return s
  }
  return null
}

// ── 공휴일 ──────────────────────────────────────────────────
/** 관공서 공휴일 규정에 따른 공휴일과 대체공휴일. 선거일·임시공휴일은 들어 있지 않다. */
export function koreanHolidays(year: number): Map<Ymd, string> {
  const map = new Map<Ymd, string>()
  const put = (d: Ymd, name: string) => map.set(d, map.has(d) ? `${map.get(d)} · ${name}` : name)
  const L = (m: number, d: number) => fromLunar({ year, month: m, day: d, leap: false })!
  const sundayOnly: [Ymd[], string][] = []
  const weekend: [Ymd, string][] = []

  put(`${year}-01-01`, '신정')
  const seol = L(1, 1)
  const chuseok = L(8, 15)
  const seolDays = [addDays(seol, -1), seol, addDays(seol, 1)]
  const chuDays = [addDays(chuseok, -1), chuseok, addDays(chuseok, 1)]
  const single: [Ymd, string, number][] = [
    [`${year}-03-01`, '삼일절', 2021], [`${year}-05-05`, '어린이날', 2014], [L(4, 8), '부처님오신날', 2023], [`${year}-08-15`, '광복절', 2021],
    [`${year}-10-03`, '개천절', 2021], [`${year}-10-09`, '한글날', 2021], [`${year}-12-25`, '성탄절', 2023],
  ]
  if (year >= 2026) {
    single.push([`${year}-07-17`, '제헌절', 2026])
    single.push([`${year}-05-01`, '노동절', 2026])
  }
  seolDays.forEach((d, i) => put(d, i === 1 ? '설날' : '설날 연휴'))
  chuDays.forEach((d, i) => put(d, i === 1 ? '추석' : '추석 연휴'))
  put(`${year}-06-06`, '현충일')
  for (const [d, name, since] of single) {
    put(d, name)
    if (year >= since) weekend.push([d, name])
  }
  if (year >= 2014) sundayOnly.push([seolDays, '설날'], [chuDays, '추석'])

  const nextFree = (from: Ymd) => {
    let d = from
    while (map.has(d) || '토일'.includes(weekday(d))) d = addDays(d, 1)
    return d
  }
  const clash = (d: Ymd) => (map.get(d) ?? '').includes('·')
  for (const [days, name] of sundayOnly)
    if (days.some((d) => weekday(d) === '일' || clash(d))) put(nextFree(addDays(days[2], 1)), `대체공휴일(${name})`)
  for (const [d, name] of weekend)
    if ('토일'.includes(weekday(d)) || (clash(d) && !seolDays.includes(d) && !chuDays.includes(d) && !map.get(d)!.startsWith(name))) put(nextFree(d), `대체공휴일(${name})`)
  return new Map([...map].sort(([a], [b]) => (a < b ? -1 : 1)))
}

const cache = new Map<number, Map<Ymd, string>>()
export const holidayName = (d: Ymd) => {
  const y = Number(d.slice(0, 4))
  if (!cache.has(y)) cache.set(y, koreanHolidays(y))
  return cache.get(y)!.get(d)
}
export const isWorkday = (d: Ymd) => !'토일'.includes(weekday(d)) && !holidayName(d)

/** a 다음 날부터 b까지의 근무일 수(b 포함) */
export function countWorkdays(a: Ymd, b: Ymd, includeStart = false) {
  if (a > b) [a, b] = [b, a]
  let n = 0
  for (let d = includeStart ? a : addDays(a, 1); d <= b; d = addDays(d, 1)) if (isWorkday(d)) n++
  return n
}
export function addWorkdays(a: Ymd, n: number): Ymd {
  let d = a
  const step = Math.sign(n)
  for (let left = Math.abs(n); left > 0; ) {
    d = addDays(d, step)
    if (isWorkday(d)) left--
  }
  return d
}
export const ddayLabel = (target: Ymd, today: Ymd) => {
  const n = diffDays(today, target)
  return n === 0 ? 'D-DAY' : n > 0 ? `D-${n}` : `D+${-n}`
}
