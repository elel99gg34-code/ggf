// 글자 효과 엔진. 모든 수치는 글자 크기(1em) 기준이라 크기를 바꿔도 모양이 유지된다.
//
//   fx = {
//     layers: [ … ]     아래에서 위로 차례대로 칠하는 겹
//       { k:'fill',   c }                        글자 속 채우기 (c:'@' 는 글자색)
//       { k:'stroke', c, w, cut, dash, j }       외곽선 (cut: 글자 속을 비움)
//       { k:'sh',     c, x, y, b, w, n }         그림자·빛 번짐 (n 번 겹침)
//       { k:'ext',    c, c2, x, y, w }           x,y 방향으로 밀어낸 입체
//       { k:'in',     c, x, y, b }               안쪽 그림자
//       { k:'gloss',  c, h, e }                  윗부분 광택
//       공통: x, y(이동) b(흐림) o(불투명도) m(혼합 모드)
//     box:   글자 뒤 배경 (하나 또는 여러 개)
//     deco:  글자 둘레 장식
//     chars: { colors, rot, dy, sc, wave, step }  낱글자 변화
//     post:  완성된 글자 그림에 거는 변형 (slices, warp, wear, reflect)
//   }
import { clamp, makeCanvas, rng } from './util.js';
import { fillColors, isNone, mapFill, toStyle } from './fill.js';
import { shapeParts, roundRect, poly, brushStrip, smooth } from './shapes.js';
import { textureTile } from './textures.js';
import { darken, lighten } from './color.js';
import { drawGlyphs, drawHighlights, layoutText, lineBox } from './text.js';

const list = (v) => (v ? (Array.isArray(v) ? v : [v]) : []);

/** 글자 상자 밖으로 삐져나오는 여유(px) */
export function textOverflow(n) {
  const { fx } = n;
  if (!fx) return n.size * 0.35;
  let em = 0.3;
  for (const l of fx.layers || []) em = Math.max(em, Math.max(Math.abs(l.x || 0), Math.abs(l.y || 0)) + (l.w || 0) + (l.b || 0) * 2.6 + 0.25);
  for (const b of list(fx.box)) em = Math.max(em, (b.out || 0) + Math.max(0, -(b.il || 0), -(b.ir || 0)) + Math.max(Math.abs(b.x || 0), Math.abs(b.y || 0)) + (b.s?.w || 0) + (b.sh ? Math.max(Math.abs(b.sh.x || 0), Math.abs(b.sh.y || 0)) + (b.sh.b || 0) * 2.6 : 0) + 0.3);
  for (const d of fx.deco || []) em = Math.max(em, (d.z || 0.5) + Math.max(Math.abs(d.dx || 0), Math.abs(d.dy || 0)) + 0.2);
  const c = fx.chars;
  if (c) em = Math.max(em, 0.4 + (c.wave ? c.wave[0] : 0) + Math.max(0, ...(c.dy || [0]).map(Math.abs)) + (Math.max(1, ...(c.sc || [1])) - 1) + (c.step ? Math.abs(c.step) * 12 : 0) + (c.rot ? 0.2 : 0));
  for (const p of fx.post || []) {
    if (p.t === 'warp') em = Math.max(em, em + Math.abs(p.a) * 1.6);
    if (p.t === 'reflect') em = Math.max(em, 1.3);
    if (p.t === 'slices') em = Math.max(em, em + 0.2);
  }
  return em * n.size;
}

/** 배경 상자가 글자 상자보다 내민 만큼 — 미리보기 그림을 가운데에 맞출 때 쓴다 */
export function boxOutset(n) {
  const o = { l: 0, r: 0, t: 0, b: 0 };
  for (const b of list(n.fx?.box)) {
    const out = b.out || 0;
    o.l = Math.max(o.l, out - (b.il || 0) - (b.x || 0)); o.r = Math.max(o.r, out - (b.ir || 0) + (b.x || 0));
    o.t = Math.max(o.t, out - (b.y || 0)); o.b = Math.max(o.b, out + (b.y || 0));
  }
  for (const k of Object.keys(o)) o[k] *= n.size;
  return o;
}

export const needsLayer = (n) => !!(n.fx && (n.fx.layers?.length || n.fx.box || n.fx.deco || n.fx.post));

