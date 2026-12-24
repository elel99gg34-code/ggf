import { PATTERNS, TEXTURES } from '../../src/renderer/js/core/textures.js';
import { pat, tex, toStyle, lin, radial, conic } from '../../src/renderer/js/core/fill.js';

export default async function run(root) {
  root.style.cssText += 'display:grid;grid-template-columns:repeat(9,1fr);gap:10px';
  const add = (fill, label) => {
    const c = Object.assign(document.createElement('canvas'), { width: 150, height: 110 });
    const g = c.getContext('2d'); const t = performance.now();
    g.fillStyle = toStyle(g, fill, 0, 0, 150, 110, 1); g.fillRect(0, 0, 150, 110);
    const box = document.createElement('div'); box.append(c, document.createElement('br'), `${label} ${Math.round(performance.now() - t)}ms`); root.append(box);
  };
  for (const [k, d] of Object.entries(PATTERNS)) add(pat(k, '#e8431f', '#ffe9d6'), d.name);
  for (const [k, d] of Object.entries(TEXTURES)) add(tex(k), d.name);
  add(lin(135, '#ff5a3c', '#ffd166', '#06d6a0'), '선형'); add(radial('#fff', '#3a86ff'), '원형'); add(conic(0, '#f00', '#ff0', '#0f0', '#0ff', '#00f', '#f0f', '#f00'), '원뿔');
}
