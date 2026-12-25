// 바다마다의 색 대본. 석채(石彩) 이름을 따온 팔레트를 서로 보간한다.
import { U, lin } from './shared.js';
import { Waves } from './waves.js';
import { lerp, DEG } from '../core/math.js';

export const dir = (az, el) => [Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG)];

const base = {
  key: dir(-40, 38), keyC: lin('#ffffff', 1.1), ambU: lin('#8fb4c8', 0.75), ambD: lin('#4a5a70', 0.6), rim: lin('#ffffff', 0.5), ink: lin('#120f12'),
  fog: lin('#ccd5cc'), fogP: [90, 420, 0.035, 0.35], top: lin('#3a7894'), mid: lin('#9dbfb4'), hor: lin('#efe0b8'),
  glowD: dir(-23, 9), glow: lin('#ffd9a0', 0.42),
  mA: lin('#2c5f8a'), mB: lin('#3c8a68'), mC: lin('#a5743f'), mM: lin('#eddfb6'), mI: lin('#1c1a18'),
  deep: lin('#0d4460'), shal: lin('#2b8f97'), sss: lin('#7fe6c4', 0.5), foam: lin('#fffaf0'), line: lin('#0a2434'), oc: [1, 1, 0.9, 1],
  sunD: dir(-23, 10), sunP: [0.052, 1, 0, 1], sunC: lin('#d8371f', 1.25), moonD: dir(23, 10), moonP: [0.052, 1, 0.5, 1.1], moonC: lin('#fff8e6', 1.0),
  cl: [0.4, 1, 0, 1], clA: lin('#fff6e0'), clB: lin('#c8c8b4'), star: 0, wave: 1.0,
  exp: 1.0, bloom: 0.7, sat: 1.05, con: 1.02, vig: 0.4, paper: 0.12, tS: [1, 1, 1], tH: [1, 1, 1], rain: [0, 0.02, 0, 0], refl: 0.55,
};

export const PAL = {
  // 표제: 일월오봉도
  title: { ...base },
  // 첫째 바다 전의 맑은 낮
  day: { ...base, fogP: [110, 460, 0.035, 0.35], wave: 0.9, key: dir(30, 46) },
  // 1장 월하해(月下海)
  moon: {
    ...base, refl: 0.8, key: dir(30, 40), keyC: lin('#bcd6ff', 0.95), ambU: lin('#4a78a8', 0.62), ambD: lin('#1c2c50', 0.62), rim: lin('#bfe2ff', 0.75), ink: lin('#04060c'),
    fog: lin('#4d7690'), fogP: [80, 400, 0.030, 0.45], top: lin('#070d26'), mid: lin('#17305c'), hor: lin('#4f7c98'),
    glowD: dir(22, 10), glow: lin('#d4ecff', 0.62),
    mA: lin('#12305c'), mB: lin('#1c5068'), mC: lin('#33525c'), mM: lin('#5f8aa2'), mI: lin('#040812'),
    deep: lin('#05142e'), shal: lin('#12506e'), sss: lin('#35c8bc', 0.55), foam: lin('#e6f4ff'), line: lin('#020814'), oc: [1, 1, 0.85, 1.5],
    sunP: [0.055, 0, 0, 0], moonD: dir(22, 10.5), moonP: [0.092, 1, 1, 1.12], moonC: lin('#fff4d8', 1.0),
    cl: [0.42, 1, 0, 0.8], clA: lin('#7fa6c4'), clB: lin('#1a3054'), star: 1, wave: 1.0,
    exp: 1.08, bloom: 1.0, sat: 1.08, con: 1.04, vig: 0.55, paper: 0.11, tS: [0.94, 0.98, 1.08], tH: [1.02, 1.0, 0.96],
  },
  // 2장 뇌우해(雷雨海)
  storm: {
    ...base, refl: 0.6, key: dir(60, 52), keyC: lin('#c6cfe6', 0.72), ambU: lin('#7484a0', 0.66), ambD: lin('#2c3044', 0.7), rim: lin('#cfd8ff', 0.6), ink: lin('#07070b'),
    fog: lin('#5d6777'), fogP: [55, 320, 0.022, 0.6], top: lin('#14121f'), mid: lin('#35344c'), hor: lin('#6b7484'),
    glowD: dir(10, 12), glow: lin('#aab4e0', 0.22),
    mA: lin('#23273c'), mB: lin('#33404a'), mC: lin('#454a4e'), mM: lin('#667080'), mI: lin('#0a0a10'),
    deep: lin('#06171c'), shal: lin('#245a5c'), sss: lin('#6fd0ac', 0.42), foam: lin('#eef4f4'), line: lin('#020a0c'), oc: [1.5, 1, 0.9, 0.5],
    sunP: [0.055, 0, 0, 0], moonD: dir(10, 14), moonP: [0.06, 0, 0.5, 1], moonC: lin('#e8ecff', 0.6),
    cl: [0.95, 5, 1, 1], clA: lin('#6d6f88'), clB: lin('#1d1c2c'), star: 0, wave: 2.15,
    exp: 1.05, bloom: 0.95, sat: 0.98, con: 1.08, vig: 0.62, paper: 0.12, tS: [0.96, 0.99, 1.08], tH: [1.0, 1.0, 1.0], rain: [0.5, 0.035, 0, 0],
  },
  // 3장 적월해: 일식(日蝕)
  eclipse: {
    ...base, refl: 0.78, key: dir(-24, 40), keyC: lin('#ffcfae', 1.02), ambU: lin('#94607a', 0.62), ambD: lin('#3a1a38', 0.85), rim: lin('#ff9a5c', 1.0), ink: lin('#0a0205'),
    fog: lin('#a83a26'), fogP: [80, 420, 0.026, 0.55], top: lin('#10030a'), mid: lin('#520d16'), hor: lin('#c04424'),
    glowD: dir(-23, 14), glow: lin('#ff8a3c', 0.8),
    mA: lin('#260812'), mB: lin('#3c0f14'), mC: lin('#5a1c16'), mM: lin('#b0402a'), mI: lin('#070103'),
    deep: lin('#12040c'), shal: lin('#561624'), sss: lin('#ff7440', 0.42), foam: lin('#ffe6d4'), line: lin('#080106'), oc: [1.15, 1, 1.0, 1.35],
    sunD: dir(-23, 14.5), sunP: [0.098, 1, 1, 1.0], sunC: lin('#ff7a2a', 1), moonP: [0.05, 0, 0, 0],
    cl: [0.62, 2.4, 0, 1], clA: lin('#a8402c'), clB: lin('#230811'), star: 0.35, wave: 1.45,
    exp: 1.05, bloom: 1.1, sat: 1.08, con: 1.06, vig: 0.62, paper: 0.12, tS: [1.06, 0.95, 0.98], tH: [1.03, 1.0, 0.95],
  },
  // 종장: 여명
  dawn: {
    ...base, key: dir(20, 30), keyC: lin('#ffe2b0', 1.25), ambU: lin('#c4b49a', 0.72), ambD: lin('#5a5a78', 0.62), rim: lin('#fff0c8', 0.9),
    fog: lin('#f3d49a'), fogP: [100, 430, 0.03, 0.4], top: lin('#3d7fa8'), mid: lin('#e6b98a'), hor: lin('#fbe2a4'), glowD: dir(-18, 7), glow: lin('#ffb45c', 0.9),
    mA: lin('#2f6a94'), mB: lin('#469070'), mC: lin('#b5793c'), mM: lin('#f6dca2'), deep: lin('#10506a'), shal: lin('#3c9f98'), sss: lin('#ffd890', 0.5),
    refl: 0.65, sunD: dir(-19, 5), sunP: [0.108, 1, 0, 1], sunC: lin('#e23a1c', 1.35), moonD: dir(24, 13), moonP: [0.052, 1, 0.35, 1.0], cl: [0.5, 1, 0, 1], clA: lin('#fff0cc'), clB: lin('#e0a880'), wave: 0.8, oc: [0.9, 1, 0.9, 1.7], bloom: 0.95, exp: 1.04,
  },
};

