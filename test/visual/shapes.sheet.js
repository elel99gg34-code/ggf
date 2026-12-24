import { SHAPES, shapeParts, shapeRatio } from '../../src/renderer/js/core/shapes.js';

export default async function run(root) {
  root.style.cssText += 'display:grid;grid-template-columns:repeat(12,1fr);gap:10px';
  for (const [kind, def] of Object.entries(SHAPES)) {
    const r = shapeRatio(kind); const w = r >= 1 ? 92 : 92 * r; const h = r >= 1 ? 92 / r : 92;
    const c = Object.assign(document.createElement('canvas'), { width: 110, height: 110 });
    const g = c.getContext('2d');
    g.translate((110 - w) / 2, (110 - h) / 2);
    for (const part of shapeParts(kind, w, h)) {
      const p = new Path2D(part.d);
      if (part.stroke) { g.strokeStyle = '#7a2a12'; g.lineWidth = part.stroke * Math.min(w, h); g.stroke(p); continue; }
      g.fillStyle = part.color || (part.main ? '#ff5a3c' : part.shade < 0 ? '#a53521' : '#ffd9cf');
      g.fill(p, part.rule || 'nonzero');
    }
    g.strokeStyle = '#0a84ff55'; g.lineWidth = 0.5; g.strokeRect(0, 0, w, h);
    const box = document.createElement('div'); box.style.textAlign = 'center';
    box.append(c, document.createElement('br'), `${def.name} · ${kind}`);
    root.append(box);
  }
}
