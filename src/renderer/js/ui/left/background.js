// 배경 탭: 색, 그라디언트, 무늬, 질감, 사진
import { BG_COLORS, BG_GRADIENTS, BG_PATTERNS, BG_TEXTURES } from '../../data/backgrounds.js';
import { toCss } from '../../core/fill.js';
import { getAsset, load } from '../../core/assets.js';
import { btn, slider, swatch } from '../controls.js';
import { openColorPicker } from '../colorpicker.js';
import { clear, h } from '../dom.js';
import { head } from './parts.js';

export function backgroundPanel(app) {
  const { store } = app; const scaled = (f) => (f.k ? { ...f, k: f.k * app.unit } : f); const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const set = (bg) => { if (store.page.photo) store.commit(store.withPage((p) => ({ ...p, bg, photo: undefined })), '배경 바꾸기'); else store.patchPage({ bg }, '배경 바꾸기'); }; const all = [];
  const tile = (f, cls) => { const b = h('button.bg-tile', { type: 'button', class: cls, style: { background: toCss(f) }, title: typeof f === 'string' ? f : '배경 바꾸기', 'aria-label': typeof f === 'string' ? `배경 ${f}` : '배경 바꾸기', onclick: () => set(scaled(f)) }); all.push([b, f]); return b; };
  const own = swatch({ title: '배경색', value: store.page.bg, open: (b) => openColorPicker(b, { value: store.page.bg, fills: true, none: true, title: '배경색', side: 'right', onChange: (c) => { if (store.page.photo) set(c); else store.patchPage({ bg: c }, '배경 바꾸기', { merge: 'bg' }); } }) }); const photo = h('div.bg-photo');
  const setPhoto = async (a) => { store.patchPage({ photo: { asset: a.id, crop: { cx: 0.5, cy: 0.5, z: 1 }, adj: {}, opacity: 1 } }, '배경 사진'); };
  const pick = async () => { const [f] = await app.platform.pickFiles('image'); if (f) app.busy('사진 가져오는 중', async () => { const [a] = await app.readImages([f]); if (a) await setPhoto(a); }); };
  const op = slider({ label: '진하기', min: 5, max: 100, value: 100, unit: '%', onStart: () => store.begin('배경 사진 진하기'), onEnd: () => store.end(), onChange: (v) => store.patchPage({ photo: { ...store.page.photo, opacity: v / 100 } }, '배경 사진 진하기', { merge: 'bgop' }) }); let shown = '';
  const sync = async () => {
    own.set(store.page.bg); const { photo: p } = store.page; for (const [b, f] of all) b.classList.toggle('on', !p && same(scaled(f), store.page.bg)); const key = p ? p.asset : 'none'; if (p) op.set(Math.round((p.opacity ?? 1) * 100)); if (key === shown) return; shown = key;
    if (!p) { clear(photo, btn('배경에 사진 넣기', pick, { icon: 'image-plus', wide: true })); return; } const c = h('canvas', { width: 520, height: 260 }); clear(photo, h('div.bg-shot', c), op.el, h('div.row', btn('사진 바꾸기', pick, { icon: 'image-up' }), btn('떼어 내기', () => app.run('fromBackground'), { icon: 'image-minus' }), btn('지우기', () => store.patchPage({ photo: undefined }, '배경 사진 지우기'), { icon: 'trash' }))); const a = getAsset(p.asset); if (a) { await load(a).catch(() => {}); if (a.src) { const s = Math.max(520 / a.w, 260 / a.h); c.getContext('2d').drawImage(a.src, (520 - a.w * s) / 2, (260 - a.h * s) / 2, a.w * s, a.h * s); } }
  };
  store.on('doc', sync); store.on('page', sync);
  const body = h('div.panel-body', h('div.bg-now', own.el, h('span', '직접 고르기'), btn('모든 페이지에', () => { const { bg, photo: p } = store.page; store.commit({ ...store.doc, pages: store.doc.pages.map((q) => ({ ...q, bg, photo: p })) }, '모든 페이지 배경'); app.toast('모든 페이지에 이 배경을 넣었어요'); }, { small: true, title: '지금 배경을 모든 페이지에 넣기' })), photo, h('h3.panel-sub', '색'), h('div.bg-grid.small', BG_COLORS.map((c) => tile(c, 'color'))), h('h3.panel-sub', '그라디언트'), h('div.bg-grid', BG_GRADIENTS.map((f) => tile(f))), h('h3.panel-sub', '무늬'), h('div.bg-grid'), h('h3.panel-sub', '질감'), h('div.bg-grid'));
  const later = (i, list) => { const box = body.querySelectorAll('.bg-grid')[i]; const step = () => { const part = list.splice(0, 4); box.append(...part.map((f) => tile(f))); if (list.length) setTimeout(step, 0); else sync(); }; step(); }; setTimeout(() => { later(2, BG_PATTERNS.slice()); later(3, BG_TEXTURES.slice()); }, 30); sync();
  return { el: h('div.panel', head('배경'), body) };
}
