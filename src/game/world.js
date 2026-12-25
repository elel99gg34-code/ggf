// 바다 위의 모든 것: 혼불, 엽전, 보급품, 파편, 난파선, 섬, 위험 표식
import { G, after, floatShip, shake, sfx, sfxAt, hitstop, Waves } from './core.js';
import { put } from './assets.js';
import { DECAL as D } from '../gfx/surface.js';
import { Lights } from '../gfx/shared.js';
import { ISLET_R } from '../models/props.js';
import { clamp, damp, lerp, dist2, rnd, TAU, R, smooth } from '../core/math.js';

// ------------------------------------------------ 혼불(경험)
const TIER = [[1, [0.30, 1.65, 1.05], 1.25], [4, [0.35, 1.0, 2.3], 1.55], [12, [1.35, 0.55, 2.4], 1.9], [40, [2.5, 1.25, 0.35], 2.5]];
export function soul(x, z, val, vx = 0, vz = 0) {
  if (G.souls.length > 210) { const o = G.souls[Math.floor(rnd(G.souls.length))]; o.v += val; return; }
  G.souls.push({ x, z, y: 1.5, vy: rnd(5, 9), vx, vz, v: val, t: 0, m: 0, s: rnd() });
}
export function dropSouls(x, z, total) {
  let left = total; for (const v of [40, 12, 4, 1]) while (left >= v && (v === 1 || left >= v * 1.6)) { const a = rnd(TAU), s = rnd(3, 11); soul(x, z, v, Math.sin(a) * s, Math.cos(a) * s); left -= v; }
}
export function dropCoins(x, z, n) { for (let i = 0; i < n && G.picks.length < 170; i++) { const a = rnd(TAU), s = rnd(4, 14); G.picks.push({ k: 'coin', x, z, y: 2, vy: rnd(9, 17), vx: Math.sin(a) * s, vz: Math.cos(a) * s, t: 0, m: 0, s: rnd(TAU) }); } }
export function dropItem(k, x, z) { G.picks.push({ k, x, z, y: 2, vy: 12, vx: rnd(-3, 3), vz: rnd(-3, 3), t: 0, m: 0, s: rnd(TAU) }); }

