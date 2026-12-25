// Model-space pose solver for the 53-bone cast skeleton. Bind rotations are identity, so a bone's model-space
// rotation carries bind directions straight onto posed directions.
import * as THREE from 'three'; import { V3, Quat, mapFrames, clamp, PI } from '../core/math.js';
const A = new V3(), B = new V3(), C = new V3(), D = new V3(), E = new V3(), F = new V3(), q1 = new Quat(), q2 = new Quat(), AX = [new V3(1, 0, 0), new V3(0, 1, 0), new V3(0, 0, 1)];
export class Skel {
  constructor(root) {
    this.root = root; this.b = []; this.ix = {}; this.par = []; const walk = (o, p) => { let me = p; if (o.isBone) { me = this.b.length; this.b.push(o); this.ix[o.name] = me; this.par.push(p); } for (const c of o.children) walk(c, me); }; walk(root, -1); const n = this.b.length;
    this.bind = this.b.map(() => new V3()); this.off = this.b.map(b => b.position.clone()); this.Q = this.b.map(() => new Quat()); this.P = this.b.map(() => new V3()); this.L = this.b.map(() => new Quat()); this.b.forEach((b, i) => { this.bind[i].copy(this.off[i]); if (this.par[i] >= 0) this.bind[i].add(this.bind[this.par[i]]); });
    this.hip = new V3().copy(this.bind[0]); const I = this.ix, g = k => this.bind[I[k]]; this.S = {};
    for (const s of ['L', 'R']) {
      const h = g('hand' + s), f0 = g('f31' + s).clone().sub(h).normalize(), k = g('f51' + s).clone().sub(g('f21' + s)), p0 = new V3().crossVectors(k, f0).multiplyScalar(s === 'L' ? 1 : -1).normalize(), palm = g('f31' + s).clone().sub(h).multiplyScalar(.72).addScaledVector(p0, .024);
      const u = g('uarm' + s), e = g('farm' + s), a = h.clone().sub(u).normalize(), el = e.clone().sub(u); el.addScaledVector(a, -el.dot(a)).normalize(); const hingeA = new V3().crossVectors(el, a).normalize();
      this.S[s] = { f0, p0, palm, curl: new V3().crossVectors(f0, p0).normalize(), hingeA, l1: u.distanceTo(e), l2: e.distanceTo(h), d1: e.clone().sub(u).normalize(), d2: h.clone().sub(e).normalize(), t1: g('thigh' + s).distanceTo(g('shin' + s)), t2: g('shin' + s).distanceTo(g('foot' + s)), td1: g('shin' + s).clone().sub(g('thigh' + s)).normalize(), td2: g('foot' + s).clone().sub(g('shin' + s)).normalize(), sg: s === 'L' ? 1 : -1, el: new V3(), i: { clav: I['clav' + s], u: I['uarm' + s], f: I['farm' + s], w: I['wrist' + s], h: I['hand' + s], t: I['thigh' + s], s: I['shin' + s], ft: I['foot' + s], toe: I['toe' + s], fg: [1, 2, 3, 4, 5].map(n => [1, 2, 3].map(j => I[`f${n}${j}${s}`])) } };
    }
  }
  /** position of bone i from its parent's current pose */
  place(i) { const p = this.par[i]; if (p < 0) this.P[i].copy(this.hip); else this.P[i].copy(this.off[i]).applyQuaternion(this.Q[p]).add(this.P[p]); return this.P[i]; }
  set(i, q) { this.Q[i].copy(q); return this.place(i); }
  follow(i) { this.Q[i].copy(this.Q[this.par[i]]); return this.place(i); }
  /** place the palm of hand `s` at `pos` with fingers along f and palm facing p (model space). pole = elbow direction */
  arm(s, pos, f, p, pole, reach = 1) {
    const S = this.S[s], I = S.i; mapFrames(S.f0, S.p0, f, p, this.Q[I.h]); const wrist = A.copy(S.palm).applyQuaternion(this.Q[I.h]).negate().add(pos); this.place(I.u); const sh = this.P[I.u];
    B.subVectors(wrist, sh); let d = B.length(); const mx = (S.l1 + S.l2) * .995; if (d > mx) { B.multiplyScalar(mx / d); wrist.copy(sh).add(B); d = mx; } const mn = Math.abs(S.l1 - S.l2) + .06; if (d < mn) { B.multiplyScalar(mn / Math.max(d, 1e-4)); wrist.copy(sh).add(B); d = mn; }
    const a = B.multiplyScalar(1 / d), x = (S.l1 * S.l1 - S.l2 * S.l2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, S.l1 * S.l1 - x * x)); C.copy(pole).addScaledVector(a, -pole.dot(a)); if (C.lengthSq() < 1e-6) C.set(0, -1, 0).addScaledVector(a, a.y); C.normalize(); const el = S.el.copy(sh).addScaledVector(a, x).addScaledVector(C, y), h = D.crossVectors(C, a).normalize();
    E.subVectors(el, sh); mapFrames(S.d1, S.hingeA, E, h, this.Q[I.u]); this.P[I.f].copy(el); E.subVectors(wrist, el); mapFrames(S.d2, S.hingeA, E, h, this.Q[I.f]); this.P[I.h].copy(wrist);
    // half of the hand's roll is taken by the forearm twist bone
    q1.copy(this.Q[I.f]).invert().multiply(this.Q[I.h]); const ax = S.d2, dt = q1.x * ax.x + q1.y * ax.y + q1.z * ax.z; let ang = 2 * Math.atan2(dt, q1.w); if (ang > PI) ang -= 2 * PI; if (ang < -PI) ang += 2 * PI; ang = clamp(ang, -2.2, 2.2); q2.setFromAxisAngle(ax, ang * .62); this.Q[I.w].copy(this.Q[I.f]).multiply(q2); this.place(I.w); q2.setFromAxisAngle(ax, ang * .18); this.Q[I.f].multiply(q2);
  }
  /** finger curls: c = [thumb, index, middle, ring, little] 0..1, spread, thumb opposition */
  fingers(s, c, th = .5, sp = 0) {
    const S = this.S[s], I = S.i.fg, H = this.Q[S.i.h]; for (let n = 0; n < 5; n++) for (let j = 0; j < 3; j++) { const i = I[n][j], pq = j ? this.Q[I[n][j - 1]] : H; if (n === 0) { const k = c[0]; A.copy(S.f0); q1.setFromAxisAngle(A, S.sg * (j ? 0 : -th * 1.05)); B.copy(S.p0).multiplyScalar(-1).addScaledVector(S.f0, -.25).normalize(); q2.setFromAxisAngle(C.crossVectors(S.f0, S.p0).normalize(), [.05, .35, .75][j] * k); D.copy(S.p0); q1.multiply(q2); q2.setFromAxisAngle(D, S.sg * [-.1, -.25, -.45][j] * k); q1.multiply(q2); } else { q1.setFromAxisAngle(S.curl, [1.15, 1.55, 1.0][j] * c[n]); if (!j && sp) { q2.setFromAxisAngle(S.p0, S.sg * sp * (n - 2.5) * .12); q1.premultiply(q2); } } this.Q[i].copy(pq).multiply(q1); this.place(i); }
  }
  /** foot bone at pos, knee toward pole, foot yaw/pitch as a rotation */
  leg(s, pos, fq, pole, toe = 0) {
    const S = this.S[s], I = S.i; this.place(I.t); const h = this.P[I.t]; A.subVectors(pos, h); let d = A.length(); const mx = (S.t1 + S.t2) * .998; if (d > mx) { A.multiplyScalar(mx / d); d = mx; } const mn = .22; if (d < mn) { A.multiplyScalar(mn / Math.max(d, 1e-4)); d = mn; } B.copy(h).add(A); const a = A.multiplyScalar(1 / d), x = (S.t1 * S.t1 - S.t2 * S.t2 + d * d) / (2 * d), y = Math.sqrt(Math.max(0, S.t1 * S.t1 - x * x)); C.copy(pole).addScaledVector(a, -pole.dot(a)).normalize(); E.copy(h).addScaledVector(a, x).addScaledVector(C, y); D.crossVectors(C, a).normalize();
    F.subVectors(E, h); mapFrames(S.td1, AX[0], F, D, this.Q[I.t]); this.P[I.s].copy(E); F.subVectors(B, E); mapFrames(S.td2, AX[0], F, D, this.Q[I.s]); this.P[I.ft].copy(B); this.Q[I.ft].copy(fq); q1.setFromAxisAngle(AX[0], toe); this.Q[I.toe].copy(fq).multiply(q1); this.place(I.toe);
  }
  /** push the model-space solution into the bones */
  write() { for (let i = 0; i < this.b.length; i++) { const p = this.par[i], b = this.b[i]; if (p < 0) { b.quaternion.copy(this.Q[i]); b.position.copy(this.hip); } else b.quaternion.copy(q1.copy(this.Q[p]).invert().multiply(this.Q[i])); } }
}
