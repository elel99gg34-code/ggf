// 파도: CPU(부력)와 GPU(셰이더)가 같은 식을 쓴다.
import { U, NW, NR } from './shared.js';
import { TAU } from '../core/math.js';

// 방향(도), 파장(m), 진폭, 속도배율
const SPEC = [
  [20, 78, 1.05, 0.9],
  [-34, 47, 0.74, 0.95],
  [62, 29, 0.46, 1.0],
  [-78, 18.5, 0.27, 1.05],
  [8, 11.5, 0.15, 1.1],
];
const W = SPEC.map(([deg, len, amp, sp]) => {
  const k = TAU / len, a = (deg * Math.PI) / 180;
  return { kx: Math.sin(a) * k, kz: Math.cos(a) * k, om: Math.sqrt(9.8 * k) * sp, amp, k, ph: Math.random() * TAU, a: amp };
});

export const Waves = {
  amp: 1, t: 0,
  rings: Array.from({ length: NR }, () => ({ x: 0, z: 0, r: 0, a: 0, a0: 0, sp: 0, life: 0 })),
  vortex: { x: 0, z: 0, R: 1, d: 0 },
  ri: 0,

  update(dt) {
    for (let i = 0; i < NW; i++) {
      const w = W[i]; w.ph = (w.ph - w.om * dt) % TAU;
      w.a = w.amp * this.amp * (i < 2 ? 1 : Math.min(1, 0.55 + 0.45 * this.amp));
      U.uWv.value[i].set(w.kx, w.kz, w.k * 0.016, w.a);
      U.uWp.value[i] = w.ph;
    }
    for (let i = 0; i < NR; i++) {
      const r = this.rings[i];
      if (r.a !== 0) {
        r.r += r.sp * dt; r.life -= dt;
        r.a = r.life > 0 ? r.a0 * Math.min(1, r.life) : 0;
      }
      U.uRing.value[i].set(r.x, r.z, r.r, r.a);
    }
    const v = this.vortex; U.uVortex.value.set(v.x, v.z, v.R, v.d);
  },
  ring(x, z, a = 1.5, sp = 26, life = 3, r0 = 2) {
    const r = this.rings[this.ri]; this.ri = (this.ri + 1) % NR;
    r.x = x; r.z = z; r.r = r0; r.a = r.a0 = a; r.sp = sp; r.life = life;
  },
  height(x, z) {
    let h = 0;
    for (let i = 0; i < NW; i++) { const w = W[i]; h += w.a * (Math.exp(Math.sin(w.kx * x + w.kz * z + w.ph) - 1) - 0.4658); }
    for (let i = 0; i < NR; i++) {
      const r = this.rings[i];
      if (r.a !== 0) { const dx = x - r.x, dz = z - r.z; const q = (Math.sqrt(dx * dx + dz * dz) - r.r) * 0.16; h += r.a * Math.exp(-q * q); }
    }
    const v = this.vortex;
    if (v.d !== 0) { const dx = x - v.x, dz = z - v.z; h -= v.d / (1 + ((dx * dx + dz * dz) / (v.R * v.R)) * 2.2); }
    return h;
  },
};
