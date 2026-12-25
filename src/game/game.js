// 한 판의 흐름: 시작, 갱신, 보스, 다음 바다, 끝
import * as THREE from '../../vendor/three.module.min.js';
import { G, after, tickTimers, hitstop, slowmo, shake, sfx, Waves } from './core.js';
import { U, Lights } from '../gfx/shared.js';
import { setPal, updatePal, Scene } from '../gfx/palette.js';
import { begin, end, put } from './assets.js';
import { updateLoot, drawLoot, updateDebris, drawDebris, drawIsles, updateHaz, updateIsles, dropItem, gainXp } from './world.js';
import { updateEnemies, drawEnemies, updateBullets, drawBullets } from './enemies.js';
import { updateShots, drawShots, drawWeapons, fireAll } from './weapons.js';
import { newLoadout, rollCards, rollChest, takeCard, applyStats, WEAPONS } from './cards.js';
import { Director, STAGES } from './director.js';
import { vortexStep } from './boss.js';
import { clamp, damp, lerp, rnd, TAU, smooth, ease, dist2 } from '../core/math.js';
import { bot } from './bot.js';
import { save } from '../core/save.js';

export const DIFF = [
  { n: '순풍', h: '順風', hp: 0.72, dmg: 0.62, rate: 0.85, coin: 0.8, t: '바람이 등을 민다. 처음이라면 이쪽' }, { n: '격랑', h: '激浪', hp: 1, dmg: 1, rate: 1, coin: 1, t: '거친 물살. 제대로 된 해전' }, { n: '필사즉생', h: '必死則生', hp: 1.4, dmg: 1.45, rate: 1.22, coin: 1.6, t: '죽고자 하면 살 것이다' },
];
const newStat = () => ({ dmg: {}, kills: {}, taken: 0, dash: 0, ram: 0, breath: 0, dodge: 0, shrine: 0, evo: [], maxCombo: 0, bosses: [], t: 0 });
G.stat = newStat(); G.D = DIFF[1]; G.dir = new Director(); G.seed = 1; G.loop = 0; G.dark = 0;

