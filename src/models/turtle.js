// 거북선. +z 가 이물. y=0 이 흘수선.
import * as THREE from '../../vendor/three.module.min.js';
import { Geo, PAT, COL, hull, sheet, flag, lantern, mast, dragonHead, Sculpt } from './parts.js';
import { toonMesh, ToonInst } from '../gfx/toon.js';
import { lerp, smooth, clamp, noise1, damp } from '../core/math.js';

const L = 11.4;
export const hullF = (t) => { const a = Math.abs(t); return { hb: 2.7 * (1 - 0.36 * Math.pow(a, 2.6)), ht: 3.9 * (1 - (t > 0 ? 0.32 : 0.26) * Math.pow(a, 3.0)), yb: -1.9 + 1.3 * Math.pow(a, 3), yt: 2.0 + (t > 0 ? 0.55 : 0.75) * Math.pow(a, 3), zl: t > 0 ? 1.5 * smooth(0.55, 1, t) : -1.0 * smooth(0.55, 1, -t) }; };
// 귀갑 곡면
const RW = (v) => 4.78 * (1 - 0.08 * v * v - 0.17 * Math.pow(Math.abs(v), 7)), RH = (v) => 3.05 * (1 - 0.16 * v * v - 0.42 * Math.pow(Math.abs(v), 5));
const RY = 4.25, RL = 10.2;
const shell = (s, v) => { const f = s * Math.PI / 2; return [RW(v) * Math.sin(f), RY + RH(v) * Math.pow(Math.max(Math.cos(f), 0), 0.86), v * RL]; };

function taegeuk(size = 256, bg = '#ecdcb2') {
  // 삼태극 + 찢긴 듯 바랜 천
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, size, size); const R = size * 0.34, o = size / 2;
  const cols = ['#b5301c', '#1f4a86', '#d9a02c'];
  for (let k = 0; k < 3; k++) { x.save(); x.translate(o, o); x.rotate((k * Math.PI * 2) / 3); x.fillStyle = cols[k]; x.beginPath(); x.moveTo(0, 0); x.arc(R / 2, 0, R / 2, Math.PI, 0, false); x.arc(0, 0, R, 0, (Math.PI * 2) / 3, false); const a = (Math.PI * 2) / 3; x.arc((R / 2) * Math.cos(a), (R / 2) * Math.sin(a), R / 2, a, a + Math.PI, true); x.fill(); x.restore(); }
  x.lineWidth = size * 0.022; x.strokeStyle = '#1c1512'; x.beginPath(); x.arc(o, o, R + x.lineWidth, 0, 7); x.stroke();
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(70,45,20,${Math.random() * 0.05})`; x.fillRect(Math.random() * size, Math.random() * size, 30 * Math.random(), 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function glyphTex(ch, bg, fg, w = 192, h = 192, font = 'Yuji Boku') {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const draw = () => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.strokeStyle = fg; x.lineWidth = w * 0.035; x.strokeRect(w * 0.05, h * 0.05, w * 0.9, h * 0.9); x.fillStyle = fg; x.font = `${w * 0.72}px "${font}", serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, w / 2, h * 0.52); t.needsUpdate = true; };
  draw(); if (document.fonts) document.fonts.load(`64px "${font}"`, ch).then(draw).catch(() => {}); return t;
}