/** 글자 요소를 그린다. S 는 화면 배율(1단위가 몇 픽셀인지) */
export function paintText(ctx, n, S) {
  const L = layoutText(n);
  const { fx } = n;
  if (!needsLayer(n)) {
    drawHighlights(ctx, L);
    drawGlyphs(ctx, L, { fill: n.fill, spans: true, charColors: true, scale: S });
    return;
  }
  const pad = textOverflow(n);
  const W = Math.ceil((L.w + pad * 2) * S); const H = Math.ceil((L.h + pad * 2) * S);
  const fresh = () => {
    const c = makeCanvas(W, H); const g = c.getContext('2d');
    g.setTransform(S, 0, 0, S, pad * S, pad * S);
    return g;
  };
  const env = { n, L, fx, S, pad, W, H, fresh, em: n.size };
  const wearAll = (fx.post || []).filter((p) => p.t === 'wear' && p.all);
  let base = wearAll.length ? fresh() : null;
  const put = (g) => blit(base || ctx, g.canvas, env, !base);

  for (const b of list(fx.box)) if (!b.front) { const g = fresh(); paintBox(g, b, env); put(g); }
  for (const d of fx.deco || []) if (d.back) { const g = fresh(); paintDeco(g, d, env); put(g); }
  let g = fresh();
  drawHighlights(g, L);
  for (const l of fx.layers?.length ? fx.layers : [{ k: 'fill', c: '@' }]) paintLayer(g, l, env);
  for (const p of fx.post || []) if (!p.all) g = applyPost(g, p, env);
  put(g);
  for (const b of list(fx.box)) if (b.front) { const q = fresh(); paintBox(q, b, env); put(q); }
  for (const d of fx.deco || []) if (!d.back) { const q = fresh(); paintDeco(q, d, env); put(q); }
  if (base) {
    for (const p of wearAll) base = applyPost(base, p, env);
    blit(ctx, base.canvas, env, true);
  }
}
/** 흐린 그림.  많이 흐릴 때는 줄여서 계산한다 — 눈으로는 구별되지 않고 수십 배 빠르다 */
function blurred(src, r) {
  const k = Math.min(1, 6 / r); const c = makeCanvas(Math.ceil(src.width * k), Math.ceil(src.height * k)); const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high'; g.filter = `blur(${r * k}px)`; g.drawImage(src, 0, 0, c.width, c.height); return c;
}
/** 임시 캔버스를 대상에 1:1 로 얹는다 (local 이면 요소 좌표계로) */
function blit(ctx, canvas, { pad, L, S, W, H }, local, { dx = 0, dy = 0, alpha = 1, blur = 0, mode, times = 1 } = {}) {
  ctx.save();
  if (alpha !== 1) ctx.globalAlpha *= alpha;
  if (mode) ctx.globalCompositeOperation = mode;
  let src = canvas; if (blur > 6 || (blur > 0.05 && times > 1)) { src = blurred(canvas, blur); ctx.imageSmoothingQuality = 'high'; } else if (blur > 0.05) ctx.filter = `blur(${blur}px)`;
  if (!local) ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < times; i++) { if (local) ctx.drawImage(src, -pad + dx / S, -pad + dy / S, W / S, H / S); else if (src === canvas) ctx.drawImage(src, dx, dy); else ctx.drawImage(src, dx, dy, W, H); }
  ctx.restore();
}

function silhouette(env, fill, w = 0, extra = {}) {
  const g = env.fresh();
  if (w) drawGlyphs(g, env.L, { mode: 'stroke', width: w * 2 * env.em, fill, scale: env.S, ...extra });
  drawGlyphs(g, env.L, { fill, scale: env.S });
  return g;
}

