// 소리 총괄: 섞는 판, 효과음, 장단을 앞서 깔아 두는 악사들
import { bake, GAYA, GEO } from './bank.js';
import { CUES } from './score.js';
import { impulse, rng, hz } from './dsp.js';

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
// 악기 자리: [크기, 좌우, 메아리]
const SEAT = {
  dae: [0.31, 0, 0.24], buk: [0.52, -0.2, 0.18], bukx: [0.5, -0.2, 0.2], kung: [0.6, -0.34, 0.14], deok: [0.84, 0.34, 0.16], jing: [0.66, 0.12, 0.35], jingS: [0.55, 0.2, 0.4], kk: [0.92, 0.42, 0.16], kkm: [0.86, 0.42, 0.1], kk2: [0.84, -0.44, 0.16], bara: [0.8, -0.1, 0.3], swell: [0.6, 0, 0.3], bak: [0.6, 0, 0.3], mok: [0.5, 0.2, 0.3], chime: [0.5, 0.5, 0.7], tbell: [0.7, 0, 0.5], rattle: [0.6, -0.3, 0.5],
  gaya: [1.05, -0.38, 0.34], geo: [0.54, 0.12, 0.12], daeg: [0.72, 0.14, 0.55], hae: [0.56, 0.30, 0.42], tps: [0.66, -0.10, 0.34], aja: [0.55, -0.14, 0.35], cho: [1.1, 0, 0.45], chu: [0.9, 0, 0.55], sub: [0.32, 0, 0], brs: [0.72, 0, 0.35],
};
// 부는 악기와 켜는 악기. os: [파형, 어긋남, 크기], bz 청 울림, air 입김, sc 첫 음을 밀어 올리는 폭, vd 떠는 폭(센트), eq
const LEAD = {
  dae: { seat: 'daeg', os: [['dae', 0, 0.5]], bz: 0.075, air: 0.10, at: 0.085, rel: 0.16, sc: -65, pt: 0.085, vr: 4.5, vd: 72, am: 0.16, g: 1, eq: [['lowpass', 7600, 0.5, 0]] },
  hae: { seat: 'hae', os: [['hae', -3, 0.42], ['hae', 4, 0.2]], bz: 0, air: 0.028, at: 0.07, rel: 0.13, sc: -50, pt: 0.10, vr: 5.4, vd: 58, am: 0.12, g: 0.85, eq: [['highpass', 230, 0.7, 0], ['peaking', 620, 1.3, 5], ['peaking', 1450, 1.8, 7], ['peaking', 2900, 1.8, 4], ['lowpass', 5600, 0.6, 0]] },
  tps: { seat: 'tps', os: [['tps', -4, 0.4], ['tps', 5, 0.26]], bz: 0, air: 0.02, at: 0.035, rel: 0.10, sc: -110, pt: 0.07, vr: 5.7, vd: 62, am: 0.10, g: 0.9, eq: [['highpass', 380, 0.7, 0], ['peaking', 1180, 1.4, 5], ['peaking', 2750, 1.6, 4], ['lowpass', 6800, 0.6, 0]] },
  aja: { seat: 'aja', os: [['hae', -5, 0.5], ['hae', 5, 0.35]], bz: 0, air: 0.05, at: 0.14, rel: 0.22, sc: -80, pt: 0.14, vr: 4.8, vd: 78, am: 0.18, g: 1.1, eq: [['peaking', 240, 1.1, 5], ['peaking', 760, 1.5, 4], ['lowpass', 2400, 0.6, 0]] },
};
const WAVES = { dae: [1, 0.5, 0.27, 0.13, 0.07, 0.035, 0.02, 0.01], chg: Array.from({ length: 30 }, (_, i) => (i < 5 ? 0 : 1 / (i + 1) ** 0.35)), tps: [0.42, 0.7, 1, 0.98, 0.86, 0.7, 0.62, 0.5, 0.42, 0.33, 0.27, 0.22, 0.18, 0.14, 0.11, 0.09, 0.07, 0.055, 0.045, 0.035], hae: [1, 0.72, 0.55, 0.5, 0.38, 0.33, 0.26, 0.22, 0.2, 0.16, 0.13, 0.12, 0.1, 0.08, 0.07, 0.06, 0.05, 0.045, 0.04, 0.035] };

