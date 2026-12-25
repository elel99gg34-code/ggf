import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { addDays, addMonths, addWorkdays, countWorkdays, ddayLabel, diffDays, diffYmd, fromLunar, holidayName, isWorkday, isYmd, koreanAge, starSign, toLunar, todayYmd, weekday, zodiac, type Ymd } from '@shared/lib/dates'
import { num } from '@shared/lib/format'
import { Button, CopyBtn, cx, Dialog, Empty, Field, IconBtn, Input, Num, Panel, Seg, Select, Stat, Tick } from '../../kit'
import { useNow, useSaved } from '../../lib/hooks'

const kor = (d: Ymd) => { const [y, m, dd] = d.split('-').map(Number); return `${y}년 ${m}월 ${dd}일 ${weekday(d)}요일` }
const DateIn = ({ value, onChange, ...r }: { value: Ymd; onChange: (v: Ymd) => void; 'aria-label'?: string; autoFocus?: boolean }) => <Input type="date" min="1900-01-01" max="2100-12-31" value={value} onChange={(e) => isYmd(e.target.value) && onChange(e.target.value)} {...r} />

function Between({ today }: { today: Ymd }) {
  const [a, setA] = useState(today)
  const [b, setB] = useState(addDays(today, 100))
  const [inc, setInc] = useState(false)
  const [n, setN] = useState(30)
  const [unit, setUnit] = useState<'day' | 'week' | 'month' | 'year' | 'work'>('day')
  const [base, setBase] = useState(today)
  const [dir, setDir] = useState<1 | -1>(1)
  const d = Math.abs(diffDays(a, b)) + (inc ? 1 : 0)
  const y = diffYmd(a, b)
  const k = n * dir
  const res = unit === 'day' ? addDays(base, k) : unit === 'week' ? addDays(base, k * 7) : unit === 'month' ? addMonths(base, k) : unit === 'year' ? addMonths(base, k * 12) : addWorkdays(base, k)
  return (
    <div className="cols2">
      <Panel title="두 날짜 사이"><div className="stack">
        <div className="row"><DateIn aria-label="시작일" value={a} onChange={setA} /><span className="muted">부터</span><DateIn aria-label="끝일" value={b} onChange={setB} /></div>
        <Tick on={inc} onChange={setInc} label="첫날도 하루로 세기" />
        <Stat big label={a <= b ? '사이' : '거꾸로 센 사이'} value={`${num(d)}일`} />
        <dl className="facts"><dt>연·월·일로</dt><dd>{[y.years && `${y.years}년`, y.months && `${y.months}개월`, `${y.days}일`].filter(Boolean).join(' ')}</dd><dt>주로</dt><dd>{num(Math.floor(d / 7))}주 {d % 7}일</dd><dt>근무일</dt><dd>{num(countWorkdays(a, b, inc))}일</dd></dl>
        <p className="muted small">근무일은 주말과 공휴일, 대체공휴일을 뺀 날이에요. 임시공휴일과 선거일은 빠져 있지 않아요.</p>
      </div></Panel>
      <Panel title="며칠 뒤, 며칠 전"><div className="stack">
        <DateIn aria-label="기준일" value={base} onChange={setBase} />
        <div className="row"><Num className="grow" aria-label="수" value={n} min={0} max={40000} onChange={(v) => setN(Math.round(v))} /><Select aria-label="단위" value={unit} onChange={setUnit} options={[{ value: 'day', label: '일' }, { value: 'work', label: '근무일' }, { value: 'week', label: '주' }, { value: 'month', label: '개월' }, { value: 'year', label: '년' }]} /><Seg label="방향" value={dir} onChange={setDir} options={[{ value: 1, label: '뒤' }, { value: -1, label: '전' }]} /></div>
        <Stat big label={holidayName(res) ?? (isWorkday(res) ? '근무일' : '주말')} value={kor(res)} />
        <div className="row"><CopyBtn label="복사" text={res} /></div>
        <dl className="facts">{[[100, '100일째'], [365, '365일째'], [1000, '1,000일째']].map(([v, l]) => { const t = addDays(base, Number(v) - 1); return [<dt key={`t${v}`}>{l}</dt>, <dd key={`d${v}`}>{t} ({weekday(t)})</dd>] })}</dl>
      </div></Panel>
    </div>
  )
}
interface Day { id: string; name: string; date: Ymd; yearly: boolean; lunar?: boolean }
function Ddays({ today }: { today: Ymd }) {
  const [list, setList] = useSaved<Day[]>('date.ddays', [])
  const [edit, setEdit] = useState<Day | null>(null)
  const next = (d: Day): Ymd => {
    if (!d.yearly) return d.date
    const [, m, dd] = d.date.split('-').map(Number)
    for (let y = Number(today.slice(0, 4)) - 1; ; y++) {
      const t = d.lunar ? (fromLunar({ year: y, month: m, day: dd, leap: false }) ?? fromLunar({ year: y, month: m, day: dd - 1, leap: false })!) : m === 2 && dd === 29 ? addDays(`${y}-02-28`, y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 1 : 0) : `${y}-${d.date.slice(5)}`
      if (t >= today) return t
    }
  }
  const rows = list.map((d) => ({ d, at: next(d) })).sort((x, y) => { const [p, q] = [x.at < today, y.at < today]; return p !== q ? Number(p) - Number(q) : p ? (x.at < y.at ? 1 : -1) : x.at < y.at ? -1 : 1 })
  const save = () => { if (!edit?.name.trim()) return; setList((l) => (edit.id ? l.map((x) => (x.id === edit.id ? edit : x)) : [...l, { ...edit, id: crypto.randomUUID() }])); setEdit(null) }
  return (
    <div className="stack">
      <div><Button kind="primary" icon={Plus} onClick={() => setEdit({ id: '', name: '', date: today, yearly: false })}>D-day 넣기</Button></div>
      {rows.length ? <ul className="list">{rows.map(({ d, at }) => <li key={d.id} className="dday"><strong className={cx(at === today && 'now')}>{ddayLabel(at, today)}</strong><button type="button" onClick={() => setEdit(d)}><b>{d.name}</b><small>{kor(at)}{d.yearly && (d.lunar ? ', 음력으로 해마다' : ', 해마다')}</small></button><IconBtn icon={Trash2} label="지우기" onClick={() => setList((l) => l.filter((x) => x.id !== d.id))} /></li>)}</ul>
        : <Empty title="기다리는 날이 있나요?">시험, 여행, 생일, 전세 만기 같은 날을 넣어 두세요</Empty>}
      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'D-day 고치기' : 'D-day 넣기'} width={400} foot={<Button kind="primary" disabled={!edit?.name.trim()} onClick={save}>저장</Button>}>{edit && <><Field label="이름"><Input autoFocus value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && save()} placeholder="여름 여행" /></Field><Field label={edit.lunar ? '음력 날짜' : '날짜'}><DateIn value={edit.date} onChange={(date) => setEdit({ ...edit, date })} /></Field><Tick on={edit.yearly} onChange={(yearly) => setEdit({ ...edit, yearly, lunar: yearly && edit.lunar })} label="해마다 돌아와요" />{edit.yearly && <Tick on={!!edit.lunar} onChange={(lunar) => setEdit({ ...edit, lunar })} label="음력 날짜예요" />}</>}</Dialog>
    </div>
  )
}
function Age({ today }: { today: Ymd }) {
  const [birth, setBirth] = useSaved('date.birth', '1995-05-05')
  const [on, setOn] = useState(today)
  const ok = birth <= on
  const a = koreanAge(birth, on)
  const lived = diffDays(birth, on)
  const y = Number(on.slice(0, 4))
  const bday = (yy: number) => (birth.slice(5) === '02-29' && !isYmd(`${yy}-02-29`) ? `${yy}-03-01` : `${yy}-${birth.slice(5)}`)
  const next = bday(y) >= on ? bday(y) : bday(y + 1)
  return (
    <div className="narrow stack">
      <div className="cols2"><Field label="태어난 날"><DateIn value={birth} onChange={setBirth} /></Field><Field label="기준일"><DateIn value={on} onChange={setOn} /></Field></div>
      {ok ? <><div className="stats"><Stat big label="만 나이" value={`${a.full}세`} /><Stat big label="연 나이" value={`${a.year}세`} /><Stat big label="세는 나이" value={`${a.korean}세`} /></div>
        <dl className="facts wide"><dt>다음 생일</dt><dd>{kor(next)} ({ddayLabel(next, on)})</dd><dt>살아온 날</dt><dd>{num(lived)}일</dd><dt>띠</dt><dd>{zodiac(toLunar(birth).year)}띠</dd><dt>별자리</dt><dd>{starSign(birth)}</dd><dt>음력 생일</dt><dd>{(() => { const l = toLunar(birth); return `${l.leap ? '윤' : ''}${l.month}월 ${l.day}일` })()}</dd><dt>10,000일째 되는 날</dt><dd>{kor(addDays(birth, 9999))}</dd></dl>
        <p className="muted small">법과 계약에서는 만 나이를 써요. 술·담배와 병역은 연 나이로 따져요. 띠는 음력설을 기준으로 정했어요.</p></> : <p className="note">기준일이 태어난 날보다 빨라요</p>}
    </div>
  )
}
function Calendar({ today }: { today: Ymd }) {
  const [ym, setYm] = useState(today.slice(0, 7))
  const [sel, setSel] = useState(today)
  const [l, setL] = useState(() => toLunar(today))
  const first = `${ym}-01`
  const days = useMemo(() => { const s = addDays(first, -'일월화수목금토'.indexOf(weekday(first))); return Array.from({ length: 42 }, (_, i) => addDays(s, i)) }, [first])
  const move = (n: number) => setYm(addMonths(first, n).slice(0, 7))
  const lun = toLunar(sel)
  const conv = fromLunar(l)
  const [y, m] = ym.split('-').map(Number)
  return (
    <div className="calwrap">
      <Panel title={`${y}년 ${m}월`} actions={<><Button small kind="ghost" onClick={() => { setYm(today.slice(0, 7)); setSel(today) }}>오늘</Button><IconBtn icon={ChevronLeft} label="지난달" onClick={() => move(-1)} /><IconBtn icon={ChevronRight} label="다음 달" onClick={() => move(1)} /></>}>
        <div className="cal">{[...'일월화수목금토'].map((w) => <b key={w} className={cx(w === '일' && 'sun', w === '토' && 'sat')}>{w}</b>)}
          {days.map((d, i) => { const h = holidayName(d); const lu = toLunar(d); return <button type="button" key={d} aria-pressed={d === sel} className={cx(d.slice(0, 7) !== ym && 'out', (h || i % 7 === 0) && 'sun', i % 7 === 6 && !h && 'sat', d === today && 'today')} onClick={() => setSel(d)}><span>{Number(d.slice(8))}</span><small className="clip">{h ?? (lu.day === 1 || lu.day === 15 ? `음 ${lu.month}.${lu.day}` : '')}</small></button> })}</div>
      </Panel>
      <div className="stack">
        <Panel title={kor(sel)}><dl className="facts"><dt>음력</dt><dd>{lun.year}년 {lun.leap && '윤'}{lun.month}월 {lun.day}일</dd><dt>오늘부터</dt><dd>{ddayLabel(sel, today)}</dd><dt>쉬는 날</dt><dd>{holidayName(sel) ?? (isWorkday(sel) ? '아니요' : '주말')}</dd></dl></Panel>
        <Panel title="음력 → 양력"><div className="stack tight"><div className="row"><Num plain aria-label="음력 년" value={l.year} min={1900} max={2100} unit="년" onChange={(year) => setL({ ...l, year })} /><Num aria-label="음력 월" value={l.month} min={1} max={12} unit="월" onChange={(month) => setL({ ...l, month })} /><Num aria-label="음력 일" value={l.day} min={1} max={30} unit="일" onChange={(day) => setL({ ...l, day })} /></div><Tick on={l.leap} onChange={(leap) => setL({ ...l, leap })} label="윤달" /><strong>{conv ? kor(conv) : '그런 날짜가 없어요'}</strong></div></Panel>
      </div>
    </div>
  )
}
export default function DateTool() {
  const [tab, setTab] = useSaved<'between' | 'dday' | 'age' | 'cal'>('date.tab', 'between')
  const today = todayYmd(new Date(useNow(30000)))
  return <div className="stack"><div><Seg label="날짜 계산 종류" value={tab} onChange={setTab} options={[{ value: 'between', label: '날짜 세기' }, { value: 'dday', label: 'D-day' }, { value: 'age', label: '나이' }, { value: 'cal', label: '달력·음력' }]} /></div>{tab === 'between' ? <Between today={today} /> : tab === 'dday' ? <Ddays today={today} /> : tab === 'age' ? <Age today={today} /> : <Calendar today={today} />}</div>
}
