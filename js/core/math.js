import * as THREE from 'three';
export const V3 = THREE.Vector3, Quat = THREE.Quaternion, PI = Math.PI, TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
export const wrap = a => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; }, dampA = (a, b, k, dt) => a + wrap(b - a) * (1 - Math.exp(-k * dt));
export const toward = (a, b, d) => a < b ? Math.min(b, a + d) : Math.max(b, a - d);
/** critically tunable spring */
export class Spring { constructor(k = 120, c = 14, x = 0) { this.k = k; this.c = c; this.x = x; this.v = 0; this.t = x; } step(dt) { let n = Math.max(1, Math.ceil(dt / .008)); const h = dt / n; while (n--) { this.v += ((this.t - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h; } return this.x; } kick(v) { this.v += v; } set(x) { this.x = this.t = x; this.v = 0; } }
/** keyframes: [[t, v...], ...] with smooth easing */
export function track(K, t, out) { let i = 0; const n = K.length; if (t <= K[0][0]) i = -1; else if (t >= K[n - 1][0]) i = n - 1; else while (t > K[i + 1][0]) i++; const m = K[0].length - 1; out = out || new Array(m); if (i < 0 || i >= n - 1) { const k = K[i < 0 ? 0 : n - 1]; for (let j = 0; j < m; j++) out[j] = k[j + 1]; return out; } const a = K[i], b = K[i + 1]; let s = (t - a[0]) / (b[0] - a[0]); s = s * s * (3 - 2 * s); for (let j = 0; j < m; j++) out[j] = a[j + 1] + (b[j + 1] - a[j + 1]) * s; return out; }
export const fwd = (yaw, out = new V3()) => out.set(Math.sin(yaw), 0, Math.cos(yaw)), dirOf = (yaw, pitch, out = new V3()) => { const c = Math.cos(pitch); return out.set(Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c); };
const _x = new V3(), _y = new V3(), _z = new V3(), _m = new THREE.Matrix4(), _n = new THREE.Matrix4();
const frame = (d, h, m) => { _x.copy(d).normalize(); _z.copy(h).addScaledVector(_x, -h.dot(_x)); if (_z.lengthSq() < 1e-8) _z.set(_x.y, -_x.x, .01).addScaledVector(_x, -_z.dot(_x)); _z.normalize(); _y.crossVectors(_z, _x); return m.makeBasis(_x, _y, _z); };
/** rotation that carries (direction d0, side h0) onto (d1, h1) */
export const mapFrames = (d0, h0, d1, h1, q) => { frame(d0, h0, _m).transpose(); frame(d1, h1, _n).multiply(_m); return q.setFromRotationMatrix(_n); };
export const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)], gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * .82;
