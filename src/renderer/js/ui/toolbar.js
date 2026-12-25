// 도구 줄(세로), 도구 옵션 막대(위), 고른 요소 위에 뜨는 빠른 버튼
import { TOOLS, TOOL_CATS, toolById } from '../editor/tools/index.js';
import { nearestWeight } from '../core/fonts.js';
import { toCss } from '../core/fill.js';
import { removeBackground } from '../editor/tools/photo.js';
import { openColorPicker } from './colorpicker.js';
import { btn, iconBtn, number, select, slider, swatch, textField, toggle } from './controls.js';
import { clear, closePopovers, h, menu, popover } from './dom.js';
import { fontButton } from './fontpicker.js';
import { ic } from './icons.js';
import { item } from './commands.js';

const catName = Object.fromEntries(TOOL_CATS);
/** 옆에 펼쳐지는 도구 목록 */
export function toolMenu(app, anchor, cat) {
  const list = TOOLS.filter((t) => t.cat === cat);
  popover(anchor, h('div.tool-fly', h('div.menu-head', catName[cat]), list.map((t) => h('button.menu-item', { type: 'button', class: app.tool === t.id ? 'on' : '', onclick: () => { closePopovers(); app.setTool(t.id); } }, h('span.menu-icon', ic(t.icon, 17)), h('span.menu-label', t.name), t.key && h('kbd', t.key)))), { side: 'right', gap: 8 });
}
export function createToolStrip(app) {
  const current = (cat) => { const on = toolById[app.tool]; return on.cat === cat ? on : toolById[app.prefs.recentTools[cat]] || TOOLS.find((t) => t.cat === cat); };
  const list = h('div.strip-tools', { role: 'toolbar', 'aria-label': '도구', 'aria-orientation': 'vertical' });
  const draw = () => clear(list, TOOL_CATS.map(([cat]) => {
    const t = current(cat); let timer = 0; const open = () => toolMenu(app, box, cat);
    const b = h('button.strip-btn', { type: 'button', class: app.tool === t.id ? 'on' : '', title: `${t.name}${t.key ? ` (${t.key})` : ''}`, 'aria-label': t.name, 'aria-pressed': app.tool === t.id, onclick: () => { if (timer === -1) { timer = 0; return; } if (app.tool === t.id) open(); else app.setTool(t.id); }, oncontextmenu: (e) => { e.preventDefault(); open(); } }, ic(t.icon, 19)); b.addEventListener('pointerdown', (e) => { if (e.button) return; timer = setTimeout(() => { timer = -1; open(); }, 420); }); const stop = () => { if (timer > 0) { clearTimeout(timer); timer = 0; } }; b.addEventListener('pointerup', stop); b.addEventListener('pointerleave', stop);
    const box = h('div.strip-cell', b, h('button.strip-more', { type: 'button', tabIndex: -1, title: `${catName[cat]} 도구 더 보기`, 'aria-label': `${catName[cat]} 도구 더 보기`, onclick: open })); return box;
  }));
  const one = h('button.color-dot.front', { type: 'button', title: '기본 색', 'aria-label': '기본 색', onclick: (e) => pick(e.currentTarget, 1) }); const two = h('button.color-dot.back', { type: 'button', title: '보조 색 (테두리, 그라디언트 끝 색)', 'aria-label': '보조 색', onclick: (e) => pick(e.currentTarget, 2) });
  const pick = (b, which) => openColorPicker(b, { value: which === 1 ? app.color : app.color2, fills: which === 1, title: which === 1 ? '기본 색' : '보조 색', side: 'right', onChange: (c) => app.setColor(c, which) });
  const paint = () => { one.style.background = toCss(app.color); two.style.background = toCss(app.color2); }; paint(); draw(); app.on('tool', draw); app.on('colors', paint);
  return h('div.strip', list, h('div.color-dots', two, one, iconBtn('arrow-left-right', '두 색 맞바꾸기', () => { const a = app.color; app.setColor(app.color2, 1); app.setColor(a, 2); }, { size: 12, className: 'swap' })));
}

