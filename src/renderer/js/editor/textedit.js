// 글자 편집.  보이지 않는 입력칸이 글의 원본이고, 화면에는 캔버스가 그린다.
// 입력칸의 값을 우리가 건드리지 않으므로 한글 조합(IME)이 끊기지 않는다.
import { apply, invert, mul, nodeMatrix } from '../core/geometry.js';
import { applySpan, caretLine, indexAt, layoutText, lineOf, selectionQuads, shiftSpans, styleAt, verticalMove } from '../core/text.js';
import { ACCENT } from './stage.js';

const SPAN_KEYS = new Set(['font', 'weight', 'italic', 'underline', 'strike', 'fill', 'hl']);

export class TextEditor {
  constructor(stage) {
    this.stage = stage; this.store = stage.store; this.id = null; this.composing = false; this.on = new Set();
    const ta = document.createElement('textarea');
    Object.assign(ta, { className: 'ghost-input', spellcheck: false, autocomplete: 'off', wrap: 'off' }); ta.setAttribute('autocapitalize', 'off'); ta.setAttribute('aria-label', '글자 입력'); stage.host.append(ta); this.ta = ta;
    ta.addEventListener('input', () => this.sync());
    ta.addEventListener('compositionstart', () => { this.composing = true; });
    ta.addEventListener('compositionend', () => { this.composing = false; this.sync(); });
    ta.addEventListener('beforeinput', (e) => { if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') { e.preventDefault(); this.history(e.inputType === 'historyUndo'); } });
    ta.addEventListener('keydown', (e) => this.key(e));
    document.addEventListener('selectionchange', () => { if (this.id && document.activeElement === ta) this.moved(); });
    ta.addEventListener('select', () => this.id && this.moved());
    stage.store.on('doc', () => { if (this.id && !this.node) this.close(); else if (this.id) this.placeInput(); });
    stage.onView(() => this.id && this.placeInput());
  }
  get active() { return !!this.id; }
  get node() { return this.id ? this.store.find(this.id) : null; }
  get range() { return [this.ta.selectionStart, this.ta.selectionEnd]; }
  get focus() { return this.ta.selectionDirection === 'backward' ? this.ta.selectionStart : this.ta.selectionEnd; }
  get anchor() { return this.ta.selectionDirection === 'backward' ? this.ta.selectionEnd : this.ta.selectionStart; }
  changed() { for (const fn of this.on) fn(); }

  start(id, { at = null, all = false, fresh = false } = {}) {
    if (this.id && this.id !== id) this.stop();
    const n = this.store.siblings.find((k) => k.id === id) || this.store.find(id);
    if (!n || n.type !== 'text' || n.locked) return false;
    this.id = id; this.fresh = fresh; this.ta.value = n.text; this.store.select([id]); this.placeInput(); this.ta.focus({ preventScroll: true });
    if (at) { const i = this.indexFrom(at); this.setRange(i, i); } else if (all) this.setRange(0, n.text.length); else this.setRange(n.text.length, n.text.length);
    clearInterval(this.timer); this.blink = true; this.timer = setInterval(() => { this.blink = !this.blink; this.stage.invalidate('over'); }, 530);
    this.stage.invalidate('over'); this.changed(); return true;
  }
  /** 편집을 끝낸다. 아무것도 안 쓴 새 글상자는 흔적 없이 지운다 */
  stop() {
    if (!this.id) return;
    const n = this.node; const { fresh } = this; this.close();
    if (n && !n.text.trim()) {
      if (fresh && this.store.past.at(-1)?.label === '글자 넣기') { this.store.undo(); this.store.future = []; this.store.emit('history'); } else this.store.mapSiblings((l) => l.filter((k) => k.id !== n.id), '빈 글상자 지우기', { sel: [] });
    }
  }
  close() { this.id = null; clearInterval(this.timer); this.composing = false; this.ta.value = ''; if (document.activeElement === this.ta) this.stage.over.focus({ preventScroll: true }); this.stage.invalidate('over'); this.changed(); }

  // ── 입력 ──
  sync() {
    const n = this.node; const text = this.ta.value;
    if (!n || n.text === text) return;
    this.store.patch([n.id], { text, spans: shiftSpans(n.spans, n.text, text) }, '글 쓰기', { merge: `type-${n.id}` }); this.moved();
  }
  moved() { this.blink = true; this.goalKeep || (this.goal = null); this.placeInput(); this.stage.invalidate('over'); this.changed(); }
  setRange(anchor, focus) { this.ta.setSelectionRange(Math.min(anchor, focus), Math.max(anchor, focus), focus < anchor ? 'backward' : 'forward'); this.moved(); }
  history(undo) {
    this.store[undo ? 'undo' : 'redo'](); const n = this.node;
    if (!n) { this.close(); return; }
    this.ta.value = n.text; this.setRange(n.text.length, n.text.length);
  }
  key(e) {
    e.stopPropagation();
    if (e.isComposing || e.keyCode === 229) return;
    const n = this.node; const ctrl = e.ctrlKey || e.metaKey;
    if (!n) return;
    const go = (i) => { e.preventDefault(); this.setRange(e.shiftKey ? this.anchor : i, i); };
    if (e.key === 'Escape' || (e.key === 'Enter' && ctrl)) { e.preventDefault(); this.stop(); return; }
    if (e.key === 'Tab') { e.preventDefault(); this.stop(); return; }
    if (ctrl && e.key.toLowerCase() === 'z') { e.preventDefault(); this.history(!e.shiftKey); return; }
    if (ctrl && e.key.toLowerCase() === 'y') { e.preventDefault(); this.history(false); return; }
    if (ctrl || e.altKey) { this.onShortcut?.(e); return; }
    const L = layoutText(n);
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { go(verticalMove(L, this.focus, e.key === 'ArrowUp' ? -1 : 1)); return; }
    if (L.vertical && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { const li = lineOf(L, this.focus); const to = L.lines[li + (e.key === 'ArrowLeft' ? 1 : -1)]; if (to) go(Math.min(to.e, to.s + this.focus - L.lines[li].s)); else e.preventDefault(); return; }
    if (e.key === 'Home') go(L.lines[lineOf(L, this.focus)].s);
    else if (e.key === 'End') { const l = L.lines[lineOf(L, this.focus)]; go(l.last === false ? Math.max(l.s, l.e - 1) : l.e); }
  }

  // ── 마우스 ──
  local(e) { return apply(invert(mul(this.store.scopeMatrix, nodeMatrix(this.node))), e.x, e.y); }
  indexFrom(e) { return indexAt(layoutText(this.node), ...this.local(e)); }
  inside(e) { const n = this.node; if (!n) return false; const [x, y] = this.local(e); const m = 8 / this.stage.view.z; return x >= -m && y >= -m && x <= n.w + m && y <= n.h + m; }
  down(e) {
    const i = this.indexFrom(e);
    if (e.clicks >= 3) this.setRange(0, this.ta.value.length);
    else if (e.clicks === 2) { const [a, b] = wordAt(this.ta.value, i); this.setRange(a, b); } else this.setRange(e.shift ? this.anchor : i, i);
    this.dragging = e.clicks < 2; setTimeout(() => this.id && this.ta.focus({ preventScroll: true }), 0);
  }
  move(e) { if (this.dragging) this.setRange(this.anchor, this.indexFrom(e)); }
  up() { this.dragging = false; if (this.id) this.ta.focus({ preventScroll: true }); }

  // ── 부분 서식 ──
  /** 고른 글자에만 입힐 수 있으면 입히고 true. 고른 글자가 없으면 false (글상자 전체에 적용하라는 뜻) */
  style(patch, label = '글자 서식', merge) {
    const n = this.node; const [s, e] = this.range;
    if (!n || s === e || !Object.keys(patch).every((k) => SPAN_KEYS.has(k))) return false;
    this.store.patch([n.id], { spans: applySpan(n.spans, s, e, patch) }, label, { merge }); return true;
  }
  /** 커서나 고른 글자의 현재 서식 */
  current() { const n = this.node; if (!n) return null; const [s, e] = this.range; const st = styleAt(n, s === e ? Math.max(0, s - 1) : s); return { ...st, fill: st.fill ?? n.fill }; }

  // ── 그리기 ──
  screen(points) { const m = mul(this.store.scopeMatrix, nodeMatrix(this.node)); return points.map(([x, y]) => this.stage.toScreen(...apply(m, x, y))); }
  placeInput() {
    const n = this.node;
    if (!n) return;
    const [x0, y0, x1, y1] = caretLine(layoutText(n), Math.min(this.focus, n.text.length)); const [a, b] = this.screen([[x0, y0], [x1, y1]]); const { w, h } = this.stage;
    // 입력기 후보 창이 글자 바로 아래에 뜨도록 입력칸을 커서 자리에 둔다
    this.ta.style.left = `${Math.max(0, Math.min(w - 20, Math.min(a[0], b[0])))}px`; this.ta.style.top = `${Math.max(0, Math.min(h - 20, Math.min(a[1], b[1])))}px`; this.ta.style.height = `${Math.max(12, Math.min(80, Math.abs(b[1] - a[1])))}px`; this.ta.style.fontSize = `${Math.max(8, Math.min(60, n.size * this.stage.view.z))}px`;
  }
  overlay(g) {
    const n = this.node;
    if (!n) return;
    const L = layoutText(n); const [s, e] = this.range; g.save();
    if (s !== e) { g.fillStyle = `${ACCENT}55`; for (const q of selectionQuads(L, s, e)) { this.stage.poly(g, this.screen(q)); g.fill(); } }
    if (this.blink && document.activeElement === this.ta) { const [x0, y0, x1, y1] = caretLine(L, Math.min(this.focus, n.text.length)); const [a, b] = this.screen([[x0, y0], [x1, y1]]); g.lineCap = 'round'; g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); g.strokeStyle = ACCENT; g.lineWidth = 2; g.stroke(); }
    g.restore();
  }
}
/** i 위치의 낱말 범위 */
export function wordAt(text, i) {
  if (!text) return [0, 0];
  const kind = (c) => (c === undefined ? 0 : /\s/.test(c) ? 1 : /[\p{L}\p{N}_]/u.test(c) ? 2 : 3); const at = Math.min(i, text.length - 1); const k = kind(text[at]); let a = at; let b = at + 1;
  while (a > 0 && kind(text[a - 1]) === k) a--;
  while (b < text.length && kind(text[b]) === k) b++;
  return [a, b];
}

/** 표 칸 편집: 칸 위에 진짜 입력칸을 겹쳐 놓는다 */
export class CellEditor {
  constructor(stage) { this.stage = stage; this.store = stage.store; this.cell = null; stage.onView(() => this.cell && this.layout()); stage.store.on('doc', () => { if (this.cell && !this.store.find(this.cell.id)) this.stop(false); }); }
  get active() { return !!this.cell; }
  start(id, r, c) {
    this.stop(); const n = this.store.find(id);
    if (!n || n.locked) return;
    this.cell = { id, r, c }; this.stage.cell = this.cell; const ta = document.createElement('textarea'); ta.className = 'cell-input'; ta.value = n.cells[r][c].t; ta.spellcheck = false; ta.setAttribute('aria-label', `${r + 1}행 ${c + 1}열`); this.ta = ta; this.stage.host.append(ta); this.layout(); ta.focus(); ta.select();
    ta.addEventListener('keydown', (e) => {
      e.stopPropagation(); if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') { e.preventDefault(); this.stop(); } else if (e.key === 'Tab') { e.preventDefault(); this.next(e.shiftKey ? -1 : 1); } else if (e.key === 'Enter' && !e.shiftKey && !e.altKey) { e.preventDefault(); this.next(n.cols); }
    });
    ta.addEventListener('blur', () => { if (this.ta === ta) this.stop(); }); ta.addEventListener('input', () => this.layout()); this.stage.invalidate();
  }
  next(d) { const { id, r, c } = this.cell; const n = this.store.find(id); const i = r * n.cols + c + d; this.stop(); if (i >= 0 && i < n.rows * n.cols) this.start(id, Math.floor(i / n.cols), i % n.cols); }
  stop(save = true) {
    if (!this.cell) return;
    const { id, r, c } = this.cell; const { ta } = this; const t = ta.value; this.cell = null; this.ta = null; this.stage.cell = null; ta.remove(); const n = this.store.find(id);
    if (save && n && n.cells[r]?.[c] && n.cells[r][c].t !== t) this.store.patch([id], { cells: n.cells.map((row, i) => (i === r ? row.map((q, j) => (j === c ? { ...q, t } : q)) : row)) }, '표 칸 쓰기');
    this.stage.cache.delete(id); this.stage.invalidate();
  }
  layout() {
    const n = this.store.find(this.cell.id); if (!n) return;
    const { r, c } = this.cell; const cw = n.cw || Array(n.cols).fill(1 / n.cols); const rh = n.rh || Array(n.rows).fill(1 / n.rows); const sum = (a, k) => a.slice(0, k).reduce((p, v) => p + v, 0); const x = sum(cw, c) * n.w; const y = sum(rh, r) * n.h; const w = cw[c] * n.w; const h = rh[r] * n.h; const m = mul(this.store.scopeMatrix, nodeMatrix(n)); const [ox, oy] = this.stage.toScreen(...apply(m, x, y)); const { z } = this.stage.view; const head = r === 0 && n.head && n.head !== 'none'; const cell = n.cells[r][c];
    Object.assign(this.ta.style, { left: `${ox}px`, top: `${oy}px`, width: `${w * z}px`, height: `${h * z}px`, transform: `rotate(${n.rot || 0}deg)`, transformOrigin: '0 0', font: `${head || cell.bold ? 700 : n.weight} ${n.size * z}px/1.3 "${n.font}"`, textAlign: cell.align || n.align, color: cell.color || (head ? n.headColor : n.color), padding: `0 ${n.size * 0.5 * z}px` });
    this.ta.style.paddingTop = '0px'; const inner = Math.min(this.ta.scrollHeight, h * z); this.ta.style.paddingTop = `${Math.max(0, (h * z - inner) / 2)}px`;
  }
}
