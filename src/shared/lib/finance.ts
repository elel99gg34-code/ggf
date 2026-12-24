// 급여·대출·저축 계산. 세액은 근로소득 간이세액표의 산식을 그대로 옮긴 추정치다.

export interface PayRates {
  /** 근로자 부담률(%) */
  pension: number; health: number; care: number; employ: number
  pensionMax: number; pensionMin: number
}
export const PAY_RATES: Record<string, { rates: PayRates; note: string }> = {
  '2026': {
    rates: { pension: 4.75, health: 3.595, care: 13.14, employ: 0.9, pensionMax: 6_590_000, pensionMin: 410_000 },
    note: '국민연금 상·하한은 2026년 7월 이후 기준이에요.',
  },
  '2027': {
    rates: { pension: 5, health: 3.595, care: 13.9, employ: 1, pensionMax: 6_590_000, pensionMin: 410_000 },
    note: '고용보험 1.0%는 입법예고안이라 바뀔 수 있어요. 국민연금 상·하한은 2027년 6월까지 기준이에요.',
  },
}
export const MIN_WAGE: Record<string, number> = { '2026': 10_320, '2027': 10_700 }

const floor10 = (n: number) => Math.floor(n / 10) * 10

const BRACKETS: [limit: number, rate: number, minus: number][] = [
  [14e6, 0.06, 0], [50e6, 0.15, 1.26e6], [88e6, 0.24, 5.76e6], [150e6, 0.35, 15.44e6], [300e6, 0.38, 19.94e6], [500e6, 0.4, 25.94e6], [1e9, 0.42, 35.94e6], [Infinity, 0.45, 65.94e6],
]
export const incomeTax = (base: number) => {
  if (base <= 0) return 0
  const [, rate, minus] = BRACKETS.find(([limit]) => base <= limit)!
  return base * rate - minus
}

/** 월 급여(비과세 제외)에 대한 간이세액. family는 본인 포함 공제 대상 가족 수 */
export function withholding(monthly: number, family = 1, children = 0, pensionRate = 4.75, pensionMax = 6_590_000): number {
  if (monthly <= 0) return 0
  if (monthly > 10e6) {
    const base = tableTax(10e6 * 12, family, pensionRate, pensionMax)
    const steps: [number, number, number][] = [
      [87e6, 31_034_600, 0.45], [45e6, 13_394_600, 0.42], [30e6, 7_394_600, 0.4], [28e6, 6_610_600, 0.98 * 0.4], [14e6, 1_397_000, 0.98 * 0.38], [10e6, 25_000, 0.98 * 0.35],
    ]
    const [from, add, rate] = steps.find(([f]) => monthly > f)!
    return Math.max(0, floor10(base + add + (monthly - from) * rate - childCredit(children)))
  }
  const step = monthly < 1.5e6 ? 5000 : monthly < 3e6 ? 10_000 : 20_000
  const mid = monthly >= 10e6 ? monthly : Math.floor(monthly / step) * step + step / 2
  return Math.max(0, floor10(tableTax(mid * 12, family, pensionRate, pensionMax) - childCredit(children)))
}
const childCredit = (n: number) => (n <= 0 ? 0 : n === 1 ? 20_830 : 45_830 + (n - 2) * 33_330)

function tableTax(gross: number, family: number, pensionRate: number, pensionMax: number): number {
  const earned =
    gross <= 5e6 ? gross * 0.7 : gross <= 15e6 ? 3.5e6 + (gross - 5e6) * 0.4 : gross <= 45e6 ? 7.5e6 + (gross - 15e6) * 0.15 : gross <= 100e6 ? 12e6 + (gross - 45e6) * 0.05 : 14.75e6 + (gross - 100e6) * 0.02
  const pension = (Math.min(gross / 12, pensionMax) * pensionRate * 12) / 100
  const over = Math.max(0, gross - 30e6) * 0.05
  const tier = gross <= 30e6 ? 0 : gross <= 45e6 ? 1 : gross <= 70e6 ? 2 : 3
  const table = family <= 1 ? [3.1e6, 0.04, 0.015, 0.005] : family === 2 ? [3.6e6, 0.04, 0.02, 0.01] : [5e6, 0.07, 0.05, 0.03]
  let special = table[0] + gross * (tier <= 1 ? table[1] : tier === 2 ? table[2] : table[3]) - (tier === 1 ? over : 0)
  if (family >= 3) special += Math.max(0, gross - 40e6) * 0.04
  const base = gross - earned - 1.5e6 * Math.max(1, family) - pension - special
  const tax = incomeTax(base)
  let credit = tax <= 500_000 ? tax * 0.55 : 275_000 + (tax - 500_000) * 0.3
  const cap = gross <= 33e6 ? 740_000 : gross <= 70e6 ? Math.max(660_000, 740_000 - (gross - 33e6) * 0.008) : gross <= 120e6 ? Math.max(500_000, 660_000 - (gross - 70e6) * 0.5) : Math.max(200_000, 500_000 - (gross - 120e6) * 0.5)
  credit = Math.min(credit, cap)
  return Math.max(0, tax - credit) / 12
}

