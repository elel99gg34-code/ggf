// 선택·보기 도구 7종: 선택, 올가미, 손, 돋보기, 거리 재기, 색 뽑기, 영역 내보내기
import { cloneNode, lineEnds, make } from '../../core/doc.js';
import { apply, corners, intersects, invert, mul, nodeBounds, nodeMatrix, normRect, pointInPolygon, unionBounds } from '../../core/geometry.js';
import { getAsset } from '../../core/assets.js';
import { snapAngle } from '../../core/lines.js';
import { toHex } from '../../core/color.js';
import { round } from '../../core/util.js';
import { ACCENT, GUIDE, HANDLE } from '../stage.js';
import { bendLine, moveEnd, resizeMany, resizeNode, rotateMany, rotation } from '../transform.js';
import { collectTargets, snapBox, snapEdge, snapPoint } from '../snap.js';
import { selectionBox, toScope } from '../actions.js';

const linear = (m) => [m[0], m[1], m[2], m[3], 0, 0];

/** 꼬리표: 어두운 알약 안에 흰 글씨 */
export function badge(g, text, x, y, align = 'center') {
  g.save(); g.font = '600 12px Pretendard'; const w = g.measureText(text).width + 14; const left = align === 'center' ? x - w / 2 : x; g.fillStyle = 'rgba(20,20,23,.92)'; g.beginPath(); g.roundRect(left, y - 11, w, 22, 6); g.fill(); g.fillStyle = '#ffffff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(text, left + 7, y + 0.5); g.restore();
}