function collect(o, dt, mag, reach) {
  const P = G.P; const dx = P.x - o.x, dz = P.z - o.z, d = Math.hypot(dx, dz) + 1e-3; o.t += dt;
  if (o.m || (d < mag && o.t > 0.35)) { o.m = Math.max(o.m, 0.01) + dt; const sp = 16 + o.m * 95; const k = Math.min(1, (sp * dt) / d); const sw = Math.sin(o.m * 7 + o.s * 9) * 0.25; o.x += (dx + dz * sw) * k; o.z += (dz - dx * sw) * k; o.y = damp(o.y, P.y + 4, 7, dt); return d < reach + sp * dt; }
  o.vx *= Math.exp(-2.2 * dt); o.vz *= Math.exp(-2.2 * dt); o.x += o.vx * dt; o.z += o.vz * dt; const w = Waves.height(o.x, o.z) + 1.5; o.vy -= 26 * dt; o.y += o.vy * dt; if (o.y < w) { o.y = damp(o.y, w, 9, dt); o.vy = Math.max(o.vy, 0); } return d < reach;
}
export function gainXp(v) { const P = G.P; P.xp += v * P.S.xp; if (!G.bot && G.ui) G.ui.xpPulse(); }
export function updateLoot(dt) {
  const P = G.P, mag = P.S.magnet; let n = 0;
  for (let i = G.souls.length - 1; i >= 0; i--) { const o = G.souls[i]; if (collect(o, dt, mag, 4.6)) { gainXp(o.v); G.fx.glow(1, o.x, o.y, o.z, 0, 3, 0, 0.25, 1.2, 2.6, TIER[o.v >= 40 ? 3 : o.v >= 12 ? 2 : o.v >= 4 ? 1 : 0][1]); if (n++ < 2) sfx('soul', { rate: 1 + Math.min(0.9, (G.soulRow = (G.t - (G.soulT || 0) < 0.6 ? (G.soulRow || 0) + 1 : 0)) * 0.04) }); G.soulT = G.t; G.souls.splice(i, 1); } else if (dist2(o.x, o.z, P.x, P.z) > 260 * 260) { const a = P.h + rnd(-1, 1), d = rnd(60, 110); o.x = P.x + Math.sin(a) * d; o.z = P.z + Math.cos(a) * d; } }
  for (let i = G.picks.length - 1; i >= 0; i--) {
    const o = G.picks[i]; if (o.k !== 'coin') { if (collect(o, dt, o.k === 'chest' ? 7 : mag * 0.8, 6.5)) { G.picks.splice(i, 1); take(o); } continue; }
    if (collect(o, dt, mag * 1.1, 4.6)) { G.coins += P.S.coin; G.fx.glow(3, o.x, o.y, o.z, 0, 2, 0, 0.25, 1, 2.4, [2.4, 1.7, 0.4]); sfx('coin', { rate: rnd(0.94, 1.1) }); G.picks.splice(i, 1); } else if (o.t > 40) G.picks.splice(i, 1);
  }
}
function take(o) {
  const P = G.P, fx = G.fx; fx.glow(2, P.x, P.y + 4, P.z, 0, 0, 0, 0.6, 3, 15, [1.6, 1.3, 0.5]);
  if (o.k === 'rice') { P.heal(28 + P.S.hp * 0.08); sfx('heal'); G.ui.toast('군량 확보', '배가 든든해졌다'); }
  else if (o.k === 'magnet') { for (const s of G.souls) s.m = 0.01; for (const s of G.picks) if (s.k === 'coin') s.m = 0.01; sfx('magnet'); G.ui.toast('용왕의 옥환', '모든 혼불을 끌어온다'); }
  else if (o.k === 'storm') { sfx('thunder'); G.flash = 1.2; shake(0.8); G.ui.toast('벽력부', '천둥이 귀선을 친다'); const L = G.en.filter((e) => !e.prop && !e.dead && dist2(e.x, e.z, P.x, P.z) < 95 * 95); L.forEach((e, i) => after(i * 0.03, () => { if (!e.dead) { fx.bolt(e.x + rnd(-8, 8), 60, e.z + rnd(-8, 8), e.x, 2, e.z, [0.8, 1.0, 1.8], 0.9, 6); G.hit(e, e.boss ? 160 : 120, { src: 'item' }); } })); }
  else if (o.k === 'chest') { sfx('chest'); G.openChest(o); }
}
const COINS = { coin: 1 };
export function drawLoot() {
  const fx = G.fx, S = G.E.surf, P = G.P, t = G.t; let g = 0;
  for (const o of G.souls) { const q = o.v >= 40 ? 3 : o.v >= 12 ? 2 : o.v >= 4 ? 1 : 0, T = TIER[q], c = T[1]; const d2 = dist2(o.x, o.z, P.x, P.z); if (d2 > 190 * 190) continue; const f = 0.9 + 0.12 * Math.sin(t * 6 + o.s * 30); fx.sprite(1, o.x, o.y + 0.7, o.z, T[2] * f, c[0], c[1], c[2], 1, o.s * 7); if (g < 60 && d2 < 80 * 80) { g++; S.decal(D.GLOW, o.x, o.z, 3 + q, 3 + q, 0, [c[0] * 0.34, c[1] * 0.34, c[2] * 0.34]); } }
  for (const o of G.picks) {
    if (o.k === 'coin') { put('coin', o.x, o.y + 0.4, o.z, t * 3.4 + o.s, 0, 0, 1.15, 0, 0, 0, 0, 1, 1, 1, 0.6); continue; }
    const y = o.y + 0.5 + Math.sin(t * 2 + o.s) * 0.3, c = o.k === 'rice' ? [1.5, 0.75, 0.35] : o.k === 'magnet' ? [0.5, 1.2, 2.0] : o.k === 'storm' ? [1.2, 1.2, 2.2] : [2.2, 1.5, 0.4];
    if (o.k === 'storm') { fx.sprite(3, o.x, y + 1.6, o.z, 4.5, 1.2, 1.4, 2.4, 0.9, o.s); fx.sprite(0, o.x, y + 1.6, o.z, 2.6, 0.8, 1.0, 2.2); } else put(o.k, o.x, y, o.z, t * 0.9 + o.s, 0, 0, o.k === 'chest' ? 1.5 : 1.5);
    fx.sprite(0, o.x, y + 1, o.z, 5.5, c[0] * 0.35, c[1] * 0.35, c[2] * 0.35); S.decal(D.GLOW, o.x, o.z, 9, 9, 0, [c[0] * 0.35, c[1] * 0.35, c[2] * 0.35]); S.decal(D.RING, o.x, o.z, 5 + Math.sin(t * 3) * 0.5, 5 + Math.sin(t * 3) * 0.5, t, c, 0, 0.7);
    for (let i = 0; i < 1; i++) if (rnd() < 0.10) fx.glow(3, o.x + rnd(-2, 2), y + rnd(0, 4), o.z + rnd(-2, 2), 0, 2, 0, 0.7, 0.2, 1.1, c); if (o.k === 'chest') { fx.seg(o.x, y, o.z, fx.t, o.x, y + 34, o.z, fx.t, 0.09, 0.9, 0.9, 0.9, 0.6, 0.15, 0); Lights.add(o.x, y + 3, o.z, 26, 1.6, 1.1, 0.3, 2); }
  }
}

