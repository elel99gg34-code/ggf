// 모든 요소를 그리는 렌더러. 화면·썸네일·내보내기가 같은 코드를 쓴다.
//
//   env = {
//     S:     화면 배율(페이지 1px 이 캔버스 몇 px 인지)
//     cache: 요소별로 그려 둔 그림(Map). 없으면 매번 새로 그린다(내보내기)
//     fast:  끌거나 확대하는 중 — 조금 흐려도 예전 그림을 재활용한다
//     until: 이 시각이 지나면 급하지 않은 새로 그리기를 다음 프레임으로 미룬다
//     hide:  그리지 않을 요소 id, cell: 편집 중인 표 칸 { id, r, c }
//     exact: 내보내기(해상도 제한을 크게)
//     calm:  false 면 지금 고치는 중 — 무거운 효과 글자를 잠깐 거칠게 그린다(env.rough 로 알려 준다)
//   }  그리고 나면 env.stale(더 또렷하게 다시 그려야 함), env.partial(사진을 아직 읽는 중)이 채워진다
import { clamp, makeCanvas } from './util.js';
import { apply, distToSegment, intersects, invert, nodeBounds, nodeMatrix } from './geometry.js';
import { darken, lighten } from './color.js';
import { isNone, mainColor, toStyle } from './fill.js';
import { shapeParts, shapePath } from './shapes.js';
import { fontRev } from './text.js';
import { needsLayer, paintText, textOverflow } from './textfx.js';
import { centerLine, paintDraw, strokeOverflow } from './brushes.js';
import { dashArray, dashCap, lineDistance, lineOverflow, paintLine } from './lines.js';
import { paintBarcode, paintChart, paintQR, paintTable } from './widgets.js';
import { applyFilters, hasAdjust } from './filters.js';
import { bitmapOf, getAsset } from './assets.js';
import { FRAMES, photoWindow } from './frames.js';
import { paintVector } from './vector.js';

const SCREEN_CAP = 14e6; const EXPORT_CAP = 90e6; const MAX_SIDE = 16000;

// ── 사진 ────────────────────────────────────────────────────────────────────
/** 창(W×H)에 보이는 원본 영역. crop = { cx, cy, z } 는 중심과 확대 배율이라 창 비율이 바뀌어도 찌그러지지 않는다 */
export function visibleRegion(iw, ih, crop, W, H) {
  const s = Math.max(W / iw, H / ih) * Math.max(1, crop?.z || 1);
  const w = W / s; const h = H / s;
  return { x: clamp((crop?.cx ?? 0.5) * iw - w / 2, 0, Math.max(0, iw - w)), y: clamp((crop?.cy ?? 0.5) * ih - h / 2, 0, Math.max(0, ih - h)), w, h, s };
}
/** 보이고 싶은 원본 영역 → crop */
export function cropFor(iw, ih, r, W, H) {
  const s = W / r.w; const z = Math.max(1, s / Math.max(W / iw, H / ih));
  return { cx: clamp((r.x + r.w / 2) / iw, 0, 1), cy: clamp((r.y + r.h / 2) / ih, 0, 1), z };
}