export const mixPal = (a, b, t) => {
  const o = {};
  for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, i) => lerp(v, b[k][i], t)) : lerp(a[k], b[k], t);
  return o;
};
const nrm = (v, a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; v.set(a[0] / l, a[1] / l, a[2] / l); };

export const Scene = { cur: PAL.title, from: null, to: null, t: 0, d: 1 };
export function setPal(name, dur = 0) {
  const p = typeof name === 'string' ? PAL[name] : name;
  if (!dur) { Scene.cur = p; Scene.to = null; } else { Scene.from = Scene.cur; Scene.to = p; Scene.t = 0; Scene.d = dur; }
}
export function updatePal(E, dt) {
  const S = Scene;
  if (S.to) { S.t += dt / S.d; const t = Math.min(1, S.t); S.cur = mixPal(S.from, S.to, t * t * (3 - 2 * t)); if (t >= 1) { S.cur = S.to; S.to = null; } }
  const p = S.cur, o = E.ocean.u, s = E.sky.u, f = E.fx;
  nrm(U.uKeyDir.value, p.key); U.uKeyCol.value.fromArray(p.keyC); U.uAmbUp.value.fromArray(p.ambU); U.uAmbDn.value.fromArray(p.ambD);
  U.uRimCol.value.fromArray(p.rim); U.uInkCol.value.fromArray(p.ink); U.uFogCol.value.fromArray(p.fog); U.uFogP.value.fromArray(p.fogP);
  U.uSkyTop.value.fromArray(p.top); U.uSkyMid.value.fromArray(p.mid); U.uSkyHor.value.fromArray(p.hor); nrm(U.uGlowDir.value, p.glowD); U.uGlowCol.value.fromArray(p.glow);
  U.uMtA.value.fromArray(p.mA); U.uMtB.value.fromArray(p.mB); U.uMtC.value.fromArray(p.mC); U.uMtMist.value.fromArray(p.mM); U.uMtInk.value.fromArray(p.mI);
  o.uDeep.value.fromArray(p.deep); o.uShal.value.fromArray(p.shal); o.uSss.value.fromArray(p.sss); o.uFoamC.value.fromArray(p.foam); o.uLineC.value.fromArray(p.line);
  Waves.amp = p.wave * (E.waveMul ?? 1); o.uOc2.value.x = p.refl; o.uOc.value.set(p.oc[0], Math.max(0.35, Waves.amp), p.oc[2], p.oc[3]);
  nrm(s.uSunD.value, p.sunD); s.uSunP.value.fromArray(p.sunP); s.uSunC.value.fromArray(p.sunC); nrm(s.uMoonD.value, p.moonD); s.uMoonP.value.fromArray(p.moonP); s.uMoonC.value.fromArray(p.moonC);
  s.uCl.value.fromArray(p.cl); s.uClA.value.fromArray(p.clA); s.uClB.value.fromArray(p.clB); s.uStar.value = p.star;
  f.exposure = p.exp; f.bloom = p.bloom; f.sat = p.sat; f.con = p.con; f.vig = p.vig; f.paper = p.paper; f.tintS.fromArray(p.tS); f.tintH.fromArray(p.tH);
  E.cmpU.rain.value.set(p.rain[0], p.rain[1], U.uFlash.value, 0);
}
