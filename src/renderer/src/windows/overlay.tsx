// 얼린 화면 위에서 영역·색·길이를 고르는 창. 반응이 늦으면 안 되므로 리액트 없이 캔버스로 직접 그린다.
import type { OverlayInit, Rect } from '@shared/types'
import { api, on } from '../lib/bridge'
import './overlay.css'

type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
const root = document.getElementById('root')!
root.innerHTML = '<canvas id="view"></canvas><div id="bar" hidden></div><div id="hint"></div>'
const view = document.querySelector<HTMLCanvasElement>('#view')!
const bar = document.querySelector<HTMLDivElement>('#bar')!
const hint = document.querySelector<HTMLDivElement>('#hint')!
const ctx = view.getContext('2d', { alpha: false })!

let init: OverlayInit
let shot: OffscreenCanvas
let shotCtx: OffscreenCanvasRenderingContext2D
let k = 1 // 화면 1점에 든 실제 픽셀 수
let cur = { x: -99, y: -99 }
let sel: Rect | null = null
let hover: OverlayInit['windows'][number] | null = null
let drag: { kind: 'new' | 'move' | Handle; sx: number; sy: number; base: Rect } | null = null
let locked = false
let busy = false

const HINTS = {
  capture: '끌어서 영역을 고르거나, 창을 클릭하세요 · 전체는 Enter · 취소는 Esc', ocr: '글자가 있는 곳을 끌어서 고르세요 · 취소는 Esc', picker: '원하는 색을 클릭하세요 · 방향키로 한 칸씩 · 취소는 Esc',
  measure: '끌어서 크기를 재세요 · Shift로 똑바로 · 끝내려면 Esc', record: '녹화할 영역을 끌어서 고르세요 · 취소는 Esc',
}
const norm = (a: { x: number; y: number }, b: { x: number; y: number }): Rect => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) })
const clampRect = (r: Rect): Rect => { const x = Math.max(0, r.x); const y = Math.max(0, r.y); return { x, y, w: Math.min(init.w, r.x + r.w) - x, h: Math.min(init.h, r.y + r.h) - y } }
const px = (r: Rect) => { const x = Math.round(r.x * k); const y = Math.round(r.y * k); return { x, y, w: Math.max(1, Math.round((r.x + r.w) * k) - x), h: Math.max(1, Math.round((r.y + r.h) * k) - y) } }

on('overlay', (o) => {
  init = o
  k = o.pw / o.w
  shot = new OffscreenCanvas(o.pw, o.ph)
  shotCtx = shot.getContext('2d', { willReadFrequently: true })!
  const src = new Uint32Array(o.pw * o.ph)
  new Uint8Array(src.buffer).set(o.pixels.subarray(0, src.byteLength))
  // BGRA → RGBA, 알파는 꽉 채운다
  for (let i = 0; i < src.length; i++) { const v = src[i]; src[i] = 0xff000000 | ((v & 0xff) << 16) | (v & 0xff00) | ((v >>> 16) & 0xff) }
  shotCtx.putImageData(new ImageData(new Uint8ClampedArray(src.buffer), o.pw, o.ph), 0, 0)
  view.width = o.pw
  view.height = o.ph
  document.body.dataset.mode = o.mode
  hint.textContent = HINTS[o.mode]
  if (o.cursor) cur = o.cursor
  else hint.hidden = true
  hover = findWindow()
  paint()
  void api.capture.show()
})