export function clearWorld(all = true) {
  for (const e of G.en) if (e.dispose) e.dispose(); G.en.length = 0; G.shots.length = 0; G.bul.length = 0; G.haz.length = 0; G.timers.length = 0; if (all) { G.souls.length = 0; G.picks.length = 0; } G.debris.length = 0; G.wrecks.length = 0; G.isles.length = 0; G.icx = NaN; G.boss = null; Waves.vortex.d = 0; Waves.vortex.tgt = 0; G.dark = 0; G.dir.shr = null; if (G.E) G.E.surf.clear();
}
export function startRun(diff = 1) {
  clearWorld(); if (G.save) delete G.save.run; G.told = 0; G.bonus = 0; G.D = DIFF[diff]; G.diff = diff; G.stat = newStat(); G.kills = 0; G.coins = 0; G.combo = 0; G.runT = 0; G.stage = 0; G.loop = 0; G.over = 0; G.win = 0; G.dying = 0; G.seed = Math.floor(rnd(1e6)); G.isleP = 0.3; newLoadout(); G.P.reset(); G.P.hp = G.P.S.hp; G.P.dashN = G.P.S.ramN; G.E.fx.gray = 0; G.lvLock = false; G.cardQ = 0; G.paid = 0; G.counted = 0; G.kc = {}; G.stageT = 0; G.flash = 0; G.slowT = 0; G.slow = 1; G.hs = 0; G.grayT = 0; G.blurT = 0; G.inp && G.inp.clear();
}
// 둘째 바다부터는 들어설 때의 배를 적어 둔다. 창을 닫거나 화면이 끊겨도 그 바다 어귀에서 잇는다
const LOG = ['diff', 'stage', 'loop', 'runT', 'kills', 'coins', 'paid', 'told', 'bonus', 'counted'], SHIP = ['ramLv', 'brLv', 'level', 'xp', 'hp', 'gauge', 'revived', 'rr'];
const pick = (o, K) => Object.fromEntries(K.map((k) => [k, o[k] || 0]));
function moor() { if (!G.save || (G.bot && !G.botUi)) return; const P = G.P; G.save.run = JSON.parse(JSON.stringify({ g: pick(G, LOG), p: pick(P, SHIP), wp: P.wp.map((w) => pick(w, ['id', 'lv', 'evo'])), ps: P.ps.map((p) => pick(p, ['id', 'lv'])), stat: G.stat, kc: G.kc })); save(); }
const unmoor = () => { if (G.save && G.save.run) { delete G.save.run; save(); } };
export function sailOn(r) {
  startRun(r.g.diff); const P = G.P; Object.assign(G, r.g); G.stat = { ...newStat(), ...r.stat }; G.kc = { ...r.kc }; Object.assign(P, r.p); P.wp = r.wp.map((w) => ({ ...w, t: 0 })); P.ps = r.ps.map((p) => ({ ...p })); if (!P.wp.length || P.wp.some((w) => !WEAPONS[w.id])) throw new Error('적어 둔 배를 읽지 못했다'); applyStats(); P.hp = clamp(r.p.hp, 1, P.S.hp); P.dashN = P.S.ramN;
}
export function startStage(i, quick = false) {
  const S = STAGES[i % 3]; G.stage = i; G.stageT = 0; clearWorld(false); G.isleP = [0.30, 0.26, 0.30][i % 3]; setPal(S.pal, quick ? 0 : 2.5); G.P.inv = 2.5; G.dir.on = false; if (G.au) G.au.music(S.mus); G.ui.stage(S, i); after(quick ? 1.2 : 3.2, () => { if (!G.over) G.dir.start(i); }); if (i > 0) moor();
}
G.levelUp = () => { sfx('level'); G.fx.glow(2, G.P.x, 4, G.P.z, 0, 0, 0, 0.7, 4, 22, [2, 1.5, 0.5]); G.cardQ++; };
function openCards() { G.cardQ--; const L = rollCards(3); if (G.bot && !G.botUi) { takeCard(bot.pick(L)); return; } G.mode = 'card'; G.ui.cards(L); }
G.openChest = () => { const L = rollChest(); if ((G.bot && !G.botUi) || G.win) { for (const c of L) takeCard(c); return; } G.mode = 'card'; G.ui.chest(L); };
G.pickDone = () => { G.mode = 'play'; if (G.au) G.au.duck(0); G.inp.clear(); G.P.inv = Math.max(G.P.inv, 0.9); };
G.bossIntro = (S) => { G.ui.warn(S.bn); sfx('horn', { rate: 0.6 }); if (G.au) G.au.music('boss' + (G.stage % 3)); for (const e of G.en) if (!e.boss && !e.prop && !e.elite) { after(rnd(0.2, 2.4), () => { if (!e.dead) { e.xpv = Math.ceil(e.xpv * 0.5); G.hit(e, 1e9, { src: 'self' }); } }); } };
G.bossShow = (e, S) => { G.ui.boss(e); if (G.bot && !G.botUi) return; G.lvLock = true; const t0 = G.t; let a0 = Math.atan2(e.x - G.P.x, e.z - G.P.z); G.cam.cine((t) => { const P = G.P; const q = e.W ? e.W.p : { x: e.x, y: e.y + 14, z: e.z }; a0 = Math.atan2(q.x - P.x, q.z - P.z); const s = Math.sin(a0 + 0.45), c = Math.cos(a0 + 0.45), k = e.W ? 46 : 62; return { p: [q.x - s * (k - t * 3), 9 + t * 2.2, q.z - c * (k - t * 3)], l: [q.x, Math.max(6, q.y), q.z], f: 48 }; }, 0.7); G.P.inv = 4.5; G.cineT = 2.9; after(2.7, () => { G.cam.release(0.9); G.lvLock = false; }); void t0; };
G.bossDown = (e) => { G.stat.bosses.push(e.T.name); G.ui.boss(null); if (G.au) G.au.music('calm'); G.ui.kill(e.T); G.P.inv = 9; G.dir.on = false; if (e.serp && G.dir.i % 3 === 2) return; after(6.5, () => { for (const s of G.souls) s.m = 0.01; for (const s of G.picks) if (s.k === 'coin') s.m = 0.01; }); after(10.5, () => nextSea()); };
function nextSea() { if (G.over) return; if (G.mode === 'card' || G.cardQ > 0 || G.picks.some((p) => p.k === 'chest')) { for (const p of G.picks) if (p.k === 'chest') p.m = Math.max(p.m, 0.01); after(0.6, nextSea); return; } const i = G.dir.i + 1; G.boss = null; G.P.heal(G.P.S.hp * 0.35); G.ui.wipe(() => { startStage(i, false); setPal(STAGES[i % 3].pal, 0); G.cam.snap(); }); }
// 흑룡이 쓰러진 뒤
G.ending = () => { unmoor(); G.lvLock = true; G.dark = 0; G.boss = null; G.win = 1; G.flash = 2.2; for (const s of G.souls) s.m = 0.01; sfx('gong'); setPal('dawn', 6); if (G.au) G.au.music('dawn'); G.P.inv = 99; G.dir.on = false; if (G.bot) { G.mode = 'over'; return; } after(2.2, () => G.ui.ending()); };
G.gameOver = () => { const P = G.P; if (P.dead) return; unmoor(); P.dead = true; P.hp = 0; G.over = 1; G.dying = 0.001; slowmo(0.22, 1.6); hitstop(0.15); shake(1); sfx('sink'); G.bul.length = 0; if (G.au) G.au.music('dirge'); G.ui.boss(null); for (let i = 0; i < 11; i++) after(i * 0.17, () => { const q = P.toW(rnd(-4, 4), rnd(2, 7), rnd(-10, 10)); G.fx.explode(q.x, q.y, q.z, rnd(0.9, 2)); sfx('boom', { vol: 0.7, rate: rnd(0.7, 1.1) }); shake(0.3); }); after(3.4, () => { G.mode = 'over'; if (!G.bot) G.ui.result(false); }); };