// ------------------------------------------------ 파편과 난파선
export function planks(x, y, z, n, vx = 0, vz = 0, k = 1, pow = 1) {
  for (let i = 0; i < n; i++) { if (G.debris.length > 230) G.debris.shift(); const a = rnd(TAU), s = rnd(3, 14) * pow; G.debris.push({ k, x: x + rnd(-1.5, 1.5), y: y + rnd(0, 1.5), z: z + rnd(-1.5, 1.5), vx: vx * rnd(0.3, 0.9) + Math.sin(a) * s, vy: rnd(5, 19) * Math.sqrt(pow), vz: vz * rnd(0.3, 0.9) + Math.cos(a) * s, a: rnd(TAU), b: rnd(TAU), c: rnd(TAU), wa: rnd(-7, 7), wb: rnd(-5, 5), wc: rnd(-9, 9), s: rnd(0.45, 1.15), t: 0, T: rnd(3, 7), w: 0 }); }
}
export function wreck(e, vx = 0, vz = 0) {
  const L = e.L; const c = { n: e.T.inst, x: e.x, z: e.z, y: e.y, h: e.h, s: e.s, t: 0, tint: e.tint, L, B: e.B, seed: e.seed, half: [] };
  for (const sd of [1, -1]) c.half.push({ sd, x: 0, y: 0, z: 0, vx: vx * 0.5 + rnd(-2, 2), vy: rnd(1, 4), vz: vz * 0.5 + rnd(-2, 2), sp: rnd(2.5, 5) * sd, p: e.pit, r: e.rol, wp: sd * rnd(0.35, 0.8), wr: rnd(-0.9, 0.9) }); G.wrecks.push(c); if (G.wrecks.length > 26) G.wrecks.shift();
}
export function updateDebris(dt) {
  const S = G.E.surf;
  for (let i = G.debris.length - 1; i >= 0; i--) {
    const o = G.debris[i]; o.t += dt; const w = Waves.height(o.x, o.z); if (!o.w) { o.vy -= 30 * dt; if (o.y + o.vy * dt < w && o.vy < 0) { o.w = 1; if (o.s > 0.7) { G.fx.puff(2, o.x, w, o.z, 0, rnd(4, 7), 0, 0.5, 0.3, 0.9, [0.95, 0.98, 1], [0.5, 0.7, 0.8], 0.4, 20); S.foam(o.x, o.z, 1.6, 1.6, 0, 0.6, 0.8); } o.wa *= 0.15; o.wb *= 0.2; o.wc *= 0.1; } }
    else { o.vy = damp(o.vy, (w - o.y) * 5, 8, dt); o.vx *= Math.exp(-1.6 * dt); o.vz *= Math.exp(-1.6 * dt); o.a = damp(o.a, Math.round(o.a / Math.PI) * Math.PI, 3, dt); o.c = damp(o.c, Math.round(o.c / Math.PI) * Math.PI, 3, dt); if (o.t > o.T) o.vy -= dt * 14; }
    o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.a += o.wa * dt; o.b += o.wb * dt; o.c += o.wc * dt; if (o.t > o.T + 1.6 || o.y < -4) G.debris.splice(i, 1);
  }
  for (let i = G.wrecks.length - 1; i >= 0; i--) {
    const w = G.wrecks[i]; w.t += dt; const s = Math.sin(w.h), c = Math.cos(w.h); for (const p of w.half) { p.vy -= (w.t < 0.25 ? 6 : 3.4) * dt; p.vy = Math.max(p.vy, -3.2); p.x += (p.vx + s * p.sp) * dt; p.z += (p.vz + c * p.sp) * dt; p.y += p.vy * dt; p.vx *= Math.exp(-dt); p.vz *= Math.exp(-dt); p.sp *= Math.exp(-0.9 * dt); p.p += p.wp * dt * (w.t < 1.4 ? 1 : 0.35); p.r += p.wr * dt; }
    if (w.t < 2.2 && rnd() < dt * 16) { const p = w.half[rnd() < 0.5 ? 0 : 1]; const x = w.x + p.x + s * p.sd * w.L * 0.4 + rnd(-1, 1) * w.B, z = w.z + p.z + c * p.sd * w.L * 0.4 + rnd(-1, 1) * w.B; S.foam(x, z, w.B * 1.1, w.B * 1.1, rnd(TAU), 0.5, 0.7); if (rnd() < 0.5) G.fx.puff(0, x, w.y + 2, z, rnd(-1, 1), rnd(3, 6), rnd(-1, 1), rnd(1, 1.8), 0.7, 2.6, [0.30, 0.42, 0.42], [0.08, 0.10, 0.14], 0.8, -1); if (rnd() < 0.7) G.fx.puff(1, x, w.y + rnd(0.5, 3), z, 0, rnd(2, 5), 0, rnd(0.4, 0.8), 0.5, 1.4, w.tint ? [1, 0.5, 0.2] : [0.25, 1.0, 0.62], [0.05, 0.10, 0.12], 1, -4); }
    if (w.t > 3.4) G.wrecks.splice(i, 1);
  }
}
export function drawDebris() {
  for (const o of G.debris) put(o.k ? 'plank1' : 'plank0', o.x, o.y, o.z, o.b, o.a, o.c, o.s);
  for (const w of G.wrecks) for (const p of w.half) { const g = clamp((w.t - 0.9) / 2.2); const T = w.tint || [1, 1, 1]; put(w.n, w.x + p.x, w.y + p.y, w.z + p.z, w.h, p.p, p.r, w.s, Math.max(0, 0.6 - w.t * 4), g, w.seed, p.sd, T[0], T[1], T[2], Math.max(0, 1 - w.t)); }
}