const adjusted = new Map(); // 요소 id → 보정까지 끝낸 사진 (모양 따로, 보정 따로 바뀌므로 나눠 둔다)
function adjustedPhoto(n, a, r, v, env) {
  const native = a.vector ? Infinity : 1 / r.s; // 원본보다 크게 계산해도 얻는 게 없다
  let k = Math.min(env.S, native); const cap = env.exact ? 40e6 : env.fast ? 0.5e6 : 4e6;
  if (v.w * v.h * k * k > cap) k = Math.sqrt(cap / (v.w * v.h));
  const key = [n.asset, a.src, n.rev, n.adj, n.filter, n.fstr, r.x, r.y, r.w, r.h];
  const hit = env.cache && adjusted.get(n.id);
  if (hit && key.every((q, i) => hit.key[i] === q) && (hit.k >= k * 0.99 || env.fast)) return hit.canvas;
  const b = bitmapOf(n.asset, r.s * k);
  if (!b) return null;
  const c = makeCanvas(v.w * k, v.h * k); const g = c.getContext('2d', { willReadFrequently: true }); const q = b.w / a.w;
  g.imageSmoothingQuality = 'high'; g.drawImage(b.img, r.x * q, r.y * q, r.w * q, r.h * q, 0, 0, c.width, c.height);
  const canvas = applyFilters(c, n, k);
  if (env.cache) { adjusted.delete(n.id); adjusted.set(n.id, { key, k, canvas }); if (adjusted.size > 40) adjusted.delete(adjusted.keys().next().value); }
  return canvas;
}
function emptyPhoto(g, w, h, label) {
  // 비어 있는 액자: 하늘과 언덕
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#cfe3f7'); q.addColorStop(1, '#eef5fb'); g.fillStyle = q; g.fillRect(-1, -1, w + 2, h + 2);
  const m = Math.min(w, h); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(w * 0.72, h * 0.27, m * 0.085, 0, 7); g.fill();
  g.fillStyle = '#a9cdb4'; g.beginPath(); g.moveTo(-1, h * 0.8); g.quadraticCurveTo(w * 0.28, h * 0.45, w * 0.62, h * 0.82); g.lineTo(w * 0.62, h + 1); g.lineTo(-1, h + 1); g.fill();
  g.fillStyle = '#8bb99b'; g.beginPath(); g.moveTo(w * 0.2, h + 1); g.quadraticCurveTo(w * 0.7, h * 0.5, w + 1, h * 0.74); g.lineTo(w + 1, h + 1); g.fill();
  if (label && m > 60) { g.font = `600 ${Math.min(m * 0.09, 22)}px Pretendard`; g.fillStyle = '#4c6a7d'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, w / 2, h * 0.42); }
}
function paintPhoto(g, n, v, env) {
  const a = n.asset && getAsset(n.asset);
  if (!a) { emptyPhoto(g, v.w, v.h, n.asset ? '사진을 찾을 수 없어요' : ''); return; }
  const r = visibleRegion(a.w, a.h, n.crop, v.w, v.h);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  if (hasAdjust(n)) {
    const c = adjustedPhoto(n, a, r, v, env);
    if (c) { g.drawImage(c, 0, 0, v.w, v.h); return; }
  } else {
    const b = bitmapOf(n.asset, r.s * env.S);
    if (b) { const q = b.w / a.w; g.drawImage(b.img, r.x * q, r.y * q, r.w * q, r.h * q, 0, 0, v.w, v.h); return; }
  }
  env.partial = true;
  g.fillStyle = a.broken ? '#f3d6d0' : '#e4e6ea'; g.fillRect(0, 0, v.w, v.h);
}

// ── 종류별 그리기 (요소 좌표: 왼쪽 위가 0,0) ─────────────────────────────────
const partsMemo = new WeakMap();
function partsOf(n) {
  let p = partsMemo.get(n);
  if (!p) { p = shapeParts(n.shape, n.w, n.h, n.p).map((o) => ({ ...o, path: new Path2D(o.d) })); partsMemo.set(n, p); }
  return p;
}
export function setStroke(g, s, n, S) {
  g.strokeStyle = toStyle(g, s.c, 0, 0, n.w, n.h, S); g.lineWidth = s.w; g.lineJoin = s.join || 'round'; g.lineCap = dashCap(s.dash, s.cap || 'round'); g.setLineDash(dashArray(s.dash, s.w));
}
const shadeOf = (n, shade) => { const c = n.fill2 || mainColor(n.fill, '#8a8d94'); return n.fill2 ? c : shade < 0 ? darken(c, -shade) : lighten(c, shade); };