export { SEAT };
// 한 곡: 마디 단위로 악보를 펼치고 때가 된 소리만 내보낸다
class Cue {
  constructor(au, name, t0) {
    const d = CUES[name]; this.au = au; this.name = name; this.d = d; this.u = d.u; this.n = d.n; this.t = t0; this.b = 0; this.q = []; this.sw = d.sw; this.rnd = rng(name.length * 91 + Math.floor(t0 * 13)); this.g = au.gain(1, au.mIn); this.r = au.gain(1, au.mRv); this.cs = {}; this.end = 0;
    this.pc = [...d.sc].sort((a, b) => a - b); this.vib = au.C.createOscillator(); this.vib.frequency.value = 5.1; this.vib.start(t0);
  }
  up(m, s) { let i = m + s; while (!this.pc.includes(((i % 12) + 12) % 12)) i += s; return i; }
  ch(n) { if (this.cs[n]) return this.cs[n]; const au = this.au, [g, p, r] = SEAT[n], i = au.gain(g), pn = au.pan(p); i.connect(pn); pn.connect(this.g); if (r) { const s = au.gain(r); i.connect(s); s.connect(this.r); } return (this.cs[n] = i); }
  at(t, f) { this.q.push({ t, f }); }
  pump(until, k) {
    let add = 0; while (!this.end && this.t < until + 0.15) { this.d.bar(this, this.b, this.t, k); this.b++; this.t += this.n * this.u; add = 1; if (this.d.once) this.end = 1; } const q = this.q; if (add) q.sort((a, b) => b.t - a.t);
    while (q.length && q[q.length - 1].t < until) { const e = q.pop(); if (e.t > this.au.now - 0.1) e.f(Math.max(e.t, this.au.now + 0.001)); }
  }
  stop(t, fade) { this.end = 1; this.q.length = 0; for (const n of [this.g, this.r]) { n.gain.cancelScheduledValues(t); n.gain.setTargetAtTime(0, t, fade / 3); } this.vib.stop(t + fade * 2 + 0.5); setTimeout(() => { this.g.disconnect(); this.r.disconnect(); }, (fade * 2 + 1) * 1000); }
  // ---- 악보가 부르는 것
  hit(n, t, v, o = {}) { if (v < 0.03) return; const j = 1 + (this.rnd() - 0.5) * 0.014; this.at(t + (this.rnd() - 0.5) * 0.006, (T) => { const [s, g] = this.au.src(n, (o.r || 1) * j, v); g.connect(this.ch(n)); s.start(T); }); }
  pl(n, t, m, v, o = {}) {
    this.at(t, (T) => { const S = n === 'gaya' ? GAYA : GEO; let b = S[0]; for (const x of S) if (Math.abs(x - m) < Math.abs(b - m)) b = x; const r = 2 ** ((m - b) / 12), [s, g] = this.au.src(n + b, r, v), P = s.playbackRate; P.setValueAtTime(r * (1 + 0.007 * v), T); P.linearRampToValueAtTime(r, T + 0.07); g.connect(this.ch(n)); s.start(T);
      if (o.dur) { g.gain.setValueAtTime(v, T + o.dur); g.gain.setTargetAtTime(0, T + o.dur, 0.05); } if (o.to) { let r1 = r; for (const [dt, mm] of o.to) { const r2 = 2 ** ((mm - b) / 12); P.setValueAtTime(r1, T + dt); P.linearRampToValueAtTime(r2, T + dt + 0.07); r1 = r2; } }
      if (o.vib) { const d = this.au.gain(0); this.vib.connect(d); d.connect(P); d.gain.setValueAtTime(0, T + 0.12); d.gain.linearRampToValueAtTime(r * o.vib, T + 0.4); d.gain.setTargetAtTime(0, T + 1.3, 0.4); s.onended = () => { this.vib.disconnect(d); d.disconnect(); }; } });
  }
  // 가락을 뜯는다: 미끄러지는 음은 줄을 눌러 잇고, 긴 음은 농현하며 한 번 더 뜯는다
  mel(n, N, t, v, tr = 0) {
    const u = this.u; for (let i = 0; i < N.length; i++) { const e = N[i]; if (e.s && i) continue; const T = t + e.p * u, to = []; let j = i + 1; while (N[j] && N[j].s) { to.push([(N[j].p - e.p) * u, N[j].m + tr]); j++; } const L = e.l * u, a = v * (e.a ? 1.2 : 0.9 + 0.2 * this.rnd()); if (e.g) this.pl(n, T - 0.075, this.up(e.m, e.g) + tr, a * 0.5, { dur: 0.07 }); this.pl(n, T, e.m + tr, a, { to, vib: e.v ? 0.034 : L > 0.7 ? 0.010 : 0 }); if (L > 1.1) { this.pl(n, T + L * 0.5, e.m + tr, a * 0.55, { vib: e.v ? 0.034 : 0.012 }); if (L > 1.9) this.pl(n, T + L * 0.76, e.m + tr - 12 + (tr < 0 ? 12 : 0), a * 0.42, {}); } }
  }
  line(k, N, t, v, o = {}) { this.at(t - 0.08, () => this.au.lead(this, k, N, t, o.u || this.u, v, o)); }
  pad(n, t, len, M, v, o = {}) {
    this.at(t, (T) => { const au = this.au, C = au.C, B = au.bank[n], b0 = n === 'cho' ? 50 : 62, at = Math.min(o.at || 1.4, len * 0.6), g = au.gain(0); g.connect(this.ch(n)); const a = (v * 0.8) / Math.sqrt(M.length); g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(a, T + at); g.gain.setTargetAtTime(0, T + Math.max(at, len - 0.6), 0.5); M.forEach((m, i) => { for (const s of [-1, 1]) { const x = C.createBufferSource(), p = au.pan(s * (0.35 + i * 0.12)); x.buffer = B.b[0]; x.loop = true; x.playbackRate.value = 2 ** ((m - b0 + s * 0.05) / 12); x.connect(p); p.connect(g); x.start(T, this.rnd() * 4); x.stop(T + len + 2.4); } }); });
  }
  bow(t, len, M, v) {
    this.at(t, (T) => { const au = this.au, C = au.C, f = C.createBiquadFilter(), g = au.gain(0); f.type = 'lowpass'; f.frequency.value = 620; f.Q.value = 0.6; f.connect(g); g.connect(this.ch('aja')); const a = (v * 0.34) / Math.sqrt(M.length); g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(a, T + Math.min(1.6, len * 0.5)); g.gain.setTargetAtTime(0, T + len - 0.7, 0.5); const w = C.createOscillator(), wg = au.gain(a * 0.28); w.frequency.value = 0.31; w.connect(wg); wg.connect(g.gain); w.start(T + 1.6); w.stop(T + len - 0.7); for (const m of M) for (const d of [-6, 5]) { const o = C.createOscillator(); o.setPeriodicWave(au.W.hae); o.frequency.value = hz(m); o.detune.value = d; o.connect(f); o.start(T); o.stop(T + len + 2); } });
  }
  brs(t, len, M, v) {
    this.at(t, (T) => { const au = this.au, C = au.C, f = C.createBiquadFilter(), g = au.gain(0); f.type = 'lowpass'; f.Q.value = 0.9; f.frequency.setValueAtTime(180, T); f.frequency.linearRampToValueAtTime(400 + v * 1300, T + 0.26); f.frequency.setTargetAtTime(330, T + 0.4, len * 0.4); f.connect(g); g.connect(this.ch('brs')); g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(v * 0.5, T + 0.11); g.gain.setTargetAtTime(v * 0.36, T + 0.2, 0.3); g.gain.setTargetAtTime(0, T + len - 0.12, 0.12); for (const m of M) for (const d of [-7, 6]) { const o = C.createOscillator(); o.type = 'sawtooth'; const h = hz(m); o.frequency.setValueAtTime(h * 0.94, T); o.frequency.exponentialRampToValueAtTime(h, T + 0.12); o.detune.value = d; const og = au.gain(0.42 / M.length ** 0.6); o.connect(og); og.connect(f); o.start(T); o.stop(T + len + 0.9); } });
  }
  sub(t, m, len, v) { this.at(t, (T) => { const au = this.au, o = au.C.createOscillator(), g = au.gain(0); while (m < 31) m += 12; o.type = 'triangle'; o.frequency.setValueAtTime(hz(m) * 1.5, T); o.frequency.exponentialRampToValueAtTime(hz(m), T + 0.03); g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(v * 0.42, T + 0.008); g.gain.setTargetAtTime(0, T + len * 0.55, len * 0.22); o.connect(g); g.connect(this.ch('sub')); o.start(T); o.stop(T + len * 1.9 + 0.1); }); }
}

