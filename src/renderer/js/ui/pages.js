// 아래쪽: 페이지 미리보기 줄과 확대·안내 막대
import * as act from '../editor/actions.js';
import { renderPage, sweepCache } from '../core/render.js';
import { onAssetReady } from '../core/assets.js';
import { onFontsLoaded } from '../core/fonts.js';
import { onLibrary } from '../core/vector.js';
import { walk } from '../core/doc.js';
import { debounce } from '../core/util.js';
import { iconBtn } from './controls.js';
import { clear, dragging, h, menu } from './dom.js';
import { ic } from './icons.js';
import { item, usable } from './commands.js';

const H = 62;
export function createPages(app) {
  const { store, stage } = app; const list = h('div.page-list', { role: 'tablist', 'aria-label': '페이지' }); const add = h('button.page-add', { type: 'button', title: '페이지 추가 (Ctrl+Enter)', 'aria-label': '페이지 추가', onclick: () => app.run('pageAdd') }, ic('plus', 20)); const strip = h('div.pages', list, add);
  const thumbs = new Map(); const cache = new Map(); // 페이지 id → { canvas, page }
  const paint = (p, force) => {
    let t = thumbs.get(p.id); if (!t) { t = { canvas: h('canvas') }; thumbs.set(p.id, t); } const { width: W, height: HH } = store.size; const k = Math.min(H / HH, 120 / W); const d = Math.min(2, devicePixelRatio || 1); const w = Math.max(1, Math.round(W * k * d)); const hh = Math.max(1, Math.round(HH * k * d));
    if (!force && t.page === p && t.canvas.width === w && t.canvas.height === hh) return t.canvas; t.page = p; t.canvas.width = w; t.canvas.height = hh; t.canvas.style.width = `${w / d}px`; t.canvas.style.height = `${hh / d}px`; const g = t.canvas.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, hh); g.setTransform(w / W, 0, 0, hh / HH, 0, 0); renderPage(g, p, store.size, { S: w / W, cache, until: performance.now() + 400 }); return t.canvas;
  };
  const pageMenu = (at, i) => { store.goto(i); menu(at, [item(app, 'pageAdd'), item(app, 'pageCopy'), '-', { label: '앞으로 옮기기', icon: 'arrow-left', disabled: i === 0, run: () => act.movePage(store, i, i - 1) }, { label: '뒤로 옮기기', icon: 'arrow-right', disabled: i === store.doc.pages.length - 1, run: () => act.movePage(store, i, i + 1) }, '-', item(app, 'pageClear'), item(app, 'pageDelete')]); };
  let shape = '';
  const build = () => {
    const { pages } = store.doc; const now = `${pages.map((p) => p.id).join()}|${store.index}|${store.size.width}x${store.size.height}`; if (now === shape) return; shape = now;
    clear(list, pages.map((p, i) => {
      const b = h('button.page-thumb', { type: 'button', role: 'tab', class: i === store.index ? 'on' : '', 'aria-selected': i === store.index, title: `${i + 1}페이지`, 'aria-label': `${i + 1}페이지`, oncontextmenu: (e) => { e.preventDefault(); pageMenu({ x: e.clientX, y: e.clientY }, i); } }, paint(p), h('span.page-no', i + 1)); b.append(iconBtn('ellipsis', `${i + 1}페이지 메뉴`, (e, m) => { e.stopPropagation(); pageMenu(m, i); }, { size: 14, className: 'page-more' }));
      dragging(b, { down: (e) => { if (e.target.closest('.page-more')) return false; return { x: e.clientX, i, moved: false }; }, move: (e, s) => { if (!s.moved && Math.abs(e.clientX - s.x) < 6) return; s.moved = true; b.classList.add('drag'); b.style.transform = `translateX(${e.clientX - s.x}px)`; const mid = e.clientX; s.to = [...list.children].reduce((n, c, k) => { if (c === b) return n; const r = c.getBoundingClientRect(); return mid > r.left + r.width / 2 ? Math.max(n, k < i ? k + 1 : k) : n; }, 0); }, up: (_e, s) => { b.classList.remove('drag'); b.style.transform = ''; if (s.moved) act.movePage(store, i, s.to ?? i); else store.goto(i); } }); b.addEventListener('click', (e) => { if (e.detail === 0) store.goto(i); }); return b;
    })); list.children[store.index]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  const redraw = debounce((force) => { const alive = new Set(); for (const p of store.doc.pages) { alive.add(`bg-${p.id}`); for (const n of walk(p.nodes)) alive.add(n.id); if (app.prefs.pagesOpen) paint(p, force); } for (const id of thumbs.keys()) if (!store.doc.pages.some((p) => p.id === id)) thumbs.delete(id); sweepCache(cache, alive); }, 260);
  store.on('load', () => { cache.clear(); thumbs.clear(); shape = ''; }); store.on('doc', () => { build(); redraw(); }); store.on('page', build); const all = () => redraw(true); onAssetReady(all); onFontsLoaded(all); onLibrary(all);

  // ── 맨 아래 막대 ──
  const count = h('button.status-btn', { type: 'button', onclick: () => app.setPref('pagesOpen', !app.prefs.pagesOpen), title: '페이지 줄 펼치기 / 접기' }); const zoom = h('button.status-btn.zoom', { type: 'button', title: '배율 바꾸기', onclick: () => menu(zoom, [item(app, 'zoomFit'), item(app, 'zoom100'), item(app, 'zoomSel'), '-', ...[25, 50, 75, 150, 200, 400].map((v) => ({ label: `${v}%`, run: () => stage.zoomTo(v / 100) }))], { side: 'top', align: 'end' }) }); const prev = iconBtn('chevron-left', '이전 페이지', () => app.run('pagePrev'), { size: 16, key: 'PgUp' }); const next = iconBtn('chevron-right', '다음 페이지', () => app.run('pageNext'), { size: 16, key: 'PgDn' });
  const info = h('span.status-info'); const sync = () => { clear(count, ic(app.prefs.pagesOpen ? 'chevron-down' : 'chevron-up', 15), `페이지 ${store.index + 1} / ${store.doc.pages.length}`); prev.disabled = !usable(app, 'pagePrev'); next.disabled = !usable(app, 'pageNext'); strip.hidden = !app.prefs.pagesOpen; }; const scale = (v) => { zoom.textContent = `${Math.round(v.z * 100)}%`; }; const tell = () => { const n = store.sel.length; info.textContent = n > 1 ? `${n}개 선택` : n === 1 ? '' : ''; };
  stage.onView(scale); scale(stage.view); store.on('doc', sync); store.on('page', sync); store.on('sel', tell); app.on('prefs', (k) => { if (k === 'pagesOpen') { sync(); redraw(); } }); build(); sync();
  const status = h('footer.status', count, prev, next, info, h('div.top-space'), iconBtn('zoom-out', '축소', () => app.run('zoomOut'), { size: 16, key: 'Ctrl+-' }), zoom, iconBtn('zoom-in', '확대', () => app.run('zoomIn'), { size: 16, key: 'Ctrl+=' }), iconBtn('fullscreen', '화면에 맞추기', () => app.run('zoomFit'), { size: 16, key: 'Ctrl+0' }));
  return { strip, status };
}
