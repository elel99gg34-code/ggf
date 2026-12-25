import { useState } from 'react'
import { convertUnit, fmtNum, UNIT_GROUPS } from '@shared/lib/units'
import { cx, Input, Num, Panel, Select } from '../../kit'
import { useSaved } from '../../lib/hooks'
import { copy } from '../../lib/store'

const LOOK: Record<string, [string, string]> = { area: ['pyeong', '33'], weight: ['geun', '1'], length: ['in', '27'], temp: ['f', '100'], data: ['gb', '1'], speed: ['mph', '60'], time: ['d', '100'], volume: ['cupus', '1'], pressure: ['psi', '32'], energy: ['kcal', '500'], fuel: ['mpg', '30'] }
export default function Units() {
  const [gid, setGid] = useSaved('units.group', 'area')
  const [mem, setMem] = useSaved<Record<string, { unit: string; value: number }>>('units.mem', {})
  const [q, setQ] = useState('')
  const g = UNIT_GROUPS.find((x) => x.id === gid) ?? UNIT_GROUPS[0]
  const m = mem[g.id] ?? { unit: LOOK[g.id]?.[0] ?? g.units[0].id, value: Number(LOOK[g.id]?.[1] ?? 1) }
  const from = g.units.find((u) => u.id === m.unit) ?? g.units[0]
  const set = (p: Partial<typeof m>) => setMem({ ...mem, [g.id]: { ...m, ...p } })
  const word = q.trim().toLowerCase()
  const found = word ? UNIT_GROUPS.flatMap((x) => x.units.filter((u) => [u.name, u.sym, u.id, ...(u.alias ?? [])].some((n) => n.toLowerCase().includes(word))).map((u) => ({ x, u }))).slice(0, 12) : []
  return (
    <div className="units h100">
      <nav className="units-nav" aria-label="단위 종류"><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="평, 온스, psi" aria-label="단위 찾기" />
        {word ? <ul>{found.map(({ x, u }) => <li key={x.id + u.id}><button type="button" onClick={() => { setGid(x.id); setMem({ ...mem, [x.id]: { value: mem[x.id]?.value ?? 1, unit: u.id } }); setQ('') }}>{u.name}<small>{x.name}</small></button></li>)}{!found.length && <li className="muted small pad">찾는 단위가 없어요</li>}</ul>
          : <ul>{UNIT_GROUPS.map((x) => <li key={x.id}><button type="button" aria-current={x.id === g.id} onClick={() => setGid(x.id)}>{x.name}</button></li>)}</ul>}</nav>
      <Panel flush title={<div className="row units-in"><Num key={g.id} className="big-num" autoFocus aria-label="바꿀 값" value={m.value} min={g.id === 'temp' ? -1e15 : 0} onChange={(value) => set({ value })} /><Select aria-label="바꿀 단위" value={from.id} onChange={(unit) => set({ unit })} options={g.units.map((u) => ({ value: u.id, label: u.name }))} /></div>}>
        <ul className="unitlist">{g.units.map((u) => { const v = fmtNum(convertUnit(m.value, from, u)); return <li key={u.id} className={cx(u.id === from.id && 'on')}><button type="button" title="눌러서 복사" onClick={() => void copy(v.replace(/,/g, ''), `${v} ${u.sym} 복사했어요`)}><span>{u.name}</span><strong>{v}<small>{u.sym}</small></strong></button><button type="button" className="chip" onClick={() => set({ unit: u.id, value: Number(convertUnit(m.value, from, u).toPrecision(10)) })} disabled={u.id === from.id}>기준으로</button></li> })}</ul>
      </Panel>
    </div>
  )
}
