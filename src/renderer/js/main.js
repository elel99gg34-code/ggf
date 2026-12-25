// 시작점: 화면을 조립하고 서로 이어 준다
import { App } from './app.js';
import { canvasOf } from './core/assets.js';
import { make } from './core/doc.js';
import { registerFonts, onFontsLoaded } from './core/fonts.js';
import { library, paintVector } from './core/vector.js';
import { paintText } from './core/textfx.js';
import { TEXT_DESIGNS, designProps } from './data/text-designs.js';
import { TOOLS } from './editor/tools/index.js';
import { exportGif, renderToCanvas } from './io/export.js';
import { bindClipboard } from './ui/clipboard.js';
import { COMMANDS, bindKeys, byId, run, usable } from './ui/commands.js';
import { about, copyAsImage, exportDialog, palette, present, print, resizeDialog, scaleText, shortcuts } from './ui/dialogs.js';
import { h, toast } from './ui/dom.js';
import { createInspector } from './ui/inspector.js';
import { createLayers } from './ui/layers.js';
import { createLeft } from './ui/left/index.js';
import { frameUnder } from './ui/left/uploads.js';
import { createPages } from './ui/pages.js';
import { createStart } from './ui/start.js';
import { contextMenu, createOptionBar, createQuickBar, createToolStrip } from './ui/toolbar.js';
import { createTopbar } from './ui/topbar.js';

registerFonts('fonts/');
const app = new App(document.body);
app.run = (id) => run(app, id);
app.ui = { exportDialog: (o) => exportDialog(app, o), copyAsImage: () => copyAsImage(app), print: () => print(app), present: () => present(app), scaleText: (k) => scaleText(app, k), resizeDialog: () => resizeDialog(app), palette: () => palette(app), shortcuts, about: () => about(app) };
app.exportRegion = (region) => exportDialog(app, { region });

// ── 화면 조립 ──
const left = createLeft(app); app.openLeft = left.open; const pages = createPages(app); const props = createInspector(app); const layers = createLayers(app);
const tabs = [['props', '속성', props.el], ['layers', '레이어', layers.el]].map(([id, name, el]) => ({ id, el, button: h('button', { type: 'button', role: 'tab', onclick: () => app.setPref('right', id) }, name) }));
const right = h('aside.right-panel', { 'aria-label': '속성과 레이어' }, h('div.right-tabs', { role: 'tablist' }, tabs.map((t) => t.button)), tabs.map((t) => t.el));
const showRight = () => { right.hidden = !app.prefs.rightOpen; for (const t of tabs) { const on = t.id === app.prefs.right; t.el.hidden = !on; t.button.classList.toggle('on', on); t.button.setAttribute('aria-selected', on); } };
app.on('prefs', (k) => { if (k === 'right' || k === 'rightOpen') showRight(); }); showRight();
const center = h('main.center', createOptionBar(app, { byId, usable }), h('div.canvas-area', app.host, createQuickBar(app)), pages.strip, pages.status);
const start = createStart(app); app.ui.start = start;
document.body.append(createTopbar(app), h('div.work', left.rail, left.panel, createToolStrip(app), center, right), start.el);

// ── 이어 주기 ──
bindKeys(app); bindClipboard(app);
onFontsLoaded(() => app.store.refreshText());
app.on('undone', (label) => app.hint(`되돌림: ${label}`));
app.stage.over.addEventListener('contextmenu', (e) => {
  e.preventDefault(); if (app.tool !== 'select' || app.text.active) return; const n = app.stage.hit(app.stage.event(e)); if (n && !app.store.sel.includes(n.id)) app.store.select([n.id]); else if (!n) app.store.select([]); contextMenu(app, { x: e.clientX, y: e.clientY });
});
// 바탕화면이나 폴더에서 끌어온 파일
const files = (e) => e.dataTransfer?.types.includes('Files'); let depth = 0; const cover = h('div.drop-cover', { hidden: true }, h('b', '여기에 놓으면 들어가요'), h('span', '사진, GGF 작업 파일, 글꼴'));
document.body.append(cover);
addEventListener('dragenter', (e) => { if (!files(e)) return; e.preventDefault(); depth += 1; cover.hidden = false; }); addEventListener('dragleave', (e) => { if (!files(e)) return; depth -= 1; if (depth <= 0) { depth = 0; cover.hidden = true; } });
addEventListener('dragover', (e) => { if (files(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
addEventListener('drop', async (e) => {
  if (!files(e)) return; e.preventDefault(); depth = 0; cover.hidden = true; const list = [...e.dataTransfer.files]; if (!list.length) return; if (!start.el.hidden) { await app.openFile({ name: list[0].name, path: app.platform.pathOf(list[0]), blob: list[0] }); return; }
  const r = app.stage.over.getBoundingClientRect(); const over = e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; const at = over ? app.stage.event(e) : null; app.importFiles(list, { at: at && { x: at.x, y: at.y }, into: at && frameUnder(app, at)?.id });
});
addEventListener('error', (e) => { if (/ResizeObserver/.test(e.message)) return; console.error(e.error || e.message); toast('문제가 생겼어요. 작업은 자동으로 저장돼 있어요', { kind: 'bad' }); });

app.boot(); start.open(undefined, true); document.documentElement.classList.add('ready');
if (new URLSearchParams(location.search).has('test')) window.app = Object.assign(app, { make, testCanvas: canvasOf, lab: { library, paintVector, exportGif, renderToCanvas, COMMANDS, TOOLS, TEXT_DESIGNS, designProps, paintText } }); // 자동 시험에서만 쓴다
