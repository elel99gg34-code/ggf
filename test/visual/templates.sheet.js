// 템플릿 모음: ONLY 에 "0-8" 처럼 순서를 주면 그 부분만, 아니면 전부
import { TEMPLATES, buildTemplate } from '../../src/renderer/js/data/templates.js';
import { loadFontsFor, registerFonts } from '../../src/renderer/js/core/fonts.js';
import { renderPage } from '../../src/renderer/js/core/render.js';
import { setLibrary } from '../../src/renderer/js/core/vector.js';
import { icons, stickers } from 'virtual:library';

export default async function run(root) {
  registerFonts('fonts/'); setLibrary('fe', stickers); setLibrary('lu', icons);
  const m = /^(\d+)-(\d+)$/.exec(ONLY); const list = m ? TEMPLATES.slice(+m[1], +m[2]) : TEMPLATES.filter((t) => !ONLY || ONLY.split(',').includes(t.id));
  root.style.cssText = 'display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start;background:#8a8d94;padding:14px';
  for (const t of list) for (let i = 0, n = buildTemplate(t).length; i < n; i++) {
    await loadFontsFor(buildTemplate(t)[i].nodes); const p = buildTemplate(t)[i]; // 글꼴을 읽은 다음 다시 만들어야 글자 폭이 맞는다
    const k = Math.min(560 / t.w, 760 / t.h); const c = document.createElement('canvas'); c.width = Math.round(t.w * k); c.height = Math.round(t.h * k); const g = c.getContext('2d'); g.scale(k, k);
    renderPage(g, p, { width: t.w, height: t.h }, { S: k, cache: null, until: Infinity, exact: true });
    const box = document.createElement('div'); box.append(c, document.createElement('br'), `${t.id} ${t.name} ${i + 1}`); box.style.color = '#fff'; root.append(box);
  }
}
