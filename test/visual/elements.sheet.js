// 기본 요소 100종을 실제로 넣었을 때 모습 그대로
import { ELEMENTS } from '../../src/renderer/js/data/elements.js';
import { renderPage } from '../../src/renderer/js/core/render.js';
import { nodeBounds } from '../../src/renderer/js/core/geometry.js';
import { loadFontsFor } from '../../src/renderer/js/core/fonts.js';

export default async function run(root) {
  root.style.cssText += 'display:grid;grid-template-columns:repeat(10,1fr);gap:8px';
  for (const [i, e] of ELEMENTS.entries()) {
    const n = e.make(1); await loadFontsFor([n]); const b = nodeBounds(n); const k = 112 / Math.max(b.w, b.h, 1); const c = Object.assign(document.createElement('canvas'), { width: 280, height: 280 }); c.style.cssText = 'width:140px;height:140px;background:#f4f4f6';
    const g = c.getContext('2d'); const S = k * 2; g.setTransform(S, 0, 0, S, 140 - (b.x + b.w / 2) * S, 140 - (b.y + b.h / 2) * S); renderPage(g, { nodes: [n] }, { width: 4000, height: 4000 }, { S, exact: true, until: Infinity, noBg: true });
    const box = document.createElement('div'); box.style.textAlign = 'center'; box.append(c, document.createElement('br'), `${i + 1}. ${e.name}`); root.append(box);
  }
}
