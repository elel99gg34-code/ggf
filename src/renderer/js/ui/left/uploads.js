// 업로드 탭: 내 사진과 내 글꼴
import { FONTS } from '../../core/fonts.js';
import { getAsset } from '../../core/assets.js';
import { btn, iconBtn } from '../controls.js';
import { clear, h } from '../dom.js';
import { ic } from '../icons.js';
import { insertable } from '../dragin.js';
import { empty, head } from './parts.js';

/** 끌어다 놓은 자리에 사진 틀이 있으면 그 틀을 채운다 */
export const frameUnder = (app, e) => { const n = app.stage.hit(e); return n?.type === 'image' && !n.locked && (!n.asset || n.mask || n.frame) ? n : null; };
export function uploadsPanel(app) {
  const grid = h('div.up-grid'); const fonts = h('div.up-fonts'); const body = h('div.panel-body', grid, fonts); const urls = new Map();
  const pick = async () => { const f = await app.platform.pickFiles('image', true); if (f.length) app.importFiles(f); };
  const place = async (u, at, into) => { if (!(await app.storage.uploads.load(u.id))) { app.toast('사진을 찾지 못했어요', { kind: 'bad' }); return; } app.placeImages([getAsset(u.id)], { at, into }); };
  const card = (u) => {
    if (!urls.has(u.id)) urls.set(u.id, URL.createObjectURL(u.thumb)); const img = h('img', { src: urls.get(u.id), alt: u.name, draggable: false }); const b = h('div.up-card', { tabIndex: 0, role: 'button', title: u.name, 'aria-label': `${u.name} 넣기`, style: { aspectRatio: `${u.w} / ${u.h}` } }, img, iconBtn('trash', `${u.name} 목록에서 지우기`, async (e) => { e.stopPropagation(); await app.storage.uploads.remove(u.id); app.emit('uploads'); }, { size: 14, className: 'up-del no-drag' }));
    insertable(app, b, { ghost: () => { const c = h('img', { src: urls.get(u.id), alt: '' }); c.style.width = '120px'; return c; }, click: () => { const n = app.store.single; place(u, null, n?.type === 'image' && !n.asset && !n.locked ? n.id : null); }, drop: (at, e, hover) => { const f = frameUnder(app, e); if (hover) return f?.id; place(u, at, f?.id); return true; } }); return b;
  };
  let turn = 0; const draw = async () => {
    const me = ++turn; const list = await app.storage.uploads.list().catch(() => []); if (me !== turn) return; const cols = [h('div'), h('div')]; const tall = [0, 0]; for (const u of list) { const i = tall[0] <= tall[1] ? 0 : 1; tall[i] += u.h / u.w; cols[i].append(card(u)); } clear(grid, cols); if (!list.length) clear(grid, empty('올린 사진이 여기에 모여요. 프로그램을 껐다 켜도 남아 있어요'));
    const mine = FONTS.filter((f) => f.user); clear(fonts, h('h3.panel-sub', '내 글꼴'), mine.map((f) => h('div.up-font', h('span', { style: { fontFamily: `"${f.family}"` } }, f.label), iconBtn('trash', `${f.label} 글꼴 지우기`, async () => { await app.storage.fonts.remove(f.family); FONTS.splice(FONTS.indexOf(f), 1); app.emit('fonts'); }, { size: 14 }))), btn('글꼴 파일 추가 (TTF, OTF, WOFF)', async () => { const f = await app.platform.pickFiles('font', true); if (f.length) app.addFonts(f); }, { icon: 'upload', wide: true }));
  };
  app.on('uploads', draw); app.on('fonts', draw); draw(); return { el: h('div.panel', head('업로드'), h('button.drop-zone', { type: 'button', onclick: pick }, ic('image-up', 26), h('b', '사진 올리기'), h('span', '여기를 누르거나 화면으로 끌어다 놓으세요. Ctrl+V로 붙여 넣어도 돼요')), body) };
}
