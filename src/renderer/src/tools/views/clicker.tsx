import { Crosshair, MousePointerClick, Square, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { duration, num } from '@shared/lib/format'
import type { ClickerConfig, ClickerState } from '@shared/types'
import { Bench, Button, cx, Group, IconBtn, Kbd, Num, Seg, Select, Tick } from '../../kit'
import { api } from '../../lib/bridge'
import { useEvent, useSaved } from '../../lib/hooks'
import { attempt, openTool, setBusy, useApp } from '../../lib/store'

const KEYS = [['Space', '스페이스'], ['Enter', 'Enter'], ['Tab', 'Tab'], ['Esc', 'Esc'], ['Up', '↑'], ['Down', '↓'], ['Left', '←'], ['Right', '→'], ['PageDown', 'Page Down'], ['PageUp', 'Page Up'], ...Array.from({ length: 12 }, (_, i) => [`F${i + 1}`, `F${i + 1}`]), ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('').map((c) => [c, c])].map(([value, label]) => ({ value, label }))
const DEF: ClickerConfig = { action: 'left', key: 'Space', interval: 1000, jitter: 0, count: 0, points: [] }
export default function Clicker() {
  const hot = useApp((s) => s.settings!.hotkeys.clicker)
  const [c, setC] = useSaved('clicker', DEF)
  const [s, setS] = useState<ClickerState>({ running: false, done: 0, config: null })
  const [pick, setPick] = useState(0)
  useEffect(() => { void api.system.clicker().then(setS) }, [])
  useEvent('clicker', (x) => { setS({ ...x }); setBusy('clicker', x.running) })
  useEffect(() => { void api.system.clickerConfig(c) }, [c])
  const set = (p: Partial<ClickerConfig>) => setC((o) => ({ ...o, ...p }))
  const unit = c.interval % 60000 === 0 && c.interval ? 60000 : c.interval % 1000 === 0 && c.interval ? 1000 : 1
  const [u, setU] = useState(unit)
  const point = async () => { for (let i = 3; i > 0; i--) setTimeout(() => setPick(i), (3 - i) * 1000); const p = await attempt(api.system.pickPoint()); setPick(0); if (p) set({ points: [...c.points, p] }) }
  const speed = c.interval ? 1000 / c.interval : 0
  return (
    <Bench side={<><Group label="할 일"><Select value={c.action} aria-label="할 일" onChange={(action) => set({ action })} options={[{ value: 'left', label: '왼쪽 클릭' }, { value: 'double', label: '두 번 클릭' }, { value: 'right', label: '오른쪽 클릭' }, { value: 'key', label: '키 누르기' }]} />{c.action === 'key' && <Select value={c.key} aria-label="누를 키" onChange={(key) => set({ key })} options={KEYS.filter((k) => k.value !== hot)} />}</Group>
      <Group label="간격" hint={c.action !== 'key' && speed > 20 ? '너무 빠르면 프로그램이 멈출 수 있어요' : undefined}><div className="row"><Num className="grow" value={c.interval / u} min={u === 1 ? 10 : 0.1} max={86400000 / u} aria-label="간격" onChange={(v) => set({ interval: Math.max(10, Math.round(v * u)) })} /><Select value={u} aria-label="단위" onChange={(n) => { setU(n); set({ interval: Math.max(10, Math.round((c.interval / u) * n)) }) }} options={[{ value: 1, label: '밀리초' }, { value: 1000, label: '초' }, { value: 60000, label: '분' }]} /></div><Tick on={c.jitter > 0} onChange={(v) => set({ jitter: v ? Math.round(c.interval * 0.2) : 0 })} label="간격을 조금씩 흩뜨리기" /></Group>
      <Group label="횟수"><Seg wide label="횟수" value={c.count ? 'n' : 'all'} onChange={(v) => set({ count: v === 'n' ? 100 : 0 })} options={[{ value: 'all', label: '멈출 때까지' }, { value: 'n', label: '정한 만큼' }]} />{c.count > 0 && <Num buttons value={c.count} min={1} max={1000000} step={10} unit="번" aria-label="횟수" onChange={(count) => set({ count })} />}</Group></>}
      foot={s.running ? <Button kind="danger" wide icon={Square} onClick={() => void api.system.clickerStop()}>멈추기</Button> : <Button kind="primary" wide icon={MousePointerClick} onClick={() => void attempt(api.system.clickerStart(c))}>시작</Button>}>
      <div className={cx('clickface', s.running && 'on')} aria-live="polite">{s.running ? <><strong className="tnum">{num(s.done)}번</strong><span>{c.count ? `${num(c.count)}번까지, 약 ${duration(((c.count - s.done) * c.interval) / 1000)} 남음` : '계속 누르는 중'}</span></> : <><strong>{hot ? <Kbd keys={hot} /> : '단축키 없음'}</strong><span>{hot ? '다른 창에서 이 키를 누르면 시작하고, 다시 누르면 멈춰요' : '설정에서 단축키를 정하면 다른 창에서도 켜고 끌 수 있어요'}</span></>}<Button small kind="ghost" onClick={() => openTool('settings')}>단축키 바꾸기</Button></div>
      {c.action !== 'key' && <section className="stack tight"><div className="row between"><h3 className="sect">누를 자리</h3><Button small icon={Crosshair} busy={pick > 0} onClick={() => void point()}>{pick ? `${pick}초 뒤 마우스 자리를 기억해요` : '자리 더하기'}</Button></div>{c.points.length ? <ul className="list">{c.points.map((p, i) => <li key={i} className="filerow"><div className="filerow-main tnum"><span>{i + 1}번째 자리</span><small>{p.x}, {p.y}</small></div><IconBtn icon={X} size={15} label="빼기" onClick={() => set({ points: c.points.filter((_, j) => j !== i) })} /></li>)}</ul> : <p className="note">정한 자리가 없으면 지금 마우스가 있는 곳을 눌러요. 자리를 여러 개 정하면 차례로 돌아가며 눌러요.</p>}</section>}
      <p className="muted small">게임이나 예매 사이트에서는 자동 입력을 금지하는 곳이 많아요. 이용 약관을 먼저 확인하세요.</p>
    </Bench>
  )
}
