// 표제 그림, 서막, 종장
import * as THREE from '../../vendor/three.module.min.js';
import { G, sfx, shake, floatShip, Waves, after } from './core.js';
import { PAL, dir, setPal } from '../gfx/palette.js';
import { put } from './assets.js';
import { Lights } from '../gfx/shared.js';
import { DECAL as D } from '../gfx/surface.js';
import { Serpent } from '../models/beasts.js';
import { clamp, damp, lerp, rnd, smooth, ease, noise1, TAU, DEG } from '../core/math.js';

const V = new THREE.Vector3(); let th = 0;
const isle = (x, z, k, s, h) => ({ x, z, k, s, h, r: [9, 10.5, 7.5, 7][k] * s, fix: 1, y: 0 });
const sail = (x, z, h, sp, dt) => { const P = G.P; P.h = h; P.x = x; P.z = z; P.sp = sp; P.vx = Math.sin(h) * sp; P.vz = Math.cos(h) * sp; floatShip(P, dt, 1); P.sync(); };
// 두루미 떼
function cranes(t, n, x0, y0, z0, dir, sp = 9) { for (let i = 0; i < n; i++) { const k = Math.ceil(i / 2) * (i & 1 ? 1 : -1), off = Math.abs(k) * 5.2; const d = ((t * sp) % 260) - 130 - off; const x = x0 + Math.sin(dir) * d + Math.cos(dir) * k * 4.6, z = z0 + Math.cos(dir) * d - Math.sin(dir) * k * 4.6, y = y0 + noise1(t * 0.3 + i * 5) * 1.8 + Math.abs(k) * 0.7; const f = Math.sin(t * 5.4 + i * 1.3) * (0.5 + 0.4 * noise1(t * 0.5 + i * 9)); const s = 1.5; put('craneBody', x, y - f * 0.35, z, dir, -0.05, 0, s, 0, 0, i * 0.17); put('wingL', x + Math.cos(dir) * 0.25, y - f * 0.35, z - Math.sin(dir) * 0.25, dir, 0, f * 0.95 + 0.12, s, 0, 0, i * 0.17); put('wingR', x - Math.cos(dir) * 0.25, y - f * 0.35, z + Math.sin(dir) * 0.25, dir, 0, -f * 0.95 - 0.12, s, 0, 0, i * 0.17); } }

export function enterTitle() {
  G.mode = 'title'; const P = G.P; P.reset(); P.ship.u.uFx.value.set(0, 0, 0.2, 0); G.dying = 0; G.over = 0; G.win = 0; setPal('title', 0); G.E.fx.gray = 0; G.isles = [isle(44, 20, 1, 1.05, 0.6), isle(-74, 40, 0, 1.15, 2.1), isle(74, 62, 2, 1.1, 4), isle(-40, 118, 2, 1.0, 1.2)]; th = -1.98; if (G.au) G.au.music('title');
  G.titleStep = (dt) => { th += dt * 0.135; const wd = Math.pow(clamp(G.E.cam.aspect / 1.78, 1, 2), 1.4); G.isles[0].x = 54 * wd; G.isles[2].x = 84 * wd; const cx = -15, cz = 26, a = 40, b = 19; const x = cx + a * Math.cos(th), z = cz + b * Math.sin(th), dx = -a * Math.sin(th), dz = b * Math.cos(th); sail(x, z, Math.atan2(dx, dz), Math.hypot(dx, dz) * 0.135 * 1.4, dt); P.w = -0.12; };
  G.titleDraw = () => { cranes(G.t + 40, 5, -6, 33, 92, -1.75, 8); };
  G.titleOff = () => { G.titleStep = G.titleDraw = G.titleOff = null; }; G.cam.rel = 0;
  G.cam.cine(() => { const port = G.E.cam.aspect < 0.85, t = G.t; const w = noise1(t * 0.06) * 3, q = noise1(t * 0.05 + 4) * 0.8; return port ? { p: [-6 + w, 13 + q, -62], l: [-12 + w * 0.3, 20, 60], f: 58 } : { p: [w, 8.6 + q, -40], l: [w * 0.4, 17.5, 60], f: 47 }; }, 0); G.titleStep(0.016);
}

