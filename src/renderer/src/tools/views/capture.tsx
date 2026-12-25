import { ArrowUpRight, Circle, Copy, Crop, Grid2x2X, Highlighter, ListOrdered, Minus, Monitor, MousePointer2, Pencil, Pin, Redo2, Save, ScanText, Square, SquareDashedMousePointer, Trash2, Type, Undo2, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ago, safeName, stamp } from '@shared/lib/format'
import { IMAGE_EXT } from '@shared/tools'
import type { CaptureItem } from '@shared/types'
import { Button, cx, Drop, IconBtn, Kbd, Seg } from '../../kit'
import { api } from '../../lib/bridge'
import { useEvent, usePaste, usePayload, useSaved, useTool } from '../../lib/hooks'
import { attempt, openTool, toast, useApp } from '../../lib/store'
import { bounds, hitTest, moveShape, paint, textSize, toPng, type Doc, type Shape, type ShapeKind } from '../parts/annotate'
import { decode, readImage } from '../parts/image'

type Tool = 'move' | 'crop' | ShapeKind
const TOOLS: [Tool, string, string, typeof Crop][] = [['move', '고르기·옮기기', 'V', MousePointer2], ['arrow', '화살표', 'A', ArrowUpRight], ['rect', '네모', 'R', Square], ['oval', '동그라미', 'O', Circle], ['line', '선', 'L', Minus], ['pen', '펜', 'P', Pencil], ['mark', '형광펜', 'H', Highlighter], ['text', '글', 'T', Type], ['num', '번호', 'N', ListOrdered], ['mosaic', '모자이크', 'M', Grid2x2X], ['crop', '자르기', 'C', Crop]]
const COLORS = ['#E5322D', '#FFCD1C', '#12A150', '#1F7AE0', '#17221D', '#FFFFFF']

