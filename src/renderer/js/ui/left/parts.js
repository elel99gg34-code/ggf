// 왼쪽 패널들이 함께 쓰는 조각: 검색칸, 분류 단추, 끝없이 이어지는 목록
import { clear, h } from '../dom.js';
import { ic } from '../icons.js';

export function searchBox(placeholder, onInput) {
  const input = h('input.search-input', { type: 'text', placeholder, 'aria-label': placeholder, spellcheck: false }); const wipe = h('button.icon-btn', { type: 'button', title: '지우기', 'aria-label': '검색어 지우기', onclick: () => { input.value = ''; run(); input.focus(); } }, ic('x', 15)); const run = () => { wipe.hidden = !input.value; onInput(input.value.trim().toLowerCase()); }; wipe.hidden = true;
  input.addEventListener('input', run); input.addEventListener('keydown', (e) => { if (e.key === 'Escape' && input.value) { e.stopPropagation(); input.value = ''; run(); } }); return { el: h('div.search', ic('search', 16), input, wipe), input, clear() { input.value = ''; wipe.hidden = true; } };
}
export function chips(values, value, onChange) { const el = h('div.chip-tabs', { role: 'group' }); const draw = () => clear(el, values.map((v) => h('button', { type: 'button', class: v === value ? 'on' : '', 'aria-pressed': v === value, onclick: () => { value = v; draw(); onChange(v); } }, v))); draw(); return { el, set(v) { value = v; draw(); } }; }
/** 아래로 내릴 때마다 조금씩 더 붙인다 */
export function endless(root, grid, items, build, step = 90) {
  let at = 0; const end = h('div.sentinel'); const more = () => { const part = items.slice(at, at + step); at += part.length; end.before(...part.map(build)); if (at >= items.length) { io.disconnect(); end.remove(); } }; const io = new IntersectionObserver((l) => { if (l.some((e) => e.isIntersecting)) { more(); if (at < items.length) { io.unobserve(end); io.observe(end); } } }, { root, rootMargin: '400px' }); clear(grid, end); more(); if (at < items.length) io.observe(end); return () => io.disconnect();
}
export const head = (title, side) => h('div.panel-head', h('h2', title), side);
export const empty = (text) => h('p.empty', text);
/** 띄어쓰기와 대소문자를 무시하고 찾는다. 여러 낱말이면 모두 들어 있어야 한다 */
export const matches = (q, text) => { const t = text.toLowerCase(); return q.split(/\s+/).every((w) => t.includes(w)); };
