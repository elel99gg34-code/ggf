// 난중일기: 한 판을 일기로 남긴다
import { el, num, mmss } from './dom.js';
import { icon, seal } from './brush.js';
import { G } from '../game/core.js';
import { WEAPONS, PASSIVES, jong } from '../game/cards.js';
import { DIFF } from '../game/game.js';
import { TYPES } from '../game/enemies.js';
import { STAGES } from '../game/director.js';
import { Rng } from '../core/math.js';

const N1 = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉'], MON = ['정월', '이월', '삼월', '사월', '오월', '유월', '칠월', '팔월', '구월', '시월', '동짓달', '섣달'];
const DAY = (d) => (d <= 10 ? '초' + ['', '하루', '이틀', '사흘', '나흘', '닷새', '엿새', '이레', '여드레', '아흐레', '열흘'][d] : d === 15 ? '보름' : d < 20 ? '열' + ['', '하루', '이틀', '사흘', '나흘', '닷새', '엿새', '이레', '여드레', '아흐레'][d - 10] : d === 20 ? '스무날' : d === 30 ? '그믐' : '스무' + ['', '하루', '이틀', '사흘', '나흘', '닷새', '엿새', '이레', '여드레', '아흐레'][d - 20]);
const NAME = { self: '', cannon: '', ram: '충파', breath: '용의 숨결', chain: '연쇄 폭발', item: '벽력부', etc: '그 밖' };
export const srcName = (k) => (WEAPONS[k] ? (G.stat.evo.includes(k) ? WEAPONS[k].evo.n : WEAPONS[k].n) : NAME[k] || PASSIVES[k]?.n || k);
const josa = (s, a, b) => s + (jong(s) ? a : b);

export function write(win) {
  const r = new Rng(G.seed + 7), S = G.stat, st = G.stage % 3; const top = Object.entries(S.dmg).filter(([k]) => WEAPONS[k]).sort((a, b) => b[1] - a[1])[0]; const L = []; const mon = MON[r.i(12)], day = DAY(1 + r.i(29));
  L.push(`${mon} ${day}. ${win ? '맑음.' : ['맑으나 바람이 찼다.', '비바람이 크게 일었다.', '해가 보이지 않았다.'][st]}`);
  L.push(r.pick(['닻을 올리고 등불을 켰다.', '새벽에 배를 띄웠다.', '물때를 살펴 바다로 나갔다.']) + ' ' + (G.kills > 0 ? `귀선 ${num(G.kills)}척을 깨뜨렸다.` : '적을 만나지 못했다.'));
  if (top) L.push(`${josa(srcName(top[0]), '이', '가')} 가장 크게 울었다.` + (S.evo.length ? ` ${josa(WEAPONS[S.evo[0]].evo.n, '이', '가')} 깨어나니 온 바다가 밝았다.` : ''));
  if (S.bosses.length) L.push(`${S.bosses.map((b, i) => (i === S.bosses.length - 1 ? josa(b, '을', '를') : b)).join(', ')} 물 밑으로 돌려보냈다.`); else if (G.stageT > 60) L.push(`${STAGES[st].n}의 물길이 험했다.`);
  if (S.ram > 24) L.push(`뱃머리로 들이받은 것이 ${num(S.ram)}번이다.`); else if (S.maxCombo > 60) L.push(`쉬지 않고 ${num(S.maxCombo)}척을 이어 깨뜨렸다.`); if (S.shrine) L.push('용왕의 제단에 불을 밝히니 물결이 길을 내주었다.');
  if (win) L.push('검은 용이 쓰러지고, 삼켰던 해를 토해 냈다.', '가라앉은 배들이 비로소 잠들었다. 물결이 잔잔하다.'); else L.push(r.pick(['배는 기울었으나 등불은 끝내 꺼지지 않았다.', '물이 갑판을 덮었다. 노 젓는 소리가 끝까지 들렸다.', '용머리가 물에 잠기며 마지막으로 불을 뿜었다.']), r.pick(['다시 떠오를 것이다.', '아직 배 한 척이 남아 있다.', '물이 빠지면 다시 나갈 것이다.'])); return L;
}

export class Diary {
  constructor(root, ui) { this.ui = ui; this.root = el('section#diary.scr', { 'aria-label': '난중일기' }); root.append(this.root); }
  open(win, earned) {
    const S = G.stat, L = write(win); const D = Object.entries(S.dmg).filter(([k, v]) => k !== 'self' && v > 0).sort((a, b) => b[1] - a[1]).slice(0, 7), mx = D.length ? D[0][1] : 1, sum = D.reduce((a, b) => a + b[1], 0) || 1; const sl = seal(win ? '승전' : '귀선', 120, '#b3291a', 'dokdo');
    const fact = (k, v, s) => el('div', null, el('dt', { text: k }), el('dd', null, v, s ? el('small', { text: s }) : null)); const kl = Object.entries(S.kills).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${TYPES[k] ? TYPES[k].name : k} ${num(v)}`).join(', ');
    this.root.replaceChildren(el('div.book', null, el('div.sc', null, el('div.pg.txt', null, el('h2', { text: '난중일기' }), el('div.dt', null, L.map((t, i) => el('p', { text: t, style: { '--i': i } }))), el('div.sl', { style: { '--i': L.length } }, sl.canvas)),
      el('div.pg.rec', null, el('h3', { text: win ? '바다에 아침이 왔다' : '귀선, 물에 잠기다' }), el('dl', null, fact('버틴 시간', mmss(G.runT)), fact('이른 곳', win ? '일식해 너머' : STAGES[G.stage % 3].n + (G.loop ? ` ${G.loop + 1}회차` : '')), fact('격침', num(G.kills)), fact('최고 연파', num(S.maxCombo)), fact('배 단계', G.P.level), fact('난이도', DIFF[G.diff].n)), el('div.dmg', null, D.map(([k, v], i) => el('div', { style: { '--w': (v / mx) * 100 + '%', '--i': i } }, el('img', { src: icon(WEAPONS[k] || PASSIVES[k] || k === 'ram' || k === 'breath' ? k : 'powder', 48, S.evo.includes(k)), alt: '' }), el('span', { text: srcName(k) }), el('i'), el('b', { text: num(v) }), el('small', { text: Math.round((v / sum) * 100) + '%' })))), kl ? el('p.kl', { text: kl }) : null,
        el('div.earn', null, el('img', { src: icon('coin', 64), alt: '' }), el('b', { text: '+' + num(earned) }), el('span', { text: `모은 엽전 ${num(G.save.coins)}닢` })))), el('div.bts', null, el('button.btn.pri', { text: win ? '더 깊은 바다로' : '다시 출항', onclick: () => (win ? this.ui.deeper() : this.ui.again()) }), el('button.btn', { text: '조선소', onclick: () => this.ui.open('yard') }), el('button.btn', { text: '처음으로', onclick: () => this.ui.home() }))));
    this.root.classList.add('on'); sl.draw(); const f = this.root.querySelector('.pri'); if (f && !G.inp.touch) setTimeout(() => f.focus({ preventScroll: true }), 900);
  }
  close() { this.root.classList.remove('on'); }
  get on() { return this.root.classList.contains('on'); }
}
export { N1 };