export interface PayInput { monthly: number; taxFree: number; family: number; children: number; rates: PayRates }
export function takeHome({ monthly, taxFree, family, children, rates }: PayInput) {
  const taxable = Math.max(0, monthly - taxFree)
  const pensionBase = taxable ? Math.min(Math.max(Math.floor(taxable / 1000) * 1000, rates.pensionMin), rates.pensionMax) : 0
  const pension = floor10((pensionBase * rates.pension) / 100)
  const health = floor10((taxable * rates.health) / 100)
  const care = floor10((health * rates.care) / 100)
  const employ = floor10((taxable * rates.employ) / 100)
  const tax = withholding(taxable, family, children, rates.pension, rates.pensionMax)
  const localTax = floor10(tax * 0.1)
  const deduct = pension + health + care + employ + tax + localTax
  return { pension, health, care, employ, tax, localTax, deduct, net: monthly - deduct }
}

/** 주휴수당 포함 월급. 주 15시간 미만이면 주휴가 없다. */
export function hourlyPay(wage: number, hoursPerWeek: number) {
  const holiday = hoursPerWeek >= 15 ? Math.min(hoursPerWeek, 40) / 5 : 0
  const weekly = wage * hoursPerWeek
  const holidayPay = wage * holiday
  const monthHours = Math.round(((hoursPerWeek + holiday) * 365) / 7 / 12)
  return { weekly, holidayPay, monthHours, monthly: monthHours * wage }
}

export type LoanKind = 'annuity' | 'principal' | 'bullet'
export interface LoanRow { n: number; pay: number; principal: number; interest: number; left: number }
export function loan(amount: number, yearRate: number, months: number, kind: LoanKind, grace = 0): { rows: LoanRow[]; interest: number; total: number } {
  const r = yearRate / 1200
  const rows: LoanRow[] = []
  let left = amount
  const term = Math.max(1, months - grace)
  const fixed = r ? (amount * r * (1 + r) ** term) / ((1 + r) ** term - 1) : amount / term
  for (let n = 1; n <= months; n++) {
    const interest = left * r
    let principal = 0
    if (n > grace) principal = kind === 'annuity' ? fixed - interest : kind === 'principal' ? amount / term : n === months ? left : 0
    if (n === months) principal = left
    left = Math.max(0, left - principal)
    rows.push({ n, pay: principal + interest, principal, interest, left })
  }
  const interest = rows.reduce((s, x) => s + x.interest, 0)
  return { rows, interest, total: amount + interest }
}

export const TAX_KIND = { normal: 0.154, low: 0.095, free: 0 } as const
export function deposit(amount: number, yearRate: number, months: number, compound: boolean, tax: number) {
  const r = yearRate / 1200
  const interest = compound ? amount * ((1 + r) ** months - 1) : amount * r * months
  return settle(amount, interest, tax)
}
export function savings(perMonth: number, yearRate: number, months: number, compound: boolean, tax: number) {
  const r = yearRate / 1200
  let interest = 0
  for (let k = months; k >= 1; k--) interest += compound ? perMonth * ((1 + r) ** k - 1) : perMonth * r * k
  return settle(perMonth * months, interest, tax)
}
const settle = (principal: number, interest: number, tax: number) => ({ principal, interest, tax: interest * tax, total: principal + interest * (1 - tax) })

/** 퇴직금: 1일 평균임금 × 30일 × (재직일수 ÷ 365) */
export function severance(last3Months: number, days3: number, yearBonus: number, workedDays: number) {
  const daily = (last3Months + (yearBonus * 3) / 12) / days3
  return { daily, amount: workedDays >= 365 ? (daily * 30 * workedDays) / 365 : 0 }
}
export const vat = {
  fromSupply: (s: number) => ({ supply: s, vat: Math.round(s * 0.1), total: s + Math.round(s * 0.1) }),
  fromTotal: (t: number) => { const supply = Math.round(t / 1.1); return { supply, vat: t - supply, total: t } },
}
