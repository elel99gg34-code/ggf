// 인쇄골목 – printers' alley after closing time, wet asphalt, 44 x 23 m with rooftops and catwalks.
import { MATS } from '../mats.js';
const SH = ['shutter', 'shutter_b', 'shutter_g', 'shutter_r'];
export default {
  id: 'golmok', name: '인쇄골목', sub: '을지로 뒷골목, 비 그친 새벽 두 시', seed: 23, mats: MATS, dens: 10, size: 2048, spp: 324,
  sun: { dir: [-.45, .82, .36], color: [.30, .42, .66], r: .04 }, sky: { z: [.012, .018, .040], h: [.115, .075, .070], g: [.02, .018, .02], glow: [.02, .03, .05], gp: 20, cloud: .55, cloudC: [.105, .070, .072] },
  exposure: 1.9, fog: { color: [.052, .046, .058], d: .017 }, bounds: [-22.5, -.2, -12, 22.5, 9.5, 12], probe: { step: 1.6, y: [.4, 1.5, 3.0, 4.6, 6.6, 9] },
  env: [8.3, 1.9, -6.6], envBox: [-22, -.02, -10, 22, 13, 10], wet: 1, rain: 1, reverb: { t: 1.0, wet: .24, lp: 3600 }, amb: 'night', shadow: { r: 26, y: 2, soft: 3 }, grade: { con: 1.14, sat: 1.2, bloom: .16, shad: [-.004, .002, .016], high: [1.04, 1.0, .94] },
  menu: { cam: [-9.4, 1.35, 7.6], at: [-5.2, 2.0, -3.6], hero: [-7.6, 0, 3.6], ry: -.35 },
  build(b) {
    const R = b.rand, pick = a => a[Math.floor(R() * a.length)];
    // ---- small helpers
    const win = (x, y, w, h, k) => { b.quad([x - w / 2, y, .015], [w, 0, 0], [0, h, 0], k); const f = .055, e = .05, q = (X, Y, W, H) => b.quad([X, Y, e], [W, 0, 0], [0, H, 0], 'dark'); q(x - w / 2 - f, y - f, f, h + 2 * f); q(x + w / 2, y - f, f, h + 2 * f); q(x - w / 2, y + h, w, f); q(x - w / 2, y - f, w, f); q(x - .02, y, .04, h); b.box(x, y - .14, .08, w + .2, .07, .18, 'concrete', { col: false, skip: 'n' }); };
    const fac = (x, z, ry, w, h, mat, g, o = {}) => b.at(x, 0, z, ry, () => {
      b.box(0, 0, -.6, w, h, 1.2, mat, { skip: 'nb' + (o.skip || '') }); b.box(0, h, -.55, w + .12, .28, 1.3, 'concrete', { col: false, bev: .03, skip: 'nb' }); b.box(0, 0, .02, w, .3, .06, 'concrete', { col: false, skip: 'nb' });
      const n = g.length, fw = w / n; for (let i = 0; i < n; i++) { const X = -w / 2 + fw * (i + .5), c = g[i];
        if (c === 's') { b.box(X, 0, .03, fw - .36, 2.55, .06, pick(SH), { col: false, skip: 'nb' }); b.box(X, 2.55, .12, fw - .22, .3, .26, 'dark', { col: false, bev: .03, skip: 'n' }); }
        else if (c === 'w') { b.quad([X - fw / 2 + .2, .75, .03], [fw - .4, 0, 0], [0, 1.75, 0], pick(['win_w', 'win_c'])); b.box(X, .62, .06, fw - .3, .13, .14, 'steel', { col: false, skip: 'nb' }); b.box(X, 2.5, .06, fw - .3, .1, .14, 'steel', { col: false, skip: 'n' }); for (const k of [-.5, -.17, .17, .5]) b.box(X + k * (fw - .4), .75, .05, .05, 1.75, .07, 'steel', { col: false, skip: 'ntb' }); }
        else if (c === 'd') { b.box(X, 0, .03, 1.0, 2.15, .05, pick(['green', 'dark', 'oldwood']), { col: false, skip: 'nb' }); b.frame(X, 0, 1.2, 2.3, .2, 'concrete_l', .1); b.quad([X - .3, 1.3, .062], [.6, 0, 0], [0, .6, 0], R() < .5 ? 'win_w' : 'win_o'); b.box(X, 2.42, .35, 1.5, .06, .75, 'slate', { col: false }); } }
      const f0 = o.f0 || 3.75; for (let y = f0; y + 1.6 < h; y += 2.95) { for (let i = 0; i < Math.round(w / 2.25); i++) { const X = -w / 2 + w / Math.round(w / 2.25) * (i + .5); if (R() < .12) continue; const r = R(); win(X, y, 1.35, 1.25, r < .20 ? 'win_w' : r < .27 ? 'win_c' : 'win_o'); if (R() < .28) { const ax = X + (R() < .5 ? -.2 : .2); b.box(ax, y - .93, .24, .8, .56, .3, 'cream', { bev: .03, col: false, skip: 'n' }); b.push(ax - .12, y - .65, .397, 0, Math.PI / 2); b.disc(0, 0, 0, .2, 'dark', { seg: 12 }); b.pop(); b.box(ax, y - .97, .2, .7, .04, .34, 'dark', { col: false, skip: 'nt' }); } } }
      b.pipe([[w / 2 - .25, .1, .1], [w / 2 - .25, h - .2, .1]], .045, 'dark', { seg: 6 }); if (R() < .7) b.pipe([[-w / 2 + .1, 3.35, .07], [w / 2 - .5, 3.35, .07], [w / 2 - .5, 5.6, .07]], .025, 'yellow', { seg: 6 });
      if (o.fn) o.fn();
    });
    const street = (x, y, d = 1.5) => { b.prop('lamp_st', x, y, .02, Math.PI); b.box(x, y + .075, d - .18, .13, .02, .30, 'sodium', { col: false }); b.lamp('spot', x, y + .03, d - .18, [1, .55, .17], 80, { dir: [0, -1, .12], angle: 78, r: .10 }); };
    const pal = (x, z, ry, h, o = {}) => b.at(x, 0, z, ry, () => { const w = o.w || 1.15, d = o.d || .95; b.box(0, .09, 0, w + .1, .025, d + .1, 'oldwood', { col: false }); for (const k of [-.5, 0, .5]) b.box(k * w * .96, 0, 0, .1, .09, d + .08, 'oldwood', { col: false, skip: 't' }); b.box(0, .115, 0, w, h - .115, d, { side: o.m || 'paper', top: o.m || 'sheet' }, { bev: .015, surf: 'paper', skip: 'b', col: false }); if (o.t) { b.box(0, h - .32, 0, w + .05, .335, d + .05, o.t, { bev: .04, col: false, skip: 'b' }); } b.solid(0, 0, 0, w + .06, h, d + .06, { surf: 'paper' }); });
    const S = (x, y, z, w, h, ry, k, t, o = {}) => b.sign(x, y, z, w, h, ry, { k, t, ...o });
    const RED = ['#c21712', '#fff3dc', [1, .16, .10]], YEL = ['#f2c313', '#1a1208', [1, .78, .18]], GRN = ['#0c7a4c', '#f3fff2', [.15, 1, .55]], WHT = ['#f1ead8', '#b01712', [1, .92, .78]], BLU = ['#143f9e', '#f4f8ff', [.22, .45, 1]], CYN = ['#0b8f9c', '#f4ffff', [.18, .9, 1]];
    const glow = (x, y, z, w, h, ry, k, t, c, p = 5, o = {}) => S(x, y, z, w, h, ry, k, t, { bg: c[0], fg: c[1], glow: p, gc: c[2], box: .14, ei: 2.0, ...o });
    // ---- ground
    const fl = (x0, z0, x1, z1, m) => b.quad([x0, 0, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], m); fl(-22, -11.6, -16.5, 11.6, 'asphalt'); fl(16.5, -11.6, 22, 11.6, 'asphalt'); fl(-16.5, -9, 16.5, -4, 'asphalt'); fl(-16.5, 4, 16.5, 9, 'asphalt'); fl(-16.5, -4, -6, 4, 'asphalt'); fl(6, -4, 16.5, 4, 'asphalt'); fl(-6, -4, 6, 4, 'concfloor'); b.solid(0, -1, 0, 46, 1, 26, { surf: 'concrete' });
    // ---- roof slab of 대성인쇄
    const RY = 3.55; b.box(0, RY - .28, 0, 12.3, .28, 8.3, { side: 'concrete', top: 'concfloor', bottom: 'ceil' }, { surf: 'concrete' });
    b.both((b, side) => {
      // ================= centre: 대성인쇄
      b.wall(-6, 4, 6, 4, 0, RY - .28, .26, 'brick', [{ at: 2.75, w: 3.3, y: 0, h: 2.65, frame: 'dark', fw: .1 }, { at: 9.2, w: 1.5, y: 1.15, h: 1.0, frame: 'steel', fw: .06 }]); b.wall(6, 4, 6, -4, 0, RY - .28, .26, 'brick', [{ at: 3.4, w: 1.5, y: 0, h: 2.3, frame: 'steel', fw: .08 }, { at: 6.3, w: 1.8, y: 1.05, h: 1.15, frame: 'steel', fw: .06 }]);
      b.box(-3.25, 2.68, 4.24, 3.6, .34, .3, 'dark', { col: false, bev: .04 }); b.box(-3.25, 2.42, 4.02, 3.1, .3, .05, 'shutter', { col: false });
      b.box(-3.25, 3.06, 4.75, 3.9, .05, 1.2, 'slate', { col: false, rx: .16 });
      // stairs up the side
      b.push(6.35, 0, 4.86, Math.PI); b.stairs(0, 0, 0, 1.35, RY, 5.2, 18, 'plate', { open: 'dark', surf: 'metal' }); b.pop(); b.box(.38, RY - .1, 4.86, 1.6, .1, 1.4, 'plate', { surf: 'metal' }); for (const x of [-.36, 1.12]) b.box(x, 0, 5.46, .08, RY - .1, .08, 'dark', { surf: 'metal' });
      b.pipe([[6.3, .95, 5.52], [1.15, RY + .95, 5.52], [-.4, RY + .95, 5.52], [-.4, RY + .95, 4.2]], .022, 'dark', { seg: 6 }); for (let i = 0; i <= 5; i++) { const t = i / 5; b.box(6.3 - 5.15 * t, RY * t, 5.52, .035, .95, .035, 'dark', { col: false }); } b.box(-.4, RY, 5.52, .035, .95, .035, 'dark', { col: false }); b.clip(.3, RY, 5.56, 1.7, 1.0, .06); b.clip(-.45, RY, 4.86, .06, 1.0, 1.4);
      // parapet
      const pa = (x, z, w, d, h = .92) => { b.box(x, RY, z, w, h, d, 'brick', { skip: 'b' }); b.box(x, RY + h, z, w + .08, .07, d + .08, 'concrete_l', { bev: .015 }); }; pa(-3.35, 4.02, 5.6, .22); pa(3.65, 4.02, 5.0, .22); pa(-6.02, -3.45, .22, 1.1); pa(-6.02, 1.5, .22, 5.2);
      b.prop('acunit', -4.6, RY, 3.0, .1, { box: [.9, .64, .4] }); b.prop('acunit', 3.0, RY, 3.2, Math.PI, { box: [.9, .64, .4] }); b.prop('watertank', 3.6, RY + .2, -.4, .4, { cyl: [.84, 1.6], tint: [.8, .9, 1] }); b.box(3.6, RY, -.4, 1.5, .2, 1.5, 'concrete', { bev: .02 }); b.box(-2.0, RY, .9, 2.4, 1.05, .5, 'slate', { bev: .02, surf: 'metal', skip: 'b' });
      // print shop interior
      b.prop('press', -3.0, 0, -1.9, Math.PI / 2, { box: [1.35, 1.45, 2.3], surf: 'metal' }); pal(-.9, 1.6, .06, 1.15); pal(-4.9, 1.3, 1.5, 1.45, { m: 'card' }); pal(2.55, -2.9, 0, .8, { t: 'tarp_b' }); b.box(4.5, .82, 3.35, 2.2, .06, .85, 'ply', { bev: .01, surf: 'wood' }); for (const k of [-1, 1]) for (const q of [-.33, .33]) b.box(4.5 + k, 0, 3.35 + q, .06, .82, .06, 'steel', { col: false }); b.solid(4.5, 0, 3.35, 2.2, .82, .85, { surf: 'wood' }); b.box(4.1, .88, 3.3, .42, .22, .3, 'paper', { col: false, bev: .005, skip: 'b' }); b.box(4.9, .88, 3.45, .3, .12, .42, 'card', { col: false, bev: .005, skip: 'b' });
      for (const [x, z, on] of [[-3.2, 0, 1], [3.0, 1.4, side]]) { b.prop('tube_l', x, RY - .31, z, Math.PI / 2); if (on) { b.box(x, RY - .37, z, 1.18, .02, .16, 'tube', { col: false }); b.lamp('rect', x, RY - .39, z, [.84, 1, .92], 48, { u: [.6, 0, 0], v: [0, 0, .12] }); } }
      // ================= catwalk to the foil shop roof
      b.box(-8.25, RY - .09, -2, 4.6, .09, 1.7, 'plate', { surf: 'metal' }); for (const s of [-1, 1]) { b.box(-8.25, RY - .24, -2 + s * .82, 4.6, .16, .07, 'dark', { col: false }); b.pipe([[-10.5, RY + 1.0, -2 + s * .82], [-6, RY + 1.0, -2 + s * .82]], .022, 'dark', { seg: 6 }); for (let i = 0; i < 4; i++) b.box(-10.4 + i * 1.43, RY, -2 + s * .82, .035, 1.0, .035, 'dark', { col: false }); b.clip(-8.25, RY, -2 + s * .84, 4.5, 1.0, .05); } b.box(-8.25, RY + .06, -2.85, 2.6, .85, .025, 'slate', { surf: 'metal' });
      // ================= foil shop (금박)
      const X0 = -16.5, X1 = -10.5, Z0 = -5.5, Z1 = 1.5, cx = -13.5, cz = -2; b.quad([X0, .012, Z1], [6, 0, 0], [0, 0, -7], 'concfloor');
      b.wall(X0, Z0, X0, Z1, 0, RY - .25, .24, 'facade', [{ at: 2.0, w: 2.5, y: 0, h: 2.55, frame: 'dark', fw: .08 }, { at: 5.4, w: 1.7, y: 1.0, h: 1.2, frame: 'steel', fw: .06 }]); b.wall(X1, Z1, X1, Z0, 0, RY - .25, .24, 'facade', [{ at: 1.9, w: 2.1, y: 0, h: 2.55, frame: 'dark', fw: .08 }, { at: 5.2, w: 1.7, y: 1.0, h: 1.2, frame: 'steel', fw: .06 }]);
      b.wall(X1, Z0, X0, Z0, 0, RY - .25, .24, 'facade', [{ at: 3, w: 2.2, y: 1.05, h: 1.2, frame: 'steel', fw: .06 }]); b.wall(X0, Z1, X1, Z1, 0, RY - .25, .24, 'facade', [{ at: 3.9, w: 1.1, y: 0, h: 2.2, frame: 'steel', fw: .07 }]);
      b.box(cx, RY - .25, cz, 6.24, .25, 7.24, { side: 'concrete', top: 'concfloor', bottom: 'ceil' }); pa(X0, -3.4, .22, 4.4); pa(X0, .9, .22, 1.4); pa(cx, Z0, 6.2, .22); pa(-14.6, Z1, 4.0, .22); pa(X1, -4.2, .22, 2.6, .92); pa(X1, .2, .22, 2.6, .92);
      b.prop('acunit', -12.0, RY, .7, 0, { box: [.9, .64, .4] }); b.box(-14.4, RY, -3.2, 1.7, 1.1, 1.0, 'slate', { bev: .02, surf: 'metal', skip: 'b' }); b.prop('basin', -11.6, RY, -4.6, 0);
      pal(-13.2, -3.6, .05, 1.3); pal(-15.2, .4, 0, .95, { m: 'card', t: 'tarp_g' }); b.box(-13.0, 0, -.3, .5, 1.05, 2.0, 'ply', { bev: .015, surf: 'wood', skip: 'b' }); b.prop('tube_l', cx, RY - .28, -2, 0); if (!side) { b.box(cx, RY - .335, -2, .16, .02, 1.18, 'tube', { col: false }); b.lamp('rect', cx, RY - .35, -2, [1, .90, .72], 46, { u: [.12, 0, 0], v: [0, 0, .6] }); } else { b.box(cx, RY - .335, -2, .16, .02, 1.18, 'redl', { col: false }); b.lamp('rect', cx, RY - .35, -2, [1, .30, .17], 44, { u: [.12, 0, 0], v: [0, 0, .6] }); }
      // ================= carport with the delivery truck
      b.box(cx, 3.05, 6.9, 6.3, .06, 4.4, 'slate', { surf: 'metal', rx: .07 }); for (const x of [X0 + .15, X1 - .15]) b.box(x, 0, 4.85, .12, 3.0, .12, 'dark', { surf: 'metal' }); b.box(cx, 2.82, 4.85, 6.1, .16, .1, 'dark', { col: false }); b.prop('truck', -13.9, 0, 7.2, Math.PI / 2 + .02, { box: [1.9, 1.05, 4.5, 0, 0, -.2] }); b.at(-13.9, 0, 7.2, Math.PI / 2 + .02, () => b.solid(0, 1.05, 1.55, 1.8, .9, 1.3, { surf: 'metal' }));
      b.at(-14.6, .82, 7.2, Math.PI / 2, () => { b.box(-.2, 0, -.5, 1.3, .62, 1.7, 'paper', { bev: .02, surf: 'paper', skip: 'b' }); b.box(-.2, .62, -.5, 1.36, .02, 1.76, 'tarp_g', { col: false }); });
      b.prop('tube_l', -12.4, 2.86, 6.4, Math.PI / 2); b.box(-12.4, 2.80, 6.4, 1.18, .02, .16, 'tube', { col: false }); b.lamp('rect', -12.4, 2.78, 6.4, [.9, 1, .95], 30, { u: [.6, 0, 0], v: [0, 0, .12] });
      // ================= loose cover
      pal(-8.0, -6.9, .12, 1.25, { t: 'tarp_b' }); pal(-9.0, -7.5, -.2, .85); pal(1.2, -7.4, .1, 1.35, { t: 'tarp_o' }); pal(2.5, -7.65, .0, .95); b.prop('cart', 4.2, 0, -6.2, 1.2, { box: [1.0, .75, 1.7, 0, 0, -.4], surf: 'wood' }); b.prop('trash', -5.3, 0, -8.3, .4); b.prop('trash', 9.5, 0, -8.2, 2); b.prop('drum', -9.9, 0, 3.2, 0, { cyl: [.29, .88] }); b.prop('drum', -9.95, 0, 2.55, 1.7, { cyl: [.29, .88], tint: [2.2, .6, .4] }); b.prop('vending', -10.0, 0, -3.55 + .1, Math.PI / 2, { box: [1.02, 1.82, .72] }); b.lamp('rect', -9.6, 1.15, -3.45, [.7, .85, 1], 6, { u: [0, 0, -.38], v: [0, .5, 0] });
      b.prop('table', -7.6, 0, 7.6, .3, { cyl: [.38, .75] }); for (const [x, z, r] of [[-8.4, 7.4, 1.6], [-7.0, 8.2, -2.4], [-7.4, 6.8, .1]]) b.prop('chair', x, 0, z, r, { tint: side ? [1, .3, .2] : [.3, .5, 1] }); b.prop('lpg', -6.5, 0, -3.6 - .75, 0, { cyl: [.19, 1.15] });
      // yard
      pal(-18.4, -4.2, .1, 1.3); pal(-18.2, -5.45, 0, .9, { m: 'card' }); pal(-18.7, 2.9, Math.PI / 2, 1.3, { t: 'tarp_g' }); b.box(-19.2, 0, .1, .55, 1.0, 2.6, 'concrete', { bev: .06, skip: 'b' }); b.prop('crate', -20.9, 0, 9.4, .2, { box: [1, .98, 1], surf: 'wood' }); b.prop('crate', -19.8, 0, 10.6, .7, { box: [1, .98, 1], surf: 'wood' }); b.prop('cone', -17.4, 0, 3.6, 0); b.prop('tyres', -21.3, 0, -10.6, 0, { cyl: [.34, .82] });
      b.spawn(0, -20.9, 0, -2.4, Math.PI / 2); b.spawn(0, -20.7, 0, 4.6, Math.PI / 2); b.spawn(0, -20.8, 0, -7.8, Math.PI / 2);
      // ================= street walls
      const F = side ? ['facade', 'brick_d', 'facade_g', 'facade_l', 'brick'] : ['brick', 'facade_l', 'facade', 'brick_d', 'facade_g'];
      fac(-11.2, -9, 0, 10.6, side ? 12.4 : 9.6, F[0], side ? 'swds' : 'sdws', { fn: () => { street(2.9, 4.5); } });
      fac(-.4, -9, 0, 11.0, side ? 9.4 : 12.2, F[1], side ? 'sdsws' : 'wsdss', { skip: 'ew', fn: () => { street(-3.4, 4.6); } }); fac(10.8, -9, 0, 11.4, side ? 13.6 : 10.4, F[2], side ? 'dssw' : 'ssdw', { fn: () => street(3.2, 4.5) });
      fac(-22, -5.75, Math.PI / 2, 11.5, side ? 10.4 : 13.0, F[3], side ? 'sdss' : 'dsws', { skip: 'ew', fn: () => street(-1.0, 4.6) }); fac(-22, 5.75, Math.PI / 2, 11.5, side ? 13.4 : 9.8, F[4], 'sdsw', { skip: 'ew', fn: () => street(1.2, 4.7) });
      fac(-19.2, -11.5, 0, 5.6, 11, F[2], 'sd', { skip: 'ew' }); fac(-19.2, 11.5, Math.PI, 5.6, 10, F[0], 'ds', { skip: 'ew' });
      // overhead wires
      for (const [a, c, s] of [[[-16, 7.2, -9], [-6, 6.4, 9], .8], [[-7, 7.6, -9], [-3, 6.8, 9], .7], [[-6, 7.0, -9], [8, 7.4, 9], 1.0], [[-22, 7.8, -5], [-10.6, 6.6, -9], .5], [[-22, 6.9, 3], [-10, 7.2, 9], .6], [[2, 8.2, -9], [3.4, 7.6, 9], .9]]) for (let i = 0; i < 3; i++) b.wire([a[0] + i * .18, a[1] + i * .16, a[2]], [c[0] + i * .1, c[1] + i * .22, c[2]], s + i * .09);
      // utility pole
      b.cyl(-6.6, 0, -8.55, .15, 8.6, 'concrete', { seg: 12, surf: 'concrete' }); b.box(-6.6, 7.6, -8.55, 1.5, .1, .1, 'dark', { col: false }); b.box(-6.6, 5.2, -8.35, .5, .75, .34, 'steel', { col: false, bev: .03 }); b.quad([-6.62 - .13, 1.1, -8.395], [.26, 0, 0], [0, .9, 0], 'sign');
    });
    // ================= signage (both sides differ)
    glow(0, RY + 2.35, 4.35, 4.4, 1.05, 0, 'plain', '대성인쇄', RED, 5); glow(0, RY + 2.35, -4.35, 4.4, 1.05, Math.PI, 'plain', '대성인쇄', CYN, 5); for (const x of [-1.9, 1.9]) for (const z of [-4.2, 4.2]) b.box(x, RY + .9, z, .08, 2.0, .08, 'dark', { col: false }); for (const x of [-1.9, 1.9]) b.box(x, RY + 2.7, 0, .06, .06, 8.4, 'dark', { col: false });
    S(-3.25, 2.95 + .32, 4.16, 3.2, .42, 0, 'plain', '인쇄 · 제본 · 코팅', { bg: '#23304a', fg: '#f2ead2' }); S(3.25, 2.95 + .32, -4.16, 3.2, .42, Math.PI, 'plain', '명함 · 스티커 · 전단', { bg: '#4a1f1c', fg: '#f2ead2' });
    glow(-10.36, 3.02, -.4, 2.7, .5, Math.PI / 2, 'plain', '금박 · 은박', YEL, 5); glow(10.36, 3.02, .4, 2.7, .5, -Math.PI / 2, 'plain', '도무송 · 톰슨', WHT, 4.5); glow(-16.64, 3.02, -3.5, 2.9, .5, -Math.PI / 2, 'plain', '봉투 전문', GRN, 4.5); glow(16.64, 3.02, 3.5, 2.9, .5, Math.PI / 2, 'plain', '상자 · 쇼핑백', BLU, 5);
    glow(-9.0, 3.2, 8.86, 3.4, .72, Math.PI, 'two', '노가리 호프', YEL, 7, { s: '생맥주 4,000 · 노가리 1,500' }); glow(9.0, 3.2, -8.86, 3.4, .72, 0, 'two', '골뱅이 골목집', RED, 7, { s: '원조 · 새벽 5시까지' });
    glow(-1.9, 6.2, -8.45, .62, 3.0, Math.PI / 2, 'vert', '당구장', GRN, 5); glow(-1.98, 6.2, -8.45, .62, 3.0, -Math.PI / 2, 'vert', '당구장', GRN, 5); glow(1.9, 6.2, 8.45, .62, 3.0, -Math.PI / 2, 'vert', '노래방', ['#7a1690', '#fff0fb', [1, .25, .85]], 6); glow(1.98, 6.2, 8.45, .62, 3.0, Math.PI / 2, 'vert', '노래방', ['#7a1690', '#fff0fb', [1, .25, .85]], 6);
    glow(-21.86, 3.15, 2.6, 3.2, .7, Math.PI / 2, 'plain', '충무로 지업사', WHT, 5); glow(21.86, 3.15, -2.6, 3.2, .7, -Math.PI / 2, 'plain', '삼거리 다방', RED, 5); glow(-21.4, 6.4, -4.6, .6, 2.6, 0, 'vert', '전당포', BLU, 5); glow(21.4, 6.4, 4.6, .6, 2.6, Math.PI, 'vert', '여관', RED, 5);
    S(4.6, 3.15, -8.86, 3.4, .62, 0, 'plain', '형제 제본소', { bg: '#e8e0c8', fg: '#1f3c7a' }); S(-4.6, 3.15, 8.86, 3.4, .62, Math.PI, 'plain', '한솔 레이저', { bg: '#1c4a38', fg: '#efe6c8' }); S(13, 3.15, 8.86, 3.4, .62, Math.PI, 'plain', '두꺼비 문구', { bg: '#d8cfb6', fg: '#8a1d16' }); S(-13, 3.15, -8.86, 3.4, .62, 0, 'plain', '성광 오프셋', { bg: '#2b2b31', fg: '#e9c04a' });
    S(-6.2 + .06, 1.75, 2.6, 1.1, .8, -Math.PI / 2, 'notice', '경고', { body: '이곳에 쓰레기\n버리면\nCCTV 공개함' }); S(6.2 - .06, 1.75, -2.6, 1.1, .8, Math.PI / 2, 'notice', '주차금지', { body: '물건 상하차\n24시간\n연락처 없음' });
  },
};
