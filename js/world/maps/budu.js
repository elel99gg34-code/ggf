// 7부두 – container pier at golden hour, 48 x 30 m. Long sight lines, a hollow container bridge in the middle.
import { MATS } from '../mats.js';
export default {
  id: 'budu', name: '7부두', sub: '하역 끝난 컨테이너 부두, 해 질 녘', seed: 37, mats: MATS, dens: 9, size: 2048, spp: 256,
  sun: { dir: [.80, .30, .52], color: [21, 11.2, 4.6], r: .02 }, sky: { z: [.42, .62, 1.05], h: [2.3, 1.42, .92], g: [.22, .17, .15], glow: [5.5, 2.5, .8], gp: 9, cloud: .8, cloudC: [1.5, 1.0, .85], disc: [90, 48, 16] },
  exposure: .82, fog: { color: [.80, .55, .40], d: .0065 }, bounds: [-24.5, -.2, -15.5, 24.5, 9.8, 15.5], probe: { step: 1.9, y: [.4, 1.6, 3.2, 5.0, 7.4] },
  env: [0, 2.0, 9.2], wet: .85, reverb: { t: 1.5, wet: .16, lp: 4200 }, amb: 'harbor', shadow: { r: 31, y: 2, soft: 1.6 }, grade: { con: 1.16, sat: 1.12, bloom: .10, shad: [-.004, .004, .016], high: [1.05, 1.0, .92] },
  menu: { cam: [-6.4, 1.3, 10.4], at: [3.6, 2.2, 3.0], hero: [-2.4, 0, 7.8], ry: -.9 },
  build(b) {
    const W = 2.44, H = 2.6, fl = (x0, z0, x1, z1, m, y = 0) => b.quad([x0, y, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], m);
    // container: long axis = local x. open: 'e','w','b'(both), side: opening in the +z long wall {at,w}
    const con = (x, y, z, ry, L, c, o = {}) => b.at(x, y, z, ry, () => {
      const X = L / 2, Z = W / 2, t = .07, op = o.open || '', e = { col: false }, solid = !op && !o.side;
      if (solid) { b.box(0, .12, 0, L - .16, H - .24, W - .10, c, { surf: 'metal', skip: 'tb', col: false }); b.box(0, H - .13, 0, L - .1, .07, W - .1, c, { col: false, skip: 'b' }); b.solid(0, 0, 0, L, H, W, { surf: 'metal' }); }
      else {
        b.box(0, .02, 0, L - .1, .13, W - .1, { side: 'dark', top: 'ply', bottom: 'dark' }, { surf: 'wood' }); b.box(0, H - .1, 0, L - .06, .1, W - .06, { side: c, top: c, bottom: 'c_in' }, { surf: 'metal' });
        const s2 = o.side ? [{ at: o.side.at, w: o.side.w, y: .15, h: 2.15 }] : []; b.push(0, 0, 0); const wl = (z, opn) => b.wall(-X + .05, z, X - .05, z, .15, H - .1, t, { side: 'c_in', n: z > 0 ? 'c_in' : c, s: z > 0 ? c : 'c_in' }, opn, { surf: 'metal' }); wl(Z - .06, s2); wl(-Z + .06, o.side2 ? [{ at: o.side2.at, w: o.side2.w, y: .15, h: 2.15 }] : []); b.pop();
        if (!/[eb]/.test(op)) b.box(X - .07, .15, 0, .08, H - .25, W - .1, { side: 'c_in', e: c }, { surf: 'metal' }); if (!/[wb]/.test(op)) b.box(-X + .07, .15, 0, .08, H - .25, W - .1, { side: 'c_in', w: c }, { surf: 'metal' });
        for (const s of [1, -1]) if (op.includes('b') || op.includes(s > 0 ? 'e' : 'w')) for (const q of [1, -1]) b.at(s * X, .16, q * (Z - .05), 0, () => b.at(0, 0, 0, (s > 0 ? 1 : -1) * q * -.32 + (s > 0 ? 0 : Math.PI), () => { b.box(.58, 0, 0, 1.12, H - .32, .06, c, { surf: 'metal' }); for (const k of [.35, .8]) b.pipe([[k, .05, .06 * q * s], [k, H - .4, .06 * q * s]], .016, 'steel', { seg: 5 }); }));
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(sx * (X - .06), 0, sz * (Z - .06), .14, H, .14, c.replace('c_', 'c_') === 'c_white' ? 'cream' : 'dark', { col: false, skip: 'tb' });
      for (const sz of [-1, 1]) { b.box(0, 0, sz * (Z - .04), L - .24, .13, .09, 'dark', { col: false, skip: 'ew' }); b.box(0, H - .1, sz * (Z - .04), L - .24, .1, .09, c, { col: false, skip: 'ew' }); }
      if (solid) for (const s of [-1, 1]) { b.box(s * (X - .04), .13, 0, .03, H - .25, W - .28, c, { col: false, skip: 'tb' }); for (const k of [-.72, -.28, .28, .72]) b.pipe([[s * (X + .01), .12, k], [s * (X + .01), H - .12, k]], .018, 'steel', { seg: 5 }); for (const k of [-.5, .5]) b.box(s * (X + .02), 1.0, k, .03, .05, .42, 'steel', { col: false }); }
      if (o.t) { b.sign(o.tx || 0, 1.62, Z + .035, L > 7 ? 4.4 : 2.8, .8, 0, { k: 'plain', t: o.t, bg: o.bg, fg: '#f3ead6' }); b.sign(-(o.tx || 0), 1.62, -Z - .035, L > 7 ? 4.4 : 2.8, .8, Math.PI, { k: 'plain', t: o.t, bg: o.bg, fg: '#f3ead6' }); }
    });
    const pal = (x, y, z, ry, h, m = 'card', t) => b.at(x, y, z, ry, () => { b.box(0, .09, 0, 1.2, .025, 1.0, 'oldwood', { col: false }); for (const k of [-.55, 0, .55]) b.box(k, 0, 0, .1, .09, 1.0, 'oldwood', { col: false, skip: 't' }); b.box(0, .115, 0, 1.12, h - .115, .92, m, { bev: .02, col: false, skip: 'b' }); if (t) b.box(0, h - .4, 0, 1.17, .42, .97, t, { bev: .05, col: false, skip: 'b' }); b.solid(0, 0, 0, 1.2, h, 1.0, { surf: 'paper' }); });
    // ---- deck
    fl(-24, -10.6, 24, 10.6, 'pier'); fl(-24, -15, 24, -10.6, 'asphalt'); fl(-24, 10.6, 24, 15, 'asphalt'); b.solid(0, -1, 0, 60, 1, 34, { surf: 'concrete' });
    // ---- middle: hollow bridge container lying across two stacks
    con(0, H + .02, 0, Math.PI / 2, 12.2, 'c_orange', { open: 'b' });
    b.both((b, side) => {
      const A = side ? ['c_blue', '#13355f', '해문상선'] : ['c_red', '#7c1711', '청룡해운'], B2 = side ? ['c_teal', '#0f4d4d', '동백라인'] : ['c_yellow', '#a5640c', '한려로지스'], C2 = side ? ['c_white', '#a9a79c', ''] : ['c_teal', '#0f4d4d', '동백라인'];
      // supports of the bridge: a hollow 20ft under each end
      con(0, 0, 4.6, 0, 6.06, A[0], { open: 'b', side: { at: 3.0, w: 1.5 }, side2: { at: 3.0, w: 1.5 } });
      b.sign(1.9 + .1, 1.62, 5.86, 1.7, .5, 0, { k: 'plain', t: A[2], bg: A[1], fg: '#f3ead6' });
      // roof of the support = platform at bridge level, crates as steps up
      b.box(-4.2, 0, 4.2, 1.3, 1.28, 1.3, 'ply', { bev: .015, surf: 'wood', skip: 'b' }); b.box(-5.4, 0, 4.1, 1.0, .64, 1.0, 'wood', { bev: .015, surf: 'wood', skip: 'b' }); b.box(-3.72, 1.28, 4.62, 1.0, .66, 1.0, 'wood', { bev: .015, surf: 'wood' }); b.box(1.9, H, 5.2, .9, .95, .9, 'ply', { bev: .015, surf: 'wood', skip: 'b' });
      b.box(-1.9, H, 5.55, 1.6, 1.0, .1, 'plate', { surf: 'metal' });
      // long lanes of stacked containers
      con(-9.2, 0, 7.2, .04, 12.19, B2[0], { t: B2[2], bg: B2[1] }); con(-8.0, H + .01, 7.3, -.02, 6.06, 'c_blue', { t: side ? '한려로지스' : '해문상선', bg: '#13355f' }); 
      con(9.6, 0, 9.3, -.05, 6.06, C2[0], { t: C2[2] || '빈 컨테이너', bg: C2[1] }); con(-11.4, 0, -1.6, Math.PI / 2 - .03, 6.06, 'c_red', { open: 'b' }); con(-11.2, H + .01, -1.7, Math.PI / 2 + .02, 6.06, 'c_white', {});
      con(-5.7, 0, -7.1, .02, 6.06, 'c_white', { open: 'e', side: { at: 1.3, w: 1.6 } });
      // edge stacks make the skyline
      con(-19.6, 0, 13.4, .0, 6.06, 'c_blue', { t: '해문상선', bg: '#13355f' }); con(-19.4, H, 13.5, .03, 6.06, 'c_orange', {}); con(-19.7, H * 2, 13.4, -.02, 6.06, 'c_teal', { t: '동백라인', bg: '#0f4d4d' });
      con(-23.1, 0, 5.9, Math.PI / 2, 12.19, 'c_red', { t: '청룡해운', bg: '#7c1711' }); con(-23.2, H, 6.0, Math.PI / 2, 12.19, 'c_white', {}); con(-23.1, 0, -7.0, Math.PI / 2, 12.19, 'c_yellow', { t: '한려로지스', bg: '#a5640c' }); con(-23.3, H, -4.0, Math.PI / 2, 6.06, 'c_blue', {}); con(-23.2, H, -10.2, Math.PI / 2, 6.06, 'c_red', {});
      // jersey barriers, pallets, drums
      const jb = (x, z, ry) => b.at(x, 0, z, ry, () => { b.box(0, 0, 0, 2.6, .26, .62, 'concrete_l', { col: false, bev: .02, skip: 'b' }); b.box(0, .24, 0, 2.56, .72, .30, 'concrete_l', { col: false, bev: .04, skip: 'b' }); b.quad([-1.28, .24, .31], [2.56, 0, 0], [0, .22, -.16], 'concrete_l'); b.quad([1.28, .24, -.31], [-2.56, 0, 0], [0, .22, .16], 'concrete_l'); for (const s of [-1, 1]) b.sign(0, .66, s * .156, 2.3, .2, s > 0 ? 0 : Math.PI, { k: 'stripe', bg: '#d8a013', fg: '#17140f' }); b.solid(0, 0, 0, 2.6, .96, .5, { surf: 'concrete' }); });
      jb(-16.6, 1.6, Math.PI / 2 + .1); jb(-6.1, 11.2, .06); jb(3.6, -9.9, -.1); jb(-15.6, -9.6, .5); pal(-6.9, 0, 1.3, .1, 1.3); pal(-6.9, 0, 2.5, .0, .95, 'card', 'tarp_b'); pal(-16.9, 0, -4.2, .2, 1.3, 'card', 'tarp_o'); pal(4.6, 0, 8.0, .3, 1.3, 'paper'); pal(-2.4, 0, -10.8, 0, 1.0); pal(-7.2, 0, -7.1 + .3, .1, 1.1, 'card');
      b.prop('drum', -15.0, 0, 4.7, 0, { cyl: [.29, .88] }); b.prop('drum', -15.55, 0, 5.1, .4, { cyl: [.29, .88], tint: [3, .9, .3] }); b.prop('tyres', -14.9, 0, 9.9, 0, { cyl: [.34, .82] }); b.prop('crate', -18.2, 0, 8.6, .3, { box: [1, .98, 1], surf: 'wood' }); b.prop('crate', -17.3, 0, 9.5, .9, { box: [1, .98, 1], surf: 'wood' }); b.prop('cone', -9.2, 0, 4.9, 0); b.prop('cone', 1.8, 0, 9.6, 1); b.prop('forklift', -13.6, 0, -11.6, 1.0 + side, { box: [1.1, 1.9, 2.0, 0, 0, -.3] });
      // quay: bollards and fenders, water's edge
      b.box(0, 0, 14.75, 48, .28, .5, 'yellow', { bev: .05, surf: 'metal', skip: 'b' }); for (const x of [-15, -5, 5, 15]) b.prop('bollard', x, 0, 13.9, 0, { cyl: [.3, .54] }); b.clip(0, 0, 15.0, 60, 12, .2); b.clip(-24.0, 0, 0, .2, 12, 34);
      b.quad([-24, -2.6, 15.0], [48, 0, 0], [0, 2.6, 0], 'concrete');
      b.spawn(0, -20.8, 0, -3.8, Math.PI / 2); b.spawn(0, -20.6, 0, 2.8, Math.PI / 2); b.spawn(0, -20.4, 0, -11.0, Math.PI / 2);
      // work lights, just switching on
      b.cyl(-17.4, 0, 14.0 - 27.6, .14, 9.2, 'galv' in b.mats ? 'galv' : 'steel', { seg: 10 }); b.box(-17.4, 9.1, -13.5, 1.5, .4, .24, 'dark', { col: false, bev: .03 }); b.quad([-18.05, 9.14, -13.37], [1.3, 0, 0], [0, .32, 0], 'tube');
    });
    // ---- crane legs straddling the deck (one-off, but outside the fighting space)
    for (const x of [-9.5, 9.5]) for (const z of [-14.4, 14.4]) { b.box(x, 0, z, .8, 15, .8, 'c_orange', { surf: 'metal', skip: 'tb' }); b.box(x, 0, z, 1.2, .8, 1.4, 'dark', { surf: 'metal', skip: 'b' }); }
    for (const x of [-9.5, 9.5]) b.box(x, 14.6, 0, 1.1, 1.5, 34, 'c_orange', { col: false }); for (const z of [-14.4, 14.4]) b.box(0, 12.4, z, 18.2, .8, .6, 'c_orange', { col: false }); b.box(0, 16.1, 4, 22, 1.2, 1.6, 'c_orange', { col: false }); b.box(3, 14.9, -6, 3.0, 1.7, 2.6, 'c_white', { col: false }); 
    b.sign(0, 12.8, 14.72, 6, .66, 0, { k: 'plain', t: '제7부두', bg: '#e6e0d0', fg: '#1b2a44' }); b.sign(0, 12.8, -14.72, 6, .66, Math.PI, { k: 'plain', t: '안전제일', bg: '#e6e0d0', fg: '#a11a14' }); b.sign(0, 12.8, 14.05, 6, .66, Math.PI, { k: 'plain', t: '안전제일', bg: '#e6e0d0', fg: '#1b6b3a' }); b.sign(0, 12.8, -14.05, 6, .66, 0, { k: 'plain', t: '제7부두', bg: '#e6e0d0', fg: '#1b2a44' });
    // ---- freighter moored on the far side
    b.box(4, -2.6, -27, 74, 8.6, 14, 'hull', { col: false, skip: 'nb' }); b.box(4, -2.6, -26.96, 74.1, 1.7, 14.1, 'hullr', { col: false, skip: 'nbt' }); b.box(-22, 6, -28, 11, 9, 11, 'cream', { col: false, skip: 'nb' }); for (let i = 0; i < 3; i++) b.box(-22, 8.2 + i * 2.3, -22.46, 10, .8, .06, 'win_o', { col: false, skip: 'ntbew' }); b.box(-24, 15, -29, 3, 5, 3.4, 'hullr', { col: false, skip: 'nb' });
    const cs = ['c_red', 'c_blue', 'c_yellow', 'c_teal', 'c_white', 'c_orange']; for (let i = 0; i < 7; i++) for (let k = 0; k < 1 + Math.floor(b.rand() * 3); k++) b.box(-11 + i * 6.4, 6 + k * 2.6, -24, 6.1, 2.55, 2.44, cs[Math.floor(b.rand() * 6)], { col: false, skip: 'nb' });
    b.sign(20, 3.4, -19.9, 13, 2.2, 0, { k: 'plain', t: '해 문 7 호', bg: '#141b2b', fg: '#e9e2d0' });
  },
  extra(w, T, scene) {   // sea and far coast, too large for the lightmap
    const m = new T.ShaderMaterial({ uniforms: { t: w.G.uTime, d: { value: w.sunDir } }, vertexShader: 'varying vec3 v;void main(){vec4 q=modelMatrix*vec4(position,1.);v=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}', fragmentShader: `uniform float t;uniform vec3 d;varying vec3 v;float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      float w(vec2 p){return n(p*.35+t*.25)*.6+n(p*vec2(.9,1.4)-t*.4)*.3+n(p*2.6+t*.7)*.12;} void main(){ vec2 p=v.xz; float L=distance(v,cameraPosition),e=.08+L*.004; float a=w(p); vec3 N=normalize(vec3((a-w(p+vec2(e,0.)))*1.0,e*1.6+L*.004,(a-w(p+vec2(0.,e)))*1.0)); vec3 V=normalize(cameraPosition-v),R=reflect(-V,N); R.y=abs(R.y); float f=.03+.97*pow(1.-max(0.,dot(N,V)),5.); vec3 sky=mix(vec3(2.3,1.42,.92),vec3(.42,.62,1.05),pow(R.y,.5)); float s=max(0.,dot(R,d)); sky+=vec3(5.5,2.5,.8)*pow(s,9.)+vec3(120.,60.,18.)*pow(s,420.); vec3 c=mix(vec3(.03,.075,.085),sky,f); float fog=1.-exp(-L*L*.00004); gl_FragColor=vec4(mix(c,vec3(1.7,1.05,.72),fog),1.); }` });
    const o = new T.Mesh(new T.PlaneGeometry(700, 700, 1, 1).rotateX(-Math.PI / 2), m); o.position.y = -2.4; scene.add(o);
    const hills = (z, r, c, s) => { const n = 90, P = [], I = []; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, y = (Math.sin(a * 5 + s) * .5 + Math.sin(a * 11 + s * 2) * .3 + Math.sin(a * 23 + s) * .14 + .9) * z; P.push(Math.cos(a) * r, -4, Math.sin(a) * r, Math.cos(a) * r, Math.max(1.5, y), Math.sin(a) * r); if (i < n) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); scene.add(new T.Mesh(g, new T.MeshBasicMaterial({ color: new T.Color(...c), side: T.DoubleSide, fog: false }))); }; hills(15, 175, [.95, .66, .55], 1.3); hills(9, 140, [.52, .38, .36], 4.1);
  },
};
