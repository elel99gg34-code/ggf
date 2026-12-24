import { TEXT_DESIGNS, designProps } from '../../src/renderer/js/data/text-designs.js';
import { registerFonts, loadFontsFor } from '../../src/renderer/js/core/fonts.js';
import { reflow } from '../../src/renderer/js/core/text.js';
import { paintText } from '../../src/renderer/js/core/textfx.js';

export default async function run(root) {
  registerFonts('fonts/');
  const only = new URLSearchParams(location.search).get('cat');
  root.style.cssText += 'display:grid;grid-template-columns:repeat(5,1fr);gap:10px;background:#fff';
  const W = 284; const H = 150;
  const list = TEXT_DESIGNS.filter((d) => !only || d.cat === only);
  await loadFontsFor(list.map((d) => ({ type: 'text', font: d.font, weight: d.weight, fx: d.fx })));
  await new Promise((r) => setTimeout(r, 60));
  const ids = new Set();
  for (const d of list) {
    if (ids.has(d.id)) throw new Error(`중복 id ${d.id}`);
    ids.add(d.id);
    const S = 2; const c = Object.assign(document.createElement('canvas'), { width: W * S, height: H * S });
    c.style.cssText = `width:${W}px;height:${H}px;border-radius:8px;display:block`;
    const g = c.getContext('2d'); g.scale(S, S); g.fillStyle = d.bg; g.fillRect(0, 0, W, H);
    let n = reflow({ type: 'text', text: d.text, x: 0, y: 0, w: 10, h: 10, size: 60, autoW: true, ...designProps(d) });
    const k = Math.min((W - 44) / n.w, (H - 44) / n.h, 1.1);
    n = reflow({ ...n, size: 60 * k });
    g.translate((W - n.w) / 2, (H - n.h) / 2);
    const t = performance.now(); paintText(g, n, S); const ms = Math.round(performance.now() - t);
    const box = document.createElement('div'); box.append(c, `${d.name} · ${d.id} · ${ms}ms`); root.append(box);
  }
  console.log('designs', list.length, 'unique', ids.size);
}