function bodyGeo() {
  const g = new Geo();
  hull(g, L, hullF, 14, 6, COL.wood);
  // 이물 판의 귀면(鬼面)은 따로 붙인다
  g.ink(COL.gold, 0, 0, 0.5); g.mirror(() => g.tube(Array.from({ length: 15 }, (_, k) => { const t = (k / 14) * 2 - 1, o = hullF(t); return [o.ht + 0.10, o.yt - 0.42, t * L + o.zl * 0.8]; }), 0.10, 5));
  // 상장(上粧) 벽: 방패판
  const wW = (z) => 4.55 * (1 - 0.18 * Math.pow(Math.abs(z / 10), 5)), N = 9, z0 = -9.7, z1 = 9.4, yB = 2.15, yT = 4.35;
  g.ink(COL.woodD, PAT.WOOD); g.quad([wW(z0), yB, z0], [-wW(z0), yB, z0], [-wW(z1), yB, z1], [wW(z1), yB, z1]);
  g.mirror((_, sd) => {
    for (let i = 0; i < N; i++) {
      const a = lerp(z0, z1, i / N), b = lerp(z0, z1, (i + 1) / N), xa = wW(a), xb = wW(b), m = (a + b) / 2, xm = (xa + xb) / 2, in_ = 0.22;
      const P = (z, y) => [lerp(xa, xb, (z - a) / (b - a)) - in_ * ((y - yB) / (yT - yB)), y, z];
      const q = (za, zb, ya, yb) => g.quad(P(zb, ya), P(za, ya), P(za, yb), P(zb, yb), [zb, ya, za, ya, za, yb, zb, yb]);
      g.ink(COL.red, PAT.WOOD); const h = 0.52, y0 = 2.62, y1 = 3.52;
      q(a, b, yB, y0); q(a, m - h, y0, y1); q(m + h, b, y0, y1); q(a, b, y1, 3.80); g.ink(COL.green, PAT.DAN); q(a, b, 3.80, yT);
      // 포문
      g.ink('#0c0908'); g.box(0.5, y1 - y0, h * 2, xm - 0.55, (y0 + y1) / 2, m); g.ink(COL.gold, 0, 0, 0.4); const xo = xm - in_ * 0.4 + 0.03; g.box(0.10, 0.10, h * 2 + 0.2, xo, y0, m).box(0.10, 0.10, h * 2 + 0.2, xo - 0.08, y1, m).box(0.10, y1 - y0, 0.10, xo - 0.03, (y0 + y1) / 2, m - h - 0.05).box(0.10, y1 - y0, 0.10, xo - 0.03, (y0 + y1) / 2, m + h + 0.05);
      g.ink(COL.green, PAT.WOOD); g.at(xo + 0.02, y1 + 0.05, m, 0, 0, 0.95, 1, () => g.box(0.09, 0.86, 1.0, 0, -0.43 + 0.86, 0));
      g.ink(COL.green); g.box(0.26, yT - yB, 0.26, xa - 0.06, (yB + yT) / 2, a);
    }
    g.ink(COL.green); g.box(0.26, yT - yB, 0.26, wW(z1) - 0.06, (yB + yT) / 2, z1);
    g.ink(COL.woodL); g.tube(Array.from({ length: 11 }, (_, i) => { const z = lerp(z0, z1, i / 10); return [wW(z) + 0.05, yB, z]; }), 0.19, 5);
  });
  // 앞뒤 벽
  for (const [z, dir] of [[z1, 1], [z0, -1]]) { const w = wW(z) - 0.12; g.ink(COL.red, PAT.WOOD); if (dir > 0) g.quad([-w, yB, z], [w, yB, z], [w, yT + 1.0, z], [-w, yT + 1.0, z]); else g.quad([w, yB, z], [-w, yB, z], [-w, yT + 1.0, z], [w, yT + 1.0, z]); }
  // 귀갑
  const A = 22, B = 26; g.ink(COL.shell, PAT.HEX, 0, 0.35); const id = []; const e = 0.004;
  for (let j = 0; j <= B; j++) { const v = (j / B) * 2 - 1; const row = []; for (let i = 0; i <= A; i++) { const s = (i / A) * 2 - 1; const p = shell(s, v), a = shell(clamp(s - e, -1, 1), v), b = shell(clamp(s + e, -1, 1), v), c = shell(s, clamp(v - e, -1, 1)), d = shell(s, clamp(v + e, -1, 1)); const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]; const n = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]], l = Math.hypot(...n) || 1; row.push(g.vert(...p, n[0] / l, n[1] / l, n[2] / l, p[2], s * 5.55)); } id.push(row); }
  for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { g.tri(id[j][i], id[j + 1][i], id[j + 1][i + 1]); g.tri(id[j][i], id[j + 1][i + 1], id[j][i + 1]); }
  for (const v of [-1, 1]) { g.ink(COL.red, PAT.WOOD); const c = [0, RY, v * RL]; for (let i = 0; i < A; i++) { const a = shell((i / A) * 2 - 1, v), b = shell(((i + 1) / A) * 2 - 1, v); if (v > 0) g._ft(c, b, a); else g._ft(c, a, b); } }
  g.ink(COL.gold, 0, 0, 0.6); g.mirror(() => g.tube(Array.from({ length: 21 }, (_, j) => shell(1, (j / 20) * 2 - 1)), 0.17, 6)); for (const v of [-1, 1]) g.tube(Array.from({ length: 15 }, (_, i) => shell((i / 14) * 2 - 1, v)), 0.17, 6);
  // 용마루
  g.ink('#7d1f14', PAT.DAN); g.tube(Array.from({ length: 19 }, (_, j) => { const p = shell(0, ((j / 18) * 2 - 1) * 0.97); return [0, p[1] + 0.06, p[2]]; }), 0.24, 6);
  // 철침: 육각 중심
  g.ink(COL.steel, 0, 0, 0.9); const sx = 1 / 0.72, sy = 1.7320508 / 0.72;
  for (let j = -6; j <= 6; j++) for (let i = -9; i <= 9; i++) { const z = i * sx + (j & 1 ? sx / 2 : 0), s = (j * sy) / 2 / 5.55, v = z / RL; if (j === 0 || Math.abs(s) > 0.90 || Math.abs(v) > 0.93 || (Math.abs(z) < 0.5)) continue; const p = shell(s, v), q = shell(s + 0.01, v); const an = Math.atan2(q[1] - p[1], q[0] - p[0]); g.at(p[0], p[1] - 0.05, p[2], -v * 0.22, 0, an, 1, () => g.cyl(0.15, 0.0, 0.92, 5, 0, 0, 0, false)); }
  // 고물 장식
  g.ink(COL.woodL, PAT.WOOD); g.box(5.6, 0.22, 2.4, 0, 3.0, -11.3); g.ink(COL.red, PAT.DAN); g.mirror(() => { g.box(0.14, 0.8, 2.4, 2.75, 3.45, -11.3); for (const z of [-10.3, -11.4, -12.4]) { g.ink(COL.green); g.box(0.18, 1.2, 0.18, 2.75, 3.5, z); } g.ink(COL.red, PAT.DAN); }); g.box(5.6, 0.8, 0.14, 0, 3.45, -12.45);
  return g;
}

