// 새 요소를 만드는 도구: 글자 6종, 도형 9종, 선 3종, 만들기 3종
import { make } from '../../core/doc.js';
import { normRect } from '../../core/geometry.js';
import { snapAngle } from '../../core/lines.js';
import { readableOn } from '../../core/color.js';
import { mainColor } from '../../core/fill.js';
import { shapeRatio } from '../../core/shapes.js';
import { drawNode } from '../../core/render.js';
import { reflow } from '../../core/text.js';
import { collectTargets, snapPoint } from '../snap.js';
import { ACCENT, dot } from '../stage.js';
import { copyStyle, pasteStyle } from '../actions.js';
import { badge } from './nav.js';

/** 끌어서 상자를 만드는 도구의 뼈대. build(상자, 눌렀다 뗀 것인지) 가 요소를 돌려준다 */
function boxTool(app, { id, build, label, ratio, after }) {
  const { store, stage } = app; let a = null; let box = null; let clicked = true;
  const from = (e) => {
    let { x, y } = e; stage.lines = [];
    if (!e.ctrl && !e.shift) { const s = snapPoint(stage.targets, x, y, stage.snapTol); ({ x, y } = s); stage.lines = s.lines; }
    let w = x - a.x; let h = y - a.y; const k = ratio?.();
    if (e.shift || k) { const r = k || 1; const m = Math.max(Math.abs(w) / r, Math.abs(h)); w = Math.sign(w || 1) * m * r; h = Math.sign(h || 1) * m; }
    return e.alt ? normRect(a.x - w, a.y - h, a.x + w, a.y + h) : normRect(a.x, a.y, a.x + w, a.y + h);
  };
  return {
    cursor: 'crosshair', activate() { store.select([], []); },
    down(e) { stage.targets = collectTargets(store, new Set()); const s = e.ctrl ? e : snapPoint(stage.targets, e.x, e.y, stage.snapTol); a = { x: s.x, y: s.y }; box = null; clicked = true; stage.busy = 'draw'; },
    move(e, _s, down) { if (!down || !a) return; if (Math.hypot(e.x - a.x, e.y - a.y) * stage.view.z > 4) clicked = false; if (!clicked) box = from(e); },
    up() {
      if (!a) return;
      const at = a; const b = clicked || !box || box.w < 2 || box.h < 2 ? null : box; a = box = null;
      const n = build(b, at);
      if (!n) return;
      store.add(n, label); after?.(n); app.done(id);
    },
    overlay(g) { if (!box) return; const n = build(box, a, true); if (n) preview(g, stage, n); badge(g, `${Math.round(box.w)} × ${Math.round(box.h)}`, stage.pointer.sx, stage.pointer.sy + 32); },
    key(e) { if (e.key === 'Escape' && a) { a = box = null; return true; } return false; },
  };
}
/** 덧그리는 층에 요소를 페이지 좌표로 미리 보여 준다 */
export function preview(g, stage, n, alpha = 1) { const { x, y, z } = stage.view; g.save(); g.translate(x, y); g.scale(z, z); g.globalAlpha = alpha; drawNode(g, n, { S: z * stage.dpr, cache: null, until: Infinity }); g.restore(); }
const around = (at, w, h) => ({ x: at.x - w / 2, y: at.y - h / 2, w, h });

// ── 글자 ───────────────────────────────────────────────────────────────────
function textTool(app, id, label, extra) {
  const { store, stage, text } = app; let a = null; let box = null;
  return {
    cursor: 'text', editing: () => text.active, activate() { store.select([], []); },
    down(e) { if (text.active) { if (text.inside(e)) { text.down(e); return; } text.stop(); a = null; return; } const hit = stage.hit(e); if (hit?.type === 'text' && !hit.locked) { text.start(hit.id, { at: e }); app.setTool('select', { keepText: true }); return; } a = e; box = null; },
    move(e, _s, down) { if (!down) return; if (text.active) { text.move(e); return; } if (a && Math.abs(e.sx - a.sx) > 14) box = normRect(a.x, a.y, e.x, e.y); },
    up(e) {
      if (text.active) { text.up(e); return; }
      if (!a) return;
      const size = app.opt(id, 'size'); const at = a; const b = box; a = box = null;
      let n = make.text(id === 'arctext' ? '둥글게 휘는 글자' : '', { font: app.opt(id, 'font'), size, weight: app.opt(id, 'weight'), fill: app.color, ...extra?.(app) });
      if (b && id === 'text') n = reflow({ ...n, autoW: false, w: Math.max(size, b.w), x: b.x, y: b.y }); else n = { ...n, x: at.x - (id === 'text' ? 0 : n.w / 2), y: at.y - (id === 'vtext' ? 0 : n.h / 2) };
      store.add(n, label); app.setTool('select', { keepText: true }); text.start(n.id, { fresh: id !== 'arctext', all: id === 'arctext' });
    },
    overlay(g) { if (box) { const [x, y] = stage.toScreen(box.x, a.y); g.save(); g.strokeStyle = ACCENT; g.lineWidth = 1.5; g.strokeRect(x, y, box.w * stage.view.z, app.opt(id, 'size') * 1.3 * stage.view.z); g.restore(); } },
  };
}
export const text = (app) => textTool(app, 'text', '글자 넣기');
export const vtext = (app) => textTool(app, 'vtext', '글자 넣기', () => ({ vertical: true, lh: 1.4 }));
export const arctext = (app) => textTool(app, 'arctext', '둥근 글자 넣기', (a) => ({ bend: a.opt('arctext', 'bend'), align: 'center' }));

