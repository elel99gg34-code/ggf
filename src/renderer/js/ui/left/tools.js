// 도구 탭: 60가지 도구를 한눈에
import { TOOLS, TOOL_CATS } from '../../editor/tools/index.js';
import { clear, h } from '../dom.js';
import { ic } from '../icons.js';
import { empty, head, matches, searchBox } from './parts.js';

export function toolsPanel(app) {
  let q = ''; const body = h('div.panel-body'); const btns = new Map();
  const draw = () => { btns.clear(); const parts = TOOL_CATS.map(([cat, name]) => { const list = TOOLS.filter((t) => t.cat === cat && (!q || matches(q, `${t.name} ${name} ${t.hint}`))); if (!list.length) return null; return [h('h3.panel-sub', { 'data-cat': cat }, `${name} ${list.length}`), h('div.tool-grid', list.map((t) => { const b = h('button.tool-card', { type: 'button', title: t.hint, 'data-tool': t.id, onclick: () => app.setTool(t.id) }, ic(t.icon, 20), h('span', t.name), t.key && h('kbd', t.key)); btns.set(t.id, b); return b; }))]; }).filter(Boolean); clear(body, parts.flat()); if (!parts.length) clear(body, empty('찾는 도구가 없어요')); mark(); };
  const mark = () => { for (const [id, b] of btns) { b.classList.toggle('on', id === app.tool); b.setAttribute('aria-pressed', id === app.tool); } }; app.on('tool', mark); const find = searchBox('도구 찾기 (예: 모자이크, 배경 제거)', (v) => { q = v; draw(); }); draw(); return { el: h('div.panel', head(`도구 ${TOOLS.length}가지`), find.el, body), show: (cat) => { if (cat) body.querySelector(`[data-cat=${cat}]`)?.scrollIntoView({ block: 'start' }); } };
}
