// 귀선 함대: 종류별 행동, 피격과 침몰
import { G, after, floatShip, body, hitstop, shake, sfx, sfxAt, capCap, capDist, Waves } from './core.js';
import { put } from './assets.js';
import { DECAL as D } from '../gfx/surface.js';
import { Lights } from '../gfx/shared.js';
import { dropSouls, dropCoins, dropItem, planks, wreck, isleHit, warnLine, warnCircle, field, foeBlast, blast } from './world.js';
import { clamp, damp, lerp, dist2, rnd, angDiff, turnTo, TAU, smooth, noise1 } from '../core/math.js';

export const TYPES = {
  skiff: { inst: 'skiff', name: '조각귀선', hp: 18, L: 4.9, B: 1.9, sp: 13.4, turn: 2.0, xp: 1, coin: 0.10, dmg: 6, m: 1 },
  gunner: { inst: 'gunner', name: '사수귀선', hp: 74, L: 8.8, B: 3.0, sp: 9.5, turn: 0.85, xp: 5, coin: 0.5, dmg: 8, m: 4 },
  fireship: { inst: 'fireship', name: '화공귀선', hp: 30, L: 5.8, B: 2.2, sp: 13, turn: 1.0, xp: 2, coin: 0.18, dmg: 18, m: 1.5 },
  armored: { inst: 'armored', name: '철갑귀선', hp: 270, L: 10.5, B: 4.3, sp: 9, turn: 0.62, xp: 14, coin: 2, dmg: 14, m: 10, big: 1 },
  shaman: { inst: 'shaman', name: '무당귀선', hp: 135, L: 7.4, B: 3.1, sp: 10.5, turn: 1.0, xp: 12, coin: 1.6, dmg: 8, m: 4, big: 1 },
  drowned: { inst: 'drowned', name: '물귀신', hp: 16, L: 1.4, B: 1.3, sp: 10.5, turn: 3.2, xp: 1, coin: 0.05, dmg: 3, m: 0.4 },
  jelly: { inst: 'jelly', name: '독해파리', hp: 12, L: 1.5, B: 1.5, sp: 1.8, turn: 1, xp: 1, coin: 0.06, dmg: 10, m: 0.4 },
  treasure: { inst: 'treasure', name: '도깨비 보물배', hp: 340, L: 5.6, B: 2.7, sp: 16.8, turn: 1.4, xp: 14, coin: 0, dmg: 0, m: 3, big: 1 },
  crate: { inst: 'crate', name: '보급품', hp: 1, L: 1.5, B: 1.5, sp: 0, turn: 0, xp: 0, coin: 0, dmg: 0, m: 0.3, prop: true },
};
let uid = 1;
export function spawn(type, x, z, o = {}) {
  const T = TYPES[type]; const el = o.elite ? 1 : 0, s = (o.s || 1) * (el ? 1.32 : 1); const e = Object.assign(body(x, z, o.h ?? Math.atan2(G.P.x - x, G.P.z - z), T.L * s, T.B * s), { id: uid++, type, T, s, elite: el, sp: T.sp * 0.6, fl: 0, gone: T.prop ? 0 : 1, seed: rnd(), st: o.st || 'go', t: rnd(2), cd: rnd(0.6, 2.2), sx: 0, sz: 0, stun: 0, dirS: rnd() < 0.5 ? 1 : -1, big: T.big || el, prop: T.prop, acc: 0, accT: 0, life: 0, xpv: Math.round(T.xp * (el ? 7 : 1)), tint: el ? [1.55, 0.92, 0.72] : null, spm: (o.spm || 1) * (el ? 1.1 : 1) * rnd(0.93, 1.07), dm: (el ? 1.4 : 1) * (G.dmgMul || 1), form: o.form || null });
  e.hp = e.max = T.prop ? 1 : T.hp * (G.hpMul || 1) * (el ? 7.5 : 1) * (o.hpk || 1); G.en.push(e); return e;
}
G.touch = (e, x, z, r) => (e.touch ? e.touch(x, z, r) : capDist(e, x, z) < r);
G.pdist = (x, z) => { const P = G.P; const s = Math.sin(P.h), c = Math.cos(P.h), dx = x - P.x, dz = z - P.z; const k = clamp(dx * s + dz * c, -8.4, 8.8); return Math.hypot(dx - s * k, dz - c * k) - 3.0; };
// 좁은 몸통: 포격과 탄환은 배 끝을 스쳐도 봐준다
G.pcore = (x, z, L = 4.8, R = 1.8) => { const P = G.P; const s = Math.sin(P.h), c = Math.cos(P.h), dx = x - P.x, dz = z - P.z; const k = clamp(dx * s + dz * c, -L, L); return Math.hypot(dx - s * k, dz - c * k) - R; };
export const alive = () => { let n = 0; for (const e of G.en) if (!e.prop) n++; return n; };

