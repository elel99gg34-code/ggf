import { useMemo, useState, type ReactNode } from 'react'
import { addMonths, diffDays, todayYmd } from '@shared/lib/dates'
import { deposit, hourlyPay, loan, MIN_WAGE, PAY_RATES, savings, severance, takeHome, TAX_KIND, vat, type LoanKind, type PayRates } from '@shared/lib/finance'
import { num } from '@shared/lib/format'
import { manUnit } from '@shared/lib/hangul'
import { Bench, Button, cx, Field, Group, Input, Num, Panel, Seg, Select, Stat, Tick } from '../../kit'
import { useSaved } from '../../lib/hooks'

const won = (n: number) => `${num(Math.round(n))}원`
const Won = ({ v }: { v: number }) => <>{won(v)}{v >= 10000 && <small className="man">{manUnit(v)}원</small>}</>
const Rows = ({ rows, total }: { rows: [ReactNode, number, ReactNode?][]; total?: [ReactNode, number] }) => <table className="money"><tbody>{rows.map(([k, v, s], i) => <tr key={i}><td>{k}{s && <small>{s}</small>}</td><td className="r">{won(v)}</td></tr>)}</tbody>{total && <tfoot><tr><td>{total[0]}</td><td className="r">{won(total[1])}</td></tr></tfoot>}</table>

