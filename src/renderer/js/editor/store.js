// 편집 상태: 문서, 현재 쪽, 선택, 실행취소.  문서는 절대 직접 고치지 않고 늘 새 문서로 바꾼다.
import { findNode, mapNodes, newDoc, parentMatrix, refit } from '../core/doc.js';
import { reflow } from '../core/text.js';
import { IDENTITY } from '../core/geometry.js';

const LIMIT = 200; const MERGE_MS = 900;

export class Store {
  constructor(doc = newDoc()) {
    this.listeners = new Map();
    this.load(doc);
  }

  on(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, new Set()); this.listeners.get(kind).add(fn); return () => this.listeners.get(kind).delete(fn); }
  emit(kind, data) { for (const fn of this.listeners.get(kind) || []) fn(data); }

  load(doc) {
    this.doc = doc; this.index = 0; this.sel = []; this.scope = []; this.past = []; this.future = []; this.gesture = null; this.savedDoc = doc; this.rev = 0;
    this.emit('load'); this.emit('page'); this.emit('sel'); this.emit('doc'); this.emit('history');
  }

  // ── 읽기 ──
  get page() { return this.doc.pages[this.index]; }
  get size() { return { width: this.doc.width, height: this.doc.height }; }
  /** 지금 다루는 층의 요소들: 그룹 안에 들어가 있으면 그 그룹의 자식들 */
  get siblings() { return this.scope.length ? this.find(this.scope.at(-1))?.children || [] : this.page.nodes; }
  get scopeMatrix() {
    if (!this.scope.length) return IDENTITY;
    const hit = findNode(this.page.nodes, this.scope.at(-1));
    return hit ? parentMatrix([...hit.parents, hit.node]) : IDENTITY;
  }
  find(id) { return findNode(this.page.nodes, id)?.node || null; }
  get selected() { return this.sel.map((id) => this.siblings.find((n) => n.id === id)).filter(Boolean); }
  get single() { return this.sel.length === 1 ? this.selected[0] || null : null; }
  get changed() { return this.doc !== this.savedDoc; }
  markSaved() { this.savedDoc = this.doc; this.emit('saved'); }

  // ── 선택 ──
  select(ids, scope = this.scope) {
    const next = [...new Set(Array.isArray(ids) ? ids : ids ? [ids] : [])];
    if (next.length === this.sel.length && next.every((v, i) => v === this.sel[i]) && scope.join() === this.scope.join()) return;
    this.sel = next; this.scope = scope; this.emit('sel');
  }
  toggle(id) { this.select(this.sel.includes(id) ? this.sel.filter((v) => v !== id) : [...this.sel, id]); }
  goto(index) {
    const i = Math.max(0, Math.min(this.doc.pages.length - 1, index));
    if (i === this.index) return;
    this.index = i; this.sel = []; this.scope = []; this.emit('page'); this.emit('sel'); this.emit('doc');
  }

  // ── 바꾸기 ──
  snapshot() { return { doc: this.doc, sel: this.sel, scope: this.scope, index: this.index }; }
  /** 문서를 바꾸고 실행취소 기록을 남긴다. merge 가 같은 연속 변경(글 입력, 슬라이더)은 한 번으로 묶는다 */
  commit(doc, label, { merge = null, sel, scope, index } = {}) {
    if (doc === this.doc && sel === undefined && index === undefined) return;
    const before = this.snapshot();
    if (doc !== this.doc && !this.gesture) {
      const now = Date.now(); const last = this.past.at(-1);
      if (merge && last?.merge === merge && now - last.at < MERGE_MS && !this.future.length) last.at = now;
      else { this.past.push({ ...before, label, merge, at: now }); if (this.past.length > LIMIT) this.past.shift(); }
      this.future = [];
    }
    this.doc = doc; this.rev++;
    if (index !== undefined && index !== this.index) { this.index = Math.max(0, Math.min(doc.pages.length - 1, index)); this.sel = []; this.scope = []; this.emit('page'); }
    if (scope !== undefined) this.scope = scope;
    if (sel !== undefined) this.sel = sel;
    this.prune();
    this.emit('doc');
    if (before.sel !== this.sel || before.scope !== this.scope) this.emit('sel');
    if (!this.gesture) this.emit('history');
  }
  /** 없어진 요소를 선택에서 뺀다 */
  prune() {
    while (this.scope.length && !this.find(this.scope.at(-1))?.children) this.scope = this.scope.slice(0, -1);
    const alive = new Set(this.siblings.map((n) => n.id)); const kept = this.sel.filter((id) => alive.has(id));
    if (kept.length !== this.sel.length) this.sel = kept;
  }
  withPage(fn, index = this.index) {
    const page = this.doc.pages[index]; const next = fn(page);
    return next === page ? this.doc : { ...this.doc, pages: this.doc.pages.map((p, i) => (i === index ? next : p)) };
  }
  setNodes(nodes, label, opt) { return this.commit(this.withPage((p) => (p.nodes === nodes ? p : { ...p, nodes })), label, opt); }
  /** ids 요소의 속성을 바꾼다. change 는 객체거나 (요소) => 바꿀 속성 */
  patch(ids, change, label = '속성 바꾸기', opt = {}) {
    this.setNodes(mapNodes(this.page.nodes, new Set(ids), (n) => {
      const c = typeof change === 'function' ? change(n) : change;
      if (!c || Object.keys(c).every((k) => c[k] === n[k])) return n;
      const next = { ...n, ...c };
      return next.type === 'text' && !('w' in c && 'h' in c) ? reflow(next) : next;
    }), label, opt);
  }
  patchPage(change, label, opt) { this.commit(this.withPage((p) => ({ ...p, ...change })), label, opt); }
  /** 지금 층의 형제 목록을 통째로 바꾼다 (순서·추가·삭제) */
  mapSiblings(fn, label, opt) {
    if (!this.scope.length) return this.setNodes(fn(this.page.nodes), label, opt);
    const id = this.scope.at(-1);
    return this.setNodes(mapNodes(this.page.nodes, new Set([id]), (g) => { const children = fn(g.children); return children === g.children ? g : children.length ? refit({ ...g, children }) : null; }), label, opt);
  }
  add(nodes, label = '추가', { select = true } = {}) {
    const list = Array.isArray(nodes) ? nodes : [nodes];
    this.mapSiblings((s) => [...s, ...list], label, select ? { sel: list.map((n) => n.id) } : {});
    return list;
  }

  // ── 끌기처럼 이어지는 조작: 중간 과정은 기록하지 않고 끝날 때 한 번만 남긴다 ──
  begin(label) { if (!this.gesture) this.gesture = { ...this.snapshot(), label }; }
  end() {
    const g = this.gesture;
    if (!g) return;
    this.gesture = null;
    if (this.doc !== g.doc) { this.past.push({ ...g, at: 0 }); if (this.past.length > LIMIT) this.past.shift(); this.future = []; this.emit('history'); this.emit('settled'); }
  }
  cancel() {
    const g = this.gesture;
    if (!g) return;
    this.gesture = null; this.restore(g);
  }
  restore(s) {
    const paged = s.index !== this.index;
    this.doc = s.doc; this.index = Math.min(s.index, s.doc.pages.length - 1); this.sel = s.sel; this.scope = s.scope; this.rev++; this.prune();
    if (paged) this.emit('page');
    this.emit('doc'); this.emit('sel'); this.emit('history');
  }
  undo() { this.cancel(); const s = this.past.pop(); if (!s) return false; this.future.push({ ...this.snapshot(), label: s.label }); this.restore(s); return s.label; }
  redo() { this.cancel(); const s = this.future.pop(); if (!s) return false; this.past.push({ ...this.snapshot(), label: s.label, at: 0 }); this.restore(s); return s.label; }

  /** 글꼴이 늦게 도착했을 때 글상자 크기만 조용히 다시 맞춘다 (실행취소 기록에는 남기지 않는다) */
  refreshText() {
    const fix = (nodes) => { let hit = false; const out = nodes.map((n) => { let m = n; if (n.type === 'text') m = reflow(n); else if (n.children) { const c = fix(n.children); if (c !== n.children) m = refit({ ...n, children: c }); } if (m !== n) hit = true; return m; }); return hit ? out : nodes; };
    let hit = false; const pages = this.doc.pages.map((p) => { const nodes = fix(p.nodes); if (nodes === p.nodes) return p; hit = true; return { ...p, nodes }; });
    if (!hit) return;
    const saved = this.savedDoc === this.doc; this.doc = { ...this.doc, pages };
    if (saved) this.savedDoc = this.doc;
    this.emit('doc');
  }
}
