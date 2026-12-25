// 색 도구 3종: 색 채우기, 그라디언트, 패턴
import { findNode, parentMatrix } from '../../core/doc.js';
import { apply, invert, mul, nodeMatrix } from '../../core/geometry.js';
import { hitTest } from '../../core/render.js';
import { mainColor } from '../../core/fill.js';
import { vectorOps, vectorSize } from '../../core/vector.js';
import { cellBox } from '../../core/widgets.js';
import { dot } from '../stage.js';

/** 그룹 속까지 파고들어 실제로 눌린 요소를 찾는다 → { n, lx, ly } (요소 좌표) */
export function deepHit(app, e) {
  let list = app.store.siblings; let x = e.px; let y = e.py; let n = null;
  for (let guard = 0; guard < 20; guard++) {
    const h = hitTest(list, x, y, app.stage.tol, { locked: false }); if (!h) return n && null;
    [x, y] = apply(invert(nodeMatrix(h)), x, y); n = h;
    if (h.type !== 'group') return { n: h, lx: x, ly: y };
    list = h.children;
  }
  return null;
}
/** 어디에 있든 요소의 페이지 좌표 행렬 */
export function worldOf(store, id) { const h = findNode(store.page.nodes, id); return h ? mul(parentMatrix(h.parents), nodeMatrix(h.node)) : null; }

const probe = document.createElement('canvas').getContext('2d');
/** 스티커에서 눌린 조각의 원래 색 */
export function partColor(n, lx, ly) {
  const size = vectorSize(n.ref); const x = (lx / n.w) * size; const y = (ly / n.h) * size;
  for (const o of [...(vectorOps(n.ref) || [])].reverse()) {
    if (!o.fill || o.fill === 'none') continue;
    o.path ||= new Path2D(o.d); let p = [x, y]; if (o.m) p = apply(invert(o.m), x, y);
    if (probe.isPointInPath(o.path, ...p, o.rule === 'evenodd' ? 'evenodd' : 'nonzero')) return o.fill;
  }
  return null;
}
/** 요소 종류에 맞는 자리에 채우기를 넣는다. 못 넣으면 이유를 돌려준다 */
export function fillPatch(n, fill, at) {
  const c = mainColor(fill);
  switch (n.type) {
    case 'text': return { fill, spans: (n.spans || []).map(({ fill: _f, ...s }) => s).filter((s) => Object.keys(s).length > 2) };
    case 'shape': case 'path': return n.fill === 'none' && n.stroke ? { stroke: { ...n.stroke, c: fill } } : { fill };
    case 'line': return { stroke: { ...n.stroke, c: fill } };
    case 'draw': return { color: c };
    case 'svg': { if (n.ref.startsWith('lu:')) return { fill: c }; const o = at && partColor(n, at.lx, at.ly); return o ? { colors: { ...n.colors, [o]: c } } : null; }
    case 'table': { if (!at) return { fill: c }; for (let r = 0; r < n.rows; r++) for (let k = 0; k < n.cols; k++) { const b = cellBox(n, r, k); if (at.lx >= b.x && at.ly >= b.y && at.lx <= b.x + b.w && at.ly <= b.y + b.h) return { cells: n.cells.map((row, i) => (i === r ? row.map((q, j) => (j === k ? { ...q, bg: c } : q)) : row)) }; } return null; }
    case 'chart': return { colors: [c, ...(n.colors || []).slice(1)] };
    case 'qr': case 'barcode': return { fill };
    case 'image': return n.frame ? { frameColor: c } : null;
    default: return null;
  }
}
const setBg = (app, fill, label, opt) => { if (app.store.page.photo) { app.toast('배경 사진이 있어서 배경색이 보이지 않아요. 배경 탭에서 사진을 먼저 떼어 주세요'); return; } app.store.patchPage({ bg: fill }, label, opt); };