const PAINT = {
  bg(g, n, env) {
    if (!isNone(n.fill)) { g.fillStyle = toStyle(g, n.fill, 0, 0, n.w, n.h, env.S); g.fillRect(0, 0, n.w, n.h); }
    if (n.photo) { g.save(); g.globalAlpha *= n.photo.opacity ?? 1; if (n.photo.flipX) { g.translate(n.w, 0); g.scale(-1, 1); } paintPhoto(g, { ...n.photo, id: n.id }, { w: n.w, h: n.h }, env); g.restore(); }
  },
  shape(g, n, env) {
    for (const p of partsOf(n)) {
      if (p.stroke) { if (isNone(n.fill) && !n.stroke) continue; g.save(); g.strokeStyle = p.color || shadeOf(n, p.shade ?? -0.3); g.lineWidth = p.stroke * Math.min(n.w, n.h); g.lineJoin = g.lineCap = 'round'; g.stroke(p.path); g.restore(); continue; }
      if (!isNone(n.fill)) { g.fillStyle = p.main ? toStyle(g, n.fill, 0, 0, n.w, n.h, env.S) : p.color || shadeOf(n, p.shade ?? -0.2); g.fill(p.path, p.rule || 'nonzero'); }
      if (p.main && n.stroke?.w) { g.save(); setStroke(g, n.stroke, n, env.S); g.stroke(p.path); g.restore(); }
    }
  },
  text: (g, n, env) => paintText(g, n, env.S),
  line: (g, n, env) => paintLine(g, n, env.S),
  image(g, n, env) {
    const F = n.frame && FRAMES[n.frame]; const v = photoWindow(n); const c = n.frameColor || F?.color; const path = v.d && new Path2D(v.d);
    F?.under?.(g, n.w, n.h, c);
    g.save(); g.translate(v.x, v.y);
    if (path) g.clip(path, v.rule); else if (F) { g.beginPath(); g.rect(0, 0, v.w, v.h); g.clip(); }
    paintPhoto(g, n, v, env);
    g.restore();
    F?.over?.(g, n.w, n.h, c);
    if (n.stroke?.w) { g.save(); setStroke(g, n.stroke, n, env.S); if (path && !F) g.stroke(path); else g.strokeRect(v.x, v.y, v.w, v.h); g.restore(); }
  },
  svg(g, n, env) { if (!paintVector(g, n)) { env.partial = true; g.fillStyle = '#d9dce3'; g.beginPath(); g.arc(n.w / 2, n.h / 2, Math.min(n.w, n.h) * 0.3, 0, 7); g.fill(); } },
  path(g, n, env) {
    const p = scaledPath(n);
    if (!isNone(n.fill)) { g.fillStyle = toStyle(g, n.fill, 0, 0, n.w, n.h, env.S); g.fill(p, n.rule || 'nonzero'); }
    if (n.stroke?.w) { g.save(); setStroke(g, n.stroke, n, env.S); g.stroke(p); g.restore(); }
  },
  draw: (g, n, env) => paintDraw(g, n, env.S),
  table: (g, n, env) => paintTable(g, n, env.S, env.cell?.id === n.id ? env.cell : null),
  chart: (g, n) => paintChart(g, n),
  qr: (g, n, env) => paintQR(g, n, env.S),
  barcode: (g, n, env) => paintBarcode(g, n, env.S),
  group(g, n, env) { for (const c of n.children) drawNode(g, c, env); },
};
const pathMemo = new WeakMap();
export function scaledPath(n) {
  let p = pathMemo.get(n);
  if (!p) { p = new Path2D(); p.addPath(new Path2D(n.d), new DOMMatrix([n.w / (n.vw || 1), 0, 0, n.h / (n.vh || 1), 0, 0])); pathMemo.set(n, p); }
  return p;
}

