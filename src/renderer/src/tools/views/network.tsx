import { Eye, EyeOff, Play, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { num } from '@shared/lib/format'
import { Button, CopyBtn, cx, Empty, Field, IconBtn, Input, Num, Panel, Seg, Stat } from '../../kit'
import { api } from '../../lib/bridge'
import { useSaved, useTool } from '../../lib/hooks'
import { attempt, setBusy } from '../../lib/store'
import { LineChart } from '../parts/line'

type Tab = 'me' | 'ping' | 'port' | 'dns' | 'wifi'
function Me() {
  const [pub, setPub] = useState<string | null>(null)
  const [ifs, setIfs] = useState<{ name: string; address: string; family: string; mac: string; netmask: string }[]>([])
  useEffect(() => { void attempt(api.net.publicIp()).then((v) => setPub(v ?? '')); void api.system.interfaces().then(setIfs) }, [])
  const v4 = ifs.filter((i) => i.family === 'IPv4')
  return <div className="stack"><Panel><div className="row between"><Stat big label="밖에서 보이는 내 주소" value={pub === null ? '확인하는 중' : pub || '인터넷에 연결되지 않았어요'} />{pub && <CopyBtn label="복사" text={pub} />}</div></Panel>
    <Panel flush title="이 PC의 주소"><table><thead><tr><th>연결</th><th>주소</th><th>MAC</th><th /></tr></thead><tbody>{[...v4, ...ifs.filter((i) => i.family !== 'IPv4')].map((i) => <tr key={i.name + i.address}><td>{i.name}</td><td className="mono small">{i.address}</td><td className="mono small">{i.mac}</td><td className="r"><CopyBtn text={i.address} /></td></tr>)}</tbody></table></Panel></div>
}
function Ping() {
  const { active } = useTool()
  const [host, setHost] = useSaved('net.ping', 'google.com')
  const [on, setOn] = useState(false)
  const [log, setLog] = useState<{ at: number; ms: number | null }[]>([])
  const run = useRef(0)
  useEffect(() => () => { run.current++; setBusy('network', false) }, [])
  const start = () => {
    const me = ++run.current
    setLog([]); setOn(true); setBusy('network', true)
    void (async () => {
      while (run.current === me) {
        const t = Date.now()
        const ms = await api.net.ping(host).catch((e) => { if (run.current === me) { run.current++; setOn(false); setBusy('network', false); void attempt(Promise.reject(e)) } return undefined })
        if (ms === undefined || run.current !== me) return
        setLog((l) => [...l, { at: Date.now(), ms }].slice(-600))
        await new Promise((r) => setTimeout(r, Math.max(100, 1000 - (Date.now() - t))))
      }
    })()
  }
  const stop = () => { run.current++; setOn(false); setBusy('network', false) }
  const ok = log.filter((l): l is { at: number; ms: number } => l.ms !== null)
  const avg = ok.reduce((s, l) => s + l.ms, 0) / (ok.length || 1)
  const jitter = ok.slice(1).reduce((s, l, i) => s + Math.abs(l.ms - ok[i].ms), 0) / Math.max(1, ok.length - 1)
  const loss = log.length ? (log.length - ok.length) / log.length : 0
  const top = Math.max(20, ...ok.map((l) => l.ms))
  const max = [20, 50, 100, 200, 500, 1000, 2000, 5000].find((n) => n >= top) ?? top
  const say = !ok.length ? (log.length > 2 ? '응답이 없어요. 주소가 틀렸거나 핑을 막아 둔 곳일 수 있어요' : '') : loss > 0.05 ? '중간에 끊기고 있어요' : avg < 30 && jitter < 10 ? '게임이나 화상 회의에 충분해요' : avg < 100 ? '쓰기에 무난해요' : '반응이 느린 편이에요'
  return <div className="stack"><form className="row" onSubmit={(e) => { e.preventDefault(); if (on) stop(); else start() }}><Input value={host} disabled={on} aria-label="주소" onChange={(e) => setHost(e.target.value)} placeholder="google.com 또는 192.168.0.1" /><Button type="submit" kind={on ? 'plain' : 'primary'} icon={on ? Square : Play} disabled={!host.trim()}>{on ? '멈추기' : '재기'}</Button></form>
    {log.length > 0 && <Panel><div className="stack"><div className="stats"><Stat label="지금" value={log.at(-1)!.ms === null ? '응답 없음' : `${num(log.at(-1)!.ms!, 1)}ms`} /><Stat label="평균" value={ok.length ? `${num(avg, 1)}ms` : '-'} /><Stat label="흔들림" value={ok.length > 1 ? `${num(jitter, 1)}ms` : '-'} /><Stat label="못 받음" value={`${num(loss * 100, 1)}%`} sub={`${log.length}번 가운데 ${log.length - ok.length}번`} /></div>{ok.length > 0 && active && <LineChart label="응답 시간" data={ok.map((l) => ({ at: l.at, v: l.ms }))} max={max} span={60000} show={(v) => `${num(v, 0)}ms`} height={130} />}{say && <p>{say}</p>}</div></Panel>}</div>
}
const PORTS: [number, string][] = [[80, '웹'], [443, '보안 웹'], [22, 'SSH'], [21, 'FTP'], [3389, '원격 데스크톱'], [445, '파일 공유'], [25565, '마인크래프트'], [3306, 'MySQL'], [5432, 'PostgreSQL'], [8080, '개발 서버']]
function Port() {
  const [host, setHost] = useSaved('net.port', 'google.com')
  const [port, setPort] = useState(443)
  const [out, setOut] = useState<{ port: number; ok: boolean }[]>([])
  const [busy, setB] = useState(false)
  const go = (ports: number[]) => attempt(async () => { setB(true); setOut([]); try { await Promise.all(ports.map(async (p) => { const ok = await api.net.port(host, p); setOut((o) => [...o, { port: p, ok }].sort((a, b) => ports.indexOf(a.port) - ports.indexOf(b.port))) })) } finally { setB(false) } })
  return <div className="stack"><form className="row" onSubmit={(e) => { e.preventDefault(); void go([port]) }}><Input value={host} aria-label="주소" onChange={(e) => setHost(e.target.value)} placeholder="주소" /><Num className="w-num" value={port} min={1} max={65535} aria-label="포트" onChange={setPort} /><Button type="submit" kind="primary" busy={busy}>확인</Button><Button disabled={busy} onClick={() => void go(PORTS.map((p) => p[0]))}>자주 쓰는 포트 모두</Button></form>
    {out.length > 0 && <ul className="list">{out.map((o) => <li key={o.port} className="filerow"><div className="filerow-main tnum"><span>{o.port}</span><small>{PORTS.find((p) => p[0] === o.port)?.[1] ?? '직접 적은 포트'}</small></div><span className={cx('tag', o.ok ? 'ok' : '')}>{o.ok ? '열려 있어요' : '닫혔거나 막혔어요'}</span></li>)}</ul>}</div>
}
const DNS: Record<string, string> = { A: 'IPv4 주소', AAAA: 'IPv6 주소', CNAME: '다른 이름', MX: '메일 서버', NS: '이름 서버', TXT: '글 기록' }
function Dns() {
  const [host, setHost] = useState('')
  const [rows, setRows] = useState<{ type: string; value: string }[]>([])
  const [busy, setB] = useState(false)
  return <div className="stack"><form className="row" onSubmit={(e) => { e.preventDefault(); void attempt(async () => { setB(true); setRows([]); try { setRows(await api.net.dns(host)) } finally { setB(false) } }) }}><Input autoFocus value={host} aria-label="도메인" onChange={(e) => setHost(e.target.value)} placeholder="naver.com" /><Button type="submit" kind="primary" busy={busy} disabled={!host.trim()}>찾기</Button></form>
    {rows.length > 0 && <Panel flush><table><tbody>{rows.map((r, i) => <tr key={i}><td style={{ width: 150 }}><b>{r.type}</b> <span className="muted small">{DNS[r.type]}</span></td><td className="mono small pre">{r.value}</td><td className="r" style={{ width: 50 }}><CopyBtn text={r.value} /></td></tr>)}</tbody></table></Panel>}</div>
}
function Wifi() {
  const [list, setList] = useState<{ name: string; key?: string; auth?: string }[] | null>(null)
  const [see, setSee] = useState<Set<string>>(new Set())
  const [q, setQ] = useState('')
  useEffect(() => { void attempt(api.system.wifi()).then((l) => setList(l ?? [])) }, [])
  if (!list) return <Empty title="살펴보는 중" />
  if (!list.length) return <Empty title="저장된 와이파이가 없어요">이 PC로 와이파이에 연결한 적이 있으면 여기에 나와요</Empty>
  return <div className="stack"><Field label={`이 PC가 기억하는 와이파이 ${num(list.length)}개`}><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름으로 찾기" /></Field><ul className="list">{list.filter((w) => w.name.toLowerCase().includes(q.trim().toLowerCase())).map((w) => <li key={w.name} className="filerow"><div className="filerow-main"><span>{w.name}</span><small className="mono">{w.key ? (see.has(w.name) ? w.key : '•'.repeat(10)) : '비밀번호 없음'}</small></div>{w.key && <><IconBtn icon={see.has(w.name) ? EyeOff : Eye} label={see.has(w.name) ? '가리기' : '비밀번호 보기'} onClick={() => setSee((s) => { const n = new Set(s); if (!n.delete(w.name)) n.add(w.name); return n })} /><CopyBtn text={w.key} what="비밀번호를 복사했어요" /></>}</li>)}</ul></div>
}
export default function Network() {
  const [tab, setTab] = useState<Tab>('me')
  return <div className="narrow wide stack"><div><Seg label="할 일" value={tab} onChange={setTab} options={[{ value: 'me', label: '내 주소' }, { value: 'ping', label: '응답 시간' }, { value: 'port', label: '포트' }, { value: 'dns', label: '도메인' }, { value: 'wifi', label: '와이파이 비밀번호' }]} /></div>{tab === 'me' ? <Me /> : tab === 'ping' ? <Ping /> : tab === 'port' ? <Port /> : tab === 'dns' ? <Dns /> : <Wifi />}</div>
}
