// 카메라: 추적, 흔들림, 연출용 고정 시점
import * as THREE from '../../vendor/three.module.min.js';
import { G, Waves } from './core.js';
import { clamp, damp, dampAngle, angDiff, lerp, noise1, ease, dist2, smooth } from '../core/math.js';

export class Cam {
  constructor(cam) { this.c = cam; this.yaw = 0; this.pos = new THREE.Vector3(0, 15, -40); this.look = new THREE.Vector3(); this.fov = 55; this.trauma = 0; this.dist = 40; this.hgt = 15; this.ox = 0; this.oy = 0; this.side = 0; this.shot = null; this.kick = 0; this.zoom = 1; this.k = 1; this.idle = 9; }
  snap() { const P = G.P; this.yaw = P.h; this.ox = this.oy = this.side = 0; this.k = 1; this._play(1e3); }
  // 연출 시점: fn(t)->{p:[x,y,z], l:[x,y,z], f}
  cine(fn, blend = 0.8) { this.shot = fn; this.st = 0; this.bl = blend; this.p0 = this.pos.clone(); this.l0 = this.look.clone(); this.f0 = this.fov; }
  release(blend = 1) { if (!this.shot) return; this.shot = null; this.rel = blend; this.rt = 0; this.p0 = this.pos.clone(); this.l0 = this.look.clone(); this.f0 = this.fov; }
  _want(dt) {
    const P = G.P, port = this.c.aspect < 0.85; const I = G.inp;
    if (I && (I.cx || I.cy)) { this.ox -= I.cx * 0.0052; this.oy = clamp(this.oy + I.cy * 0.0032, -0.32, 0.62); this.idle = 0; I.cx = I.cy = 0; } else if (!I || !I.dragging) { this.idle += dt; if (this.idle > 0.9) { this.ox = damp(this.ox, 0, 1.8, dt); this.oy = damp(this.oy, 0, 1.4, dt); } }
    if (I && I.cz) { this.zoom = clamp(this.zoom * (1 + I.cz * 0.0009), 0.72, 1.5); I.cz = 0; }
    // 적이 몰린 뱃전 쪽으로 살짝 시선을 돌린다
    let sx = 0, w = 0; for (const e of G.en) { const d = Math.sqrt(dist2(e.x, e.z, P.x, P.z)); if (d < 100) { const a = angDiff(P.h, Math.atan2(e.x - P.x, e.z - P.z)); const k = (1 - d / 100) * (e.big ? 3 : 1); if (Math.abs(a) < 2.3) { sx += clamp(a, -1.2, 1.2) * k; } w += k; } }
    let tgt = w > 0.3 ? clamp((sx / w) * 0.38, -0.42, 0.42) : 0; let dk = 1;
    if (G.boss && !G.boss.dead) { const B = G.boss, a = angDiff(P.h, Math.atan2(B.x - P.x, B.z - P.z)); const q = Math.abs(a); tgt = Math.sign(a) * clamp(q - 0.36, 0, 1.25) * (1 - smooth(2.35, 2.95, q)); dk = 1.24; }
    this.side = damp(this.side, tgt, G.boss ? 1.7 : 1.1, dt); this.k = damp(this.k, dk * (1 + clamp(w, 0, 9) * 0.014) * (port ? 1.26 : 1), 1.2, dt);
    this.yaw = dampAngle(this.yaw, P.h, 2.1, dt); const y = this.yaw + this.side + this.ox; const D = 39 * this.k * this.zoom, el = 0.36 + this.oy * 0.9 + (port ? 0.10 : 0) + (this.k - 1) * 0.12; const s = Math.sin(y), c = Math.cos(y);
    const ch = Math.cos(el), sh = Math.sin(el); const sp = clamp(P.sp / 40);
    return { p: [P.x - s * D * ch, 3.2 + D * sh + P.y * 0.35, P.z - c * D * ch], l: [P.x + s * (13 + sp * 5), 4.6 + P.y * 0.45, P.z + c * (13 + sp * 5)], f: (port ? 66 : 55) + sp * 9 + this.kick * 6 };
  }
  _play(dt) { const w = this._want(dt); const k = dt > 100 ? 1 : 1 - Math.exp(-7 * dt); this.pos.x += (w.p[0] - this.pos.x) * k; this.pos.y += (w.p[1] - this.pos.y) * k * 0.7; this.pos.z += (w.p[2] - this.pos.z) * k; this.look.x += (w.l[0] - this.look.x) * k; this.look.y += (w.l[1] - this.look.y) * k * 0.7; this.look.z += (w.l[2] - this.look.z) * k; this.fov += (w.f - this.fov) * k; }
  update(dt, rdt) {
    this.kick = damp(this.kick, 0, 5, dt);
    if (this.shot) { this.st += rdt; const o = this.shot(this.st); const b = this.bl > 0 ? ease.io2(clamp(this.st / this.bl)) : 1; this.pos.set(lerp(this.p0.x, o.p[0], b), lerp(this.p0.y, o.p[1], b), lerp(this.p0.z, o.p[2], b)); this.look.set(lerp(this.l0.x, o.l[0], b), lerp(this.l0.y, o.l[1], b), lerp(this.l0.z, o.l[2], b)); this.fov = lerp(this.f0, o.f || 50, b); }
    else if (this.rel) { this.rt += rdt; const w = this._want(rdt), b = ease.io2(clamp(this.rt / this.rel)); this.pos.set(lerp(this.p0.x, w.p[0], b), lerp(this.p0.y, w.p[1], b), lerp(this.p0.z, w.p[2], b)); this.look.set(lerp(this.l0.x, w.l[0], b), lerp(this.l0.y, w.l[1], b), lerp(this.l0.z, w.l[2], b)); this.fov = lerp(this.f0, w.f, b); if (b >= 1) this.rel = 0; }
    else if (dt > 0) this._play(dt);
    this.trauma = Math.max(0, this.trauma - rdt * 1.5); const q = this.trauma * this.trauma, t = performance.now() / 1000; const c = this.c;
    const gy = Waves.height(this.pos.x, this.pos.z) + 1.6; c.position.set(this.pos.x + noise1(t * 21) * q * 1.6, Math.max(this.pos.y, gy) + noise1(t * 23 + 7) * q * 1.5, this.pos.z + noise1(t * 22 + 13) * q * 1.6); c.lookAt(this.look.x, this.look.y, this.look.z); c.rotateZ(noise1(t * 17 + 3) * q * 0.045 + (G.P && !this.shot ? G.P.rol * -0.10 : 0));
    if (Math.abs(c.fov - this.fov) > 0.01) { c.fov = this.fov; c.updateProjectionMatrix(); }
  }
}
