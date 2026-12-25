// 소리 재료: 잡음, 거르개, 줄, 가죽, 쇠, 목청. 녹음 파일 없이 전부 셈으로 만든다
export const TAU = Math.PI * 2;
export const rng = (s) => { s = Math.imul(s + 1, 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; };
export const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const lerp = (a, b, k) => a + (b - a) * k, clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
// 꺾은선 값: [[t, v], ...]
export const line = (P) => (t) => { let i = 0; while (i < P.length - 1 && P[i + 1][0] <= t) i++; if (i >= P.length - 1) return P[P.length - 1][1]; const a = P[i], b = P[i + 1]; return t <= a[0] ? a[1] : lerp(a[1], b[1], (t - a[0]) / (b[0] - a[0])); };

// 상태변수 거르개: 자르는 주파수를 소리 도중에 움직여도 튀지 않는다
class SVF {
  constructor(sr) { this.sr = sr; this.a = this.b = 0; this.lo = this.bd = this.hi = 0; this.set(1000, 0.7); }
  set(f, q) { const g = Math.tan(Math.PI * Math.min(f, this.sr * 0.45) / this.sr); this.k = 1 / q; this.a1 = 1 / (1 + g * (g + this.k)); this.a2 = g * this.a1; this.a3 = g * this.a2; }
  run(x) { const v3 = x - this.b, v1 = this.a1 * this.a + this.a2 * v3, v2 = this.b + this.a2 * this.a + this.a3 * v3; this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; this.lo = v2; this.bd = v1 * this.k; this.hi = x - this.k * v1 - v2; }
}

export class Snd {
  constructor(sec, sr = 44100, seed = 1) { this.sr = sr; this.n = Math.ceil(sec * sr); this.d = new Float32Array(this.n); this.r = rng(seed); }
  rr(a, b) { return a + (b - a) * this.r(); }
  // 울림 하나: 잦아드는 사인. b/bt 는 때린 순간의 음 높이 쏠림, am 은 맥놀이
  mode(f, a, d, { b = 0, bt = 0.03, at = 0, atk = 0.0006, ph = 0, am = 0, amf = 5, up = 0 } = {}) {
    const { sr, d: D } = this, i0 = Math.floor(at * sr), dt = 1 / sr, w = TAU * f * dt, k = Math.exp(-dt / d), kb = Math.exp(-dt / bt); let p = ph, e = a, q = b; const n = Math.min(this.n, i0 + Math.ceil(d * 7.5 * sr) + Math.ceil(atk * sr)); const na = Math.max(1, atk * sr), wa = TAU * amf * dt;
    for (let i = i0, j = 0; i < n; i++, j++) { p += w * (1 + q + (up ? up * j * dt : 0)); q *= kb; let g = e; if (j < na) g *= j / na; else e *= k; if (am) g *= 1 - am * (0.5 + 0.5 * Math.cos(wa * j)); D[i] += Math.sin(p) * g; } return this;
  }
  // 잡음 덩어리. f 는 [시작, 끝] 또는 꺾은선 함수, env 를 주면 그 모양을 따른다
  noise(a, { at = 0, atk = 0.0008, d = 0.1, len, f = 1000, f2, ft = 0.1, q = 0.7, type = 'lo', env, gate = 0, gf = 40, pink = 0 } = {}) {
    const { sr, d: D, r } = this, i0 = Math.floor(at * sr), L = len ?? atk + d * 7, n = Math.min(this.n, i0 + Math.ceil(L * sr)), s = new SVF(sr), dt = 1 / sr, F = typeof f === 'function' ? f : f2 ? (t) => f2 + (f - f2) * Math.exp(-t / ft) : null; if (!F) s.set(f, q); let g1 = 1, gt = 0, pk = 0, ea = env ? env(0) : 0, es = 0;
    for (let i = i0, j = 0; i < n; i++, j++) {
      const t = j * dt; if (F && (j & 15) === 0) s.set(F(t), q); let x = r() * 2 - 1; if (pink) { pk += (x - pk) * 0.12; x = lerp(x, pk * 3.4, pink); } if (env && (j & 15) === 0) { ea += es * 16; es = (env(t + 16 * dt) - ea) / 16; } let e = env ? ea + es * (j & 15) : t < atk ? t / atk : Math.exp(-(t - atk) / d); if (gate) { if (gt-- <= 0) { g1 = r() < gate ? 0.12 + r() * 0.3 : 1; gt = (sr / gf) * (0.4 + r() * 1.2); } e *= g1; }
      s.run(x); D[i] += (type === 'lo' ? s.lo : type === 'bp' ? s.bd : s.hi) * a * e;
    } return this;
  }
  // 흩어진 조각들: 나무 부스러기, 물방울, 엽전
  bits(n, t0, t1, fn, pow = 1) { for (let i = 0; i < n; i++) { const k = Math.pow(this.r(), pow); fn(lerp(t0, t1, k), i, k); } return this; }
  // 뜯은 줄: 삼각으로 당긴 모양과 약간의 거친 결에서 출발하는 고리형 지연선
  pluck(f, a, { at = 0, dec = 1.2, br = 0.5, pick = 0.14, rough = 0.35, gl = 0.004 } = {}) {
    const { sr, r } = this, P = sr / f, S = clamp(0.5 - br * 0.44, 0.03, 0.5), D = Math.floor(P - S - 0.2), fr = P - S - D, C = (1 - fr) / (1 + fr), N = D + 2, y = new Float32Array(N), rho = Math.pow(10, (-3 * P) / (sr * dec)); let lp = 0, dc = 0; const m = Math.max(2, Math.floor(D * pick));
    for (let i = 0; i < D; i++) { const tri = i < m ? i / m : 1 - (i - m) / (D - m); lp += (r() * 2 - 1 - lp) * (0.25 + br * 0.6); y[i] = (tri - 0.5) * (1 - rough) * 1.6 + lp * rough * 1.7; dc += y[i]; } dc /= D; for (let i = 0; i < D; i++) y[i] -= dc;
    let x1 = 0, ax = 0, ay = 0, p = 0, h = 0; const i0 = Math.floor(at * sr), n = Math.min(this.n, i0 + Math.ceil(dec * 1.15 * sr)), na = gl * sr, fade = Math.max(1, sr * 0.03);
    for (let i = i0, j = 0; i < n; i++, j++) { const x = y[p]; const l = rho * ((1 - S) * x + S * x1); x1 = x; const o = C * (l - ay) + ax; ax = l; ay = o; y[p] = o; if (++p >= D) p = 0; const v = x - h; h += v * 0.004; this.d[i] += v * a * (j < na ? j / na : 1) * (i > n - fade ? (n - i) / fade : 1); } return this;
  }
  // 목청: 톱니 떨림을 모음 공명으로 거른다. f0·amp·F 는 시간 함수
  voice(a, { at = 0, len = 1, f0, amp, F, q = 7, noise = 0.1, jit = 0.01, sub = 0, rough = 0, rf = 30, gains = [1, 0.6, 0.3] }) {
    const { sr, d: D, r } = this, i0 = Math.floor(at * sr), n = Math.min(this.n, i0 + Math.ceil(len * sr)), S = gains.map(() => new SVF(sr)), dt = 1 / sr; let p = r(), j1 = 0, cyc = 0, f = 100, e = 0, rp = r() * 6, lpn = 0;
    for (let i = i0, j = 0; i < n; i++, j++) {
      const t = j * dt; if ((j & 15) === 0) { f = f0(t); e = amp(t); const V = F(t); for (let k = 0; k < S.length; k++) S[k].set(V[k], q * (k ? 1.25 : 1)); } p += f * (1 + j1) * dt; if (p >= 1) { p -= 1; cyc ^= 1; j1 = (r() - 0.5) * 2 * jit; }
      const inc = f * dt; let x = 2 * p - 1; if (p < inc) { const u = p / inc; x -= u + u - u * u - 1; } else if (p > 1 - inc) { const u = (p - 1) / inc; x -= u * u + u + u + 1; } if (sub && cyc) x *= 1 - sub; const w = r() * 2 - 1; lpn += (w - lpn) * 0.45; x += lpn * noise * 2.2; let g = e; if (rough) { rp += TAU * rf * dt * (0.8 + 0.4 * r()); g *= 1 - rough * (0.5 + 0.5 * Math.sin(rp)); } let y = 0; for (let k = 0; k < S.length; k++) { S[k].run(x); y += S[k].bd * gains[k]; } D[i] += y * g * a;
    } return this;
  }
  // 관악기처럼 셀수록 밝아지는 배음 더미
  brass(a, f, len, { at = 0, atk = 0.12, rel = 0.3, H = 16, tilt = 0.75, br = 0.16, vib = 0.006, vf = 5, rise = 0.06, dr = 0 } = {}) {
    const { sr, d: D } = this, i0 = Math.floor(at * sr), n = Math.min(this.n, i0 + Math.ceil(len * sr)), dt = 1 / sr; const e = (t) => clamp(t / atk) * (t > len - rel ? clamp((len - t) / rel) : 1); const ph = Array.from({ length: H }, () => this.r() * TAU), am = Array.from({ length: H }, (_, h) => 1 / Math.pow(h + 1, tilt));
    let p = 0, g = 0, A = new Float32Array(H); for (let i = i0, j = 0; i < n; i++, j++) { const t = j * dt; if ((j & 31) === 0) { g = e(t); for (let h = 0; h < H; h++) A[h] = f * (h + 1) > sr * 0.42 ? 0 : am[h] * Math.pow(g, 1 + h * br); } p += TAU * f * dt * (1 - rise * Math.exp(-t / 0.07) + vib * Math.sin(TAU * vf * t) * clamp(t * 1.4 - 0.4) + dr * t); let y = 0; for (let h = 0; h < H; h++) if (A[h] > 0.002) y += Math.sin(p * (h + 1) + ph[h]) * A[h]; D[i] += y * a * g; } return this;
  }
  add(s, at = 0, a = 1, rate = 1) { const i0 = Math.floor(at * this.sr), D = this.d, S = s.d, n = Math.min(this.n - i0, Math.floor(S.length / rate) - 1); if (rate === 1) for (let i = 0; i < n; i++) D[i0 + i] += S[i] * a; else for (let i = 0; i < n; i++) { const x = i * rate, k = x | 0; D[i0 + i] += lerp(S[k], S[k + 1], x - k) * a; } return this; }
  // RBJ 쌍이차 거르개
  eq(type, f, q = 0.7, g = 0) {
    const w = (TAU * f) / this.sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = Math.pow(10, g / 40); let b0, b1, b2, a0, a1, a2;
    if (type === 'lp') { b0 = b2 = (1 - c) / 2; b1 = 1 - c; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else if (type === 'hp') { b0 = b2 = (1 + c) / 2; b1 = -(1 + c); a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else if (type === 'pk') { b0 = 1 + al * A; b1 = a1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; } else { const s = 2 * Math.sqrt(A) * al; b0 = A * (A + 1 + (A - 1) * c + s); b1 = -2 * A * (A - 1 + (A + 1) * c); b2 = A * (A + 1 + (A - 1) * c - s); a0 = A + 1 - (A - 1) * c + s; a1 = 2 * (A - 1 - (A + 1) * c); a2 = A + 1 - (A - 1) * c - s; }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; const D = this.d; for (let i = 0; i < this.n; i++) { const x = D[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; D[i] = y; } return this;
  }
  drive(k) { const D = this.d, g = 1 / Math.tanh(k); for (let i = 0; i < this.n; i++) D[i] = Math.tanh(D[i] * k) * g; return this; }
  rev() { this.d.reverse(); return this; }
  fade(i = 0, o = 0.02) { const D = this.d, a = Math.floor(i * this.sr), b = Math.floor(o * this.sr); for (let j = 0; j < a; j++) D[j] *= j / a; for (let j = 0; j < b; j++) D[this.n - 1 - j] *= j / b; return this; }
  // 귀에 들리는 크기를 맞춘다: 60ms 창에서 가장 큰 순간을 db 로
  loud(db) {
    const D = this.d, w = Math.floor(this.sr * 0.06), k1 = Math.exp((-TAU * 110) / this.sr), k2 = Math.exp((-TAU * 1500) / this.sr); let lp = 0, l2 = 0, e = 0, m = 0; const E = new Float32Array(this.n); for (let i = 0; i < this.n; i++) { lp = D[i] + (lp - D[i]) * k1; const h = D[i] - lp; l2 = h + (l2 - h) * k2; const y = h * 1.45 - l2 * 0.45; E[i] = y * y; e += E[i]; if (i >= w) e -= E[i - w]; if (e > m) m = e; }
    const g = Math.pow(10, db / 20) / Math.sqrt(m / w + 1e-12); let pk = 0; for (let i = 0; i < this.n; i++) { D[i] *= g; const a = Math.abs(D[i]); if (a > pk) pk = a; } this.pk = pk; return this;
  }
}

// 이음매 없는 바탕 소리: 한 바퀴를 두 번 돌려 뒤쪽만 쓴다
export function loop(sec, sr, seed, fn) { const s = new Snd(sec * 2, sr, seed); fn(s); const n = Math.floor(sec * sr), o = new Snd(sec, sr, 1); o.d = s.d.slice(n, n * 2); o.n = n; const x = Math.floor(sr * 0.35); for (let i = 0; i < x; i++) { const k = i / x; o.d[n - x + i] = o.d[n - x + i] * Math.sqrt(1 - k) + s.d[n - x + i] * Math.sqrt(k); } return o; }
// 메아리 결: 물 위로 퍼지는 넓은 울림
export function impulse(sr, sec, seed) {
  const n = Math.floor(sr * sec), out = [0, 1].map((c) => { const r = rng(seed + c * 77), d = new Float32Array(n); let a = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / sr, w = r() * 2 - 1; const k = 0.55 * Math.exp(-t * 1.9) + 0.05; a += (w - a) * k; b += (a - b) * 0.006; d[i] = (a - b) * Math.exp(-t * (6.9 / sec) * 0.92) * (t < 0.018 ? t / 0.018 : 1) / Math.sqrt(k); } for (const [t, g] of [[0.013, 0.5], [0.021, -0.42], [0.034, 0.36], [0.047, 0.3], [0.071, -0.24], [0.098, 0.2]]) { const i = Math.floor((t + c * 0.0037) * sr); d[i] += g * 1.6; } return d; }); let e = 0; for (const d of out) for (let i = 0; i < n; i++) e += d[i] * d[i]; const g = 1 / Math.sqrt(e / 2); for (const d of out) for (let i = 0; i < n; i++) d[i] *= g; return out;
}
export { lerp, clamp };