// ---------------- 서막: 검은 용이 해를 삼킨다
export function prologue(ui, done) {
  G.mode = 'title'; const P = G.P; P.reset(); setPal('title', 0); G.isles = [isle(38, 62, 1, 1, 0.6), isle(-96, 74, 0, 1.2, 2.1)]; const h = -23 * DEG, fx = Math.sin(h), fz = Math.cos(h), rx = -Math.cos(h), rz = Math.sin(h); let t = 0, dr = null, came = false, over = false, bit = false, x = 0, z = 0; const C = [fx * 205, fz * 205]; const ghosts = Array.from({ length: 13 }, (_, i) => ({ a: h + (i - 6) * 0.19 + rnd(-0.05, 0.05), d: rnd(78, 128), k: i % 4 === 1 ? 'gunner' : 'skiff', s: rnd(), dl: 9.2 + rnd(2.0) })); if (G.au) G.au.music('prologue');
  const end = () => { if (over) return; over = true; ui.skip = null; ui.caption(null); done(); }; G.titleOff = () => { over = true; if (dr) dr.dispose(); dr = null; G.titleStep = G.titleDraw = G.titleOff = null; }; ui.skip = end; const cap = [[0.5, '싸움이 끝난 바다. 가라앉은 배들은 저승에 가지 못했다.'], [4.5, '그 넋을 먹고 자란 검은 용이 있어,'], [6.9, '마침내 해를 삼켰다.'], [10.0, '아침은 오지 않았다. 가라앉은 것들이 다시 떠올랐다.'], [14.2, '등불을 켠 배는, 이제 하나뿐이다.']]; let ci = 0;
  G.titleStep = (dt) => {
    t += dt; while (!over && ci < cap.length && cap[ci][0] <= t) ui.caption(cap[ci++][1]); const sp = 7.5; x += fx * sp * dt; z += fz * sp * dt; sail(x, z, h, sp, dt); P.w = 0;
    if (t > 3.6 && t < 5.2) { G.E.surf.foam(C[0] + rx * -78 + rnd(-10, 10), C[1] + rz * -78 + rnd(-10, 10), 12, 12, 0, 0.5, 0.8); if (rnd() < dt * 20) G.fx.splash(C[0] + rx * -78 + rnd(-8, 8), C[1] + rz * -78 + rnd(-8, 8), 0, 2.4); }
    if (t > 4.3 && !came) { came = true; dr = new Serpent(G.E.scene, { len: 210, rad: 6.6, kind: 'dragon', headScale: 4.6 }); V.set(C[0] + rx * -92, -40, C[1] + rz * -92); dr.reset(V, new THREE.Vector3(rx * 0.35, 0.9, rz * 0.35).normalize()); dr.u.uTint.value.set(1.6, 1.4, 1.5, 1); sfx('dragonroar', { rate: 0.7 }); shake(0.5); Waves.ring(C[0] + rx * -78, C[1] + rz * -78, 4, 40, 3, 8); }
    if (dr) { const u = clamp((t - 4.3) / 5.4), e = u; const q = -92 + 205 * e; V.set(C[0] + rx * q, -40 + 86 * Math.pow(Math.sin(Math.PI * Math.min(1, e * 0.94)), 0.85) - (e > 0.94 ? (e - 0.94) * 400 : 0), C[1] + rz * q - Math.sin(e * Math.PI) * 14); dr.moveTo(V); dr.jawOpen = smooth(0.18, 0.42, e) * (1 - smooth(0.50, 0.56, e)); dr.wig = 1.6; dr.solve(dt); for (let i = 0; i < 40; i += 4) { const p = dr.pts[i]; if (Math.abs(p.y) < 6) G.E.surf.foam(p.x, p.z, 10, 10, 0, 0.5, 0.6); }
      if (e > 0.505 && !bit && !over) { bit = true; G.flash = 1.6; shake(0.9); sfx('gong', { rate: 0.7 }); sfx('thunder'); setPal('eclipse', 0.8); after(2.2, () => { if (over) return; setPal('moon', 2.8); sfx('ghostroar', { rate: 0.6, vol: 0.5 }); }); } if (u >= 1 && dr) { sfx('boomBig', { rate: 0.7 }); G.fx.splash(V.x, V.z, 0, 5); dr.dispose(); dr = null; } }
    if (t > 13.6 && t < 13.7 + dt) { sfx('breath', { dur: 1.2 }); } if (t > 17.4) end();
  };
  G.titleDraw = (dt) => {
    if (t < 6.4) cranes(t + 9, 5, fx * 120, 40, fz * 120, h + 1.3, 11);
    for (const g of ghosts) { const k = smooth(0, 2.6, t - g.dl); if (k <= 0) continue; const gx = x + Math.sin(g.a) * (g.d - t * 1.5), gz = z + Math.cos(g.a) * (g.d - t * 1.5); put(g.k, gx, Waves.height(gx, gz) - 9 * (1 - k), gz, g.a + Math.PI + Math.sin(t * 0.7 + g.s * 9) * 0.1, (1 - k) * -0.5, Math.sin(t + g.s * 9) * 0.06, 1, 0, 0, g.s); G.E.surf.decal(D.GLOW, gx, gz, 14, 14, 0, [0.05 * k, 0.4 * k, 0.25 * k]); if (k < 1) { G.E.surf.foam(gx, gz, 6, 6, 0, 0.4, 0.5); if (rnd() < dt * 12) G.fx.splash(gx, gz, 0, 0.8, [0.6, 1, 0.85], [0.1, 0.4, 0.35]); } G.fx.sprite(0, gx, 5, gz, 7 * k, 0.12, 0.8, 0.5, 0.5); }
    if (t > 13.2) { const k = smooth(13.2, 14, t) * (0.9 + 0.1 * Math.sin(t * 20)), m = P.toW(0, 7.7, 16.4); P.ship.jawOpen = smooth(13.4, 13.7, t) * (1 - smooth(14.9, 15.2, t)); G.fx.sprite(0, m.x, m.y, m.z, 5 * k, 1.6, 0.7, 0.16, 0.9); Lights.add(m.x, m.y, m.z, 60, 2.2 * k, 1.0 * k, 0.3 * k, 3); if (P.ship.jawOpen > 0.2) for (let i = 0; i < 3; i++) G.fx.puff(1, m.x, m.y, m.z, fx * rnd(24, 40) + rnd(-3, 3), rnd(-1, 5), fz * rnd(24, 40) + rnd(-3, 3), rnd(0.5, 0.9), 0.8, rnd(3, 5), [1, 0.44, 0.07], [0.13, 0.1, 0.1], 1.7, -4); }
  };
  const K0 = (t, r, f, y, lr, lf, ly, fov) => [t, { p: [rx * r + fx * f, y, rz * r + fz * f], l: [rx * lr + fx * lf, ly, rz * lr + fz * lf], f: fov }]; // 배는 왼쪽, 해는 오른쪽에 둔다
  const K = [K0(0, 15, -46, 11, 4, 60, 18, 50), K0(4.2, 13, -40, 8, 1, 70, 23, 46), K0(8.8, 10, -36, 7, -2, 70, 25, 50), K0(12.2, 16, -21, 9, 3, 50, 9.5, 52), [14.0, { p: [rx * 13 + fx * 30, 5.2, rz * 13 + fz * 30], l: [fx * 6, 7.5, fz * 6], f: 44 }], [18.0, { p: [rx * 11 + fx * 26, 4.6, rz * 11 + fz * 26], l: [fx * 8, 7.6, fz * 8], f: 40 }]];
  G.cam.shot = null; G.cam.rel = 0; G.cam.cine(() => { let i = 0; while (i < K.length - 2 && K[i + 1][0] <= t) i++; const a = K[i], b = K[i + 1], hard = b[0] === 14.0; const q = hard ? (t > 13.0 ? 1 : ease.io2(clamp((t - a[0]) / 0.9)) * 0.0) : ease.io2(clamp((t - a[0]) / (b[0] - a[0]))); const m = (u, v) => u.map((w, j) => lerp(w, v[j], q)); const p = m(a[1].p, b[1].p), l = m(a[1].l, b[1].l); return { p: [p[0] + x, p[1], p[2] + z], l: [l[0] + x, l[1], l[2] + z], f: lerp(a[1].f, b[1].f, q) }; }, 0); G.titleStep(0.016);
}

