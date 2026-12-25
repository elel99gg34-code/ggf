// 부적: 강화 고르기와 보물궤
import { el, re } from './dom.js';
import { icon } from './brush.js';
import { G, sfx } from '../game/core.js';
import { rollCards, takeCard } from '../game/cards.js';

const pips = (c) => (c.max ? el('div.pips', { 'aria-label': `${c.l1}단계` }, Array.from({ length: c.max }, (_, i) => el('i' + (i < c.l0 ? '.a' : i < c.l1 ? '.b' : '')))) : el('div.pips'));
export function talisman(c, i, pick) {
  const kind = c.k === 'evo' ? 'evo' : c.rare === 2 ? 'red' : c.k === 'p' ? 'pale' : c.k === 's' ? 'jade' : 'yel'; const ic = c.k === 'heal' ? 'heal' : c.k === 'coin' ? 'coin' : c.id;
  const t = el('button.tal.' + kind, { style: { '--i': i }, 'aria-label': `${c.name}. ${c.desc}` }, el('i.str'), el('div.pp', null,
    el('div.fr'), el('div.tag', { text: c.tag }), el('div.ic', null, el('img', { src: icon(ic, 160, c.k === 'evo'), alt: '' })), el('div.hj', { text: c.hj }), el('h3', { text: c.name }), pips(c), el('p', { text: c.desc }), c.hint ? el('div.ht' + (c.hintOn ? '.on' : ''), { text: c.hint }) : c.from ? el('div.ht.on', { text: `${c.from}이 깨어난다`.replace(/([가-힣])이 깨/, (m, a) => ((a.charCodeAt(0) - 0xac00) % 28 ? a + '이 깨' : a + '가 깨')) }) : null), el('i.burn'), el('kbd', { text: i + 1 }));
  t.addEventListener('click', () => pick(c, t)); t.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') sfx('uiHover'); }); return t;
}

export class Talismans {
  constructor(root, ui) { this.ui = ui; this.root = el('section#cards.scr', { 'aria-label': '부적 고르기' }, this.head = el('header'), this.row = el('div.row'), this.foot = el('footer')); root.append(this.root); this.L = []; this.lock = 0; }
  get on() { return this.root.classList.contains('on'); }
  open(L) {
    this.kind = 'card'; this.L = L; this.root.className = 'scr on'; const evo = L.some((c) => c.k === 'evo'); this.head.replaceChildren(el('h2', { text: evo ? '각성의 때가 왔다' : '부적을 고르라' }), el('p', { text: `${G.P.level}번째 부적` })); this.fill(); this.row.className = 'row'; re(this.row, 'in'); const P = G.P;
    this.foot.replaceChildren(this.rr = el('button.btn', { onclick: () => this.reroll() }), el('small', { text: '숫자 1, 2, 3으로도 고른다' })); this.rrText(); this.lock = performance.now() + 380; void P;
  }
  rrText() { const n = G.P.rr; this.rr.textContent = `척자점, 다시 뽑기 ${n}번 남음`; this.rr.disabled = n < 1; }
  fill() { this.row.replaceChildren(...this.L.map((c, i) => talisman(c, i, (q, t) => this.pick(q, t)))); sfx('cards'); }
  reroll() { if (G.P.rr < 1 || this.lock > performance.now()) return; G.P.rr--; this.L = rollCards(3); this.fill(); this.row.className = 'row re'; this.rrText(); this.lock = performance.now() + 350; sfx('dice'); }
  pick(c, t) {
    if (this.lock > performance.now() || this.done) return; if (this.kind === 'chest') { this.take(); return; } this.done = 1; takeCard(c); for (const q of this.row.children) q.classList.add(q === t ? 'pk' : 'lose'); sfx(c.k === 'evo' ? 'evolve' : c.rare >= 2 ? 'rare' : 'pick'); if (c.k === 'evo') { this.root.classList.add('ev'); this.ui.hud.toast(c.name, '무장이 각성했다'); }
    setTimeout(() => { this.done = 0; this.close(); }, c.k === 'evo' ? 900 : 520);
  }
  chest(L) {
    this.kind = 'chest'; this.L = L; this.root.className = 'scr on chest'; this.head.replaceChildren(el('h2', { text: L[0].k === 'evo' ? '궤 안에서 빛이 터진다' : ['보물궤를 열었다', '겹경사로다', '용왕의 하사품'][L.length - 1] }), el('p', { text: `얻은 것 ${L.length}가지` })); this.row.replaceChildren(...L.map((c, i) => talisman(c, i, () => this.take()))); this.row.className = 'row'; re(this.row, 'in'); this.foot.replaceChildren(el('button.btn.pri', { text: '받는다', onclick: () => this.take() })); this.lock = performance.now() + 650; sfx(L[0].k === 'evo' ? 'evolve' : 'chestOpen'); L.forEach((c, i) => setTimeout(() => sfx('pick', { rate: 1 + i * 0.12 }), 260 + i * 220));
  }
  take() { if (this.done || this.lock > performance.now()) return; this.done = 1; for (const c of this.L) takeCard(c); for (const q of this.row.children) q.classList.add('pk'); sfx('pick'); if (this.L[0].k === 'evo') this.ui.hud.toast(this.L[0].name, '무장이 각성했다'); setTimeout(() => { this.done = 0; this.close(); }, 480); }
  close() { this.root.classList.remove('on'); G.pickDone(); }
  key(code) { if (!this.on) return false; if (this.kind === 'chest') { if (['Space', 'Enter', 'Digit1', 'PadA', 'KeyE'].includes(code)) this.take(); return true; } const i = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 }[code]; if (i !== undefined && this.row.children[i]) { this.row.children[i].click(); return true; } if (code === 'KeyR') { this.reroll(); return true; } if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(code)) { const c = [...this.row.children]; let k = c.indexOf(document.activeElement); k = k < 0 ? (code === 'ArrowLeft' || code === 'KeyA' ? 0 : c.length - 1) : (k + (code === 'ArrowLeft' || code === 'KeyA' ? -1 : 1) + c.length) % c.length; c[k].focus(); sfx('uiHover'); return true; } if (code === 'PadA' || code === 'Enter' || code === 'NumpadEnter') { const a = document.activeElement; if (a === this.rr) { this.reroll(); return true; } if (this.row.contains(a)) a.click(); else this.row.children[0].focus(); return true; } return true; }
}
export { re };