// ── 겹(레이어)과 캐시 ────────────────────────────────────────────────────────
/** 상자 밖으로 삐져나오는 여유(px) */
export function overflow(n) {
  let o = 2;
  switch (n.type) {
    case 'text': o = textOverflow(n); break;
    case 'shape': case 'path': o = (n.stroke?.w || 0) + 2; break;
    case 'image': o = (n.stroke?.w || 0) + (n.frame ? Math.min(n.w, n.h) * 0.14 : 0) + 2; break;
    case 'line': o = lineOverflow(n); break;
    case 'draw': o = strokeOverflow(n) * Math.max(1, n.w / (n.bw || 1), n.h / (n.bh || 1)); break;
    case 'table': o = (n.line?.w || 0) + 2; break;
    case 'group': o = Math.max(2, ...n.children.map(overflow)); break;
    case 'bg': return 0;
    default:
  }
  if (n.shadow) o += Math.max(Math.abs(n.shadow.x), Math.abs(n.shadow.y)) + n.shadow.b * 1.6;
  return o;
}
function wantsLayer(n) {
  if (n.shadow || n.erase?.length) return true;
  const soft = (n.opacity ?? 1) < 1 || !!n.blend;
  switch (n.type) {
    case 'bg': return typeof n.fill === 'object' || !!n.photo;
    case 'text': return needsLayer(n) || (soft && !!n.spans?.length) || (!!n.bend && typeof n.fill === 'object');
    case 'shape': return (typeof n.fill === 'object' && (n.fill?.t === 'pat' || n.fill?.t === 'tex')) || (soft && (!!n.stroke?.w || partsOf(n).length > 1));
    case 'path': return (typeof n.fill === 'object' && (n.fill?.t === 'pat' || n.fill?.t === 'tex')) || (soft && !!n.stroke?.w && !isNone(n.fill));
    case 'image': return !!n.frame || (soft && !!n.stroke?.w);
    case 'line': return soft;
    case 'draw': return true;
    case 'table': case 'chart': case 'qr': case 'barcode': return true;
    case 'svg': case 'group': return soft;
    default: return false;
  }
}

// 위치·회전·투명도는 그려 둔 그림을 그대로 쓰면 되므로 비교에서 뺀다
const PLACE = new Set(['id', 'x', 'y', 'rot', 'opacity', 'blend', 'name', 'label', 'locked', 'hidden', 'flipX', 'flipY', 'link']);
const RESIZE = new Set(['w', 'h', 'size', 'children', 'stroke', 'shadow', 'line']);
function differs(a, b, skip) {
  for (const k in b) if (!PLACE.has(k) && !skip?.has(k) && a[k] !== b[k]) return true;
  for (const k in a) if (!(k in b) && !PLACE.has(k) && !skip?.has(k) && a[k] !== undefined) return true;
  return false;
}
/** 같은 비율로 크기만 달라졌는지 */
const onlyScaled = (a, b) => a.w !== b.w && Math.abs((a.w * b.h) / (a.h * b.w) - 1) < 0.02 && !differs(a, b, RESIZE);

