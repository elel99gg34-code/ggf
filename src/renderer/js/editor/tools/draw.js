// 그리기 도구 16종: 붓 12종 + 대칭 그리기 + 픽셀 + 벡터 펜 + 지우개
import { make } from '../../core/doc.js';
import { apply, invert, mul, nodeMatrix } from '../../core/geometry.js';
import { drawBox, paintDraw } from '../../core/brushes.js';
import { hitNode, hitStroke, hitTest } from '../../core/render.js';
import { snapAngle } from '../../core/lines.js';
import { mainColor } from '../../core/fill.js';
import { ACCENT, dot } from '../stage.js';

/** 붓 하나. mirror 를 주면 같은 획을 대칭 자리에도 그린다 */
export function brushTool(app, id, brush = id, mirror = null) {
  const { store, stage } = app; let flat = null; let pen = null; let lastId = null; let lastKey = '';
  const look = () => ({ brush: mirror ? app.opt(id, 'brush') : brush, color: mainColor(app.colorOf(id)), color2: mainColor(app.color2), size: app.opt(id, 'size'), dash: app.opt(id, 'dash'), stamp: app.opt(id, 'stamp') });
  const push = (e) => {
    const k = app.opt(id, 'smooth') / 100; // 손떨림 보정
    pen = pen && k ? { x: pen.x + (e.x - pen.x) * (1 - k * 0.9), y: pen.y + (e.y - pen.y) * (1 - k * 0.9) } : { x: e.x, y: e.y };
    const n = flat.length; if (n && Math.hypot(flat[n - 3] - pen.x, flat[n - 2] - pen.y) < 0.8 / stage.view.z) return;
    flat.push(pen.x, pen.y, e.pressure);
  };
  const strokes = () => (mirror ? mirror(app, flat) : [flat]);
  return {
    cursor: 'none', brush: true, activate() { store.select([], []); lastId = null; },
    down(e) { flat = []; pen = null; push(e); stage.busy = 'draw'; if (e.shift && this.end) flat.unshift(...this.end); this.pressure = e.pen; },
    move(e, _s, down) { if (!down || !flat) return; if (e.shift && flat.length >= 3) { const [x, y] = snapAngle(flat[0], flat[1], e.x, e.y); flat = [flat[0], flat[1], flat[2], x, y, e.pressure]; return; } for (const q of e.points) push(q); },
    up(e) {
      if (!flat) return;
      if (app.opt(id, 'smooth') && !e.shift && flat.length > 3) flat.push(e.x, e.y, flat.at(-1));
      const o = look(); const all = strokes(); const seed = (Date.now() % 9973) + 1; const key = JSON.stringify(o); this.end = flat.slice(-3); flat = null;
      const extra = { ...o, pressure: !!this.pressure || undefined, ...(o.brush === 'highlighter' && { blend: 'multiply', flat: true }) };
      const old = app.opt(id, 'join') && lastId && lastKey === key && store.find(lastId);
      if (old && !old.rot && old.x === old.ox && old.y === old.oy && old.w === old.bw && old.h === old.bh && old.strokes.length < 90 && !old.erase) {
        const before = old.strokes.map((s) => s.map((v, i) => (i % 3 === 0 ? v + old.ox : i % 3 === 1 ? v + old.oy : v))); store.patch([old.id], drawBox([...before, ...all], o.size), '그리기');
      } else { const n = make.draw(o.brush, { ...extra, seed, ...drawBox(all, o.size) }); store.add(n, '그리기', { select: false }); lastId = n.id; lastKey = key; }
    },
    overlay(g) {
      const { x, y, z } = stage.view; const o = look();
      if (flat?.length) { g.save(); g.translate(x, y); g.scale(z, z); paintDraw(g, { ...o, strokes: strokes(), w: 1, h: 1, bw: 1, bh: 1, seed: 7, flat: true, pressure: this.pressure }, z * stage.dpr); g.restore(); }
      if (mirror) mirror.guide(g, app);
      const p = stage.pointer; if (!p.inside) return; const r = Math.max(2, (o.size * ({ highlighter: 1.6, spray: 3, stamp: 1.6 }[o.brush] || 1) * z) / 2);
      g.save(); g.beginPath(); if (o.brush === 'pixel') { const s = o.size; const [sx, sy] = stage.toScreen(Math.floor(p.x / s) * s, Math.floor(p.y / s) * s); g.rect(sx, sy, s * z, s * z); } else g.arc(p.sx, p.sy, r, 0, 7); g.lineWidth = 2.5; g.strokeStyle = 'rgba(0,0,0,.45)'; g.stroke(); g.lineWidth = 1.2; g.strokeStyle = '#ffffff'; g.stroke(); if (r < 5) { g.fillStyle = o.color; g.fill(); } g.restore();
    },
    key(e) { if (e.key === 'Escape' && flat) { flat = null; return true; } if (e.key === '[' || e.key === ']') { app.setOpt(id, 'size', Math.max(1, Math.round(app.opt(id, 'size') * (e.key === ']' ? 1.15 : 0.87) + (e.key === ']' ? 0.5 : -0.5)))); return true; } return false; },
  };
}
/** 대칭으로 옮긴 획들 */
export function mirrored(app, flat) {
  const { width: W, height: H } = app.store.size; const cx = W / 2; const cy = H / 2; const mode = app.opt('mirror', 'mode'); const map = (f) => flat.map((v, i) => (i % 3 === 2 ? v : f(flat[i - (i % 3)], flat[i - (i % 3) + 1])[i % 3]));
  if (mode === 'v') return [flat, map((x, y) => [2 * cx - x, y])];
  if (mode === 'h') return [flat, map((x, y) => [x, 2 * cy - y])];
  if (mode === 'quad') return [flat, map((x, y) => [2 * cx - x, y]), map((x, y) => [x, 2 * cy - y]), map((x, y) => [2 * cx - x, 2 * cy - y])];
  const n = mode === 'radial12' ? 12 : 6;
  return Array.from({ length: n }, (_, k) => { const a = (k / n) * Math.PI * 2; const c = Math.cos(a); const s = Math.sin(a); return map((x, y) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]); });
}
mirrored.guide = (g, app) => {
  const { stage, store } = app; const { width: W, height: H } = store.size; const mode = app.opt('mirror', 'mode'); const [x0, y0] = stage.toScreen(0, 0); const [x1, y1] = stage.toScreen(W, H); const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2; g.save(); g.strokeStyle = '#00b8ff'; g.globalAlpha = 0.7; g.setLineDash([5, 5]); g.lineWidth = 1; g.beginPath();
  if (mode === 'v' || mode === 'quad') { g.moveTo(cx, y0); g.lineTo(cx, y1); }
  if (mode === 'h' || mode === 'quad') { g.moveTo(x0, cy); g.lineTo(x1, cy); }
  if (mode.startsWith('radial')) { const n = mode === 'radial12' ? 12 : 6; const R = Math.min(x1 - x0, y1 - y0) / 2; for (let i = 0; i < n; i++) { g.moveTo(cx, cy); g.lineTo(cx + Math.cos((i / n) * 6.2832) * R, cy + Math.sin((i / n) * 6.2832) * R); } }
  g.stroke(); g.restore();
};

