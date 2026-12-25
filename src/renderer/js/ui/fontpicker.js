// 글꼴 고르기: 분류, 검색, 실제 글꼴 모양 미리보기, 최근에 쓴 글꼴
import { FONTS, FONT_CATS, addSystemFonts, fontLabel, loadFont } from '../core/fonts.js';
import { clear, closePopovers, h, lazy, popover } from './dom.js';
import { ic } from './icons.js';

const recents = () => JSON.parse(localStorage.getItem('ggf.fonts') || '[]');
const remember = (f) => localStorage.setItem('ggf.fonts', JSON.stringify([f, ...recents().filter((v) => v !== f)].slice(0, 6)));
export function openFontPicker(app, anchor, { value, onChange, side = 'bottom' }) {
  let cat = '전체'; const find = h('input.search-input', { type: 'text', placeholder: '글꼴 이름 찾기', 'aria-label': '글꼴 이름 찾기', autofocus: true, spellcheck: false }); const list = h('div.font-list', { role: 'listbox' }); const tabs = h('div.chip-tabs');
  const row = (f, see) => { const b = h('button.font-row', { type: 'button', role: 'option', class: f.family === value ? 'on' : '', 'aria-selected': f.family === value, title: f.label, onclick: () => { remember(f.family); value = f.family; onChange(f.family); closePopovers(); } }, h('span.font-name', { style: { fontFamily: `"${f.family}", Pretendard` } }, f.label), h('span.font-cat', f.cat)); see(b, () => loadFont(f.family, 400)); return b; };
  const draw = () => {
    const q = find.value.trim().toLowerCase(); const see = lazy(list); const hit = FONTS.filter((f) => (cat === '전체' || f.cat === cat) && (!q || f.label.toLowerCase().includes(q) || f.family.toLowerCase().includes(q))); const near = !q && cat === '전체' ? recents().map((k) => FONTS.find((f) => f.family === k)).filter(Boolean) : [];
    clear(list, near.length > 0 && [h('div.menu-head', '최근에 쓴 글꼴'), near.map((f) => row(f, see)), h('div.menu-head', '모든 글꼴')], hit.map((f) => row(f, see)), !hit.length && h('p.empty', '찾는 글꼴이 없어요'), (cat === '전체' || cat === '내 PC') && window.queryLocalFonts && !FONTS.some((f) => f.system) && h('button.btn.wide', { type: 'button', onclick: async (e) => { e.currentTarget.disabled = true; const n = await addSystemFonts().catch(() => 0); if (n) { cat = '내 PC'; drawTabs(); draw(); } else app.toast('내 PC 글꼴을 읽지 못했어요', { kind: 'bad' }); } }, ic('monitor', 16), '내 PC에 설치된 글꼴 불러오기'), h('button.btn.wide', { type: 'button', onclick: async () => { const files = await app.platform.pickFiles('font', true); if (files.length) { const f = await app.addFonts(files); if (f) { closePopovers(); onChange(f); } } } }, ic('upload', 16), '글꼴 파일 추가하기'));
  };
  const drawTabs = () => clear(tabs, ['전체', ...FONT_CATS].filter((c) => c === '전체' || FONTS.some((f) => f.cat === c)).map((c) => h('button', { type: 'button', class: c === cat ? 'on' : '', onclick: () => { cat = c; drawTabs(); draw(); list.scrollTop = 0; } }, c)));
  find.addEventListener('input', draw); find.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); if (e.key === 'Enter') list.querySelector('.font-row')?.click(); if (e.key === 'ArrowDown') { e.preventDefault(); list.querySelector('.font-row')?.focus(); } });
  list.addEventListener('keydown', (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const rows = [...list.querySelectorAll('.font-row')]; rows[rows.indexOf(document.activeElement) + d]?.focus(); });
  drawTabs(); draw(); const p = popover(anchor, h('div.font-pop', find, tabs, list), { side, className: 'font-popover' }); find.focus(); list.querySelector('.font-row.on')?.scrollIntoView({ block: 'center' }); return p;
}
export function fontButton(app, { value, onChange, side }) {
  let cur = value; const name = h('span.select-text'); const set = (f) => { cur = f; name.textContent = f ? fontLabel(f) : '여러 글꼴'; name.style.fontFamily = f ? `"${f}", Pretendard` : ''; if (f) loadFont(f, 400); }; set(value);
  const b = h('button.select.font-btn', { type: 'button', title: '글꼴', 'aria-label': '글꼴 고르기', onclick: () => openFontPicker(app, b, { value: cur, side, onChange: (f) => { set(f); onChange(f); } }) }, name, ic('chevron-down', 14)); return { el: b, set };
}
