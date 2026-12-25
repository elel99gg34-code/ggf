// 거북선: 조타 물리, 충파(돌진), 용의 숨결, 내구
import * as THREE from '../../vendor/three.module.min.js';
import { G, after, floatShip, body, hitstop, slowmo, shake, sfx, Waves, capCap, capDist } from './core.js';
import { TurtleShip } from '../models/turtle.js';
import { DECAL as D } from '../gfx/surface.js';
import { Lights } from '../gfx/shared.js';
import { isleHit, planks, updateIsles } from './world.js';
import { clamp, damp, lerp, dist2, rnd, angDiff, TAU, smooth } from '../core/math.js';

export const BASE = { dmg: 1, cd: 1, area: 1, spd: 1, turn: 1, crit: 0.06, critD: 2, proj: 0, regen: 0, hp: 100, armor: 0, magnet: 17, xp: 1, luck: 0, ram: 1, ramCd: 1, ramN: 1, breath: 1, breathT: 2.6, gauge: 1, dur: 1, kb: 1, coin: 1, pspd: 1, revive: 0, reroll: 2 };
const V = new THREE.Vector3();

export class Player {
  constructor(scene) { this.ship = new TurtleShip(); this.ship.addTo(scene); Object.assign(this, body(0, 0, 0, 12.2, 4.3)); this.S = { ...BASE }; this.reset(); }
  reset() {
    Object.assign(this, body(0, 0, 0, 12.2, 4.3)); this.w = 0; this.sp = 9; this.vz = 9; this.hp = this.S.hp; this.inv = 0; this.dashT = 0; this.dashCd = 0; this.dashN = 1; this.dashId = 0; this.gauge = 0; this.brT = 0; this.brK = 0; this.level = 1; this.xp = 0; this.kx = this.kz = 0; this.fl = 0; this.dead = false; this.att = 0; this.slow = 0; this.port = [0, 0]; this.aim = 0; this.stun = 0; this.ramLv = 0; this.brLv = 0; this.revived = 0; this.lowT = 0;
    const u = this.ship.u; u.uFx.value.set(0, 0, 0.2, 0); this.ship.setVisible(true); this.ship.nCan = 3;
  }
  left() { return [Math.cos(this.h), -Math.sin(this.h)]; }
  fwd() { return [Math.sin(this.h), Math.cos(this.h)]; }
  // 배 기준 좌표를 세계 좌표로
  toW(lx, ly, lz, out = V) { return out.set(lx, ly, lz).applyMatrix4(this.ship.root.matrixWorld); }
  heal(v) { if (this.dead) return; const h = Math.min(this.S.hp - this.hp, v); this.hp += h; if (h > 0.9) G.fx.num(this.x, this.y + 9, this.z, h, 3); }
  hurt(d, x, z, o = {}) {
    if (this.dead || G.mode !== 'play' || G.god) return false; if (this.dashT > 0 || this.inv > 0) { if (!o.dot && this.dashT > 0) G.fx.num(this.x, this.y + 9, this.z, '회피', 4); return false; }
    d *= G.D.dmg; if (o.dot) d *= 1 - this.S.armor * 0.03; else d = Math.max(d * 0.3, d - this.S.armor); this.hp -= d; G.stat.taken += d; const s = clamp(d / 22, 0.25, 1);
    if (o.dot) { this.fl = Math.max(this.fl, 0.12); G.E.fx.hurt = Math.max(G.E.fx.hurt, 0.35); this.dotA = (this.dotA || 0) + d; if (this.dotA > 3) { G.fx.num(this.x, this.y + 8, this.z, this.dotA, 2); this.dotA = 0; } }
    else { this.fl = 1; this.inv = 0.45; G.E.fx.hurt = Math.max(G.E.fx.hurt, 0.55 + s * 0.45); shake(0.32 + s * 0.4); hitstop(0.04 + s * 0.05); sfx('hurt', { vol: 0.6 + s * 0.4 }); G.fx.num(this.x, this.y + 9, this.z, d, 2); planks(this.x, this.y + 4, this.z, Math.ceil(2 + s * 4), 0, 0, 0, 0.8); if (x !== undefined) { const dx = this.x - x, dz = this.z - z, l = Math.hypot(dx, dz) || 1; this.kx += (dx / l) * 9 * s; this.kz += (dz / l) * 9 * s; } G.combo = Math.floor(G.combo * 0.5); }
    if (this.hp <= 0) { if (this.S.revive > this.revived) { this.revived++; this.hp = this.S.hp * 0.5; this.inv = 3; slowmo(0.25, 0.9); G.ui.toast('죽고자 하면 살 것이다', '거북선이 다시 떠오른다'); sfx('gong'); G.ringOut(1); this.gauge = 1; } else G.gameOver(); } return true;
  }
  dash() {
    if (this.dashT > 0 || this.dashCd > 0 && this.dashN < 1 || this.dead) return; if (this.dashN < 1) return; this.dashN--; if (this.dashCd <= 0) this.dashCd = this.cdMax(); this.dashT = 0.56; this.dashId++; this.ramHits = 0; this.kx = this.kz = 0; G.stat.dash++;
    G.cam.kick = 1; shake(0.22); sfx('dash'); this.att = 0; for (const e of G.en) if (e.stuck) { e.stuck = 0; e.vx = rnd(-20, 20); e.vz = rnd(-20, 20); e.stun = 1; G.hit(e, 14, { src: 'ram' }); }
    const [fx, fz] = this.fwd(); for (let i = 0; i < 10; i++) { const s = i & 1 ? 1 : -1; const q = this.toW(s * rnd(1.5, 4), 0.3, -10 + rnd(-2, 3)); G.fx.puff(2, q.x, q.y, q.z, -fx * rnd(6, 16) + rnd(-3, 3), rnd(7, 14), -fz * rnd(6, 16) + rnd(-3, 3), rnd(0.6, 1.1), 0.7, rnd(1.8, 3.2), [0.95, 0.98, 1], [0.45, 0.68, 0.78], 0.8, 20); } Waves.ring(this.x - fx * 8, this.z - fz * 8, 0.7, 30, 1.0, 3);
  }
  cdMax() { return 3.9 * this.S.ramCd; }
  breathe() { if (this.gauge < 1 || this.brT > 0 || this.dead) return; this.gauge = 0; this.brT = this.S.breathT; this.brK = 0; sfx('breath', { dur: this.S.breathT }); G.stat.breath++; G.ui.shout('용의 숨결'); shake(0.35); slowmo(0.35, 0.28); }
  update(dt) {
    const I = G.inp, S = this.S; if (I.dash) { this.dash(); I.dash = false; } if (I.breath) { this.breathe(); I.breath = false; }
    const dash = this.dashT > 0; if (dash) { this.dashT -= dt; if (this.dashT <= 0) this.endDash(); }
    if (this.dashN < S.ramN) { this.dashCd -= dt; if (this.dashCd <= 0) { this.dashN++; this.dashCd = this.dashN < S.ramN ? this.cdMax() : 0; if (this.dashN >= 1) { sfx('ready'); G.ui.ready('dash'); } } } this.inv = Math.max(0, this.inv - dt); this.stun = Math.max(0, this.stun - dt);
    const slow = clamp(this.att * 0.07 + this.slow, 0, 0.55); this.slow = damp(this.slow, 0, 3, dt); const steer = this.stun > 0 ? 0 : I.steer;
    const tr = 0.98 * S.turn * (dash ? 0.4 : 1) * (0.55 + 0.45 * clamp(this.sp / 9)) * (1 - slow * 0.5); this.w = damp(this.w, -steer * tr, 5, dt); this.h += this.w * dt;
    const s = Math.sin(this.h), c = Math.cos(this.h); let f = this.vx * s + this.vz * c, l = this.vx * c - this.vz * s; let v = (I.thr > 0 ? lerp(9.5, 15.5, I.thr) : I.thr < 0 ? 4 : 9.5) * S.spd * (1 - slow); if (this.stun > 0) v = 2;
    if (dash) f = damp(f, 48, 22, dt); else f = damp(f, v, f > v ? 1.9 : 1.15, dt); l = damp(l, 0, dash ? 7 : 1.7, dt); this.vx = s * f + c * l; this.vz = c * f - s * l; this.kx *= Math.exp(-3 * dt); this.kz *= Math.exp(-3 * dt);
    // 소용돌이에 끌려간다
    const vt = Waves.vortex; if (vt.d > 1 && !this.dead) { const dx = this.x - vt.x, dz = this.z - vt.z, d = Math.hypot(dx, dz) || 1; const k = (vt.d / 13) * smooth(vt.R * 3.0, vt.R * 0.6, d); this.kx += (-dx / d * 12 - dz / d * 13) * k * dt; this.kz += (-dz / d * 12 + dx / d * 13) * k * dt; }
    this.x += (this.vx + this.kx) * dt; this.z += (this.vz + this.kz) * dt; this.sp = f; this.lean = clamp(-this.w * f * 0.011, -0.2, 0.2) * -1; this.lift = dash ? 0.35 : 0; floatShip(this, dt, 1); if (dash) this.pit = damp(this.pit, -0.10, 9, dt);
    // 섬
    const [fx, fz] = [s, c]; for (const o of [7.5, 0, -7.5]) { const p = { x: this.x + fx * o, z: this.z + fz * o }; const q = isleHit(p, 4.1); if (q) { this.x = p.x - fx * o; this.z = p.z - fz * o; const vn = this.vx * q.nx + this.vz * q.nz; if (vn < 0) { this.vx -= q.nx * vn * 1.35; this.vz -= q.nz * vn * 1.35; this.w += (o > 0 ? 1 : -1) * (q.nx * c - q.nz * s) * 0.55 * clamp(-vn / 12); if (vn < -5 && G.t - (this.rock || 0) > 0.7) { this.rock = G.t; if (dash) { this.dashT = 0; this.endDash(); shake(0.6); hitstop(0.05); } G.god || dash || this.hurt(clamp(-vn * 0.4, 2, 7), this.x - q.nx, this.z - q.nz); sfx('wood'); G.fx.explode(this.x + fx * o - q.nx * 4, 1.5, this.z + fz * o - q.nz * 4, 0.7, [0.7, 0.7, 0.6], [0.35, 0.36, 0.36]); } } } }
    if (S.regen && !this.dead) this.hp = Math.min(S.hp, this.hp + S.regen * dt); this.sync(); this._breath(dt); this._level(); updateIsles();
  }
  sync() { const r = this.ship.root; r.position.set(this.x, this.y, this.z); r.rotation.set(this.pit, this.h, this.rol, 'YXZ'); r.updateMatrix(); r.matrixWorld.copy(r.matrix); }
  endDash() { this.dashT = 0; const S = this.S; if (this.ramLv >= 3) G.ramBurst(this); this.inv = Math.max(this.inv, 0.25); }
  need(l = this.level) { return Math.floor(5 + (l - 1) * 5.2 + Math.pow(l - 1, 1.72) * 1.15); }
  _level() { if (this.dead) return; const n = this.need(); if (this.xp >= n && G.mode === 'play' && !G.lvLock) { this.xp -= n; this.level++; G.levelUp(); } }
  // 용의 숨결: 뱃머리 부채꼴을 불태운다
  _breath(dt) {
    const sh = this.ship; let best = null, bd = 1e9; const reach = 62 * Math.sqrt(this.S.area); for (const e of G.en) if (!e.prop && !e.dead) { const dx = e.x - this.x, dz = e.z - this.z, d = Math.hypot(dx, dz); const a = angDiff(this.h, Math.atan2(dx, dz)); if (d < reach * 1.1 && Math.abs(a) < 1.15) { const w = d * (0.5 + Math.abs(a)) / (e.boss ? 6 : e.big ? 1.6 : 1); if (w < bd) { bd = w; best = a; } } }
    this.aim = damp(this.aim, best === null ? 0 : clamp(best, -0.9, 0.9), this.brT > 0 ? 5 : 2.5, dt); sh.headYaw = this.aim; sh.headPitch = damp(sh.headPitch, this.brT > 0 ? 0.12 : 0, 5, dt); sh.jawOpen = damp(sh.jawOpen, this.brT > 0 ? 1 : 0, 12, dt);
    if (this.brT <= 0) return; this.brT -= dt; const dir = this.h + this.aim, dx = Math.sin(dir), dz = Math.cos(dir); const m = this.toW(Math.sin(this.aim) * 6.2, 7.6, 9.9 + Math.cos(this.aim) * 6.2); const mx = m.x, my = m.y, mz = m.z; const K = Math.sqrt(this.S.area); const blue = this.brLv >= 5;
    const hue = blue ? [0.45, 0.75, 1.5] : [1.0, 0.44, 0.07]; for (let i = G.fx.n(150 * dt + 0.5); i > 0; i--) { const a = dir + rnd(-0.17, 0.17), v = rnd(62, 84) * K; G.fx.puff(1, mx, my, mz, Math.sin(a) * v + this.vx, rnd(-9, -3), Math.cos(a) * v + this.vz, rnd(0.55, 0.95), 0.9, rnd(4.5, 7.5) * K, hue, [0.13, 0.10, 0.10], 1.7, -4); }
    for (let i = G.fx.n(70 * dt); i > 0; i--) { const a = dir + rnd(-0.22, 0.22), v = rnd(50, 95); G.fx.glow(0, mx, my, mz, Math.sin(a) * v, rnd(-6, 5), Math.cos(a) * v, rnd(0.5, 1.0), 0.22, 0.06, [hue[0] * 3, hue[1] * 3, hue[2] * 3], hue, 1.4, 6); }
    G.fx.glow(1, mx, my, mz, 0, 0, 0, 0.09, 5, 6, [hue[0] * 2.2, hue[1] * 2.2, hue[2] * 2.2]); for (const q of [12, 28, 46]) { const gx = mx + dx * q * K, gz = mz + dz * q * K; G.E.surf.decal(D.GLOW, gx, gz, 13 + q * 0.3, 13 + q * 0.3, 0, [hue[0] * 0.8, hue[1] * 0.8, hue[2] * 0.8]); Lights.add(gx, 6, gz, 34, hue[0] * 2.4, hue[1] * 2.4, hue[2] * 2.4, 3); G.E.surf.foam(gx + rnd(-5, 5), gz + rnd(-5, 5), 6, 6, 0, 0.12, 0.3); }
    G.cam.trauma = Math.max(G.cam.trauma, 0.22); this.brK -= dt; if (this.brK <= 0) { this.brK = 0.1; const dmg = 13 * this.S.breath; for (const e of G.en) if (!e.dead) { const ex = e.x - mx, ez = e.z - mz, d = Math.hypot(ex, ez); if (d > (reach + e.L)) continue; const a = Math.abs(angDiff(dir, Math.atan2(ex, ez))); if (a < 0.30 + (e.B + 1) / Math.max(d, 6) || d < e.L + 3) { G.hit(e, dmg * (e.boss ? 0.62 : 1), { src: 'breath', kx: dx, kz: dz, kb: 2.2 }); e.burn = Math.max(e.burn || 0, 2.5); e.burnD = 7 * this.S.breath; } }
      for (let i = G.bul.length - 1; i >= 0; i--) { const b = G.bul[i], ex = b.x - mx, ez = b.z - mz, d = Math.hypot(ex, ez); if (d < reach && Math.abs(angDiff(dir, Math.atan2(ex, ez))) < 0.34) { G.fx.glow(1, b.x, b.y, b.z, 0, 0, 0, 0.2, 1, 3, [1.5, 1, 0.5]); G.bul.splice(i, 1); } }
      if (this.brLv >= 3 && rnd() < 0.42) { const q = rnd(16, 46) * K; G.field(mx + dx * q, mz + dz * q, 6 * K, 3.4, { dps: 16 * this.S.breath, src: 'breath' }); } }
  }
  // 그리기: 자세, 물거품, 등불
  draw(dt) {
    const sh = this.ship, E = G.E, SF = E.surf; this.sync(); this.fl = Math.max(0, this.fl - dt * 7); { const q = this.fl * this.fl, b = this.inv > 0.5 && this.dashT <= 0 ? 0.10 + 0.10 * Math.sin(G.t * 22) : 0; sh.u.uFx.value.x = q * 0.16; sh.u.uTint.value.set(1 + q * 1.1 + b, 1 + q * 0.5 + b, 1 + q * 0.3 + b, 1); }
    sh.unfurl = damp(sh.unfurl, this.dashT > 0 ? 1 : 0, this.dashT > 0 ? 16 : 3.2, dt); sh.update(dt, clamp(this.sp / 15.5, 0, 1.6), this.w); if (this.dead) return; const s = Math.sin(this.h), c = Math.cos(this.h), k = clamp(this.sp / 15.5, 0, 2.4), dash = this.dashT > 0;
    SF.decal(D.SHADOW, this.x, this.z, 6.2, 14.5, this.h, [0, 0, 0], 0, 0, 0.8); if (dt > 0) {
      // 뱃머리에서 갈라지는 물살
      for (const sd of [1, -1]) { SF.foam(this.x + s * 9.5 + c * sd * 3.6, this.z + c * 9.5 - s * sd * 3.6, 1.5 + k * 0.5, 3.2 + k * 1.5, this.h + sd * 0.42, 0.42 * k, 0.75 * k); SF.foam(this.x + s * 2 + c * sd * 4.7, this.z + c * 2 - s * sd * 4.7, 1.2 + k * 0.4, 5.0, this.h + sd * 0.10, 0.26 * k, 0.35 * k); SF.foam(this.x - s * 7 + c * sd * 4.8, this.z - c * 7 - s * sd * 4.8, 1.4, 4, this.h, 0.2 * k, 0.2 * k); }
      SF.foam(this.x - s * 12.5, this.z - c * 12.5, 3.6 + k, 3.6 + k, this.h, 0.50 * k, 0.55 * k); SF.foam(this.x - s * 15, this.z - c * 15, 2.2, 4, this.h, 0.3 * k, 0.9 * k, 0, 0);
      if (rnd() < dt * 26 * k) { const sd = rnd() < 0.5 ? 1 : -1; const p = this.toW(sd * 2.6, 0.4, 11.6); G.fx.puff(2, p.x, Math.max(p.y, Waves.height(p.x, p.z)), p.z, c * sd * rnd(3, 8) * k + this.vx * 0.5, rnd(3, 8) * Math.sqrt(k), -s * sd * rnd(3, 8) * k + this.vz * 0.5, rnd(0.4, 0.85), 0.4, rnd(0.9, 1.7) * (0.6 + k * 0.4), [0.95, 0.98, 1], [0.45, 0.68, 0.78], 0.6, 20); }
      if (dash) { SF.foam(this.x + s * 11, this.z + c * 11, 5, 5, this.h, 0.6, 1.3); for (const sd of [1, -1]) { const p = this.toW(sd * 4.4, 1.5, -6), q = this.toW(sd * 4.4, 1.5, -6 - 48 * dt * 1.15, new THREE.Vector3()); G.fx.seg(q.x, q.y, q.z, G.fx.t - dt, p.x, p.y, p.z, G.fx.t, 0.42, 0.5, 0.05, 1.3, 1.0, 0.5, 0); if (rnd() < 0.8) G.fx.puff(2, p.x, p.y - 1, p.z, c * sd * rnd(6, 12), rnd(4, 10), -s * sd * rnd(6, 12), rnd(0.5, 0.9), 0.7, rnd(1.6, 3), [0.95, 0.98, 1], [0.45, 0.68, 0.78], 0.8, 18); } }
    }
    for (const l of sh.lanterns) { const p = this.toW(l[0], l[1], l[2]); G.fx.sprite(0, p.x, p.y, p.z, 2.3 + Math.sin(G.t * 7 + l[2]) * 0.12, 0.95, 0.48, 0.13, 0.55); }
    SF.decal(D.GLOW, this.x + s * 11, this.z + c * 11, 11, 11, 0, [0.34, 0.17, 0.05]); SF.decal(D.GLOW, this.x - s * 14, this.z - c * 14, 11, 11, 0, [0.30, 0.15, 0.04]); const a = this.toW(0, 7, 13); Lights.add(a.x, a.y, a.z, 24, 0.85, 0.42, 0.12, 0.5);
    if (this.gauge >= 1 && this.brT <= 0) { const m = this.toW(Math.sin(this.aim) * 5.4, 7.7, 9.9 + Math.cos(this.aim) * 5.4); G.fx.sprite(0, m.x, m.y, m.z, 2.2 + Math.sin(G.t * 9) * 0.4, 1.6, 0.6, 0.12, 0.8); if (rnd() < dt * 14) G.fx.puff(1, m.x, m.y, m.z, this.vx + s * 4, rnd(2, 4), this.vz + c * 4, 0.5, 0.25, 0.8, [1, 0.45, 0.08], [0.12, 0.1, 0.1], 1, -4); }
    if (this.hp < this.S.hp * 0.35 && rnd() < dt * 7) { const p = this.toW(rnd(-3, 3), 5.5, rnd(-8, 6)); G.fx.puff(rnd() < 0.4 ? 1 : 0, p.x, p.y, p.z, rnd(-1, 1), rnd(3, 6), rnd(-1, 1), rnd(1, 2), 0.7, 2.6, [0.30, 0.26, 0.25], [0.06, 0.05, 0.06], 0.6, -1); }
  }
}
export { after, capCap, capDist, dist2, TAU };
