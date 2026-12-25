import { Ruler, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { num } from '@shared/lib/format'
import { CopyBtn, Empty, Field, IconBtn, Num, Stat } from '../../kit'
import { api } from '../../lib/bridge'
import { useEvent, useSaved } from '../../lib/hooks'
import { attempt } from '../../lib/store'

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
function ratio(w: number, h: number) {
  const g = gcd(w, h) || 1
  const [a, b] = [w / g, h / g]
  if (a <= 40 && b <= 40) return `${a}:${b}`
  const near = [[16, 9], [4, 3], [3, 2], [1, 1], [21, 9], [9, 16], [3, 4], [2, 3], [4, 5], [16, 10]].find(([x, y]) => Math.abs(w / h / (x / y) - 1) < 0.015)
  return near ? `약 ${near[0]}:${near[1]}` : `${(w / h).toFixed(2)}:1`
}
export default function Measure() {
  const [list, setList] = useSaved<{ w: number; h: number; at: number }[]>('measure.list', [])
  const [inch, setInch] = useSaved('measure.inch', 24)
  const [screen0, setScreen] = useState({ w: 1920, h: 1080, k: 1 })
  useEffect(() => { const k = devicePixelRatio; setScreen({ w: Math.round(window.screen.width * k), h: Math.round(window.screen.height * k), k }) }, [])
  useEvent('measured', (m) => setList((l) => [{ ...m, at: Date.now() }, ...l].slice(0, 20)))
  const ppi = Math.hypot(screen0.w, screen0.h) / Math.max(5, inch)
  const mm = (px: number) => (px / ppi) * 25.4
  const last = list[0]
  return (
    <div className="stack">
      <div className="snapbar"><button type="button" className="snapbtn main" onClick={() => void attempt(api.capture.start('measure'))}><Ruler size={26} strokeWidth={1.6} /><b>화면에서 재기</b></button><div className="snapopt"><p>재고 싶은 곳을 끌어서 상자를 그리세요.</p><small className="muted">Shift를 누르면 가로나 세로로만 재요. 화살표 키로 1픽셀씩 옮겨요. 다 재면 Esc.</small></div></div>
      {last ? <div className="measured"><div className="stats"><Stat big label="가로" value={`${num(last.w)}px`} sub={`${num(mm(last.w), 1)}mm`} /><Stat big label="세로" value={`${num(last.h)}px`} sub={`${num(mm(last.h), 1)}mm`} /><Stat big label="대각선" value={`${num(Math.hypot(last.w, last.h), 1)}px`} sub={`${num(mm(Math.hypot(last.w, last.h)) / 25.4, 2)}인치`} /><Stat big label="비율" value={last.h > 1 && last.w > 1 ? ratio(last.w, last.h) : '선'} sub={`넓이 ${num(last.w * last.h)}px²`} /></div>
        <div className="row"><CopyBtn label="CSS 복사" text={`width: ${Math.round(last.w / screen0.k)}px;\nheight: ${Math.round(last.h / screen0.k)}px;`} /><CopyBtn label="크기 복사" text={`${last.w}×${last.h}`} />{screen0.k !== 1 && <span className="muted small">배율 {Math.round(screen0.k * 100)}% 화면이라 CSS로는 {Math.round(last.w / screen0.k)}×{Math.round(last.h / screen0.k)}예요</span>}</div></div> : <Empty icon={Ruler} title="아직 잰 것이 없어요">픽셀, 밀리미터, 비율을 한꺼번에 알려 드려요</Empty>}
      <div className="row between wrap"><Field inline label={<>모니터 크기 <span className="muted small">실제 길이를 셈할 때 써요</span></>}><Num className="w-num" value={inch} min={5} max={120} step={0.5} unit="인치" onChange={setInch} /></Field><span className="muted small tnum">{screen0.w}×{screen0.h}, {ppi.toFixed(0)}ppi</span></div>
      {list.length > 1 && <ul className="list">{list.slice(1).map((m) => <li key={m.at} className="filerow"><div className="filerow-main tnum"><span>{m.w}×{m.h}px</span><small>{num(mm(m.w), 1)}×{num(mm(m.h), 1)}mm, {ratio(m.w, m.h)}</small></div><CopyBtn text={`${m.w}×${m.h}`} /><IconBtn icon={X} size={15} label="지우기" onClick={() => setList((l) => l.filter((x) => x.at !== m.at))} /></li>)}</ul>}
    </div>
  )
}