function Editor({ img, name, onClose }: { img: ImageBitmap; name: string; onClose: () => void }) {
  const { active } = useTool()
  const full = { x: 0, y: 0, w: img.width, h: img.height }
  const [hist, setHist] = useState<{ list: Doc[]; at: number }>({ list: [{ crop: full, shapes: [] }], at: 0 })
  const [pen, setPen] = useSaved('capture.pen', { tool: 'arrow' as Tool, color: COLORS[0], size: 3 })
  const [draft, setDraft] = useState<Shape | null>(null)
  const [cut, setCut] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const [sel, setSel] = useState('')
  const [typing, setTyping] = useState<Shape | null>(null)
  const [moving, setMoving] = useState<{ dx: number; dy: number } | null>(null)
  const [zoom, setZoom] = useState(1)
  const stage = useRef<HTMLDivElement>(null)
  const cv = useRef<HTMLCanvasElement>(null)
  const from = useRef({ x: 0, y: 0 })
  const doc = hist.list[hist.at]
  const push = useCallback((d: Doc) => setHist((h) => ({ list: [...h.list.slice(0, h.at + 1), d], at: h.at + 1 })), [])
  const step = (d: number) => { setSel(''); setHist((h) => ({ ...h, at: Math.max(0, Math.min(h.list.length - 1, h.at + d)) })) }
  const picked = doc.shapes.find((s) => s.id === sel)

  useLayoutEffect(() => {
    const fit = () => { const b = stage.current!; setZoom(Math.min(1, (b.clientWidth - 32) / doc.crop.w, (b.clientHeight - 32) / doc.crop.h)) }
    fit()
    const o = new ResizeObserver(fit)
    o.observe(stage.current!)
    return () => o.disconnect()
  }, [doc.crop.w, doc.crop.h])
  useEffect(() => {
    const c = cv.current!
    if (c.width !== doc.crop.w || c.height !== doc.crop.h) { c.width = doc.crop.w; c.height = doc.crop.h }
    const g = c.getContext('2d')!
    g.clearRect(0, 0, c.width, c.height)
    let shapes = typing ? doc.shapes.filter((s) => s.id !== typing.id) : doc.shapes
    if (moving && sel) shapes = shapes.map((s) => (s.id === sel ? moveShape(s, moving.dx, moving.dy) : s))
    paint(g, img, { crop: doc.crop, shapes: draft ? [...shapes, draft] : shapes })
    const s = shapes.find((x) => x.id === sel)
    if (s) { const b = bounds(s); const p = 4 / zoom + s.size; g.save(); g.translate(-doc.crop.x, -doc.crop.y); g.strokeStyle = '#1f7ae0'; g.lineWidth = 1.5 / zoom; g.setLineDash([5 / zoom, 4 / zoom]); g.strokeRect(b.x - p, b.y - p, b.w + p * 2, b.h + p * 2); g.restore() }
    if (cut) { g.save(); g.fillStyle = 'rgb(8 24 18 / .55)'; g.beginPath(); g.rect(0, 0, c.width, c.height); g.rect(cut.x - doc.crop.x, cut.y - doc.crop.y, cut.w, cut.h); g.fill('evenodd'); g.strokeStyle = '#ffcd1c'; g.lineWidth = 2 / zoom; g.strokeRect(cut.x - doc.crop.x, cut.y - doc.crop.y, cut.w, cut.h); g.restore() }
  }, [img, doc, draft, cut, sel, moving, typing, zoom])

  const spot = (e: { clientX: number; clientY: number }) => { const b = cv.current!.getBoundingClientRect(); return { x: (e.clientX - b.left) / zoom + doc.crop.x, y: (e.clientY - b.top) / zoom + doc.crop.y } }
  const finishText = (keep = true) => {
    if (!typing) return
    const t = typing
    setTyping(null)
    const rest = doc.shapes.filter((s) => s.id !== t.id)
    const old = doc.shapes.find((s) => s.id === t.id)
    if (!keep || (old && old.text === t.text)) return
    if (t.text?.trim()) push({ ...doc, shapes: [...rest, t] })
    else if (old) push({ ...doc, shapes: rest })
  }
  const down = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    if (typing) { finishText(); return }
    const p = spot(e)
    from.current = p
    const base = { id: crypto.randomUUID(), color: pen.color, size: pen.size, x: p.x, y: p.y, x2: p.x, y2: p.y }
    const hit = hitTest(doc.shapes, p.x, p.y, 6 / zoom)
    if (pen.tool === 'move') { setSel(hit?.id ?? ''); if (hit) { e.currentTarget.setPointerCapture(e.pointerId); setMoving({ dx: 0, dy: 0 }) } return }
    if (pen.tool === 'text') { e.preventDefault(); setTyping(hit?.kind === 'text' ? hit : { ...base, y: p.y - textSize({ ...base, kind: 'text' }) * 0.7, kind: 'text', text: '' }); return }
    if (pen.tool === 'num') { push({ ...doc, shapes: [...doc.shapes, { ...base, kind: 'num', n: Math.max(0, ...doc.shapes.map((s) => s.n ?? 0)) + 1 }] }); return }
    e.currentTarget.setPointerCapture(e.pointerId)
    setSel('')
    if (pen.tool === 'crop') setCut({ x: p.x, y: p.y, w: 0, h: 0 })
    else setDraft({ ...base, kind: pen.tool, ...(pen.tool === 'pen' || pen.tool === 'mark' ? { pts: [[p.x, p.y]] as [number, number][] } : {}) })
  }
  const move = (e: React.PointerEvent) => {
    if (!e.buttons) return
    const p = spot(e)
    const f = from.current
    if (moving) return setMoving({ dx: p.x - f.x, dy: p.y - f.y })
    if (cut) {
      const c = doc.crop
      const [x1, x2] = [f.x, p.x].map((v) => Math.min(c.x + c.w, Math.max(c.x, v))).sort((a, b) => a - b)
      const [y1, y2] = [f.y, p.y].map((v) => Math.min(c.y + c.h, Math.max(c.y, v))).sort((a, b) => a - b)
      return setCut({ x: Math.round(x1), y: Math.round(y1), w: Math.round(x2 - x1), h: Math.round(y2 - y1) })
    }
    if (!draft) return
    if (draft.pts) return setDraft({ ...draft, pts: draft.kind === 'mark' && e.shiftKey ? [draft.pts[0], [p.x, draft.pts[0][1]]] : [...draft.pts, [p.x, p.y]] })
    let [x2, y2] = [p.x, p.y]
    if (e.shiftKey) {
      const [dx, dy] = [x2 - f.x, y2 - f.y]
      if (draft.kind === 'arrow' || draft.kind === 'line') { const a = (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI) / 4; const l = Math.hypot(dx, dy); [x2, y2] = [f.x + Math.cos(a) * l, f.y + Math.sin(a) * l] } else { const m = Math.max(Math.abs(dx), Math.abs(dy)); [x2, y2] = [f.x + Math.sign(dx) * m, f.y + Math.sign(dy) * m] }
    }
    setDraft({ ...draft, x2, y2 })
  }
  const up = () => {
    if (moving) { if (sel && Math.hypot(moving.dx, moving.dy) > 1) push({ ...doc, shapes: doc.shapes.map((s) => (s.id === sel ? moveShape(s, moving.dx, moving.dy) : s)) }); setMoving(null) }
    if (cut && (cut.w < 8 || cut.h < 8)) setCut(null)
    if (draft) { if (draft.pts || Math.hypot(draft.x2 - draft.x, draft.y2 - draft.y) > 4 / zoom) push({ ...doc, shapes: [...doc.shapes, draft] }); setDraft(null) }
  }
  const applyCut = () => { if (cut) { push({ ...doc, crop: cut }); setCut(null); setPen((p) => ({ ...p, tool: 'arrow' })) } }
  const style = (p: Partial<typeof pen>) => { setPen((o) => ({ ...o, ...p })); if (picked && (p.color || p.size)) push({ ...doc, shapes: doc.shapes.map((s) => (s.id === sel ? { ...s, ...(p.color ? { color: p.color } : {}), ...(p.size ? { size: p.size } : {}) } : s)) }) }
  const remove = () => { if (sel) { push({ ...doc, shapes: doc.shapes.filter((s) => s.id !== sel) }); setSel('') } }
  const png = () => toPng(img, doc)
  const copy = () => attempt(async () => { await api.files.copyImage(await png()); toast('그림을 복사했어요. Ctrl+V로 붙여 넣으세요') })
  const save = () => attempt(async () => { const p = await api.files.save({ name: `${safeName(name)}.png`, data: await png(), ask: true, sub: '캡처' }); if (p) toast('저장했어요', 'ok', { label: '폴더 보기', run: () => void api.files.reveal(p) }) })
  const keys = useRef<(e: KeyboardEvent) => void>(() => {})
  keys.current = (e) => {
    if ((e.target as HTMLElement).closest('textarea, input, dialog')) return
    if (e.ctrlKey && e.code === 'KeyZ') { e.preventDefault(); return step(e.shiftKey ? 1 : -1) }
    if (e.ctrlKey && e.code === 'KeyY') { e.preventDefault(); return step(1) }
    if (e.ctrlKey && e.code === 'KeyC') { e.preventDefault(); return void copy() }
    if (e.ctrlKey && e.code === 'KeyS') { e.preventDefault(); return void save() }
    if (e.ctrlKey || e.altKey) return
    if (e.key === 'Delete' || e.key === 'Backspace') return remove()
    if (e.key === 'Enter' && cut) return applyCut()
    if (e.key === 'Escape') { setCut(null); setSel(''); setDraft(null); return }
    const t = TOOLS.find((x) => e.code === `Key${x[2]}`)
    if (t) { setPen((p) => ({ ...p, tool: t[0] })); setCut(null) }
  }
  useEffect(() => { if (!active) return; const h = (e: KeyboardEvent) => keys.current(e); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [active])
  return (
    <div className="editor">
      <div className="ed-bar" role="toolbar" aria-label="그리기 도구">
        <span className="ed-tools">{TOOLS.map(([id, n, k, I]) => <button key={id} type="button" aria-label={n} aria-pressed={pen.tool === id} title={`${n} (${k})`} className={cx(pen.tool === id && 'on')} onClick={() => { finishText(); setPen((p) => ({ ...p, tool: id })); if (id !== 'crop') setCut(null); if (id !== 'move') setSel('') }}><I size={18} strokeWidth={1.8} /></button>)}</span>
        <span className="ed-colors">{COLORS.map((c) => <button key={c} type="button" aria-label={`색 ${c}`} aria-pressed={pen.color === c} className={cx(pen.color === c && 'on')} style={{ background: c }} onClick={() => style({ color: c })} />)}<input type="color" aria-label="다른 색" title="다른 색" value={pen.color.toLowerCase()} onChange={(e) => style({ color: e.target.value.toUpperCase() })} /></span>
        <span className="ed-size" role="radiogroup" aria-label="굵기">{[1, 3, 5, 9].map((s) => <button key={s} type="button" role="radio" aria-checked={pen.size === s} aria-label={`굵기 ${s}`} className={cx(pen.size === s && 'on')} onClick={() => style({ size: s })}><i style={{ height: s + 1 }} /></button>)}</span>
        <span className="row"><IconBtn icon={Undo2} label="되돌리기 (Ctrl+Z)" disabled={!hist.at} onClick={() => step(-1)} /><IconBtn icon={Redo2} label="다시 하기 (Ctrl+Y)" disabled={hist.at === hist.list.length - 1} onClick={() => step(1)} />{picked && <IconBtn icon={Trash2} label="고른 것 지우기 (Delete)" onClick={remove} />}</span>
      </div>
      <div className="ed-stage" ref={stage}><div className="ed-paper" style={{ width: doc.crop.w * zoom, height: doc.crop.h * zoom }}>
        <canvas ref={cv} aria-label="그려 넣을 그림" className={pen.tool === 'move' ? 'mv' : pen.tool === 'text' ? 'tx' : ''} onPointerDown={down} onPointerMove={move} onPointerUp={up} onDoubleClick={(e) => { const p = spot(e); const h = hitTest(doc.shapes, p.x, p.y, 6 / zoom); if (h?.kind === 'text') setTyping(h) }} />
        {typing && <textarea autoFocus aria-label="넣을 글" className="ed-text" value={typing.text} style={{ left: (typing.x - doc.crop.x) * zoom, top: (typing.y - doc.crop.y) * zoom, color: typing.color, fontSize: textSize(typing) * zoom, width: Math.max(80, bounds({ ...typing, text: typing.text + '가나' }).w * zoom), height: bounds(typing).h * zoom }} onChange={(e) => setTyping({ ...typing, text: e.target.value })} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') finishText(); if (e.key === 'Enter' && e.ctrlKey) finishText() }} onBlur={() => finishText()} />}
      </div></div>
      <div className="ed-foot">{cut && cut.w > 7 ? <><span className="tnum">{cut.w}×{cut.h}</span><Button kind="primary" onClick={applyCut}>이대로 자르기</Button><Button onClick={() => setCut(null)}>취소</Button></>
        : <><span className="muted small tnum">{doc.crop.w}×{doc.crop.h}{zoom < 1 && `, ${Math.round(zoom * 100)}%로 보는 중`}</span><span className="grow" /><Button kind="ghost" icon={ScanText} onClick={() => void png().then((p) => openTool('ocr', { png: p }))}>글자 추출</Button><Button kind="ghost" icon={Pin} onClick={() => void attempt(png().then((p) => api.capture.pin(p)))}>화면에 고정</Button><Button icon={Save} onClick={() => void save()}>저장</Button><Button kind="primary" icon={Copy} onClick={() => void copy()}>복사</Button><IconBtn icon={X} label="편집 닫기" onClick={onClose} /></>}</div>
    </div>
  )
}
function Shot({ c, onOpen, onDrop }: { c: CaptureItem; onOpen: () => void; onDrop: () => void }) {
  const [url, set] = useState('')
  useEffect(() => { let on = true; void api.files.url(c.path).then((u) => on && set(u)); return () => { on = false } }, [c.path])
  return <li className="shot"><button type="button" onClick={onOpen} title="열어서 그려 넣기">{url && <img src={url} alt="" loading="lazy" draggable onDragStart={(e) => { e.preventDefault(); void api.files.drag(c.path) }} />}</button><div><small className="clip tnum">{ago(c.at)}, {c.w}×{c.h}</small><IconBtn icon={Copy} size={14} label="복사" onClick={() => void attempt(async () => { await api.files.copyImage(await api.capture.read(c.id)); toast('그림을 복사했어요') })} /><IconBtn icon={Trash2} size={14} label="기록에서 지우기" onClick={onDrop} /></div></li>
}
export default function Capture() {
  const hot = useApp((s) => s.settings!.hotkeys)
  const [delay, setDelay] = useState(0)
  const [list, setList] = useState<CaptureItem[]>([])
  const [open, setOpen] = useState<{ img: ImageBitmap; name: string; key: string } | null>(null)
  const load = useCallback(() => void api.capture.list().then(setList), [])
  useEffect(load, [load])
  useEvent('captured', load)
  const show = (p: Promise<ImageBitmap>, name: string) => attempt(async () => setOpen({ img: await p, name, key: crypto.randomUUID() }))
  const blob = (b: Uint8Array) => decode(new Blob([b as BlobPart]))
  const item = (id: string) => show(api.capture.read(id).then(blob), `캡처 ${stamp(new Date(Number(id.split('_')[0])))}`)
  const file = (p: string) => show(readImage(p), `${p.split(/[\\/]/).pop()!.replace(/\.[^.]+$/, '')}_편집`)
  usePayload((p) => { if (p.captureId) void item(p.captureId); else if (p.png) void show(blob(p.png), `그림 ${stamp()}`); else if (p.paths?.[0]) void file(p.paths[0]) })
  usePaste((f) => { const i = f.find((x) => x.type.startsWith('image/')); if (i) void show(decode(i), `그림 ${stamp()}`) })
  if (open) return <Editor key={open.key} img={open.img} name={open.name} onClose={() => { setOpen(null); load() }} />
  return (
    <div className="stack">
      <div className="snapbar"><button type="button" className="snapbtn main" onClick={() => void attempt(api.capture.start('capture', delay))}><SquareDashedMousePointer size={26} strokeWidth={1.6} /><b>영역이나 창 찍기</b>{hot.capture && <Kbd keys={hot.capture} />}</button>
        <button type="button" className="snapbtn" onClick={() => void attempt(async () => { await item((await api.capture.full(delay)).id) })}><Monitor size={26} strokeWidth={1.6} /><b>전체 화면 찍기</b>{hot.captureFull && <Kbd keys={hot.captureFull} />}</button>
        <div className="snapopt"><span className="field-label">찍기 전에 기다리기</span><Seg label="찍기 전에 기다리기" value={delay} onChange={setDelay} options={[{ value: 0, label: '바로' }, { value: 3, label: '3초' }, { value: 5, label: '5초' }, { value: 10, label: '10초' }]} /><small className="muted">메뉴를 펼친 모습을 찍을 때 좋아요</small></div></div>
      <Drop compact multi={false} exts={IMAGE_EXT} onPaths={(p) => void file(p[0])} title="다른 그림에 그려 넣기" hint="파일을 놓거나 Ctrl+V로 붙여 넣으세요" />
      {list.length > 0 && <section><h3 className="sect">최근에 찍은 것 <small>마지막 40장을 이 PC에만 보관해요</small></h3><ul className="shots">{list.map((c) => <Shot key={c.id} c={c} onOpen={() => void item(c.id)} onDrop={() => void api.capture.remove(c.id).then(load)} />)}</ul></section>}
    </div>
  )
}
