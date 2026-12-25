// 명령 목록.  메뉴·단축키·우클릭·명령 찾기가 모두 이 목록을 쓴다.
import * as act from '../editor/actions.js';
import { TOOL_KEYS, TOOLS } from '../editor/tools/index.js';
import { isTyping } from '../editor/stage.js';
import { newPage } from '../core/doc.js';
import { toast } from './dom.js';
import { copy, cut, paste } from './clipboard.js';

const some = (a) => a.store.sel.length > 0; const free = (a) => a.store.selected.some((n) => !n.locked); const many = (a) => a.store.sel.length > 1; const isText = (a) => a.store.selected.some((n) => n.type === 'text'); const isPhoto = (a) => a.store.single?.type === 'image' && !!a.store.single.asset;
const flip = (key) => (a) => { const n = a.text.active ? { ...a.store.single, ...a.text.current() } : a.store.selected.find((k) => k.type === 'text'); a.styleText({ [key]: !n?.[key] }, '글자 서식'); };
const C = (id, group, label, key, run, o = {}) => ({ id, group, label, key, run, ...o });

export const COMMANDS = [
  C('home', '파일', '시작 화면', '', (a) => a.ui.start.open(), { icon: 'house' }),
  C('new', '파일', '새 디자인', 'Ctrl+N', (a) => a.ui.start.open('new'), { icon: 'file-plus' }),
  C('open', '파일', '열기', 'Ctrl+O', (a) => a.openFile(), { icon: 'folder-open' }),
  C('save', '파일', '저장', 'Ctrl+S', (a) => a.save(), { icon: 'save' }),
  C('saveAs', '파일', '다른 이름으로 저장', 'Ctrl+Shift+S', (a) => a.save(true), { icon: 'save-all' }),
  C('import', '파일', '사진 올리기', 'Ctrl+Shift+O', async (a) => { const f = await a.platform.pickFiles('image', true); if (f.length) a.importFiles(f); }, { icon: 'image-plus' }),
  C('export', '파일', '내보내기', 'Ctrl+E', (a) => a.ui.exportDialog(), { icon: 'download' }),
  C('copyImage', '파일', '그림으로 복사', 'Ctrl+Shift+C', (a) => a.ui.copyAsImage(), { icon: 'clipboard' }),
  C('print', '파일', '인쇄', 'Ctrl+P', (a) => a.ui.print(), { icon: 'printer' }),
  C('present', '파일', '미리보기', 'F5', (a) => a.ui.present(), { icon: 'play' }),

  C('undo', '편집', '실행 취소', 'Ctrl+Z', (a) => { const l = a.store.undo(); if (l) a.emit('undone', l); }, { icon: 'undo-2', when: (a) => a.store.past.length > 0 }),
  C('redo', '편집', '다시 실행', 'Ctrl+Shift+Z', (a) => a.store.redo(), { icon: 'redo-2', when: (a) => a.store.future.length > 0, alt: 'Ctrl+Y' }),
  C('cut', '편집', '잘라내기', 'Ctrl+X', cut, { icon: 'scissors', when: free, native: true }),
  C('copy', '편집', '복사', 'Ctrl+C', copy, { icon: 'copy', when: some, native: true }),
  C('paste', '편집', '붙여넣기', 'Ctrl+V', paste, { icon: 'clipboard-paste', native: true }),
  C('duplicate', '편집', '복제', 'Ctrl+D', (a) => act.duplicate(a.store, 24 * a.unit, 24 * a.unit), { icon: 'copy-plus', when: some }),
  C('delete', '편집', '지우기', 'Delete', (a) => act.remove(a.store), { icon: 'trash', when: free, alt: 'Backspace', danger: true }),
  C('selectAll', '편집', '모두 선택', 'Ctrl+A', (a) => act.selectAll(a.store), { icon: 'box-select' }),
  C('copyStyle', '편집', '서식 복사', 'Ctrl+Alt+C', (a) => { a.styleClip = act.copyStyle(a.store.selected[0]); toast('서식을 복사했어요'); }, { icon: 'paint-roller', when: some }),
  C('pasteStyle', '편집', '서식 붙여넣기', 'Ctrl+Alt+V', (a) => act.pasteStyle(a.store, a.styleClip), { icon: 'paintbrush', when: (a) => some(a) && !!a.styleClip }),

  C('group', '정돈', '그룹으로 묶기', 'Ctrl+G', (a) => act.group(a.store), { icon: 'group', when: many }),
  C('ungroup', '정돈', '그룹 풀기', 'Ctrl+Shift+G', (a) => act.ungroup(a.store), { icon: 'ungroup', when: (a) => a.store.selected.some((n) => n.type === 'group') }),
  C('front', '정돈', '맨 앞으로', 'Ctrl+Shift+]', (a) => act.order(a.store, 'front'), { icon: 'bring-to-front', when: some }),
  C('forward', '정돈', '앞으로', 'Ctrl+]', (a) => act.order(a.store, 'up'), { icon: 'arrow-up', when: some }),
  C('backward', '정돈', '뒤로', 'Ctrl+[', (a) => act.order(a.store, 'down'), { icon: 'arrow-down', when: some }),
  C('back', '정돈', '맨 뒤로', 'Ctrl+Shift+[', (a) => act.order(a.store, 'back'), { icon: 'send-to-back', when: some }),
  C('alignLeft', '정돈', '왼쪽 맞춤', 'Alt+A', (a) => act.align(a.store, 'left'), { icon: 'align-start-vertical', when: free }),
  C('alignCenter', '정돈', '가로 가운데 맞춤', 'Alt+H', (a) => act.align(a.store, 'center'), { icon: 'align-center-vertical', when: free }),
  C('alignRight', '정돈', '오른쪽 맞춤', 'Alt+D', (a) => act.align(a.store, 'right'), { icon: 'align-end-vertical', when: free }),
  C('alignTop', '정돈', '위쪽 맞춤', 'Alt+W', (a) => act.align(a.store, 'top'), { icon: 'align-start-horizontal', when: free }),
  C('alignMiddle', '정돈', '세로 가운데 맞춤', 'Alt+V', (a) => act.align(a.store, 'middle'), { icon: 'align-center-horizontal', when: free }),
  C('alignBottom', '정돈', '아래쪽 맞춤', 'Alt+S', (a) => act.align(a.store, 'bottom'), { icon: 'align-end-horizontal', when: free }),
  C('spaceX', '정돈', '가로 간격 고르게', 'Alt+Shift+H', (a) => act.distribute(a.store, 'x'), { icon: 'align-horizontal-space-around', when: (a) => a.store.sel.length > 2 }),
  C('spaceY', '정돈', '세로 간격 고르게', 'Alt+Shift+V', (a) => act.distribute(a.store, 'y'), { icon: 'align-vertical-space-around', when: (a) => a.store.sel.length > 2 }),
  C('flipX', '정돈', '좌우 뒤집기', 'Shift+H', (a) => act.flip(a.store, 'x'), { icon: 'flip-horizontal-2', when: free }),
  C('flipY', '정돈', '위아래 뒤집기', 'Shift+V', (a) => act.flip(a.store, 'y'), { icon: 'flip-vertical-2', when: free }),
  C('rotateRight', '정돈', '오른쪽으로 90도 회전', 'Ctrl+.', (a) => act.rotate(a.store, 90), { icon: 'rotate-cw', when: free }),
  C('rotateLeft', '정돈', '왼쪽으로 90도 회전', 'Ctrl+,', (a) => act.rotate(a.store, -90), { icon: 'rotate-ccw', when: free }),
  C('lock', '정돈', '잠그기 / 풀기', 'Ctrl+L', (a) => act.setLock(a.store), { icon: 'lock', when: some }),
  C('hide', '정돈', '숨기기', 'Ctrl+H', (a) => { act.setHidden(a.store, a.store.sel, true); a.store.select([]); }, { icon: 'eye-off', when: some }),
  C('fillPage', '정돈', '화면에 꽉 채우기', 'Ctrl+Shift+F', (a) => act.fillPage(a.store), { icon: 'maximize', when: (a) => !!a.store.single && free(a) }),
  C('toBackground', '정돈', '배경으로 넣기', 'Ctrl+Shift+B', (a) => act.toBackground(a.store), { icon: 'wallpaper', when: isPhoto }),
  C('fromBackground', '정돈', '배경 사진 떼어 내기', '', (a) => act.fromBackground(a.store), { icon: 'image-minus', when: (a) => !!a.store.page.photo }),

  C('bold', '글자', '굵게', 'Ctrl+B', (a) => { const n = a.text.active ? a.text.current() : a.store.selected.find((k) => k.type === 'text'); a.styleText({ weight: (n?.weight || 400) >= 600 ? 400 : 700 }); }, { icon: 'bold', when: isText, typing: true }),
  C('italic', '글자', '기울임', 'Ctrl+I', flip('italic'), { icon: 'italic', when: isText, typing: true }),
  C('underline', '글자', '밑줄', 'Ctrl+U', flip('underline'), { icon: 'underline', when: isText, typing: true }),
  C('strike', '글자', '취소선', 'Ctrl+Shift+X', flip('strike'), { icon: 'strikethrough', when: isText, typing: true }),
  C('bigger', '글자', '글자 크게', 'Ctrl+Shift+.', (a) => a.ui.scaleText(1.08), { icon: 'a-arrow-up', when: isText, typing: true }),
  C('smaller', '글자', '글자 작게', 'Ctrl+Shift+,', (a) => a.ui.scaleText(1 / 1.08), { icon: 'a-arrow-down', when: isText, typing: true }),

  C('pageAdd', '페이지', '페이지 추가', 'Ctrl+Enter', (a) => act.addPage(a.store), { icon: 'plus' }),
  C('pageCopy', '페이지', '페이지 복제', 'Ctrl+Shift+D', (a) => act.duplicatePage(a.store), { icon: 'copy-plus' }),
  C('pageDelete', '페이지', '페이지 지우기', '', (a) => { act.removePage(a.store); toast('페이지를 지웠어요', { action: '되돌리기', run: () => a.run('undo') }); }, { icon: 'trash' }),
  C('pagePrev', '페이지', '이전 페이지', 'PageUp', (a) => a.store.goto(a.store.index - 1), { icon: 'chevron-left', when: (a) => a.store.index > 0 }),
  C('pageNext', '페이지', '다음 페이지', 'PageDown', (a) => a.store.goto(a.store.index + 1), { icon: 'chevron-right', when: (a) => a.store.index < a.store.doc.pages.length - 1 }),
  C('pageClear', '페이지', '페이지 비우기', '', (a) => { a.store.commit(a.store.withPage((p) => ({ ...newPage(), id: p.id })), '페이지 비우기', { sel: [], scope: [] }); }, { icon: 'eraser' }),
  C('resize', '페이지', '크기 바꾸기', 'Ctrl+Alt+R', (a) => a.ui.resizeDialog(), { icon: 'scaling' }),

  C('zoomIn', '보기', '확대', 'Ctrl+=', (a) => a.stage.zoomAt(1.25), { icon: 'zoom-in', alt: 'Ctrl++' }),
  C('zoomOut', '보기', '축소', 'Ctrl+-', (a) => a.stage.zoomAt(0.8), { icon: 'zoom-out' }),
  C('zoomFit', '보기', '화면에 맞추기', 'Ctrl+0', (a) => a.stage.zoomFit(), { icon: 'fullscreen' }),
  C('zoom100', '보기', '실제 크기', 'Ctrl+1', (a) => a.stage.zoomTo(1), { icon: 'square' }),
  C('zoomSel', '보기', '고른 요소로 확대', 'Ctrl+2', (a) => { const r = a.selectionRect(); if (r) { const [x, y] = a.stage.toPage(r.x, r.y); a.stage.zoomRect({ x: x - 20 * a.unit, y: y - 20 * a.unit, w: r.w / a.stage.view.z + 40 * a.unit, h: r.h / a.stage.view.z + 40 * a.unit }); } }, { icon: 'scan-search', when: some }),
  C('rulers', '보기', '눈금자', 'Ctrl+R', (a) => { a.setPref('rulers', !a.prefs.rulers); if (a.stage.fit) a.stage.zoomFit(); }, { icon: 'ruler', checked: (a) => a.prefs.rulers }),
  C('grid', '보기', '격자', "Ctrl+'", (a) => a.setPref('grid', !a.prefs.grid), { icon: 'grid-3x3', checked: (a) => a.prefs.grid }),
  C('guides', '보기', '안내선 보이기', 'Ctrl+;', (a) => a.setPref('hideGuides', !a.prefs.hideGuides), { icon: 'separator-vertical', checked: (a) => !a.prefs.hideGuides }),
  C('clearGuides', '보기', '안내선 모두 지우기', '', (a) => a.store.patchPage({ guides: { v: [], h: [] } }, '안내선 지우기'), { icon: 'x', when: (a) => { const g = a.store.page.guides; return !!g && g.v.length + g.h.length > 0; } }),
  C('panels', '보기', '패널 숨기기 / 보이기', 'Ctrl+\\', (a) => { const on = a.prefs.leftOpen || a.prefs.rightOpen; a.setPref('leftOpen', !on); a.setPref('rightOpen', !on); }, { icon: 'panel-left' }),
  C('theme', '보기', '밝은 화면 / 어두운 화면', '', (a) => a.setTheme(a.prefs.theme === 'dark' ? 'light' : 'dark'), { icon: 'sun-moon' }),
  ...[['templates', '템플릿 고르기', 'layout-template'], ['text', '텍스트 디자인 고르기', 'type'], ['elements', '요소·스티커 고르기', 'shapes'], ['uploads', '업로드한 사진 보기', 'cloud-upload'], ['background', '배경 고르기', 'wallpaper'], ['tools', '도구 60가지 보기', 'layout-grid']].map(([id, name, icon]) => C(`open-${id}`, '왼쪽 패널', name, '', (a) => a.openLeft(id), { icon })),
  C('palette', '도움말', '명령 찾기', 'Ctrl+K', (a) => a.ui.palette(), { icon: 'search', alt: 'Ctrl+/' }),
  C('shortcuts', '도움말', '단축키 보기', 'F1', (a) => a.ui.shortcuts(), { icon: 'keyboard', alt: 'Shift+/' }),
  C('about', '도움말', '프로그램 정보', '', (a) => a.ui.about(), { icon: 'info' }),
];
export const byId = Object.fromEntries(COMMANDS.map((c) => [c.id, c]));
export const usable = (app, id) => !byId[id].when || byId[id].when(app);
export function run(app, id) { const c = byId[id]; if (!c || !usable(app, id)) return false; if (app.text.active && !c.typing) app.text.stop(); c.run(app); return true; }
/** 메뉴 한 줄로 바꾼다 */
export function item(app, id, label) { const c = byId[id]; return { label: label || c.label, key: keyLabel(c.key), icon: c.icon, disabled: !usable(app, id), checked: c.checked?.(app), danger: c.danger, run: () => app.run(id) }; }
export const keyLabel = (k) => (k || '').replace('Delete', 'Del').replace('PageUp', 'PgUp').replace('PageDown', 'PgDn');

