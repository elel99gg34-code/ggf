// 텍스트 탭: 기본 글자 넣기와 텍스트 디자인 100종
import { TEXT_CATS, TEXT_DESIGNS, designProps } from '../../data/text-designs.js';
import { make } from '../../core/doc.js';
import { loadFont } from '../../core/fonts.js';
import { toCss } from '../../core/fill.js';
import { clear, h, lazy } from '../dom.js';
import { insertable } from '../dragin.js';
import { later, textThumb } from '../thumbs.js';
import { chips, empty, head, matches, searchBox } from './parts.js';

const PLAIN = [['제목 넣기', '제목을 입력하세요', 96, 800, 'big'], ['부제목 넣기', '부제목을 입력하세요', 56, 600, 'mid'], ['본문 넣기', '본문 내용을 입력하세요', 34, 400, 'small']];
export function textPanel(app) {
  let cat = '전체'; let q = ''; const grid = h('div.design-grid'); const body = h('div.panel-body', grid); const see = lazy(body); const note = h('p.panel-note'); const texts = () => app.store.selected.filter((n) => n.type === 'text' && !n.locked);
  const add = async (text, props) => { const { width: W } = app.store.size; await loadFont(props.font || 'Pretendard', props.weight || 400); let n = make.text(text, props); const k = Math.min(1, (W * 0.86) / n.w); if (k < 1) n = make.text(text, { ...props, size: Math.round(props.size * k) }); return n; };
  const plain = h('div.plain-text', PLAIN.map(([name, text, size, weight, cls]) => { const b = h('button', { type: 'button', class: cls }, name); insertable(app, b, { label: '글자 넣기', make: () => add(text, { size: Math.round(size * app.unit), weight, align: 'center', fill: '#1c1c1f' }), click: async () => { app.insert(await add(text, { size: Math.round(size * app.unit), weight, align: 'center', fill: '#1c1c1f' }), { label: '글자 넣기' }); app.text.start(app.store.sel[0], { all: true }); } }); return b; }));
  const card = (d) => {
    const pic = h('span.design-pic'); const b = h('button.design', { type: 'button', title: d.name, 'aria-label': `${d.name} 디자인`, 'data-design': d.id, style: { background: toCss(d.bg) } }, pic); see(b, () => later(async () => { pic.append(await textThumb(() => make.text(d.text, { size: 100, ...designProps(d), align: 'center' }), 124, 74, { pad: 9, max: 0.42 })); }));
    insertable(app, b, { label: '텍스트 디자인 넣기', ghost: () => { const c = pic.querySelector('canvas'); const o = document.createElement('canvas'); if (c) { o.width = c.width; o.height = c.height; o.style.width = c.style.width; o.getContext('2d').drawImage(c, 0, 0); } return o; }, make: () => add(d.text, { size: Math.round(120 * app.unit), ...designProps(d), align: 'center' }), click: async () => { const on = texts(); if (on.length) { await loadFont(d.font, d.weight); app.text.stop(); app.store.patch(on.map((n) => n.id), (n) => ({ ...designProps(d), align: n.align }), '텍스트 디자인 입히기'); return; } app.insert(await add(d.text, { size: Math.round(120 * app.unit), ...designProps(d), align: 'center' }), { label: '텍스트 디자인 넣기' }); } }); return b;
  };
  const draw = () => { const list = TEXT_DESIGNS.filter((d) => (cat === '전체' || d.cat === cat) && (!q || matches(q, `${d.name} ${d.cat} ${d.text} ${d.font}`))); clear(grid, list.map(card)); if (!list.length) clear(grid, empty('찾는 디자인이 없어요')); body.scrollTop = 0; };
  const tell = () => { const n = texts().length; note.textContent = n ? '디자인을 누르면 고른 글자에 입혀져요' : '누르면 새 글자로 들어가요. 끌어다 놓아도 돼요'; note.classList.toggle('on', n > 0); }; app.store.on('sel', tell); tell();
  const find = searchBox('디자인 이름이나 느낌으로 찾기', (v) => { q = v; draw(); }); const tabs = chips(['전체', ...TEXT_CATS], cat, (v) => { cat = v; draw(); }); draw(); return { el: h('div.panel', head('텍스트'), plain, h('h3.panel-sub', `텍스트 디자인 ${TEXT_DESIGNS.length}종`), find.el, tabs.el, note, body) };
}
