// 사진 도구 13종: 자르기, 자유 오리기, 마법봉, 배경 제거, 모자이크, 흐림, 선명, 밝게, 어둡게, 복제 도장, 잡티 제거, 픽셀 유동화, 원근 맞추기
import { findNode } from '../../core/doc.js';
import { apply, boundsOf, invert } from '../../core/geometry.js';
import { clamp, makeCanvas, uid } from '../../core/util.js';
import { assetFromCanvas, canvasOf, dropAsset, getAsset, load, mayHaveAlpha, putAsset } from '../../core/assets.js';
import { cropFor, visibleRegion } from '../../core/render.js';
import { photoWindow } from '../../core/frames.js';
import { smooth as smoothPath } from '../../core/shapes.js';
import { applyMask, borderErase, healSpot, pinchWarp, pushWarp, sharpen, tone, wandErase, warpQuad } from '../../core/pixels.js';
import { ACCENT, HANDLE, dot } from '../stage.js';
import { deepHit, worldOf } from './color.js';
import { badge } from './nav.js';

/** 사진 요소의 좌표 변환 묶음. k = 페이지 1px 이 원본 몇 px 인지 */
export function photoSpace(store, n) {
  const a = getAsset(n.asset); if (!a) return null;
  const v = photoWindow(n); const r = visibleRegion(a.w, a.h, n.crop, v.w, v.h); const m = worldOf(store, n.id); const inv = invert(m);
  return { a, v, r, m, k: 1 / r.s, toPixel: (x, y) => { const [lx, ly] = apply(inv, x, y); return [(lx - v.x) / r.s + r.x, (ly - v.y) / r.s + r.y]; }, toPage: (px, py) => apply(m, (px - r.x) * r.s + v.x, (py - r.y) * r.s + v.y) };
}
/** 지금 다룰 사진: 이미 고른 사진이 포인터 아래 있으면 그것, 아니면 눌린 사진 */
export function photoAt(app, e) {
  const s = app.store.single;
  if (s?.type === 'image' && s.asset) { const [lx, ly] = apply(invert(worldOf(app.store, s.id)), e.x, e.y); if (lx >= 0 && ly >= 0 && lx <= s.w && ly <= s.h) return s; }
  const h = deepHit(app, e); return h?.n.type === 'image' && h.n.asset ? h.n : null;
}
const needPhoto = (app) => app.toast('사진 위에서 써 주세요. 사진은 업로드 탭에서 넣을 수 있어요');
const nodeOf = (store, id) => findNode(store.page.nodes, id)?.node || null;

// ── 문지르는 도구의 뼈대 ─────────────────────────────────────────────────────
function softDisc(r, hard) { const s = Math.ceil(r * 2) + 2; const c = makeCanvas(s, s); const g = c.getContext('2d'); const q = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, r); q.addColorStop(0, '#000'); q.addColorStop(clamp(hard, 0, 0.97), '#000'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, s, s); return c; }
const pieceOf = (src, x, y, w, h, filter) => { const c = makeCanvas(w, h); const g = c.getContext('2d', { willReadFrequently: true }); if (filter) g.filter = filter; g.drawImage(src, -x, -y); return c; };

/**
 * 붓처럼 문질러 사진을 고치는 도구.
 *   dab(작업, x, y, r)  한 번 찍기 — 작업 = { src: 원래 그림, g: 고치는 그림, disc: 붓 모양, opt }
 *   done(작업)          손을 뗐을 때 한 번 (선택)
 */
