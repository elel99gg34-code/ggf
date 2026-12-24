// 채우기: 단색 문자열, 또는
//   { t:'lin', a:각도, s:[[위치,색],…] }          선형 그라디언트 (CSS 와 같은 각도)
//   { t:'rad', s, cx, cy, r }                     원형 그라디언트
//   { t:'con', a, s }                             원뿔 그라디언트
//   { t:'pat', p:무늬, fg, bg, k:배율 }           패턴
//   { t:'tex', p:질감, c1, c2, k:배율 }           질감
import { makeCanvas, rad } from './util.js';
import { parseColor, withAlpha } from './color.js';
import { PATTERNS, patternTile, TEXTURES, textureTile } from './textures.js';

export const lin = (a, ...cols) => ({ t: 'lin', a, s: spread(cols) });
export const radial = (...cols) => ({ t: 'rad', cx: 0.5, cy: 0.5, r: 0.72, s: spread(cols) });
export const conic = (a, ...cols) => ({ t: 'con', a, s: spread(cols) });
export const pat = (p, fg, bg, k = 1) => ({ t: 'pat', p, fg, bg, k });
export const tex = (p, c1, c2, k = 1) => ({ t: 'tex', p, ...(c1 && { c1 }), ...(c2 && { c2 }), k });
/** 색만 주면 고르게 나누고, [위치,색] 을 주면 그대로 쓴다 */
const spread = (cols) => cols.map((c, i) => (Array.isArray(c) ? c : [cols.length > 1 ? i / (cols.length - 1) : 0, c]));

export const isNone = (f) => !f || f === 'none' || (typeof f === 'string' && parseColor(f).a === 0);
/** 대표 색 하나 (아이콘·요약 표시용) */
export function mainColor(f, fallback = '#000000') {
  if (!f) return fallback;
  if (typeof f === 'string') return f;
  if (f.s) return f.s[Math.floor((f.s.length - 1) / 2)][1];
  if (f.t === 'pat') return f.fg;
  return f.c1 || TEXTURES[f.p]?.c[0] || fallback;
}

function linearEnds(a, x, y, w, h) {
  const r = rad(a);
  const dx = Math.sin(r); const dy = -Math.cos(r);
  const L = Math.abs(w * dx) + Math.abs(h * dy);
  const cx = x + w / 2; const cy = y + h / 2;
  return [cx - (dx * L) / 2, cy - (dy * L) / 2, cx + (dx * L) / 2, cy + (dy * L) / 2];
}

/** 채우기 → canvas 에서 쓸 fillStyle. (x,y,w,h)는 채울 상자, scale 은 화면 배율 */
export function toStyle(ctx, fill, x, y, w, h, scale = 1) {
  if (!fill || fill === 'none') return 'rgba(0,0,0,0)';
  if (typeof fill === 'string') return fill;
  let g;
  if (fill.t === 'lin') g = ctx.createLinearGradient(...linearEnds(fill.a ?? 90, x, y, w || 1, h || 1));
  else if (fill.t === 'rad') {
    const cx = x + w * (fill.cx ?? 0.5); const cy = y + h * (fill.cy ?? 0.5);
    g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(1, Math.max(w, h) * (fill.r ?? 0.72)));
  } else if (fill.t === 'con') g = ctx.createConicGradient(rad((fill.a || 0) - 90), x + w / 2, y + h / 2);
  if (g) {
    for (const [o, c] of fill.s) g.addColorStop(Math.min(1, Math.max(0, o)), c);
    return g;
  }
  if (fill.t === 'pat') {
    const def = PATTERNS[fill.p] || PATTERNS.dots;
    if (def.full) {
      const k = Math.min(2, scale); const W = Math.max(1, w * k); const H = Math.max(1, h * k);
      const c = makeCanvas(W, H); const q = c.getContext('2d');
      if (!isNone(fill.bg)) { q.fillStyle = fill.bg; q.fillRect(0, 0, W, H); }
      q.fillStyle = q.strokeStyle = fill.fg;
      def.draw(q, W, fill.fg, null, H);
      const p = ctx.createPattern(c, 'no-repeat');
      p.setTransform(new DOMMatrix([w / c.width, 0, 0, h / c.height, x, y]));
      return p;
    }
    const res = Math.min(4, Math.max(1, Math.ceil(scale)));
    const tile = patternTile(fill.p, fill.fg, fill.bg, fill.k || 1, res, fill.bg2);
    const p = ctx.createPattern(tile, 'repeat');
    const s = ((def.size || 64) * (fill.k || 1)) / tile.width;
    p.setTransform(new DOMMatrix([s, 0, 0, s, x, y]));
    return p;
  }
  if (fill.t === 'tex') {
    const p = ctx.createPattern(textureTile(fill.p, fill.c1, fill.c2), 'repeat');
    const s = 0.6 * (fill.k || 1);
    p.setTransform(new DOMMatrix([s, 0, 0, s, x, y]));
    return p;
  }
  return '#000000';
}

/** 화면의 색 견본에 쓸 CSS background 값 */
export function toCss(fill) {
  if (isNone(fill)) return 'none';
  if (typeof fill === 'string') return fill;
  const stops = fill.s?.map(([o, c]) => `${c} ${Math.round(o * 100)}%`).join(', ');
  if (fill.t === 'lin') return `linear-gradient(${fill.a ?? 90}deg, ${stops})`;
  if (fill.t === 'rad') return `radial-gradient(circle at ${(fill.cx ?? 0.5) * 100}% ${(fill.cy ?? 0.5) * 100}%, ${stops})`;
  if (fill.t === 'con') return `conic-gradient(from ${fill.a || 0}deg, ${stops})`;
  const c = makeCanvas(48, 48); const g = c.getContext('2d');
  g.fillStyle = toStyle(g, fill, 0, 0, 48, 48, 1);
  g.fillRect(0, 0, 48, 48);
  return `url(${c.toDataURL()}) center / cover`;
}

/** 채우기 안의 색 목록 / 색 바꾸기 — 디자인 색상 편집에 쓴다 */
export function fillColors(fill) {
  if (isNone(fill)) return [];
  if (typeof fill === 'string') return [fill];
  if (fill.s) return fill.s.map((s) => s[1]);
  if (fill.t === 'pat') return [fill.fg, ...(isNone(fill.bg) ? [] : [fill.bg])];
  return [fill.c1 || TEXTURES[fill.p]?.c[0], fill.c2 || TEXTURES[fill.p]?.c[1]].filter(Boolean);
}
export function mapFill(fill, fn) {
  if (isNone(fill)) return fill;
  if (typeof fill === 'string') return fn(fill);
  if (fill.s) return { ...fill, s: fill.s.map(([o, c]) => [o, fn(c)]) };
  if (fill.t === 'pat') return { ...fill, fg: fn(fill.fg), bg: isNone(fill.bg) ? fill.bg : fn(fill.bg) };
  const d = TEXTURES[fill.p]?.c || ['#000000', '#ffffff'];
  return { ...fill, c1: fn(fill.c1 || d[0]), c2: fn(fill.c2 || d[1]) };
}
export const fadeFill = (fill, a) => mapFill(fill, (c) => withAlpha(c, parseColor(c).a * a));