export function selectTool(app) {
  const { store, stage, text, cells } = app;
  let act = null; // 지금 하고 있는 끌기: { kind, … }
  let info = null; // 포인터 옆에 보여 줄 숫자
  const pageBox = () => { const m = store.scopeMatrix; return unionBounds(store.selected.map((n) => nodeBounds(n, m))); };
  const apart = (list) => new Map(list.map((n) => [n.id, n]));

  // 끄는 동안의 처리. 종류별로 하나씩
  const doing = {
    text: (e) => text.move(e),
    marquee(e) {
      const r = normRect(act.x, act.y, e.x, e.y); const m = store.scopeMatrix; stage.marquee = r;
      store.select([...act.base, ...store.siblings.filter((n) => !n.hidden && !n.locked && intersects(nodeBounds(n, m), r)).map((n) => n.id)]);
    },
    move(e) {
      const dx = e.x - act.x; const dy = e.y - act.y; let mx = e.shift && Math.abs(dy) > Math.abs(dx) ? 0 : dx; let my = e.shift && Math.abs(dx) >= Math.abs(dy) ? 0 : dy; stage.lines = [];
      if (!e.ctrl) { const s = snapBox(act.targets, { ...act.box, x: act.box.x + mx, y: act.box.y + my }, stage.snapTol); mx += s.dx; my += s.dy; stage.lines = s.lines; }
      const d = apply(invert(linear(store.scopeMatrix)), mx, my); const at = apart(act.list);
      store.patch([...at.keys()], (n) => ({ x: at.get(n.id).x + d[0], y: at.get(n.id).y + d[1] }));
    },
    resize(e) {
      let p = toScope(store, ...stage.toPage(e.sx - act.off[0], e.sy - act.off[1])); const { hx, hy } = act; stage.lines = [];
      if (act.multi) { const at = apart(resizeMany(act.list, act.box, hx, hy, p, e.alt)); store.patch([...at.keys()], (n) => at.get(n.id)); return; }
      const n0 = act.list[0]; const level = !n0.rot && !store.scope.length && !e.ctrl; const opt = { free: e.shift, center: e.alt, asset: (n0.type === 'image' && n0.asset && getAsset(n0.asset)) || null };
      if (level && (!(hx && hy) || e.shift)) {
        if (hx) { const s = snapEdge(act.targets, 'x', p[0], stage.snapTol, n0.y, n0.y + n0.h); p = [s.v, p[1]]; stage.lines.push(...s.lines); }
        if (hy) { const s = snapEdge(act.targets, 'y', p[1], stage.snapTol, n0.x, n0.x + n0.w); p = [p[0], s.v]; stage.lines.push(...s.lines); }
      }
      let next = resizeNode(n0, hx, hy, p, opt);
      if (level && hx && hy && !e.shift && !e.alt) {
        // 비율을 지키는 중에는 먼저 닿는 가장자리 하나에만 붙인다
        const ax = hx > 0 ? n0.x : n0.x + n0.w; const ay = hy > 0 ? n0.y : n0.y + n0.h; const X = snapEdge(act.targets, 'x', hx > 0 ? next.x + next.w : next.x, stage.snapTol, next.y, next.y + next.h); const Y = snapEdge(act.targets, 'y', hy > 0 ? next.y + next.h : next.y, stage.snapTol, next.x, next.x + next.w);
        const k = X.lines.length ? Math.abs(X.v - ax) / n0.w : Y.lines.length ? Math.abs(Y.v - ay) / n0.h : 0;
        if (k > 0.01) { next = resizeNode(n0, hx, hy, [ax + hx * n0.w * k, ay + hy * n0.h * k], opt); stage.lines = X.lines.length ? X.lines : Y.lines; }
      }
      store.patch([n0.id], () => next); info = n0.type === 'text' && hx && hy ? `글자 ${Math.round(next.size)}` : `${Math.round(next.w)} × ${Math.round(next.h)}`;
    },
    rotate(e) {
      const a = rotation(act.c, act.p0, [e.px, e.py], act.base, e.shift); const at = apart(rotateMany(act.list, act.c, a - act.base));
      store.patch([...at.keys()], (n) => { const m = at.get(n.id); return { x: m.x, y: m.y, rot: m.rot }; }); info = `${Math.round(a)}°`;
    },
    end(e) {
      const [a, b] = lineEnds(act.node); const fixed = act.which === 'a' ? b : a; let p = [e.px, e.py]; stage.lines = [];
      if (e.shift) p = snapAngle(...fixed, ...p);
      else if (!store.scope.length && !e.ctrl) { const s = snapPoint(act.targets, ...p, stage.snapTol); if (Math.abs(p[0] - fixed[0]) < stage.snapTol) s.x = fixed[0]; if (Math.abs(p[1] - fixed[1]) < stage.snapTol) s.y = fixed[1]; p = [s.x, s.y]; stage.lines = s.lines; }
      const next = moveEnd(act.node, act.which, p); store.patch([act.node.id], () => next); info = `${Math.round(Math.hypot(p[0] - fixed[0], p[1] - fixed[1]))}`;
    },
    bend(e) { const next = bendLine(act.node, [e.px, e.py]); store.patch([act.node.id], () => next); },
  };
  /** 손잡이를 잡았을 때 */
  function grab(h, e) {
    const f = stage.selectionFrame(); const list = store.selected; const targets = collectTargets(store, new Set(store.sel));
    if (h.id === 'rot') {
      const b = selectionBox(store); const n = list[0];
      act = { kind: 'rotate', c: f.multi ? [b.x + b.w / 2, b.y + b.h / 2] : [n.x + n.w / 2, n.y + n.h / 2], p0: [e.px, e.py], list, base: f.multi ? 0 : n.rot || 0 }; stage.busy = 'rotate'; store.begin('회전');
    } else if (f.line) { act = { kind: h.id === 'bend' ? 'bend' : 'end', which: h.id, node: f.node, targets }; stage.busy = 'line'; store.begin('선 모양 바꾸기'); } else {
      const [hx, hy] = HANDLE[h.id]; act = { kind: 'resize', hx, hy, list, box: selectionBox(store), targets, multi: f.multi, off: [e.sx - h.x, e.sy - h.y] }; stage.busy = 'resize'; store.begin('크기 바꾸기');
    }
    stage.setCursor(h.id === 'rot' ? 'grabbing' : h.cursor);
  }

  return {
    editing: () => text.active || cells.active,
    cursor(e) {
      if (text.active && text.inside(e)) return 'text';
      const h = stage.handleAt(e.sx, e.sy); if (h) return h.cursor;
      const hit = stage.hit(e); return hit && !hit.locked ? 'move' : 'default';
    },
    down(e) {
      if (cells.active) cells.stop();
      const h = stage.handleAt(e.sx, e.sy);
      if (text.active) { if (!h && text.inside(e)) { text.down(e); act = { kind: 'text' }; return; } text.stop(); }
      if (h && store.sel.length) { grab(h, e); return; }
      let hit = stage.hit(e);
      // 그룹 안에 들어와 있는데 바깥을 누르면 한 층씩 빠져나온다
      while (!hit && store.scope.length) { store.select([], store.scope.slice(0, -1)); e = stage.event(e.raw); hit = stage.hit(e); }
      if (!hit) { if (!e.shift) store.select([]); act = { kind: 'marquee', x: e.x, y: e.y, base: e.shift ? store.sel : [] }; return; }
      const was = store.sel.length === 1 && store.sel[0] === hit.id;
      if (e.shift) { store.toggle(hit.id); if (!store.sel.includes(hit.id)) return; } else if (!store.sel.includes(hit.id)) store.select([hit.id]);
      act = hit.locked ? null : { kind: 'press', e, was, id: hit.id };
    },
    move(e, _stage, down) {
      if (!down) { stage.hover = (!text.active && stage.hit(e)?.id) || null; return; }
      if (act?.kind === 'press') {
        if (Math.hypot(e.sx - act.e.sx, e.sy - act.e.sy) < 4) return;
        const from = act.e; store.begin(from.alt ? '복제' : '옮기기');
        if (from.alt) store.add(store.selected.map(cloneNode), '복제');
        act = { kind: 'move', x: from.x, y: from.y, list: store.selected.filter((n) => !n.locked), box: pageBox(), targets: collectTargets(store, new Set(store.sel)) }; stage.busy = 'move'; stage.hover = null;
      }
      if (act) doing[act.kind](e);
    },
    up(e) {
      const a = act; act = null; stage.marquee = null; info = null;
      if (!a || a.kind === 'marquee') return;
      if (a.kind === 'text') { text.up(e); return; }
      if (a.kind !== 'press') { store.end(); return; }
      const n = store.siblings.find((k) => k.id === a.id);
      if (!e.shift && store.sel.length > 1) store.select([a.id]);
      if (!a.was || e.shift || e.alt || !n) return;
      if (n.type === 'text') text.start(n.id, { at: e }); else if (n.type === 'table') this.dbl(e); // 이미 고른 글자를 한 번 더 누르면 바로 고쳐 쓴다
    },
    dbl(e) {
      if (text.active) return;
      const n = stage.hit(e);
      if (!n || n.locked) return;
      if (n.type === 'text') text.start(n.id, { all: true });
      else if (n.type === 'group') { store.select([], [...store.scope, n.id]); const kid = stage.hit(stage.event(e.raw)); if (kid) store.select([kid.id]); } else if (n.type === 'image') { if (n.asset) app.setTool('crop'); else app.pickPhotoFor(n.id); } else if (n.type === 'table') {
        const [lx, ly] = apply(invert(mul(store.scopeMatrix, nodeMatrix(n))), e.x, e.y); const find = (list, v) => { let s = 0; const i = list.findIndex((k) => { s += k; return v <= s; }); return i < 0 ? list.length - 1 : i; };
        cells.start(n.id, find(n.rh || Array(n.rows).fill(1 / n.rows), ly / n.h), find(n.cw || Array(n.cols).fill(1 / n.cols), lx / n.w));
      } else if (['chart', 'qr', 'barcode'].includes(n.type)) app.focusInspector();
    },
    key(e) {
      if (e.key !== 'Escape') return false;
      if (store.gesture) { store.cancel(); act = null; stage.busy = null; stage.lines = []; stage.marquee = null; return true; }
      if (store.scope.length) { store.select([store.scope.at(-1)], store.scope.slice(0, -1)); return true; }
      if (store.sel.length) { store.select([]); return true; }
      return false;
    },
    overlay(g) {
      if (text.active) text.overlay(g);
      if (info) badge(g, info, stage.pointer.sx, stage.pointer.sy + 34);
      const s = store.scope.length && store.find(store.scope.at(-1)); if (!s) return;
      const outer = store.scopeMatrix; g.save(); g.setLineDash([6, 4]); g.strokeStyle = ACCENT; g.globalAlpha = 0.6; g.lineWidth = 1; stage.poly(g, corners(s, outer).map(([x, y]) => stage.toScreen(x, y))); g.stroke(); g.restore();
    },
    deactivate() { text.stop(); cells.stop(); if (store.gesture) store.end(); act = null; },
  };
}