const findWindow = () => (init.mode === 'capture' || init.mode === 'record' ? (init.windows.find((w) => cur.x >= w.x && cur.y >= w.y && cur.x < w.x + w.w && cur.y < w.y + w.h) ?? null) : null)
const colorAt = (x: number, y: number) => { const d = shotCtx.getImageData(Math.min(init.pw - 1, Math.max(0, Math.floor(x * k))), Math.min(init.ph - 1, Math.max(0, Math.floor(y * k))), 1, 1).data; return '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase() }

let queued = false
function paint() {
  if (queued || !init) return
  queued = true
  requestAnimationFrame(() => { queued = false; draw() })
}
function label(text: string, x: number, y: number) {
  ctx.font = `600 ${13 * k}px Pretendard, sans-serif`
  const w = ctx.measureText(text).width + 16 * k
  const h = 25 * k
  const lx = Math.min(Math.max(4, x), init.pw - w - 4)
  const ly = y < 4 ? y + h + 12 * k : y
  ctx.fillStyle = '#17221d'
  ctx.beginPath()
  ctx.roundRect(lx, ly, w, h, 6 * k)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, lx + 8 * k, ly + h / 2 + k)
}
function draw() {
  const { mode, pw, ph } = init
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(shot, 0, 0)
  if (mode === 'picker') return loupe(true)
  const box = sel ?? (!drag && hover ? clampRect(hover) : null)
  if (mode !== 'measure') {
    ctx.fillStyle = 'rgb(8 24 18 / .5)'
    ctx.fillRect(0, 0, pw, ph)
  }
  if (box && box.w > 0 && box.h > 0) {
    const r = px(box)
    if (mode !== 'measure') ctx.drawImage(shot, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h)
    else { ctx.fillStyle = 'rgb(11 106 80 / .18)'; ctx.fillRect(r.x, r.y, r.w, r.h) }
    ctx.lineWidth = 2 * k
    ctx.strokeStyle = sel ? '#ffcd1c' : '#fff'
    ctx.setLineDash(sel ? [] : [8 * k, 6 * k])
    ctx.strokeRect(r.x - k, r.y - k, r.w + 2 * k, r.h + 2 * k)
    ctx.setLineDash([])
    const diag = mode === 'measure' ? `  대각선 ${Math.round(Math.hypot(r.w, r.h))}` : ''
    label(`${r.w} × ${r.h}${diag}${!sel && hover ? '  ' + hover.title.slice(0, 40) : ''}`, r.x, r.y - 33 * k)
    if (locked) {
      ctx.fillStyle = '#ffcd1c'
      for (const [hx, hy] of handles(box)) { ctx.beginPath(); ctx.arc(hx * k, hy * k, 5 * k, 0, 7); ctx.fill() }
    }
  }
  if (!locked && !hint.hidden) loupe(false)
}
function loupe(big: boolean) {
  const n = big ? 15 : 11
  const cell = (big ? 11 : 9) * k
  const size = n * cell
  const [cx, cy] = [Math.floor(cur.x * k), Math.floor(cur.y * k)]
  let x = cx + 24 * k
  let y = cy + 24 * k
  const foot = 30 * k
  if (x + size > init.pw) x = cx - 24 * k - size
  if (y + size + foot > init.ph) y = cy - 24 * k - size - foot
  const hex = colorAt(cur.x, cur.y)
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x, y, size, size + foot, 10 * k)
  ctx.fillStyle = '#17221d'
  ctx.fill()
  ctx.clip()
  const half = (n - 1) / 2
  ctx.drawImage(shot, cx - half, cy - half, n, n, x, y, size, size)
  ctx.strokeStyle = 'rgb(0 0 0 / .18)'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let i = 1; i < n; i++) { ctx.moveTo(x + i * cell, y); ctx.lineTo(x + i * cell, y + size); ctx.moveTo(x, y + i * cell); ctx.lineTo(x + size, y + i * cell) }
  ctx.stroke()
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 3 * k
  ctx.strokeRect(x + half * cell, y + half * cell, cell, cell)
  ctx.strokeStyle = '#17221d'
  ctx.lineWidth = 1.2 * k
  ctx.strokeRect(x + half * cell, y + half * cell, cell, cell)
  ctx.fillStyle = hex
  ctx.fillRect(x + 8 * k, y + size + 8 * k, 14 * k, 14 * k)
  ctx.fillStyle = '#fff'
  ctx.font = `600 ${13 * k}px Pretendard, sans-serif`
  ctx.textBaseline = 'middle'
  ctx.fillText(big ? hex : `${cx}, ${cy}`, x + 29 * k, y + size + 15.5 * k)
  ctx.restore()
  ctx.strokeStyle = 'rgb(255 255 255 / .8)'
  ctx.lineWidth = 1.5 * k
  ctx.beginPath()
  ctx.roundRect(x, y, size, size + foot, 10 * k)
  ctx.stroke()
}