// ---------------- 종장: 해가 돌아온다
export function epilogue(ui, done) {
  const P = G.P, x0 = P.x, z0 = P.z; G.mode = 'title'; G.en.length = 0; G.bul.length = 0; G.haz.length = 0; G.isles = []; const h0 = P.h, h1 = -18 * DEG; let t = 0, x = x0, z = z0, h = h0, over = false; const L = Array.from({ length: 26 }, () => ({ a: rnd(TAU), d: rnd(18, 90), s: rnd() })), W = Array.from({ length: 34 }, () => ({ a: rnd(TAU), d: rnd(14, 100), s: rnd(), dl: rnd(9) })); const end = () => { if (over) return; over = true; ui.skip = null; ui.caption(null); done(); }; G.titleOff = () => { G.titleStep = G.titleDraw = G.titleOff = null; }; ui.skip = end; const cap = [[1.0, '검은 용이 물 밑으로 가라앉자, 삼켰던 해가 떠올랐다.'], [6.2, '떠돌던 배들이 하나둘 등불을 끄고 잠들었다.'], [11.2, '거북선은 뱃머리를 돌려, 노래를 부르며 돌아갔다.']]; let ci = 0;
  G.titleStep = (dt) => { t += dt; PAL.dawn.sunD = dir(-19, lerp(5, 16.5, ease.io2(clamp(t / 10)))); while (!over && ci < cap.length && cap[ci][0] <= t) ui.caption(cap[ci++][1]); h = h + clamp((((h1 - h + Math.PI) % TAU) + TAU) % TAU - Math.PI, -0.5 * dt, 0.5 * dt); const sp = 8; x += Math.sin(h) * sp * dt; z += Math.cos(h) * sp * dt; P.dead = false; P.hp = P.S.hp; sail(x, z, h, sp, dt); if (t > 17) end(); };
  G.titleDraw = () => { cranes(t + 14, 7, x + Math.sin(h1) * 110, 38, z + Math.cos(h1) * 110, h1 + 1.5, 10); for (const q of L) { const lx = x0 + Math.sin(q.a) * q.d + Math.sin(h1) * 60, lz = z0 + Math.cos(q.a) * q.d + Math.cos(h1) * 60, k = smooth(2, 5, t - q.s * 2), y = Waves.height(lx, lz); if (k <= 0) continue; put('lotus', lx, y - 1.6 * (1 - k), lz, q.a + t * 0.05, 0, 0, 0.9, 0, 0, q.s); G.fx.sprite(0, lx, y + 1.0, lz, 2.6 * k, 1.5, 0.8, 0.25, 0.7); } for (const w of W) { const k = clamp((t - w.dl) / 7); if (k <= 0 || k >= 1) continue; const wx = x0 + Math.sin(w.a) * w.d + Math.sin(h1) * 50 + Math.sin(t + w.s * 9) * 2, wz = z0 + Math.cos(w.a) * w.d + Math.cos(h1) * 50; G.fx.sprite(1, wx, 1 + k * k * 60, wz, 2.0, 0.5, 1.5, 1.2, (1 - k) * smooth(0, 0.1, k), w.s); } };
  G.cam.rel = 0; G.cam.cine((s) => { const k = ease.io2(clamp(s / 16)), a = h1 + lerp(0.5, -0.32, k), d = lerp(48, 62, k); return { p: [x - Math.sin(a) * d, lerp(9, 17, k), z - Math.cos(a) * d], l: [x + Math.sin(h1) * 40, lerp(12, 15, k), z + Math.cos(h1) * 40], f: 50 }; }, 2.2); void damp;
}
