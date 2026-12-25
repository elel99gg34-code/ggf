// 인스턴스 묶음: 같은 모양은 한 번에 그린다
import * as THREE from '../../vendor/three.module.min.js';
import { ToonInst, toonMesh } from '../gfx/toon.js';
import * as GH from '../models/ghosts.js';
import * as PR from '../models/props.js';
import * as BE from '../models/beasts.js';
import { Sculpt } from '../models/geo.js';

export const I = {};
export const GEO = {};
const lite = { shadow: false, reflect: false };
const LIST = [
  ['skiff', GH.skiff, 120], ['gunner', GH.gunner, 44], ['fireship', GH.fireship, 44], ['armored', GH.armored, 24], ['shaman', GH.shaman, 16], ['treasure', GH.treasure, 4], ['panok', GH.panok, 8],
  ['drowned', BE.drowned, 60, { shadow: false }], ['jelly', BE.jelly, 60, { shadow: false }],
  ['ball', PR.ball, 260, lite], ['ghostBall', PR.ghostBall, 420, lite], ['bomb', PR.bomb, 40, { reflect: false }], ['caltrop', PR.caltrop, 70], ['rocket', PR.rocket, 90, lite], ['arrow', PR.arrow, 160, lite],
  ['plank0', () => PR.plank(0), 110, { reflect: false }], ['plank1', () => PR.plank(1), 160, { reflect: false }], ['crate', PR.crate, 10], ['coin', PR.coin, 180, lite], ['rice', PR.rice, 10], ['magnet', PR.magnet, 6], ['chest', PR.chest, 8],
  ['islet0', () => PR.islet(0), 8], ['islet1', () => PR.islet(1), 8], ['islet2', () => PR.islet(2), 8], ['islet3', () => PR.islet(3), 8], ['shrine', PR.shrine, 2],
  ['spout', PR.spout, 12, { shadow: false }], ['craneBody', PR.craneBody, 14, lite], ['wingL', () => PR.craneWing(1), 16, lite], ['wingR', () => PR.craneWing(-1), 16, lite], ['lotus', PR.lotus, 30, { shadow: false }],
];
// 로딩 화면이 사이사이 숨 쉴 수 있도록 하나씩 만든다
export function* buildAssets(scene) {
  let i = 0; for (const [n, f, max, o] of LIST) { const g = f(); I[n] = new ToonInst(g, max, o); scene.add(I[n].group); yield ++i / LIST.length; }
  GEO.flagship = GH.flagship(); yield 1;
}
// 큰 뱀들도 미리 지어 둔다: 새끼 이무기, 이무기, 흑룡, 머리말의 흑룡
export const grain = (q) => { Sculpt.K = [1.28, 1.1, 1][q]; };
export const forge = () => BE.forge([['young', 44, 1.55], ['imugi', 118, 3.5], ['dragon', 132, 3.7], ['dragon', 210, 6.6]]);
// 첫 장면을 그리는 김에 모든 재질과 모양을 물 밑에서 한 번씩 그려 둔다. 처음 나타날 때 끊기지 않는다.
export function warm(scene, fx, x, z) {
  const L = [['young', 44, 1.55], ['imugi', 118, 3.5], ['dragon', 132, 3.7]].map(([kind, len, rad], i) => { const s = new BE.Serpent(scene, { kind, len, rad, headScale: 1 }); s.reset(new THREE.Vector3(x + i * 9, -70, z), new THREE.Vector3(0, 0, 1)); return s; });
  const f = toonMesh(GEO.flagship); f.position.set(x, -90, z); scene.add(f); for (const n in I) if (!I[n].n) put(n, x, -70, z);
  fx.puff(0, x, -60, z, 0, 0, 0, 0.05, 1, 1, [0, 0, 0], [0, 0, 0]); fx.glow(0, x, -60, z, 0, 0, 0, 0.05, 1, 1, [0, 0, 0]); fx.seg(x, -60, z, 0, x + 1, -60, z, 1, 0.05, 1, 1, 0, 0, 0); fx.num(x, -60, z, 1);
  return () => { scene.remove(f); L[1].dispose(); L[2].dispose(); L[0].root.visible = false; }; // 하나는 숨겨 둔 채 남겨 셰이더를 붙들어 둔다
}
export const begin = () => { for (const k in I) I[k].begin(); };
export const end = () => { for (const k in I) I[k].end(); };

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export function put(n, x, y, z, h = 0, pit = 0, rol = 0, s = 1, fl = 0, gone = 0, seed = 0, clip = 0, r = 1, g = 1, b = 1, e = 1) {
  _e.set(pit, h, rol, 'YXZ'); _q.setFromEuler(_e); _p.set(x, y, z); if (typeof s === 'number') _s.set(s, s, s); else _s.set(s[0], s[1], s[2]); _m.compose(_p, _q, _s); I[n].add(_m, fl, gone, seed, clip, r, g, b, e);
}