// ── 단축키 ──
const combo = (e) => { const k = e.code.startsWith('Key') ? e.code.slice(3) : e.code.startsWith('Digit') ? e.code.slice(5) : { BracketLeft: '[', BracketRight: ']', Comma: ',', Period: '.', Minus: '-', Equal: '=', Quote: "'", Semicolon: ';', Backslash: '\\', Slash: '/', NumpadAdd: '+', NumpadSubtract: '-', Numpad0: '0', Numpad1: '1' }[e.code] || e.key; return `${e.ctrlKey || e.metaKey ? 'Ctrl+' : ''}${e.altKey ? 'Alt+' : ''}${e.shiftKey ? 'Shift+' : ''}${k}`; };
const KEYS = new Map(); for (const c of COMMANDS) for (const k of [c.key, c.alt]) if (k) KEYS.set(k, c);
export function bindKeys(app) {
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || document.querySelector('dialog[open], .present, .start:not([hidden])')) return;
    if (e.isComposing || e.keyCode === 229) return;
    const k = combo(e); const c = KEYS.get(k);
    if (isTyping(e.target)) { if (c && /^(Ctrl\+[SPOEN]|Ctrl\+Shift\+S|F\d)$/.test(k)) { e.preventDefault(); e.target.blur?.(); app.run(c.id); } return; }
    if (c?.native) return; // 복사·붙여넣기는 브라우저의 copy/paste 이벤트로 받는다
    const tool = app.tools[app.tool]; if (!c && tool.key?.(e)) { e.preventDefault(); app.stage.invalidate('over'); return; }
    if (c) { e.preventDefault(); if (!e.repeat || ['undo', 'redo', 'zoomIn', 'zoomOut', 'forward', 'backward', 'pagePrev', 'pageNext', 'duplicate', 'bigger', 'smaller'].includes(c.id)) app.run(c.id); return; }
    const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (arrow && app.store.sel.length) { e.preventDefault(); const s = e.shiftKey ? 10 : e.altKey ? 0.2 : 1; act.nudge(app.store, arrow[0] * s, arrow[1] * s); return; }
    if (e.key === 'Tab' && document.activeElement === app.stage.over) { e.preventDefault(); const l = app.store.siblings.filter((n) => !n.hidden && !n.locked); if (l.length) { const i = l.findIndex((n) => n.id === app.store.sel[0]); app.store.select([l.at((i + (e.shiftKey ? -1 : 1)) % l.length).id]); } return; }
    if (e.key === 'Escape') { if (app.tool !== 'select') { app.setTool('select'); e.preventDefault(); } return; }
    if (e.key === 'Enter' && app.store.single?.type === 'text' && app.tool === 'select') { e.preventDefault(); app.text.start(app.store.single.id, { all: true }); return; }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) { const id = TOOL_KEYS[k]; if (id) { e.preventDefault(); app.setTool(id); } }
  });
  app.text.onShortcut = (e) => { const c = KEYS.get(combo(e)); if (c && (c.typing || ['save', 'saveAs', 'export', 'zoomIn', 'zoomOut', 'zoomFit', 'palette'].includes(c.id))) { e.preventDefault(); app.run(c.id); } };
}
/** 명령 찾기에 보여 줄 도구 */
export const toolCommands = (app) => TOOLS.map((t) => ({ id: `tool-${t.id}`, group: '도구', label: t.name, key: t.key, icon: t.icon, run: () => app.setTool(t.id) }));