// ---------------- 피해
let nf = 0, nfT = 0;
G.hit = (e, d, o = {}) => {
  if (e.dead || e.safe) return 0; if (e.prop) { if (o.dot && rnd() > 0.2) return 0; breakProp(e); return 0; }
  const S = G.P.S; d *= S.dmg; let crit = false, block = false; if (!o.dot) { crit = !!o.crit || rnd() < S.crit + (o.critA || 0); if (crit) d *= S.critD; d *= rnd(0.92, 1.08); }
  if (e.type === 'armored' && o.kx !== undefined && e.st !== 'tired' && o.src !== 'breath' && o.src !== 'bolt') { const f = -(o.kx * Math.sin(e.h) + o.kz * Math.cos(e.h)); if (f > 0.55) { d *= 0.15; block = true; crit = false; } }
  if (e.ward > 0) d *= 0.5; if (e.vuln) d *= e.vuln; if (e.mulAt) { const m = e.mulAt(o); d *= m; if (m > 1.2 && !o.dot) crit = true; } if (e.boss && o.src === 'ram') d *= 1.35; if (o.mul) d *= o.mul; d = Math.min(d, e.hp + 1e3); const dd = Math.min(d, Math.max(0, e.hp)); e.hp -= d; if (o.src !== 'self') G.stat.dmg[o.src || 'etc'] = (G.stat.dmg[o.src || 'etc'] || 0) + dd; { const w = (o.dot ? 0.2 : block ? 0.35 : 1) * (e.big || e.boss ? 0.6 : 1); if (G.t - (e.flT || -1) > 0.24 || w < e.fl) { e.fl = Math.max(e.fl, w); if (w > 0.5) e.flT = G.t; } } if (e.onHit) e.onHit(d, o);
  if (o.kx !== undefined && !e.boss) { const k = ((o.kb ?? 5) * S.kb) / e.T.m; e.vx += o.kx * k; e.vz += o.kz * k; }
  if (G.opt.dmgNum) { e.acc += d; const now = G.t; if (now !== nfT) { nfT = now; nf = 0; } if ((crit || (!o.dot && now - e.accT > 0.11) || now - e.accT > 0.42 || e.hp <= 0) && nf < 9 && dist2(e.x, e.z, G.P.x, G.P.z) < 125 * 125) { nf++; const y = (e.hy ?? e.y) + (e.boss ? 9 : 5 + e.B * 0.7); G.fx.num(o.x ?? e.x, y, o.z ?? e.z, e.acc, block ? 4 : crit ? 1 : 0); e.acc = 0; e.accT = now; } }
  if (block && G.t - (e.bT || 0) > 0.25) { e.bT = G.t; sfxAt('clank', e.x, e.z, 0.8, rnd(0.9, 1.1)); for (let i = 0; i < 5; i++) G.fx.glow(0, e.x + Math.sin(e.h) * e.L, e.y + 3, e.z + Math.cos(e.h) * e.L, rnd(-14, 14), rnd(4, 14), rnd(-14, 14), 0.35, 0.12, 0.04, [2.6, 2.2, 1.4], [2, 1, 0.3], 1, 24); }
  if (crit && !o.quiet && G.t - (G.crT || 0) > 0.05) { G.crT = G.t; G.fx.glow(3, o.x ?? e.x, e.y + 4, o.z ?? e.z, 0, 0, 0, 0.2, 2, 5, [3, 1.8, 0.5]); }
  if (e.hp <= 0) kill(e, o); return d;
};
function breakProp(e) { e.dead = true; sfxAt('crate', e.x, e.z); planks(e.x, e.y + 1, e.z, 9, 0, 0, 0, 0.8); G.fx.explode(e.x, e.y + 1.5, e.z, 0.5, [1, 0.7, 0.3], [0.4, 0.35, 0.3]); if (e.onBreak) { e.onBreak(e); return; } const P = G.P, low = P.hp < P.S.hp * 0.5; const r = rnd(); if (r < (low ? 0.6 : 0.34)) dropItem('rice', e.x, e.z); else if (r < 0.68) dropItem('magnet', e.x, e.z); else if (r < 0.88) dropItem('storm', e.x, e.z); else dropCoins(e.x, e.z, 12); if (rnd() < 0.5) dropCoins(e.x, e.z, 4); }
export function kill(e, o = {}) {
  if (e.dead) return; e.dead = true; if (e.onDeath && e.onDeath(o)) return; const fx = G.fx, big = e.big; const T = e.T; G.kills++; G.stat.kills[e.type] = (G.stat.kills[e.type] || 0) + 1; G.combo++; G.comboT = 3.2; const P = G.P;
  P.gauge = Math.min(1, P.gauge + (0.013 + 0.006 * T.xp + (e.elite ? 0.12 : 0)) * P.S.gauge * (P.brT > 0 ? 0.3 : 1)); dropSouls(e.x, e.z, e.xpv); let c = T.coin * (e.elite ? 5 : 1) * (1 + P.S.luck); dropCoins(e.x, e.z, Math.floor(c) + (rnd() < c % 1 ? 1 : 0));
  const kx = (o.kx || 0) * 12, kz = (o.kz || 0) * 12;
  if (e.type === 'drowned') { fx.splash(e.x, e.z, e.y, 0.8); for (let i = 0; i < 3; i++) fx.puff(1, e.x, 1.5, e.z, rnd(-3, 3), rnd(3, 8), rnd(-3, 3), 0.6, 0.5, 1.4, [0.25, 1, 0.62], [0.05, 0.1, 0.12], 1.5, -4); sfxAt('splash', e.x, e.z, 0.5, 1.3); return; }
  if (e.type === 'jelly') { jellyPop(e); return; }
  wreck(e, kx, kz); planks(e.x, e.y + 2, e.z, Math.round(4 + T.L * 0.9), kx, kz, e.type === 'treasure' ? 0 : 1, big ? 1.4 : 1); fx.explode(e.x, e.y + 2.2, e.z, big ? 2.1 : e.type === 'gunner' ? 1.5 : 0.95, e.elite ? [1.0, 0.42, 0.10] : [0.34, 1.0, 0.62], [0.05, 0.10, 0.13]); fx.splash(e.x, e.z, 0, big ? 1.8 : 1.0);
  G.E.surf.foam(e.x, e.z, T.L * 1.4 * e.s, T.L * 1.4 * e.s, 0, 0.9, 1.0); G.E.surf.foam(e.x, e.z, T.L * 0.9, T.L * 0.9, 0, 0, 0, 0, 0.8); Lights.add(e.x, 5, e.z, 30, 0.6, 1.6, 1.0, 1);
  // 풀려나는 넋
  for (let i = fx.n(3 + T.B); i > 0; i--) fx.glow(4, e.x + rnd(-2, 2), e.y + 2, e.z + rnd(-2, 2), rnd(-3, 3), rnd(7, 15), rnd(-3, 3), rnd(0.7, 1.3), 1.4, 0.5, [0.4, 1.8, 1.1], [0.1, 0.8, 0.6], 1.0, -3);
  sfxAt(big ? 'boomBig' : 'boom', e.x, e.z, big ? 1 : 0.75, rnd(0.9, 1.12)); shake(big ? 0.45 : 0.16, e.x, e.z); if (big) { hitstop(0.05); Waves.ring(e.x, e.z, 1.1, 30, 1.3, 3); }
  if (e.type === 'fireship') { const r = 10.5; fx.explode(e.x, 3, e.z, 2.5); warnBoom(e.x, e.z, r); if (e.st === 'charge') foeBlast(e.x, e.z, r * 0.8, T.dmg * e.dm); after(0.05, () => blast(e.x, e.z, r, 46 * Math.max(1, (G.hpMul || 1) * 0.5), { src: 'chain', kb: 16 })); shake(0.5, e.x, e.z); }
  if (e.elite) { dropItem('chest', e.x, e.z); hitstop(0.09); shake(0.6); G.ui.toast('귀장 격침', '보물궤가 떠올랐다'); sfx('gongS'); }
  if (e.type === 'treasure') { dropCoins(e.x, e.z, 60); dropItem('chest', e.x, e.z); G.ui.toast('도깨비 배를 털었다', '엽전이 쏟아진다'); sfx('gongS'); }
}
function warnBoom(x, z, r) { const fx = G.fx; fx.glow(2, x, 1.5, z, 0, 0, 0, 0.5, 3, r * 1.3, [2, 0.9, 0.3]); G.E.surf.foam(x, z, r, r, 0, 1.0, 1.3); Waves.ring(x, z, 1.5, 28, 1.2, 2); }
function jellyPop(e) { const fx = G.fx; e.dead = true; for (let i = 0; i < 8; i++) { const a = rnd(TAU), v = rnd(3, 9); fx.puff(1, e.x, e.y + 1, e.z, Math.sin(a) * v, rnd(2, 8), Math.cos(a) * v, rnd(0.5, 0.9), 0.8, 2.4, [0.9, 0.25, 1.4], [0.16, 0.05, 0.22], 2.4, -2); } fx.glow(2, e.x, 2, e.z, 0, 0, 0, 0.45, 1, 9, [1.4, 0.4, 2.0]); sfxAt('pop', e.x, e.z, 0.8, rnd(0.9, 1.1)); field(e.x, e.z, 5.5, 2.6, { foe: true, dps: 7 * e.dm, col: [0.9, 0.22, 1.3], fire: [0.8, 0.22, 1.2], smoke: [0.14, 0.05, 0.2] }); if (G.pdist(e.x, e.z) < 5) G.P.hurt(e.T.dmg * e.dm, e.x, e.z); }

