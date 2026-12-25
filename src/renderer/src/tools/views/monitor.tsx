import { ArrowDown, ArrowUp } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { bytes, duration, num } from '@shared/lib/format'
import type { ProcInfo, SystemSnap } from '@shared/types'
import { Button, confirm, cx, Input, Panel } from '../../kit'
import { api } from '../../lib/bridge'
import { useInterval, useTool } from '../../lib/hooks'
import { attempt, toast } from '../../lib/store'
import { LineChart, niceMax } from '../parts/line'

const SPAN = 60000
const pct = (v: number) => `${Math.round(v * 100)}%`
export default function Monitor() {
  const { active } = useTool()
  const [log, setLog] = useState<SystemSnap[]>([])
  const [procs, setProcs] = useState<ProcInfo[]>([])
  const [q, setQ] = useState('')
  const [by, setBy] = useState<'cpu' | 'mem' | 'name'>('mem')
  const snap = () => void api.system.snap().then((s) => setLog((l) => [...l.filter((x) => x.at > s.at - SPAN - 2000), s]), () => {})
  const load = () => void api.system.processes().then(setProcs, () => {})
  useEffect(() => { if (active) { snap(); load() } }, [active])
  useInterval(snap, active ? 1000 : null)
  useInterval(load, active ? 2000 : null)
  const s = log.at(-1)
  const list = useMemo(() => procs.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => (by === 'name' ? a.name.localeCompare(b.name) : b[by] - a[by])), [procs, q, by])
  const kill = async (p: ProcInfo) => { if (!(await confirm(`${p.name}을 끌까요?`, { body: `${(p.count ?? 1) > 1 ? `같은 이름 ${p.count}개를 모두 꺼요. ` : ''}저장하지 않은 내용은 사라져요.`, ok: '끄기', danger: true }))) return; await attempt(async () => { const n = await api.system.kill(p.name); toast(`${p.name} ${n > 1 ? `${n}개를 ` : ''}껐어요`); setTimeout(load, 400) }) }
  const used = s ? s.memTotal - s.memFree : 0
  const down = log.map((x) => ({ at: x.at, v: x.rx }))
  const upl = log.map((x) => ({ at: x.at, v: x.tx }))
  const Head = ({ id, children, r }: { id: typeof by; children: string; r?: boolean }) => <th className={cx(r && 'r')} aria-sort={by === id ? 'descending' : undefined}><button type="button" className={cx('thbtn', by === id && 'on')} onClick={() => setBy(id)}>{children}</button></th>
  return (
    <div className="stack h100">
      <div className="gauges"><section><header><span>프로세서</span><strong>{s ? pct(s.cpu) : '-'}</strong></header><LineChart label="프로세서 사용률" data={log.map((x) => ({ at: x.at, v: x.cpu }))} max={1} span={SPAN} show={pct} /></section>
        <section><header><span>메모리</span><strong>{s ? pct(used / s.memTotal) : '-'}</strong><small>{s && `${bytes(used)} / ${bytes(s.memTotal)}`}</small></header><LineChart label="메모리 사용률" data={log.map((x) => ({ at: x.at, v: (x.memTotal - x.memFree) / x.memTotal }))} max={1} span={SPAN} show={pct} /></section>
        <section><header><span><ArrowDown size={13} /> 받기</span><strong>{s ? `${bytes(Math.round(s.rx))}/s` : '-'}</strong></header><LineChart label="네트워크 받기" data={down} max={niceMax(Math.max(0, ...down.map((d) => d.v)), 102400)} span={SPAN} show={(v) => `${bytes(Math.round(v), 0)}/s`} /></section>
        <section><header><span><ArrowUp size={13} /> 보내기</span><strong>{s ? `${bytes(Math.round(s.tx))}/s` : '-'}</strong></header><LineChart label="네트워크 보내기" data={upl} max={niceMax(Math.max(0, ...upl.map((d) => d.v)), 102400)} span={SPAN} show={(v) => `${bytes(Math.round(v), 0)}/s`} /></section></div>
      {s && <div className="row between wrap small"><div className="cores" role="img" aria-label={`코어 ${s.cores.length}개: ${s.cores.map(pct).join(', ')}`}><span className="muted">코어 {s.cores.length}개</span>{s.cores.map((c, i) => <i key={i} title={`코어 ${i + 1}: ${pct(c)}`}><b style={{ height: `${Math.max(4, c * 100)}%` }} /></i>)}</div><span className="muted tnum">켜진 지 {duration(s.uptime)}{s.battery && `, 배터리 ${s.battery.percent}%${s.battery.charging ? ' 충전 중' : ''}`}</span></div>}
      <Panel flush className="fill" title="실행 중인 프로그램" actions={<Input className="findin" value={q} onChange={(e) => setQ(e.target.value)} placeholder="이름으로 찾기" aria-label="프로그램 찾기" />}><table><thead><tr><Head id="name">이름</Head><Head id="cpu" r>CPU</Head><Head id="mem" r>메모리</Head><th /></tr></thead><tbody>{list.slice(0, 200).map((p) => <tr key={p.name}><td className="clip">{p.name}{(p.count ?? 1) > 1 && <span className="muted small"> {num(p.count!)}개</span>}</td><td className="r">{(p.cpu * 100).toFixed(1)}%</td><td className="r">{bytes(p.mem)}</td><td className="r"><Button small kind="ghost" onClick={() => void kill(p)}>끄기</Button></td></tr>)}</tbody></table></Panel>
    </div>
  )
}
