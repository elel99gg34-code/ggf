import { AlarmClock, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { todayYmd } from '@shared/lib/dates'
import type { Alarm } from '@shared/types'
import { Button, cx, Dialog, Empty, Field, Group, IconBtn, Input, Seg } from '../../kit'
import { api } from '../../lib/bridge'
import { useEvent, useNow } from '../../lib/hooks'
import { attempt, toast } from '../../lib/store'

const DAYS = [...'일월화수목금토']
const say = (a: Alarm) => {
  if (a.date) return new Date(`${a.date}T00:00`).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' })
  const d = [...a.days].sort()
  if (!d.length) return '한 번'
  if (d.length === 7) return '날마다'
  if (d.join() === '1,2,3,4,5') return '평일'
  if (d.join() === '0,6') return '주말'
  return d.map((x) => DAYS[x]).join('·')
}
function nextAt(a: Alarm, now: Date): Date | null {
  if (!a.on) return null
  const [h, m] = a.time.split(':').map(Number)
  if (a.date) { const t = new Date(`${a.date}T${a.time}`); return t > now ? t : null }
  for (let i = 0; i < 8; i++) { const t = new Date(now); t.setDate(t.getDate() + i); t.setHours(h, m, 0, 0); if (t > now && (!a.days.length || a.days.includes(t.getDay()))) return t }
  return null
}
const until = (t: Date, now: Date) => { const m = Math.ceil((t.getTime() - now.getTime()) / 60000); return m < 60 ? `${m}분 뒤` : m < 1440 ? `${Math.floor(m / 60)}시간 ${m % 60 ? `${m % 60}분 ` : ''}뒤` : `${Math.floor(m / 1440)}일 뒤` }

export default function AlarmTool() {
  const [list, setList] = useState<Alarm[]>([])
  const [e, setE] = useState<Alarm | null>(null)
  const now = new Date(useNow(5000))
  useEffect(() => { void api.alarm.list().then(setList) }, [])
  useEvent('alarms', setList)
  const fresh = (): Alarm => { const t = new Date(Date.now() + 3600000); return { id: '', label: '', time: `${String(t.getHours()).padStart(2, '0')}:00`, days: [], on: true } }
  const save = () => attempt(async () => { const n = { ...e!, on: true }; if (n.date && new Date(`${n.date}T${n.time}`) <= new Date()) return toast('이미 지난 시각이에요', 'bad'); await api.alarm.save(n); setE(null); const at = nextAt(n, new Date()); if (at) toast(`${until(at, new Date())}에 알려 드릴게요`) })
  const rows = list.map((a) => ({ a, at: nextAt(a, now) })).sort((x, y) => x.a.time.localeCompare(y.a.time))
  const soon = rows.filter((r) => r.at).sort((x, y) => x.at!.getTime() - y.at!.getTime())[0]
  const mode = e?.date ? 'date' : e?.days.length ? 'days' : 'once'
  return (
    <div className="narrow wide stack">
      <div className="row between"><span className="muted">{soon ? <>다음 알림은 <b>{soon.a.label || soon.a.time}</b>, {until(soon.at!, now)}</> : '켜 둔 알림이 없어요'}</span><Button kind="primary" icon={Plus} onClick={() => setE(fresh())}>알림 넣기</Button></div>
      {rows.length ? <ul className="list">{rows.map(({ a, at }) => <li key={a.id} className={cx('alarm', !a.on && 'off')}><button type="button" onClick={() => setE(a)}><strong>{a.time}</strong><span><b>{a.label || '알림'}</b><small>{say(a)}{at && `, ${until(at, now)}`}</small></span></button><input type="checkbox" role="switch" className="sw" aria-label={`${a.label || a.time} 켜기`} checked={a.on} onChange={(x) => void attempt(api.alarm.save({ ...a, on: x.target.checked, date: a.date && a.date < todayYmd() ? undefined : a.date }))} /><IconBtn icon={Trash2} label="지우기" onClick={() => void attempt(async () => { await api.alarm.remove(a.id); toast('알림을 지웠어요', 'plain', { label: '되돌리기', run: () => void api.alarm.save(a) }) })} /></li>)}</ul>
        : <Empty icon={AlarmClock} title="약 먹을 시간, 회의 시작 전, 퇴근 시간">잊으면 안 되는 시각을 넣어 두세요</Empty>}
      <p className="muted small">창을 닫아도 울려요. 컴퓨터가 꺼져 있거나 절전 중이면 울리지 않아요.</p>
      <Dialog open={!!e} onClose={() => setE(null)} title={e?.id ? '알림 고치기' : '알림 넣기'} width={420} foot={<Button kind="primary" onClick={() => void save()}>저장</Button>}>{e && <>
        <Input type="time" className="time-in" aria-label="시각" value={e.time} onChange={(x) => x.target.value && setE({ ...e, time: x.target.value })} />
        <Field label="이름"><Input autoFocus value={e.label} onChange={(x) => setE({ ...e, label: x.target.value })} onKeyDown={(x) => x.key === 'Enter' && !x.nativeEvent.isComposing && void save()} placeholder="영양제 먹기" /></Field>
        <Group label="언제"><Seg wide label="언제" value={mode} onChange={(m) => setE({ ...e, date: m === 'date' ? todayYmd() : undefined, days: m === 'days' ? [1, 2, 3, 4, 5] : [] })} options={[{ value: 'once', label: '한 번' }, { value: 'days', label: '요일마다' }, { value: 'date', label: '날짜로' }]} />
          {mode === 'days' && <div className="days">{DAYS.map((d, i) => <button type="button" key={d} aria-pressed={e.days.includes(i)} onClick={() => { const days = e.days.includes(i) ? e.days.filter((x) => x !== i) : [...e.days, i]; if (days.length) setE({ ...e, days }) }}>{d}</button>)}</div>}
          {mode === 'date' && <Input type="date" aria-label="날짜" min={todayYmd()} value={e.date} onChange={(x) => x.target.value && setE({ ...e, date: x.target.value })} />}</Group></>}</Dialog>
    </div>
  )
}