function eraseFrom(g, n, k) {
  g.save(); g.globalCompositeOperation = 'destination-out'; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#000';
  for (const e of n.erase) {
    const pts = []; for (let i = 0; i < e.pts.length; i += 2) pts.push([e.pts[i], e.pts[i + 1]]);
    g.save(); g.scale(n.w / e.bw, n.h / e.bh); g.lineWidth = e.size; if (e.soft) g.filter = `blur(${e.size * 0.18 * k}px)`; g.stroke(centerLine(pts)); g.restore();
  }
  g.restore();
}
const LIVE_MS = 60; const CALM_MS = 1200; // 요소 하나를 그리는 데 쓸 시간: 고치는 중 / 손을 멈췄을 때
function makeLayer(n, env, last) {
  const t0 = performance.now(); const pad = overflow(n); const cw = n.w + pad * 2; const ch = n.h + pad * 2;
  let k = env.S; const cap = env.exact ? EXPORT_CAP : SCREEN_CAP; const live = env.calm === false; let rough = false;
  k = Math.min(k, Math.sqrt(cap / (cw * ch)), MAX_SIDE / cw, MAX_SIDE / ch);
  // 지난번에 걸린 시간으로 이번에 걸릴 시간을 어림잡아, 너무 오래 걸릴 것 같으면 해상도를 낮춘다
  if (last && !env.exact) { const slow = last.rate * k * k; const most = live ? LIVE_MS : CALM_MS; if (slow > most * 1.3) { k = Math.max(k * (live ? 0.3 : 0.5), Math.sqrt(most / last.rate)); rough = live; } }
  let canvas = makeCanvas(Math.ceil(cw * k), Math.ceil(ch * k));
  const g = canvas.getContext('2d'); g.setTransform(k, 0, 0, k, pad * k, pad * k);
  // 겹 안에 흐린 임시 그림이 굳어 버리지 않도록 안쪽은 항상 또렷하게 그린다
  const sub = { ...env, S: k, partial: false, stale: false, fast: env.fast && n.type === 'image', until: Infinity, view: null };
  PAINT[n.type](g, n, sub);
  if (n.erase?.length) eraseFrom(g, n, k);
  if (n.shadow) {
    const c2 = makeCanvas(canvas.width, canvas.height); const q = c2.getContext('2d');
    q.shadowColor = n.shadow.c; q.shadowBlur = n.shadow.b * k; q.shadowOffsetX = n.shadow.x * k; q.shadowOffsetY = n.shadow.y * k; q.drawImage(canvas, 0, 0); canvas = c2;
  }
  const cost = performance.now() - t0; return { n, canvas, S: env.S, k, pad, fonts: fontRev(n), partial: sub.partial, cost, rough, rate: rough ? last.rate : cost / (k * k) };
}
function layerOf(n, env) {
  const hit = env.cache?.get(n.id);
  if (hit && hit.fonts === fontRev(n) && !hit.partial) {
    if (!differs(hit.n, n)) {
      if (hit.rough && env.calm === false) { env.rough = true; return hit; }
      if (!hit.rough && Math.abs(hit.S / env.S - 1) < 0.004) return hit;
      if (env.fast || performance.now() > env.until) { env.stale = true; return hit; }
    } else if (env.fast && hit.cost > 9 && onlyScaled(hit.n, n)) { env.stale = true; return hit; }
  }
  const L = makeLayer(n, env, hit);
  if (L.partial) env.partial = true; if (L.rough) env.rough = true;
  env.cache?.set(n.id, L);
  return L;
}

export function drawNode(ctx, n, env) {
  if (n.hidden || env.hide?.has(n.id)) return;
  if (env.view && !intersects(grow(nodeBounds(n), overflow(n)), env.view)) return;
  ctx.save();
  ctx.transform(...nodeMatrix(n));
  if ((n.opacity ?? 1) < 1) ctx.globalAlpha *= n.opacity;
  if (n.blend) ctx.globalCompositeOperation = n.blend;
  if (wantsLayer(n)) blit(ctx, n, layerOf(n, env)); else PAINT[n.type](ctx, n, env);
  ctx.restore();
}
const grow = (b, m) => ({ x: b.x - m, y: b.y - m, w: b.w + m * 2, h: b.h + m * 2 });
function blit(ctx, n, L) {
  const kx = n.w && L.n.w ? n.w / L.n.w : 1; const ky = n.h && L.n.h ? n.h / L.n.h : 1; const t = ctx.getTransform();
  // 돌리지 않은 요소는 픽셀 격자에 맞춰 찍어야 글자가 흐려지지 않는다
  if (t.b === 0 && t.c === 0 && t.a > 0 && t.d > 0 && Math.abs(t.a * kx - L.k) < 0.0005 && Math.abs(t.d * ky - L.k) < 0.0005) {
    const p = t.transformPoint(new DOMPoint(-L.pad, -L.pad)); ctx.setTransform(1, 0, 0, 1, Math.round(p.x), Math.round(p.y)); ctx.drawImage(L.canvas, 0, 0); return;
  }
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(L.canvas, -L.pad * kx, -L.pad * ky, (L.canvas.width / L.k) * kx, (L.canvas.height / L.k) * ky);
}

/** 배경까지 포함한 한 쪽. ctx 는 페이지 좌표로 맞춰져 있어야 한다 */
export function renderPage(ctx, page, size, env) {
  const bg = { id: `bg-${page.id}`, type: 'bg', x: 0, y: 0, w: size.width, h: size.height, fill: page.bg, photo: page.photo };
  if (!env.noBg) drawNode(ctx, bg, { ...env, view: null, partial: false });
  for (const n of page.nodes) drawNode(ctx, n, env);
  if (page.photo && !env.noBg && getAsset(page.photo.asset) && !getAsset(page.photo.asset).src) env.partial = true;
}
/** 지워진 요소의 그림을 치운다 */
export function sweepCache(cache, alive) { for (const id of cache.keys()) if (!alive.has(id)) cache.delete(id); }