// ---------------- 한 걸음
export function sim(dt) {
  const P = G.P; G.t += dt; G.runT += dt; G.stat.t += dt; tickTimers(dt); if (G.mode !== 'play' && G.mode !== 'cine') return;
  if (!P.dead) { if (G.bot) bot.drive(dt); P.update(dt); fireAll(dt); } else { G.dying += dt; P.y -= dt * 1.1 * Math.min(3, G.dying); P.pit = damp(P.pit, 0.34, 0.6, dt); P.rol = damp(P.rol, 0.3, 0.5, dt); P.x += P.vx * dt * 0.3; P.z += P.vz * dt * 0.3; P.vx *= Math.exp(-dt); P.vz *= Math.exp(-dt); if (rnd() < dt * 14) { const q = P.toW(rnd(-4, 4), 5, rnd(-10, 8)); G.fx.puff(1, q.x, Math.max(1, q.y), q.z, 0, rnd(4, 8), 0, 0.9, 1, 3.4, [1, 0.42, 0.08], [0.08, 0.07, 0.07], 0.8, -4); G.E.surf.foam(q.x, q.z, 6, 6, 0, 0.4, 0.5); } P.ship.u.uFx.value.y = smooth(2.2, 4.2, G.dying); }
  if (G.au && (G.heatT = (G.heatT || 0) - dt) < 0) { G.heatT = 0.4; let n = 0; for (const e of G.en) if (!e.prop) { const d = Math.hypot(e.x - P.x, e.z - P.z); if (d < 95) n += (e.elite ? 4 : 1) * (d < 45 ? 1.4 : 0.8); } G.au.heat(clamp(0.12 + n / 38 + Math.min(0.22, G.combo / 160) + (P.hp < P.S.hp * 0.3 ? 0.12 : 0) + G.stageT / 900)); }
  G.dir.update(dt); updateEnemies(dt); updateShots(dt); updateBullets(dt); updateHaz(dt); updateLoot(dt); updateDebris(dt); vortexStep(dt); if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) G.combo = 0; } if (G.combo > G.stat.maxCombo) G.stat.maxCombo = G.combo;
  if (G.cardQ > 0 && G.mode === 'play' && !P.dead && !G.win && !G.cam.shot) openCards();
}
export function tick(rdt) {
  rdt = Math.min(rdt, 0.05); let dt = rdt * G.ts; if (G.slowT > 0) { G.slowT -= rdt; dt *= G.slow; if (G.slowT <= 0) G.slow = 1; } if (G.hs > 0) { G.hs -= rdt; dt *= 0.04; } const run = G.mode === 'play' || G.mode === 'cine' || G.mode === 'title' || G.mode === 'over' || G.mode === 'end'; if (!run) dt = 0;
  if (dt > 0) { if (G.mode === 'title') { G.t += dt; tickTimers(dt); G.titleStep && G.titleStep(dt); } else sim(dt); } G.dt = dt; return dt;
}
// 그리지 않고 흐르기만 하는 것들: 색조, 물결, 번쩍임, 카메라
export function flow(dt, rdt) {
  const E = G.E, P = G.P; U.uTime.value += dt; U.uNear.value.set(12, G.cam.shot ? 0 : 27); updatePal(E, rdt); E.fx.exposure *= 1 - 0.24 * (G.darkV = damp(G.darkV || 0, G.dark, 1.5, rdt)); Waves.update(dt); G.flash = Math.max(0, G.flash - rdt * (G.flash > 1 ? 2.2 : 4.5)); U.uFlash.value = G.flash * (G.opt.flash === 0 ? 0.3 : 1) * (0.65 + 0.35 * Math.sin(G.t * (G.opt.flash === 0 ? 0 : 90))); E.fx.hurt = damp(E.fx.hurt, P.dead ? 0.5 : P.hp < P.S.hp * 0.3 && G.mode === 'play' ? 0.34 + 0.12 * Math.sin(G.t * 5) : 0, 2.6, rdt); E.fx.blur = damp(E.fx.blur, G.blurT || (P.dashT > 0 && G.mode === 'play' ? 0.026 : 0), 9, rdt); E.fx.gray = damp(E.fx.gray, G.grayT || 0, 3, rdt);
  G.cam.update(dt, rdt); G.fx.update(dt);
}
export function render(dt, rdt) {
  const E = G.E, P = G.P; flow(dt, rdt); begin(); P.draw(dt); if (G.mode === 'title' && G.titleDraw) G.titleDraw(dt); drawIsles(); drawEnemies(dt); drawShots(); drawBullets(); if (G.mode !== 'title') drawWeapons(dt); drawLoot(); drawDebris(); G.dir.draw(dt); end(); G.fx.flush(); E.focus.set(P.x, 0, P.z); E.render(dt);
}
export { STAGES, Scene, put, Lights, lerp, clamp, ease, TAU, THREE, dist2, updateIsles, gainXp, dropItem };