export class TurtleShip {
  constructor() {
    this.root = new THREE.Group(); const R = this.root;
    const g = bodyGeo();
    // 키(舵)
    g.ink(COL.woodD, PAT.WOOD); g.at(0, -2.6, -12.4, 0.12, 0, 0, 1, () => g.box(0.3, 5.6, 1.5, 0, 2.2, 0));
    // 꼬리
    const tl = new Sculpt(); tl.ink(COL.jade).chain([[0, 0, 0.8], [0, 0.15, -0.3], [0, 0.7, -1.3], [0, 1.7, -1.7], [0, 2.4, -1.3]], 0.42, 0.14, 0.2); tl.ink('#cf3f22').chain([[0, 2.3, -1.4], [0, 3.0, -1.5], [0, 3.7, -2.1]], 0.26, 0.03, 0.1); tl.chain([[0, 2.2, -1.4], [0, 2.7, -0.9], [0, 3.3, -0.7]], 0.18, 0.03, 0.1); tl.chain([[0, 2.0, -1.7], [0, 2.2, -2.3], [0, 2.8, -2.9]], 0.18, 0.03, 0.1);
    g.at(0, 4.6, -10.6, 0, 0, 0, 1.15, () => g.raw(tl.mesh([-0.9, -0.6, -3.1, 0.9, 4.0, 1.4], 0.12)));
    // 귀면
    const f = new Sculpt(); f.ink('#a8562a', 0, 0, 0.6).ell(0, 0, 0, 1.15, 1.0, 0.45, 0.1).ell(0.62, 0.42, 0.25, 0.42, 0.30, 0.35, 0.15, null, true).ell(0, -0.02, 0.45, 0.34, 0.26, 0.32, 0.12); f.ink('#ffd45a', 0, 0.35).ell(0.50, 0.24, 0.42, 0.25, 0.20, 0.20, 0.03, null, true); f.ink('#120806').ell(0.50, 0.28, 0.60, 0.10, 0.11, 0.08, 0.02, null, true); f.ink('#8e1f14').ell(0, -0.55, 0.32, 0.74, 0.24, 0.26, 0.05); f.ink(COL.white); for (const x of [0.12, 0.36, 0.58]) f.cap(x, -0.42, 0.50, x, -0.70, 0.55, 0.09, 0.05, 0.02, true); f.cap(0.66, -0.55, 0.45, 0.76, -0.05, 0.62, 0.10, 0.02, 0.03, true); f.ink(COL.gold).chain([[0.5, 0.75, 0.1], [0.85, 1.25, 0.2], [0.8, 1.7, 0.45]], 0.17, 0.03, 0.08, true); f.ink('#c4401f').chain([[0.10, 0.34, 0.66], [0.55, 0.58, 0.60], [1.10, 0.98, 0.36]], 0.16, 0.05, 0.05, true);
    g.at(0, 1.25, 12.35, -0.32, 0, 0, 1.15, () => g.raw(f.mesh([-1.5, -1.2, -0.6, 1.5, 1.9, 1.0], 0.085)));
    // 돛대
    this.masts = [[2.9, 7.0, 7.6], [-4.3, 6.9, 7.0]]; for (const [z, y, h] of this.masts) { mast(g, 0, y - 0.4, z, h, 0.21, '#7a3a22'); g.ink(COL.red, PAT.DAN).cyl(0.42, 0.36, 0.5, 8, 0, y - 0.25, z); }
    // 깃대와 등롱
    g.ink(COL.wood).cyl(0.12, 0.08, 8.4, 6, 0, 3.4, -12.85); g.ink(COL.gold, 0, 0, 0.6).sphere(0.2, 0, 11.9, -12.85);
    g.mirror(() => { mast(g, 2.6, 3.4, -12.3, 5.6, 0.10); g.ink(COL.woodD).tube([[3.2, 4.2, 9.2], [3.9, 5.0, 9.8], [4.2, 5.0, 10.3]], 0.07, 5); lantern(g, 4.2, 4.45, 10.3, 0.85); g.ink(COL.woodD).tube([[2.7, 4.0, -12.4], [3.4, 5.0, -13.0], [3.7, 4.9, -13.4]], 0.07, 5); lantern(g, 3.7, 4.3, -13.4, 0.95); });
    this.lanterns = [[4.2, 4.45, 10.3], [-4.2, 4.45, 10.3], [3.7, 4.3, -13.4], [-3.7, 4.3, -13.4]];
    this.body = toonMesh(g.build()); R.add(this.body); this.u = this.body.u;
    // 깃발들
    const fg = new Geo(); flag(fg, 0, 12.6, -4.45, 4.6, 1.5, '#b5301c', { tri: true, flame: 0.10 }); flag(fg, 0, 13.4, 2.75, 5.4, 1.6, '#24508a', { tri: true, flame: 0.10 }); fg.mirror(() => flag(fg, 2.6, 7.2, -12.35, 2.2, 1.6, '#d9a02c', { tri: true, flame: 0.12, sway: 0.4 }));
    const link = (m) => { for (const x of [m, ...m.children]) x.material.uniforms.uFx = this.u.uFx; return m; };
    this.flags = link(toonMesh(fg.build(), {})); R.add(this.flags);
    const ban = new Geo(); flag(ban, 0, 7.5, -0.05, 3.9, 3.9, '#ffffff', { uv: (u, v) => [u, v], pat: PAT.NONE, sway: 0.42, C: 12, R: 6 }); ban.ink('#ffffff'); this.banner = toonMesh(ban.build(), { defs: { MAP: 1 }, extra: { uMap: { value: glyphTex('帥', '#f1e3b6', '#1a1210') } } }); this.banner.position.set(0, 0, -12.85); link(this.banner); R.add(this.banner);
    // 용머리
    const D = dragonHead(); const hg = new Geo(); hg.raw(D.up); const wg = D.whisker; hg.p.push(...wg.p); const b0 = hg.n.length / 3; hg.n.push(...wg.n); hg.c.push(...wg.c); hg.uv.push(...wg.uv); hg.m.push(...wg.m.map((v, i) => (i % 4 === 2 ? 0.10 : v))); hg.i.push(...wg.i.map((i) => i + b0));
    this.head = new THREE.Group(); this.head.position.set(0, 3.55, 9.9); this.head.scale.setScalar(1.12); this.hm = link(toonMesh(hg.build())); this.head.add(this.hm);
    const jg = new Geo(); jg.raw(D.lo); for (let i = 0; i < jg.p.length; i += 3) { jg.p[i + 1] -= 1.75; jg.p[i + 2] -= 1.7; } this.jaw = link(toonMesh(jg.build())); this.jaw.position.set(0, 1.75, 1.7); this.head.add(this.jaw); R.add(this.head);
    // 돛: 평소엔 말려 있고 돌진할 때 펼친다
    this.sails = []; const tex = taegeuk();
    for (const [z, y, h] of this.masts) {
      const s = new Geo(); s.ink('#ffffff', PAT.SAIL); sheet(s, 8, 6, 6.6, 6.0, (u, v) => { const e = u * 2 - 1; return [e * 3.3, v * 6.0 - 6.0, 0.95 * (1 - e * e) * (0.25 + 0.75 * Math.sin(Math.PI * v))]; }, { uv: (u, v) => [u, v], sway: (u, v) => 0.05 * (1 - v) });
      const m = toonMesh(s.build(), { defs: { MAP: 1 }, extra: { uMap: { value: tex } } }); m.position.set(0, y + h - 1.1, z + 0.35); link(m); R.add(m);
      const yd = new Geo(); yd.ink('#e2c890', PAT.CLOTH).tube([[-3.4, 0, 0], [-1.7, -0.05, 0], [0, -0.1, 0], [1.7, -0.05, 0], [3.4, 0, 0]], 0.30, 7); yd.ink('#7a3a22').tube([[-3.7, 0.28, 0], [3.7, 0.28, 0]], 0.11, 5); for (const x of [-2.6, -1.3, 0, 1.3, 2.6]) yd.ink('#6b4a28', PAT.ROPE).cyl(0.36, 0.36, 0.14, 7, x, -0.1, 0); const yy = link(toonMesh(yd.build())); yy.position.copy(m.position); R.add(yy); this.sails.push(m);
    }
    // 노
    const og = new Geo(); og.ink(COL.woodL, PAT.WOOD).cyl(0.11, 0.09, 6.6, 5, 0, -6.6, 0); og.ink(COL.woodD, PAT.WOOD).box(0.10, 2.2, 0.62, 0, -6.9, 0, [1, 0.6]); this.oars = new ToonInst(og.build(), 16, { shadow: false }); this.oarG = this.oars.group;
    // 포신
    const cg = new Geo(); cg.at(0, 0, 0, Math.PI / 2, 0, 0, 1, () => { cg.ink('#59493a', 0, 0, 0.9).cyl(0.30, 0.25, 1.7, 9, 0, -0.5, 0).cyl(0.33, 0.33, 0.14, 9, 0, 0.0, 0).cyl(0.31, 0.31, 0.12, 9, 0, 0.55, 0).cyl(0.34, 0.30, 0.18, 9, 0, 1.08, 0); cg.ink('#080606').cyl(0.17, 0.17, 0.03, 8, 0, 1.262, 0); }); this.cannons = new ToonInst(cg.build(), 20, { shadow: false }); this.canG = this.cannons.group;
    this.recoil = new Float32Array(20); this.row = 0; this.jawOpen = 0; this.unfurl = 0; this._m = new THREE.Matrix4(); this._w = new THREE.Matrix4();
    this.nCan = 3; this.headYaw = 0; this.headPitch = 0;
  }
  addTo(scene) { scene.add(this.root, this.oarG, this.canG); }
  setVisible(v) { this.root.visible = this.oarG.visible = this.canG.visible = v; }
  portZ(i, n) { const slots = [[4], [3, 5], [2, 4, 6], [1, 3, 5, 7], [2, 3, 4, 5, 6], [1, 2, 3, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7], [0, 1, 2, 3, 5, 6, 7, 8], [0, 1, 2, 3, 4, 5, 6, 7, 8]][Math.min(n, 9) - 1]; const k = slots[i % slots.length]; return lerp(-9.7, 9.4, (k + 0.5) / 9); }
  update(dt, sp = 0.5, turn = 0) {
    const t = performance.now() / 1000; this.row += dt * (1.6 + sp * 2.6);
    this.root.updateMatrixWorld(); const W = this.root.matrixWorld;
    // 노젓기
    this.oars.begin(); for (let i = 0; i < 16; i++) { const s = i & 1 ? -1 : 1, k = i >> 1; const ph = this.row + k * 0.16; const sw = Math.sin(ph) * (0.42 + sp * 0.2) * (1 + s * turn * -0.35), li = Math.max(0, Math.cos(ph)) * 0.22; this._m.makeRotationFromEuler(new THREE.Euler(sw, 0, s * (0.98 + li), 'ZXY')); this._m.setPosition(s * 3.95, 2.25, -7.4 + k * 2.05); this._w.multiplyMatrices(W, this._m); this.oars.add(this._w, this.u.uFx.value.x, this.u.uFx.value.y); } this.oars.end();
    this.cannons.begin(); for (let i = 0; i < this.nCan * 2; i++) { const s = i & 1 ? -1 : 1, k = i >> 1; this.recoil[i] = damp(this.recoil[i], 0, 5, dt); this._m.makeRotationY(s * Math.PI / 2); const z = this.portZ(k, this.nCan); this._m.setPosition(s * (4.35 - this.recoil[i] * 0.9), 3.05, z); this._w.multiplyMatrices(W, this._m); this.cannons.add(this._w, this.u.uFx.value.x + this.recoil[i] * 0.25, this.u.uFx.value.y); } this.cannons.end();
    this.head.rotation.set(this.headPitch + noise1(t * 0.4) * 0.05, this.headYaw + noise1(t * 0.33 + 9) * 0.09, noise1(t * 0.5 + 4) * 0.04); this.jaw.rotation.x = 0.06 + this.jawOpen * 0.62 + noise1(t * 0.8) * 0.02;
    this.banner.rotation.y = 0.75 + noise1(t * 0.21) * 0.5; const k = Math.max(0.02, this.unfurl); for (const s of this.sails) { s.visible = k > 0.04; s.scale.set(1, k, 0.4 + 0.6 * k); s.u.uSway.value = 1; }
  }
}
