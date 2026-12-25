// 대화상자들: 내보내기, 크기 바꾸기, 명령 찾기, 단축키, 정보, 미리보기(발표)
import { SIZES } from '../data/sizes.js';
import { resizeDoc } from '../editor/actions.js';
import { TOOLS } from '../editor/tools/index.js';
import { canvasToBlob } from '../core/util.js';
import { TRANSITIONS, exportGif, exportImage, exportPdf, exportVideo, fitScale, paintTransition, printPages, renderNodes, renderToCanvas, videoType } from '../io/export.js';
import { exportSvg } from '../io/svg.js';
import { COMMANDS, keyLabel, toolCommands, usable } from './commands.js';
import { iconBtn, number, segmented, select, slider, toggle } from './controls.js';
import { clear, dialog, h, toast } from './dom.js';
import { ic, logo } from './icons.js';

const saved = (app, r) => { if (r) toast('저장했어요', r.path ? { action: '폴더 열기', run: () => app.platform.reveal(r.path) } : {}); };

// ── 내보내기 ─────────────────────────────────────────────────────────────────
const FORMATS = [['png', 'PNG', '투명 배경, 가장 또렷함'], ['jpg', 'JPG', '사진에 알맞고 용량이 작음'], ['webp', 'WebP', '웹에 올리기 좋음'], ['pdf', 'PDF', '인쇄와 문서용'], ['svg', 'SVG', '도형과 아이콘은 벡터로'], ['gif', 'GIF', '페이지가 넘어가는 그림'], ['video', videoType()?.startsWith('video/mp4') ? 'MP4' : '동영상', '페이지가 넘어가는 영상']];
export function exportDialog(app, { region = null } = {}) {
  const { store } = app; app.text.stop(); const { doc } = store; const many = doc.pages.length > 1 && !region; const o = { format: 'png', scale: 1, quality: 92, transparent: false, pages: many ? 'all' : 'this', seconds: 2, transition: 'fade', width: 800, loop: true, ...app.prefs.export }; if (region && !['png', 'jpg', 'webp'].includes(o.format)) o.format = 'png'; if (!many) o.pages = 'this';
  const W = region ? region.w : doc.width; const H = region ? region.h : doc.height; const opts = h('div.stack'); const note = h('p.note'); const view = h('div.export-view'); const cards = h('div.format-cards');
  const chosen = () => (o.pages === 'all' ? doc.pages : [store.page]); const draw = () => {
    clear(cards, FORMATS.filter(([f]) => !region || ['png', 'jpg', 'webp'].includes(f)).map(([f, name, tip]) => h('button', { type: 'button', class: o.format === f ? 'on' : '', 'aria-pressed': o.format === f, onclick: () => { o.format = f; draw(); } }, h('b', name), h('span', tip))));
    const f = o.format; const image = ['png', 'jpg', 'webp'].includes(f); const parts = [];
    if (many) parts.push(segmented({ label: '페이지', value: o.pages, values: [['all', `전체 ${doc.pages.length}페이지`], ['this', `지금 보는 ${store.index + 1}페이지`]], onChange: (v) => { o.pages = v; info(); } }).el);
    if (image || f === 'pdf') parts.push(segmented({ label: '크기', value: o.scale, values: [[0.5, '0.5배'], [1, '1배'], [2, '2배'], [3, '3배'], [4, '4배']], onChange: (v) => { o.scale = v; info(); } }).el);
    if (f === 'jpg' || f === 'webp') parts.push(slider({ label: '화질', min: 40, max: 100, value: o.quality, unit: '%', onChange: (v) => { o.quality = v; } }).el);
    if (f === 'png' || f === 'webp') parts.push(toggle({ label: '배경 투명하게', value: o.transparent, onChange: (v) => { o.transparent = v; preview(); } }).el);
    if (f === 'gif' || f === 'video') { parts.push(slider({ label: '한 페이지 시간', min: 0.5, max: 10, step: 0.5, value: o.seconds, unit: '초', onChange: (v) => { o.seconds = v; info(); } }).el, select({ label: '넘기는 효과', value: o.transition, values: Object.entries(TRANSITIONS), onChange: (v) => { o.transition = v; } }).el); }
    if (f === 'gif') parts.push(slider({ label: '가로 크기', min: 200, max: 1600, step: 20, value: Math.min(o.width, doc.width), unit: 'px', onChange: (v) => { o.width = v; info(); } }).el, toggle({ label: '계속 반복', value: o.loop, onChange: (v) => { o.loop = v; } }).el);
    clear(opts, parts); info(); preview();
  };
  const info = () => { const f = o.format; const s = f === 'pdf' ? o.scale : ['png', 'jpg', 'webp'].includes(f) ? fitScale(W, H, o.scale) : 1; const n = chosen().length; note.textContent = f === 'svg' ? '도형·선·아이콘은 벡터로, 글자와 사진은 그림으로 담겨요.' : f === 'gif' ? `${Math.min(o.width, doc.width)} × ${Math.round((Math.min(o.width, doc.width) * H) / W)}px, 약 ${Math.round(n * o.seconds)}초` : f === 'video' ? `약 ${Math.round(n * o.seconds)}초짜리 영상이에요. 만드는 데도 그만큼 걸려요.` : f === 'pdf' ? `${n}페이지${doc.dpi ? `, ${Math.round((W * 25.4) / doc.dpi)} × ${Math.round((H * 25.4) / doc.dpi)}mm` : ''}` : `${Math.round(W * s)} × ${Math.round(H * s)}px${n > 1 ? `, 파일 ${n}개` : ''}${s < o.scale ? ' (너무 커서 가능한 최대 크기로 줄였어요)' : ''}`; };
  let turn = 0; const preview = async () => { const me = ++turn; const c = await renderToCanvas(doc, store.page, { region, scale: Math.min(1, 520 / Math.max(W, H)), transparent: o.transparent && ['png', 'webp'].includes(o.format), backdrop: o.format === 'jpg' ? '#ffffff' : null }); if (me === turn) clear(view, c); }; draw();
  const go = () => app.busy('내보내는 중', async (step) => {
    app.prefs.export = { ...o, pages: undefined }; delete app.prefs.export.pages; app.writePrefs(); const name = app.platform.safeName(doc.title); const list = chosen(); const f = o.format; const base = { scale: o.scale, quality: o.quality / 100, onStep: step };
    if (f === 'pdf') return saved(app, await app.platform.saveFile(`${name}.pdf`, await exportPdf(doc, list, { ...base, scale: doc.dpi ? Math.min(1.5, o.scale) : Math.max(1, o.scale * 2) })));
    if (f === 'gif') return saved(app, await app.platform.saveFile(`${name}.gif`, await exportGif(doc, list, { width: o.width, seconds: o.seconds, transition: o.transition, loop: o.loop, onStep: step })));
    if (f === 'video') { const b = await exportVideo(doc, list, { seconds: o.seconds, transition: o.transition, onStep: step }); return saved(app, await app.platform.saveFile(`${name}.${b.type.includes('mp4') ? 'mp4' : 'webm'}`, b)); }
    const files = []; for (const [i, p] of list.entries()) { step(i, list.length); files.push({ name: `${name}${region ? ' 일부' : ''}${list.length > 1 ? ` ${String(i + 1).padStart(String(list.length).length, '0')}` : ''}.${f}`, blob: f === 'svg' ? await exportSvg(doc, p) : await exportImage(doc, p, { format: f, scale: o.scale, quality: o.quality / 100, transparent: o.transparent, region }) }); }
    return saved(app, files.length === 1 ? await app.platform.saveFile(files[0].name, files[0].blob) : await app.platform.saveMany(name, files));
  });
  return dialog({ title: region ? '고른 영역 내보내기' : '내보내기', wide: true, className: 'export', body: h('div.export-body', view, h('div.export-side', cards, opts, note)), actions: [{ label: '취소', value: null }, { label: '내보내기', value: 'go', main: true }] }).then((v) => (v === 'go' ? go() : null));
}
export async function copyAsImage(app) {
  app.text.stop(); await app.busy('그림으로 복사하는 중', async () => { const { store } = app; const c = store.sel.length ? await renderNodes(store.doc, store.page, store.selected, store.scopeMatrix, Math.max(1, 2 / Math.max(1, app.unit))) : await renderToCanvas(store.doc, store.page, { scale: 1 }); try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': await canvasToBlob(c, 'image/png') })]); } catch { throw new Error('클립보드에 넣지 못했어요. 내보내기를 써 주세요'); } toast(store.sel.length ? '고른 요소를 그림으로 복사했어요' : '이 페이지를 그림으로 복사했어요'); });
}
export const print = (app) => { app.text.stop(); return app.busy('인쇄 준비 중', () => printPages(app.store.doc, app.store.doc.pages)); };

// ── 크기 ────────────────────────────────────────────────────────────────────
/** 가로·세로·단위 칸. 값은 늘 px 로 돌려준다 */
export function sizeFields({ width, height, dpi }, onChange) {
  let unit = dpi ? 'mm' : 'px'; let w = width; let hh = height; const k = () => (unit === 'mm' ? 25.4 / 300 : 1); const out = () => onChange({ width: Math.round(w), height: Math.round(hh), dpi: unit === 'mm' ? 300 : undefined }); const max = () => (unit === 'mm' ? 1200 : 14000);
  const box = h('div.size-fields'); const draw = () => clear(box, number({ label: '가로', value: w * k(), min: unit === 'mm' ? 5 : 16, max: max(), onChange: (v) => { w = v / k(); out(); } }).el, iconBtn('arrow-left-right', '가로세로 바꾸기', () => { [w, hh] = [hh, w]; draw(); out(); }, { size: 16 }), number({ label: '세로', value: hh * k(), min: unit === 'mm' ? 5 : 16, max: max(), onChange: (v) => { hh = v / k(); out(); } }).el, segmented({ value: unit, values: [['px', 'px'], ['mm', 'mm']], onChange: (v) => { const mmNow = unit === 'mm' ? [w * k(), hh * k()] : [w * 25.4 / 96, hh * 25.4 / 96]; const pxNow = unit === 'mm' ? [w * k() * 96 / 25.4, hh * k() * 96 / 25.4] : [w, hh]; unit = v; if (v === 'mm') { w = (Math.round(mmNow[0]) * 300) / 25.4; hh = (Math.round(mmNow[1]) * 300) / 25.4; } else { [w, hh] = pxNow.map(Math.round); } draw(); out(); } }).el);
  draw(); return { el: box, set(s) { w = s.width; hh = s.height; unit = s.dpi ? 'mm' : 'px'; draw(); } };
}
export function resizeDialog(app) {
  const { doc } = app.store; let next = { width: doc.width, height: doc.height, dpi: doc.dpi }; let fit = true; const f = sizeFields(next, (v) => { next = v; mark(); }); const list = h('div.size-list', SIZES.map((s) => h('button', { type: 'button', onclick: () => { next = { width: s.w, height: s.h, dpi: s.dpi }; f.set(next); mark(); } }, h('b', s.name), h('span', s.dpi ? `${Math.round((s.w * 25.4) / s.dpi)} × ${Math.round((s.h * 25.4) / s.dpi)}mm` : `${s.w} × ${s.h}px`)))); const mark = () => { const k = SIZES.findIndex((s) => s.w === next.width && s.h === next.height); [...list.children].forEach((b, i) => b.classList.toggle('on', i === k)); }; mark();
  return dialog({ title: '작업 크기 바꾸기', body: h('div.stack', f.el, list, toggle({ label: '내용도 새 크기에 맞추기', value: true, onChange: (v) => { fit = v; } }).el), actions: [{ label: '취소', value: null }, { label: '바꾸기', value: 'go', main: true }] }).then((v) => { if (v !== 'go' || (next.width === doc.width && next.height === doc.height && next.dpi === doc.dpi)) return; app.text.stop(); resizeDoc(app.store, next.width, next.height, fit); if (next.dpi !== doc.dpi) { app.store.doc = { ...app.store.doc, dpi: next.dpi }; app.store.emit('doc'); } app.stage.zoomFit(); });
}
/** 고른 글자의 크기를 k 배로 */
export const scaleText = (app, k) => app.store.patch(app.store.sel, (n) => (n.type === 'text' ? { size: Math.max(4, Math.round(n.size * k * 10) / 10) } : null), '글자 크기', { merge: 'size' });

// ── 명령 찾기 ────────────────────────────────────────────────────────────────
export function palette(app) {
  const all = [...COMMANDS.filter((c) => c.id !== 'palette' && usable(app, c.id)), ...toolCommands(app)]; const input = h('input.palette-input', { type: 'text', placeholder: '무엇을 할까요? 예: 배경 제거, 가운데 맞춤, PDF', 'aria-label': '명령 찾기', autofocus: true, spellcheck: false }); const list = h('div.palette-list', { role: 'listbox' }); let on = 0; let hits = []; const words = { export: 'png jpg pdf gif mp4 저장', 'tool-bgremove': '누끼 따기', 'tool-heal': '점 제거 스팟', 'tool-crop': '크롭', 'tool-eyedropper': '스포이드', 'tool-mosaic': '모자이크 가리기', resize: '캔버스 크기 사이즈', theme: '다크 라이트 모드', save: '저장하기', 'tool-qr': '큐알' };
  const draw = (end) => { clear(list, hits.map((c, i) => h('button.menu-item', { type: 'button', role: 'option', class: i === on ? 'on' : '', 'aria-selected': i === on, onclick: () => end(c.id), onpointermove: () => { if (on !== i) { on = i; mark(); } } }, h('span.menu-icon', c.icon && ic(c.icon, 17)), h('span.menu-label', c.label), h('span.menu-group', c.group), c.key && h('kbd', keyLabel(c.key)))), !hits.length && h('p.empty', '찾는 명령이 없어요')); };
  const mark = () => { [...list.querySelectorAll('.menu-item')].forEach((b, i) => { b.classList.toggle('on', i === on); if (i === on) b.scrollIntoView({ block: 'nearest' }); }); };
  const search = (end) => { const q = input.value.trim().toLowerCase().replace(/\s+/g, ''); const text = (c) => `${c.label}${words[c.id] || ''}${c.group}`.toLowerCase().replace(/\s+/g, ''); hits = q ? all.filter((c) => text(c).includes(q)).sort((a, b) => text(a).indexOf(q) - text(b).indexOf(q)) : all.slice(0, 60); on = 0; draw(end); };
  return dialog({ title: '명령 찾기', className: 'palette', body: (end) => { input.addEventListener('input', () => search(end)); input.addEventListener('keydown', (e) => { if (e.isComposing) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); on = (on + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % Math.max(1, hits.length); mark(); } else if (e.key === 'Enter' && hits[on]) { e.preventDefault(); end(hits[on].id); } }); search(end); return h('div.palette-body', input, list); } }).then((id) => { if (id) { const c = all.find((k) => k.id === id); if (id.startsWith('tool-')) c.run(); else app.run(id); } });
}
export function shortcuts() {
  const groups = Object.entries(Object.groupBy(COMMANDS.filter((c) => c.key), (c) => c.group)); const tools = TOOLS.filter((t) => t.key); const line = (name, key) => h('div.key-row', h('span', name), h('span.keys', keyLabel(key).split(/\+(?!$)/).map((k) => h('kbd', k))));
  const mouse = [['끌면서 복제', 'Alt'], ['가로·세로로만 옮기기', 'Shift'], ['자동 맞춤 잠깐 끄기', 'Ctrl'], ['비율 없이 크기 바꾸기', 'Shift'], ['가운데를 두고 크기 바꾸기', 'Alt'], ['화면 옮기기', 'Space'], ['확대·축소', 'Ctrl+휠'], ['1px씩 옮기기', '방향키'], ['10px씩 옮기기', 'Shift+방향키'], ['붓 크기 바꾸기', '[ ]']];
  return dialog({ title: '단축키', wide: true, body: h('div.key-grid', h('section', h('h3', '도구'), tools.map((t) => line(t.name, t.key))), h('section', h('h3', '마우스와 함께'), mouse.map(([a, b]) => line(a, b))), groups.map(([g, list]) => h('section', h('h3', g), list.map((c) => line(c.label, c.key))))) });
}
export function about(app) { return dialog({ title: '프로그램 정보', body: h('div.about', logo(56), h('h3', 'GGF 스튜디오'), h('p', `버전 ${app.platform.version}`), h('p.note', '모든 작업은 이 컴퓨터 안에서만 처리되고 인터넷으로 보내지 않아요.'), h('p.note', '글꼴은 SIL Open Font License와 Apache-2.0, 스티커는 Microsoft Fluent Emoji(MIT), 아이콘은 Lucide(ISC), 배경 제거는 Google MediaPipe(Apache-2.0)를 써요. 자세한 내용은 설치 폴더의 THIRD-PARTY-NOTICES.txt에 있어요.')), actions: [{ label: '확인', value: true, main: true }] }); }

// ── 미리보기(발표) ───────────────────────────────────────────────────────────
export async function present(app) {
  app.text.stop(); const { doc } = app.store; let i = app.store.index; const canvas = h('canvas'); const no = h('span'); const box = h('div.present', { tabIndex: 0, role: 'dialog', 'aria-label': '미리보기' }, canvas, h('div.present-bar', iconBtn('chevron-left', '이전', () => go(-1)), no, iconBtn('chevron-right', '다음', () => go(1)), iconBtn('x', '닫기 (Esc)', () => close()))); document.body.append(box); box.focus(); box.requestFullscreen?.().catch(() => {}); const made = new Map(); let run = 0;
  const pageCanvas = async (k) => { if (!made.has(k)) { const s = Math.min(innerWidth / doc.width, innerHeight / doc.height) * (devicePixelRatio || 1); made.set(k, await renderToCanvas(doc, doc.pages[k], { scale: s, backdrop: '#ffffff' })); } return made.get(k); }; const fit = (c) => { canvas.width = c.width; canvas.height = c.height; const d = devicePixelRatio || 1; canvas.style.width = `${c.width / d}px`; canvas.style.height = `${c.height / d}px`; };
  const show = async (from) => { const me = ++run; const c = await pageCanvas(i); if (me !== run) return; no.textContent = `${i + 1} / ${doc.pages.length}`; const g = canvas.getContext('2d'); if (from === undefined || matchMedia('(prefers-reduced-motion: reduce)').matches) { fit(c); g.drawImage(c, 0, 0); } else { const a = await pageCanvas(from); fit(c); const t0 = performance.now(); const step = () => { if (me !== run) return; const t = Math.min(1, (performance.now() - t0) / 320); paintTransition(g, a, c, t, 'fade'); if (t < 1) requestAnimationFrame(step); else { g.globalAlpha = 1; g.drawImage(c, 0, 0); } }; step(); } if (doc.pages[i + 1]) pageCanvas(i + 1); };
  const go = (d) => { const n = i + d; if (n < 0 || n >= doc.pages.length) return; const from = i; i = n; show(from); }; const close = () => { removeEventListener('resize', size); document.removeEventListener('fullscreenchange', left); if (document.fullscreenElement) document.exitFullscreen(); box.remove(); app.store.goto(i); app.stage.over.focus(); }; const size = () => { made.clear(); show(); }; let entered = false; const left = () => { if (document.fullscreenElement) entered = true; else if (entered) close(); }; addEventListener('resize', size); document.addEventListener('fullscreenchange', left);
  box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); else if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); go(1); } else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); go(-1); } }); canvas.addEventListener('click', () => (i < doc.pages.length - 1 ? go(1) : close())); show();
}
