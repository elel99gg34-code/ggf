import { useMemo, useState } from 'react'
import { describeCron, nextRuns, parseCron } from '@shared/lib/cron'
import { ago, duration } from '@shared/lib/format'
import { Button, CopyBtn, Field, Input, Panel, Seg } from '../../kit'
import { usePayload, useNow, useSaved } from '../../lib/hooks'

function read(s: string): Date | null {
  const t = s.trim()
  if (!t) return null
  if (/^-?\d+(\.\d+)?$/.test(t)) {
    const n = Number(t)
    const a = Math.abs(n)
    const d = new Date(a < 1e11 ? n * 1000 : a < 1e14 ? n : a < 1e17 ? n / 1000 : n / 1e6)
    return Number.isNaN(d.getTime()) ? null : d
  }
  const d = new Date(t.replace(/^(\d{4})[./년]\s*(\d{1,2})[./월]\s*(\d{1,2})일?\s*/, (_, y: string, m: string, dd: string) => `${y}-${m.padStart(2, '0')}-${dd.padStart(2, '0')} `).trim().replace(/^(\d{4}-\d{2}-\d{2})$/, '$1T00:00'))
  return Number.isNaN(d.getTime()) ? null : d
}
const p2 = (n: number) => String(n).padStart(2, '0')
function Stamp() {
  const now = useNow(1000)
  const [src, setSrc] = useState('')
  usePayload((p) => { if (p.text) setSrc(p.text) })
  const d = src ? read(src) : new Date(now)
  const off = d ? -d.getTimezoneOffset() : 0
  const local = d && `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}${off < 0 ? '-' : '+'}${p2(Math.floor(Math.abs(off) / 60))}:${p2(Math.abs(off) % 60)}`
  const rows: [string, string][] = d ? [['초', String(Math.floor(d.getTime() / 1000))], ['밀리초', String(d.getTime())], ['ISO 8601(UTC)', d.toISOString()], ['ISO 8601(내 시간대)', local!], ['읽기 쉽게', d.toLocaleString('ko-KR', { dateStyle: 'full', timeStyle: 'medium' })], ['HTTP·메일', d.toUTCString()], ['SQL', local!.slice(0, 19).replace('T', ' ')]] : []
  const diff = d ? d.getTime() - now : 0
  return (
    <div className="narrow wide stack"><Field label="시각" hint="초, 밀리초, 마이크로초 숫자나 2026-12-24 15:30 같은 날짜를 넣으세요"><div className="row"><Input mono autoFocus value={src} onChange={(e) => setSrc(e.target.value)} placeholder={String(Math.floor(now / 1000))} aria-label="시각" /><Button onClick={() => setSrc(String(Math.floor(Date.now() / 1000)))}>지금</Button></div></Field>
      {!d ? <p className="note bad" role="alert">시각으로 읽을 수 없어요</p> : <><div className="list out">{rows.map(([k, v]) => <div className="outrow" key={k}><span>{k}</span><strong className="sel mono">{v}</strong><CopyBtn text={v} /></div>)}</div>{src && <p className="muted">{Math.abs(diff) < 1000 ? '지금이에요' : diff < 0 ? `${diff > -86400000 * 7 ? ago(d.getTime(), now) : `${duration(-diff / 1000)} 전`}이에요` : `${duration(diff / 1000)} 뒤예요`}</p>}</>}</div>
  )
}
const SAMPLES: [string, string][] = [['*/10 * * * *', '10분마다'], ['0 9 * * 1-5', '평일 9시'], ['30 18 * * 5', '금요일 18시 30분'], ['0 0 1 * *', '매달 1일 0시'], ['0 3 * * 0', '일요일 새벽 3시'], ['0 */6 * * *', '6시간마다']]
function Cron() {
  const [src, setSrc] = useSaved('when.cron', '0 9 * * 1-5')
  const now = useNow(30000)
  const r = useMemo(() => { try { const c = parseCron(src); return { text: describeCron(c), runs: nextRuns(c, new Date(now), 8) } } catch (e) { return { error: (e as Error).message } } }, [src, now])
  const parts = src.trim().split(/\s+/)
  return (
    <div className="narrow wide stack"><div className="cronbox"><Input mono autoFocus className="big-input" value={src} onChange={(e) => setSrc(e.target.value)} aria-label="cron 식" /><div className="cronparts">{['분', '시', '일', '월', '요일'].map((n, i) => <span key={n}><b className="mono">{parts[i] ?? '-'}</b><small>{n}</small></span>)}</div></div>
      {r.error ? <p className="note bad" role="alert">{r.error}</p> : <><p className="cronsay">{r.text}</p><Panel title="다음 실행" flush><ul className="runs">{r.runs!.map((d) => <li key={d.getTime()}><span>{d.toLocaleString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}</span><small>{duration((d.getTime() - now) / 1000)} 뒤</small></li>)}{!r.runs!.length && <li className="muted">앞으로 실행될 날이 없어요</li>}</ul></Panel></>}
      <div className="row wrap">{SAMPLES.map(([c, n]) => <button type="button" className="chip" key={c} onClick={() => setSrc(c)}>{n}</button>)}</div></div>
  )
}
export default function When() {
  const [tab, setTab] = useSaved<'stamp' | 'cron'>('when.tab', 'stamp')
  return <div className="stack"><div><Seg label="종류" value={tab} onChange={setTab} options={[{ value: 'stamp', label: '타임스탬프' }, { value: 'cron', label: 'cron' }]} /></div>{tab === 'stamp' ? <Stamp /> : <Cron />}</div>
}