export function painter(app) {
  const { store, stage } = app; let style = null;
  return {
    cursor: 'copy', activate() { style = store.single ? copyStyle(store.single) : null; app.hint(style ? '서식을 입힐 요소를 눌러 주세요' : '서식을 가져올 요소를 눌러 주세요'); },
    move(e, _s, down) { if (!down) stage.hover = stage.hit(e)?.id || null; },
    down(e) { const n = stage.hit(e); if (!n) { app.setTool('select'); return; } if (!style) { style = copyStyle(n); app.hint('이제 서식을 입힐 요소를 눌러 주세요'); return; } if (n.locked) return; pasteStyle(store, style, [n.id]); if (!app.opt('painter', 'keep')) { store.select([n.id]); app.setTool('select'); } },
    key(e) { if (e.key === 'Escape') { app.setTool('select'); return true; } return false; },
  };
}

const NUMBER_SHAPE = { circle: ['ellipse', {}], round: ['rect', { r: 0.28 }], pin: ['drop', {}], seal: ['seal', {}] };
export function numberStamp(app) {
  const { store, stage } = app;
  const build = (x, y) => {
    const size = app.opt('number', 'size'); const [shape, p] = NUMBER_SHAPE[app.opt('number', 'style')] || NUMBER_SHAPE.circle; const c = app.color; const num = app.opt('number', 'next');
    const bg = make.shape(shape, { x: x - size / 2, y: y - size / 2, w: size, h: size, fill: c, p, ...(shape === 'drop' && { rot: 180 }) }); const t = make.text(String(num), { size: size * (String(num).length > 2 ? 0.38 : 0.52), weight: 800, fill: readableOn(mainColor(c)), align: 'center', lh: 1.1 });
    return make.group([bg, { ...t, x: x - t.w / 2, y: y - t.h / 2 - (shape === 'drop' ? size * 0.1 : 0) }], { name: `번호 ${num}` });
  };
  return { cursor: 'none', down(e) { store.add(build(e.x, e.y), '번호 찍기', { select: false }); app.setOpt('number', 'next', app.opt('number', 'next') + 1); }, overlay(g) { if (stage.pointer.inside) preview(g, stage, build(stage.pointer.x, stage.pointer.y), 0.75); } };
}

export const NOTE_COLORS = { yellow: ['#ffe873', '#4a3b00'], pink: ['#ffc2d6', '#5c1330'], mint: ['#b9f0d2', '#0f3d29'], blue: ['#bfe0ff', '#12324f'], white: ['#ffffff', '#26262a'] };
export function note(app) {
  const { store, stage, text: editor } = app;
  return {
    cursor: 'crosshair', activate() { store.select([], []); },
    down(e) {
      const size = app.opt('note', 'size'); const [bg, ink] = NOTE_COLORS[app.opt('note', 'color')] || NOTE_COLORS.yellow;
      const n = make.text('', { font: 'Gaegu', weight: 700, size, fill: ink, autoW: false, w: size * 9, lh: 1.35, name: '메모지', fx: { box: { k: 'rect', c: bg, px: 0.8, py: 0.9, r: 0.06, sh: { c: '#00000055', x: 0, y: 0.18, b: 0.28 } } } });
      const m = reflow(n); store.add({ ...m, x: e.x - m.w / 2, y: e.y - m.h / 2, rot: app.opt('note', 'tilt') ? 357 : 0 }, '글자 넣기'); const { id } = store.single; app.setTool('select', { keepText: true }); editor.start(id, { fresh: true });
    },
    overlay(g) { if (!stage.pointer.inside || stage.down) return; const size = app.opt('note', 'size'); const [bg] = NOTE_COLORS[app.opt('note', 'color')] || NOTE_COLORS.yellow; const w = size * 9 * stage.view.z; const h = size * 3.15 * stage.view.z; g.save(); g.globalAlpha = 0.55; g.fillStyle = bg; g.fillRect(stage.pointer.sx - w / 2, stage.pointer.sy - h / 2, w, h); g.restore(); },
  };
}

