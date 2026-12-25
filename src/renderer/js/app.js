// 앱의 중심: 상태를 모으고 화면 조각들을 이어 준다.  도구·패널은 모두 이 객체(app)만 알면 된다.
import { Store } from './editor/store.js';
import { Stage } from './editor/stage.js';
import { CellEditor, TextEditor } from './editor/textedit.js';
import { TOOLS, toolById } from './editor/tools/index.js';
import { fillPatch } from './editor/tools/color.js';
import { documentColors } from './editor/actions.js';
import { make, newDoc, newPage } from './core/doc.js';
import { canvasToBlob, debounce, makeCanvas, nextFrame } from './core/util.js';
import { fillColors } from './core/fill.js';
import { importBlob, load } from './core/assets.js';
import { addUserFont, loadFont, loadFontsFor } from './core/fonts.js';
import { setLibrary } from './core/vector.js';
import { apply, invert } from './core/geometry.js';
import { segment } from './core/segment.js';
import { assetsOf, packProject, unpackProject } from './io/project.js';
import { renderToCanvas } from './io/export.js';
import * as storage from './io/storage.js';
import * as platform from './platform.js';
import { source as colorSource } from './ui/colorpicker.js';
import { confirmBox, dialog, h, toast } from './ui/dom.js';

const DEFAULTS = { theme: 'dark', rulers: false, grid: false, hideGuides: false, left: 'templates', leftOpen: true, right: 'props', rightOpen: true, pagesOpen: true, tools: {}, color: '#ff5a3c', color2: '#1c1c1f', recentTools: {} };