function retouch(app, id, label, { dab, start, done, overlay, before, gap = 0.22 }) {
  const { store, stage } = app; let job = null; let queue = [];
  const run = () => {
    if (!job?.g) return;
    const { space, r } = job; let hit = false;
    for (const q of queue) {
      const [x, y] = space.toPixel(q.x, q.y); const X = x * job.f; const Y = y * job.f; const l = job.last; const d = l ? Math.hypot(X - l[0], Y - l[1]) : 0; const step = Math.max(1, r * gap); const n = l ? Math.floor(d / step) : 1;
      for (let i = 1; i <= n; i++) { const t = l ? (i * step) / d : 1; const nx = l ? l[0] + (X - l[0]) * t : X; const ny = l ? l[1] + (Y - l[1]) * t : Y; dab(job, nx, ny, r, job.last); job.last = [nx, ny]; hit = true; }
    }
    queue = []; if (hit) store.patch([job.id], { rev: (job.rev = (job.rev || 0) + 1) });
  };
  return {
    cursor: 'none',
    async down(e) {
      if (before?.(e) === false) return;
      const n = photoAt(app, e); if (!n) { needPhoto(app); return; }
      const space = photoSpace(store, n); const a = getAsset(n.asset); const me = { id: n.id, space, f: 1, opt: (k) => app.opt(id, k), first: e }; job = me; queue = [e]; store.begin(label); stage.busy = 'draw'; if (store.sel[0] !== n.id && !store.scope.length && store.siblings.includes(n)) store.select([n.id]);
      const canvas = await canvasOf(a.id); if (job !== me) return; await load(a);
      me.f = canvas.width / a.w; me.r = Math.max(1.5, (app.opt(id, 'size') / 2) * space.k * me.f); me.canvas = canvas; me.src = a.vector ? await canvasOf(a.id) : a.src; me.g = canvas.getContext('2d', { willReadFrequently: true }); me.alpha = mayHaveAlpha(a); me.disc = softDisc(me.r, app.opt(id, 'hard') === undefined ? 0.55 : app.opt(id, 'hard') / 100); me.name = a.name;
      start?.(me); const live = putAsset({ name: a.name, w: canvas.width, h: canvas.height, src: canvas }); live.live = true; me.live = live.id; store.patch([n.id], { asset: live.id }); run(); if (me.ended) this.up();
    },
    move(e, _s, down) { if (!down) { stage.hover = null; return; } if (!job) return; queue.push(...e.points); run(); },
    up() {
      if (!job) return;
      if (!job.g) { job.ended = true; return; }
      const j = job; run(); job = null; done?.(j); const a = assetFromCanvas(j.canvas, j.name, { alpha: j.alpha }); store.patch([j.id], { asset: a.id, rev: undefined }); store.end(); dropAsset(j.live);
    },
    overlay(g) { overlay?.(g, job); const p = stage.pointer; if (!p.inside) return; const r = Math.max(3, (app.opt(id, 'size') * stage.view.z) / 2); g.save(); g.beginPath(); g.arc(p.sx, p.sy, r, 0, 7); g.lineWidth = 2.5; g.strokeStyle = 'rgba(0,0,0,.5)'; g.stroke(); g.lineWidth = 1.2; g.strokeStyle = '#ffffff'; g.stroke(); g.restore(); },
    key(e) { if (e.key === '[' || e.key === ']') { app.setOpt(id, 'size', Math.max(4, Math.round(app.opt(id, 'size') * (e.key === ']' ? 1.15 : 0.87)))); return true; } return false; },
    deactivate() { if (job) this.up(); },
  };
}
/** 효과를 입힌 조각을 둥근 붓 모양으로 찍는다 */
function stampPiece(job, piece, x, y, alpha = 1) { const g = piece.getContext('2d'); g.filter = 'none'; g.globalCompositeOperation = 'destination-in'; g.drawImage(job.disc, 0, 0); job.g.globalAlpha = alpha; job.g.drawImage(piece, x, y); job.g.globalAlpha = 1; }
const corner = (job, x, y) => [Math.round(x - job.disc.width / 2), Math.round(y - job.disc.height / 2), job.disc.width];

export const mosaic = (app) => retouch(app, 'mosaic', '모자이크', {
  start(j) { const b = Math.max(2, Math.round(j.opt('block') * j.space.k * j.f)); const w = Math.ceil(j.canvas.width / b); const h = Math.ceil(j.canvas.height / b); const small = makeCanvas(w, h); const g = small.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(j.src, 0, 0, j.canvas.width / b, j.canvas.height / b); const big = makeCanvas(j.canvas.width, j.canvas.height); const q = big.getContext('2d'); q.imageSmoothingEnabled = false; q.drawImage(small, 0, 0, w * b, h * b); j.fx = big; },
  dab(j, x, y) { const [px, py, s] = corner(j, x, y); stampPiece(j, pieceOf(j.fx, px, py, s, s), px, py); },
});
export const blur = (app) => retouch(app, 'blur', '흐리게', {
  start(j) { const px = Math.max(1, j.opt('amount') * 0.25 * j.space.k * j.f); const c = makeCanvas(j.canvas.width, j.canvas.height); const g = c.getContext('2d'); g.drawImage(j.src, 0, 0); g.filter = `blur(${px}px)`; g.drawImage(j.src, 0, 0); j.fx = c; },
  dab(j, x, y) { const [px, py, s] = corner(j, x, y); stampPiece(j, pieceOf(j.fx, px, py, s, s), px, py); },
});
const pixelDab = (fn) => (j, x, y) => { const [px, py, s] = corner(j, x, y); const c = pieceOf(j.src, px, py, s, s); const g = c.getContext('2d'); g.putImageData(fn(g.getImageData(0, 0, s, s), j), 0, 0); stampPiece(j, c, px, py); };
export const sharpenBrush = (app) => retouch(app, 'sharpen', '선명하게', { dab: pixelDab((d, j) => sharpen(d, j.opt('amount') / 90)) });
export const dodge = (app) => retouch(app, 'dodge', '밝게', { dab: pixelDab((d, j) => tone(d, j.opt('amount') / 160)) });
export const burn = (app) => retouch(app, 'burn', '어둡게', { dab: pixelDab((d, j) => tone(d, -j.opt('amount') / 160)) });

