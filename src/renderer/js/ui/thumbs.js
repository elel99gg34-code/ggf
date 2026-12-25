// 목록에 쓰는 작은 그림들. 화면이 멈추지 않도록 프레임마다 조금씩 그린다.
import { nextFrame, makeCanvas } from '../core/util.js';
import { drawNode, renderPage } from '../core/render.js';
import { nodeBounds } from '../core/geometry.js';
import { loadFontsFor } from '../core/fonts.js';
import { onLibrary } from '../core/vector.js';
import { boxOutset } from '../core/textfx.js';
import { buildTemplate } from '../data/templates.js';

const queue = []; let running = false;
/** 순서를 기다렸다가 그린다 */
export function later(fn) { queue.push(fn); if (!running) { running = true; pump(); } }
async function pump() { while (queue.length) { const t0 = performance.now(); while (queue.length && performance.now() - t0 < 10) { try { await queue.shift()(); } catch (e) { console.error(e); } } await nextFrame(); } running = false; }

const ratio = () => Math.min(2, Math.max(1, devicePixelRatio || 1));
/** 요소 하나를 W×H 안에 꽉 차게 그린 캔버스 */
export function nodeThumb(n, W, H, { pad = 6, max = Infinity } = {}) {
  const d = ratio(); const c = makeCanvas(W * d, H * d); c.style.width = `${W}px`; c.style.height = `${H}px`; const b = nodeBounds(n); const o = n.type === 'text' ? boxOutset(n) : { l: 0, r: 0, t: 0, b: 0 }; const x = b.x - o.l; const y = b.y - o.t; const w = Math.max(1, b.w + o.l + o.r); const h = Math.max(1, b.h + o.t + o.b);
  const s = Math.min((W - pad * 2) / w, (H - pad * 2) / h, max); const g = c.getContext('2d'); g.setTransform(d * s, 0, 0, d * s, d * (W / 2 - (x + w / 2) * s), d * (H / 2 - (y + h / 2) * s)); drawNode(g, n, { S: d * s, cache: null, until: Infinity }); return c;
}
/** 글꼴을 읽은 다음 다시 재서 그린다. make 는 부를 때마다 새 요소를 만든다 */
export async function textThumb(make, W, H, opt) { const n = make(); await loadFontsFor([n]); return nodeThumb(make(), W, H, opt); }

const made = new Map();
/** 템플릿 첫 쪽(또는 모든 쪽) 그림. 한 번 만든 것은 다시 쓴다 */
/** 템플릿 그림. 아주 긴 것도 글자가 보이도록 너비를 기준으로 만든다 */
export function templateThumb(tp, wide = 220) {
  const key = `${tp.id}@${wide}`; if (!made.has(key)) made.set(key, (async () => { const pages = buildTemplate(tp); await Promise.all([loadFontsFor(pages[0].nodes), new Promise((r) => { onLibrary(r); })]); const page = buildTemplate(tp)[0]; const k = (wide * ratio()) / tp.w; const c = makeCanvas(tp.w * k, tp.h * k); const g = c.getContext('2d'); g.setTransform(c.width / tp.w, 0, 0, c.height / tp.h, 0, 0); renderPage(g, page, { width: tp.w, height: tp.h }, { S: k, cache: null, until: Infinity }); return c; })());
  return made.get(key);
}
/** 이미 만든 그림을 새 캔버스로 복사한다 (같은 캔버스를 두 곳에 붙일 수 없다) */
export function copyCanvas(c) { const o = makeCanvas(c.width, c.height); o.getContext('2d').drawImage(c, 0, 0); return o; }
