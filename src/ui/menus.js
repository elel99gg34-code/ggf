// 표제, 출항, 조선소, 도감, 설정, 일시정지
import { desk, canFull, isFull, setFull, onFull } from '../core/desk.js';
import { el, num, re } from './dom.js';
import { icon, seal, Brush, cv } from './brush.js';
import { G, sfx } from '../game/core.js';
import { WEAPONS, PASSIVES, SKILLS, META, metaCost } from '../game/cards.js';
import { DIFF, STAGES } from '../game/game.js';
import { TYPES } from '../game/enemies.js';
import { save, wipe } from '../core/save.js';
import { portrait } from './portrait.js';
import { Rng } from '../core/math.js';

const MI = { hp: 'iron', dmg: 'cannon', cd: 'drill', spd: 'rower', ram: 'ram', breath: 'breath', regen: 'farm', magnet: 'lamp', xp: 'scroll', coin: 'coin', reroll: 'yut', revive: 'heart' };
const FOES = [
  ['skiff', '떼 지어 달려들어 들이받는다. 한 척은 가볍지만 스무 척은 다르다.'], ['gunner', '거리를 두고 옆으로 돌며 도깨비 포탄을 쏜다.'], ['fireship', '불을 안고 달려든다. 멀리서 터뜨리면 제 편이 휘말린다.'], ['armored', '앞이 철벽이다. 옆구리와 꽁무니를 노려라.'], ['shaman', '방울을 흔들어 가라앉은 배를 다시 일으킨다.'], ['drowned', '뱃전에 매달려 발을 묶는다. 돌진하면 떨어져 나간다.'], ['jelly', '건드리면 독을 뿜는다. 멀찍이 두는 편이 낫다.'], ['treasure', '엽전을 잔뜩 싣고 달아난다. 도깨비는 느린 배를 비웃는다.'],
  ['flagship', '첫 바다의 주인. 해골 뱃머리로 물길을 가르며 돌진한다. 돌진이 끝나면 빈틈이 생긴다.', '백골대장선'], ['imugi', '천 년을 묵었으나 용이 되지 못했다. 벼락과 소용돌이를 부른다.', '이무기'], ['dragon', '해를 삼킨 용. 하늘과 바다를 오가며 검은 불을 토한다.', '흑룡'],
];

// 좁은 화면인지. style.css의 같은 조건과 짝이다
const SLIM = matchMedia('(max-width: 860px) and (min-height: 461px), (max-aspect-ratio: 1/1)');

// 붓으로 쓴 제호
export function logo(txt, H, vertical) {
  const n = [...txt].length, w = vertical ? H * 0.98 : H * 0.94 * n, h = vertical ? H * 0.94 * n : H * 1.02; const c = cv(Math.round(w), Math.round(h)), x = c.getContext('2d'), r = new Rng(77); x.font = `${H}px dokdo`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#17110e';
  [...txt].forEach((t, i) => { const px = vertical ? w / 2 : H * 0.47 + i * H * 0.94, py = vertical ? H * 0.50 + i * H * 0.93 : h * 0.52; for (let k = 0; k < 5; k++) { x.globalAlpha = k ? 0.35 : 1; x.fillText(t, px + (k ? r.s1() * H * 0.006 : 0), py + (k ? r.s1() * H * 0.006 : 0)); } }); x.globalAlpha = 1;
  x.globalCompositeOperation = 'destination-out'; x.lineCap = 'round'; for (let i = 0; i < H * 1.1; i++) { const px = r.f() * w, py = r.f() * h, l = H * r.r(0.03, 0.2), a = -0.5 + r.s1() * 0.25; x.globalAlpha = r.r(0.06, 0.55); x.lineWidth = r.r(0.4, H * 0.0055); x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); } x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  const b = new Brush(x, 5); for (let i = 0; i < 16; i++) b.dot(r.f() * w, r.f() * h, H * r.r(0.002, 0.011), '#17110e', r.r(0.5, 0.95)); return c;
}