/** 복제 도장: Alt+클릭으로 가져올 곳을 정하고 문지르면 그대로 옮겨 찍는다 */
export function clone(app) {
  const { stage } = app; let from = null; let shift = null;
  const tool = retouch(app, 'clone', '복제 도장', {
    before(e) { if (e.alt) { const n = photoAt(app, e); if (!n) { needPhoto(app); return false; } from = { id: n.id, x: e.x, y: e.y }; shift = null; app.hint('이제 덮을 곳을 문질러 주세요'); return false; } if (!from) { app.toast('먼저 Alt를 누른 채 복사할 곳을 눌러 주세요'); return false; } if (!shift || !app.opt('clone', 'fixed')) shift = { x: from.x - e.x, y: from.y - e.y }; return true; },
    start(j) { const p = j.space.toPixel(j.first.x, j.first.y); const q = j.space.toPixel(j.first.x + shift.x, j.first.y + shift.y); j.dx = (q[0] - p[0]) * j.f; j.dy = (q[1] - p[1]) * j.f; },
    dab(j, x, y) { const [px, py, s] = corner(j, x, y); stampPiece(j, pieceOf(j.src, px + Math.round(j.dx), py + Math.round(j.dy), s, s), px, py, j.opt('amount') / 100); },
    overlay(g, job) { const p = stage.pointer; if (!from) return; const [x, y] = job && shift ? stage.toScreen(p.x + shift.x, p.y + shift.y) : stage.toScreen(from.x, from.y); g.save(); for (const [w, c] of [[4, 'rgba(0,0,0,.5)'], [1.6, '#ffffff']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(x - 9, y); g.lineTo(x + 9, y); g.moveTo(x, y - 9); g.lineTo(x, y + 9); g.stroke(); } g.restore(); },
  });
  tool.activate = () => { from = null; app.hint('Alt를 누른 채 복사할 곳을 먼저 눌러 주세요'); };
  return tool;
}
export const heal = (app) => retouch(app, 'heal', '잡티 제거', {
  gap: 0.5, start(j) { j.spots = []; },
  dab(j, x, y) { j.spots.push([x, y]); const { g } = j; g.save(); g.globalAlpha = 0.28; g.fillStyle = ACCENT; g.beginPath(); g.arc(x, y, j.r, 0, 7); g.fill(); g.restore(); },
  done(j) { j.g.drawImage(j.src, 0, 0, j.canvas.width, j.canvas.height); const { r } = j; for (const [x, y] of j.spots) { const m = Math.ceil(r * 7); const px = Math.max(0, Math.floor(x - m)); const py = Math.max(0, Math.floor(y - m)); const w = Math.min(j.canvas.width, Math.ceil(x + m)) - px; const h = Math.min(j.canvas.height, Math.ceil(y + m)) - py; const d = j.g.getImageData(px, py, w, h); if (healSpot(d, x - px, y - py, r)) j.g.putImageData(d, px, py); } },
});
export const liquify = (app) => retouch(app, 'liquify', '픽셀 유동화', {
  gap: 0.12,
  dab(j, x, y, r, last) {
    const mode = j.opt('mode'); const m = Math.ceil(r + 4); const px = Math.max(0, Math.floor(x - m)); const py = Math.max(0, Math.floor(y - m)); const w = Math.min(j.canvas.width, Math.ceil(x + m)) - px; const h = Math.min(j.canvas.height, Math.ceil(y + m)) - py; if (w < 2 || h < 2) return;
    if (mode === 'push' && !last) return;
    const d = j.g.getImageData(px, py, w, h); const s = j.opt('amount') / 100; if (mode === 'push') pushWarp(d, x - px, y - py, r, (x - last[0]) * s * 1.4, (y - last[1]) * s * 1.4); else pinchWarp(d, x - px, y - py, r, (mode === 'bloat' ? 1 : -1) * s * 0.16); j.g.putImageData(d, px, py);
  },
});

// ── 한 번 누르는 도구 ────────────────────────────────────────────────────────
/** 픽셀을 고친 새 사진으로 바꿔 끼운다. fn(canvas, g) 가 false 를 돌려주면 그만둔다 */
async function replacePhoto(app, n, label, fn, { alpha = true } = {}) {
  const { store } = app; const c = await canvasOf(n.asset); const g = c.getContext('2d', { willReadFrequently: true }); if ((await fn(c, g)) === false) return false;
  const a = assetFromCanvas(c, getAsset(n.asset)?.name, { alpha }); if (!nodeOf(store, n.id)) return false; store.patch([n.id], { asset: a.id }, label); return true;
}
export function wand(app) {
  return {
    cursor: 'crosshair',
    async down(e) {
      const n = photoAt(app, e); if (!n) { needPhoto(app); return; }
      const s = photoSpace(app.store, n); const [x, y] = s.toPixel(e.x, e.y); await app.busy('비슷한 색을 지우는 중', () => replacePhoto(app, n, '마법봉', (c, g) => { const f = c.width / s.a.w; const d = g.getImageData(0, 0, c.width, c.height); if (!wandErase(d, x * f, y * f, app.opt('wand', 'tol'), !app.opt('wand', 'all'))) return false; g.putImageData(d, 0, 0); return true; }));
    },
  };
}
/** 배경 제거: 누른 물체를 AI 가 찾아 남기고 나머지를 지운다. Shift 로 누르면 남길 물체를 더한다 */
export function bgremove(app) {
  let memo = null; // 방금 지운 결과: { id, asset: 결과 사진, base: 지우기 전 사진, mask }
  return {
    cursor: 'crosshair', activate() { memo = null; app.hint('남기고 싶은 사람이나 물건을 눌러 주세요'); },
    async down(e) {
      const n = photoAt(app, e); if (!n) { needPhoto(app); return; }
      const s = photoSpace(app.store, n); const [x, y] = s.toPixel(e.x, e.y); const mode = app.opt('bgremove', 'mode'); const more = e.shift && mode === 'ai' && memo?.id === n.id && memo.asset === n.asset;
      const r = await removeBackground(app, n, { x: x / s.a.w, y: y / s.a.h }, mode, more ? memo : null); if (r && mode === 'ai') { memo = { id: n.id, asset: nodeOf(app.store, n.id)?.asset, ...r }; app.hint('더 남길 곳이 있으면 Shift를 누른 채 눌러 주세요'); }
    },
  };
}
/** 지웠으면 { base, mask }, 못 지웠으면 null */
export async function removeBackground(app, n, point = { x: 0.5, y: 0.5 }, mode = 'ai', memo = null) {
  let keep = null; const base = memo?.base || n.asset;
  const ok = await app.busy('배경을 지우는 중', () => replacePhoto(app, { ...n, asset: base }, '배경 제거', async (c, g) => {
    const d = g.getImageData(0, 0, c.width, c.height);
    if (mode === 'color') { if (!borderErase(d, app.opt('bgremove', 'tol'))) return false; } else { const mask = await app.segment(c, point); if (!mask) return false; if (memo) for (let i = 0; i < mask.length; i++) mask[i] = Math.max(mask[i], memo.mask[i]); applyMask(d, mask); keep = mask; }
    g.putImageData(d, 0, 0); return true;
  }));
  if (ok === false) app.toast('배경을 구분하지 못했어요. 다른 곳을 누르거나 방식을 바꿔 보세요'); return ok ? { base, mask: keep } : null;
}

/** 자유 오리기: 끌어서 두른 부분만 남긴다 */
export function cutout(app) {
  const { store, stage } = app; let pts = null; let n = null;
  return {
    cursor: 'crosshair',
    down(e) { n = photoAt(app, e); if (!n) { needPhoto(app); return; } pts = [[e.x, e.y]]; stage.busy = 'draw'; }, move(e, _s, down) { if (down && pts) for (const q of e.points) pts.push([q.x, q.y]); },
    async up() {
      const poly = pts; pts = null; if (!poly || poly.length < 8) return;
      const s = photoSpace(store, n); const target = n; const keep = app.opt('cutout', 'keep'); const soft = app.opt('cutout', 'soft');
      await app.busy('오리는 중', async () => {
        const c = await canvasOf(target.asset); const f = c.width / s.a.w; const px = poly.filter((_, i) => i % 2 === 0).map(([x, y]) => s.toPixel(x, y).map((v) => v * f)); const b = boundsOf(px); const x0 = clamp(Math.floor(b.x - 2), 0, c.width); const y0 = clamp(Math.floor(b.y - 2), 0, c.height); const w = clamp(Math.ceil(b.x + b.w + 2), 0, c.width) - x0; const h = clamp(Math.ceil(b.y + b.h + 2), 0, c.height) - y0; if (w < 3 || h < 3) return;
        const o = makeCanvas(w, h); const g = o.getContext('2d'); g.translate(-x0, -y0); g.fillStyle = '#000'; if (soft) g.filter = `blur(${Math.max(1, soft * 0.12 * s.k * f)}px)`; g.fill(new Path2D(smoothPath(px, true))); g.filter = 'none'; g.globalCompositeOperation = 'source-in'; g.drawImage(c, 0, 0);
        const a = assetFromCanvas(o, `${s.a.name} 조각`, { alpha: true }); const [cx, cy] = s.toPage((x0 + w / 2) / f, (y0 + h / 2) / f); const inv = invert(store.scopeMatrix); const [ux, uy] = apply(inv, cx, cy); const W = (w / f) * s.r.s; const H = (h / f) * s.r.s; const base = { ...target, id: keep ? uid() : target.id, asset: a.id, crop: { cx: 0.5, cy: 0.5, z: 1 }, mask: null, frame: null, x: ux - W / 2, y: uy - H / 2, w: W, h: H, erase: undefined };
        if (keep) store.add(base, '오리기'); else store.patch([target.id], () => base, '오리기'); store.select([base.id]); app.setTool('select');
      });
    },
    overlay(g) { if (!pts) return; g.save(); g.beginPath(); g.rect(0, 0, stage.w, stage.h); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](...stage.toScreen(x, y))); g.closePath(); g.fillStyle = 'rgba(0,0,0,.4)'; g.fill('evenodd'); g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](...stage.toScreen(x, y))); g.closePath(); g.lineWidth = 3; g.strokeStyle = '#ffffff'; g.stroke(); g.lineWidth = 1.5; g.setLineDash([6, 4]); g.strokeStyle = ACCENT; g.stroke(); g.restore(); },
    deactivate() { pts = null; },
  };
}