// ------------------------------------------------ 바위섬
const CELL = 118; const H = (x, z, k) => { let h = Math.imul(x + 1013, 374761393) ^ Math.imul(z - 771, 668265263) ^ Math.imul(k + G.seed, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function updateIsles() {
  const P = G.P, cx = Math.round(P.x / CELL), cz = Math.round(P.z / CELL); if (G.icx === cx && G.icz === cz) return; G.icx = cx; G.icz = cz; const L = [];
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const x = cx + i, z = cz + j; if ((x === 0 && z === 0) || H(x, z, 0) > (G.isleP ?? 0.34)) continue; const k = Math.floor(H(x, z, 1) * 4), s = 0.75 + H(x, z, 2) * 0.55; L.push({ x: x * CELL + (H(x, z, 3) - 0.5) * 66, z: z * CELL + (H(x, z, 4) - 0.5) * 66, k, s, h: H(x, z, 5) * TAU, r: ISLET_R[k] * s, id: x * 1000 + z }); } G.isles = L.concat(G.isles.filter((o) => o.fix));
}
export function drawIsles() { const S = G.E.surf; for (const o of G.isles) { put('islet' + o.k, o.x, o.y || 0, o.z, o.h, 0, 0, o.s, 0, 0, o.k * 0.3); if (dist2(o.x, o.z, G.P.x, G.P.z) < 130 * 130) { S.decal(D.SHADOW, o.x, o.z, o.r * 1.15, o.r * 1.15, 0, [0, 0, 0], 0, 0, 0.55); const a = rnd(TAU); S.foam(o.x + Math.sin(a) * o.r, o.z + Math.cos(a) * o.r, 2.6, 2.6, a, 0.34, 0.25); if (rnd() < 0.3) S.foam(o.x, o.z, o.r * 1.12, o.r * 1.12, rnd(TAU), 0.10, 0.06, 2); } } }
// 섬 밀어내기. 부딪힌 섬을 돌려준다
export function isleHit(o, r) { for (const i of G.isles) { const dx = o.x - i.x, dz = o.z - i.z, m = i.r + r, d2 = dx * dx + dz * dz; if (d2 < m * m) { const d = Math.sqrt(d2) || 1; o.x = i.x + (dx / d) * m; o.z = i.z + (dz / d) * m; return { i, nx: dx / d, nz: dz / d }; } } return null; }

// ------------------------------------------------ 위험 표식과 장판
const WARN = [2.1, 0.32, 0.12];
export function warnCircle(x, z, r, T, fn, { col = WARN, follow = null, fT = 0.55, delay = 0 } = {}) { const o = { x, z, r, T, t: -delay, up(dt) { o.t += dt; if (o.t < 0) return true; if (follow && o.t < T * fT) { const p = follow(); o.x = p[0]; o.z = p[1]; } G.E.surf.decal(D.DANGER, o.x, o.z, o.r, o.r, 0, col, clamp(o.t / T)); if (o.t >= T) { fn(o.x, o.z); return false; } return true; } }; G.haz.push(o); return o; }
export function warnLine(x, z, h, len, w, T, fn, { col = WARN, follow = null, fT = 0.6 } = {}) { const o = { x, z, h, T, ln: [len, w], t: 0, up(dt) { o.t += dt; if (follow && o.t < T * fT) { const p = follow(); o.x = p[0]; o.z = p[1]; o.h = p[2]; } const s = Math.sin(o.h), c = Math.cos(o.h); G.E.surf.decal(D.LINE, o.x + s * len * 0.5, o.z + c * len * 0.5, w * 0.5, len * 0.5, o.h, col, clamp(o.t / T)); if (o.t >= T) { fn(o.x, o.z, o.h); return false; } return true; } }; G.haz.push(o); return o; }
export function warnCone(x, z, h, r, ha, T, fn, { col = WARN, follow = null, fT = 0.6 } = {}) { const o = { x, z, h, T, cn: [r, ha], t: 0, up(dt) { o.t += dt; if (follow && o.t < T * fT) { const p = follow(); o.x = p[0]; o.z = p[1]; o.h = p[2]; } G.E.surf.decal(D.CONE, o.x, o.z, r, r, o.h, col, clamp(o.t / T), ha); if (o.t >= T) { fn(o.x, o.z, o.h); return false; } return true; } }; G.haz.push(o); return o; }
// 불바다/독늪. foe=true 면 플레이어를 해친다
export function field(x, z, r, T, { foe = false, dps = 10, col = [1.6, 0.5, 0.1], fire = [1, 0.42, 0.08], smoke = [0.14, 0.12, 0.12], slow = 0, src = 'fire' } = {}) {
  let tk = 0; const o = { x, z, r, foe, t: 0, up(dt) {
    o.t += dt; const k = smooth(0, 0.3, o.t) * (1 - smooth(T - 0.6, T, o.t)); const f = 0.85 + 0.15 * Math.sin(G.t * 9 + x); G.E.surf.decal(D.GLOW, x, z, r * 1.5, r * 1.5, 0, [col[0] * k * f, col[1] * k * f, col[2] * k * f]); if (foe) G.E.surf.decal(D.RING, x, z, r, r, G.t * 0.3, [col[0] * k, col[1] * k, col[2] * k], 0, 0.8);
    if (rnd() < dt * r * 3.2 * k) { const a = rnd(TAU), q = Math.sqrt(rnd()) * r; const px = x + Math.sin(a) * q, pz = z + Math.cos(a) * q; G.fx.puff(1, px, Waves.height(px, pz) + 0.5, pz, rnd(-1, 1), rnd(3, 7), rnd(-1, 1), rnd(0.4, 0.8), 0.7, rnd(1.4, 2.4), fire, smoke, 1.2, -5); } Lights.add(x, 3, z, r * 2.6, col[0] * k, col[1] * k, col[2] * k, 0.7);
    tk -= dt; if (tk <= 0) { tk = 0.25; if (foe) { if (dist2(x, z, G.P.x, G.P.z) < (r + 2.5) ** 2) G.P.hurt(dps * 0.25, x, z, { dot: true }); } else for (const e of G.en) if (!e.dead && G.touch(e, x, z, r)) { G.hit(e, dps * 0.25, { src, dot: true }); if (slow) e.slow = Math.max(e.slow || 0, slow); } } return o.t < T;
  } }; G.haz.push(o); return o;
}
export function updateHaz(dt) { for (let i = G.haz.length - 1; i >= 0; i--) { const o = G.haz[i]; if (!o || o.up(dt)) continue; if (G.haz[i] === o) G.haz.splice(i, 1); else { const j = G.haz.indexOf(o); if (j >= 0) G.haz.splice(j, 1); } } } // 도중에 목록이 비워질 수 있다
// 광역 폭발(플레이어 편)
export function blast(x, z, r, dmg, o = {}) { for (const e of G.en) if (!e.dead && G.touch(e, x, z, r)) { const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz) || 1; G.hit(e, dmg, { ...o, kx: dx / d, kz: dz / d }); } }
// 적 폭발
export function foeBlast(x, z, r, dmg) { const P = G.P; if (G.pcore(x, z) < r) { P.hurt(dmg, x, z); return true; } if (!P.dead && G.mode === 'play' && P.dashT <= 0 && G.pdist(x, z) < r + 1.5) { P.gauge = Math.min(1, P.gauge + 0.03); G.fx.num(P.x, P.y + 9, P.z, '회피', 4); G.stat.dodge++; } return false; }
export { lerp, hitstop, floatShip, sfxAt, COINS };