// ── 도형 ───────────────────────────────────────────────────────────────────
function shapeTool(app, id, kind, params) {
  const style = () => { const sw = app.opt(id, 'sw'); return { fill: app.opt(id, 'hollow') ? 'none' : app.color, stroke: app.opt(id, 'hollow') || sw > 0 ? { c: app.opt(id, 'hollow') ? app.color : app.color2, w: Math.max(sw, app.opt(id, 'hollow') ? app.unit * 6 : 0) } : null }; };
  return boxTool(app, { id, label: '도형 넣기', build(b, at) { const k = typeof kind === 'function' ? kind() : kind; const s = app.unit * 260; const r = shapeRatio(k); const box = b || around(at, r >= 1 ? s : s * r, r >= 1 ? s / r : s); return make.shape(k, { ...box, p: params?.() || {}, ...style() }); } });
}
export const rect = (app) => shapeTool(app, 'rect', 'rect');
export const roundrect = (app) => shapeTool(app, 'roundrect', 'rect', () => ({ r: app.opt('roundrect', 'r') / 100 }));
export const ellipse = (app) => shapeTool(app, 'ellipse', 'ellipse');
export const polygon = (app) => shapeTool(app, 'polygon', 'poly', () => ({ n: app.opt('polygon', 'n') }));
export const star = (app) => shapeTool(app, 'star', 'star', () => ({ n: app.opt('star', 'n'), k: app.opt('star', 'k') / 100 }));
export const bubble = (app) => shapeTool(app, 'bubble', () => app.opt('bubble', 'style'));

/** 점을 찍어 만드는 자유 다각형 */
export function freepoly(app) {
  const { store, stage } = app; let pts = [];
  const finish = () => {
    const p = pts; pts = [];
    if (p.length < 3) return;
    const xs = p.map((q) => q[0]); const ys = p.map((q) => q[1]); const x = Math.min(...xs); const y = Math.min(...ys); const w = Math.max(1, Math.max(...xs) - x); const h = Math.max(1, Math.max(...ys) - y); const r = (v) => Math.round(v * 10) / 10;
    store.add(make.path(`${p.map((q, i) => `${i ? 'L' : 'M'}${r(q[0] - x)} ${r(q[1] - y)}`).join('')}Z`, w, h, { x, y, fill: app.color, stroke: null, name: '자유 도형' }), '도형 넣기'); app.done('freepoly');
  };
  const near = (e) => pts.length > 2 && Math.hypot(...((q) => [q[0] - e.sx, q[1] - e.sy])(stage.toScreen(...pts[0]))) < 12;
  return {
    cursor: 'crosshair', activate() { store.select([], []); pts = []; },
    down(e) { if (near(e)) { finish(); return; } const last = pts.at(-1); if (e.clicks > 1 && last) return; pts.push(e.shift && last ? snapAngle(...last, e.x, e.y) : [e.x, e.y]); },
    dbl: finish, key(e) { if (e.key === 'Enter') { finish(); return true; } if (e.key === 'Escape' && pts.length) { pts = []; return true; } if (e.key === 'Backspace' && pts.length) { pts.pop(); return true; } return false; },
    overlay(g) {
      if (!pts.length) return; const p = stage.pointer; const end = p.inside ? (p.shift ? snapAngle(...pts.at(-1), p.x, p.y) : [p.x, p.y]) : pts[0]; const s = [...pts, end].map((q) => stage.toScreen(...q)); g.save(); stage.poly(g, s); g.globalAlpha = 0.35; g.fillStyle = mainColor(app.color); g.fill(); g.globalAlpha = 1; g.strokeStyle = ACCENT; g.lineWidth = 1.5; g.stroke(); g.restore(); pts.forEach((q, i) => dot(g, ...stage.toScreen(...q), i === 0 && near(p) ? 8 : 4.5, i === 0));
    },
    deactivate() { pts = []; },
  };
}
export const frame = (app) => boxTool(app, { id: 'frame', label: '사진 틀 넣기', build(b, at) { const shape = app.opt('frame', 'shape'); const s = app.unit * 360; const r = shapeRatio(shape); return make.image(null, { ...(b || around(at, r >= 1 ? s : s * r, r >= 1 ? s / r : s)), mask: { shape, p: shape === 'rect' ? { r: 0.06 } : {} }, name: '사진 틀' }); }, after: () => app.toast('사진을 끌어다 놓거나 두 번 눌러서 채워 주세요') });
export const table = (app) => boxTool(app, { id: 'table', label: '표 넣기', build(b, at) { const rows = app.opt('table', 'rows'); const cols = app.opt('table', 'cols'); const box = b || around(at, Math.min(app.unit * 180 * cols, app.store.size.width * 0.8), app.unit * 76 * rows); return make.table(rows, cols, { ...box, size: Math.max(6, Math.min(app.unit * 28, (box.h / rows) * 0.42)), line: { c: '#c9ccd3', w: Math.max(1, app.unit * 2) } }); }, after: () => app.toast('칸을 두 번 누르면 글을 쓸 수 있어요') });

