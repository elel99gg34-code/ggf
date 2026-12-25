// 자동 조타: 밸런스 시험과 시연 화면에 쓴다
import { G, capDist } from './core.js';
import { clamp, angDiff, dist2, rnd } from '../core/math.js';
import { WEAPONS } from './cards.js';

export const bot = {
  s: 0, skill: 1,
  drive(dt) {
    const P = G.P, I = G.inp; let ax = 0, az = 0; const f = P.fwd();
    // 위협에서 벗어나는 힘
    for (const b of G.bul) { const dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz); if (d < 34) { const l = Math.hypot(b.vx, b.vz) || 1; const side = dx * b.vz - dz * b.vx > 0 ? 1 : -1; const k = (1 - d / 34) * 1.6; ax += (b.vz / l) * side * k; az += (-b.vx / l) * side * k; } }
    let near = null, nd = 1e9, cnt = 0; for (const e of G.en) { if (e.prop) { if (dist2(e.x, e.z, P.x, P.z) < 4900) { const d = Math.hypot(e.x - P.x, e.z - P.z); ax += ((e.x - P.x) / d) * 0.8; az += ((e.z - P.z) / d) * 0.8; } continue; } const dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz) || 1; if (d < nd) { nd = d; near = e; } if (d < 60) cnt++; const R = e.boss ? 60 : e.type === 'fireship' ? 46 : 26; if (d < R) { const k = (1 - d / R) * (e.boss ? 2.6 : e.T.dmg > 10 ? 1.8 : 1.0); ax += (dx / d) * k; az += (dz / d) * k; } }
    let dodge = false; for (const h of G.haz) {
      if (h.x === undefined || h.t < 0) continue; if (!h.T) { if (h.foe) { const dx = P.x - h.x, dz = P.z - h.z, d = Math.hypot(dx, dz) || 1; if (d < h.r + 14) { ax += (dx / d) * 2.4; az += (dz / d) * 2.4; } } continue; }
      if (h.see === undefined) h.see = rnd() < 0.3 + 0.55 * this.skill; if (!h.see) continue; const left = h.T - h.t;
      if (h.r) { const dx = P.x + P.vx * left - h.x, dz = P.z + P.vz * left - h.z, d = Math.hypot(dx, dz) || 1; if (d < h.r + 9) { ax += (dx / d) * 2; az += (dz / d) * 2; if (left < 0.34 && d < h.r + 5) dodge = true; } }
      else { const s = Math.sin(h.h), c = Math.cos(h.h), dx = P.x - h.x, dz = P.z - h.z, al = dx * s + dz * c, pe = dx * c - dz * s, w = h.ln ? h.ln[1] / 2 + 9 : Math.abs(al) * Math.tan(Math.min(1.2, h.cn[1])) + 5; if (al > -8 && al < (h.ln ? h.ln[0] : h.cn[0]) && Math.abs(pe) < w) { const k = (pe >= 0 ? 1 : -1) * 2.4; ax += c * k; az += -s * k; } }
    }
    for (const i of G.isles) { const dx = P.x - i.x, dz = P.z - i.z, d = Math.hypot(dx, dz) || 1; if (d < i.r + 26) { const k = 2.6 * (1 - (d - i.r) / 26); ax += (dx / d) * k; az += (dz / d) * k; } }
    // 적을 뱃전에 두고 돈다
    if (near) { const e = G.boss && !G.boss.dead ? G.boss : near, dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz) || 1; const sd = dx * f[1] - dz * f[0] > 0 ? 1 : -1; const tx = (-dz / d) * sd, tz = (dx / d) * sd; ax += tx * 1.1 + (dx / d) * clamp((d - 38) / 40, -0.6, 0.9); az += tz * 1.1 + (dz / d) * clamp((d - 38) / 40, -0.6, 0.9); }
    // 혼불 줍기
    let sx = 0, sz = 0; for (const s of G.souls) { const dx = s.x - P.x, dz = s.z - P.z, d = Math.hypot(dx, dz) || 1; if (d < 60) { sx += (dx / d) * s.v / d; sz += (dz / d) * s.v / d; } } const sl = Math.hypot(sx, sz); if (sl > 0) { ax += (sx / sl) * 0.75; az += (sz / sl) * 0.75; } for (const s of G.picks) if (s.k !== 'coin') { const d = Math.hypot(s.x - P.x, s.z - P.z) || 1; ax += ((s.x - P.x) / d) * 1.6; az += ((s.z - P.z) / d) * 1.6; }
    const o = G.dir.shr; if (o && !o.done) { const d = Math.hypot(o.x - P.x, o.z - P.z) || 1; if (d > 15) { ax += ((o.x - P.x) / d) * 1.5; az += ((o.z - P.z) / d) * 1.5; } }
    if (Math.hypot(ax, az) < 0.05) { ax = f[0]; az = f[1]; } const want = Math.atan2(ax, az); I.steer = clamp(-angDiff(P.h, want) * 1.7, -1, 1); I.thr = 1;
    // 돌진과 숨결
    if (P.dashN >= 1 && P.dashT <= 0) { let go = P.att >= 2 || dodge; for (const b of G.bul) if (dist2(b.x, b.z, P.x, P.z) < 130 && rnd() < 0.10 * this.skill) go = true; const q = near && !near.big && nd < 26 && Math.abs(angDiff(P.h, Math.atan2(near.x - P.x, near.z - P.z))) < 0.35; if (q && rnd() < 0.2) go = true; if (go && rnd() < this.skill) I.dash = true; }
    if (P.gauge >= 1 && (cnt > 5 || (G.boss && !G.boss.dead && !G.boss.safe && nd < 55))) I.breath = true;
  },
  pick(L) { const P = G.P; let b = L[0], bs = -1; for (const c of L) { let s = rnd(0.6); if (c.k === 'evo') s += 10; if (c.k === 'w') s += P.wp.some((w) => w.id === c.id) ? 2.4 : P.wp.length < 4 ? 2.8 : 1.2; if (c.k === 'p') s += P.wp.some((w) => WEAPONS[w.id].evo.need === c.id) ? 2.2 : 1.1; if (c.k === 's') s += 1; s += c.n * 0.6; if (s > bs) { bs = s; b = c; } } return b; },
};
export { capDist };