// ── 자르기 ──────────────────────────────────────────────────────────────────
export const RATIOS = { free: ['자유롭게', 0], '1:1': ['정사각형', 1], '4:5': ['4:5', 0.8], '3:4': ['3:4', 0.75], '4:3': ['4:3', 4 / 3], '16:9': ['16:9', 16 / 9], '9:16': ['9:16', 9 / 16], '3:2': ['3:2', 1.5] };
export function crop(app) {
  const { store, stage } = app; let id = null; let act = null;
  const node = () => (id ? store.find(id) : null); const plain = (n) => !n.mask && !n.frame;
  /** 사진 전체의 네 귀 (화면 좌표) 와 창의 네 귀 */
  const quads = (n) => { const s = photoSpace(store, n); const S = (x, y) => stage.toScreen(...s.toPage(x, y)); const { r, a } = s; return { s, full: [S(0, 0), S(a.w, 0), S(a.w, a.h), S(0, a.h)], win: [S(r.x, r.y), S(r.x + r.w, r.y), S(r.x + r.w, r.y + r.h), S(r.x, r.y + r.h)] }; };
  const spots = (n) => { const { win: w } = quads(n); const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return { nw: w[0], ne: w[1], se: w[2], sw: w[3], n: mid(w[0], w[1]), e: mid(w[1], w[2]), s: mid(w[2], w[3]), w: mid(w[3], w[0]) }; };
  /** 창을 원본의 영역 r(픽셀)에 맞춘다. 사진은 화면에서 움직이지 않는다 */
  const setRegion = (n0, s0, r) => {
    const { a } = s0; const x = clamp(r.x, 0, a.w - 2); const y = clamp(r.y, 0, a.h - 2); const w = clamp(r.w, 2, a.w - x); const h = clamp(r.h, 2, a.h - y); const W = w * s0.r.s; const H = h * s0.r.s; const [cx, cy] = s0.toPage(x + w / 2, y + h / 2); const [ux, uy] = apply(invert(store.scopeMatrix), cx, cy);
    store.patch([n0.id], { x: ux - W / 2, y: uy - H / 2, w: W, h: H, crop: cropFor(a.w, a.h, { x, y, w, h }, W, H) }, '자르기', { merge: 'crop' });
  };
  const begin = (n) => { id = n?.id || null; if (n) { store.select([n.id]); app.setOpt('crop', 'zoom', Math.round((n.crop?.z || 1) * 100), true); } };
  const tool = {
    activate() { const n = store.single; if (n?.type === 'image' && n.asset) begin(n); else { begin(null); app.hint('자를 사진을 눌러 주세요'); } }, deactivate() { if (store.gesture) store.end(); id = null; },
    editing: () => !!node(),
    cursor(e) { const n = node(); if (!n) return 'default'; if (plain(n)) for (const [k, [x, y]] of Object.entries(spots(n))) if (Math.hypot(x - e.sx, y - e.sy) < 14) return { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize' }[k] || 'ew-resize'; return 'move'; },
    down(e) {
      let n = node(); const hit = photoAt(app, e);
      if (!n) { if (hit) begin(hit); else app.setTool('select'); return; }
      if (plain(n)) for (const [k, [x, y]] of Object.entries(spots(n))) if (Math.hypot(x - e.sx, y - e.sy) < 14) { act = { kind: 'edge', h: HANDLE[k], n, s: photoSpace(store, n) }; store.begin('자르기'); return; }
      const { s } = quads(n); const [px, py] = s.toPixel(e.x, e.y); if (px < 0 || py < 0 || px > s.a.w || py > s.a.h) { app.setTool('select'); return; }
      n = node(); act = { kind: 'pan', n, s, p: [px, py] }; store.begin('사진 위치 옮기기');
    },
    move(e, _s, down) {
      if (!down || !act) return; const { n, s } = act; const [px, py] = s.toPixel(e.x, e.y); const { r, a } = s;
      if (act.kind === 'pan') { const nr = { ...r, x: clamp(r.x - (px - act.p[0]), 0, a.w - r.w), y: clamp(r.y - (py - act.p[1]), 0, a.h - r.h) }; store.patch([n.id], { crop: { ...cropFor(a.w, a.h, nr, s.v.w, s.v.h), z: n.crop?.z || 1 } }); return; }
      const [hx, hy] = act.h; const k = RATIOS[app.opt('crop', 'ratio')]?.[1] || (e.shift ? r.w / r.h : 0); let x0 = r.x; let y0 = r.y; let x1 = r.x + r.w; let y1 = r.y + r.h; const X = clamp(px, 0, a.w); const Y = clamp(py, 0, a.h);
      if (hx < 0) x0 = Math.min(X, x1 - 4); if (hx > 0) x1 = Math.max(X, x0 + 4); if (hy < 0) y0 = Math.min(Y, y1 - 4); if (hy > 0) y1 = Math.max(Y, y0 + 4);
      if (k) { // 비율 고정: 반대쪽 귀(또는 변의 가운데)를 두고 맞춘다
        let w = x1 - x0; let h = y1 - y0; if (hx && hy) { if (w / h > k) w = h * k; else h = w / k; } else if (hx) h = w / k; else w = h * k; const maxW = hx < 0 ? x1 : hx > 0 ? a.w - x0 : a.w; const maxH = hy < 0 ? y1 : hy > 0 ? a.h - y0 : a.h; const q = Math.min(1, maxW / w, maxH / h); w *= q; h *= q; if (hx < 0) x0 = x1 - w; else if (hx > 0) x1 = x0 + w; else { x0 = clamp((x0 + x1) / 2 - w / 2, 0, a.w - w); x1 = x0 + w; } if (hy < 0) y0 = y1 - h; else if (hy > 0) y1 = y0 + h; else { y0 = clamp((y0 + y1) / 2 - h / 2, 0, a.h - h); y1 = y0 + h; }
      }
      setRegion(n, s, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    },
    up() { if (!act) return; act = null; store.end(); const n = node(); if (n) app.setOpt('crop', 'zoom', Math.round((n.crop?.z || 1) * 100), true); },
    dbl() { app.setTool('select'); }, key(e) { if (e.key === 'Enter' || e.key === 'Escape') { app.setTool('select'); return true; } return false; },
    /** 위쪽 옵션이 바뀌었을 때 */
    option(k, v) {
      const n = node(); if (!n) return; const s = photoSpace(store, n); const { a, r } = s;
      if (k === 'zoom') store.patch([n.id], { crop: { cx: n.crop?.cx ?? 0.5, cy: n.crop?.cy ?? 0.5, z: Math.max(1, v / 100) } }, '사진 확대', { merge: 'crop-zoom' });
      else if (k === 'ratio' && RATIOS[v][1] && plain(n)) { const q = RATIOS[v][1]; let { w, h } = r; if (w / h > q) w = h * q; else h = w / q; setRegion(n, s, { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h }); } else if (k === 'reset') { if (plain(n)) setRegion(n, s, { x: 0, y: 0, w: a.w, h: a.h }); store.patch([n.id], { crop: { cx: 0.5, cy: 0.5, z: 1 } }, '자르기 되돌리기'); app.setOpt('crop', 'zoom', 100, true); } else if (k === 'done') app.setTool('select');
    },
    overlay(g) {
      const n = node(); if (!n) return undefined; const { full, win, s } = quads(n); const { r, a } = s; g.save();
      // 잘려 나가는 부분도 흐리게 보여 줘서 어디까지 있는지 알 수 있다
      if (a.src) { const { x, y, z } = stage.view; g.save(); g.transform(z, 0, 0, z, x, y); g.transform(...s.m); g.beginPath(); g.rect(s.v.x - r.x * r.s, s.v.y - r.y * r.s, a.w * r.s, a.h * r.s); g.rect(s.v.x, s.v.y, s.v.w, s.v.h); g.clip('evenodd'); g.globalAlpha = 0.38; g.drawImage(a.src, s.v.x - r.x * r.s, s.v.y - r.y * r.s, a.w * r.s, a.h * r.s); g.restore(); }
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1; stage.poly(g, full); g.stroke(); g.strokeStyle = ACCENT; g.lineWidth = 2; stage.poly(g, win); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1; g.beginPath(); const L = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; for (const t of [1 / 3, 2 / 3]) { g.moveTo(...L(win[0], win[1], t)); g.lineTo(...L(win[3], win[2], t)); g.moveTo(...L(win[0], win[3], t)); g.lineTo(...L(win[1], win[2], t)); } g.stroke(); g.restore();
      if (plain(n)) { const ang = Math.atan2(win[1][1] - win[0][1], win[1][0] - win[0][0]); for (const [k, [x, y]] of Object.entries(spots(n))) { const [hx, hy] = HANDLE[k]; g.save(); g.translate(x, y); g.rotate(ang); g.lineCap = g.lineJoin = 'round'; g.beginPath(); if (hx && hy) { g.moveTo(-hx * 16, 0); g.lineTo(0, 0); g.lineTo(0, -hy * 16); } else if (hx) { g.moveTo(0, -9); g.lineTo(0, 9); } else { g.moveTo(-9, 0); g.lineTo(9, 0); } g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 7; g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 4.5; g.stroke(); g.restore(); } }
      badge(g, `${Math.round(r.w)} × ${Math.round(r.h)}`, (win[2][0] + win[3][0]) / 2, Math.max(win[2][1], win[3][1]) + 22); return 'only';
    },
  };
  return tool;
}

// ── 원근 맞추기 ─────────────────────────────────────────────────────────────
export function perspective(app) {
  const { store, stage } = app; let id = null; let pts = null; let grab = -1; let base = null; let image = null;
  const open = async (n) => { id = n.id; store.select([n.id]); const s = photoSpace(store, n); const { r } = s; pts = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]].map(([x, y]) => s.toPage(x, y)); base = JSON.stringify(pts); const k = Math.min(1, 700 / Math.max(r.w, r.h)); await load(s.a); const c = makeCanvas(r.w * k, r.h * k); const f = s.a.src.width / s.a.w; c.getContext('2d').drawImage(s.a.src, r.x * f, r.y * f, r.w * f, r.h * f, 0, 0, c.width, c.height); image = c; stage.hide = new Set([id]); stage.invalidate(); app.hint('네 귀를 끌어 맞춘 뒤 Enter를 누르거나 완료를 눌러 주세요'); };
  const close = () => { id = null; pts = null; image = null; grab = -1; stage.hide = new Set(); stage.invalidate(); };
  const commit = async () => {
    const n = id && store.find(id); if (!n || !pts) { close(); return; }
    const quad = pts; if (JSON.stringify(quad) === base) { close(); return; }
    const s = photoSpace(store, n); close();
    await app.busy('원근을 맞추는 중', async () => {
      const c = await canvasOf(n.asset); const f = c.width / s.a.w; const { r } = s; const cut = makeCanvas(Math.max(2, r.w * f), Math.max(2, r.h * f)); const cg = cut.getContext('2d', { willReadFrequently: true }); cg.drawImage(c, -r.x * f, -r.y * f); const b = boundsOf(quad); const k = Math.min(s.k * f, 4000 / Math.max(b.w, b.h)); const w = Math.max(2, Math.round(b.w * k)); const h = Math.max(2, Math.round(b.h * k)); const out = warpQuad(cg.getImageData(0, 0, cut.width, cut.height), quad.map(([x, y]) => [(x - b.x) * k, (y - b.y) * k]), w, h); const o = makeCanvas(w, h); o.getContext('2d').putImageData(out, 0, 0); const a = assetFromCanvas(o, s.a.name, { alpha: true }); const inv = invert(store.scopeMatrix); const [cx, cy] = apply(inv, b.x + b.w / 2, b.y + b.h / 2);
      store.patch([n.id], { asset: a.id, crop: { cx: 0.5, cy: 0.5, z: 1 }, mask: null, frame: null, erase: undefined, rot: 0, flipX: undefined, flipY: undefined, x: cx - b.w / 2, y: cy - b.h / 2, w: b.w, h: b.h }, '원근 맞추기');
    });
  };
  return {
    editing: () => !!pts, activate() { const n = store.single; if (n?.type === 'image' && n.asset) open(n); else app.hint('비틀 사진을 눌러 주세요'); }, deactivate() { commit(); },
    cursor: (e) => (pts?.some(([x, y]) => { const [a, b] = stage.toScreen(x, y); return Math.hypot(a - e.sx, b - e.sy) < 16; }) ? 'grab' : 'default'),
    down(e) { if (!pts) { const n = photoAt(app, e); if (n) open(n); else needPhoto(app); return; } grab = pts.findIndex(([x, y]) => { const [a, b] = stage.toScreen(x, y); return Math.hypot(a - e.sx, b - e.sy) < 18; }); if (grab < 0) app.setTool('select'); },
    move(e, _s, down) { if (down && grab >= 0 && pts) { const next = pts.map((p, i) => (i === grab ? [e.x, e.y] : p)); if (convex(next)) pts = next; } }, up() { grab = -1; }, option(k) { if (k === 'done') app.setTool('select'); if (k === 'reset' && id) { const n = store.find(id); close(); open(n); } },
    key(e) { if (e.key === 'Enter') { app.setTool('select'); return true; } if (e.key === 'Escape') { close(); app.setTool('select'); return true; } return false; },
    overlay(g) {
      if (!pts || !image) return undefined; const q = pts.map(([x, y]) => stage.toScreen(x, y)); drawQuad(g, image, q); g.save(); g.strokeStyle = ACCENT; g.lineWidth = 2; stage.poly(g, q); g.stroke(); g.restore(); q.forEach((p, i) => dot(g, ...p, i === grab ? 10 : 8)); return 'only';
    },
  };
}
const convex = (p) => { let s = 0; for (let i = 0; i < 4; i++) { const [a, b, c] = [p[i], p[(i + 1) % 4], p[(i + 2) % 4]]; const k = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); if (Math.abs(k) < 1) return false; if (s && Math.sign(k) !== s) return false; s = Math.sign(k); } return true; };
/** 네 점에 맞춰 그림을 잘게 나눠 그린다 (미리보기용) */
function drawQuad(g, img, q) {
  const [p0, p1, p2, p3] = q; const dx1 = p1[0] - p2[0]; const dx2 = p3[0] - p2[0]; const dx3 = p0[0] - p1[0] + p2[0] - p3[0]; const dy1 = p1[1] - p2[1]; const dy2 = p3[1] - p2[1]; const dy3 = p0[1] - p1[1] + p2[1] - p3[1]; const den = dx1 * dy2 - dx2 * dy1 || 1e-9; const G = (dx3 * dy2 - dx2 * dy3) / den; const H = (dx1 * dy3 - dx3 * dy1) / den; const at = (u, v) => { const w = G * u + H * v + 1; return [((p1[0] - p0[0] + G * p1[0]) * u + (p3[0] - p0[0] + H * p3[0]) * v + p0[0]) / w, ((p1[1] - p0[1] + G * p1[1]) * u + (p3[1] - p0[1] + H * p3[1]) * v + p0[1]) / w]; };
  const N = 14; const W = img.width; const Ht = img.height; const tri = (a, b, c, ua, ub, uc) => { g.save(); g.beginPath(); const mx = (a[0] + b[0] + c[0]) / 3; const my = (a[1] + b[1] + c[1]) / 3; [a, b, c].forEach(([x, y], i) => { const l = Math.hypot(x - mx, y - my) || 1; const e = 1 + 0.7 / l; g[i ? 'lineTo' : 'moveTo'](mx + (x - mx) * e, my + (y - my) * e); }); g.closePath(); g.clip(); const [x0, y0] = ua; const [x1, y1] = ub; const [x2, y2] = uc; const d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); const A = ((b[0] - a[0]) * (y2 - y0) - (c[0] - a[0]) * (y1 - y0)) / d; const B = ((b[1] - a[1]) * (y2 - y0) - (c[1] - a[1]) * (y1 - y0)) / d; const C = ((c[0] - a[0]) * (x1 - x0) - (b[0] - a[0]) * (x2 - x0)) / d; const D = ((c[1] - a[1]) * (x1 - x0) - (b[1] - a[1]) * (x2 - x0)) / d; g.transform(A, B, C, D, a[0] - A * x0 - C * y0, a[1] - B * x0 - D * y0); g.drawImage(img, 0, 0); g.restore(); };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u0 = i / N; const u1 = (i + 1) / N; const v0 = j / N; const v1 = (j + 1) / N; const a = at(u0, v0); const b = at(u1, v0); const c = at(u1, v1); const d = at(u0, v1); tri(a, b, c, [u0 * W, v0 * Ht], [u1 * W, v0 * Ht], [u1 * W, v1 * Ht]); tri(a, c, d, [u0 * W, v0 * Ht], [u1 * W, v1 * Ht], [u0 * W, v1 * Ht]); }
}