export class Menus {
  constructor(root, ui) {
    this.ui = ui; this.root = root; this.p = {}; this.stack = []; const A = (id, label) => { const s = el('section#' + id + '.scr', { 'aria-label': label }); root.append(s); return (this.p[id] = s); };
    // 표제
    const t = A('title', '귀선'); this.lg = el('div.logo'); this.hj = el('div.hj2', null, ['龜船', '鬼船'].map((t, i) => el('span.' + 'ab'[i], null, [...t].map((c) => el('i', { text: c }))))); this.sl = seal('귀선', 132, '#b3291a', 'dokdo'); this.pc = el('span.purse');
    t.append(el('h1.sr', { text: '귀선' }), el('div.brand', null, this.lg, el('div.side', null, this.hj, el('div.seal', null, this.sl.canvas), el('p', { text: '해를 삼킨 바다, 마지막 거북선' }))), el('nav.mn', null, this.go = el('button.sail', { onclick: () => (G.save.run ? this.ui.start(0, G.save.run) : this.open('sail')) }, el('span', { text: '출항' }), this.at = el('small')), this.nw = el('button.lk', { text: '새로 출항', hidden: true, onclick: () => this.open('sail') }), el('button.lk', { text: '조선소', onclick: () => this.open('yard') }), el('button.lk', { text: '도감', onclick: () => this.open('codex') }), el('button.lk', { text: '설정', onclick: () => this.open('opts') }), el('claude-share', { hidden: true }, el('button.lk', { text: '공유' })), desk ? el('button.lk', { text: '끝내기', onclick: () => desk.quit() }) : null, this.pc));
    A('sail', '난이도 고르기'); A('yard', '조선소'); A('codex', '도감'); A('opts', '설정'); A('pause', '일시정지'); this.tab = 'w'; SLIM.addEventListener('change', () => this.dress());
  }
  dress() { const v = !SLIM.matches; if (this.lgv !== v) { this.lgv = v; this.lg.replaceChildren(logo('귀선', 420, v)); } this.sl.draw(); }
  // 클로드 아티팩트 안에서만 있는 공유 단추를 깨운다. 다른 곳에서는 숨은 채로 남는다
  platform() { try { const p = window.claude && window.claude.use && window.claude.use('ui'); if (p && p.catch) p.catch(() => {}); } catch { /* 없으면 그만 */ } }
  title(on) { this.p.title.classList.toggle('on', on); if (on) { this.dress(); this.dock(); this.purse(); } }
  // 세워 둔 배가 있으면 큰 단추가 그 배를 잇는다
  dock() { const r = G.save.run; this.go.firstChild.textContent = r ? '이어서' : '출항'; this.nw.hidden = !r; this.at.textContent = r ? `${this.sea(r.g)} 어귀, 배 ${r.p.level}단계` : ''; }
  sea(g) { return STAGES[g.stage % 3].n + (g.loop ? ` ${g.loop + 1}회차` : ''); }
  purse() { this.pc.replaceChildren(el('img', { src: icon('coin', 40), alt: '엽전' }), num(G.save.coins)); }
  top() { return this.stack[this.stack.length - 1]; }
  open(id) { this.stack.push(id); this['_' + id](this.p[id]); this.p[id].classList.add('on'); this.p.title.classList.toggle('dim', true); sfx('uiOpen'); const f = this.p[id].querySelector('[autofocus]'); if (f && !G.inp.touch) f.focus({ preventScroll: true }); }
  back() { const id = this.stack.pop(); if (!id) return false; this.p[id].classList.remove('on'); sfx('uiBack'); if (!this.stack.length) this.p.title.classList.remove('dim'); this.purse(); if (id === 'pause') this.ui.resume(); else if (id === 'opts') save(); return true; }
  closeAll() { while (this.stack.length) this.p[this.stack.pop()].classList.remove('on'); this.p.title.classList.remove('dim'); }
  sheet(s, title, sub, body, cls = '') { s.replaceChildren(el('div.sheet' + cls, { role: 'dialog', 'aria-label': title }, el('header', null, el('h2', { text: title }), sub ? el('p', { text: sub }) : null, el('button.x', { 'aria-label': '닫기', onclick: () => this.back() })), body)); }
  _sail(s) {
    const g = el('div.dfs', null, DIFF.map((d, i) => { const lock = i === 2 && !G.save.wins && !G.save.best.stage; return el('button.df.d' + i, { onclick: () => { if (lock) { sfx('uiBack'); return; } this.ui.start(i); }, disabled: lock, autofocus: i === (G.save.runs ? 1 : 0) }, el('img', { src: icon(['wind', 'surge', 'doom'][i], 150), alt: '' }), el('strong', { text: d.n }), el('span', { text: d.h }), el('p', { text: lock ? '첫 바다를 넘으면 열린다' : d.t }), el('small', { text: `엽전 ${Math.round(d.coin * 100)}%` })); })); const r = G.save.run; this.sheet(s, '어느 바람을 탈까', r ? `새로 떠나면 ${this.sea(r.g)}에 세워 둔 배는 버린다` : '', g, '.wide.bare');
  }
  _yard(s) {
    const S = G.save, body = el('div.yd'); const draw = (hit) => { body.replaceChildren(el('div.pur', null, el('img', { src: icon('coin', 56), alt: '엽전' }), el('b', { text: num(S.coins) }), el('button.btn.sm', { text: '모두 물리기', onclick: () => { let r = 0; for (const m of META) { for (let l = 0; l < (S.meta[m.id] || 0); l++) r += metaCost(m, l); } if (!r) return; S.coins += r; S.meta = {}; save(); sfx('coins'); draw(); } })),
      el('div.grid', null, META.map((m) => { const l = S.meta[m.id] || 0, full = l >= m.max, c = metaCost(m, l); return el('button.up' + (full ? '.full' : S.coins < c ? '.poor' : '') + (hit === m.id ? '.hit' : ''), { 'data-id': m.id, 'aria-label': `${m.n}, ${m.t}, ${full ? '다 올렸다' : '엽전 ' + c + '닢'}`, onclick: () => { if (full || S.coins < c) { sfx('uiBack'); return; } S.coins -= c; S.meta[m.id] = l + 1; save(); sfx('forge'); draw(m.id); const b = body.querySelector(`[data-id=${m.id}]`); if (b && !G.inp.touch) b.focus({ preventScroll: true }); } }, el('img', { src: icon(MI[m.id], 96), alt: '' }), el('div', null, el('strong', null, m.n, el('i', { text: m.h })), el('p', { text: m.t }), el('div.pips', null, Array.from({ length: m.max }, (_, i) => el('i' + (i < l ? '.a' : ''))))), el('span.pr', { text: full ? '완비' : num(c) })); }))); }; draw(); this.sheet(s, '조선소', '모은 엽전으로 배를 고친다. 바다에 나가도 사라지지 않는다.', body, '.wide');
  }
  _codex(s) {
    const S = G.save, body = el('div.cx'); const tabs = [['w', '무장'], ['p', '보급과 비기'], ['f', '귀선']]; const draw = () => {
      const L = this.tab === 'w' ? Object.entries(WEAPONS).map(([k, w]) => { const on = S.seen[k] || k === 'cannon', ev = S.evo[k]; return el('article' + (on ? '' : '.no'), null, el('img', { src: icon(k, 120, !!ev), alt: '' }), el('div', null, el('h3', null, on ? w.n : '아직 모르는 무장', on ? el('i', { text: w.h }) : null), el('p', { text: on ? w.t : '바다에서 부적으로 얻으면 적힌다.' }), on ? el('p.lore', { text: w.lore }) : null, on ? el('p.ev' + (ev ? '.on' : ''), { text: ev ? `각성: ${w.evo.n}. ${w.evo.t}` : `${PASSIVES[w.evo.need].n}을 갖추고 5단계에 이르면 각성한다.`.replace(/([가-힣])을 갖/, (m, a) => ((a.charCodeAt(0) - 0xac00) % 28 ? a + '을 갖' : a + '를 갖')) }) : null)); })
        : this.tab === 'p' ? [...Object.entries(PASSIVES), ...Object.entries(SKILLS)].map(([k, w]) => { const on = S.seen[k] || SKILLS[k]; return el('article' + (on ? '' : '.no'), null, el('img', { src: icon(k, 120), alt: '' }), el('div', null, el('h3', null, on ? w.n : '아직 모르는 보급', on ? el('i', { text: w.h }) : null), el('p', { text: on ? w.t : '부적으로 얻으면 적힌다.' }), PASSIVES[k] && on ? el('p.ev', { text: Object.values(WEAPONS).find((x) => x.evo.need === k).n + '의 짝' }) : null)); })
        : FOES.map(([k, t, n]) => { const c = S.foes[k] || 0; return el('article.foe' + (c ? '' : '.no'), null, el('img', { src: portrait(k), alt: '' }), el('div', null, el('h3', { text: c ? n || TYPES[k].name : '물안개 너머의 것' }), el('p', { text: c ? t : '아직 가라앉히지 못했다.' }), c ? el('p.ev.on', { text: `${num(c)}번 가라앉혔다` }) : null)); });
      body.replaceChildren(el('div.tabs', { role: 'tablist' }, tabs.map(([k, n]) => el('button' + (this.tab === k ? '.on' : ''), { role: 'tab', 'aria-selected': this.tab === k ? 'true' : 'false', text: n, onclick: () => { this.tab = k; sfx('uiHover'); draw(); } }))), el('div.list', null, L)); }; draw(); this.sheet(s, '도감', '', body, '.wide');
  }
  _opts(s) {
    const o = G.save.opt, qn = el('small.qn', null, '다음에 열 때부터 바뀐 화질로 그린다', desk && G.mode === 'title' ? el('button.lk2', { text: '지금 다시 연다', onclick: () => desk.reload() }) : null); const sl = (k, n) => el('label.op', null, el('span', { text: n }), el('input', { type: 'range', min: 0, max: 1, step: 0.05, value: o[k], id: 'o-' + k, oninput: (e) => { o[k] = +e.target.value; this.ui.applyOpt(k); }, onchange: () => { save(); if (k === 'sfx') sfx('cannon'); } })); const sg = (k, n, L, get = () => o[k], set = (v) => { o[k] = v; save(); this.ui.applyOpt(k); }) => { const r = el('div.op', { role: 'radiogroup', 'aria-label': n }, el('span', { text: n }), el('div.sg')); const d = () => { if (k === 'q') qn.hidden = !(o.q >= 0 && o.q !== this.ui.qNow); r.children[1].replaceChildren(...L.map(([v, t]) => el('button' + (get() === v ? '.on' : ''), { role: 'radio', 'aria-checked': get() === v ? 'true' : 'false', text: t, onclick: (e) => { const h = document.activeElement === e.currentTarget; set(v); sfx('uiHover'); d(); if (h) r.querySelector('.on')?.focus({ preventScroll: true }); } }))); }; if (k === 'q') r.append(qn); d(); if (k === 'full') { this.offFull && this.offFull(); this.offFull = onFull(d); } return r; };
    let arm = 0; const del = el('button.btn.sm', { text: '기록 모두 지우기', onclick: () => { if (!arm) { arm = 1; del.textContent = '정말 지울까? 한 번 더 누르면 지운다'; setTimeout(() => { arm = 0; del.textContent = '기록 모두 지우기'; }, 3000); return; } wipe(); arm = 0; del.textContent = '모두 지웠다'; this.dock(); this.purse(); } });
    this.sheet(s, '설정', '', el('div.ops', null, sl('mus', '음악'), sl('sfx', '효과음'), canFull() ? sg('full', '화면', [[true, '전체 화면'], [false, '창']], isFull, setFull) : null, sg('q', '화질', [[-1, '자동'], [0, '가볍게'], [1, '보통'], [2, '곱게']]), sg('shake', '화면 흔들림', [[0, '끔'], [0.5, '약하게'], [1, '켬']]), sg('num', '피해 숫자', [[0, '끔'], [1, '켬']]), sg('flash', '번개 섬광', [[0, '줄이기'], [1, '켬']]), this.keys(), G.mode === 'title' ? el('div.del', null, del) : null));
  }
  keys() { return el('div.ky', null, el('h3', { text: '조타법' }), el('ul', null, [['A D 또는 ← →', '키를 돌린다'], ['W S 또는 ↑ ↓', '노를 젓는다, 늦춘다'], ['Space', '충파. 들이받는다. 그동안은 맞지 않는다'], ['E', '용의 숨결. 불기운이 가득 차면 쓴다'], ['마우스 끌기', '둘러보기'], ['Esc', '닻을 내린다'], ...(desk ? [['F11', '전체 화면과 창을 오간다']] : [])].map(([k, t]) => el('li', null, el('kbd', { text: k }), el('span', { text: t })))), el('p.tc3', { text: '패드는 왼쪽 스틱으로 몰고 A로 충파, X로 숨결, Start로 닻을 내린다.' }), el('p.tc2', { text: '손가락으로는 화면 왼쪽을 끌어 조타하고, 오른쪽 아래 단추로 충파와 숨결을 쓴다.' })); }
  _pause(s) {
    const P = G.P; const it = (id, lv, evo) => el('div.it' + (evo ? '.evo' : ''), null, el('img', { src: icon(id, 72, !!evo), alt: '' }), el('b', { text: evo ? WEAPONS[id].evo.n : (WEAPONS[id] || PASSIVES[id] || SKILLS[id]).n }), el('small', { text: evo ? '각성' : `${lv}단계` })); const list = [...P.wp.map((w) => it(w.id, w.lv, w.evo)), ...P.ps.map((w) => it(w.id, w.lv)), P.ramLv ? it('ram', P.ramLv) : null, P.brLv ? it('breath', P.brLv) : null];
    s.replaceChildren(el('div.pz2', null, el('h2', { text: '닻을 내렸다' }), el('div.its', null, list), el('div.bts', null, el('button.btn.pri', { text: '다시 노를 젓는다', autofocus: true, onclick: () => this.back() }), el('button.btn', { text: '설정', onclick: () => this.open('opts') }), el('button.btn', { text: '뱃머리를 돌린다', onclick: () => { this.closeAll(); this.ui.quit(); } })), el('p.nt', { text: G.save.run ? `돌아가도 ${this.sea(G.save.run.g)} 어귀에서 이어 갈 수 있다` : '지금 돌아가면 이번 항해는 끝난다. 번 엽전은 남는다' }), this.keys()));
  }
  key(code) {
    if (code === 'Escape' || code === 'Backspace' || (code === 'KeyP' && this.top() === 'pause')) return this.back(); const id = this.top() || (this.p.title.classList.contains('on') ? 'title' : null); if (!id) return false; const B = [...this.p[id].querySelectorAll('button:not(:disabled),input')].filter((b) => b.offsetParent); let i = B.indexOf(document.activeElement); const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[code];
    if (d) { if (document.activeElement && document.activeElement.type === 'range' && (code === 'ArrowLeft' || code === 'ArrowRight')) return false; i = i < 0 ? 0 : (i + d + B.length) % B.length; B[i].focus(); sfx('uiHover'); return true; } if (code === 'PadA') { if (i >= 0) B[i].click(); else if (B[0]) B[0].focus(); return true; } if (i < 0 && id === 'title' && (code === 'Enter' || code === 'Space')) { B[0].click(); return true; } return false;
  }
}
export { re };