// ── 선 ─────────────────────────────────────────────────────────────────────
function lineTool(app, id, extra) {
  const { store, stage } = app; let a = null; let b = null;
  const build = () => make.line(a.x, a.y, b.x, b.y, { stroke: { c: app.color, w: app.opt(id, 'w'), dash: app.opt(id, 'dash') }, ...extra() });
  return {
    cursor: 'crosshair', activate() { store.select([], []); },
    down(e) { stage.targets = collectTargets(store, new Set()); const s = e.ctrl ? e : snapPoint(stage.targets, e.x, e.y, stage.snapTol); a = { x: s.x, y: s.y }; b = null; stage.busy = 'draw'; },
    move(e, _s, down) { if (!down || !a) return; if (e.shift) { const [x, y] = snapAngle(a.x, a.y, e.x, e.y); b = { x, y }; stage.lines = []; } else if (e.ctrl) b = { x: e.x, y: e.y }; else { const s = snapPoint(stage.targets, e.x, e.y, stage.snapTol); b = { x: Math.abs(s.x - a.x) < stage.snapTol ? a.x : s.x, y: Math.abs(s.y - a.y) < stage.snapTol ? a.y : s.y }; stage.lines = s.lines; } },
    up() { if (!a) return; if (!b || Math.hypot(b.x - a.x, b.y - a.y) * stage.view.z < 4) { const L = app.unit * 160; b = { x: a.x + L, y: a.y }; a = { x: a.x - L, y: a.y }; } const n = build(); a = b = null; store.add(n, '선 넣기'); app.done(id); },
    overlay(g) { if (!a || !b) return; preview(g, stage, build()); badge(g, String(Math.round(Math.hypot(b.x - a.x, b.y - a.y))), stage.pointer.sx, stage.pointer.sy + 32); },
    key(e) { if (e.key === 'Escape' && a) { a = b = null; return true; } return false; },
  };
}
export const line = (app) => lineTool(app, 'line', () => ({ kind: app.opt('line', 'kind') }));
export const arrow = (app) => lineTool(app, 'arrow', () => ({ cap2: app.opt('arrow', 'cap'), cap1: app.opt('arrow', 'both') ? app.opt('arrow', 'cap') : 'none', name: '화살표' }));
export const curve = (app) => lineTool(app, 'curve', () => ({ kind: 'curve', bend: app.opt('curve', 'bend') / 100, cap2: app.opt('curve', 'arrow') ? 'tri' : 'none', name: '곡선' }));

// ── 만들기 ──────────────────────────────────────────────────────────────────
export const SAMPLE_DATA = [{ label: '1월', value: 32 }, { label: '2월', value: 45 }, { label: '3월', value: 38 }, { label: '4월', value: 60 }, { label: '5월', value: 74 }];
export const qr = (app) => boxTool(app, { id: 'qr', ratio: () => 1, label: 'QR 코드 넣기', build(b, at) { return make.qr(app.opt('qr', 'text') || 'https://', { ...(b || around(at, app.unit * 260, app.unit * 260)), style: app.opt('qr', 'style') }); }, after: () => app.focusInspector() });
export const barcode = (app) => boxTool(app, { id: 'barcode', label: '바코드 넣기', build(b, at) { return make.barcode(app.opt('barcode', 'text') || '1234567890', { ...(b || around(at, app.unit * 380, app.unit * 170)), format: app.opt('barcode', 'format') }); }, after: () => app.focusInspector() });
export const chart = (app) => boxTool(app, { id: 'chart', label: '차트 넣기', build(b, at) { return make.chart(app.opt('chart', 'kind'), { ...(b || around(at, app.unit * 600, app.unit * 400)), data: SAMPLE_DATA, title: '월별 매출' }); }, after: () => app.focusInspector() });