// ── 옵션 막대 ────────────────────────────────────────────────────────────────
function control(app, t, o) {
  const value = app.opt(t.id, o.key); const set = (v) => app.setOpt(t.id, o.key, v); const grow = o.px ? Math.max(1, app.unit) : 1;
  switch (o.type) {
    case 'range': return slider({ label: o.label, value, min: o.min, max: Math.round(o.max * grow), step: o.step || 1, unit: o.unit || '', def: o.px ? undefined : o.def, curve: o.px ? 1.8 : 1, onChange: set });
    case 'number': return number({ label: o.label, value, min: o.min, max: o.max, onChange: set });
    case 'toggle': return toggle({ label: o.label, value, onChange: set });
    case 'select': return select({ label: o.label, value, values: o.values, onChange: set });
    case 'text': { const f = textField({ label: o.label, value, onChange: set }); if (o.wide) f.el.classList.add('wide'); return f; }
    case 'font': return fontButton(app, { value, weight: () => nearestWeight(app.opt(t.id, 'font'), app.opt(t.id, 'weight')), onChange: set });
    default: { const b = btn(o.label, () => app.tools[t.id].option?.(o.key), { main: o.main }); return { el: b, set() {} }; }
  }
}
const ARRANGE = ['alignLeft', 'alignCenter', 'alignRight', 'alignTop', 'alignMiddle', 'alignBottom', '|', 'spaceX', 'spaceY', '|', 'group', 'ungroup', '|', 'front', 'forward', 'backward', 'back', '|', 'flipX', 'flipY', 'rotateRight', 'lock'];
export function createOptionBar(app, { byId, usable }) {
  const bar = h('div.optionbar', { role: 'toolbar', 'aria-label': '도구 옵션' }); let live = [];
  const build = () => {
    const t = toolById[app.tool]; live = []; bar.dataset.tool = t.id;
    if (t.id === 'select') {
      clear(bar, ARRANGE.map((id) => { if (id === '|') return h('i.bar-line'); const c = byId[id]; const b = iconBtn(c.icon, c.label, () => app.run(id), { key: c.key, size: 17 }); live.push(() => { b.disabled = !usable(app, id); }); return b; }), h('div.top-space'), ['rulers', 'grid', 'guides'].map((id) => { const c = byId[id]; const b = iconBtn(c.icon, c.label, () => app.run(id), { key: c.key, size: 17 }); live.push(() => b.classList.toggle('on', !!c.checked(app))); return b; }));
    } else {
      const kids = []; if (t.colors > 0) { const s = swatch({ title: '색', value: app.colorOf(t.id), open: (b) => openColorPicker(b, { value: app.colorOf(t.id), fills: !!t.fills, title: '색', side: 'bottom', onChange: (c) => app.setColor(c, 1) }) }); live.push(() => s.set(app.colorOf(t.id))); kids.push(s.el); }
      if (t.colors > 1) { const s = swatch({ title: t.id === 'gradient' ? '끝 색' : t.id === 'pattern' ? '바탕 색' : '테두리 색', value: app.color2, open: (b) => openColorPicker(b, { value: app.color2, title: t.id === 'gradient' ? '끝 색' : t.id === 'pattern' ? '바탕 색' : '테두리 색', side: 'bottom', onChange: (c) => app.setColor(c, 2) }) }); live.push(() => s.set(app.color2)); kids.push(s.el); }
      for (const o of t.options) { const c = control(app, t, o); if (o.type !== 'button') live.push(() => c.set(app.opt(t.id, o.key))); kids.push(c.el); }
      clear(bar, h('div.tool-name', ic(t.icon, 18), h('b', t.name)), h('i.bar-line'), h('div.bar-options', kids), h('div.top-space'), h('button.icon-btn', { type: 'button', title: '선택 도구로 돌아가기 (Esc)', 'aria-label': '선택 도구로 돌아가기', onclick: () => app.setTool('select') }, ic('x', 17)));
    }
    sync();
  };
  const sync = () => live.forEach((f) => f()); app.on('tool', build); for (const k of ['colors', 'prefs']) app.on(k, sync); app.on('opt', (o) => { if (!bar.contains(document.activeElement) || o.key === 'zoom' || o.key === 'next') sync(); }); app.store.on('sel', sync); app.store.on('history', sync); app.on('fonts', build); build(); return bar;
}

