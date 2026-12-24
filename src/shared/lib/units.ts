export interface Unit { id: string; name: string; sym: string; k: number; offset?: number; alias?: string[] }
export interface UnitGroup { id: string; name: string; units: Unit[] }

const u = (id: string, name: string, sym: string, k: number, ...alias: string[]): Unit => ({ id, name, sym, k, alias })

// 기준 단위로 바꾸는 계수. 온도만 offset을 쓴다.
export const UNIT_GROUPS: UnitGroup[] = [
  { id: 'length', name: '길이', units: [
    u('mm', '밀리미터', 'mm', 0.001, '밀리'), u('cm', '센티미터', 'cm', 0.01, '센치', '센티'), u('m', '미터', 'm', 1), u('km', '킬로미터', 'km', 1000, '킬로'),
    u('in', '인치', 'in', 0.0254, 'inch'), u('ft', '피트', 'ft', 0.3048), u('yd', '야드', 'yd', 0.9144), u('mi', '마일', 'mi', 1609.344),
    u('nmi', '해리', 'nmi', 1852), u('ja', '자(척)', '자', 10 / 33, '척'), u('ri', '리', '리', 392.727272727), u('um', '마이크로미터', 'µm', 1e-6, 'um'),
  ] },
  { id: 'area', name: '넓이', units: [
    u('m2', '제곱미터', '㎡', 1, 'm2', 'm²', '제곱미터', '헤베'), u('pyeong', '평', '평', 400 / 121), u('km2', '제곱킬로미터', 'km²', 1e6, 'km2'),
    u('cm2', '제곱센티미터', 'cm²', 1e-4, 'cm2'), u('ha', '헥타르', 'ha', 10000), u('a', '아르', 'a', 100), u('acre', '에이커', 'ac', 4046.8564224, 'acre'),
    u('ft2', '제곱피트', 'ft²', 0.09290304, 'ft2', 'sqft'), u('majigi', '마지기(논 200평)', '마지기', 80000 / 121), u('jeong', '정보(3000평)', '정보', 1200000 / 121),
  ] },
  { id: 'weight', name: '무게', units: [
    u('mg', '밀리그램', 'mg', 1e-6), u('g', '그램', 'g', 0.001, '그람'), u('kg', '킬로그램', 'kg', 1, '키로'), u('t', '톤', 't', 1000, 'ton'),
    u('lb', '파운드', 'lb', 0.45359237, 'lbs'), u('oz', '온스', 'oz', 0.028349523125), u('don', '돈', '돈', 0.00375), u('nyang', '냥', '냥', 0.0375),
    u('geun', '근(고기 600g)', '근', 0.6), u('geunv', '근(채소 400g)', '채소근', 0.4), u('gwan', '관', '관', 3.75), u('ct', '캐럿', 'ct', 0.0002, '캐럿'),
  ] },
  { id: 'volume', name: '부피', units: [
    u('ml', '밀리리터', 'mL', 0.001, 'cc', '미리'), u('l', '리터', 'L', 1), u('m3', '세제곱미터', 'm³', 1000, 'm3', '루베'), u('tsp', '작은술(5mL)', 'tsp', 0.005, '작은술', '티스푼'),
    u('tbsp', '큰술(15mL)', 'tbsp', 0.015, '큰술', '테이블스푼'), u('cup', '컵(한국 200mL)', '컵', 0.2), u('cupus', '컵(미국)', 'cup', 0.2365882365),
    u('floz', '액량 온스(미국)', 'fl oz', 0.0295735295625, 'floz'), u('gal', '갤런(미국)', 'gal', 3.785411784, '갤런'), u('hop', '홉', '홉', 0.18039), u('doe', '되', '되', 1.8039), u('mal', '말', '말', 18.039),
  ] },
  { id: 'temp', name: '온도', units: [
    { id: 'c', name: '섭씨', sym: '°C', k: 1, offset: 0, alias: ['c', '도', '℃'] }, { id: 'f', name: '화씨', sym: '°F', k: 5 / 9, offset: -160 / 9, alias: ['f', '℉'] },
    { id: 'k', name: '켈빈', sym: 'K', k: 1, offset: -273.15, alias: ['k'] },
  ] },
  { id: 'data', name: '데이터', units: [
    u('b', '바이트', 'B', 1, 'byte', 'bytes'), u('kb', '킬로바이트', 'KB', 1024), u('mb', '메가바이트', 'MB', 1024 ** 2, '메가'), u('gb', '기가바이트', 'GB', 1024 ** 3, '기가'),
    u('tb', '테라바이트', 'TB', 1024 ** 4, '테라'), u('pb', '페타바이트', 'PB', 1024 ** 5), u('bit', '비트', 'bit', 1 / 8), u('mbit', '메가비트', 'Mbit', 125000), u('gbit', '기가비트', 'Gbit', 1.25e8),
  ] },
  { id: 'speed', name: '속도', units: [
    u('mps', '미터/초', 'm/s', 1), u('kph', '킬로미터/시', 'km/h', 1 / 3.6, 'kmh', 'kph'), u('mph', '마일/시', 'mph', 0.44704), u('kn', '노트', 'kn', 1852 / 3600, '노트'), u('mach', '마하(해수면 15°C)', 'Mach', 340.29),
  ] },
  { id: 'time', name: '시간', units: [
    u('ms', '밀리초', 'ms', 0.001), u('s', '초', '초', 1, 'sec', 's'), u('min', '분', '분', 60, 'min'), u('h', '시간', '시간', 3600, 'h', 'hr'), u('d', '일', '일', 86400, 'day', 'days'),
    u('wk', '주', '주', 604800, 'week'), u('mo', '개월(30.44일)', '개월', 2629746), u('yr', '년(365.24일)', '년', 31556952, 'year'),
  ] },
  { id: 'pressure', name: '압력', units: [
    u('pa', '파스칼', 'Pa', 1), u('kpa', '킬로파스칼', 'kPa', 1000), u('mpa', '메가파스칼', 'MPa', 1e6), u('bar', '바', 'bar', 1e5), u('psi', '프사이', 'psi', 6894.757293168), u('atm', '기압', 'atm', 101325, '기압'), u('mmhg', '수은주밀리미터', 'mmHg', 133.322387415),
  ] },
  { id: 'energy', name: '에너지', units: [
    u('j', '줄', 'J', 1), u('kj', '킬로줄', 'kJ', 1000), u('cal', '칼로리', 'cal', 4.184), u('kcal', '킬로칼로리', 'kcal', 4184, '칼로리'), u('wh', '와트시', 'Wh', 3600), u('kwh', '킬로와트시', 'kWh', 3.6e6), u('btu', 'BTU', 'BTU', 1055.05585262),
  ] },
  { id: 'fuel', name: '연비', units: [u('kmpl', '킬로미터/리터', 'km/L', 1), u('mpg', '마일/갤런(미국)', 'mpg', 1.609344 / 3.785411784)] },
]