// ---------------- 적 탄
const BK = { ghost: [0.30, 1.75, 1.05], ink: [0.85, 0.25, 1.7], venom: [1.2, 1.7, 0.22], flame: [2.1, 0.75, 0.16], blood: [2.2, 0.28, 0.30] };
export function bullet(x, z, h, sp, o = {}) { if (G.bul.length > 380) return null; const b = { x, z, y: o.y ?? 3, vx: Math.sin(h) * sp, vz: Math.cos(h) * sp, r: o.r || 0.9, d: (o.d ?? 8) * (G.dmgMul || 1), k: o.k || 'ghost', t: 0, T: o.T || 5, hom: o.hom || 0, acc: o.acc || 0, w: o.w || 0, s: rnd() }; G.bul.push(b); return b; }
export function updateBullets(dt) {
  const P = G.P, fx = G.fx, SF = G.E.surf;
  for (let i = G.bul.length - 1; i >= 0; i--) {
    const b = G.bul[i]; if (!b) continue; b.t += dt; if (b.hom && b.t < 2.6) { const sp = Math.hypot(b.vx, b.vz), h = turnTo(Math.atan2(b.vx, b.vz), Math.atan2(P.x - b.x, P.z - b.z), b.hom * dt); b.vx = Math.sin(h) * sp; b.vz = Math.cos(h) * sp; } if (b.acc) { const k = 1 + b.acc * dt; b.vx *= k; b.vz *= k; } if (b.w) { const c = Math.cos(b.w * dt), s = Math.sin(b.w * dt), vx = b.vx; b.vx = vx * c - b.vz * s; b.vz = vx * s + b.vz * c; }
    b.x += b.vx * dt; b.z += b.vz * dt; const w = Waves.height(b.x, b.z) + 2.3; b.y = damp(b.y, w, 5, dt); let end = b.t > b.T;
    if (!end) for (const o of G.isles) if (dist2(b.x, b.z, o.x, o.z) < o.r * o.r) { end = true; break; } if (!end && !P.dead && G.pcore(b.x, b.z, 7, 2.3) < b.r) { if (P.hurt(b.d, b.x, b.z) || P.dashT <= 0) end = true; else if (!b.dg) { b.dg = 1; G.stat.dodge++; } }
    const c = BK[b.k]; if (end) { fx.glow(1, b.x, b.y, b.z, 0, 0, 0, 0.22, b.r * 1.5, b.r * 3.5, c); for (let q = 0; q < 3; q++) fx.glow(0, b.x, b.y, b.z, rnd(-8, 8), rnd(2, 9), rnd(-8, 8), 0.4, 0.15, 0.05, c, c, 1, 18); if (G.bul[i] === b) G.bul.splice(i, 1); }
  }
}
export function drawBullets() { const fx = G.fx, SF = G.E.surf; for (const b of G.bul) { const c = BK[b.k], s = (b.r / 0.62) * 0.82 * Math.min(1, 0.4 + b.t * 5), k = 0.92 + 0.10 * Math.sin(G.t * 22 + b.s * 40); put('ghostBall', b.x, b.y, b.z, 0, 0, 0, s * k, 0, 0, b.s, 0, c[0] * 0.75 + 0.25, c[1] * 0.75 + 0.25, c[2] * 0.75 + 0.25, 0.75); fx.sprite(0, b.x, b.y, b.z, b.r * 2.6 * k, c[0] * 0.75, c[1] * 0.75, c[2] * 0.75, 0.8); SF.decal(D.GLOW, b.x, b.z, b.r * 3.4, b.r * 3.4, 0, [c[0] * 0.40, c[1] * 0.40, c[2] * 0.40]); if (rnd() < 0.45) { const v = 0.045; fx.seg(b.x - b.vx * v * 2, b.y, b.z - b.vz * v * 2, fx.t - 0.05, b.x, b.y, b.z, fx.t, 0.22, b.r * 0.55, 0.05, c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, 0); } } }