const YEAR = new Date().getFullYear() >= 2027 ? '2027' : '2026'
const RATE_NAMES: [keyof PayRates, string, string][] = [['pension', '국민연금', '%'], ['health', '건강보험', '%'], ['care', '장기요양(건강보험료의)', '%'], ['employ', '고용보험', '%'], ['pensionMax', '국민연금 상한 월소득', '원'], ['pensionMin', '국민연금 하한 월소득', '원']]
function Salary() {
  const [o, setO] = useSaved('money.pay', { by: 'year' as 'year' | 'month', amount: 40_000_000, taxFree: 200_000, family: 1, children: 0, year: YEAR, custom: {} as Record<string, PayRates> })
  const [open, setOpen] = useState(false)
  const base = PAY_RATES[o.year] ?? PAY_RATES[YEAR]
  const rates = o.custom[o.year] ?? base.rates
  const monthly = o.by === 'year' ? o.amount / 12 : o.amount
  const r = useMemo(() => takeHome({ monthly, taxFree: o.taxFree, family: o.family, children: o.children, rates }), [monthly, o.taxFree, o.family, o.children, rates])
  const setRate = (k: keyof PayRates, v: number) => setO({ ...o, custom: { ...o.custom, [o.year]: { ...rates, [k]: v } } })
  return (
    <Bench side={<>
      <Group label={<Seg label="기준" value={o.by} onChange={(by) => setO({ ...o, by, amount: Math.round(by === 'year' ? o.amount * 12 : o.amount / 12) })} options={[{ value: 'year', label: '연봉' }, { value: 'month', label: '월급' }]} />} hint={`${manUnit(o.amount)}원`}><Num autoFocus aria-label={o.by === 'year' ? '연봉' : '월급'} value={o.amount} min={0} step={o.by === 'year' ? 1_000_000 : 100_000} unit="원" onChange={(amount) => setO({ ...o, amount })} /></Group>
      <Field label="비과세(식대 등, 한 달)"><Num value={o.taxFree} min={0} step={10000} unit="원" onChange={(taxFree) => setO({ ...o, taxFree })} /></Field>
      <div className="cols2"><Field label="부양가족(본인 포함)"><Num buttons value={o.family} min={1} max={11} onChange={(family) => setO({ ...o, family })} /></Field><Field label="8~20세 자녀"><Num buttons value={o.children} min={0} max={10} onChange={(children) => setO({ ...o, children })} /></Field></div>
      <Group label="보험료율" action={<button type="button" className="chip" onClick={() => setOpen(!open)}>{open ? '접기' : '고치기'}</button>} hint={base.note}><Seg wide label="연도" value={o.year} onChange={(year) => setO({ ...o, year })} options={Object.keys(PAY_RATES).map((y) => ({ value: y, label: `${y}년${o.custom[y] ? '*' : ''}` }))} /></Group>
      {open && <div className="stack tight">{RATE_NAMES.map(([k, n, u]) => <Field key={k} inline label={n}><Num className="w-num" value={rates[k]} min={0} step={u === '%' ? 0.01 : 10000} unit={u} onChange={(v) => setRate(k, v)} /></Field>)}{o.custom[o.year] && <Button small onClick={() => { const { [o.year]: _, ...rest } = o.custom; setO({ ...o, custom: rest }) }}>처음 값으로</Button>}</div>}
    </>}>
      <Panel><div className="stats"><Stat big label="한 달 실수령액" value={<Won v={r.net} />} /><Stat label="일 년이면" value={<Won v={r.net * 12} />} /></div></Panel>
      <Panel title="한 달에 빠지는 돈" flush><Rows rows={[['국민연금', r.pension, `${rates.pension}%`], ['건강보험', r.health, `${rates.health}%`], ['장기요양보험', r.care, `건강보험료의 ${rates.care}%`], ['고용보험', r.employ, `${rates.employ}%`], ['소득세', r.tax, '간이세액 100%'], ['지방소득세', r.localTax, '소득세의 10%']]} total={['모두', r.deduct]} /></Panel>
      <p className="muted small">근로소득 간이세액표 산식으로 셈한 추정치예요. 회사의 비과세 항목과 연말정산에 따라 실제와 조금 다를 수 있어요.</p>
    </Bench>
  )
}
function Hourly() {
  const [o, setO] = useSaved('money.hour', { wage: MIN_WAGE[YEAR], hours: 8, days: 5 })
  const week = o.hours * o.days
  const r = hourlyPay(o.wage, week)
  return (
    <Bench side={<><Field label="시급" hint={<>{Object.entries(MIN_WAGE).map(([y, w]) => <button key={y} type="button" className="chip" onClick={() => setO({ ...o, wage: w })}>{y} 최저임금 {num(w)}원</button>)}</>}><Num autoFocus value={o.wage} min={0} step={100} unit="원" onChange={(wage) => setO({ ...o, wage })} /></Field>
      <Field label="하루에"><Num buttons value={o.hours} min={0.5} max={24} step={0.5} unit="시간" onChange={(hours) => setO({ ...o, hours })} /></Field><Field label="한 주에"><Num buttons value={o.days} min={1} max={7} unit="일" onChange={(days) => setO({ ...o, days })} /></Field></>}>
      <Panel><div className="stats"><Stat big label="예상 월급(세금 떼기 전)" value={<Won v={r.monthly} />} /><Stat label="월 근로시간" value={`${r.monthHours}시간`} /></div></Panel>
      <Panel title="한 주에 버는 돈" flush><Rows rows={[['일한 시간', r.weekly, `${num(week, 1)}시간`], ['주휴수당', r.holidayPay, week >= 15 ? '정한 날에 모두 나온 주' : '주 15시간이 안 되면 없어요']]} total={['모두', r.weekly + r.holidayPay]} /></Panel>
      {o.wage < (MIN_WAGE[YEAR] ?? 0) && <p className="note bad">{YEAR}년 최저임금 {num(MIN_WAGE[YEAR])}원보다 적어요</p>}
      {week > 40 && <p className="note warn">주 40시간을 넘는 시간의 연장수당(1.5배)은 여기에 넣지 않았어요</p>}
    </Bench>
  )
}
const KINDS: { value: LoanKind; label: string }[] = [{ value: 'annuity', label: '원리금균등' }, { value: 'principal', label: '원금균등' }, { value: 'bullet', label: '만기일시' }]
function LoanTab() {
  const [o, setO] = useSaved('money.loan', { amount: 200_000_000, rate: 4.2, years: 30, kind: 'annuity' as LoanKind, grace: 0 })
  const months = Math.max(1, Math.round(o.years * 12))
  const grace = Math.min(o.grace * 12, months - 1)
  const all = useMemo(() => Object.fromEntries(KINDS.map((k) => [k.value, loan(o.amount, o.rate, months, k.value, k.value === 'bullet' ? 0 : grace)])) as Record<LoanKind, ReturnType<typeof loan>>, [o.amount, o.rate, months, grace])
  const r = all[o.kind]
  const [at, setAt] = useState<number | null>(null)
  const yearly = useMemo(() => { const out: { y: number; principal: number; interest: number; left: number }[] = []; r.rows.forEach((x) => { const y = Math.ceil(x.n / 12); const c = (out[y - 1] ??= { y, principal: 0, interest: 0, left: 0 }); c.principal += x.principal; c.interest += x.interest; c.left = x.left }); return out }, [r])
  const max = Math.max(...yearly.map((y) => y.principal + y.interest), 1)
  const cur = yearly[at ?? 0] ?? yearly[0]
  return (
    <Bench side={<><Field label="빌리는 돈" hint={`${manUnit(o.amount)}원`}><Num autoFocus value={o.amount} min={0} step={10_000_000} unit="원" onChange={(amount) => setO({ ...o, amount })} /></Field>
      <div className="cols2"><Field label="연 이자율"><Num value={o.rate} min={0} max={100} step={0.1} unit="%" onChange={(rate) => setO({ ...o, rate })} /></Field><Field label="기간"><Num value={o.years} min={0.25} max={50} step={1} unit="년" onChange={(years) => setO({ ...o, years })} /></Field></div>
      <Group label="갚는 방법"><Seg wide label="갚는 방법" value={o.kind} onChange={(kind) => setO({ ...o, kind })} options={KINDS} /></Group>
      {o.kind !== 'bullet' && <Field label="거치 기간(이자만)"><Num buttons value={o.grace} min={0} max={10} unit="년" onChange={(g) => setO({ ...o, grace: g })} /></Field>}
      <Group label="방법마다 내는 이자"><dl className="facts">{KINDS.map((k) => [<dt key={k.value} className={cx(k.value === o.kind && 'on')}>{k.label}</dt>, <dd key={k.value + 'v'}>{manUnit(all[k.value].interest)}원</dd>])}</dl></Group></>}>
      <Panel><div className="stats"><Stat big label={o.kind === 'annuity' && !grace ? '매달 내는 돈' : '첫 달 내는 돈'} value={<Won v={r.rows[0]?.pay ?? 0} />} /><Stat label="이자 모두" value={<Won v={r.interest} />} /><Stat label="갚는 돈 모두" value={<Won v={r.total} />} /></div></Panel>
      <Panel title="해마다 갚는 돈" actions={<span className="legend"><i className="c1" />원금<i className="c2" />이자</span>}>
        <div className="loanread" aria-live="polite"><b>{cur?.y}년째</b><span>원금 {won(cur?.principal ?? 0)}</span><span>이자 {won(cur?.interest ?? 0)}</span><span>남은 원금 {won(cur?.left ?? 0)}</span></div>
        <div className="loanbars" onMouseLeave={() => setAt(null)}>{yearly.map((y, i) => <div key={y.y} className={cx('lb', (at ?? 0) === i && 'on')} tabIndex={0} aria-label={`${y.y}년째 원금 ${won(y.principal)}, 이자 ${won(y.interest)}`} onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)}><i className="c2" style={{ height: `${(y.interest / max) * 100}%` }} /><i className="c1" style={{ height: `${(y.principal / max) * 100}%` }} /></div>)}</div>
        <div className="row between muted small"><span>1년째</span><span>{yearly.length}년째</span></div>
      </Panel>
      <Panel title="달마다" flush className="fill minh"><table><thead><tr><th>회차</th><th className="r">내는 돈</th><th className="r">원금</th><th className="r">이자</th><th className="r">남은 원금</th></tr></thead><tbody>{r.rows.map((x) => <tr key={x.n}><td>{x.n}</td><td className="r">{num(x.pay)}</td><td className="r">{num(x.principal)}</td><td className="r">{num(x.interest)}</td><td className="r">{num(x.left)}</td></tr>)}</tbody></table></Panel>
    </Bench>
  )
}
function Saving() {
  const [o, setO] = useSaved('money.save', { kind: 'savings' as 'savings' | 'deposit', monthly: 500_000, lump: 10_000_000, rate: 3.5, months: 12, compound: false, tax: 'normal' as keyof typeof TAX_KIND })
  const f = o.kind === 'savings' ? savings : deposit
  const amount = o.kind === 'savings' ? o.monthly : o.lump
  const r = f(amount, o.rate, o.months, o.compound, TAX_KIND[o.tax])
  return (
    <Bench side={<><Seg wide label="종류" value={o.kind} onChange={(kind) => setO({ ...o, kind })} options={[{ value: 'savings', label: '적금(매달)' }, { value: 'deposit', label: '예금(한 번에)' }]} />
      <Field label={o.kind === 'savings' ? '매달 넣는 돈' : '맡기는 돈'} hint={`${manUnit(amount)}원`}><Num autoFocus value={amount} min={0} step={o.kind === 'savings' ? 100_000 : 1_000_000} unit="원" onChange={(v) => setO({ ...o, [o.kind === 'savings' ? 'monthly' : 'lump']: v })} /></Field>
      <div className="cols2"><Field label="연 이자율"><Num value={o.rate} min={0} max={100} step={0.1} unit="%" onChange={(rate) => setO({ ...o, rate })} /></Field><Field label="기간"><Num value={o.months} min={1} max={600} unit="개월" onChange={(months) => setO({ ...o, months: Math.round(months) })} /></Field></div>
      <Group label="이자 셈"><Seg wide label="이자 셈" value={o.compound ? 'c' : 's'} onChange={(v) => setO({ ...o, compound: v === 'c' })} options={[{ value: 's', label: '단리' }, { value: 'c', label: '월복리' }]} /></Group>
      <Field label="이자 세금"><Select value={o.tax} onChange={(tax) => setO({ ...o, tax })} options={[{ value: 'normal', label: '일반 15.4%' }, { value: 'low', label: '세금우대 9.5%' }, { value: 'free', label: '비과세 0%' }]} /></Field></>}>
      <Panel><div className="stats"><Stat big label="만기에 받는 돈" value={<Won v={r.total} />} /></div></Panel>
      <Panel flush title="자세히"><Rows rows={[['넣은 돈', r.principal], ['이자', r.interest], ['세금', -r.tax]]} total={['받는 돈', r.total]} /></Panel>
      {o.kind === 'savings' && o.months > 1 && <p className="muted small">적금은 나중에 넣은 돈일수록 이자가 붙는 기간이 짧아요. 연 {o.rate}%여도 넣은 돈 전체로 보면 {num((r.interest / r.principal) * 100, 2)}%예요.</p>}
    </Bench>
  )
}
function Severance() {
  const today = todayYmd()
  const [o, setO] = useSaved('money.sev', { from: addMonths(today, -36), to: today, monthly: 3_300_000, bonus: 0 })
  const days = diffDays(o.from, o.to)
  const d3 = Math.max(1, diffDays(addMonths(o.to, -3), o.to))
  const r = severance(o.monthly * 3, d3, o.bonus, days)
  return (
    <Bench side={<><Field label="들어온 날"><Input type="date" value={o.from} onChange={(e) => e.target.value && setO({ ...o, from: e.target.value })} /></Field><Field label="그만둔 날(마지막 근무 다음 날)"><Input type="date" value={o.to} onChange={(e) => e.target.value && setO({ ...o, to: e.target.value })} /></Field>
      <Field label="최근 석 달 평균 월급(세전)" hint={`${manUnit(o.monthly)}원`}><Num value={o.monthly} min={0} step={100_000} unit="원" onChange={(monthly) => setO({ ...o, monthly })} /></Field><Field label="일 년 상여금과 연차수당"><Num value={o.bonus} min={0} step={100_000} unit="원" onChange={(bonus) => setO({ ...o, bonus })} /></Field></>}>
      <Panel><div className="stats"><Stat big label="예상 퇴직금(세전)" value={<Won v={r.amount} />} /></div></Panel>
      {days < 365 && <p className="note warn">일한 지 1년이 안 되면 퇴직금이 나오지 않아요</p>}
      <Panel flush title="셈한 과정"><table className="money"><tbody><tr><td>일한 날</td><td className="r">{num(Math.max(0, days))}일</td></tr><tr><td>석 달의 날수</td><td className="r">{d3}일</td></tr><tr><td>1일 평균임금</td><td className="r">{won(r.daily)}</td></tr></tbody></table></Panel>
      <p className="muted small">평균임금 × 30일 × (일한 날 ÷ 365)로 셈했어요. 평균임금이 통상임금보다 적으면 통상임금을 써요.</p>
    </Bench>
  )
}
function Vat() {
  const [n, setN] = useSaved('money.vat', 1_100_000)
  const [by, setBy] = useSaved<'total' | 'supply'>('money.vatby', 'total')
  const r = by === 'total' ? vat.fromTotal(n) : vat.fromSupply(n)
  const [free, setFree] = useState(false)
  const gross = r.supply
  return (
    <div className="narrow stack"><Seg label="기준" value={by} onChange={setBy} options={[{ value: 'total', label: '합계에서 떼어 내기' }, { value: 'supply', label: '공급가액에 더하기' }]} />
      <Field label={by === 'total' ? '부가세가 든 금액' : '공급가액'}><Num autoFocus className="big-num" value={n} min={0} step={10000} unit="원" onChange={setN} /></Field>
      <Panel flush><Rows rows={[['공급가액', r.supply], ['부가세', r.vat, '10%']]} total={['합계', r.total]} /></Panel>
      <Tick on={free} onChange={setFree} label="프리랜서 3.3%도 보기" />{free && <Panel flush title={`${won(gross)}을 받기로 했을 때`}><Rows rows={[['소득세', Math.floor((gross * 0.03) / 10) * 10, '3%'], ['지방소득세', Math.floor((gross * 0.003) / 10) * 10, '0.3%']]} total={['통장에 들어오는 돈', gross - Math.floor((gross * 0.03) / 10) * 10 - Math.floor((gross * 0.003) / 10) * 10]} /></Panel>}</div>
  )
}
const TABS = { pay: ['월급', Salary], hour: ['시급·주휴', Hourly], loan: ['대출', LoanTab], save: ['예금·적금', Saving], sev: ['퇴직금', Severance], vat: ['부가세', Vat] } as const
export default function Money() {
  const [tab, setTab] = useSaved<keyof typeof TABS>('money.tab', 'pay')
  const View = TABS[tab][1]
  return <div className="stack h100"><div><Seg label="계산 종류" value={tab} onChange={setTab} options={Object.entries(TABS).map(([value, [label]]) => ({ value: value as keyof typeof TABS, label }))} /></div><div className="fill"><View /></div></div>
}