export function lassoTool(app) {
  const { store, stage } = app; let pts = null;
  return {
    cursor: 'crosshair',
    down(e) { pts = [[e.x, e.y]]; stage.busy = 'draw'; },
    move(e, _s, down) { if (down && pts) for (const q of e.points) pts.push([q.x, q.y]); },
    up() {
      if (!pts) return;
      const poly = pts; pts = null; const m = store.scopeMatrix;
      if (poly.length < 4) { const h = stage.hit(stage.event(stage.pointer.raw)); store.select(h ? [h.id] : []); return; }
      const hits = store.siblings.filter((n) => !n.hidden && !n.locked).filter((n) => { const b = nodeBounds(n, m); const c = corners(n, mul(m, nodeMatrix(n))); return pointInPolygon(b.x + b.w / 2, b.y + b.h / 2, poly) || c.filter(([x, y]) => pointInPolygon(x, y, poly)).length >= 2; });
      store.select(hits.map((n) => n.id)); app.setTool('select'); if (!hits.length) app.toast('올가미 안에 든 요소가 없어요');
    },
    overlay(g) { if (!pts) return; g.save(); g.fillStyle = `${ACCENT}1f`; g.strokeStyle = ACCENT; g.lineWidth = 1.5; g.setLineDash([6, 4]); stage.poly(g, pts.map(([x, y]) => stage.toScreen(x, y))); g.fill('evenodd'); g.stroke(); g.restore(); },
  };
}
export const handTool = () => ({ cursor: 'grab' });
export function zoomTool(app) {
  const { stage } = app; let a = null;
  return {
    cursor: (e) => (e.alt ? 'zoom-out' : 'zoom-in'),
    down(e) { a = e; }, move(e, _s, down) { if (down && a && Math.hypot(e.sx - a.sx, e.sy - a.sy) > 6) stage.marquee = normRect(a.x, a.y, e.x, e.y); },
    up(e) { const r = stage.marquee; stage.marquee = null; if (r && r.w * stage.view.z > 8) stage.zoomRect(r); else stage.zoomAt(e.alt || app.opt('zoom', 'out') ? 1 / 1.6 : 1.6, e.sx, e.sy); a = null; },
  };
}
export function measureTool(app) {
  const { store, stage } = app; let a = null; let b = null; let live = false;
  const text = () => { const w = Math.abs(b.x - a.x); const h = Math.abs(b.y - a.y); const d = Math.hypot(w, h); const deg = round((Math.atan2(a.y - b.y, b.x - a.x) * 180) / Math.PI, 1); return { d: round(d, 1), t: `${round(d, 1)}px · 가로 ${round(w, 1)} · 세로 ${round(h, 1)} · ${deg}°` }; };
  return {
    cursor: 'crosshair',
    down(e) { a = b = { x: e.x, y: e.y }; live = true; stage.targets = collectTargets(store, new Set()); },
    move(e, _s, down) { if (!down || !live) return; let p = { x: e.x, y: e.y }; if (e.shift) { const [x, y] = snapAngle(a.x, a.y, e.x, e.y); p = { x, y }; } else if (!e.ctrl) p = snapPoint(stage.targets, e.x, e.y, stage.snapTol); b = { x: p.x, y: p.y }; stage.lines = p.lines || []; },
    up() {
      live = false;
      if (Math.hypot(b.x - a.x, b.y - a.y) < 2) { a = b = null; return; }
      if (app.opt('measure', 'keep')) { // 치수선으로 남기기
        const size = Math.max(14, Math.min(store.size.width, store.size.height) * 0.026); const line = make.line(a.x, a.y, b.x, b.y, { stroke: { c: ACCENT, w: size * 0.1 }, cap1: 'bar', cap2: 'bar', name: '치수선' }); const t = make.text(`${Math.round(text().d)}px`, { size, fill: ACCENT, align: 'center' }); const L = Math.hypot(b.x - a.x, b.y - a.y); const nx = -(b.y - a.y) / L; const ny = (b.x - a.x) / L; const s = ny > 0 ? -1 : 1; t.x = (a.x + b.x) / 2 + nx * s * size * 1.2 - t.w / 2; t.y = (a.y + b.y) / 2 + ny * s * size * 1.2 - t.h / 2;
        store.add(make.group([line, t], { name: '치수' }), '치수선 넣기', { select: false }); a = b = null;
      }
    },
    overlay(g) { if (!a || !b) return; const [x0, y0] = stage.toScreen(a.x, a.y); const [x1, y1] = stage.toScreen(b.x, b.y); g.save(); g.strokeStyle = GUIDE; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.globalAlpha = 0.5; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y0); g.lineTo(x1, y1); g.stroke(); g.restore(); for (const [x, y] of [[x0, y0], [x1, y1]]) { g.fillStyle = GUIDE; g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); } badge(g, text().t, (x0 + x1) / 2, Math.min(y0, y1) - 20); },
    deactivate() { a = b = null; }, key(e) { if (e.key === 'Escape' && a) { a = b = null; return true; } return false; },
  };
}
export function eyedropperTool(app) {
  const { store, stage } = app;
  const sample = (e) => { const x = Math.round(e.sx * stage.dpr); const y = Math.round(e.sy * stage.dpr); if (x < 0 || y < 0 || x >= stage.scene.width || y >= stage.scene.height) return null; const d = stage.scene.getContext('2d').getImageData(x, y, 1, 1).data; return toHex({ r: d[0], g: d[1], b: d[2] }); };
  return {
    cursor: 'none',
    down(e) { const c = sample(e); if (!c) return; app.setColor(c); if (store.sel.length) app.applyColor(c); app.toast(`${c.toUpperCase()} 색을 뽑았어요`); if (!e.shift) app.setTool(app.previousTool || 'select'); },
    overlay(g) {
      const p = stage.pointer; if (!p.inside) return; const c = sample(p); const R = 54; const n = 11; const s = (R * 2) / n; g.save(); g.beginPath(); g.arc(p.sx, p.sy, R, 0, 7); g.clip(); g.imageSmoothingEnabled = false; const k = stage.dpr; const x = Math.round(p.sx * k); const y = Math.round(p.sy * k); g.fillStyle = '#222'; g.fillRect(p.sx - R, p.sy - R, R * 2, R * 2); g.drawImage(stage.scene, x - 5, y - 5, n, n, p.sx - R, p.sy - R, R * 2, R * 2); g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.strokeRect(p.sx - s / 2, p.sy - s / 2, s, s); g.strokeStyle = '#000000'; g.lineWidth = 1; g.strokeRect(p.sx - s / 2 - 1.5, p.sy - s / 2 - 1.5, s + 3, s + 3); g.restore(); g.lineWidth = 6; g.strokeStyle = c || '#888'; g.beginPath(); g.arc(p.sx, p.sy, R, 0, 7); g.stroke(); g.lineWidth = 1.5; g.strokeStyle = '#ffffff'; g.beginPath(); g.arc(p.sx, p.sy, R + 3.5, 0, 7); g.stroke();
      if (c) badge(g, c.toUpperCase(), p.sx, p.sy + R + 20);
    },
    key(e) { if (e.key === 'Escape') { app.setTool('select'); return true; } return false; },
  };
}
export function sliceTool(app) {
  const { store, stage } = app; let a = null; let r = null;
  return {
    cursor: 'crosshair',
    down(e) { const s = snapPoint(collectTargets(store, new Set()), e.x, e.y, stage.snapTol); a = s; r = null; stage.targets = collectTargets(store, new Set()); },
    move(e, _s, down) { if (!down || !a) return; const s = e.ctrl ? { x: e.x, y: e.y, lines: [] } : snapPoint(stage.targets, e.x, e.y, stage.snapTol); stage.lines = s.lines; let { x, y } = s; if (e.shift) { const m = Math.max(Math.abs(x - a.x), Math.abs(y - a.y)); x = a.x + Math.sign(x - a.x) * m; y = a.y + Math.sign(y - a.y) * m; } r = normRect(a.x, a.y, x, y); },
    up() { a = null; if (r && r.w > 4 && r.h > 4) { const { width: W, height: H } = store.size; const x = Math.max(0, r.x); const y = Math.max(0, r.y); const box = { x, y, w: Math.min(W, r.x + r.w) - x, h: Math.min(H, r.y + r.h) - y }; r = null; if (box.w > 2 && box.h > 2) app.exportRegion(box); else app.toast('작업 화면 안쪽을 끌어서 골라 주세요'); } },
    overlay(g) { if (!r) return; const [x, y] = stage.toScreen(r.x, r.y); const w = r.w * stage.view.z; const h = r.h * stage.view.z; g.save(); g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.rect(0, 0, stage.w, stage.h); g.rect(x, y, w, h); g.fill('evenodd'); g.strokeStyle = ACCENT; g.lineWidth = 1.5; g.strokeRect(x, y, w, h); g.restore(); badge(g, `${Math.round(r.w)} × ${Math.round(r.h)}`, x + w / 2, y + h + 20); },
  };
}