const handles = (r: Rect): [number, number, Handle][] => [[r.x, r.y, 'nw'], [r.x + r.w / 2, r.y, 'n'], [r.x + r.w, r.y, 'ne'], [r.x + r.w, r.y + r.h / 2, 'e'], [r.x + r.w, r.y + r.h, 'se'], [r.x + r.w / 2, r.y + r.h, 's'], [r.x, r.y + r.h, 'sw'], [r.x, r.y + r.h / 2, 'w']]
const hit = (x: number, y: number): Handle | 'move' | null => {
  if (!sel || !locked) return null
  for (const [hx, hy, h] of handles(sel)) if (Math.hypot(hx - x, hy - y) < 11) return h
  return x > sel.x && y > sel.y && x < sel.x + sel.w && y < sel.y + sel.h ? 'move' : null
}

const TOOLS: [string, string, string][] = [['copy', '복사', 'Ctrl+C'], ['save', '저장', 'Ctrl+S'], ['edit', '그려 넣기', 'E'], ['ocr', '글자 추출', 'T'], ['pin', '화면에 고정', 'P'], ['cancel', '취소', 'Esc']]
bar.innerHTML = TOOLS.map(([id, name, key]) => `<button data-a="${id}" title="${key}" class="${id}">${name}</button>`).join('')
bar.addEventListener('click', (e) => { const a = (e.target as HTMLElement).dataset.a; if (a) void act(a) })
function placeBar() {
  bar.hidden = !(locked && sel && init.mode === 'capture')
  if (bar.hidden || !sel) return
  const { width: w, height: h } = bar.getBoundingClientRect()
  const x = Math.min(Math.max(8, sel.x + sel.w - w), init.w - w - 8)
  const below = sel.y + sel.h + 12
  const y = below + h < init.h ? below : sel.y - h - 44 > 0 ? sel.y - h - 44 : sel.y + sel.h - h - 12
  bar.style.translate = `${x}px ${y}px`
}
async function act(a: string) {
  if (busy) return
  if (a === 'cancel') return void api.capture.cancel()
  if (!sel) return
  busy = true
  const r = px(clampRect(sel))
  const out = new OffscreenCanvas(r.w, r.h)
  out.getContext('2d')!.drawImage(shot, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h)
  const png = new Uint8Array(await (await out.convertToBlob({ type: 'image/png' })).arrayBuffer())
  await api.capture.finish(a as 'copy', png, { x: sel.x, y: sel.y }).catch(() => (busy = false))
}