export function bucket(app) {
  const { store, stage } = app;
  return {
    cursor: 'crosshair', move(e, _s, down) { if (!down) stage.hover = stage.hit(e)?.id || null; },
    down(e) {
      const h = deepHit(app, e); const fill = app.fill;
      if (!h) { if (stage.hit(e)?.locked) { app.toast('잠긴 요소예요'); return; } setBg(app, fill, '배경색 채우기'); return; }
      if (e.shift && ['shape', 'path'].includes(h.n.type)) { store.patch([h.n.id], { stroke: { w: app.unit * 6, ...h.n.stroke, c: fill } }, '테두리 색 채우기'); return; }
      const p = fillPatch(h.n, fill, h); if (p) store.patch([h.n.id], p, '색 채우기'); else app.toast('사진에는 색을 채울 수 없어요. 보정 메뉴에서 색감을 바꿔 보세요');
    },
  };
}
export function gradient(app) {
  const { store, stage } = app; let a = null; let b = null; let hit = null;
  const fill = () => {
    const kind = app.opt('gradient', 'kind'); let cols = [mainColor(app.color), mainColor(app.color2)]; if (app.opt('gradient', 'flip')) cols = cols.reverse(); const s = [[0, cols[0]], [1, cols[1]]];
    const box = hit ? hit.n : { w: store.size.width, h: store.size.height }; const m = hit ? invert(worldOf(store, hit.n.id)) : null; const p = m ? apply(m, a.x, a.y) : [a.x, a.y]; const q = m ? apply(m, b.x, b.y) : [b.x, b.y]; const dx = q[0] - p[0]; const dy = q[1] - p[1]; const deg = Math.round(((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360);
    if (kind === 'rad') return { t: 'rad', cx: Math.min(1, Math.max(0, p[0] / box.w)), cy: Math.min(1, Math.max(0, p[1] / box.h)), r: Math.max(0.05, Math.hypot(dx, dy) / Math.max(box.w, box.h)), s };
    if (kind === 'con') return { t: 'con', a: deg, s: [...s, [1, cols[0]]].map(([, c], i) => [i / 2, c]) };
    return { t: 'lin', a: deg, s };
  };
  const put = () => { const f = fill(); if (hit) { const p = fillPatch(store.find(hit.n.id), f, hit); if (p) store.patch([hit.n.id], p, '그라디언트'); } else if (!store.page.photo) store.patchPage({ bg: f }, '그라디언트'); };
  return {
    cursor: 'crosshair', move(e, _s, down) { if (!down) { stage.hover = stage.hit(e)?.id || null; return; } if (!a) return; b = { x: e.x, y: e.y }; if (Math.hypot(b.x - a.x, b.y - a.y) * stage.view.z > 5) put(); },
    down(e) { hit = deepHit(app, e); if (hit && !fillPatch(hit.n, '#000000', hit)) { app.toast('이 요소에는 그라디언트를 넣을 수 없어요'); hit = null; return; } a = { x: e.x, y: e.y }; b = a; stage.busy = 'draw'; store.begin('그라디언트'); },
    up() { if (!a) return; if (Math.hypot(b.x - a.x, b.y - a.y) * stage.view.z <= 5) { const { width: W, height: H } = store.size; const n = hit?.n; const m = n && worldOf(store, n.id); const [x0, y0] = m ? apply(m, 0, 0) : [0, 0]; const [x1, y1] = m ? apply(m, n.w, n.h) : [W, H]; a = { x: x0, y: y0 }; b = { x: x1, y: y1 }; put(); } store.end(); a = b = null; },
    overlay(g) { if (!a) return; const p = stage.toScreen(a.x, a.y); const q = stage.toScreen(b.x, b.y); g.save(); g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); g.lineWidth = 2; g.strokeStyle = '#ffffff'; g.stroke(); g.restore(); dot(g, ...p, 6); dot(g, ...q, 6, true); },
    key(e) { if (e.key === 'Escape' && a) { store.cancel(); a = b = null; return true; } return false; },
  };
}
export function pattern(app) {
  const { store, stage } = app;
  return {
    cursor: 'crosshair', move(e, _s, down) { if (!down) stage.hover = stage.hit(e)?.id || null; },
    down(e) { const h = deepHit(app, e); const f = { t: 'pat', p: app.opt('pattern', 'kind'), fg: mainColor(app.color), bg: app.opt('pattern', 'clear') ? 'none' : mainColor(app.color2), k: app.opt('pattern', 'k') / 100 }; if (!h) { setBg(app, f, '패턴 채우기'); return; } const p = ['draw', 'svg', 'table', 'chart', 'image'].includes(h.n.type) ? null : fillPatch(h.n, f, h); if (p) store.patch([h.n.id], p, '패턴 채우기'); else app.toast('도형, 글자, 선, 배경에 패턴을 넣을 수 있어요'); },
  };
}