// ── 클릭한 요소 찾기 ─────────────────────────────────────────────────────────
const probe = makeCanvas(1, 1).getContext('2d');
/** (x,y) 가 요소 위인지. 부모 좌표, tol 은 여유 거리 */
export function hitNode(n, x, y, tol) {
  const [lx, ly] = apply(invert(nodeMatrix(n)), x, y);
  if (n.type === 'line') return lineDistance(n, lx, ly) <= n.stroke.w / 2 + tol * 2;
  const out = overflow(n);
  if (n.type !== 'group' && (lx < -tol - (n.stroke?.w || 0) || ly < -tol - (n.stroke?.w || 0) || lx > n.w + tol + (n.stroke?.w || 0) || ly > n.h + tol + (n.stroke?.w || 0))) return false;
  if (n.type === 'group' && (lx < -out || ly < -out || lx > n.w + out || ly > n.h + out)) return false;
  const near = (p, w) => { probe.lineWidth = Math.max(w, tol * 2); return probe.isPointInStroke(p, lx, ly); };
  switch (n.type) {
    case 'shape': return partsOf(n).some((p) => (!isNone(n.fill) && !p.stroke && probe.isPointInPath(p.path, lx, ly, p.rule || 'nonzero')) || (p.main && (near(p.path, n.stroke?.w || 0))));
    case 'path': { const p = scaledPath(n); return (!isNone(n.fill) && probe.isPointInPath(p, lx, ly, n.rule || 'nonzero')) || near(p, n.stroke?.w || 0); }
    case 'draw': return hitStroke(n, lx, ly, tol) >= 0;
    case 'image': { if (n.frame) return true; const v = photoWindow(n); return !v.d || probe.isPointInPath(new Path2D(v.d), lx, ly, v.rule) || near(new Path2D(v.d), n.stroke?.w || 0); }
    case 'group': return n.children.some((c) => !c.hidden && hitNode(c, lx, ly, tol));
    default: return true;
  }
}
/** 붓 그림에서 맞은 획 번호 */
export function hitStroke(n, lx, ly, tol) {
  const kx = n.w / (n.bw || 1); const ky = n.h / (n.bh || 1); const px = lx / kx; const py = ly / ky; const lim = (n.size / 2) * ({ spray: 2.4, stamp: 1.8, highlighter: 1.6 }[n.brush] || 1.15) + tol / Math.max(0.01, Math.min(kx, ky));
  for (let i = n.strokes.length - 1; i >= 0; i--) {
    const s = n.strokes[i];
    if (s.length < 6) { if (Math.hypot(s[0] - px, s[1] - py) <= lim) return i; continue; }
    for (let j = 3; j < s.length; j += 3) if (distToSegment(px, py, s[j - 3], s[j - 2], s[j], s[j + 1]) <= lim) return i;
  }
  return -1;
}
/** 맨 위에서부터 찾은 요소. 속이 빈 도형은 테두리를 먼저 보고, 아무것도 없을 때만 안쪽도 잡는다 */
export function hitTest(nodes, x, y, tol = 3, { locked = true } = {}) {
  const usable = (n) => !n.hidden && (locked || !n.locked);
  for (let i = nodes.length - 1; i >= 0; i--) if (usable(nodes[i]) && hitNode(nodes[i], x, y, tol)) return nodes[i];
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    if (!usable(n) || !(n.type === 'shape' || n.type === 'path') || !isNone(n.fill)) continue;
    const [lx, ly] = apply(invert(nodeMatrix(n)), x, y);
    if (lx >= 0 && ly >= 0 && lx <= n.w && ly <= n.h && (n.type === 'path' ? probe.isPointInPath(scaledPath(n), lx, ly) : probe.isPointInPath(new Path2D(shapePath(n.shape, n.w, n.h, n.p)), lx, ly))) return n;
  }
  return null;
}
