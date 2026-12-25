// 템플릿 탭
import { TEMPLATES, TEMPLATE_CATS, buildTemplate } from '../../data/templates.js';
import { loadFontsFor } from '../../core/fonts.js';
import { scaleNode } from '../../core/doc.js';
import { clear, h, lazy, menu } from '../dom.js';
import { copyCanvas, later, templateThumb } from '../thumbs.js';
import { chips, empty, head, matches, searchBox } from './parts.js';

const blank = (app) => app.store.doc.pages.every((p) => !p.nodes.length && !p.photo);
/** 글꼴을 읽은 뒤에 만들어야 글자 자리가 정확하다 */
async function pagesOf(tp) { await loadFontsFor(buildTemplate(tp).flatMap((p) => p.nodes)); return buildTemplate(tp); }
export async function openTemplate(app, tp) { await app.busy('템플릿 여는 중', async () => { await app.create({ width: tp.w, height: tp.h, dpi: tp.dpi, title: tp.name, pages: await pagesOf(tp), keep: true }); app.autosave(); }); }
async function addTemplate(app, tp) {
  await app.busy('템플릿 넣는 중', async () => {
    const { width: W, height: H } = app.store.size; const k = Math.min(W / tp.w, H / tp.h); const dx = (W - tp.w * k) / 2; const dy = (H - tp.h * k) / 2; const pages = (await pagesOf(tp)).map((p) => ({ ...p, nodes: p.nodes.map((n) => { const m = scaleNode(n, k); return { ...m, x: m.x + dx, y: m.y + dy }; }) }));
    const { store } = app; const here = !store.page.nodes.length && !store.page.photo; const list = store.doc.pages.slice(); const at = store.index; if (here) list.splice(at, 1, ...pages); else list.splice(at + 1, 0, ...pages); store.commit({ ...store.doc, pages: list }, '템플릿 넣기', { index: here ? at : at + 1, sel: [], scope: [] }); store.emit('page');
  });
}
export const useTemplate = (app, tp, anchor) => { if (blank(app)) { openTemplate(app, tp); return; } menu(anchor, [{ head: tp.name }, { label: '새 작업으로 열기', icon: 'file-plus', run: () => openTemplate(app, tp) }, { label: '지금 작업에 페이지로 추가', icon: 'copy-plus', run: () => addTemplate(app, tp) }], { side: 'right' }); };

/** 템플릿 카드. 시작 화면에서도 쓴다 */
export function templateCard(app, tp, see, onPick) {
  const pic = h('div.tp-pic', { style: { aspectRatio: `${tp.w} / ${tp.h}` } }); const b = h('button.tp-card', { type: 'button', title: tp.name, onclick: () => onPick(tp, b) }, pic, h('span.tp-name', tp.name)); see(b, () => later(async () => { pic.append(copyCanvas(await templateThumb(tp))); })); return b;
}
export function templatesPanel(app) {
  let cat = '전체'; let q = ''; const grid = h('div.tp-grid'); const body = h('div.panel-body', grid); const see = lazy(body);
  const draw = () => { const list = TEMPLATES.filter((t) => (cat === '전체' || t.cat === cat) && (!q || matches(q, `${t.name} ${t.cat} ${t.words}`))); const cols = [h('div'), h('div')]; const tall = [0, 0]; for (const t of list) { const i = tall[0] <= tall[1] ? 0 : 1; tall[i] += t.h / t.w + 0.25; cols[i].append(templateCard(app, t, see, (tp, b) => useTemplate(app, tp, b))); } clear(grid, cols); if (!list.length) clear(grid, empty('찾는 템플릿이 없어요')); body.scrollTop = 0; };
  const find = searchBox('템플릿 찾기', (v) => { q = v; draw(); }); const tabs = chips(['전체', ...TEMPLATE_CATS], cat, (v) => { cat = v; draw(); }); draw(); return { el: h('div.panel', head(`템플릿 ${TEMPLATES.length}종`), find.el, tabs.el, body) };
}
