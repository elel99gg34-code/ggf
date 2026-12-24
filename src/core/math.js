// 수학 유틸리티: 보간, 난수, 노이즈, 이징
export const TAU = Math.PI * 2;
export const PI = Math.PI;
export const DEG = Math.PI / 180;

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, x) => clamp((x - a) / (b - a));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const sign = (x) => (x < 0 ? -1 : 1);
export const hypot = (x, y) => Math.sqrt(x * x + y * y);
export const dist2 = (ax, az, bx, bz) => { const x = ax - bx, z = az - bz; return x * x + z * z; };

// 각도 차이를 -PI..PI 로
export const angDiff = (a, b) => {
  let d = (b - a) % TAU;
  if (d > PI) d -= TAU; else if (d < -PI) d += TAU;
  return d;
};
export const dampAngle = (a, b, k, dt) => a + angDiff(a, b) * (1 - Math.exp(-k * dt));
export const turnTo = (a, b, max) => { const d = angDiff(a, b); return a + clamp(d, -max, max); };

// ---- 이징
export const ease = {
  in2: (t) => t * t,
  out2: (t) => 1 - (1 - t) * (1 - t),
  in3: (t) => t * t * t,
  out3: (t) => 1 - Math.pow(1 - t, 3),
  io2: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  io3: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out5: (t) => 1 - Math.pow(1 - t, 5),
  outBack: (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2),
  outElastic: (t) => (t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1),
};

// ---- 난수 (mulberry32)
export class Rng {
  constructor(seed = 1) { this.s = seed >>> 0; }
  f() {
    let t = (this.s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  r(a, b) { return a + (b - a) * this.f(); }
  i(n) { return Math.floor(this.f() * n); }
  s1() { return this.f() * 2 - 1; }
  pick(arr) { return arr[this.i(arr.length)]; }
  chance(p) { return this.f() < p; }
  gauss() { return (this.f() + this.f() + this.f() + this.f() - 2) / 1.0; }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = this.i(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
}
export const R = new Rng((Math.random() * 1e9) | 0); // 게임용 전역 난수
export const rnd = (a = 1, b) => (b === undefined ? R.f() * a : a + (b - a) * R.f());

// ---- 값 노이즈
const hash3 = (x, y, z) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const noise3 = (x, y, z) => {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(hash3(ix, iy, iz), hash3(ix + 1, iy, iz), fx), l(hash3(ix, iy + 1, iz), hash3(ix + 1, iy + 1, iz), fx), fy),
    l(l(hash3(ix, iy, iz + 1), hash3(ix + 1, iy, iz + 1), fx), l(hash3(ix, iy + 1, iz + 1), hash3(ix + 1, iy + 1, iz + 1), fx), fy), fz);
};
export const noise1 = (x) => noise3(x, 17.3, 5.1) * 2 - 1;
export const fbm3 = (x, y, z, o = 4) => {
  let a = 0.5, s = 0;
  for (let i = 0; i < o; i++) { s += a * noise3(x, y, z); x = x * 2.03 + 11.7; y = y * 2.03 + 3.1; z = z * 2.03 + 7.9; a *= 0.5; }
  return s;
};