view.addEventListener('pointerdown', (e) => {
  if (e.button === 2) { if (sel) { sel = null; locked = false; placeBar(); paint() } else void api.capture.cancel(); return }
  if (e.button !== 0) return
  cur = { x: e.clientX, y: e.clientY }
  if (init.mode === 'picker') return void api.capture.picked(colorAt(cur.x, cur.y))
  view.setPointerCapture(e.pointerId)
  const h = hit(cur.x, cur.y)
  if (h) drag = { kind: h, sx: cur.x, sy: cur.y, base: { ...sel! } }
  else { sel = null; locked = false; drag = { kind: 'new', sx: cur.x, sy: cur.y, base: { x: cur.x, y: cur.y, w: 0, h: 0 } } }
  placeBar()
  paint()
})
view.addEventListener('pointermove', (e) => {
  cur = { x: e.clientX, y: e.clientY }
  hint.hidden = false
  if (drag) {
    const { sx, sy, base: b, kind } = drag
    let [dx, dy] = [cur.x - sx, cur.y - sy]
    if (kind === 'new') {
      if (e.shiftKey) { if (init.mode === 'measure') { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0 } else { const s = Math.max(Math.abs(dx), Math.abs(dy)); dx = Math.sign(dx) * s; dy = Math.sign(dy) * s } }
      if (Math.hypot(dx, dy) > 4) sel = norm({ x: sx, y: sy }, { x: sx + dx, y: sy + dy })
    } else if (kind === 'move') sel = { ...b, x: Math.min(Math.max(0, b.x + dx), init.w - b.w), y: Math.min(Math.max(0, b.y + dy), init.h - b.h) }
    else {
      const l = b.x + (kind.includes('w') ? dx : 0)
      const r = b.x + b.w + (kind.includes('e') ? dx : 0)
      const t = b.y + (kind.includes('n') ? dy : 0)
      const o = b.y + b.h + (kind.includes('s') ? dy : 0)
      sel = norm({ x: l, y: t }, { x: r, y: o })
    }
    placeBar()
  } else {
    hover = locked ? null : findWindow()
    const h = hit(cur.x, cur.y)
    view.style.cursor = !h ? 'crosshair' : h === 'move' ? 'move' : ({ nw: 'nwse', se: 'nwse', ne: 'nesw', sw: 'nesw', n: 'ns', s: 'ns', e: 'ew', w: 'ew' } as Record<string, string>)[h] + '-resize'
  }
  paint()
})
view.addEventListener('pointerleave', () => { if (!drag) { hint.hidden = true; hover = null; paint() } })
view.addEventListener('pointerup', (e) => {
  if (!drag) return
  const made = drag.kind === 'new'
  drag = null
  if (made && !sel && hover) sel = clampRect(hover)
  if (!sel) return paint()
  sel = clampRect(sel)
  if (init.mode === 'measure') { const r = px(sel); void api.capture.measured(r.w, r.h); return paint() }
  if (init.mode === 'ocr') return void act('ocr')
  if (init.mode === 'record') { if (sel.w > 30 && sel.h > 30) void api.capture.area(px(sel)); else sel = null; return paint() }
  locked = true
  hover = null
  placeBar()
  if (e.shiftKey && made) void act('copy')
  paint()
})
view.addEventListener('dblclick', () => { if (locked) void act('copy') })
view.addEventListener('contextmenu', (e) => e.preventDefault())
window.addEventListener('keydown', (e) => {
  const step = e.shiftKey ? 10 : 1
  const move = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key]
  if (e.key === 'Escape') return void api.capture.cancel()
  if (move) {
    e.preventDefault()
    if (init.mode === 'picker') cur = { x: cur.x + (move[0] * step) / k, y: cur.y + (move[1] * step) / k }
    else if (sel && e.altKey) sel = clampRect({ ...sel, w: Math.max(1, sel.w + (move[0] * step) / k), h: Math.max(1, sel.h + (move[1] * step) / k) })
    else if (sel) sel = { ...sel, x: Math.min(Math.max(0, sel.x + (move[0] * step) / k), init.w - sel.w), y: Math.min(Math.max(0, sel.y + (move[1] * step) / k), init.h - sel.h) }
    placeBar()
    return paint()
  }
  if (e.key === 'Enter' && init.mode === 'picker') return void api.capture.picked(colorAt(cur.x, cur.y))
  if (init.mode !== 'capture') return
  if (e.key === 'Enter' && !sel) { sel = { x: 0, y: 0, w: init.w, h: init.h }; locked = true; placeBar(); return paint() }
  if (!sel) return
  if (e.key === 'Enter' || (e.ctrlKey && e.code === 'KeyC')) return void act('copy')
  if (e.ctrlKey && e.code === 'KeyS') { e.preventDefault(); return void act('save') }
  if (!e.ctrlKey) { const a = { KeyE: 'edit', KeyT: 'ocr', KeyP: 'pin' }[e.code]; if (a) void act(a) }
})
window.bridge.overlayReady()
