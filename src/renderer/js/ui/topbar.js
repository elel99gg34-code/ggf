// 맨 위 막대: 로고, 메뉴, 실행취소, 제목, 크기, 미리보기, 내보내기
import { item } from './commands.js';
import { btn, iconBtn } from './controls.js';
import { closePopovers, h, menu } from './dom.js';
import { logo } from './icons.js';

const MENUS = {
  파일: ['home', '-', 'new', 'open', 'import', '-', 'save', 'saveAs', '-', 'export', 'copyImage', 'print', '-', 'present'],
  편집: ['undo', 'redo', '-', 'cut', 'copy', 'paste', 'duplicate', 'delete', '-', 'copyStyle', 'pasteStyle', '-', 'selectAll'],
  정돈: ['group', 'ungroup', '-', 'front', 'forward', 'backward', 'back', '-', 'alignLeft', 'alignCenter', 'alignRight', 'alignTop', 'alignMiddle', 'alignBottom', '-', 'spaceX', 'spaceY', '-', 'flipX', 'flipY', 'rotateRight', 'rotateLeft', '-', 'lock', 'hide', 'fillPage', 'toBackground', 'fromBackground'],
  페이지: ['pageAdd', 'pageCopy', 'pageDelete', 'pageClear', '-', 'pagePrev', 'pageNext', '-', 'resize'],
  보기: ['zoomIn', 'zoomOut', 'zoomFit', 'zoom100', 'zoomSel', '-', 'rulers', 'grid', 'guides', 'clearGuides', '-', 'panels', 'theme'],
  도움말: ['palette', 'shortcuts', '-', 'about'],
};
export function createTopbar(app) {
  let open = null; const names = Object.keys(MENUS);
  const show = (b, name) => { open = name; menu(b, MENUS[name].map((id) => (id === '-' ? '-' : item(app, id))), { gap: 4, onClose: () => { if (open === name) open = null; } }); };
  const bar = h('nav.menubar', { 'aria-label': '메뉴' }, names.map((name) => { const b = h('button', { type: 'button', onclick: () => { if (open !== name) show(b, name); } }, name); b.addEventListener('pointerenter', () => { if (open && open !== name) { closePopovers(); show(b, name); } }); return b; }));
  bar.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const bs = [...bar.children]; const i = bs.indexOf(document.activeElement); if (i >= 0) { e.preventDefault(); bs.at((i + d) % bs.length).focus(); } });
  const undo = iconBtn('undo-2', '실행 취소', () => app.run('undo'), { key: 'Ctrl+Z' }); const redo = iconBtn('redo-2', '다시 실행', () => app.run('redo'), { key: 'Ctrl+Shift+Z' });
  const title = h('input.title-input', { type: 'text', 'aria-label': '디자인 이름', spellcheck: false, maxLength: 80 }); const fit = () => { title.style.width = `${Math.min(280, Math.max(90, [...title.value].reduce((w, c) => w + (c.charCodeAt(0) > 255 ? 13.2 : 7.6), 22)))}px`; }; title.addEventListener('input', fit); title.addEventListener('focus', () => title.select()); title.addEventListener('change', () => app.setTitle(title.value)); title.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing) title.blur(); if (e.key === 'Escape') { title.value = app.title; title.blur(); } });
  const state = h('span.save-state', { role: 'status' }); const size = h('button.size-btn', { type: 'button', title: '작업 크기 바꾸기', onclick: () => app.run('resize') });
  const refresh = () => { undo.disabled = !app.store.past.length; redo.disabled = !app.store.future.length; const u = app.store.past.at(-1)?.label; undo.title = `실행 취소${u ? `: ${u}` : ''} (Ctrl+Z)`; const r = app.store.future.at(-1)?.label; redo.title = `다시 실행${r ? `: ${r}` : ''} (Ctrl+Shift+Z)`; };
  const meta = () => { if (document.activeElement !== title) { title.value = app.title; fit(); } const { width: w, height: hh, dpi } = app.store.doc; const mm = (v) => Math.round((v * 25.4) / dpi); size.textContent = dpi ? `${mm(w)} × ${mm(hh)}mm` : `${w} × ${hh}`; app.platform.setTitle(`${app.title} - GGF 스튜디오`); };
  app.store.on('history', refresh); app.store.on('doc', meta); app.on('title', meta); app.on('open', () => { meta(); state.textContent = ''; }); app.on('saving', (s) => { state.textContent = { busy: '저장하는 중', done: '자동 저장됨', fail: '자동 저장 실패' }[s]; state.classList.toggle('bad', s === 'fail'); }); refresh(); meta();
  return h('header.topbar', h('button.logo-btn', { type: 'button', title: '시작 화면', 'aria-label': '시작 화면', onclick: () => app.run('home') }, logo(26)), bar, h('div.top-group', undo, redo), h('div.top-title', title, size, state), h('div.top-space'), h('div.top-group.end', iconBtn('search', '명령 찾기', () => app.run('palette'), { key: 'Ctrl+K' }), btn('미리보기', () => app.run('present'), { icon: 'play' }), btn('내보내기', () => app.run('export'), { icon: 'download', main: true, title: '내보내기 (Ctrl+E)' })), h('div.window-space'));
}