function paintLayer(ctx, l, env) {
  const { n, L, S, em, fx } = env;
  const isMain = l.c === '@' || (l.k === 'fill' && l.c === undefined);
  const color = isMain ? n.fill : l.c;
  const place = { dx: (l.x || 0) * em * S, dy: (l.y || 0) * em * S, blur: (l.b || 0) * em * S, alpha: l.o ?? 1, mode: l.m };
  const simple = !place.blur && place.alpha === 1 && !place.mode;
  switch (l.k) {
    case 'fill': {
      const opt = { fill: color, spans: isMain, charColors: !!fx.chars?.colors && !l.plain, scale: S };
      if (simple) { ctx.save(); ctx.translate((l.x || 0) * em, (l.y || 0) * em); drawGlyphs(ctx, L, opt); ctx.restore(); break; }
      const g = env.fresh(); drawGlyphs(g, L, opt); blit(ctx, g.canvas, env, false, place);
      break;
    }
    case 'stroke': {
      const opt = { mode: 'stroke', width: l.w * 2 * em, fill: color, join: l.j || 'round', dash: l.dash?.map((d) => d * em), charColors: !!l.own, scale: S };
      if (simple && !l.cut) { ctx.save(); ctx.translate((l.x || 0) * em, (l.y || 0) * em); drawGlyphs(ctx, L, opt); ctx.restore(); break; }
      const g = env.fresh(); drawGlyphs(g, L, opt);
      if (l.cut) { g.globalCompositeOperation = 'destination-out'; drawGlyphs(g, L, { fill: '#000000', scale: S }); }
      blit(ctx, g.canvas, env, false, place);
      break;
    }
    case 'sh': {
      blit(ctx, silhouette(env, color, l.w).canvas, env, false, { ...place, times: l.n || 1 });
      break;
    }
    case 'ext': {
      const dx = (l.x || 0) * em * S; const dy = (l.y || 0) * em * S;
      const steps = clamp(Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))), 1, 400);
      const acc = env.fresh(); const bands = l.c2 ? Math.min(12, steps) : 1; const each = Math.ceil(steps / bands);
      // 색 띠마다 민 모양은 같으므로 한 번만 만들고, 색만 바꿔 가며 먼 쪽부터 겹친다
      const swept = sweep(silhouette(env, l.c2 || color, l.w).canvas, env, dx / steps, dy / steps, each); const q = swept.getContext('2d'); q.save(); q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-in';
      for (let b = 0; b < bands; b++) {
        if (l.c2) { q.fillStyle = mixFill(l.c2, color, bands > 1 ? b / (bands - 1) : 1); q.fillRect(0, 0, env.W, env.H); }
        const from = Math.max(1, Math.min(steps - each + 1, Math.round((steps * (bands - b - 1)) / bands) + 1)); blit(acc, swept, env, false, { dx: (dx * from) / steps, dy: (dy * from) / steps });
      }
      q.restore();
      blit(ctx, acc.canvas, env, false, { alpha: place.alpha, blur: place.blur, mode: place.mode });
      break;
    }
    case 'in': {
      const g = env.fresh();
      g.fillStyle = color; g.fillRect(-env.pad, -env.pad, L.w + env.pad * 2, L.h + env.pad * 2);
      const sil = silhouette(env, '#000000');
      blit(g, sil.canvas, env, false, { dx: place.dx, dy: place.dy, blur: place.blur, mode: 'destination-out' });
      blit(g, sil.canvas, env, false, { mode: 'destination-in' });
      blit(ctx, g.canvas, env, false, { alpha: place.alpha, mode: place.mode });
      break;
    }
    case 'gloss': {
      const g = env.fresh(); const h = l.h ?? 0.45;
      const lines = L.glyphs ? [{ x: L.inner.x, w: L.inner.w, y: L.inner.y + em * 0.86 }] : L.lines.map((q) => ({ x: L.inner.x, w: L.inner.w, y: q.y }));
      for (const q of lines) {
        const y0 = q.y - em * 0.84; const y1 = y0 + em * h;
        const grad = g.createLinearGradient(0, y0, 0, y1 + em * 0.06);
        grad.addColorStop(0, isMain ? '#ffffff' : color); grad.addColorStop(1, l.c2 || '#ffffff33');
        g.fillStyle = grad;
        g.beginPath(); g.moveTo(q.x - em, y0 - em * 0.3); g.lineTo(q.x + q.w + em, y0 - em * 0.3); g.lineTo(q.x + q.w + em, y1);
        const waves = Math.max(1, Math.round(q.w / (em * 1.6)));
        for (let i = waves; i > 0; i--) { const a = q.x + (q.w * i) / waves; const b = q.x + (q.w * (i - 1)) / waves; g.quadraticCurveTo((a + b) / 2, y1 + em * (l.curve ?? 0.08) * (i % 2 ? 1 : -1), b, y1); }
        g.lineTo(q.x - em, y1); g.fill();
      }
      blit(g, silhouette(env, '#000000').canvas, env, false, { mode: 'destination-in' });
      if (l.e) { g.globalCompositeOperation = 'destination-out'; drawGlyphs(g, L, { mode: 'stroke', width: l.e * 2 * em, fill: '#000000', scale: S }); }
      blit(ctx, g.canvas, env, false, place);
      break;
    }
    default: break;
  }
}
/** 그림을 (dx,dy)씩 n 번 밀어 겹친 결과. 두 배씩 늘려 가므로 log₂n 번만 그린다 */
function sweep(canvas, env, dx, dy, n) {
  let cur = canvas; let len = 1;
  while (len < n) {
    const k = Math.min(len, n - len);
    const g = env.fresh();
    blit(g, cur, env, false, { dx: dx * k, dy: dy * k });
    blit(g, cur, env, false);
    cur = g.canvas; len += k;
  }
  return cur;
}
const mixFill = (a, b, t) => {
  const p = (c) => (typeof c === 'string' ? c : fillColors(c)[0]);
  const A = p(a); const B = p(b);
  return t <= 0 ? A : t >= 1 ? B : mixHex(A, B, t);
};
function mixHex(a, b, t) {
  const v = (s, i) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(v(a, i) + (v(b, i) - v(a, i)) * t).toString(16).padStart(2, '0')).join('')}`;
}

// ── 후처리 ─────────────────────────────────────────────────────────────────
function applyPost(g, p, env) {
  const { W, H, S, em, L, pad } = env;
  const out = env.fresh();
  out.setTransform(1, 0, 0, 1, 0, 0);
  const src = g.canvas;
  const x0 = pad * S; const y0 = pad * S; const w = L.w * S; const h = L.h * S;
  if (p.t === 'slices') {
    // 글자를 가로로 잘라 좌우로 밀기 (글리치)
    let y = 0; let i = 0;
    const cuts = p.list;
    const top = y0;
    out.drawImage(src, 0, 0, W, top, 0, 0, W, top);
    while (y < 1) {
      const [hh, dx] = cuts[i % cuts.length];
      const a = Math.floor(top + y * h); const b = Math.min(H, Math.ceil(top + Math.min(1, y + hh) * h));
      if (b > a) out.drawImage(src, 0, a, W, b - a, dx * em * S, a, W, b - a);
      y += hh; i++;
    }
    const e = Math.ceil(top + h);
    out.drawImage(src, 0, e, W, H - e, 0, e, W, H - e);
  } else if (p.t === 'warp') {
    // 세로 조각마다 위·아래 끝을 다르게 늘여 아치·부풀림·깃발 모양을 만든다
    const A = p.a * h * 0.5;
    const curve = {
      arch: (u) => [-A * (1 - (2 * u - 1) ** 2), 0],
      archdown: (u) => [0, A * (1 - (2 * u - 1) ** 2)],
      bulge: (u) => { const k = A * 0.7 * (1 - (2 * u - 1) ** 2); return [-k, k]; },
      pinch: (u) => { const k = A * 0.7 * (1 - (2 * u - 1) ** 2); return [k - A * 0.5, A * 0.5 - k]; },
      flag: (u) => { const k = A * 0.5 * Math.sin(u * Math.PI * 2); return [k, k]; },
      rise: (u) => [-A * u, 0],
      fall: (u) => [-A * (1 - u), 0],
      slope: (u) => { const k = A * (0.5 - u); return [k, k]; },
      fan: (u) => [-A * Math.abs(2 * u - 1), 0],
      persp: (u) => [-A * 0.6 * u, A * 0.6 * u],
      persp2: (u) => [-A * 0.6 * (1 - u), A * 0.6 * (1 - u)],
    }[p.k] || (() => [0, 0]);
    const step = clamp(Math.floor((0.6 * w) / (Math.abs(A) * 4 || 1)), 1, 4); const extra = pad * S * 0.55; // 완만하게 휘면 여러 줄씩 한꺼번에 옮겨도 티가 나지 않는다
    for (let x = 0; x < W; x += step) {
      const u = clamp((x + step / 2 - x0) / w, 0, 1);
      const [t, b] = curve(u);
      const k = (h + b - t) / h;
      // 상자 위·아래로 삐져나온 외곽선·그림자도 함께 늘인다
      out.drawImage(src, x, y0 - extra, step, h + extra * 2, x, y0 + t - extra * k, step + 0.5, (h + extra * 2) * k);
    }
  } else if (p.t === 'wear') {
    // 도장·빈티지 인쇄처럼 군데군데 벗겨진 느낌
    out.drawImage(src, 0, 0);
    const c = out;
    const tile = textureTile(p.tex || 'specks', '#000000');
    const pattern = c.createPattern(tile, 'repeat');
    const s = (em * S * (p.z || 2.2)) / 512;
    pattern.setTransform(new DOMMatrix([s, 0, 0, s, (p.sx || 0) * em * S, (p.sy || 0) * em * S]));
    c.globalCompositeOperation = 'destination-out';
    c.globalAlpha = p.o ?? 0.85;
    c.fillStyle = pattern; c.fillRect(0, 0, W, H);
  } else if (p.t === 'reflect') {
    out.drawImage(src, 0, 0);
    const line = Math.min(H - 2, y0 + h - em * S * 0.16 + (p.gap || 0) * em * S);
    const c = makeCanvas(W, H); const q = c.getContext('2d');
    q.translate(0, line * 2); q.scale(1, -1); q.drawImage(src, 0, 0);
    q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'destination-in';
    const grad = q.createLinearGradient(0, line, 0, line + em * S * 0.75);
    grad.addColorStop(0, `rgba(0,0,0,${p.o ?? 0.45})`); grad.addColorStop(1, 'rgba(0,0,0,0)');
    q.fillStyle = grad; q.fillRect(0, line, W, H - line);
    q.clearRect(0, 0, W, line);
    out.drawImage(c, 0, 0);
  } else out.drawImage(src, 0, 0);
  out.globalCompositeOperation = 'source-over'; out.globalAlpha = 1;
  out.setTransform(S, 0, 0, S, pad * S, pad * S);
  return out;
}

// ── 글자 뒤 배경 ───────────────────────────────────────────────────────────
function shadowOn(ctx, sh, env) {
  if (!sh) return;
  ctx.shadowColor = sh.c; ctx.shadowBlur = (sh.b || 0) * env.em * env.S * 2;
  ctx.shadowOffsetX = (sh.x || 0) * env.em * env.S; ctx.shadowOffsetY = (sh.y || 0) * env.em * env.S;
}
function fillStroke(ctx, d, b, env, rect) {
  const p = new Path2D(d);
  ctx.save();
  if (!isNone(b.c)) { shadowOn(ctx, b.sh, env); ctx.fillStyle = toStyle(ctx, b.c, ...rect, env.S); ctx.fill(p, b.rule || 'nonzero'); ctx.shadowColor = 'transparent'; }
  if (b.s) {
    if (isNone(b.c)) shadowOn(ctx, b.sh, env);
    ctx.lineWidth = b.s.w * env.em; ctx.strokeStyle = toStyle(ctx, b.s.c, ...rect, env.S); ctx.lineJoin = 'round';
    if (b.s.dash) { ctx.setLineDash(b.s.dash.map((v) => v * env.em)); ctx.lineCap = b.s.dash[0] ? 'butt' : 'round'; }
    ctx.stroke(p);
  }
  ctx.restore();
}
/** 줄마다 실제 글자가 놓인 사각형 */
function lineRects(L, em, px, py) {
  if (L.glyphs) return [[L.inner.x - px, L.inner.y - py, L.inner.w + px * 2, L.inner.h + py * 2]];
  return L.lines.filter((l) => l.w > 0).map((l) => [l.x - px, l.top - py, l.w + px * 2, L.lineH + py * 2]);
}

function paintBox(ctx, b, env) {
  const { L, em, S } = env;
  ctx.globalAlpha = b.o ?? 1;
  const dx = (b.x || 0) * em; const dy = (b.y || 0) * em; const out = (b.out || 0) * em;
  const il = (b.il || 0) * em; const ir = (b.ir || 0) * em; // 배경만 왼쪽·오른쪽으로 들이거나(+) 내민다(-)
  const R = [dx - out + il, dy - out, L.w + out * 2 - il - ir, L.h + out * 2];
  const [x, y, w, h] = R;
  const line = (w0 = 0.05) => { ctx.lineWidth = (b.w || w0) * em; ctx.strokeStyle = toStyle(ctx, b.c, ...R, S); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; };
  switch (b.k) {
    case 'rect': {
      if (b.rot) { ctx.translate(x + w / 2, y + h / 2); ctx.rotate((b.rot * Math.PI) / 180); ctx.translate(-x - w / 2, -y - h / 2); }
      const sk = (b.sk || 0) * em;
      const d = sk ? poly([[x + sk, y], [x + w + sk, y], [x + w - sk, y + h], [x - sk, y + h]], (b.r || 0) * em) : roundRect(x, y, w, h, (b.r || 0) * em);
      fillStroke(ctx, d, b, env, R);
      break;
    }
    case 'line': {
      // 줄마다 따로 붙는 배경 (스토리 자막 스타일)
      const px = (b.lx ?? 0.25) * em; const py = (b.ly ?? -0.04) * em;
      const rects = lineRects(L, em, px, py);
      let d = '';
      for (const r of rects) d += b.sk ? poly([[r[0] + b.sk * em, r[1]], [r[0] + r[2] + b.sk * em, r[1]], [r[0] + r[2] - b.sk * em, r[1] + r[3]], [r[0] - b.sk * em, r[1] + r[3]]]) : roundRect(...r, (b.r || 0) * em);
      ctx.translate(dx, dy); fillStroke(ctx, d, b, env, R);
      break;
    }
    case 'marker': {
      const r = rng(b.seed || 3); ctx.fillStyle = toStyle(ctx, b.c, ...R, S);
      const top = (b.top ?? 0.36) * em; const bot = (b.bot ?? 0.14) * em;
      const rows = L.glyphs ? [{ x: L.inner.x, w: L.inner.w, y: L.inner.y + L.inner.h - em * 0.2 }] : L.lines.filter((l) => l.w > 0);
      for (const l of rows) {
        const e = em * 0.16; const j = () => (r() - 0.5) * em * 0.07;
        ctx.fill(new Path2D(poly([[l.x - e + j(), l.y - top + j()], [l.x + l.w * 0.5, l.y - top + j()], [l.x + l.w + e + j(), l.y - top + j()], [l.x + l.w + e * 0.7 + j(), l.y + bot + j()], [l.x + l.w * 0.45, l.y + bot + j()], [l.x - e * 0.7 + j(), l.y + bot + j()]], em * 0.05)));
      }
      break;
    }
    case 'brush': {
      ctx.translate(x, y); fillStroke(ctx, brushStrip(w, h, b.seed || 2), b, env, [0, 0, w, h]);
      break;
    }
    case 'shape': {
      ctx.translate(x, y);
      if (b.rot) { ctx.translate(w / 2, h / 2); ctx.rotate((b.rot * Math.PI) / 180); ctx.translate(-w / 2, -h / 2); }
      // sq: 글자 모양과 상관없이 정사각형 비율로
      let [ox, oy, sw, sh] = [0, 0, w, h];
      if (b.sq) { const m = Math.max(w, h); ox = (w - m) / 2; oy = (h - m) / 2; sw = m; sh = m; }
      ctx.translate(ox, oy);
      const parts = shapeParts(b.shape, sw, sh, b.p);
      for (const part of parts) {
        const tone = (c) => (part.shade ? (part.shade < 0 ? darken(c, -part.shade) : lighten(c, part.shade)) : c);
        fillStroke(ctx, part.d, { ...b, c: part.color || (part.main ? b.c : mapFill(b.c, tone)), rule: part.rule, s: part.main || !part.shade ? b.s : null, sh: part.main || part.shade < 0 ? b.sh : null }, env, [0, 0, sw, sh]);
      }
      break;
    }
    case 'cells': {
      // 글자마다 타일 하나씩
      const z = (b.z || 1.12) * em; const cs = b.colors || [b.c]; let i = 0;
      const cells = L.glyphs ? L.glyphs.filter((g) => !g.blank).map((g) => [g.x, g.y - em * 0.36, g.r]) : cellsOf(L, em);
      for (const [cx, cy, rot] of cells) {
        ctx.save(); ctx.translate(cx + dx, cy + dy); if (rot) ctx.rotate(rot);
        const d = b.shape ? shapeParts(b.shape, z, z, b.p).find((p) => p.main).d : roundRect(0, 0, z, z, (b.r || 0) * em);
        ctx.translate(-z / 2, -z / 2);
        fillStroke(ctx, d, { ...b, c: cs[i++ % cs.length] }, env, [0, 0, z, z]);
        ctx.restore();
      }
      break;
    }
    case 'under': {
      line(0.08);
      const rows = L.n.bend || L.vertical ? [{ x: L.inner.x, w: L.inner.w, y: L.inner.y + L.inner.h }] : (b.each ? L.lines.filter((l) => l.w > 0) : [{ x: L.inner.x, w: L.inner.w, y: L.lines[L.lines.length - 1].y }]);
      for (const l of rows) {
        const yy = l.y + (b.gap ?? 0.24) * em + dy; const a = l.x - (b.over || 0) * em + dx; const e = l.x + l.w + (b.over || 0) * em + dx;
        ctx.beginPath();
        if (b.style === 'wave') { const k = em * 0.32; for (let q = a; q <= e; q += em * 0.03) { const v = yy + Math.sin(((q - a) / k) * Math.PI * 2) * em * 0.055; if (q === a) ctx.moveTo(q, v); else ctx.lineTo(q, v); } }
        else if (b.style === 'swoosh') { ctx.moveTo(a, yy + em * 0.06); ctx.quadraticCurveTo((a + e) / 2, yy - em * 0.12, e, yy); ctx.quadraticCurveTo((a + e) / 2, yy + em * 0.02, a + (e - a) * 0.2, yy + em * 0.17); }
        else if (b.style === 'double') { ctx.moveTo(a, yy); ctx.lineTo(e, yy); ctx.moveTo(a, yy + (b.w || 0.08) * em * 2.2); ctx.lineTo(e, yy + (b.w || 0.08) * em * 2.2); }
        else if (b.style === 'scribble') { const r = rng(4); ctx.moveTo(a, yy); for (let i = 1; i <= 5; i++) ctx.quadraticCurveTo((a + e) / 2 + (r() - 0.5) * em, yy + (r() - 0.5) * em * 0.26, i % 2 ? e - r() * em * 0.2 : a + r() * em * 0.2, yy + (r() - 0.5) * em * 0.16); }
        else { if (b.dash) ctx.setLineDash(b.dash.map((v) => v * em)); ctx.moveTo(a, yy); ctx.lineTo(e, yy); }
        ctx.stroke();
      }
      break;
    }
    case 'frame': {
      line(0.05);
      const g = (b.gap ?? 0.14) * em; const r = (b.r || 0) * em; const c = Math.min(em * (b.len || 0.5), w / 2, h / 2);
      ctx.beginPath();
      if (b.style === 'corner') { ctx.lineCap = 'butt'; ctx.lineJoin = 'miter'; for (const [ax, ay, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x + w, y + h, -1, -1], [x, y + h, 1, -1]]) { ctx.moveTo(ax + c * sx, ay); ctx.lineTo(ax, ay); ctx.lineTo(ax, ay + c * sy); } ctx.stroke(); }
      else if (b.style === 'crop') { ctx.lineCap = 'butt'; ctx.lineJoin = 'miter'; ctx.moveTo(x + w - c, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + c); ctx.moveTo(x, y + h - c); ctx.lineTo(x, y + h); ctx.lineTo(x + c, y + h); ctx.stroke(); }
      else if (b.style === 'topbottom') { ctx.lineCap = 'butt'; ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.moveTo(x, y + h); ctx.lineTo(x + w, y + h); ctx.stroke(); if (b.thin) { ctx.lineWidth = b.thin * em; ctx.beginPath(); ctx.moveTo(x, y + g); ctx.lineTo(x + w, y + g); ctx.moveTo(x, y + h - g); ctx.lineTo(x + w, y + h - g); ctx.stroke(); } }
      else if (b.style === 'sides') { const cy = y + h / 2; const len = (b.len || 0.8) * em; ctx.moveTo(x, cy); ctx.lineTo(x + len, cy); ctx.moveTo(x + w - len, cy); ctx.lineTo(x + w, cy); ctx.stroke(); }
      else if (b.style === 'bracket') { ctx.lineCap = 'butt'; ctx.lineJoin = 'miter'; const t = Math.min(em * 0.28, w / 3); ctx.moveTo(x + t, y); ctx.lineTo(x, y); ctx.lineTo(x, y + h); ctx.lineTo(x + t, y + h); ctx.moveTo(x + w - t, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w - t, y + h); ctx.stroke(); }
      else {
        ctx.stroke(new Path2D(roundRect(x, y, w, h, r)));
        if (b.style === 'double') { ctx.lineWidth = (b.w2 || (b.w || 0.05) * 0.45) * em; ctx.stroke(new Path2D(roundRect(x + g, y + g, w - g * 2, h - g * 2, Math.max(0, r - g)))); }
      }
      break;
    }
    case 'tape': {
      const r = rng(b.seed || 6); const z = em * 0.09; const n = Math.max(4, Math.round(h / z)); const pts = [];
      for (let i = 0; i <= n; i++) pts.push([x + (i % 2 ? z : 0) * (0.6 + r() * 0.6), y + (h * i) / n]);
      for (let i = n; i >= 0; i--) pts.push([x + w - (i % 2 ? z : 0) * (0.6 + r() * 0.6), y + (h * i) / n]);
      if (b.rot) { ctx.translate(x + w / 2, y + h / 2); ctx.rotate((b.rot * Math.PI) / 180); ctx.translate(-x - w / 2, -y - h / 2); }
      fillStroke(ctx, poly(pts), b, env, R);
      break;
    }
    case 'circle': {
      // 손으로 휙 두른 동그라미
      const r = rng(b.seed || 5); line(0.06); const pts = [];
      for (let i = 0; i <= 26; i++) { const a = -2.3 + (i / 26) * Math.PI * 2.25; const k = 1 + (i / 26) * 0.07 + (r() - 0.5) * 0.02; pts.push([x + w / 2 + Math.cos(a) * (w / 2) * k, y + h / 2 + Math.sin(a) * (h / 2) * k]); }
      ctx.stroke(new Path2D(smooth(pts)));
      break;
    }
    default: break;
  }
}
function cellsOf(L, em) {
  const out = [];
  for (const l of L.lines) for (const r of l.runs) {
    // 타일은 글자 폭이 아니라 같은 간격으로 놓여야 하므로 한 글자씩 잰다
    const n = [...r.t]; const adv = r.w / n.length;
    n.forEach((ch, i) => { if (ch.trim()) out.push([r.x + adv * (i + 0.5) - L.ls / 2, l.y - em * 0.36, 0]); });
  }
  return out;
}

// ── 장식 ───────────────────────────────────────────────────────────────────
function paintDeco(ctx, d, env) {
  const { L, em, S } = env;
  const z = (d.z || 0.5) * em;
  ctx.globalAlpha = d.o ?? 1;
  ctx.translate(L.w * d.x + (d.dx || 0) * em, L.h * d.y + (d.dy || 0) * em);
  if (d.rot) ctx.rotate((d.rot * Math.PI) / 180);
  if (d.s === 'rays') {
    // 만화처럼 톡 튀는 강조선 세 개
    ctx.lineCap = 'round'; ctx.lineWidth = (d.w || 0.07) * em; ctx.strokeStyle = d.c; ctx.beginPath();
    for (const a of d.angles || [-0.55, 0, 0.55]) { ctx.moveTo(Math.sin(a) * z * 0.4, -Math.cos(a) * z * 0.4); ctx.lineTo(Math.sin(a) * z, -Math.cos(a) * z); }
    ctx.stroke(); return;
  }
  if (d.s === 'char') {
    ctx.font = `${d.weight || 700} ${z}px "${d.font || 'Noto Sans KR'}","Noto Sans KR",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (d.st) { ctx.lineJoin = 'round'; ctx.lineWidth = d.st.w * 2 * em; ctx.strokeStyle = d.st.c; ctx.strokeText(d.t, 0, 0); }
    ctx.fillStyle = d.c; ctx.fillText(d.t, 0, 0); return;
  }
  const ratio = d.ratio || (d.s === 'crown' ? 1.3 : d.s === 'heart' ? 1.1 : 1);
  const w = z * Math.min(1, ratio); const h = z / Math.max(1, ratio);
  ctx.translate(-w / 2, -h / 2);
  for (const part of shapeParts(d.s, w, h, d.p)) {
    const tone = (c) => (part.shade ? (part.shade < 0 ? darken(c, -part.shade) : lighten(c, part.shade)) : c);
    fillStroke(ctx, part.d, { c: part.color || mapFill(d.c, tone), s: part.main ? d.st : null, sh: d.sh, rule: part.rule }, { em, S }, [0, 0, w, h]);
  }
}

// ── 색 바꾸기 ───────────────────────────────────────────────────────────────
const COLOR_KEYS = new Set(['c', 'c2']);
function walk(v, fn, key) {
  if (Array.isArray(v)) return v.map((q) => walk(q, fn, key));
  if (v && typeof v === 'object') {
    if (v.t && (v.s || v.fg || v.p) && typeof v.t === 'string' && ['lin', 'rad', 'con', 'pat', 'tex'].includes(v.t)) return mapFill(v, fn);
    return Object.fromEntries(Object.entries(v).map(([k, q]) => [k, walk(q, fn, k)]));
  }
  return typeof v === 'string' && v.startsWith('#') && (COLOR_KEYS.has(key) || key === 'colors') ? fn(v) : v;
}
/** 효과에 들어 있는 서로 다른 색 목록 */
export function fxColors(fx) {
  const seen = [];
  if (fx) walk(fx, (c) => { if (!seen.includes(c)) seen.push(c); return c; });
  return seen;
}
export const recolorFx = (fx, from, to) => walk(fx, (c) => (c === from ? to : c));
export { lineBox };
