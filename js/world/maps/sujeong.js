// 수정탕 – an abandoned neighbourhood bathhouse at noon. Interior, 40 x 26 m, two storeys in the main hall.
import { MATS } from '../mats.js';
export default {
  id: 'sujeong', name: '수정탕', sub: '폐업한 동네 목욕탕, 정오', seed: 11, mats: MATS, dens: 10, size: 2048, spp: 400,
  sun: { dir: [.42, 1, .30], color: [15, 13.2, 10.6], r: .03 }, sky: { z: [1.3, 2.0, 3.0], h: [2.6, 2.9, 3.1], g: [.3, .3, .28], glow: [4, 3.4, 2.6], gp: 60 },
  exposure: .92, wet: .8, caustic: [.8, -.1], grade: { con: 1.2, sat: 1.12, bloom: .07, shad: [-.01, .004, .008], high: [1.03, 1.0, .95] }, fog: { color: [.34, .42, .40], d: .009 }, bounds: [-20.5, -1.3, -13.5, 20.5, 7.6, 13.5], probe: { step: 1.7, y: [-.6, .5, 1.6, 3.0, 4.6, 6.2] },
  env: [0, 2.4, 0], envBox: [-11, -.02, -13, 11, 7.2, 13], reverb: { t: 2.6, wet: .42, lp: 5200 }, amb: 'drip', shadow: { r: 24, y: 8 }, menu: { cam: [6.8, 1.35, 5.6], at: [-2.2, 1.6, -1.6], hero: [2.6, 0, 1.9], ry: .75 },
  build(b) {
    const H = 7.2, W = 3.5;
    // ---------------- hall floor with the big sunken pool cut out
    const P = { x: 5.2, z: 3.4, d: 1.05 };
    const fl = (x0, z0, x1, z1, m, y = 0) => b.quad([x0, y, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], m);
    fl(-11, -13, 11, -P.z, 'mosaic'); fl(-11, P.z, 11, 13, 'mosaic'); fl(-11, -P.z, -P.x, P.z, 'mosaic'); fl(P.x, -P.z, 11, P.z, 'mosaic'); fl(-P.x, -P.z, P.x, P.z, 'pool', -P.d);
    for (const [x, z, w, d] of [[0, -8.2, 22, 9.6], [0, 8.2, 22, 9.6], [-8.1, 0, 5.8, 6.8], [8.1, 0, 5.8, 6.8]]) b.solid(x, -1.5, z, w, 1.5, d, { surf: 'tile' });
    b.solid(0, -P.d - .5, 0, 11, .5, 7, { surf: 'tile' });
    b.quad([-P.x, -P.d, -P.z], [P.x * 2, 0, 0], [0, P.d, 0], 'pool'); b.quad([P.x, -P.d, P.z], [-P.x * 2, 0, 0], [0, P.d, 0], 'pool'); b.quad([-P.x, -P.d, P.z], [0, 0, -P.z * 2], [0, P.d, 0], 'pool'); b.quad([P.x, -P.d, -P.z], [0, 0, P.z * 2], [0, P.d, 0], 'pool');
    b.water(0, -.62, 0, P.x * 2, P.z * 2, 0);
    // stone kerb round the pool
    for (const s of [-1, 1]) { b.box(-2.1, 0, s * (P.z + .16), 6.2, .16, .34, 'concrete_l', { bev: .03, surf: 'tile' }); b.box(3.9, 0, s * (P.z + .16), 2.6, .16, .34, 'concrete_l', { bev: .03, surf: 'tile' }); b.box(s * (P.x + .16), 0, 0, .34, .16, P.z * 2 + .66, 'concrete_l', { bev: .03, surf: 'tile' }); }
    // central column with spouts
    b.rev(0, -P.d, 0, [[1.25, 0], [1.25, .55], [1.18, .62], [.78, .64], [.74, .72], [.74, H + P.d - .5], [.95, H + P.d - .1], [1.05, H + P.d]], 'mint', { seg: 26 }); b.colCyl(0, -P.d, 0, 1.25, .62, { surf: 'tile' }); b.colCyl(0, -P.d, 0, .76, H + P.d, { surf: 'tile' });
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .785; b.push(Math.sin(a) * .74, .45, Math.cos(a) * .74, a); b.box(0, -.16, .02, .34, .32, .1, 'concrete_l', { col: false, bev: .03 }); b.pipe([[0, 0, 0], [0, .02, .18], [0, -.02, .26], [0, -.09, .30]], .045, 'steel', { seg: 8 }); b.pop(); }
    // ---------------- shell
    b.wall(-11, -13, 11, -13, 0, H, .3, 'mint', [{ at: 4.4, w: 2.4, y: 4.6, h: 1.5, frame: 'steel' }, { at: 11, w: 2.4, y: 4.6, h: 1.5, frame: 'steel' }, { at: 17.6, w: 2.4, y: 4.6, h: 1.5, frame: 'steel' }], { skip: 'n' });
    b.wall(11, 13, -11, 13, 0, H, .3, 'mint', [{ at: 4.4, w: 2.4, y: 4.6, h: 1.5, frame: 'steel' }, { at: 11, w: 2.4, y: 4.6, h: 1.5, frame: 'steel' }, { at: 17.6, w: 2.4, y: 4.6, h: 1.5, frame: 'steel' }], { skip: 'n' });
    for (const s of [-1, 1]) { b.clip(0, 4.4, s * 13, 22, 3, .3); for (const x of [-6.6, 0, 6.6]) { b.box(x, 4.6, s * 13, .05, 1.5, .06, 'steel', { col: false }); b.box(x, 5.3, s * 13, 2.4, .05, .06, 'steel', { col: false }); } }
    // roof with three skylight slots
    const sk = [[-6.4, 2.2], [0, 2.6], [6.4, 2.2]], zs = 8.4; let x0 = -11; b.push(0, H, 0);
    for (const [cx, w] of [...sk, [11, 0]]) { const x1 = cx - w / 2; if (x1 > x0) b.box((x0 + x1) / 2, 0, 0, x1 - x0, .35, 26, { side: 'white', top: 'concrete', bottom: 'ceil' }, { surf: 'plaster' }); if (w) for (const s of [-1, 1]) b.box(cx, 0, s * (zs + 13) / 2, w, .35, 13 - zs, { side: 'white', top: 'concrete', bottom: 'ceil' }, { surf: 'plaster' }); x0 = cx + w / 2; }
    for (const [cx, w] of sk) { for (const s of [-1, 1]) { b.box(cx + s * (w / 2 + .05), .35, 0, .1, .4, zs * 2, 'white', { col: false }); b.box(cx, .35, s * (zs + .05), w + .2, .4, .1, 'white', { col: false }); } for (let z = -zs + 1.4; z < zs; z += 1.4) b.box(cx, .55, z, w, .07, .05, 'steel', { col: false }); b.box(cx, .55, 0, .05, .07, zs * 2, 'steel', { col: false }); b.shaft(cx, .4, 0, w, zs * 2, 9, [.42, 1, .30]); }
    b.clip(0, .1, 0, 22, .3, 26); b.pop();
    // ---------------- everything below exists twice (rotated)
    b.both((b, side) => {
      // wing walls: 3 ways through
      b.wall(-11, 13, -11, -13, 0, H, .3, 'mint', [{ at: 4.6, w: 1.9, y: 0, h: 2.35, frame: 'concrete_l', fw: .1 }, { at: 13, w: 3.2, y: 0, h: 2.7, frame: 'concrete_l', fw: .12 }, { at: 21.8, w: 1.9, y: 0, h: 2.35, frame: 'concrete_l', fw: .1 }]);
      // wainscot trim
      for (const [z, l] of [[10.55, 4.2], [4.4, 4.9], [-4.65, 5.5], [-11.05, 2.6]]) b.box(-10.83, 0, z + .2, .05, .12, l - .7, 'pool', { col: false });
      // pillars
      for (const [x, z] of [[-6.6, 5.4], [6.6, 5.4]]) { b.box(x, 0, z, .8, H, .8, 'white', { bev: .05, skip: 'tb' }); b.box(x, 0, z, .9, .22, .9, 'pool', { bev: .03, skip: 'b' }); b.box(x, 1.45, z, .83, .12, .83, 'pool', { col: false, skip: 'tb' }); }
      // balcony along the wall, stairs on its open end
      const by = 3.35; b.box(-1.6, by - .28, -11.35, 18.8, .28, 3.3, { side: 'white', top: 'mosaic', bottom: 'ceil' }, { surf: 'tile', skip: 'nw' }); b.box(-1.6, by - .42, -9.78, 18.8, .16, .24, 'concrete_l', { bev: .02, skip: 'w' });
      for (const x of [-7.4, -2.6, 2.2, 7.2]) { b.cyl(x, 0, -9.9, .19, by - .4, 'white', { seg: 14, bev: .01, surf: 'tile' }); }
      // parapet with gaps
      for (const [x, w] of [[-8.6, 4.4], [-3.0, 3.6], [3.4, 5.6]]) { b.box(x, by, -9.78, w, .86, .16, 'mint', { surf: 'tile', skip: 'b' }); b.box(x, by + .86, -9.78, w + .06, .06, .24, 'concrete_l', { bev: .015, surf: 'tile' }); }
      b.pipe([[-10.9, by + 1.05, -9.78], [7.7, by + 1.05, -9.78]], .025, 'steel'); b.box(7.72, by, -10.4, .05, 1.05, .05, 'steel', { col: false }); 
      b.push(9.35, 0, -5.2, Math.PI / 2); b.stairs(0, 0, 0, 2.5, by, 4.6, 19, { riser: 'white', tread: 'mosaic', side: 'mint' }, { surf: 'tile' }); b.pop();
      b.box(9.4, by - .28, -11.4, 3.2, .28, 3.2, { side: 'white', top: 'mosaic', bottom: 'ceil' }, { surf: 'tile', skip: 'nwe' });
      b.box(8.06, 0, -7.5, .12, by + .86, 4.6, 'mint', { surf: 'tile', skip: 'b' }); b.box(8.06, by + .86, -7.5, .2, .06, 4.7, 'concrete_l', { bev: .015, surf: 'tile' });
      // showers under the balcony
      for (const x of [-9.0, -5.6, -2.2, 1.2, 4.6]) { if (x > -8) { b.box(x, 0, -12.0, .14, 1.35, 1.7, 'white', { bev: .02, surf: 'tile', skip: 'nb' }); b.box(x, 1.35, -12.0, .2, .05, 1.76, 'concrete_l', { bev: .012, col: false }); } }
      for (const x of [-7.3, -3.9, -.5, 2.9, 6.2]) { b.prop('shower', x, 1.05, -12.83, 0); b.box(x + .62, 1.2, -12.83, .5, .7, .02, 'mirror', { col: false }); b.box(x - .55, .95, -12.74, .42, .03, .2, 'steel', { col: false }); }
      for (const [x, z, r] of [[-7.0, -11.6, 0], [-3.5, -11.9, 1], [3.2, -11.7, 2]]) b.prop('stool', x, 0, z, r); b.prop('basin', -6.4, 0, -11.9, 0); b.prop('basin', 2.4, 0, -12.1, 0);
      // seated wash station: low tiled island with mirrors both sides
      b.box(6.4, 0, 8.4, 5.2, 1.12, .5, 'white', { bev: .03, surf: 'tile', skip: 'b' }); b.box(6.4, 1.12, 8.4, 5.3, .07, .6, 'concrete_l', { bev: .02, surf: 'tile' }); 
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { b.box(4.5 + i * 1.27, .5, 8.4 + s * .262, .62, .5, .015, 'mirror', { col: false }); b.pipe([[4.5 + i * 1.27, .36, 8.4 + s * .25], [4.5 + i * 1.27, .38, 8.4 + s * .38], [4.5 + i * 1.27, .30, 8.4 + s * .42]], .018, 'steel', { seg: 6 }); }
      b.prop('stool', 5.0, 0, 9.4, .4); b.prop('stool', 7.7, 0, 7.5, 1); b.prop('basin', 5.6, 0, 9.25, 0, { }); b.prop('basin', 7.0, 1.19, 8.42, 0); b.prop('basin', 7.0, 1.225, 8.42, .6);
      // raised cold tub: chest-high cover
      b.box(-8.4, 0, 2.95 + 2.6, .2, .82, 3.4, 'pool', { surf: 'tile', skip: 'b' });
      b.wall(-10.85, 3.95, -8.3, 3.95, 0, .82, .2, 'pool', [], { surf: 'tile', skip: 'b' }); b.wall(-10.85, 7.25, -8.3, 7.25, 0, .82, .2, 'pool', [], { surf: 'tile', skip: 'b' });
      b.box(-8.4, .82, 5.6, .34, .07, 3.65, 'concrete_l', { bev: .02, surf: 'tile' }); b.box(-9.65, .82, 3.95, 2.3, .07, .34, 'concrete_l', { bev: .02, surf: 'tile' }); b.box(-9.65, .82, 7.25, 2.3, .07, .34, 'concrete_l', { bev: .02, surf: 'tile' }); b.water(-9.65, .66, 5.6, 2.4, 3.2, 1); b.solid(-9.65, 0, 5.6, 2.4, .35, 3.2, { surf: 'tile' });
      // big tiled planter / rubble cover near mid
      b.box(-2.6, 0, 6.6, 2.6, .95, .7, 'mint', { bev: .04, surf: 'tile', skip: 'b' }); b.box(-2.6, .95, 6.6, 2.7, .07, .8, 'concrete_l', { bev: .02, surf: 'tile' });
      // ---------------- wing: changing room
      const X = -15.6; fl(-20, -13, -11, 13, side ? 'whitefl' : 'wood_r'); b.solid(X, -.5, 0, 9.2, .5, 26, { surf: side ? 'tile' : 'wood' });
      b.box(X, W, 0, 9.0, .3, 26, { side: 'concrete', top: 'concrete', bottom: 'ceil' }, { surf: 'plaster', skip: 'e' }); const pl = side ? 'plaster' : 'plaster_g';
      b.wall(-20, 13, -20, -13, 0, W, .3, pl, [{ at: 8, w: 1.7, y: 1.7, h: 1.1, frame: 'oldwood' }, { at: 17.5, w: 1.7, y: 1.7, h: 1.1, frame: 'oldwood' }], { skip: 'n' }); b.clip(-20.05, 0, 0, .2, W, 26);
      b.wall(-20, -13, -11, -13, 0, W, .3, pl, [], { skip: 'n' }); b.wall(-11, 13, -20, 13, 0, W, .3, pl, [], { skip: 'n' }); b.box(-19.82, 0, 0, .06, .14, 25.6, 'oldwood', { col: false });
      // lockers: two rows
      const lock = (x, z, ry, n) => b.at(x, 0, z, ry, b => { b.box(0, 0, 0, n * .42, 1.95, .5, 'locker', { bev: .012, surf: 'metal', skip: 'b' }); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) for (const s of [-1, 1]) { const px = (i - (n - 1) / 2) * .42, open = b.rand() < .07; if (open) { b.box(px, .1 + j * .61, s * .252, .36, .55, .01, 'black', { col: false }); b.at(px - .19, .1 + j * .61, s * .26, s > 0 ? -1.1 : Math.PI + 1.1, b => b.box(s > 0 ? .19 : -.19, 0, 0, .38, .57, .02, 'locker', { col: false })); } else { b.box(px, .09 + j * .61, s * .256, .385, .575, .02, 'locker', { col: false, skip: s > 0 ? 'nb' : 'sb' }); b.box(px + .13 * s, .36 + j * .61, s * .27, .03, .07, .02, 'steel', { col: false, skip: s > 0 ? 'nb' : 'sb' }); for (let q = 0; q < 3; q++) b.box(px, .54 + j * .61 + q * .028, s * .2665, .2, .009, .004, 'black', { col: false, skip: s > 0 ? 'nbtew' : 'sbtew' }); } } });
      lock(-15.4, -4.6, 0, 9); lock(-17.3, -9.2, Math.PI / 2, 8); lock(-13.4, 4.3, Math.PI / 2, 7);
      // 평상 (low wooden deck)
      b.at(-16.2, 0, .6, 0, b => { b.box(0, .34, 0, 3.0, .09, 2.2, 'wood', { bev: .015, surf: 'wood' }); for (const x of [-1.35, 1.35]) for (const z of [-.95, .95]) b.box(x, 0, z, .12, .34, .12, 'oldwood', { col: false }); b.solid(0, 0, 0, 3, .4, 2.2, { surf: 'wood' }); });
      b.prop('fan', -14.4, .0, 1.9, 2.4, { cyl: [.18, 1.0] }); b.prop('basin', -16.8, .43, .3, 0); 
      // sauna / salt room box in the corner
      const sm = side ? 'jade' : 'wood'; b.wall(-20, 7.4, -15.4, 7.4, 0, W, .2, side ? 'white' : 'wood_r', [{ at: 3.3, w: 1.2, y: 0, h: 2.15, frame: 'oldwood' }], { surf: 'wood' }); b.wall(-15.4, 7.3, -15.4, 13, 0, W, .2, side ? 'white' : 'wood_r', [{ at: 3.9, w: 1.3, y: 0, h: 2.15, frame: 'oldwood' }, { at: 1.6, w: 1.0, y: 1.2, h: .8, frame: 'oldwood' }], { surf: 'wood' });
      b.box(-17.6, 0, 12.5, 4.2, .48, .8, sm, { bev: .015, surf: 'wood', skip: 'b' }); b.box(-19.4, 0, 9.9, .8, .48, 4.3, sm, { bev: .015, surf: 'wood', skip: 'b' }); b.quad([-19.84, .5, 12.8], [0, 0, -5.3], [0, 2.9, 0], sm); b.quad([-15.5, .5, 12.84], [-4.3, 0, 0], [0, 2.9, 0], sm);
      b.box(-19.2, .0, 7.95, .8, .75, .7, 'brick', { surf: 'concrete', bev: .02 }); b.lamp('sphere', -17.8, 2.9, 10.2, [1, .52, .22], 44, { r: .08 }); b.rev(-17.8, 2.82, 10.2, [[.0, 0], [.07, .04], [.09, .1], [.05, .18]], 'bulb', { seg: 10 }); b.pipe([[-17.8, 3.0, 10.2], [-17.8, W, 10.2]], .012, 'black', { seg: 5 });
      // wash basin counter with mirror
      b.box(-12.0, 0, -12.5, 1.8, .82, .7, 'white', { bev: .02, surf: 'tile', skip: 'nb' }); b.box(-12.0, 1.05, -12.84, 1.7, 1.0, .02, 'mirror', { col: false });
      // fluorescent tubes
      for (const [x, z, on] of [[-15.5, -11.2, 1], [-15.5, -7, 1], [-15.5, -1.6, 1], [-15.5, 3.2, 1], [-13.2, 9.4, 1]]) { b.prop('tube_l', x, W - .03, z, .0); if (on) { b.box(x, W - .085, z, .16, .02, 1.18, 'tube', { col: false }); b.lamp('rect', x, W - .1, z, [.86, 1, .93], side ? 42 : 95, { u: [.12, 0, 0], v: [0, 0, .6] }); } }
      b.prop('tube_l', -4.8, by - .3, -11.4, Math.PI / 2); b.prop('tube_l', 2.6, by - .3, -11.4, Math.PI / 2); b.box(2.6, by - .37, -11.4, 1.18, .02, .16, 'tube', { col: false }); b.lamp('rect', 2.6, by - .38, -11.4, [.86, 1, .93], 42, { u: [.6, 0, 0], v: [0, 0, .12] });
      // pipes
      b.pipe([[-10.8, 5.9, 12.7], [-10.8, 5.9, -12.8]], .07, 'rust'); b.pipe([[-10.75, 6.2, 12.7], [-10.75, 6.2, -12.8]], .045, 'green'); b.pipe([[-10.8, 5.9, 9.5], [-10.8, 3.9, 9.5]], .05, 'rust');
      // spawns
      b.spawn(0, -18.4, 0, -3.2, Math.PI / 2); b.spawn(0, -17.6, 0, 4.6, Math.PI / 2); b.spawn(0, -18.8, 0, -11.2, Math.PI / 2);
      b.points.push([-9.3, 0, 9.4]);
    });
    // one-off dressing
    b.sign(0, 5.9, -12.83, 5.2, 1.35, 0, { k: 'mosaic', t: '수 정 탕' }); b.sign(0, 5.75, 12.83, 3.6, 1.1, Math.PI, { k: 'plate', t: '탕내 음주 금지', bg: '#e9e6da', fg: '#a11a14' });
    b.sign(-19.82, 2.55, -7.2, 1.5, 1.0, Math.PI / 2, { k: 'price', t: '때밀이 요금', rows: [['전신', '20,000'], ['등만', '8,000'], ['오이팩', '10,000'], ['손님 사정', '협의']] });
    b.sign(-10.82, 3.15, 0, 1.7, .5, Math.PI / 2, { k: 'plate', t: '미끄럼 주의', bg: '#e8b21a', fg: '#16120c' }); b.sign(10.82, 3.15, 0, 1.7, .5, -Math.PI / 2, { k: 'plate', t: '귀중품은 카운터에', bg: '#1d4f8f', fg: '#f2f0e6' });
    b.sign(19.82, 2.5, 3.0, .9, 1.2, -Math.PI / 2, { k: 'notice', t: '알림', body: '목욕 바가지를\n훔쳐 가지 맙시다.\n다 보고 있습니다.\n- 주인백' }); b.sign(-11.18, 2.95, -8.8, 1.1, .34, -Math.PI / 2, { k: 'plate', t: '대욕장', bg: '#245c4b', fg: '#f0ecd8' }); b.sign(11.18, 2.95, 8.8, 1.1, .34, Math.PI / 2, { k: 'plate', t: '대욕장', bg: '#245c4b', fg: '#f0ecd8' });
  },
};
