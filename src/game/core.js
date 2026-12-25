// 게임 공용 상태와 도우미
import { clamp, damp, lerp, dist2, rnd } from '../core/math.js';
import { Waves } from '../gfx/waves.js';

export const G = {
  E: null, fx: null, au: null, ui: null, cam: null, P: null, inp: null, save: null,
  mode: 'boot',             // title | play | card | pause | cine | over | end
  t: 0, runT: 0, stageT: 0, stage: 0, ts: 1, hs: 0, slow: 1, slowT: 0,
  en: [], shots: [], bul: [], souls: [], picks: [], wrecks: [], debris: [], haz: [], allies: [], isles: [], serps: [], timers: [],
  boss: null, kills: 0, coins: 0, dmgDone: {}, combo: 0, comboT: 0, diff: 1, endless: false,
  flash: 0, bot: false,
  opt: { shake: 1, auto: true, dmgNum: true },
};
if (typeof window !== 'undefined') window.__G = G;

export const after = (t, fn) => { G.timers.push({ t, fn }); };
export function tickTimers(dt) { for (let i = G.timers.length - 1; i >= 0; i--) { const k = G.timers[i]; if (!k) continue; k.t -= dt; if (k.t <= 0) { G.timers.splice(i, 1); k.fn(); } } }

export const hitstop = (t) => { G.hs = Math.max(G.hs, t); };
export const slowmo = (k, t) => { G.slow = k; G.slowT = t; };
export const shake = (a, x, z) => { let k = a; if (x !== undefined && G.P) k *= clamp(1.25 - Math.sqrt(dist2(x, z, G.P.x, G.P.z)) / 110, 0, 1); G.cam.trauma = Math.min(1, G.cam.trauma + k * G.opt.shake); };
export const sfx = (n, o) => { if (G.au) G.au.play(n, o); };
export const sfxAt = (n, x, z, v = 1, r = 1) => {
  if (!G.au || !G.P) return; const dx = x - G.P.x, dz = z - G.P.z, d = Math.hypot(dx, dz); if (d > 220) return;
  const y = G.cam.yaw; const right = -(dx * Math.cos(y) - dz * Math.sin(y)) / (d + 14); G.au.play(n, { vol: v / (1 + (d / 60) ** 1.6), pan: clamp(right, -0.85, 0.85), rate: r, far: clamp(d / 150) });
};

// 배의 부력과 흔들림. o: x z h y pit rol vy vp vr L B
export function floatShip(o, dt, stiff = 1) {
  const s = Math.sin(o.h), c = Math.cos(o.h), L = o.L * 0.75, B = o.B;
  const hb = Waves.height(o.x + s * L, o.z + c * L), hs = Waves.height(o.x - s * L, o.z - c * L), hl = Waves.height(o.x + c * B, o.z - s * B), hr = Waves.height(o.x - c * B, o.z + s * B);
  const ty = (hb + hs + hl + hr) * 0.25 + (o.lift || 0), tp = -Math.atan2(hb - hs, 2 * L) * 0.9, tr = Math.atan2(hl - hr, 2 * B) * 0.6 + (o.lean || 0);
  const k = 26 * stiff, d = 7 * stiff; dt = Math.min(dt, 0.033);
  o.vy += ((ty - o.y) * k - o.vy * d) * dt; o.y += o.vy * dt; o.vp += ((tp - o.pit) * k * 0.7 - o.vp * d * 0.8) * dt; o.pit += o.vp * dt; o.vr += ((tr - o.rol) * k * 0.45 - o.vr * d * 0.42) * dt; o.rol += o.vr * dt;
}
export const body = (x, z, h, L, B) => ({ x, z, h, y: Waves.height(x, z), pit: 0, rol: 0, vy: 0, vp: 0, vr: 0, vx: 0, vz: 0, L, B, lean: 0, lift: 0 });

// 점과 배(캡슐) 거리
export function capDist(o, x, z) { const s = Math.sin(o.h), c = Math.cos(o.h), dx = x - o.x, dz = z - o.z; const k = clamp(dx * s + dz * c, -(o.L - o.B), o.L - o.B); return Math.hypot(dx - s * k, dz - c * k) - o.B; }
// 두 캡슐의 가장 가까운 점 (근사: 세 점 표본)
export function capCap(a, b) {
  let best = 1e9, px = 0, pz = 0, qx = 0, qz = 0; const sa = Math.sin(a.h), ca = Math.cos(a.h), la = a.L - a.B; const sb = Math.sin(b.h), cb = Math.cos(b.h), lb = Math.max(0, b.L - b.B);
  for (let i = -2; i <= 2; i++) { const x = a.x + sa * la * i * 0.5, z = a.z + ca * la * i * 0.5; const k = clamp((x - b.x) * sb + (z - b.z) * cb, -lb, lb); const bx = b.x + sb * k, bz = b.z + cb * k, d = Math.hypot(x - bx, z - bz); if (d < best) { best = d; px = x; pz = z; qx = bx; qz = bz; } }
  return { d: best - a.B - b.B, nx: (px - qx) / (best || 1), nz: (pz - qz) / (best || 1), x: (px + qx) / 2, z: (pz + qz) / 2 };
}
export { clamp, damp, lerp, dist2, rnd, Waves };
