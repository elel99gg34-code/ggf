// 작업 화면: 확대·이동, 장면 그리기, 덧그리기(선택 틀·안내선·눈금자), 포인터 이벤트를 도구로 전달
import { clamp, debounce } from '../core/util.js';
import { apply, corners, invert, mul, nodeBounds, nodeMatrix } from '../core/geometry.js';
import { walk } from '../core/doc.js';
import { hitTest, renderPage, sweepCache } from '../core/render.js';
import { onAssetReady } from '../core/assets.js';
import { onFontsLoaded } from '../core/fonts.js';
import { onLibrary } from '../core/vector.js';
import { bendPoint } from '../core/lines.js';
import { selectionBox } from './actions.js';

export const ACCENT = '#ff5a3c'; export const GUIDE = '#00b8ff'; const RULER = 22;
const CURSORS = ['ns-resize', 'nesw-resize', 'ew-resize', 'nwse-resize'];
/** 요소마다 쓸 수 있는 손잡이 */
export function handlesFor(n) {
  if (!n || n.locked) return [];
  const corner = ['nw', 'ne', 'se', 'sw'];
  switch (n.type) {
    case 'line': return ['a', 'b', ...(n.kind === 'straight' || n.kind === 'curve' ? ['bend'] : [])];
    case 'text': return n.vertical || n.bend ? corner : [...corner, 'e', 'w'];
    case 'svg': case 'qr': case 'group': return corner;
    default: return [...corner, 'n', 'e', 's', 'w'];
  }
}
export const HANDLE = { nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0] };

export class Stage {
  constructor(host, store, prefs) {
    this.host = host; this.store = store; this.prefs = prefs;
    this.scene = host.appendChild(Object.assign(document.createElement('canvas'), { className: 'scene' }));
    this.over = host.appendChild(Object.assign(document.createElement('canvas'), { className: 'overlay', tabIndex: 0 }));
    this.over.setAttribute('aria-label', '작업 화면');
    this.view = { z: 1, x: 0, y: 0 }; this.fit = true; this.cache = new Map(); this.hide = new Set(); this.cell = null; this.lines = []; this.hover = null; this.fast = false; this.marquee = null;
    this.tool = null; this.flags = { scene: true, over: true }; this.frame = 0; this.listeners = { view: new Set(), draw: new Set() };
    this.settle = debounce(() => { this.fast = false; this.invalidate(); }, 140);
    this.calm = true; this.rest = debounce(() => { this.calm = true; this.invalidate(); }, 180); // 손을 멈추면 거칠게 그린 것을 또렷하게
    this.pointer = { x: 0, y: 0, inside: false };
    this.bind();
    store.on('doc', () => { this.calm = false; this.rest(); this.invalidate(); }); store.on('sel', () => this.invalidate('over')); store.on('page', () => { this.hover = null; this.lines = []; this.invalidate(); });
    store.on('load', () => { this.cache.clear(); this.fit = true; this.zoomFit(); });
    store.on('settled', () => { this.fast = false; this.invalidate(); this.sweep(); });
    onAssetReady(() => this.invalidate()); onFontsLoaded(() => { store.refreshText(); this.invalidate(); }); onLibrary(() => this.invalidate());
    new ResizeObserver(() => this.resize()).observe(host); this.resize();
  }

  sweep() { const alive = new Set(); for (const p of this.store.doc.pages) { alive.add(`bg-${p.id}`); for (const n of walk(p.nodes)) alive.add(n.id); } sweepCache(this.cache, alive); }

  // ── 좌표 ──
  resize() {
    const r = this.host.getBoundingClientRect(); this.w = r.width; this.h = r.height; this.dpr = window.devicePixelRatio || 1;
    for (const c of [this.scene, this.over]) { c.width = Math.max(1, Math.round(this.w * this.dpr)); c.height = Math.max(1, Math.round(this.h * this.dpr)); }
    if (this.fit) this.zoomFit(); else this.invalidate();
  }
  toPage(sx, sy) { return [(sx - this.view.x) / this.view.z, (sy - this.view.y) / this.view.z]; }
  toScreen(x, y) { return [x * this.view.z + this.view.x, y * this.view.z + this.view.y]; }
  get tol() { return 4 / this.view.z; }
  get snapTol() { return 6 / this.view.z; }