const toBase = (v: number, x: Unit) => v * x.k + (x.offset ?? 0)
const fromBase = (v: number, x: Unit) => (v - (x.offset ?? 0)) / x.k
export const convertUnit = (v: number, from: Unit, to: Unit) => fromBase(toBase(v, from), to)

export function findUnit(token: string): { group: UnitGroup; unit: Unit } | null {
  const t = token.trim()
  const names = (x: Unit) => [x.sym, x.id, x.name, x.name.replace(/\(.*\)/, ''), ...(x.alias ?? [])]
  for (const exact of [true, false])
    for (const group of UNIT_GROUPS)
      for (const unit of group.units)
        if (names(unit).some((n) => (exact ? n === t : n.toLowerCase() === t.toLowerCase()))) return { group, unit }
  return null
}

/** 유효숫자를 살려 보기 좋게 */
export function fmtNum(v: number, digits = 8): string {
  if (!Number.isFinite(v)) return '∞'
  if (v === 0) return '0'
  const abs = Math.abs(v)
  if (abs >= 1e15 || abs < 1e-7) return v.toExponential(6).replace(/\.?0+e/, 'e')
  const r = Number(v.toPrecision(Math.max(digits, Math.ceil(Math.log10(abs)) + 2)))
  return r.toLocaleString('ko-KR', { maximumFractionDigits: 10 })
}