// ---------------- 움직임
function drive(e, tx, tz, dt, sm = 1, tm = 1) {
  let dx = tx - e.x, dz = tz - e.z; const d = Math.hypot(dx, dz) || 1; dx = dx / d + e.sx; dz = dz / d + e.sz; const s = Math.sin(e.h), c = Math.cos(e.h);
  for (const i of G.isles) { const ox = i.x - e.x, oz = i.z - e.z, m = i.r + e.L + 10, d2 = ox * ox + oz * oz; if (d2 < m * m) { const q = Math.sqrt(d2) || 1; if ((ox * s + oz * c) / q > -0.1) { const sd = ox * c - oz * s > 0 ? -1 : 1; const w = 2.4 * (1 - (q - i.r) / (m - i.r)); dx += (oz / q) * sd * w - (ox / q) * w * 0.6; dz += (-ox / q) * sd * w - (oz / q) * w * 0.6; } } }
  const sl = e.stun > 0 ? 0 : 1 - (e.slow || 0); const h0 = e.h; e.h = turnTo(e.h, Math.atan2(dx, dz), e.T.turn * tm * dt * (0.4 + 0.6 * sl)); e.lean = damp(e.lean, clamp(angDiff(h0, e.h) / Math.max(dt, 1e-3) * -0.10, -0.2, 0.2), 4, dt); e.sp = damp(e.sp, e.T.sp * e.spm * (G.spMul || 1) * sm * sl, 1.7, dt); return d;
}
const AI = {
  skiff(e, d, dt) { const P = G.P, ld = clamp(d / 34, 0, 1.6); const wv = d > 26 ? Math.sin(e.t * 1.25 + e.seed * 20) * Math.min(16, d * 0.18) : 0; const nx = (P.z - e.z) / d, nz = -(P.x - e.x) / d; let tx = P.x + P.vx * ld * 0.7 + nx * wv, tz = P.z + P.vz * ld * 0.7 + nz * wv; if (e.form && d > 48) { tx += e.form[0]; tz += e.form[1]; } else if (d > 17) { const l = P.left(), sd = (e.x - P.x) * l[0] + (e.z - P.z) * l[1] > 0 ? 1 : -1, q = clamp((d - 14) / 30) * 15 * sd; tx += l[0] * q; tz += l[1] * q; } drive(e, tx, tz, dt, d < 22 ? 1.4 : 1, d < 14 ? 0.65 : 1); },
  gunner(e, d, dt) {
    const P = G.P, R = 43; const a = Math.atan2(e.x - P.x, e.z - P.z); const q = a + e.dirS * (0.75 - clamp((d - R) / 40, -0.5, 0.7)); drive(e, P.x + P.vx * 1.2 + Math.sin(q) * R, P.z + P.vz * 1.2 + Math.cos(q) * R, dt); e.cd -= dt; const to = Math.atan2(P.x - e.x, P.z - e.z), off = angDiff(e.h, to);
    if (e.aimT > 0) { e.aimT -= dt; const s = e.aimS, L = e.L * 0.6; for (let i = -1; i <= 1; i++) { const p = [e.x + Math.cos(e.h) * s * e.B + Math.sin(e.h) * i * L * 0.6, e.z - Math.sin(e.h) * s * e.B + Math.cos(e.h) * i * L * 0.6]; G.fx.sprite(0, p[0], e.y + 2.3 * e.s, p[1], 1.2 + (0.7 - e.aimT) * 2.2, 0.35, 1.9, 1.1); } if (e.aimT <= 0) { const n = e.elite ? 5 : 3; for (let i = 0; i < n; i++) after(i * 0.15, () => { if (e.dead) return; const t = clamp(Math.hypot(P.x - e.x, P.z - e.z) / 26, 0, 2.2) * 0.75; const h = Math.atan2(P.x + P.vx * t - e.x, P.z + P.vz * t - e.z) + (i - (n - 1) / 2) * 0.10 + rnd(-0.03, 0.03); const o = (i - (n - 1) / 2) * 2.4, bx = e.x + Math.cos(e.h) * s * e.B + Math.sin(e.h) * o, bz = e.z - Math.sin(e.h) * s * e.B + Math.cos(e.h) * o; bullet(bx, bz, h, 25, { d: e.T.dmg * (e.elite ? 1.4 : 1), y: e.y + 2.3, r: e.elite ? 1.15 : 0.9 }); G.fx.muzzle(bx, e.y + 2.4, bz, Math.sin(h), Math.cos(h), 0.8, [0.3, 1, 0.65]); sfxAt('gcannon', e.x, e.z, 0.5, rnd(0.9, 1.1)); e.vr += s * 0.5; }); e.cd = rnd(3.2, 4.6) / (G.rate || 1); } }
    else if (e.cd <= 0 && d < 64 && Math.abs(Math.abs(off) - Math.PI / 2) < 0.75 && !e.gone) { e.aimT = 0.7; e.aimS = off > 0 ? 1 : -1; }
  },
  fireship(e, d, dt) {
    const P = G.P; if (e.st === 'go') { drive(e, P.x + P.vx, P.z + P.vz, dt); if (d < 60 && !e.gone) { e.st = 'light'; e.lt = 0.55; sfxAt('fuse', e.x, e.z, 0.9); } } else if (e.st === 'light') { drive(e, P.x + P.vx, P.z + P.vz, dt, 0.4, 1.6); e.lt -= dt; e.fl = Math.max(e.fl, 0.4 * (Math.sin(e.t * 40) > 0 ? 1 : 0)); if (e.lt <= 0) { e.st = 'charge'; e.lt = 5.2; } } else { const ld = clamp(d / 30, 0, 1); drive(e, P.x + P.vx * ld, P.z + P.vz * ld, dt, 2.0, 0.85); e.lt -= dt; const r = 8.4; G.E.surf.decal(D.RING, e.x, e.z, r, r, e.t, [2.0, 0.5, 0.12], 0, 0.8); if (d < 9 || G.pdist(e.x, e.z) < 3 || e.lt <= 0) { if (P.dashT > 0 && G.pdist(e.x, e.z) < 5) return; G.hit(e, 1e9, { src: 'self' }); } }
    if (rnd() < dt * (e.st === 'charge' ? 26 : 9)) { const s = Math.sin(e.h), c = Math.cos(e.h), o = rnd(-3, 2); G.fx.puff(1, e.x + s * o + rnd(-0.8, 0.8), e.y + 2, e.z + c * o + rnd(-0.8, 0.8), s * e.sp * 0.4, rnd(4, 8), c * e.sp * 0.4, rnd(0.5, 0.9), 0.6, rnd(1.5, 2.6), [1, 0.42, 0.08], [0.12, 0.1, 0.1], 1.2, -5); } if (e.st === 'charge') Lights.add(e.x, 4, e.z, 26, 1.6, 0.7, 0.15, 1);
  },
  armored(e, d, dt) {
    const P = G.P; e.cd -= dt; if (e.st === 'go') { drive(e, P.x, P.z, dt, d < 34 ? 0.3 : 1); if (e.cd <= 0 && d < 74 && d > 14 && !e.gone && Math.abs(angDiff(e.h, Math.atan2(P.x - e.x, P.z - e.z))) < 0.5) { e.st = 'wind'; e.lt = 1.15; sfxAt('horn', e.x, e.z, 0.8); warnLine(e.x, e.z, e.h, 82, e.B * 2 + 3, 1.15, () => { if (!e.dead) { e.st = 'charge'; e.lt = 1.95; sfxAt('ghostroar', e.x, e.z, 0.6, 0.8); } }, { follow: () => [e.x, e.z, e.h], fT: 1 }); } }
    else if (e.st === 'wind') { e.lt -= dt; e.sp = damp(e.sp, 0, 4, dt); if (e.lt > 0.4) e.h = turnTo(e.h, Math.atan2(P.x + P.vx * 0.8 - e.x, P.z + P.vz * 0.8 - e.z), 1.3 * dt); if (e.lt < -0.6) e.st = 'go'; }
    else if (e.st === 'charge') { e.sp = damp(e.sp, 40, 6, dt); e.lt -= dt; e.pit = damp(e.pit, 0.05, 4, dt); if (rnd() < dt * 30) { const sd = rnd() < 0.5 ? 1 : -1, s = Math.sin(e.h), c = Math.cos(e.h); G.fx.puff(2, e.x + s * 9 + c * sd * 4, 0.5, e.z + c * 9 - s * sd * 4, c * sd * 12, rnd(6, 12), -s * sd * 12, 0.8, 0.8, 2.6, [0.95, 0.98, 1], [0.45, 0.68, 0.78], 0.8, 18); } if (e.lt <= 0) { e.st = 'tired'; e.lt = 2.6; } }
    else { e.sp = damp(e.sp, 1, 2, dt); e.lt -= dt; e.vuln = 1.35; if (rnd() < dt * 8) G.fx.puff(0, e.x - Math.sin(e.h) * 5, e.y + 5, e.z - Math.cos(e.h) * 5, 0, rnd(3, 5), 0, 1.2, 0.8, 2.6, [0.6, 0.62, 0.65], [0.2, 0.2, 0.25], 0.8, -1); if (e.lt <= 0) { e.st = 'go'; e.vuln = 0; e.cd = rnd(3, 5); } }
  },
  shaman(e, d, dt) {
    const P = G.P, R = 66, a = Math.atan2(e.x - P.x, e.z - P.z); const q = a + e.dirS * 0.5; drive(e, P.x + Math.sin(q) * R, P.z + Math.cos(q) * R, dt, d < 46 ? 1.35 : 0.9); e.cd -= dt; if (e.ch > 0) { e.ch -= dt; const k = 1 - e.ch / 1.5; G.E.surf.decal(D.SHRINE, e.x, e.z, 40 * k + 4, 40 * k + 4, 0, [1.1, 0.35, 1.7], 0); G.fx.sprite(4, e.x, e.y + 5, e.z, 3 + k * 5, 1.2, 0.4, 2, 1, e.seed); if (e.ch <= 0) { let n = 0; for (const o of G.en) if (o !== e && !o.dead && !o.prop && !o.boss && dist2(o.x, o.z, e.x, e.z) < 44 * 44) { o.hp = Math.min(o.max, o.hp + o.max * 0.35); o.ward = 5; if (n++ < 14) G.fx.seg(e.x, e.y + 5, e.z, G.fx.t, o.x, o.y + 3, o.z, G.fx.t, 0.6, 0.5, 0.05, 1.3, 0.45, 2.2, 0); G.fx.glow(2, o.x, o.y + 3, o.z, 0, 2, 0, 0.7, 1, 6, [1.2, 0.4, 2]); } sfxAt('hex', e.x, e.z, 0.9); if (rnd() < 0.7 && d < 100) for (let i = 0; i < 4; i++) { const b = rnd(TAU), r = rnd(20, 32); const x = P.x + P.vx * 1.5 + Math.sin(b) * r, z = P.z + P.vz * 1.5 + Math.cos(b) * r; after(rnd(0.1, 0.8), () => { spawn('drowned', x, z); G.fx.splash(x, z, 0, 0.9, [0.8, 0.5, 1], [0.3, 0.15, 0.45]); }); } e.cd = rnd(5.5, 7.5); } } else if (e.cd <= 0 && !e.gone) { e.ch = 1.5; sfxAt('bell', e.x, e.z, 0.7); }
    if (rnd() < dt * 5) G.fx.glow(4, e.x + rnd(-2, 2), e.y + 6, e.z + rnd(-2, 2), 0, rnd(3, 6), 0, 1, 0.9, 0.3, [1.2, 0.4, 2], [0.5, 0.1, 1], 0.5, -2);
  },
  drowned(e, d, dt) {
    const P = G.P; if (e.stuck) { P.att++; const w = P.toW(e.lx, 1.0, e.lz); e.x = w.x; e.z = w.z; e.y = w.y - 0.5; e.h = P.h + (e.lx > 0 ? -Math.PI / 2 : Math.PI / 2); e.pit = -0.5; e.stk -= dt; if (e.stk <= 0) { e.stk = 0.5; P.hurt(e.T.dmg * 0.55 * e.dm, e.x, e.z, { dot: true }); if (rnd() < 0.5) G.fx.puff(2, e.x, e.y + 1, e.z, 0, 4, 0, 0.5, 0.3, 0.8, [0.6, 0.9, 0.8], [0.2, 0.4, 0.4], 0.5, 18); } return; }
    drive(e, P.x + P.vx * clamp(d / 20, 0, 1), P.z + P.vz * clamp(d / 20, 0, 1), dt, d < 30 ? 1.35 : 1); if (d < 14 && e.stun <= 0 && P.dashT <= 0 && G.pdist(e.x, e.z) < 1.6 && G.en.reduce((n, o) => n + (o.stuck ? 1 : 0), 0) < 7) { e.stuck = 1; e.stk = 0.5; const s = Math.sin(P.h), c = Math.cos(P.h), dx = e.x - P.x, dz = e.z - P.z; e.lx = (dx * c - dz * s > 0 ? 1 : -1) * 4.7; e.lz = clamp(dx * s + dz * c, -8, 8); sfxAt('grab', e.x, e.z, 0.8, rnd(0.9, 1.2)); }
  },
  jelly(e, d, dt) { const P = G.P; drive(e, P.x, P.z, dt, d < 26 ? 2.2 : 1); if (e.ft > 0) { e.ft -= dt; e.fl = Math.sin(e.t * 45) > 0 ? 0.8 : 0; if (e.ft <= 0) { kill(e); for (let i = 0; i < 6; i++) bullet(e.x, e.z, (i / 6) * TAU + e.seed, 13, { k: 'ink', d: 7, r: 0.75, T: 2.2 }); } } else if (d < 13 && G.pdist(e.x, e.z) < 3.4) { e.ft = 0.42; sfxAt('charge', e.x, e.z, 0.5, 1.4); } if (rnd() < 0.5) G.E.surf.decal(D.GLOW, e.x, e.z, 7, 7, 0, [0.7, 0.2, 1.1]); },
  treasure(e, d, dt) { const P = G.P; e.lifeT = (e.lifeT ?? 32) - dt; const a = Math.atan2(e.x - P.x, e.z - P.z) + Math.sin(e.t * 0.7 + e.seed * 9) * 0.9; drive(e, e.x + Math.sin(a) * 40, e.z + Math.cos(a) * 40, dt, d < 34 ? 1.12 : d > 80 ? 0.45 : 0.85); if (rnd() < dt * 6) G.fx.glow(3, e.x + rnd(-2, 2), e.y + rnd(1, 5), e.z + rnd(-2, 2), 0, 2, 0, 0.6, 0.3, 1.4, [2.4, 1.7, 0.4]); if (e.lifeT <= 0) { e.away = (e.away || 0) + dt; e.gone = Math.min(1, e.away); if (e.away > 1) { e.dead = true; e.quietly = true; G.ui.toast('도깨비가 달아났다', '"나 잡아 봐라!"'); sfx('laugh'); } } },
  crate(e, d, dt) { e.sp = 0; },
};
AI.crate.still = true;

