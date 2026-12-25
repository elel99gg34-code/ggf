// 물때를 짜는 이: 스테이지 시간표, 습격, 사건
import { G, after, sfx, sfxAt, shake, Waves } from './core.js';
import { spawn, alive, TYPES } from './enemies.js';
import { warnCircle, dropItem, dropCoins, dropSouls } from './world.js';
import { spawnFlagship, spawnImugi, spawnDragon, spawnYoung, strike } from './boss.js';
import { DECAL as D } from '../gfx/surface.js';
import { put } from './assets.js';
import { Lights } from '../gfx/shared.js';
import { clamp, lerp, rnd, TAU, dist2, damp } from '../core/math.js';

export const STAGES = [
  { n: '월하해', h: '月下海', s: '달빛 아래 첫 귀선이 떠오른다', pal: 'moon', T: 180, boss: spawnFlagship, bn: '백골대장선', rate: [0.95, 2.9], hp: [1, 2.0], dm: [0.9, 1.05], mus: 'moon' },
  { n: '뇌우해', h: '雷雨海', s: '벼락이 치는 바다에 비늘이 번뜩인다', pal: 'storm', T: 200, boss: spawnImugi, bn: '이무기', rate: [2.7, 4.6], hp: [2.2, 4.4], dm: [1.1, 1.3], mus: 'storm' },
  { n: '일식해', h: '日蝕海', s: '해를 삼킨 것이 저 너머에 있다', pal: 'eclipse', T: 205, boss: spawnDragon, bn: '흑룡', rate: [4.2, 6.6], hp: [4.6, 9.0], dm: [1.35, 1.65], mus: 'eclipse' },
];
const COST = { skiff: 1, drowned: 1.1, jelly: 0.8, fireship: 1.9, gunner: 3.6, shaman: 6, armored: 7.5 };
const at = (ang, d) => [G.P.x + Math.sin(ang) * d, G.P.z + Math.cos(ang) * d];
const front = () => G.P.h + (rnd() < 0.72 ? rnd(-1.15, 1.15) : rnd(-Math.PI, Math.PI));

