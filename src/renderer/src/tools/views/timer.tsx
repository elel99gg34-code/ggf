import { Flag, Pause, Play, RotateCcw, SkipForward, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { clock, duration } from '@shared/lib/format'
import type { TimerItem } from '@shared/types'
import { Button, CopyBtn, cx, Empty, Field, IconBtn, Input, Num, Seg } from '../../kit'
import { api } from '../../lib/bridge'
import { useEvent, useNow, useSaved, useTool } from '../../lib/hooks'
import { attempt } from '../../lib/store'

const leftOf = (t: TimerItem, now: number) => (t.endsAt !== null ? Math.min(t.total, Math.max(0, t.endsAt - now)) : t.left)
const show = (ms: number) => clock(Math.ceil(ms / 1000) * 1000)
function useTimers() {
  const [list, set] = useState<TimerItem[]>([])
  useEffect(() => { void api.timer.list().then(set) }, [])
  useEvent('timers', set)
  const { active } = useTool()
  const now = useNow(active && list.some((t) => t.endsAt !== null) ? 200 : null)
  return { list, now: list.some((t) => t.endsAt !== null) ? Math.max(now, Date.now() - 250) : now }
}
/** 자처럼 줄어드는 눈금 */
const Tape = ({ ratio, done }: { ratio: number; done?: boolean }) => <div className={cx('tape', done && 'done')}><i style={{ width: `${Math.max(0, Math.min(1, ratio)) * 100}%` }} /></div>

const QUICK: [string, number][] = [['1분', 1], ['3분', 3], ['5분', 5], ['10분', 10], ['15분', 15], ['30분', 30], ['1시간', 60]]
function Timers() {
  const { list, now } = useTimers()
  const [h, setH] = useState(0)
  const [m, setM] = useState(5)
  const [s, setS] = useState(0)
  const [label, setLabel] = useState('')
  const items = list.filter((t) => t.kind === 'timer')
  const add = (ms: number, name = label) => attempt(async () => { await api.timer.add(name.trim(), ms); setLabel('') })
  return (
    <div className="narrow wide stack">
      <form className="timer-new" onSubmit={(e) => { e.preventDefault(); void add(((h * 60 + m) * 60 + s) * 1000) }}>
        <div className="row"><Num aria-label="시간" value={h} min={0} max={99} unit="시간" onChange={setH} /><Num aria-label="분" autoFocus value={m} min={0} max={59} unit="분" onChange={setM} /><Num aria-label="초" value={s} min={0} max={59} unit="초" onChange={setS} /><Input className="grow" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="이름(라면, 빨래)" aria-label="타이머 이름" /><Button kind="primary" type="submit" icon={Play} disabled={!h && !m && !s}>시작</Button></div>
        <div className="row wrap">{QUICK.map(([n, v]) => <button type="button" className="chip" key={n} onClick={() => void add(v * 60000)}>{n}</button>)}</div>
      </form>
      {items.length ? <ul className="timers">{items.map((t) => { const left = leftOf(t, now); return <li key={t.id} className={cx(t.done && 'done', t.endsAt === null && !t.done && 'paused')}>
        <div className="timer-top"><span className="clip">{t.label || duration(t.total / 1000)}</span>{t.endsAt && <small>{new Date(t.endsAt).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}에 끝</small>}</div>
        <div className="row between"><strong className="timer-num" role="timer">{t.done ? '끝!' : show(left)}</strong><div className="row">{t.done ? <Button small icon={RotateCcw} onClick={() => void api.timer.toggle(t.id)}>다시</Button> : <><Button small kind="ghost" onClick={() => void api.timer.extend(t.id, 60000)}>+1분</Button><IconBtn icon={RotateCcw} label="처음으로" onClick={() => void api.timer.reset(t.id)} /><IconBtn icon={t.endsAt ? Pause : Play} label={t.endsAt ? '멈춤' : '이어서'} on={!!t.endsAt} onClick={() => void api.timer.toggle(t.id)} /></>}<IconBtn icon={X} label="지우기" onClick={() => void api.timer.remove(t.id)} /></div></div>
        <Tape ratio={left / t.total} done={t.done} /></li> })}</ul>
        : <Empty title="맞춰 둔 타이머가 없어요">창을 닫아도 시간이 되면 알려 드려요</Empty>}
    </div>
  )
}
function Focus() {
  const { list, now } = useTimers()
  const [o, setO] = useSaved('timer.focus', { work: 25, rest: 5, long: 15, rounds: 4, auto: true })
  const [log, setLog] = useSaved<Record<string, number>>('timer.log', {})
  const t = list.find((x) => x.kind !== 'timer')
  const today = new Date().toLocaleDateString('sv')
  const start = (kind: 'focus' | 'rest', round: number) => attempt(api.timer.add(kind === 'focus' ? '집중' : '쉬는 시간', (kind === 'focus' ? o.work : round % o.rounds === 0 ? o.long : o.rest) * 60000, kind, round))
  const next = () => (!t || t.kind === 'rest' ? start('focus', t ? (t.round ?? 0) + 1 : 1) : start('rest', t.round ?? 1))
  const handled = useRef('')
  useEffect(() => {
    if (!t?.done || handled.current === t.id) return
    handled.current = t.id
    if (t.kind === 'focus') setLog((l) => ({ ...l, [today]: (l[today] ?? 0) + o.work }))
    if (o.auto) void next()
  }, [t?.id, t?.done])
  const left = t ? leftOf(t, now) : o.work * 60000
  const round = t?.round ?? 1
  const set = (k: 'work' | 'rest' | 'long' | 'rounds') => (v: number) => setO({ ...o, [k]: v })
  return (
    <div className="focus">
      <div className={cx('focus-face', t?.kind)}>
        <span>{!t ? '집중할 준비' : t.kind === 'focus' ? `${round}번째 집중` : '쉬는 시간'}</span><strong role="timer">{show(left)}</strong>
        <Tape ratio={t ? left / t.total : 1} />
        <div className="rounds" aria-label={`${o.rounds}번 가운데 ${round}번째`}>{Array.from({ length: o.rounds }, (_, i) => { const r = ((round - 1) % o.rounds) + 1; const full = i + 1 < r || (i + 1 === r && t?.kind === 'rest'); return <i key={i} className={cx(full && 'full', i + 1 === r && t?.kind === 'focus' && 'now')} /> })}</div>
        <div className="row">{!t ? <Button kind="primary" icon={Play} onClick={() => void next()}>집중 시작</Button> : <><Button kind="primary" icon={t.endsAt ? Pause : Play} onClick={() => void (t.done ? next() : api.timer.toggle(t.id))}>{t.endsAt ? '멈춤' : '이어서'}</Button><Button icon={SkipForward} onClick={() => void next()}>{t.kind === 'focus' ? '쉬러 가기' : '바로 집중'}</Button><Button kind="ghost" onClick={() => void api.timer.remove(t.id)}>끝내기</Button></>}</div>
        <p>오늘 집중한 시간 {log[today] ? duration(log[today] * 60) : '0분'}</p>
      </div>
      <div className="stack"><Field label="집중"><Num buttons value={o.work} min={1} max={180} unit="분" onChange={set('work')} /></Field><Field label="짧게 쉬기"><Num buttons value={o.rest} min={1} max={60} unit="분" onChange={set('rest')} /></Field><Field label="길게 쉬기"><Num buttons value={o.long} min={1} max={120} unit="분" onChange={set('long')} /></Field><Field label="길게 쉬기까지"><Num buttons value={o.rounds} min={1} max={10} unit="번" onChange={set('rounds')} /></Field>
        <label className="tick"><input type="checkbox" checked={o.auto} onChange={(e) => setO({ ...o, auto: e.target.checked })} /><span>끝나면 다음으로 저절로 넘어가기</span></label></div>
    </div>
  )
}
function Stopwatch() {
  const { active } = useTool()
  const [st, setSt] = useSaved<{ base: number; from: number | null; laps: number[] }>('timer.stopwatch', { base: 0, from: null, laps: [] })
  useNow(active && st.from ? 50 : null)
  const ms = st.base + (st.from ? Date.now() - st.from : 0)
  const toggle = () => setSt((s) => (s.from ? { ...s, base: s.base + Date.now() - s.from, from: null } : { ...s, from: Date.now() }))
  const lap = () => setSt((s) => ({ ...s, laps: [s.base + (s.from ? Date.now() - s.from : 0), ...s.laps] }))
  const key = useRef(() => {})
  key.current = lap
  useEffect(() => {
    if (!active) return
    const h = (e: KeyboardEvent) => { if ((e.target as HTMLElement).closest('input,textarea,button,select')) return; if (e.code === 'Space') { e.preventDefault(); toggle() } if (e.code === 'KeyL') key.current() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [active])
  const gaps = st.laps.map((l, i) => l - (st.laps[i + 1] ?? 0))
  const [best, worst] = [Math.min(...gaps), Math.max(...gaps)]
  const fmt = (v: number) => `${clock(v)}.${String(Math.floor((v % 1000) / 10)).padStart(2, '0')}`
  return (
    <div className="narrow stack"><div className="watch"><strong role="timer">{clock(ms)}<small>.{String(Math.floor((ms % 1000) / 10)).padStart(2, '0')}</small></strong><div className="row"><Button kind="primary" icon={st.from ? Pause : Play} onClick={toggle}>{st.from ? '멈춤' : ms ? '이어서' : '시작'}</Button><Button icon={Flag} disabled={!st.from} onClick={lap}>구간</Button><Button kind="ghost" icon={RotateCcw} disabled={!ms || !!st.from} onClick={() => setSt({ base: 0, from: null, laps: [] })}>처음으로</Button></div><p className="muted small">스페이스로 시작하고 멈춰요. L은 구간</p></div>
      {st.laps.length > 0 && <div className="list"><table><thead><tr><th>구간</th><th className="r">걸린 시간</th><th className="r">전체</th><th className="r"><CopyBtn text={st.laps.map((l, i) => `${st.laps.length - i}\t${fmt(gaps[i])}\t${fmt(l)}`).reverse().join('\n')} /></th></tr></thead><tbody>{st.laps.map((l, i) => <tr key={st.laps.length - i}><td>{st.laps.length - i}</td><td className="r">{fmt(gaps[i])}</td><td className="r">{fmt(l)}</td><td className="r">{gaps.length > 2 && gaps[i] === best ? <span className="tag ok">가장 빠름</span> : gaps.length > 2 && gaps[i] === worst ? <span className="tag warn">가장 느림</span> : ''}</td></tr>)}</tbody></table></div>}</div>
  )
}
export default function TimerTool() {
  const [tab, setTab] = useSaved<'timer' | 'focus' | 'watch'>('timer.tab', 'timer')
  return <div className="stack"><div><Seg label="시간 재는 방법" value={tab} onChange={setTab} options={[{ value: 'timer', label: '타이머' }, { value: 'focus', label: '뽀모도로' }, { value: 'watch', label: '스톱워치' }]} /></div>{tab === 'timer' ? <Timers /> : tab === 'focus' ? <Focus /> : <Stopwatch />}</div>
}