/** 벡터 펜: 누르면 점, 누른 채 끌면 곡선 손잡이 */
export function bezier(app) {
  const { store, stage } = app; let pts = []; let drag = false;
  const seg = (a, b) => [a.x + a.ox, a.y + a.oy, b.x - b.ox, b.y - b.oy, b.x, b.y];
  const finish = (closed) => {
    const p = pts; pts = []; drag = false;
    if (p.length < 2) return;
    const segs = p.slice(1).map((b, i) => [p[i], b]); if (closed) segs.push([p.at(-1), p[0]]);
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity; const see = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
    for (const [a, b] of segs) { const [c1x, c1y, c2x, c2y, ex, ey] = seg(a, b); for (let i = 0; i <= 24; i++) { const t = i / 24; const u = 1 - t; see(u ** 3 * a.x + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t ** 3 * ex, u ** 3 * a.y + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t ** 3 * ey); } }
    const w = Math.max(1, x1 - x0); const h = Math.max(1, y1 - y0); const f = (v, o) => Math.round((v - o) * 100) / 100; const d = `M${f(p[0].x, x0)} ${f(p[0].y, y0)}${segs.map(([a, b]) => { const s = seg(a, b); return `C${s.map((v, i) => f(v, i % 2 ? y0 : x0)).join(' ')}`; }).join('')}${closed ? 'Z' : ''}`; const fill = closed && app.opt('bezier', 'fill'); const sw = app.opt('bezier', 'size');
    store.add(make.path(d, w, h, { x: x0, y: y0, fill: fill ? app.color : 'none', stroke: fill ? null : { c: app.color, w: sw }, name: '벡터 도형' }), '벡터 펜'); app.done('bezier');
  };
  const near = (e) => pts.length > 1 && Math.hypot(...((q) => [q[0] - e.sx, q[1] - e.sy])(stage.toScreen(pts[0].x, pts[0].y))) < 11;
  return {
    cursor: 'crosshair', activate() { store.select([], []); pts = []; },
    down(e) { if (near(e)) { finish(true); return; } if (e.clicks > 1) return; const last = pts.at(-1); const [x, y] = e.shift && last ? snapAngle(last.x, last.y, e.x, e.y) : [e.x, e.y]; pts.push({ x, y, ox: 0, oy: 0 }); drag = true; },
    move(e, _s, down) { if (!down || !drag) return; const p = pts.at(-1); p.ox = e.x - p.x; p.oy = e.y - p.y; if (Math.hypot(p.ox, p.oy) * stage.view.z < 4) p.ox = p.oy = 0; },
    up() { drag = false; }, dbl() { finish(false); },
    key(e) { if (e.key === 'Enter') { finish(false); return true; } if (e.key === 'Escape' && pts.length) { pts = []; return true; } if (e.key === 'Backspace' && pts.length) { pts.pop(); return true; } return false; },
    overlay(g) {
      if (!pts.length) return; const S = (x, y) => stage.toScreen(x, y); const p = stage.pointer; g.save(); g.strokeStyle = ACCENT; g.lineWidth = 2; g.beginPath(); g.moveTo(...S(pts[0].x, pts[0].y)); for (let i = 1; i < pts.length; i++) { const s = seg(pts[i - 1], pts[i]); g.bezierCurveTo(...S(s[0], s[1]), ...S(s[2], s[3]), ...S(s[4], s[5])); } g.stroke();
      if (!drag && p.inside) { const a = pts.at(-1); g.setLineDash([4, 4]); g.globalAlpha = 0.6; g.beginPath(); g.moveTo(...S(a.x, a.y)); g.quadraticCurveTo(...S(a.x + a.ox, a.y + a.oy), p.sx, p.sy); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
      const l = pts.at(-1); if (l.ox || l.oy) { const a = S(l.x + l.ox, l.y + l.oy); const b = S(l.x - l.ox, l.y - l.oy); g.lineWidth = 1; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); dot(g, ...a, 3.5, true); dot(g, ...b, 3.5, true); }
      g.restore(); pts.forEach((q, i) => dot(g, ...S(q.x, q.y), i === 0 && near(p) ? 8 : 4.5, i === 0));
    },
    deactivate() { pts = []; },
  };
}