export function updateEnemies(dt) {
  const L = G.en, P = G.P, n = L.length; P.att = 0;
  for (const e of L) { e.sx = 0; e.sz = 0; }
  for (let i = 0; i < n; i++) { const a = L[i]; if (a.boss || a.stuck) continue; for (let j = i + 1; j < n; j++) { const b = L[j]; if (b.boss || b.stuck) continue; const dx = a.x - b.x, dz = a.z - b.z, m = (a.L + b.L) * 0.62 + a.B + b.B; if (dx > m || dx < -m || dz > m || dz < -m) continue; const d2 = dx * dx + dz * dz; if (d2 > m * m || d2 < 1e-4) continue; const d = Math.sqrt(d2), k = (1 - d / m) * 1.5, wa = b.T.m / (a.T.m + b.T.m); a.sx += (dx / d) * k * wa * 2; a.sz += (dz / d) * k * wa * 2; b.sx -= (dx / d) * k * (1 - wa) * 2; b.sz -= (dz / d) * k * (1 - wa) * 2; const mm = a.B + b.B; if (d < mm) { const p = (mm - d) * 0.5; a.x += (dx / d) * p * wa; a.z += (dz / d) * p * wa; b.x -= (dx / d) * p * (1 - wa); b.z -= (dz / d) * p * (1 - wa); } } }
  for (let i = 0; i < L.length; i++) {
    const e = L[i]; if (e.dead) continue; e.t += dt; e.life += dt; e.fl = Math.max(0, e.fl - dt * 7); e.stun = Math.max(0, e.stun - dt); if (e.ward) e.ward = Math.max(0, e.ward - dt); if (e.slow) e.slow = damp(e.slow, 0, 1.4, dt);
    if (e.burn > 0) { e.burn -= dt; e.bk = (e.bk || 0) - dt; if (e.bk <= 0) { e.bk = 0.3; G.hit(e, e.burnD * 0.3, { src: 'breath', dot: true }); if (e.dead) continue; } if (rnd() < dt * 12) { const k = rnd(-0.7, 0.7) * e.L; G.fx.puff(1, e.x + Math.sin(e.h) * k, (e.hy ?? e.y) + 2.5, e.z + Math.cos(e.h) * k, 0, rnd(3, 7), 0, 0.6, 0.5, 1.7, [1, 0.42, 0.08], [0.1, 0.09, 0.09], 1, -5); } }
    if (e.boss) { e.ai(dt); continue; } if (e.gone && e.type !== 'treasure') e.gone = Math.max(0, e.gone - dt * 0.9); const dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz) || 1; AI[e.type](e, d, dt); if (e.dead) continue; if (e.stuck) continue;
    const s = Math.sin(e.h), c = Math.cos(e.h), kd = Math.exp(-3.2 * dt); e.x += (s * e.sp + e.vx) * dt; e.z += (c * e.sp + e.vz) * dt; e.vx *= kd; e.vz *= kd; floatShip(e, dt, 0.8); if (e.type === 'jelly') e.lift = Math.sin(e.t * 2.4) * 0.25; if (e.type === 'drowned') { e.lift = -0.7 + Math.sin(e.t * 4) * 0.18; }
    const q = isleHit(e, e.B + 0.6); if (q) { if (e.type === 'fireship' && e.st === 'charge') { G.hit(e, 1e9, { src: 'self' }); continue; } if (e.st === 'charge') { e.st = 'tired'; e.lt = 3.2; shake(0.4, e.x, e.z); sfxAt('wood', e.x, e.z, 1); planks(e.x, 3, e.z, 8); G.hit(e, e.max * 0.12, { src: 'chain' }); } }
    if (d < e.L + 15 && !P.dead) contact(e, d);
    // 너무 멀어지면 안개 너머에서 다시 나타난다
    if (d > 215 && !e.prop && !e.keep) { const a = P.h + rnd(-1.1, 1.1); e.x = P.x + Math.sin(a) * 125; e.z = P.z + Math.cos(a) * 125; e.gone = 1; e.y = Waves.height(e.x, e.z); } else if (e.prop && d > 330) e.dead = true;
  }
  for (let i = L.length - 1; i >= 0; i--) if (L[i].dead) L.splice(i, 1);
}
function contact(e, d) {
  const P = G.P, k = capCap(P, e); if (k.d > 0.15) return; const f = P.fwd();
  if (P.dashT > 0) {
    if (e.ramId !== P.dashId) { e.ramId = P.dashId; if (e.prop) { breakProp(e); return; } const front = e.type === 'armored' && e.st !== 'tired' && f[0] * Math.sin(e.h) + f[1] * Math.cos(e.h) < -0.55; const dmg = (58 + P.ramLv * 14) * P.S.ram; P.ramHits++; G.stat.ram++; const hx = k.x, hz = k.z; G.fx.explode(hx, 3, hz, e.big ? 1.6 : 1.0, [1, 0.72, 0.3], [0.45, 0.40, 0.36]); G.fx.glow(3, hx, 4, hz, 0, 0, 0, 0.22, 5, 11, [3, 2.4, 1.4]); planks(hx, 3, hz, e.big ? 14 : 7, P.vx, P.vz, 1, 1.2); shake(e.big ? 0.7 : 0.36); hitstop(e.big ? 0.10 : 0.045); sfx('ram', { rate: rnd(0.92, 1.08) + Math.min(0.3, P.ramHits * 0.04), vol: e.big ? 1 : 0.8 }); if (P.ramHits > 1 || e.big) G.fx.num(hx, 9, hz, 'ram', 5);
      G.hit(e, dmg, { src: 'ram', kx: f[0], kz: f[1], kb: 34, mul: front ? 1.6 : 1 }); if (e.dead) { if (P.dashCd > 0) P.dashCd = Math.max(0.05, P.dashCd - 0.45); } else { e.stun = Math.max(e.stun, 0.8); if (e.T.m >= 8) { P.dashT = Math.min(P.dashT, 0.08); P.vx *= 0.45; P.vz *= 0.45; } } }
    if (e.dead) return;
  } else if ((e.ccd || 0) < G.t && !e.gone && e.T.dmg && e.type !== 'jelly' && e.type !== 'drowned' && e.type !== 'fireship') { e.ccd = G.t + 1.15; const ch = e.st === 'charge' ? 1.7 : 1; if (P.hurt(e.T.dmg * e.dm * ch, e.x, e.z)) { sfx('wood', { rate: rnd(0.9, 1.1) }); G.fx.explode(k.x, 2.5, k.z, 0.6, [0.35, 1, 0.65], [0.08, 0.12, 0.14]); } if (e.T.m < 3) { e.vx -= k.nx * 21; e.vz -= k.nz * 21; e.stun = 0.45; e.sp *= 0.2; } else if (e.st === 'charge') { e.st = 'tired'; e.lt = 2.4; P.kx += Math.sin(e.h) * 22; P.kz += Math.cos(e.h) * 22; } }
  if (k.d < 0) { const m = 11 / (11 + e.T.m), p = -k.d; e.x -= k.nx * p * m; e.z -= k.nz * p * m; if (P.dashT <= 0) { P.x += k.nx * p * (1 - m); P.z += k.nz * p * (1 - m); } }
}
export function drawEnemies(dt) {
  const SF = G.E.surf, P = G.P, fx = G.fx;
  for (const e of G.en) {
    if (e.boss) { e.draw(dt); continue; } const T = e.T, tn = e.tint || [1, 1, 1], d2 = dist2(e.x, e.z, P.x, P.z); if (d2 > 240 * 240) continue; put(T.inst, e.x, e.y, e.z, e.h, e.pit, e.rol, e.s, e.fl * 0.6, e.gone, e.seed, 0, tn[0], tn[1], tn[2], 1);
    if (d2 > 125 * 125) continue; const s = Math.sin(e.h), c = Math.cos(e.h), k = clamp(Math.abs(e.sp) / 14, 0, 2.2);
    if (T.sp > 5 && !e.stuck) { SF.decal(D.SHADOW, e.x, e.z, e.B * 1.35, e.L * 1.2, e.h, [0, 0, 0], 0, 0, 0.7 * (1 - e.gone)); if (dt > 0) { SF.foam(e.x + s * e.L * 0.8, e.z + c * e.L * 0.8, e.B * 1.05, e.L * 0.4, e.h, 0.30 * k, 0.55 * k); SF.foam(e.x - s * e.L, e.z - c * e.L, e.B * 0.95, e.L * 0.45, e.h, 0.38 * k, 0.4 * k); } }
    const g = e.type === 'shaman' ? [0.45, 0.14, 0.7] : e.type === 'fireship' ? [0.7, 0.28, 0.06] : e.type === 'treasure' ? [0.7, 0.45, 0.1] : e.type === 'crate' ? [0.5, 0.28, 0.08] : e.elite ? [0.8, 0.26, 0.08] : [0.07, 0.42, 0.26]; const gr = e.L * (e.elite ? 2.4 : 1.7) + 2; if (d2 < 105 * 105) SF.decal(D.GLOW, e.x, e.z, gr, gr, 0, g);
    if (e.elite) { SF.decal(D.RING, e.x, e.z, e.L * 1.35, e.L * 1.35, -e.t * 0.6, [1.7, 0.5, 0.12], 0, 0.7); if (rnd() < dt * 12) fx.glow(4, e.x + rnd(-1, 1) * e.B, e.y + rnd(1, 5), e.z + rnd(-1, 1) * e.L * 0.6, 0, rnd(3, 6), 0, 0.8, 1.1, 0.4, [2, 0.7, 0.15], [1, 0.2, 0.05], 0.5, -2); } if (e.ward > 0) fx.sprite(2, e.x, e.y + 2.5, e.z, e.L * 0.85, 0.9, 0.3, 1.5, 0.45, e.seed);
  }
}
export { lerp, noise1, warnCircle, smooth };
