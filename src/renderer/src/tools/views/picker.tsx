import { ArrowLeftRight, Pipette, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { contrast, formats, parseColor, shades, toHex, toOklch, type Rgb } from '@shared/lib/color'
import { CopyBtn, cx, IconBtn, Input, Kbd, Panel } from '../../kit'
import { api } from '../../lib/bridge'
import { useEvent, useSaved } from '../../lib/hooks'
import { attempt, copy, useApp } from '../../lib/store'

const STEP = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
function ColorIn({ value, onChange, label }: { value: Rgb; onChange: (c: Rgb) => void; label: string }) {
  const [d, set] = useState<string | null>(null)
  const bad = d !== null && !parseColor(d)
  return <span className="colorin"><input type="color" className="colorbox" aria-label={`${label} 고르기`} value={toHex(value).toLowerCase()} onChange={(e) => onChange(parseColor(e.target.value)!)} /><Input mono aria-label={label} aria-invalid={bad} value={d ?? toHex(value)} onChange={(e) => { set(e.target.value); const c = parseColor(e.target.value); if (c) onChange(c) }} onFocus={(e) => e.target.select()} onBlur={() => set(null)} /></span>
}
export default function Picker() {
  const hot = useApp((s) => s.settings!.hotkeys.picker)
  const [hex, setHex] = useSaved('picker.color', '#0B6A50')
  const [other, setOther] = useSaved('picker.other', '#FFFFFF')
  const [list, setList] = useState<string[]>([])
  const load = useCallback(() => void api.capture.colors().then(setList), [])
  useEffect(load, [load])
  useEvent('picked', (p) => { setHex(p.hex); load() })
  const rgb = parseColor(hex)!
  const bg = parseColor(other)!
  const ratio = contrast(rgb, bg)
  const L = toOklch(rgb)[0]
  const ramp = shades(rgb)
  const near = ramp.reduce((b, c, i) => (Math.abs(toOklch(c)[0] - L) < Math.abs(toOklch(ramp[b])[0] - L) ? i : b), 0)
  const tests: [string, number][] = [['본문 글자', 4.5], ['큰 글자·아이콘', 3], ['아주 또렷하게', 7]]
  return (
    <div className="stack">
      <div className="snapbar"><button type="button" className="snapbtn main" onClick={() => void attempt(api.capture.start('picker'))}><Pipette size={26} strokeWidth={1.6} /><b>화면에서 색 뽑기</b>{hot && <Kbd keys={hot} />}</button>
        <div className="picked" style={{ background: hex, color: L > 0.66 ? '#17221d' : '#fff' }}><strong>{hex}</strong></div></div>
      {list.length > 0 && <div className="row"><ul className="swatches">{list.map((c) => <li key={c}><button type="button" title={c} aria-label={c} aria-pressed={c === hex} style={{ background: c }} onClick={() => setHex(c)} /></li>)}</ul><IconBtn icon={Trash2} label="뽑은 색 비우기" onClick={() => void api.capture.clearColors().then(load)} /></div>}
      <div className="cols2"><Panel title="색 코드" actions={<ColorIn label="색" value={rgb} onChange={(c) => setHex(toHex(c))} />} flush><div className="out">{formats(rgb).map(([n, v]) => <div className="outrow" key={n}><span>{n}</span><strong className="mono sel">{v}</strong><CopyBtn text={v} /></div>)}</div></Panel>
        <Panel title="글자로 읽히나요?" actions={<span className="row"><ColorIn label="바탕색" value={bg} onChange={(c) => setOther(toHex(c))} /><IconBtn icon={ArrowLeftRight} label="글자색과 바탕색 바꾸기" onClick={() => { setHex(other); setOther(hex) }} /></span>}><div className="stack"><div className="contrast" style={{ background: other, color: hex }}><b>다람쥐 헌 쳇바퀴</b><span>작은 글자는 이렇게 보여요. 0123456789</span></div><div className="row between"><strong className="big-num tnum">{ratio.toFixed(2)}<small> : 1</small></strong><ul className="stack tight">{tests.map(([n, min]) => <li key={n} className="row between"><span className="small">{n}</span><span className={cx('tag', ratio >= min ? 'ok' : 'no')}>{ratio >= min ? '괜찮아요' : `부족해요 (${min} 이상)`}</span></li>)}</ul></div></div></Panel></div>
      <Panel title="밝기 단계" actions={<CopyBtn label="CSS로 복사" text={ramp.map((c, i) => `--color-${STEP[i]}: ${toHex(c).toLowerCase()};`).join('\n')} />}><div className="ramp">{ramp.map((c, i) => <button type="button" key={i} className={cx(i === near && 'on')} style={{ background: toHex(c), color: toOklch(c)[0] > 0.66 ? '#17221d' : '#fff' }} title={`${toHex(c)} 복사`} onClick={() => void copy(toHex(c), `${toHex(c)} 복사했어요`)}><b>{STEP[i]}</b><span>{toHex(c).slice(1)}</span></button>)}</div></Panel>
    </div>
  )
}