/** 지우개: 문질러 지우기(모든 요소), 획 지우기(붓 그림), 요소 지우기 */
export function eraser(app) {
  const { store, stage } = app; let target = null; let base = []; let cur = null; let busy = false;
  const wipe = (e) => {
    const mode = app.opt('eraser', 'mode'); const r = app.opt('eraser', 'size') / 2;
    if (mode === 'object') { const n = hitTest(store.siblings, e.px, e.py, r, { locked: false }); if (n) store.mapSiblings((l) => l.filter((k) => k.id !== n.id), '지우개'); return; }
    if (mode === 'stroke') {
      for (const n of [...store.siblings].reverse()) {
        if (n.type !== 'draw' || n.locked || n.hidden || !hitNode(n, e.px, e.py, r)) continue;
        const [lx, ly] = apply(invert(nodeMatrix(n)), e.px, e.py); const i = hitStroke(n, lx, ly, r); if (i < 0) continue;
        if (n.strokes.length < 2) store.mapSiblings((l) => l.filter((k) => k.id !== n.id), '지우개'); else store.patch([n.id], { strokes: n.strokes.filter((_, k) => k !== i) });
        return;
      }
      return;
    }
    if (!target) return;
    const n = store.find(target); if (!n) return; const [lx, ly] = apply(invert(mul(store.scopeMatrix, nodeMatrix(n))), e.x, e.y); const q = (v) => Math.round(v * 10) / 10; cur.pts.push(q(lx), q(ly)); store.patch([target], { erase: [...base, { ...cur, pts: cur.pts.slice() }] });
  };
  return {
    cursor: 'none',
    down(e) {
      busy = true; store.begin('지우개'); stage.busy = 'draw'; target = null;
      if (app.opt('eraser', 'mode') === 'mask') {
        const r = app.opt('eraser', 'size') / 2; const s = store.single; const n = s && !s.locked && hitNode(s, e.px, e.py, r) ? s : hitTest(store.siblings, e.px, e.py, r, { locked: false });
        if (n) { target = n.id; base = n.erase || []; cur = { size: r * 2, soft: app.opt('eraser', 'soft') || undefined, bw: n.w, bh: n.h, pts: [] }; } else app.hint('지울 요소 위에서 문질러 주세요');
      }
      wipe(e);
    },
    move(e, _s, down) { if (down && busy) for (const q of e.points) wipe(q); },
    up() { busy = false; target = null; store.end(); },
    overlay(g) { const p = stage.pointer; if (!p.inside) return; const r = Math.max(3, (app.opt('eraser', 'size') * stage.view.z) / 2); g.save(); g.beginPath(); g.arc(p.sx, p.sy, r, 0, 7); g.fillStyle = 'rgba(255,255,255,.25)'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = 'rgba(0,0,0,.5)'; g.stroke(); g.lineWidth = 1.2; g.strokeStyle = '#ffffff'; g.stroke(); g.restore(); },
    key(e) { if (e.key === '[' || e.key === ']') { app.setOpt('eraser', 'size', Math.max(2, Math.round(app.opt('eraser', 'size') * (e.key === ']' ? 1.15 : 0.87)))); return true; } return false; },
  };
}
