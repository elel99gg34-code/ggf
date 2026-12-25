// 시작 화면: 새로 만들기(크기), 템플릿, 최근 작업
import { SIZES } from '../data/sizes.js';
import { TEMPLATES, TEMPLATE_CATS } from '../data/templates.js';
import { btn, iconBtn } from './controls.js';
import { clear, dialog, h, lazy, menu } from './dom.js';
import { ic, logo } from './icons.js';
import { sizeFields } from './dialogs.js';
import { chips } from './left/parts.js';
import { openTemplate, templateCard } from './left/templates.js';

const when = (t) => { const d = Date.now() - t; const m = Math.round(d / 60000); if (m < 1) return '방금'; if (m < 60) return `${m}분 전`; if (m < 60 * 24) return `${Math.round(m / 60)}시간 전`; if (m < 60 * 24 * 7) return `${Math.round(m / 1440)}일 전`; return new Date(t).toLocaleDateString('ko-KR'); };
const mm = (s, v) => Math.round((v * 25.4) / s.dpi);
export function createStart(app) {
  const root = h('div.start', { role: 'dialog', 'aria-label': '시작 화면' }); const recent = h('div.recent-grid'); const recentBox = h('section', h('h2', '최근 작업'), recent); const body = h('div.start-body'); let cat = '전체'; const see = lazy(body); const grid = h('div.start-templates'); let urls = [];
  const close = () => { root.hidden = true; app.stage.zoomFit(); app.stage.over.focus({ preventScroll: true }); };
  const create = async (size) => { await app.create({ width: size.width, height: size.height, dpi: size.dpi, title: size.title }); close(); };
  const custom = async () => { let size = { width: 1080, height: 1080 }; const f = sizeFields(size, (v) => { size = v; }); if ((await dialog({ title: '크기를 정해서 만들기', body: h('div.stack', f.el, h('p.note', 'mm로 정하면 인쇄용(300dpi)으로 만들어요.')), actions: [{ label: '취소', value: null }, { label: '만들기', value: 'go', main: true }] })) === 'go') create(size); };
  const box = (s) => { const k = 54 / Math.max(s.w, s.h); return h('button.size-card', { type: 'button', onclick: () => create({ width: s.w, height: s.h, dpi: s.dpi }) }, h('span.size-pic', h('i', { style: { width: `${Math.max(12, s.w * k)}px`, height: `${Math.max(12, s.h * k)}px` } })), h('b', s.name), h('span', s.dpi ? `${mm(s, s.w)} × ${mm(s, s.h)}mm` : `${s.w} × ${s.h}`)); };
  const templates = () => clear(grid, TEMPLATES.filter((t) => cat === '전체' || t.cat === cat).map((t) => templateCard(app, t, see, async (tp) => { await openTemplate(app, tp); close(); })));
  const drafts = async () => {
    const list = await app.storage.drafts.list().catch(() => []); urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; recentBox.hidden = !list.length;
    clear(recent, list.slice(0, 60).map((d) => {
      const url = d.thumb ? URL.createObjectURL(d.thumb) : ''; if (url) urls.push(url); const open = async () => { if (d.id === app.store.doc.id || await app.openDraft(d.id)) close(); };
      const more = iconBtn('ellipsis', `${d.title} 메뉴`, (e, b) => { e.stopPropagation(); menu(b, [{ label: '열기', icon: 'folder-open', run: open }, { label: '이름 바꾸기', icon: 'text-cursor-input', run: () => rename(d) }, '-', { label: '지우기', icon: 'trash', danger: true, run: () => remove(d) }]); }, { size: 16, className: 'recent-more' });
      return h('div.recent', { role: 'button', tabIndex: 0, 'aria-label': `${d.title} 열기`, onclick: (e) => { if (!e.target.closest('.recent-more')) open(); }, onkeydown: (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open(); } }, h('div.recent-pic', url && h('img', { src: url, alt: '', draggable: false })), h('div.recent-meta', h('b', d.title), h('span', `${when(d.updated)}${d.pages > 1 ? `, ${d.pages}페이지` : ''}`)), more);
    }));
  };
  const rename = async (d) => { const input = h('input.text-input', { type: 'text', value: d.title, maxLength: 80, 'aria-label': '이름', autofocus: true }); const v = await dialog({ title: '이름 바꾸기', body: input, onOpen: (_d, end) => { input.select(); input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); end('go'); } }); }, actions: [{ label: '취소', value: null }, { label: '바꾸기', value: 'go', main: true }] }); const t = input.value.trim(); if (v !== 'go' || !t) return; if (d.id === app.store.doc.id) { app.setTitle(t); await app.saveDraft(true); } else await app.storage.drafts.rename(d.id, t); drafts(); };
  const remove = async (d) => { if (!(await app.confirm('이 작업을 지울까요?', `‘${d.title}’을(를) 최근 작업에서 지워요. 따로 저장한 .ggf 파일은 그대로 있어요.`, '지우기', { danger: true }))) return; await app.storage.drafts.remove(d.id); if (d.id === app.store.doc.id) app.savedDraft = app.store.doc; drafts(); };
  const back = iconBtn('x', '닫기 (Esc)', close, { size: 20, className: 'start-close' });
  clear(body, h('section.start-new', h('h2', '무엇을 만들까요?'), h('div.size-cards', h('button.size-card.custom', { type: 'button', onclick: custom }, h('span.size-pic', ic('scaling', 24)), h('b', '직접 정하기'), h('span', 'px 또는 mm')), SIZES.map(box))), recentBox, h('section', h('div.start-head', h('h2', `템플릿 ${TEMPLATES.length}종으로 시작`), chips(['전체', ...TEMPLATE_CATS], cat, (v) => { cat = v; templates(); }).el), grid)); templates();
  clear(root, h('header.start-top', logo(34), h('h1', 'GGF 스튜디오'), h('div.top-space'), btn('파일 열기', async () => { if (await app.openFile()) close(); }, { icon: 'folder-open' }), back, h('div.window-space')), body);
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !back.hidden) { e.stopPropagation(); close(); } }); app.on('open', () => { if (!root.hidden && !app.opening) root.hidden = true; });
  return { el: root, close, open(mode, first = false) { app.text.stop(); app.cells.stop(); back.hidden = first; root.hidden = false; body.scrollTop = 0; if (!first) app.saveDraft().then(drafts); else drafts(); (mode === 'new' ? body.querySelector('.size-card') : root.querySelector('button'))?.focus({ preventScroll: true }); } };
}