export class Director {
  start(i) { this.i = i; this.S = STAGES[i % 3]; this.t = 0; this.bud = 3; this.q = this.plan(i % 3); this.boss = 0; this.crT = rnd(18, 30); this.stT = 12; this.on = true; this.shr = null; G.hpMul = this.S.hp[0]; G.dmgMul = this.S.dm[0]; G.spMul = 1; G.rate = 1; }
  // 시간표: [초, 할 일]
  plan(i) {
    const s = this, F = (n, type = 'skiff', gap = 9) => () => s.vee(n, type, gap); const L = [];
    if (i === 0) L.push([0.6, F(5)], [7, F(5)], [16, F(7)], [27, () => s.line('gunner', 1)], [40, () => s.jelly(10)], [52, () => s.elite('skiff')], [64, () => s.fire(3)], [76, () => s.shrine()], [92, () => s.line('gunner', 3)], [106, () => s.deep(8)], [120, () => s.ring('skiff', 18)], [134, () => s.treasure()], [148, () => s.elite('gunner')], [160, () => s.fire(5)], [168, F(11)]);
    else if (i === 1) L.push([2, F(9)], [14, () => s.one('armored')], [28, () => s.line('gunner', 3)], [42, () => s.elite('fireship')], [54, () => s.one('shaman')], [66, () => s.deep(12)], [78, () => s.shrine()], [96, () => s.young()], [118, () => s.ring('skiff', 24)], [128, () => s.treasure()], [142, () => s.line('armored', 2)], [156, () => s.elite('shaman')], [168, () => s.fire(8)], [182, () => s.line('gunner', 5)]);
    else L.push([2, () => s.ring('skiff', 22)], [16, () => s.line('armored', 2)], [30, () => s.fire(7)], [42, () => s.elite('armored')], [56, () => s.line('shaman', 2)], [68, () => s.young()], [84, () => s.shrine()], [100, () => s.line('gunner', 6)], [112, () => s.ring('fireship', 12)], [126, () => s.treasure()], [138, () => s.elite('gunner')], [150, () => { s.young(); after(4, () => s.young()); }], [170, () => s.line('armored', 3)], [184, () => s.ring('skiff', 30)]);
    return L;
  }
  say(a, b) { G.ui.toast(a, b); }
  vee(n, type = 'skiff', gap = 9, a = front()) { const d = this.i === 0 && this.t < 34 ? rnd(80, 92) : rnd(122, 140), [x, z] = at(a, d), h = a + Math.PI, s = Math.sin(h), c = Math.cos(h); for (let i = 0; i < n; i++) { const k = Math.ceil(i / 2), sd = i & 1 ? 1 : -1; const ox = sd * k * gap, oz = -k * gap * 0.8; spawn(type, x + c * ox + s * oz, z - s * ox + c * oz, { h, form: [c * ox * 0.6, -s * ox * 0.6] }); } }
  line(type, n) { const a = front(), d = rnd(118, 136), h = a + Math.PI / 2; for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 27, [x, z] = at(a, d); spawn(type, x + Math.sin(h) * o, z + Math.cos(h) * o); } }
  one(type) { this.line(type, 1); this.say(type === 'armored' ? '철갑귀선 출현' : '무당귀선 출현', type === 'armored' ? '앞은 철벽이다. 옆을 노려라' : '먼저 가라앉혀라. 귀선을 되살린다'); }
  fire(n) { const a = front(); for (let i = 0; i < n; i++) { const [x, z] = at(a + (i - n / 2) * 0.13, rnd(112, 138)); spawn('fireship', x, z); } if (!this.sf) { this.sf = 1; this.say('화공귀선이 달려든다', '멀리서 터뜨리면 적이 휘말린다'); } }
  deep(n) { for (let i = 0; i < n; i++) after(i * 0.12, () => { const [x, z] = at(rnd(TAU), rnd(36, 58)); spawn('drowned', x, z); G.fx.splash(x, z, 0, 0.9, [0.7, 0.95, 0.88], [0.2, 0.4, 0.38]); }); if (!this.sd) { this.sd = 1; this.say('물귀신이 배를 붙잡는다', '돌진으로 떨쳐 내라'); } }
  jelly(n) { const a = G.P.h + rnd(-0.6, 0.6), [cx, cz] = at(a, 95); for (let i = 0; i < n; i++) spawn('jelly', cx + rnd(-34, 34), cz + rnd(-26, 26)); }
  ring(type, n) { this.say('포위당했다', '한쪽을 들이받아 뚫어라'); sfx('horn', { rate: 0.9 }); const g = Math.floor(rnd(n)); for (let i = 0; i < n; i++) { if (Math.abs(i - g) < 1) continue; const [x, z] = at((i / n) * TAU, 78); spawn(type, x, z); } }
  elite(type) { const a = G.P.h + rnd(-0.8, 0.8), [x, z] = at(a, 118); spawn(type, x, z, { elite: true }); for (let i = 0; i < 4; i++) spawn('skiff', x + rnd(-18, 18), z + rnd(-18, 18)); const nm = { skiff: '돌격귀장', gunner: '포격귀장', fireship: '화염귀장', armored: '철갑귀장', shaman: '만신귀장' }[type]; this.say(`${nm} 출현`, '가라앉히면 보물궤를 떨군다'); sfx('gongS'); G.ui.foe(nm); }
  treasure() { const [x, z] = at(G.P.h + rnd(-0.5, 0.5), 74); spawn('treasure', x, z); this.say('도깨비 보물배다', '달아나기 전에 잡아라'); sfx('laugh'); }
  young() { spawnYoung(); this.say('물 밑에 새끼 이무기가 있다', '물에 비친 그림자를 살펴라'); sfx('dragonroar', { rate: 1.6, vol: 0.6 }); }
  // 용왕의 제단: 머물러 점거하면 보상
  shrine() { const [x, z] = at(G.P.h + rnd(-0.5, 0.5), 100); const o = { x, z, r: 23, k: 0, t: 0, gone: 1 }; this.shr = o; this.say('용왕의 제단이 떠올랐다', '원 안에 머물러 등불을 밝혀라'); sfx('bell'); G.isles = G.isles.filter((i) => dist2(i.x, i.z, x, z) > (i.r + 30) ** 2 || i.fix); }
  shrineStep(dt) {
    const o = this.shr; if (!o) return; o.t += dt; const P = G.P; const d2 = dist2(P.x, P.z, o.x, o.z), inn = d2 < o.r * o.r; o.gone = damp(o.gone, o.done ? 1 : 0, 2.4, dt); if (!o.done) { o.k = clamp(o.k + (inn ? dt / 9 : -dt / 26)); if (inn && rnd() < dt * 8) G.fx.glow(4, o.x + rnd(-14, 14), 1, o.z + rnd(-14, 14), 0, rnd(5, 11), 0, 1.2, 1.4, 0.4, [2, 1.3, 0.4], [1, 0.4, 0.1], 0.4, -3); if (inn && (o.wv = (o.wv || 0) - dt) <= 0) { o.wv = 3.2; const n = 4 + Math.min(this.i, 3) * 3; for (let i = 0; i < n; i++) { const a = rnd(TAU); spawn(rnd() < 0.3 ? 'drowned' : 'skiff', o.x + Math.sin(a) * 74, o.z + Math.cos(a) * 74); } }
      if (o.k >= 1) { o.done = o.t; sfx('gong'); G.fx.glow(2, o.x, 5, o.z, 0, 0, 0, 1, 5, 40, [2, 1.5, 0.5]); shake(0.4); Waves.ring(o.x, o.z, 2, 36, 1.6, 4); this.say('제단에 불이 밝았다', '용왕이 은혜를 내린다'); P.heal(P.S.hp * 0.25); P.gauge = 1; G.stat.shrine++; dropItem('chest', o.x, o.z + 11); dropCoins(o.x, o.z, 14); } else if (o.t > 60 && !inn) { o.done = o.t; o.fail = 1; this.say('제단이 가라앉았다', ''); } }
    // 석등과 부딪히지 않게
    if (d2 < 60) { const d = Math.sqrt(d2) || 1; P.x = o.x + ((P.x - o.x) / d) * 7.8; P.z = o.z + ((P.z - o.z) / d) * 7.8; } if (o.done && o.t - o.done > 3) this.shr = null; }
  draw(dt) { const o = this.shr; if (!o) return; const k = 1 - o.gone; put('shrine', o.x, -7 * o.gone, o.z, 0.4, 0, 0, 1, 0, clamp(o.gone * 1.1)); if (o.gone < 0.7) { G.E.surf.decal(D.SHRINE, o.x, o.z, o.r, o.r, 0, [1.7 * k, 1.1 * k, 0.4 * k], o.done ? 1 : o.k); Lights.add(o.x, 6, o.z, 40, 1.8 * k * (0.5 + o.k), 1.1 * k * (0.5 + o.k), 0.35 * k, 2); G.fx.sprite(0, o.x, 4.8, o.z, 4 + o.k * 5, 1.4, 0.8, 0.25, k * (0.4 + o.k)); G.fx.seg(o.x, 6, o.z, G.fx.t, o.x, 60, o.z, G.fx.t, 0.09, 1.2, 1.2, 0.7 * k, 0.5 * k, 0.2 * k, 0); } }
  update(dt) {
    if (!this.on) return; this.shrineStep(dt); const S = this.S; if (this.boss) return; this.t += dt; G.stageT = this.t; const u = clamp(this.t / S.T), L = G.loop || 0; G.hpMul = lerp(S.hp[0], S.hp[1], u) * (1 + L * 1.6) * G.D.hp; G.dmgMul = lerp(S.dm[0], S.dm[1], u) * (1 + L * 0.35); G.spMul = 1 + L * 0.06; G.rate = G.D.rate;
    while (this.q.length && this.q[0][0] <= this.t) this.q.shift()[1](); if (this.t > S.T) { this.callBoss(); return; }
    const n = alive(), cap = 62 + Math.min(this.i, 3) * 8; this.bud += lerp(S.rate[0], S.rate[1], u) * G.D.rate * (1 + L * 0.3) * dt * (n < 6 ? 1.7 : 1); if (n < cap && this.bud > 4.5 && (this.gt = (this.gt || 0) - dt) <= 0) { this.gt = rnd(1.0, 2.4); this.group(); }
    // 보급 상자
    this.crT -= dt; if (this.crT <= 0) { this.crT = rnd(26, 40); const [x, z] = at(G.P.h + rnd(-0.9, 0.9), rnd(70, 105)); spawn('crate', x, z, { h: rnd(TAU) }); }
    // 뇌우해의 벼락
    if (this.i % 3 === 1) { this.stT -= dt; if (this.stT <= 0) { this.stT = rnd(4.5, 8); const P = G.P; strike(P.x + P.vx * 1.1 + rnd(-26, 26), P.z + P.vz * 1.1 + rnd(-26, 26)); if (rnd() < 0.6) strike(P.x + rnd(-60, 60), P.z + rnd(-60, 60)); } }
  }
  group() {
    const i = this.i, t = this.t; const W = [['skiff', 10]]; if (i > 0 || t > 30) W.push(['gunner', 3 + i]); if (i > 0 || t > 66) W.push(['fireship', 3.2 + i]); if (i > 0 || t > 100) W.push(['drowned', 2.5]); if (t > 40) W.push(['jelly', 1.4]); if (i > 0 && t > 16) W.push(['armored', 0.9 + i * 0.5]); if (i > 0 && t > 60) W.push(['shaman', 0.7 + i * 0.2]);
    const top = W.filter((w) => COST[w[0]] <= this.bud + 0.5); let s = 0; for (const w of top) s += w[1]; let r = rnd(s), k = 0; while (k < top.length - 1 && (r -= top[k][1]) > 0) k++; const ty = top[k][0], c = COST[ty]; const n = Math.max(1, Math.min(ty === 'skiff' ? 9 : ty === 'drowned' ? 7 : ty === 'jelly' ? 7 : ty === 'fireship' ? 5 : 3, Math.floor(this.bud / c))); this.bud -= n * c;
    if (ty === 'skiff') this.vee(n); else if (ty === 'jelly') this.jelly(n); else if (ty === 'drowned') { for (let q = 0; q < n; q++) { const [x, z] = at(rnd(TAU), rnd(52, 80)); spawn('drowned', x, z); } } else { const a = front(); for (let q = 0; q < n; q++) { const [x, z] = at(a + (q - n / 2) * 0.17, rnd(116, 138)); spawn(ty, x, z); } }
  }
  callBoss() { this.boss = 1; G.bossIntro(this.S); after(3.4, () => { if (G.mode === 'over') return; const e = this.S.boss(); G.boss = e; this.boss = 2; G.bossShow(e, this.S); }); }
}
export { TYPES };