  setView(v) { this.view = { ...this.view, ...v }; this.fast = true; this.settle(); this.invalidate(); for (const fn of this.listeners.view) fn(this.view); }
  onView(fn) { this.listeners.view.add(fn); }
  onDraw(fn) { this.listeners.draw.add(fn); }
  zoomAt(factor, sx = this.w / 2, sy = this.h / 2) { this.zoomTo(this.view.z * factor, sx, sy); }
  zoomTo(z, sx = this.w / 2, sy = this.h / 2) { z = clamp(z, 0.03, 16); const [px, py] = this.toPage(sx, sy); this.fit = false; this.setView({ z, x: sx - px * z, y: sy - py * z }); }
  get inset() { const r = this.prefs.rulers ? RULER : 0; return { l: r, t: r }; }
  zoomFit() {
    const { width: W, height: H } = this.store.size; const { l, t } = this.inset; const pad = Math.min(56, this.w * 0.06); const z = clamp(Math.min((this.w - l - pad * 2) / W, (this.h - t - pad * 2 - 12) / H), 0.03, 4);
    if (!(z > 0)) return;
    this.view = { z, x: l + (this.w - l - W * z) / 2, y: t + (this.h - t - H * z) / 2 }; this.fit = true; this.invalidate(); for (const fn of this.listeners.view) fn(this.view);
  }
  zoomRect(r) { const z = clamp(Math.min((this.w - 60) / r.w, (this.h - 60) / r.h), 0.03, 16); this.fit = false; this.setView({ z, x: this.w / 2 - (r.x + r.w / 2) * z, y: this.h / 2 - (r.y + r.h / 2) * z }); }

  // ── 그리기 ──
  invalidate(what) { if (what !== 'over') this.flags.scene = true; this.flags.over = true; if (!this.frame) this.frame = requestAnimationFrame(() => this.draw()); }
  draw() {
    this.frame = 0;
    if (this.flags.scene) { this.flags.scene = false; this.drawScene(); }
    if (this.flags.over) { this.flags.over = false; this.drawOverlay(); }
    for (const fn of this.listeners.draw) fn();
  }
  /** 다음 프레임을 기다리지 않고 바로 그린다 (시험용) */
  flush() { cancelAnimationFrame(this.frame); this.flags.scene = this.flags.over = true; this.fast = false; this.calm = true; this.draw(); }
  drawScene() {
    const g = this.scene.getContext('2d'); const { store, dpr } = this; const { z, x, y } = this.view; const { width: W, height: H } = store.size; const css = getComputedStyle(this.host);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = css.getPropertyValue('--desk') || '#1b1b1d'; g.fillRect(0, 0, this.scene.width, this.scene.height);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 24 * dpr; g.shadowOffsetY = 4 * dpr; g.fillStyle = '#ffffff'; g.fillRect(x, y, W * z, H * z); g.restore();
    const px = Math.round(x * dpr); const py = Math.round(y * dpr); const S = z * dpr;
    g.setTransform(1, 0, 0, 1, 0, 0); g.save(); g.beginPath(); g.rect(px, py, Math.round(W * S), Math.round(H * S)); g.clip();
    this.drawChecker(g, px, py, W * S, H * S);
    g.setTransform(S, 0, 0, S, px, py);
    const [vx, vy] = this.toPage(0, 0);
    const env = { S, cache: this.cache, fast: this.fast || !!store.gesture, until: performance.now() + 26, calm: this.calm, hide: this.hide, cell: this.cell, view: { x: vx, y: vy, w: this.w / z, h: this.h / z } };
    renderPage(g, store.page, store.size, env); g.restore();
    if (env.stale && !env.fast) requestAnimationFrame(() => this.invalidate());
  }
  /** 배경이 투명하면 체크무늬로 알려 준다 */
  drawChecker(g, x, y, w, h) {
    const { bg, photo } = this.store.page;
    if (photo || (typeof bg === 'string' && /^#[0-9a-f]{6}$/i.test(bg)) || (typeof bg === 'object' && bg)) return;
    const s = 9 * this.dpr; g.fillStyle = '#d9d9dd'; const x0 = Math.max(x, 0); const y0 = Math.max(y, 0); const x1 = Math.min(x + w, this.scene.width); const y1 = Math.min(y + h, this.scene.height);
    for (let j = Math.floor((y0 - y) / s); y + j * s < y1; j++) for (let i = Math.floor((x0 - x) / s); x + i * s < x1; i++) if ((i + j) % 2) g.fillRect(x + i * s, y + j * s, s, s);
  }

  drawOverlay() {
    const g = this.over.getContext('2d'); g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, this.w, this.h);
    this.drawGuides(g);
    if (this.prefs.grid) this.drawGrid(g);
    const own = this.tool?.overlay?.(g, this);
    if (own !== 'only') {
      if (this.hover && !this.store.sel.includes(this.hover) && !this.busy) { const n = this.store.siblings.find((k) => k.id === this.hover); if (n) this.outline(g, n, 1.5, 0.9); }
      this.drawSelection(g);
    }
    for (const l of this.lines) this.drawSnap(g, l);
    if (this.marquee) { const { x, y, w, h } = this.marquee; const [sx, sy] = this.toScreen(x, y); g.fillStyle = `${ACCENT}1f`; g.strokeStyle = ACCENT; g.lineWidth = 1; g.fillRect(sx, sy, w * this.view.z, h * this.view.z); g.strokeRect(sx + 0.5, sy + 0.5, w * this.view.z, h * this.view.z); }
    if (this.prefs.rulers) this.drawRulers(g);
  }
  poly(g, pts) { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); }
  screenCorners(n) { return corners(n, mul(this.store.scopeMatrix, nodeMatrix(n))).map(([x, y]) => this.toScreen(x, y)); }
  outline(g, n, w, a = 1, color = ACCENT) { g.save(); g.globalAlpha = a; g.strokeStyle = color; g.lineWidth = w; this.poly(g, this.screenCorners(n)); g.stroke(); g.restore(); }