export class Audio {
  constructor(o = {}) { this.o = o; this.C = null; this.live = false; this.cue = null; this.want = null; this.k = 0.25; this.kT = 0.25; this.kF = 0; this.dk = 0; this.mv = 0.7; this.sv = 0.8; this.st = {}; this.nv = 0; this.cr = 4; this.am = {}; this.now = 0; }
  // 일꾼에게 먼저 맡긴다. 막혀 있으면 부팅 중에 직접 굽는다
  hire() { try { const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); const J = (this.job = { p: 0, ok: 0 }); const fail = () => { if (J.out) return; J.dead = 1; w.terminate(); }; w.onmessage = (e) => { const m = e.data; J.ok = 1; if (m.p) J.p = m.p; if (m.out) { J.p = 1; J.out = m.out; } }; w.onerror = (e) => { if (e.preventDefault) e.preventDefault(); fail(); }; J.t0 = performance.now(); J.fail = fail; } catch { this.job = null; } }
  *build() {
    try { this.C = this.o.ctx || new (window.AudioContext || window.webkitAudioContext)({ latencyHint: this.o.q === 0 ? 'balanced' : 'interactive' }); } catch { return; }
    this._desk(); yield 0.02; let B = null; const J = this.job; if (J) { while (!J.out && !J.dead) { if (!J.ok && performance.now() - J.t0 > 4000) J.fail(); yield 0.02 + J.p * 0.9; } B = J.out; this.job = null; } if (!B) { const it = bake(); let r; while (!(r = it.next()).done) yield 0.02 + r.value * 0.9; B = r.value; }
    this.bank = {}; for (const k in B) { const { v, o } = B[k], S = { b: [], i: 0, o }; if (['sea', 'rain', 'wind', 'ember'].includes(k)) S.b.push(this.buf(v)); else for (const s of v) S.b.push(this.buf([s])); this.bank[k] = S; } yield 0.97;
    for (const k of ['sea', 'rain', 'wind', 'ember']) { const s = this.C.createBufferSource(), g = this.gain(0, this.aB); s.buffer = this.bank[k].b[0]; s.loop = true; s.connect(g); s.start(); this.am[k] = g; } if (this.o.ctx) { this.live = true; } yield 1;
  }
  buf(v) { const n = v[0].n; let sr = v[0].sr, D = v.map((s) => s.d), b; try { b = this.C.createBuffer(D.length, n, sr); } catch { D = D.map((d) => { const u = new Float32Array(d.length * 2); for (let i = 0; i < d.length; i++) { u[i * 2] = d[i]; u[i * 2 + 1] = (d[i] + (d[i + 1] || 0)) / 2; } return u; }); sr *= 2; b = this.C.createBuffer(D.length, D[0].length, sr); } D.forEach((d, i) => b.copyToChannel ? b.copyToChannel(d.subarray(0, b.length), i) : b.getChannelData(i).set(d.subarray(0, b.length))); return b; }
  gain(v = 1, to) { const g = this.C.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
  pan(p) { if (this.C.createStereoPanner) { const n = this.C.createStereoPanner(); n.pan.value = p; return n; } return this.gain(1); }
  comp(th, ra, at, re, kn) { const c = this.C.createDynamicsCompressor(); c.threshold.value = th; c.ratio.value = ra; c.attack.value = at; c.release.value = re; c.knee.value = kn; return c; }
  _desk() {
    const C = this.C, lim = this.comp(-5, 16, 0.002, 0.12, 4); this.out = this.gain(0.86); this.out.connect(lim); lim.connect(C.destination); const mc = this.comp(-19, 2.4, 0.02, 0.22, 10), sc = this.comp(-15, 3.2, 0.004, 0.16, 8); this.mV = this.gain(0.7, mc); mc.connect(this.gain(0.8, this.out)); this.sV = this.gain(0.8, sc); sc.connect(this.gain(0.78, this.out)); this.mD = this.gain(1, this.mV); this.mL = C.createBiquadFilter(); this.mL.type = 'lowpass'; this.mL.frequency.value = 15900; this.mL.Q.value = 0.4; this.mL.connect(this.mD); const air = C.createBiquadFilter(), low = C.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 3200; air.gain.value = 4; low.type = 'lowshelf'; low.frequency.value = 110; low.gain.value = -2.5; air.connect(low); low.connect(this.mL); this.mIn = this.gain(1, air);
    const [L, R] = impulse(C.sampleRate, this.o.q === 0 ? 1.2 : 2.4, 9), ir = C.createBuffer(2, L.length, C.sampleRate); ir.getChannelData(0).set(L); ir.getChannelData(1).set(R); const cv = C.createConvolver(); cv.normalize = false; cv.buffer = ir; const hp = C.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 190; hp.connect(cv); cv.connect(this.gain(0.55, this.out)); this.rv = hp; this.mRV = this.gain(0.7, hp); this.mRv = this.gain(1, this.mRV); this.sRv = this.gain(0.8, hp); this.aV = this.gain(0.8, this.out); this.aB = this.gain(1, this.aV);
    this.W = {}; for (const k in WAVES) { const w = WAVES[k], n = w.length + 1, re = new Float32Array(n), im = new Float32Array(n), r = rng(k.length * 7 + 1); w.forEach((a, i) => { const p = k === 'chg' ? r() * 6.28 : i * 0.5; re[i + 1] = a * Math.sin(p); im[i + 1] = a * Math.cos(p); }); this.W[k] = C.createPeriodicWave(re, im); }
  }
  // 손을 대야 소리가 풀린다
  unlock() { const C = this.C; if (!C || !this.bank) return; if (C.state === 'suspended' && !this.hid) C.resume().catch(() => {}); if (this.live) return; const go = () => { if (this.live || C.state !== 'running') return; this.live = true; if (this.want) this.music(this.want); }; go(); if (!this.live && !this.wt) { this.wt = 1; C.addEventListener ? C.addEventListener('statechange', go) : (C.onstatechange = go); } }
  hide(h) { this.hid = h; if (!this.C || !this.live) return; if (h) this.C.suspend().catch(() => {}); else this.C.resume().catch(() => {}); }
  src(n, rate, v) { const B = this.bank[n], s = this.C.createBufferSource(), g = this.gain(v); s.buffer = B.b[(B.i = (B.i + 1) % B.b.length)]; s.playbackRate.value = rate; s.connect(g); return [s, g]; }
  // ---- 효과음
  play(n, { vol = 1, pan = 0, rate = 1, far = 0, dur } = {}) {
    if (!this.live || !this.bank || vol < 0.02) return; const B = this.bank[n]; if (!B) return; const o = B.o, t = this.C.currentTime, S = this.st[n] || (this.st[n] = { t: -9, n: 0, h: 0, ht: 0 }); if (t - S.t < (o.gap || 0.03) || S.n >= (o.max || 4) || (this.nv > 38 && (o.pri || 1) < 2)) return; S.h *= Math.exp(-(t - S.ht) * 3.2); S.ht = t; let v = vol / (1 + S.h * 0.22); S.h += 1; S.t = t; S.n++; this.nv++;
    if (n === 'soul') { const st = Math.round((rate - 1) / 0.04), P = (this.cue ? this.cue.pc : [0, 2, 5, 7, 9]).map((p) => (p + 10) % 12).sort((a, b) => a - b); rate = 0.5 * 2 ** ((P[st % 5] + 12 * Math.min(1, Math.floor(st / 5))) / 12); v *= 1 + Math.min(st, 9) * 0.02; }
    const [s, g] = this.src(n, rate, v); let e = g; if (far > 0.12) { const f = this.C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 9500 * Math.pow(0.09, far); g.connect(f); e = f; } if (pan) { const p = this.pan(pan); e.connect(p); e = p; } e.connect(this.sV); const rv = (o.rv || 0.06) + far * 0.5; const r = this.gain(rv, this.sRv); e.connect(r); s.start(); if (dur) { g.gain.setValueAtTime(v, t + dur); g.gain.setTargetAtTime(0, t + dur, 0.16); s.stop(t + dur + 1); } s.onended = () => { S.n--; this.nv--; r.disconnect(); };
    if (o.dip && vol > 0.5) { const d = this.dk ? 0.5 : 1, G = this.mD.gain; G.cancelScheduledValues(t); G.setTargetAtTime(d * (1 - o.dip), t, 0.02); G.setTargetAtTime(d, t + 0.32, 0.45); }
  }
  // ---- 음악
  music(n) {
    this.want = n; if (!this.live || !CUES[n]) return; if (this.cue && this.cue.name === n && !this.cue.end) return; const t = this.C.currentTime, d = CUES[n]; if (this.cue) this.cue.stop(t, d.fade || 1); this.now = t; this.kF = 0; this.k = d.hot || 0.2; this.cue = new Cue(this, n, t + (d.lead || 0.2)); if (d.amb) for (const k in this.am) this.am[k].gain.setTargetAtTime(d.amb[k] || 0, t, 0.9);
  }
  intensity(k) { this.kF = k; } heat(k) { this.kT = k; }
  duck(on) { this.dk = on; if (!this.C) return; const t = this.C.currentTime; for (const [p, a, b] of [[this.mL.frequency, 900, 15900], [this.mD.gain, 0.5, 1], [this.mRv.gain, 0.6, 1], [this.aB.gain, 0.45, 1]]) { p.cancelScheduledValues(t); p.setTargetAtTime(on ? a : b, t, on ? 0.1 : 0.22); } }
  vol(m, s) { this.mv = m; this.sv = s; if (!this.C) return; const t = this.C.currentTime, q = (p, v) => p.setTargetAtTime(v, t, 0.03); q(this.mV.gain, m ** 1.5); q(this.mRV.gain, m ** 1.5); q(this.sV.gain, s ** 1.5); q(this.sRv.gain, s ** 1.5); q(this.aV.gain, s ** 1.5); }
  update(rdt) {
    if (!this.live || this.C.state !== 'running') return; const t = (this.now = this.C.currentTime), hot = this.cue && this.cue.d.hot, T = Math.max(this.kT, this.kF, hot || 0); this.k += (T - this.k) * (1 - Math.exp(-rdt * (T > this.k ? 1.4 : 0.35))); if (this.cue) this.cue.pump(t + 0.26, this.k);
    if (!this.dk && (this.cr -= rdt) < 0) { this.cr = 5 + Math.random() * 9; this.play('creak', { vol: 0.5 + Math.random() * 0.5, pan: Math.random() - 0.5, rate: 0.8 + Math.random() * 0.4 }); }
  }
  // 가락 한 줄기: 한 숨에 이어 부르는 소리를 주파수 하나로 끌고 간다
  lead(c, kind, N, t0, u, v, o) {
    const C = this.C, L = LEAD[kind], tr = o.tr || 0; if (t0 < C.currentTime - 0.3) return; t0 -= L.at * 0.35; const end = t0 + N.len * u + 0.7, out = this.gain(0, c.ch(L.seat)), pre = this.gain(1); let x = pre; for (const [ty, f, q, g] of L.eq) { const b = C.createBiquadFilter(); b.type = ty; b.frequency.value = f; b.Q.value = q; b.gain.value = g; x.connect(b); x = b; } x.connect(out);
    const F = [], os = (w, d, g, to) => { const s = C.createOscillator(); s.setPeriodicWave(this.W[w]); s.detune.value = d; const a = this.gain(g, to); s.connect(a); s.start(Math.max(t0 - 0.05, C.currentTime)); s.stop(end); F.push(s.frequency); return [s, a]; }; const O = L.os.map(([w, d, g]) => os(w, d, g, pre)[0]); let bz = null; if (L.bz) { const b = C.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = 3300; b.Q.value = 0.7; b.connect(pre); const [s, a] = os('chg', 0, 0, b); O.push(s); bz = a.gain; }
    const nz = C.createBufferSource(), nb = C.createBiquadFilter(), ng = this.gain(0, pre); nz.buffer = this.bank.wn.b[0]; nz.loop = true; nb.type = 'bandpass'; nb.Q.value = 2.2; nz.connect(nb); nb.connect(ng); nz.start(Math.max(t0 - 0.05, C.currentTime), c.rnd()); nz.stop(end); F.push(nb.frequency);
    const vf = C.createOscillator(), vn = this.gain(0), vc = this.gain(L.vd), va = this.gain(L.am, pre.gain); vf.frequency.value = L.vr * (0.94 + c.rnd() * 0.12); vf.connect(vn); vn.connect(vc); vn.connect(va); vf.start(t0); vf.stop(end); const dr = C.createOscillator(), dg = this.gain(5); dr.frequency.value = 0.6 + c.rnd() * 0.5; dr.connect(dg); dr.start(t0); dr.stop(end); for (const s of O) { vc.connect(s.detune); dg.connect(s.detune); }
    const set = (f, t) => { for (const p of F) p.setValueAtTime(f, t); }, to = (f, t) => { for (const p of F) p.exponentialRampToValueAtTime(f, t); }; let pf = 0;
    N.forEach((n, i) => {
      const nx = N[i + 1], pv = N[i - 1], T = t0 + n.p * u + (i ? (c.rnd() - 0.5) * 0.014 : 0), D = n.l * u, f = hz(n.m + tr), join = nx && nx.p === n.p + n.l, tied = pv && pv.p + pv.l === n.p, A = v * L.g * (n.a ? 1.16 : 1) * (0.94 + c.rnd() * 0.12);
      if (n.g) { const g = hz(c.up(n.m, n.g) + tr); set(g, T - 0.004); set(g, T + 0.05); to(f, T + 0.095); } else if (n.k) { const g = hz(n.m + 1 + tr); set(g, T - 0.004); set(g, T + Math.min(0.16, D * 0.35)); to(f, T + Math.min(0.16, D * 0.35) + 0.07); } else if (tied) { const w = n.s ? L.pt * 1.5 : L.pt * 0.45; set(pf, T - w * 0.35); to(f, T + w * 0.65); } else { set(f * 2 ** (L.sc / 1200), T - 0.012); to(f, T + 0.075); } pf = f;
      const G = out.gain; G.setTargetAtTime(A, T, (tied && n.s ? 0.03 : L.at / 3)); if (D > 0.9) { G.setTargetAtTime(A * 1.14, T + D * 0.3, D * 0.16); G.setTargetAtTime(A * 0.86, T + D * 0.66, D * 0.16); } if (!join) G.setTargetAtTime(0, T + Math.max(0.05, D - 0.06), L.rel / 2.6); else if (!nx.s) G.setTargetAtTime(A * 0.5, T + D - 0.034, 0.012);
      const V = vn.gain, dl = n.v ? 0.2 : 0.36; V.setTargetAtTime(0, T - 0.01, 0.025); if (D > dl + 0.12) V.setTargetAtTime(n.v ? 1 : 0.3, T + dl, n.v ? 0.17 : 0.24); const Z = ng.gain; Z.setTargetAtTime(L.air * (tied && n.s ? 0.8 : 2.6), T - 0.005, 0.01); Z.setTargetAtTime(L.air * 0.8, T + 0.06, 0.05); if (bz) { bz.setTargetAtTime(L.bz * v * (n.v ? 1.7 : n.a ? 1.5 : 0.8), T + 0.04, 0.07); }
    });
  }
  // 소리 없이 미리 셈할 때(점검용)
  dry(n, sec, k) { this.music(n); this.k = k; for (let t = 0; t < sec; t += 0.25) { this.now = 0; this.cue.pump(t, k); } }
}