export class App {
  constructor(root) {
    let saved = {}; try { saved = JSON.parse(localStorage.getItem('ggf.prefs') || '{}'); } catch { /* 처음부터 */ }
    this.prefs = { ...DEFAULTS, ...saved }; this.root = root; this.listeners = new Map(); this.storage = storage; this.platform = platform;
    this.store = new Store(newDoc()); this.path = null; this.dirty = false; this.host = h('div.canvas-host');
    this.stage = new Stage(this.host, this.store, this.prefs); this.text = new TextEditor(this.stage); this.cells = new CellEditor(this.stage); this.tools = {}; this.previousTool = 'select';
    for (const t of TOOLS) { const tool = t.make(this); tool.id = t.id; this.tools[t.id] = tool; }
    this.tool = 'select'; this.stage.setTool(this.tools.select);
    colorSource.documentColors = () => documentColors(this.store.doc, fillColors);
    this.save = this.save.bind(this); this.autosave = debounce(() => this.saveDraft(), 1200);
    this.store.on('doc', () => { if (this.store.doc !== this.savedDraft) this.autosave(); }); this.store.on('sel', () => { if (this.text.active && !this.store.sel.includes(this.text.id)) this.text.stop(); });
    this.writePrefs = debounce(() => localStorage.setItem('ggf.prefs', JSON.stringify(this.prefs)), 300);
    platform.onOpenFile((f) => this.openFile(f)); platform.onClose((quiet) => this.beforeClose(quiet));
  }
  on(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, new Set()); this.listeners.get(kind).add(fn); return () => this.listeners.get(kind).delete(fn); }
  emit(kind, data) { for (const fn of this.listeners.get(kind) || []) fn(data); }
  setPref(k, v) { this.prefs[k] = v; this.writePrefs(); this.emit('prefs', k); this.stage.invalidate(); }
  toast(text, opt) { return toast(text, opt); }
  hint(text) { this.hintText = text; this.emit('hint', text); }
  /** 1080px 작업을 1 로 본 크기 배율. 큰 작업에서도 도형·글자가 알맞은 크기로 들어간다 */
  get unit() { return Math.min(this.store.size.width, this.store.size.height) / 1080; }

  // ── 도구 ──
  setTool(id, { keepText = false } = {}) {
    if (!this.tools[id] || (id === this.tool && !this.text.active)) return;
    if (!keepText) this.text.stop();
    this.cells.stop(); if (id !== this.tool) this.previousTool = this.tool; this.tool = id; this.hintText = toolById[id].hint; this.stage.setTool(this.tools[id]); this.prefs.recentTools[toolById[id].cat] = id; this.writePrefs(); this.emit('tool', id); this.emit('hint', this.hintText);
  }
  /** 도형 하나를 다 그렸을 때: ‘계속 그리기’가 아니면 선택 도구로 돌아간다 */
  done(id) { if (this.opt(id, 'again')) this.store.select([]); else this.setTool('select'); }
  spec(tool, key) { return toolById[tool].options.find((o) => o.key === key); }
  opt(tool, key) { const v = this.prefs.tools[tool]?.[key]; if (v !== undefined) return v; const o = this.spec(tool, key); if (!o) return undefined; return o.px ? Math.max(o.min || 1, Math.round(o.def * this.unit)) : o.def; }
  setOpt(tool, key, value, silent = false) { this.prefs.tools[tool] = { ...this.prefs.tools[tool], [key]: value }; this.writePrefs(); this.emit('opt', { tool, key, value }); if (!silent) this.tools[tool].option?.(key, value); this.stage.invalidate('over'); }

  // ── 색 ──
  get color() { return this.prefs.color; } get color2() { return this.prefs.color2; } get fill() { return this.prefs.color; }
  colorOf(tool) { return this.prefs.tools[tool]?.color ?? toolById[tool].color ?? this.color; }
  setColor(c, which = 1) { if (which === 1 && toolById[this.tool].color) { this.prefs.tools[this.tool] = { ...this.prefs.tools[this.tool], color: c }; this.writePrefs(); } else this.prefs[which === 2 ? 'color2' : 'color'] = c; this.writePrefs(); this.emit('colors'); this.stage.invalidate('over'); }
  /** 고른 요소의 대표 색을 바꾼다 */
  applyColor(c) { this.store.patch(this.store.sel, (n) => fillPatch(n, c), '색 바꾸기', { merge: 'color' }); }

  // ── 오래 걸리는 일 ──
  async busy(label, fn) {
    const text = h('span', label); const cover = h('div.busy', { role: 'status' }, h('div.spinner'), text); const timer = setTimeout(() => document.body.append(cover), 160); this.working = (this.working || 0) + 1;
    try { await nextFrame(); return await fn((done, total) => { text.textContent = `${label} ${Math.min(100, Math.round((done / total) * 100))}%`; }); } catch (e) { console.error(e); toast(e.message && /[가-힣]/.test(e.message) ? e.message : '작업을 끝내지 못했어요. 다시 시도해 주세요', { kind: 'bad' }); return undefined; } finally { clearTimeout(timer); cover.remove(); this.working--; }
  }
  segment(canvas, point) { return segment(canvas, point); }
  focusInspector() { this.setPref('rightOpen', true); this.setPref('right', 'props'); this.emit('inspect'); }

  // ── 넣기 ──
  /** 지금 보이는 화면의 가운데 (페이지 안으로 제한) */
  viewCenter() { const { width: W, height: H } = this.store.size; const [x, y] = this.stage.toPage(this.stage.w / 2, this.stage.h / 2); return { x: Math.min(W, Math.max(0, x)), y: Math.min(H, Math.max(0, y)) }; }
  /** 요소를 넣는다. at 은 페이지 좌표의 가운데. 같은 자리에 겹치면 조금 비껴 놓는다 */
  insert(node, { at = null, label = '요소 넣기', select = true } = {}) {
    this.text.stop(); const s = this.store; const free = at || (this.stage.fit ? { x: s.size.width / 2, y: s.size.height / 2 } : this.viewCenter()); let [x, y] = apply(invert(s.scopeMatrix), free.x, free.y);
    if (!at) for (let i = 0; i < 12 && s.siblings.some((n) => Math.abs(n.x + n.w / 2 - x) < 2 && Math.abs(n.y + n.h / 2 - y) < 2); i++) { x += 26 * this.unit; y += 26 * this.unit; }
    if (this.tool !== 'select') this.setTool('select'); const n = { ...node, x: x - node.w / 2, y: y - node.h / 2 }; s.add(n, label, { select }); loadFontsFor([n]); this.stage.over.focus({ preventScroll: true }); return n;
  }
  /** 사진 파일들을 읽어 보관함에 넣는다 → 자산 목록 */
  async readImages(files) {
    const out = []; const bad = [];
    for (const f of files) { try { const a = await importBlob(f, (f.name || '사진').replace(/\.[^.]+$/, '')); out.push(a); this.keepUpload(a); } catch (e) { bad.push([f.name, e.message]); } }
    if (bad.length) toast(bad.length === 1 ? `${bad[0][0] || '파일'}: ${bad[0][1]}` : `파일 ${bad.length}개를 열지 못했어요. ${bad[0][1]}`, { kind: 'bad', ms: 5200 }); return out;
  }
  async keepUpload(a) { try { await load(a); const k = Math.min(1, 280 / Math.max(a.w, a.h)); const c = makeCanvas(Math.max(1, a.w * k), Math.max(1, a.h * k)); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(a.src, 0, 0, c.width, c.height); await storage.uploads.add(a.id, { name: a.name, w: a.w, h: a.h, thumb: await canvasToBlob(c, 'image/webp', 0.86) }); this.emit('uploads'); } catch (e) { console.error(e); } }
  imageNode(a, k = 0.7) { const { width: W, height: H } = this.store.size; const s = Math.min((W * k) / a.w, (H * k) / a.h); return make.image(a.id, { w: a.w * s, h: a.h * s, name: a.name }); }
  /** 사진을 캔버스에 넣는다. into 가 있으면 그 틀을 채운다 */
  placeImages(list, { at = null, into = null } = {}) {
    if (!list.length) return; if (into) { this.fillFrame(into, list[0]); list = list.slice(1); }
    list.forEach((a, i) => this.insert(this.imageNode(a), { at: at && { x: at.x + i * 30 * this.unit, y: at.y + i * 30 * this.unit }, label: '사진 넣기' }));
  }
  fillFrame(id, a) { this.store.patch([id], { asset: a.id, crop: { cx: 0.5, cy: 0.5, z: 1 }, erase: undefined }, '사진 채우기'); this.store.select([id]); }
  async importFiles(files, opt = {}) {
    const all = [...files]; const project = all.find((f) => /\.ggf$/i.test(f.name)); if (project) { this.openFile({ name: project.name, path: platform.pathOf(project), blob: project }); return; }
    const fonts = all.filter((f) => /\.(ttf|otf|woff2?)$/i.test(f.name)); if (fonts.length) await this.addFonts(fonts); const images = all.filter((f) => !fonts.includes(f)); if (images.length) await this.busy('사진 가져오는 중', async () => this.placeImages(await this.readImages(images), opt));
  }
  async pickPhotoFor(id) { const [f] = await platform.pickFiles('image'); if (f) await this.busy('사진 가져오는 중', async () => { const [a] = await this.readImages([f]); if (a) this.fillFrame(id, a); }); }
  async addFonts(files) { let last = null; for (const f of files) { try { const data = await f.arrayBuffer(); last = await addUserFont(f.name, data); await storage.fonts.add(last, data); } catch { toast(`${f.name}: 글꼴 파일을 읽지 못했어요`, { kind: 'bad' }); } } if (last) { toast(`‘${last}’ 글꼴을 추가했어요`); this.emit('fonts'); } return last; }
  /** 글자에 디자인이나 속성을 입힌다. 편집 중에 일부만 골랐으면 그 부분에만 */
  styleText(patch, label = '글자 서식', merge) {
    if (patch.font || patch.weight) { const n = this.store.single; loadFont(patch.font || n?.font || 'Pretendard', patch.weight || n?.weight || 400); }
    if (this.text.active && this.text.style(patch, label, merge)) return; const keys = Object.keys(patch);
    this.store.patch(this.store.sel, (n) => (n.type === 'text' ? { ...patch, spans: (n.spans || []).map((s) => { const c = { ...s }; for (const k of keys) delete c[k]; return c; }).filter((s) => Object.keys(s).length > 2) } : 'font' in n && patch.font ? { font: patch.font } : n.type === 'table' && patch.weight ? { weight: patch.weight } : null), label, { merge });
  }

  // ── 문서 ──
  get title() { return this.store.doc.title; }
  setTitle(t) { const title = t.trim().slice(0, 80) || '제목 없는 디자인'; if (title !== this.title) this.store.commit({ ...this.store.doc, title }, '제목 바꾸기', { merge: 'title' }); this.emit('title'); }
  show(doc, path = null) { this.text.stop(); this.cells.stop(); this.setTool('select'); this.store.load(doc); this.path = path; this.savedDraft = doc; this.emit('title'); this.emit('open'); loadFontsFor(doc.pages.flatMap((p) => p.nodes)); }
  async create({ width, height, dpi, title, pages = [newPage()], keep = false }) { await this.leave(); const doc = newDoc({ width, height, ...(dpi && { dpi }), ...(title && { title }), pages }); this.show(doc); if (!keep) this.savedDraft = doc; return doc; }
  /** 다른 작업으로 넘어가기 전에 지금 것을 보관한다 */
  async leave() { this.text.stop(); this.cells.stop(); if (this.store.doc !== this.savedDraft) await this.saveDraft(); }
  async openFile(file) {
    if (!file) { const [f] = await platform.pickFiles('any'); if (!f) return false; file = { name: f.name, path: platform.pathOf(f), blob: f }; }
    if (!/\.ggf$/i.test(file.name)) { const [a] = await this.busy('사진 여는 중', () => this.readImages([file.blob instanceof File ? file.blob : new File([file.blob], file.name)])) || []; if (!a) return false; const k = Math.max(1, 1080 / Math.max(a.w, a.h)) ; const width = Math.round(a.w * (a.vector ? k : 1)); const height = Math.round(a.h * (a.vector ? k : 1)); await this.create({ width, height, title: a.name, pages: [newPage({ nodes: [make.image(a.id, { w: width, h: height, name: a.name })] })], keep: true }); this.autosave(); return true; }
    return this.busy('작업 여는 중', async () => { await this.leave(); const doc = await unpackProject(file.blob); this.show(doc, file.path || null); this.store.markSaved(); await this.saveDraft(true); return true; });
  }
  async openDraft(id) { return this.busy('작업 여는 중', async () => { await this.leave(); const r = await storage.drafts.open(id); if (!r) { toast('작업을 찾지 못했어요', { kind: 'bad' }); return false; } this.show(r.doc, r.path || null); return true; }); }
  thumb(side = 420) { const { width, height } = this.store.size; return renderToCanvas(this.store.doc, this.store.doc.pages[0], { scale: side / Math.max(width, height), backdrop: '#ffffff' }); }
  /** 자동 저장. 껐다 켜도 이어서 할 수 있게 내 컴퓨터 보관함에 둔다 */
  async saveDraft(force = false) {
    const { doc } = this.store; if (!force && doc === this.savedDraft) return;
    if (this.saving) { await this.saving; if (this.store.doc === this.savedDraft) return; }
    const run = async () => { this.emit('saving', 'busy'); try { const c = await this.thumb(); const thumb = await canvasToBlob(c, 'image/webp', 0.85); await storage.drafts.save(doc, { assets: assetsOf(doc.pages), thumb, path: this.path }); this.savedDraft = doc; this.emit('saving', 'done'); } catch (e) { console.error(e); this.emit('saving', 'fail'); } finally { this.saving = null; } };
    this.saving = run(); await this.saving;
  }
  /** .ggf 파일로 저장. 이미 파일이 있으면 묻지 않고 덮어쓴다 */
  async save(as = false) {
    this.text.stop(); const { doc } = this.store;
    return this.busy('저장하는 중', async () => {
      const blob = await packProject(doc, await canvasToBlob(await this.thumb(320), 'image/png')); const r = await platform.saveFile(`${platform.safeName(doc.title)}.ggf`, blob, { path: as === true ? null : this.path }); if (!r) return false;
      this.path = r.path; if (r.path && doc.title === '제목 없는 디자인') { const name = r.path.split(/[\\/]/).pop().replace(/\.ggf$/i, ''); if (name) this.setTitle(name); } this.store.markSaved(); await this.saveDraft(true); toast('저장했어요', r.path ? { action: '폴더 열기', run: () => platform.reveal(r.path) } : {}); return true;
    });
  }
  /** 창을 닫기 전. 파일로 저장한 적이 있는데 바뀐 내용이 있으면 물어본다 */
  async beforeClose(quiet) {
    this.text.stop(); this.cells.stop(); await this.saveDraft(); if (quiet || !this.path || !this.store.changed) return true;
    const a = await dialog({ title: '바뀐 내용을 파일에 저장할까요?', body: h('p', '저장하지 않아도 이 컴퓨터의 최근 작업에는 남아 있어요.'), actions: [{ label: '취소', value: null }, { label: '저장하지 않고 닫기', value: 'skip' }, { label: '저장하고 닫기', value: 'save', main: true }] });
    if (!a) return false; return a === 'skip' ? true : !!(await this.save());
  }
  confirm(...a) { return confirmBox(...a); }
  /** 고른 요소의 화면 위 상자 */
  selectionRect() { if (!this.store.sel.length) return null; const f = this.stage.selectionFrame(); if (!f) return null; const xs = f.pts.map((p) => p[0]); const ys = f.pts.map((p) => p[1]); const x = Math.min(...xs); const y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; }
  setTheme(theme) { this.prefs.theme = theme; document.documentElement.dataset.theme = theme; platform.setTheme(theme === 'dark'); this.writePrefs(); this.emit('prefs', 'theme'); this.stage.invalidate(); }

  /** 켤 때 한 번: 스티커·아이콘 자료와 올린 글꼴을 불러온다 */
  async boot() {
    document.documentElement.dataset.theme = this.prefs.theme; platform.setTheme(this.prefs.theme === 'dark');
    for (const [k, f] of [['fe', 'stickers'], ['lu', 'icons']]) fetch(`data/${f}.json`).then((r) => r.json()).then((d) => { setLibrary(k, d); this.emit('library'); }).catch((e) => console.error(e));
    storage.fonts.list().then(async (list) => { for (const f of list) await addUserFont(f.id, f.data).catch(() => {}); if (list.length) this.emit('fonts'); }).catch(() => {}); storage.tidy().catch(() => {}); loadFont('Pretendard', 400);
  }
}