  /** 선택 틀: { pts: 화면 좌표 네 귀, handles: [{ id, x, y, cursor }] } */
  selectionFrame() {
    const { store } = this; const list = store.selected;
    if (!list.length) return null;
    if (list.length === 1) {
      const n = list[0]; const m = mul(store.scopeMatrix, nodeMatrix(n)); const S = (x, y) => this.toScreen(...apply(m, x, y));
      if (n.type === 'line') {
        const at = { a: [n.a[0] * n.w, n.a[1] * n.h], b: [n.b[0] * n.w, n.b[1] * n.h], bend: bendPoint(n) };
        return { line: true, node: n, pts: [S(...at.a), S(...at.b)], handles: handlesFor(n).map((id) => { const [x, y] = S(...at[id]); return { id, x, y, cursor: 'pointer' }; }) };
      }
      const flat = mul(store.scopeMatrix, nodeMatrix({ ...n, flipX: undefined, flipY: undefined })); const F = (x, y) => this.toScreen(...apply(flat, x, y)); const pts = [F(0, 0), F(n.w, 0), F(n.w, n.h), F(0, n.h)]; const ang = Math.atan2(flat[1], flat[0]);
      const small = Math.min(Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]), Math.hypot(pts[3][0] - pts[0][0], pts[3][1] - pts[0][1])) < 26;
      const handles = handlesFor(n).filter((id) => !small || id.length === 2 || (n.type === 'text')).map((id) => { const [hx, hy] = HANDLE[id]; const [x, y] = F(((hx + 1) / 2) * n.w, ((hy + 1) / 2) * n.h); return { id, x, y, cursor: cursorFor(hx, hy, ang) }; });
      if (!n.locked) handles.push(this.rotor(pts, ang));
      return { node: n, pts, handles, ang };
    }
    const m = store.scopeMatrix; const b = selectionBox(store); const pts = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(([x, y]) => this.toScreen(...apply(m, x, y))); const ang = Math.atan2(m[1], m[0]);
    const handles = list.some((n) => n.locked) ? [] : ['nw', 'ne', 'se', 'sw'].map((id, i) => ({ id, x: pts[i][0], y: pts[i][1], cursor: cursorFor(...HANDLE[id], ang) }));
    if (handles.length) handles.push(this.rotor(pts, ang));
    return { multi: true, pts, handles, box: b, ang };
  }
  rotor(pts, ang) { const mx = (pts[2][0] + pts[3][0]) / 2; const my = (pts[2][1] + pts[3][1]) / 2; let d = 30; const nx = -Math.sin(ang); const ny = Math.cos(ang); if (my + ny * d > this.h - 14) { d = 30; const tx = (pts[0][0] + pts[1][0]) / 2; const ty = (pts[0][1] + pts[1][1]) / 2; return { id: 'rot', x: tx - nx * d, y: ty - ny * d, cursor: 'grab' }; } return { id: 'rot', x: mx + nx * d, y: my + ny * d, cursor: 'grab' }; }
  drawSelection(g) {
    const f = this.selectionFrame(); this.lastFrame = f;
    if (!f) return;
    const editing = this.tool?.editing?.();
    g.save(); g.strokeStyle = ACCENT; g.lineWidth = 1.5;
    if (f.multi) { for (const n of this.store.selected) this.outline(g, n, 1, 0.55); }
    if (f.line) { g.globalAlpha = 0.5; g.setLineDash([4, 4]); this.poly(g, f.pts); g.stroke(); g.restore(); if (!this.busy || this.busy === 'line') for (const h of f.handles) dot(g, h.x, h.y, h.id === 'bend' ? 5 : 6.5, h.id === 'bend'); return; }
    if (f.node?.locked) g.setLineDash([5, 4]);
    this.poly(g, f.pts); g.stroke(); g.restore();
    if (editing || this.busy === 'move' || this.busy === 'draw') return;
    for (const h of f.handles) {
      if (h.id === 'rot') { rotator(g, h.x, h.y); continue; }
      const [hx, hy] = HANDLE[h.id]; g.save(); g.translate(h.x, h.y); g.rotate(f.ang); g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath();
      if (hx && hy) { g.moveTo(-hx * 11, 0); g.lineTo(0, 0); g.lineTo(0, -hy * 11); } else if (hx) { g.moveTo(0, -8); g.lineTo(0, 8); } else { g.moveTo(-8, 0); g.lineTo(8, 0); }
      g.strokeStyle = '#ffffff'; g.lineWidth = 7; g.stroke(); g.strokeStyle = ACCENT; g.lineWidth = 4; g.stroke(); g.restore();
    }
  }
  handleAt(sx, sy) {
    const f = this.selectionFrame();
    if (!f || this.tool?.editing?.() === 'text-only') return null;
    let best = null; let bd = 13;
    for (const h of f.handles) { const d = Math.hypot(h.x - sx, h.y - sy); if (d < bd || (d < 13 && h.id.length === 2 && d <= bd + 2)) { bd = d; best = h; } }
    return best;
  }

  drawSnap(g, l) {
    g.save(); g.strokeStyle = GUIDE; g.fillStyle = GUIDE; g.lineWidth = 1; g.beginPath();
    if (l.gap) {
      for (const [a, b] of l.gaps) { const p = l.gap === 'x' ? [this.toScreen(a, l.at), this.toScreen(b, l.at)] : [this.toScreen(l.at, a), this.toScreen(l.at, b)]; const [ox, oy] = l.gap === 'x' ? [0, 5] : [5, 0]; g.moveTo(...p[0]); g.lineTo(...p[1]); for (const q of p) { g.moveTo(q[0] - ox, q[1] - oy); g.lineTo(q[0] + ox, q[1] + oy); } }
      g.stroke(); g.restore(); return;
    }
    const [p, q] = l.axis === 'x' ? [this.toScreen(l.v, l.a), this.toScreen(l.v, l.b)] : [this.toScreen(l.a, l.v), this.toScreen(l.b, l.v)];
    g.moveTo(Math.round(p[0]) + 0.5, Math.round(p[1]) + 0.5); g.lineTo(Math.round(q[0]) + 0.5, Math.round(q[1]) + 0.5); g.stroke(); g.restore();
  }
  drawGuides(g) {
    const gd = this.store.page.guides;
    if (!gd || this.prefs.hideGuides) return;
    g.save(); g.strokeStyle = GUIDE; g.globalAlpha = 0.8; g.lineWidth = 1; g.beginPath();
    for (const v of gd.v) { const x = Math.round(this.toScreen(v, 0)[0]) + 0.5; g.moveTo(x, 0); g.lineTo(x, this.h); }
    for (const v of gd.h) { const y = Math.round(this.toScreen(0, v)[1]) + 0.5; g.moveTo(0, y); g.lineTo(this.w, y); }
    g.stroke(); g.restore();
  }
  drawGrid(g) {
    const { width: W, height: H } = this.store.size; const step = Math.max(W, H) / 20; g.save(); g.strokeStyle = GUIDE; g.globalAlpha = 0.28; g.lineWidth = 1; g.beginPath(); const [x0, y0] = this.toScreen(0, 0); const [x1, y1] = this.toScreen(W, H);
    for (let v = step; v < W; v += step) { const x = Math.round(this.toScreen(v, 0)[0]) + 0.5; g.moveTo(x, y0); g.lineTo(x, y1); }
    for (let v = step; v < H; v += step) { const y = Math.round(this.toScreen(0, v)[1]) + 0.5; g.moveTo(x0, y); g.lineTo(x1, y); }
    g.stroke(); g.restore();
  }
  drawRulers(g) {
    const css = getComputedStyle(this.host); const bg = css.getPropertyValue('--panel') || '#242427'; const ink = css.getPropertyValue('--muted') || '#a5a5ad'; const { z, x, y } = this.view; const raw = 70 / z; const p = 10 ** Math.floor(Math.log10(raw)); const step = [1, 2, 5, 10].map((k) => k * p).find((k) => k >= raw) || p * 10;
    g.save(); g.fillStyle = bg; g.fillRect(0, 0, this.w, RULER); g.fillRect(0, 0, RULER, this.h); g.strokeStyle = ink; g.fillStyle = ink; g.globalAlpha = 0.8; g.lineWidth = 1; g.font = '10px Pretendard'; g.textBaseline = 'top'; g.beginPath();
    for (let v = Math.floor(-x / z / step) * step; v * z + x < this.w; v += step) { const sx = Math.round(v * z + x) + 0.5; if (sx < RULER) continue; g.moveTo(sx, RULER - 8); g.lineTo(sx, RULER); g.fillText(String(Math.round(v)), sx + 3, 3); }
    for (let v = Math.floor(-y / z / step) * step; v * z + y < this.h; v += step) { const sy = Math.round(v * z + y) + 0.5; if (sy < RULER) continue; g.moveTo(RULER - 8, sy); g.lineTo(RULER, sy); g.save(); g.translate(3, sy + 3); g.rotate(-Math.PI / 2); g.textAlign = 'right'; g.fillText(String(Math.round(v)), 0, 0); g.restore(); }
    g.stroke(); g.fillStyle = bg; g.globalAlpha = 1; g.fillRect(0, 0, RULER, RULER); g.restore();
  }

  // ── 포인터 ──
  event(ev) {
    const r = this.over.getBoundingClientRect(); const sx = ev.clientX - r.left; const sy = ev.clientY - r.top; const [x, y] = this.toPage(sx, sy); const [px, py] = apply(invert(this.store.scopeMatrix), x, y);
    return { sx, sy, x, y, px, py, shift: ev.shiftKey, alt: ev.altKey, ctrl: ev.ctrlKey || ev.metaKey, pressure: ev.pointerType === 'mouse' || !ev.pressure ? 0.5 : ev.pressure, pen: ev.pointerType === 'pen', touch: ev.pointerType === 'touch', button: ev.button, raw: ev, count: ev.detail };
  }
  bind() {
    const c = this.over; let pan = null; let last = null; let clicks = { t: 0, x: 0, y: 0, n: 0 };
    c.addEventListener('pointerdown', (ev) => {
      if (ev.button === 2) return;
      c.focus({ preventScroll: true }); const e = this.event(ev);
      try { c.setPointerCapture(ev.pointerId); } catch { /* 합성 이벤트는 잡을 수 없다 */ }
      if (ev.button === 1 || this.space || this.tool?.id === 'hand') { pan = { sx: e.sx, sy: e.sy, ...this.view }; this.setCursor('grabbing'); ev.preventDefault(); return; }
      if (this.prefs.rulers && (e.sx < RULER || e.sy < RULER) && !(e.sx < RULER && e.sy < RULER)) { this.guideDrag = { axis: e.sx < RULER ? 'v' : 'h', from: null }; this.moveGuide(e); return; }
      const guide = this.guideAt(e); if (guide && this.tool?.id === 'select' && !this.handleAt(e.sx, e.sy)) { this.guideDrag = guide; return; }
      const now = performance.now(); const near = Math.hypot(clicks.x - e.sx, clicks.y - e.sy) < 5; clicks = { t: now, x: e.sx, y: e.sy, n: near && now - clicks.t < 380 ? clicks.n + 1 : 1 }; e.clicks = clicks.n;
      this.down = true; last = e; this.tool?.down?.(e, this); this.invalidate('over');
    });
    c.addEventListener('pointermove', (ev) => {
      const e = this.event(ev); this.pointer = { ...e, inside: true };
      if (pan) { this.fit = false; this.setView({ x: pan.x + e.sx - pan.sx, y: pan.y + e.sy - pan.sy }); return; }
      if (this.guideDrag) { this.moveGuide(e); return; }
      if (this.down) { e.points = (ev.getCoalescedEvents?.() || []).map((q) => this.event(q)); if (!e.points.length) e.points = [e]; }
      this.tool?.move?.(e, this, this.down); last = e;
      if (!this.down) this.updateCursor(e);
      this.invalidate('over');
    });
    const up = (ev) => {
      if (pan) { pan = null; this.updateCursor(this.event(ev)); return; }
      if (this.guideDrag) { this.dropGuide(this.event(ev)); return; }
      if (!this.down) return;
      this.down = false; const e = ev.type === 'pointercancel' ? last : this.event(ev); this.tool?.up?.(e, this); this.lines = []; this.busy = null; this.fast = false; this.updateCursor(e); this.invalidate();
    };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('pointerleave', () => { this.pointer.inside = false; if (this.hover) { this.hover = null; } this.invalidate('over'); });
    c.addEventListener('dblclick', (ev) => { if (!this.space) this.tool?.dbl?.(this.event(ev), this); this.invalidate('over'); });
    c.addEventListener('wheel', (ev) => {
      ev.preventDefault(); const e = this.event(ev); const k = ev.deltaMode === 1 ? 16 : 1;
      if (ev.ctrlKey || ev.metaKey) this.zoomAt(Math.exp(clamp(-ev.deltaY * k, -120, 120) * 0.0032), e.sx, e.sy);
      else { this.fit = false; const [dx, dy] = ev.shiftKey && !ev.deltaX ? [ev.deltaY, 0] : [ev.deltaX, ev.deltaY]; this.setView({ x: this.view.x - dx * k, y: this.view.y - dy * k }); }
    }, { passive: false });
    window.addEventListener('keydown', (ev) => { if (ev.code === 'Space' && !ev.repeat && !isTyping(ev.target)) { this.space = true; this.setCursor('grab'); if (ev.target === c || ev.target === document.body) ev.preventDefault(); } });
    window.addEventListener('keyup', (ev) => { if (ev.code === 'Space' && this.space) { this.space = false; this.updateCursor(this.pointer); } });
    window.addEventListener('blur', () => { this.space = false; });
  }
  setCursor(v) { if (this.over.style.cursor !== v) this.over.style.cursor = v; }
  updateCursor(e) {
    if (this.space || this.tool?.id === 'hand') return this.setCursor('grab');
    const g = this.tool?.id === 'select' && this.guideAt(e); if (g && !this.handleAt(e.sx, e.sy)) return this.setCursor(g.axis === 'v' ? 'col-resize' : 'row-resize');
    const c = typeof this.tool?.cursor === 'function' ? this.tool.cursor(e, this) : this.tool?.cursor; return this.setCursor(c || 'default');
  }
  hit(e, opt) { return hitTest(this.store.siblings, e.px, e.py, this.tol, opt); }

  // ── 안내선 ──
  guideAt(e) {
    const gd = this.store.page.guides; if (!gd || this.prefs.hideGuides || !(gd.v.length + gd.h.length)) return null;
    for (const [axis, v0] of [['v', e.x], ['h', e.y]]) for (let i = 0; i < gd[axis].length; i++) if (Math.abs(gd[axis][i] - v0) * this.view.z < 4) return { axis, from: i, v: gd[axis][i] };
    return null;
  }
  moveGuide(e) { const d = this.guideDrag; d.v = Math.round(d.axis === 'v' ? e.x : e.y); d.out = d.axis === 'v' ? e.sx < RULER : e.sy < RULER; const size = d.axis === 'v' ? this.store.size.height : this.store.size.width; this.lines = d.out ? [] : [{ axis: d.axis === 'v' ? 'x' : 'y', v: d.v, a: -size * 3, b: size * 4 }]; this.setCursor(d.axis === 'v' ? 'col-resize' : 'row-resize'); this.invalidate('over'); }
  dropGuide() {
    const d = this.guideDrag; this.guideDrag = null; this.lines = []; const gd = this.store.page.guides || { v: [], h: [] }; const list = gd[d.axis].slice(); if (d.v === undefined) return;
    if (d.from !== null && d.from !== undefined) list.splice(d.from, 1);
    if (!d.out) list.push(d.v);
    this.store.patchPage({ guides: { ...gd, [d.axis]: list } }, '안내선'); this.invalidate('over');
  }

  setTool(tool) {
    if (this.tool === tool) return;
    this.tool?.deactivate?.(this); this.tool = tool; this.hover = null; this.lines = []; this.marquee = null; this.busy = null; tool?.activate?.(this); this.updateCursor(this.pointer); this.invalidate();
  }
  /** 요소가 화면 밖이면 보이는 곳으로 옮긴다 */
  reveal(n) { const b = nodeBounds(n, this.store.scopeMatrix); const [x0, y0] = this.toScreen(b.x, b.y); const [x1, y1] = this.toScreen(b.x + b.w, b.y + b.h); if (x1 < 40 || y1 < 40 || x0 > this.w - 40 || y0 > this.h - 40) this.setView({ x: this.w / 2 - (b.x + b.w / 2) * this.view.z, y: this.h / 2 - (b.y + b.h / 2) * this.view.z }); }
}
export const isTyping = (el) => !!el && (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button', 'color', 'file'].includes(el.type)));
function cursorFor(hx, hy, ang) { const a = Math.atan2(hy, hx) + ang; const i = Math.round((a + Math.PI / 2) / (Math.PI / 4)); return CURSORS[((i % 4) + 4) % 4]; }
export function dot(g, x, y, r, hollow) { g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = hollow ? ACCENT : '#ffffff'; g.fill(); g.lineWidth = 2; g.strokeStyle = hollow ? '#ffffff' : ACCENT; g.stroke(); g.restore(); }
function rotator(g, x, y) {
  g.save(); g.translate(x, y); g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fillStyle = '#ffffff'; g.shadowColor = 'rgba(0,0,0,.28)'; g.shadowBlur = 5; g.fill(); g.shadowColor = 'transparent'; g.strokeStyle = ACCENT; g.lineWidth = 1.8; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, 4.6, -0.5, 4.2); g.stroke(); g.fillStyle = ACCENT; g.beginPath(); g.moveTo(1.9, -4.9); g.lineTo(6.7, -4.7); g.lineTo(4.6, -0.6); g.fill(); g.restore();
}