// ── 빠른 버튼 ────────────────────────────────────────────────────────────────
export function createQuickBar(app) {
  const bar = h('div.quickbar', { role: 'toolbar', 'aria-label': '빠른 편집' }); bar.hidden = true; let key = '';
  const build = () => {
    const n = app.store.single; const list = app.store.selected; const now = `${app.store.sel.join()}|${n?.type}|${n?.asset ? 1 : 0}|${list.every((k) => k.locked)}`; if (now === key) return; key = now; if (!list.length) return; const locked = list.every((k) => k.locked);
    const more = iconBtn('ellipsis', '더 보기', (_e, b) => contextMenu(app, b), { size: 17 });
    if (locked) { clear(bar, btn('잠금 풀기', () => app.run('lock'), { icon: 'lock-open', small: true }), more); return; }
    clear(bar, n?.type === 'image' && n.asset && [iconBtn('crop', '자르기', () => app.setTool('crop'), { size: 17 }), iconBtn('x-bgremove', '배경 제거', () => removeBackground(app, n), { size: 17 }), iconBtn('image-up', '사진 바꾸기', () => app.pickPhotoFor(n.id), { size: 17 }), h('i.bar-line')], n?.type === 'image' && !n.asset && [btn('사진 넣기', () => app.pickPhotoFor(n.id), { icon: 'image-plus', small: true }), h('i.bar-line')], n?.type === 'text' && [btn('글 고치기', () => app.text.start(n.id, { all: true }), { icon: 'text-cursor-input', small: true }), h('i.bar-line')], list.length > 1 && [btn('그룹으로 묶기', () => app.run('group'), { icon: 'group', small: true }), h('i.bar-line')], n?.type === 'group' && [btn('그룹 풀기', () => app.run('ungroup'), { icon: 'ungroup', small: true }), h('i.bar-line')], iconBtn('copy-plus', '복제', () => app.run('duplicate'), { size: 17, key: 'Ctrl+D' }), iconBtn('lock', '잠그기', () => app.run('lock'), { size: 17, key: 'Ctrl+L' }), iconBtn('trash', '지우기', () => app.run('delete'), { size: 17, key: 'Del' }), more);
  };
  const place = () => {
    const r = app.tool === 'select' && !app.stage.busy && !app.stage.down && !app.text.active && !app.cells.active && app.selectionRect(); if (!r) { bar.hidden = true; return; } build(); bar.hidden = false; const w = bar.offsetWidth; const hh = bar.offsetHeight; const { w: W, h: H } = app.stage; let y = r.y - hh - 14; if (y < 6) y = r.y + r.h + 44; if (y + hh > H - 6) y = Math.max(6, Math.min(H - hh - 6, r.y + 10)); bar.style.transform = `translate(${Math.round(Math.max(6, Math.min(W - w - 6, r.x + r.w / 2 - w / 2)))}px, ${Math.round(y)}px)`;
  };
  app.stage.onDraw(place); app.store.on('doc', () => { key = key.split('|')[0] === app.store.sel.join() ? key : ''; }); return bar;
}

/** 우클릭 메뉴 */
export function contextMenu(app, anchor) {
  const s = app.store; const n = s.single; const has = s.sel.length > 0; const it = (id, l) => item(app, id, l);
  if (!has) { menu(anchor, [it('paste'), it('selectAll'), '-', s.page.photo && it('fromBackground'), it('pageAdd'), it('pageCopy'), it('pageClear'), '-', it('resize'), it('rulers'), it('grid'), it('zoomFit')]); return; }
  menu(anchor, [it('cut'), it('copy'), it('paste'), it('duplicate'), '-', n?.type === 'image' && n.asset && it('fillPage'), n?.type === 'image' && n.asset && it('toBackground'), n?.type === 'image' && n.asset && { label: '배경 제거', icon: 'x-bgremove', run: () => removeBackground(app, n) }, n?.type === 'image' && { label: n.asset ? '사진 바꾸기' : '사진 넣기', icon: 'image-up', run: () => app.pickPhotoFor(n.id) }, n?.type === 'image' && '-', it('copyStyle'), it('pasteStyle'), it('copyImage'), '-', { label: '순서', icon: 'layers', items: [it('front'), it('forward'), it('backward'), it('back')] }, { label: '맞춤', icon: 'align-center-vertical', items: [it('alignLeft'), it('alignCenter'), it('alignRight'), '-', it('alignTop'), it('alignMiddle'), it('alignBottom')] }, s.sel.length > 1 && it('group'), n?.type === 'group' && it('ungroup'), '-', it('lock', s.selected.every((k) => k.locked) ? '잠금 풀기' : '잠그기'), it('hide'), it('delete')]);
}
