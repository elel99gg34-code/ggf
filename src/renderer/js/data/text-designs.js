// 텍스트 디자인 100종. 수치는 모두 글자 크기(1em) 기준.  효과 문법은 core/textfx.js 참고.
import { conic, lin, pat, tex } from '../core/fill.js';

const fill = (c = '@', o = {}) => ({ k: 'fill', c, ...o });
const stroke = (c, w, o = {}) => ({ k: 'stroke', c, w, ...o });
const sh = (c, x, y, b, o = {}) => ({ k: 'sh', c, x, y, b, ...o });
const glow = (c, b, n = 1, o = {}) => ({ k: 'sh', c, x: 0, y: 0, b, n, ...o });
const ext = (c, x, y, o = {}) => ({ k: 'ext', c, x, y, ...o });
const inner = (c, x, y, b, o = {}) => ({ k: 'in', c, x, y, b, ...o });
const gloss = (o = {}) => ({ k: 'gloss', c: '#ffffff', h: 0.42, ...o });

const GOLD = ['#fff6cf', '#f2cf63', '#b9801c', '#ffe9a0', '#a56a12'];
const SILVER = ['#ffffff', '#c9d0d8', '#7d8794', '#f5f8fa', '#8a94a1'];
const ROSE = ['#fff0ea', '#f3b9a6', '#b56a5b', '#ffdccf', '#9c5449'];
const metal = (c) => lin(180, [0, c[0]], [0.3, c[1]], [0.52, c[2]], [0.62, c[3]], [1, c[4]]);

const D = (cat) => (id, name, text, font, weight, color, bg, layers, more = {}) => {
  const { ls = 0, lh = 1.25, align = 'center', italic, caps, ...fx } = more;
  return { id, name, cat, text, font, weight, fill: color, bg, ls, lh, align, ...(italic && { italic }), ...(caps && { caps }), fx: { layers, ...fx } };
};

export const TEXT_CATS = ['예능 자막', '네온', '입체 3D', '골드·메탈', '팝·귀여움', '레트로', '라벨·배지', '감성 손글씨', '세일·쇼핑', '특수 효과'];

// ── 1. 예능 자막 ────────────────────────────────────────────────────────────
const tv = D('예능 자막');
const TV = [
  tv('tv-basic', '예능 기본', '대박 사건', 'Black Han Sans', 400, '#ffffff', '#7fc4e8', [sh('#00000066', 0.05, 0.07, 0.03, { w: 0.08 }), stroke('#111111', 0.085), fill()]),
  tv('tv-yellow', '노랑 강조', '이게 된다고?', 'Black Han Sans', 400, '#ffe600', '#4a7c59', [stroke('#ffffff', 0.13), stroke('#111111', 0.085), fill()]),
  tv('tv-angry', '버럭 빨강', '버럭!!', 'Black Han Sans', 400, lin(180, '#ff5a3c', '#c20808'), '#ffd9a0', [stroke('#1a0000', 0.15), stroke('#ffffff', 0.07), fill()], { chars: { rot: [-6, 5, -4, 7], dy: [0.03, -0.05, 0.04, -0.03], sc: [1.08, 1, 1.12, 1.05] }, deco: [{ s: 'rays', x: 1, y: 0.1, dx: 0.12, z: 0.5, rot: 45, c: '#c20808', w: 0.08 }] }),
  tv('tv-mind', '속마음', '(사실은 떨려…)', 'Jua', 400, '#2f7fd6', '#fff3c9', [stroke('#2f7fd6', 0.13, { o: 0.25 }), stroke('#ffffff', 0.09), fill()]),
  tv('tv-news', '뉴스 속보', '속보입니다', 'Black Han Sans', 400, '#ffffff', '#25324a', [fill()], { box: [{ k: 'rect', c: lin(180, '#ff3b30', '#b3000c'), px: 0.4, py: 0.1, r: 0.04 }, { k: 'under', c: '#ffffff', w: 0.05, gap: 0.27, over: 0.1 }] }),
  tv('tv-scene', '상황 설명', '그로부터 2시간 뒤', 'Pretendard', 700, '#ffffff', '#8aa88f', [fill()], { box: { k: 'rect', c: '#000000a8', px: 0.55, py: 0.14, r: 0.12 }, ls: 0.01 }),
  tv('tv-crush', '심쿵', '심쿵 주의', 'Jua', 400, lin(180, '#ff8fc0', '#ff3d86'), '#d9ecff', [sh('#ff3d8655', 0, 0.08, 0.06, { w: 0.1 }), stroke('#ffffff', 0.11), fill()], { deco: [{ s: 'heart', x: 0, y: 0.05, dx: -0.1, z: 0.5, rot: -18, c: '#ff3d86', st: { c: '#ffffff', w: 0.06 } }, { s: 'heart', x: 1, y: 0.86, dx: 0.12, z: 0.36, rot: 16, c: '#ff8fc0', st: { c: '#ffffff', w: 0.05 } }] }),
  tv('tv-thumb', '썸네일 폭발', '조회수 폭발', 'Black Han Sans', 400, lin(180, [0, '#ffffff'], [0.45, '#fff27a'], [1, '#ffb300']), '#5b1fa8', [glow('#ff2d00', 0.14, 2, { w: 0.14 }), stroke('#d40000', 0.15), stroke('#000000', 0.09), fill()]),
  tv('tv-fact', '팩트 체크', '팩트 체크', 'Do Hyeon', 400, '#ffffff', '#e9f5ec', [fill()], { box: { k: 'rect', c: '#0aa65b', px: 0.62, py: 0.1, sk: 0.14, sh: { c: '#0000002e', x: 0.06, y: 0.07, b: 0 } }, deco: [{ s: 'check', x: 0.99, y: 0.1, dx: -0.12, z: 0.62, c: '#ffe600', st: { c: '#111111', w: 0.045 }, ratio: 1.25 }] }),
  tv('tv-duo', '레전드 투톤', '레전드 갱신', 'Black Han Sans', 400, '#ffffff', '#ce4b3a', [ext('#111111', 0.09, 0.1, { w: 0.08 }), stroke('#111111', 0.08), fill()], { chars: { colors: ['#ffffff', '#ffe600'] } }),
];

// ── 2. 네온 ─────────────────────────────────────────────────────────────────
const ne = D('네온');
const tube = (core, c, c2 = c) => [glow(c2, 0.32, 2, { o: 0.75 }), glow(c, 0.12, 2), stroke(c, 0.022), fill(core)];
const NEON = [
  ne('neon-pink', '핑크 네온', '밤산책', 'Jua', 400, '#fff0f8', '#17081c', tube('@', '#ff2fa0', '#d3107c')),
  ne('neon-blue', '블루 네온', 'midnight', 'Pacifico', 400, '#eaffff', '#040f24', tube('@', '#17b8ff', '#0a5cff')),
  ne('neon-line', '네온 튜브', '한잔해', 'Do Hyeon', 400, '#7dffb1', '#06170f', [glow('#19e673', 0.26, 2, { o: 0.7 }), stroke('@', 0.03, { cut: true, b: 0.05 }), stroke('@', 0.028, { cut: true }), stroke('#f2fff7', 0.012, { cut: true })], { ls: 0.05 }),
  ne('neon-duo', '듀얼 네온', 'PARTY', 'Righteous', 400, '#fdf2ff', '#120722', [glow('#22d3ff', 0.14, 2, { x: 0.05, y: 0.05 }), stroke('#22d3ff', 0.025, { x: 0.05, y: 0.05, cut: true }), glow('#ff3df2', 0.14, 2), stroke('#ff3df2', 0.02), fill()], { ls: 0.03 }),
  ne('neon-sign', '네온 간판', '영업중', 'Do Hyeon', 400, '#fff6ea', '#1c0d08', tube('@', '#ff6a1a', '#ff3300'), { box: [{ k: 'rect', c: 'none', s: { c: '#ff6a1a', w: 0.05 }, sh: { c: '#ff4a00', b: 0.16 }, px: 0.5, py: 0.16, r: 0.3 }, { k: 'rect', c: 'none', s: { c: '#ffe3cf', w: 0.02 }, px: 0.5, py: 0.16, r: 0.3 }], ls: 0.08 }),
  ne('neon-aurora', '오로라', '오로라의 밤', 'Gowun Batang', 700, lin(100, '#b6fff0', '#8fd0ff', '#d9b0ff'), '#071028', [{ k: 'sh', c: lin(100, '#19f0b8', '#2b8cff', '#b04dff'), b: 0.26, n: 2, o: 0.85 }, fill()], { ls: 0.02 }),
  ne('neon-moon', '달빛', '달빛 아래서', 'Song Myung', 400, '#fffdf0', '#1b2340', [glow('#ffe9a8', 0.3, 2, { o: 0.6 }), glow('#ffffff', 0.08, 1, { o: 0.7 }), fill()], { ls: 0.05, deco: [{ s: 'moon', x: 1, y: 0, dx: 0.05, dy: 0.08, z: 0.5, rot: -20, c: '#fff3c0', ratio: 0.82, back: true }] }),
  ne('neon-cyber', '사이버펑크', 'NIGHT CITY', 'Orbitron', 900, '#fff200', '#150020', [fill('#00f0ff', { x: -0.045, y: 0.02 }), fill('#ff003c', { x: 0.045, y: -0.02 }), glow('#fff200', 0.16, 1, { o: 0.6 }), fill()], { box: { k: 'frame', style: 'topbottom', c: '#ff003c', w: 0.035, px: 0.3, py: 0.12 }, ls: 0.02 }),
  ne('neon-firefly', '반딧불', '여름밤 숲', 'Hi Melody', 400, '#f7ffd0', '#10211a', [glow('#c8ff3d', 0.2, 2, { o: 0.8 }), fill()], { deco: [[0.02, 0.1, 0.12], [0.2, 0.95, 0.09], [0.55, 0.02, 0.1], [0.86, 0.92, 0.13], [1.02, 0.25, 0.08]].map(([x, y, z]) => ({ s: 'ellipse', x, y, z, c: '#eaff8f', sh: { c: '#c8ff3d', b: 0.12 } })) }),
  ne('neon-bulb', '전구 간판', 'SHOW', 'Alfa Slab One', 400, '#c9152b', '#2a0d10', [ext('#5a0710', 0.07, 0.08, { w: 0.05 }), stroke('#ffb52e', 0.055), fill(), stroke('#fff4c2', 0.024, { dash: [0, 0.12], b: 0.03, o: 0.9 }), stroke('#fffdf0', 0.02, { dash: [0, 0.12] })], { ls: 0.08 }),
];

// ── 3. 입체 3D ──────────────────────────────────────────────────────────────
const td = D('입체 3D');
const THREE_D = [
  td('3d-block', '빨강 블록', '입체 블록', 'Black Han Sans', 400, '#ff5a4a', '#ffe9d9', [sh('#8a1f1455', 0.2, 0.24, 0.06), ext('#d13426', 0.14, 0.16, { c2: '#8c1c12' }), fill(), inner('#ffffff', 0.018, 0.02, 0.006, { o: 0.75 })]),
  td('3d-iso', '아이소 블루', 'BLOCKS', 'Bungee', 400, '#7fd0ff', '#eef6ff', [ext('#1c6fd1', -0.16, 0.16, { c2: '#0b3e85' }), stroke('#0b3e85', 0.012), fill(lin(180, '#d6f1ff', '#66c2ff'))]),
  td('3d-toy', '장난감', '장난감 왕국', 'Bagel Fat One', 400, lin(180, '#ffe14d', '#ffb300'), '#5cc6f2', [sh('#0b3f5e55', 0.04, 0.17, 0.06, { w: 0.04 }), ext('#e0541b', 0, 0.12, { w: 0.045 }), stroke('#ff7a2e', 0.045), fill(), gloss({ e: 0.035, h: 0.36, o: 0.9 })]),
  td('3d-cake', '생크림 케이크', '달콤한 하루', 'Jua', 400, '#fff6ee', '#f9c9d3', [sh('#a34a5c44', 0, 0.2, 0.06, { w: 0.05 }), ext('#8a4a35', 0, 0.16, { w: 0.05, c2: '#6b3424' }), ext('#ffb7c5', 0, 0.07, { w: 0.055 }), stroke('#fff6ee', 0.055), fill('#ff6f91')]),
  td('3d-long', '롱 섀도', '긴 그림자', 'Pretendard', 900, '#ffffff', '#27ae8f', [ext('#0b5c4a', 1.1, 1.1, { o: 0.55 }), fill()]),
  td('3d-layers', '겹겹이', '겹겹이', 'Black Han Sans', 400, '#ffffff', '#24204d', [fill('#7a4dff', { x: 0.2, y: 0.2 }), fill('#22c1ff', { x: 0.15, y: 0.15 }), fill('#2ee6a6', { x: 0.1, y: 0.1 }), fill('#ffd23d', { x: 0.05, y: 0.05 }), fill()]),
  td('3d-balloon', '풍선', '풍선 파티', 'Bagel Fat One', 400, '#ff4f8b', '#e4f4ff', [sh('#a0134a55', 0.03, 0.14, 0.08), fill(), inner('#a30f4c', -0.05, -0.07, 0.06, { o: 0.75 }), inner('#ffc4da', 0.035, 0.045, 0.035, { o: 0.95 }), gloss({ e: 0.075, h: 0.3, curve: 0.02, o: 0.75, c2: '#ffffff00' })]),
  td('3d-hero', '히어로 타이틀', '슈퍼 파워', 'Black Han Sans', 400, lin(180, '#fff04a', '#ff9d00'), '#2f6fdd', [ext('#8f0d14', 0.05, 0.17, { w: 0.075, c2: '#4a0508' }), stroke('#d81920', 0.075), stroke('#ffffff', 0.03), fill()], { post: [{ t: 'warp', k: 'arch', a: 0.55 }] }),
  td('3d-press', '음각', '꾹 눌러 새긴', 'Pretendard', 800, '#c4ccd6', '#d3dae3', [fill('#ffffff', { x: 0.018, y: 0.022 }), fill(), inner('#3d4a5c', 0.02, 0.03, 0.02, { o: 0.75 })]),
  td('3d-cinema', '영화 타이틀', '블록버스터', 'Do Hyeon', 400, lin(180, '#fdfdfd', '#9fb4c9', '#51677f', '#dfe9f2'), '#0b1420', [glow('#3f8fe0', 0.3, 1, { o: 0.6 }), ext('#16283d', 0, 0.13, { c2: '#050a11', w: 0.02 }), stroke('#dbe8f4', 0.012), fill()], { post: [{ t: 'warp', k: 'pinch', a: 0.45 }], ls: 0.03 }),
];

// ── 4. 골드·메탈 ────────────────────────────────────────────────────────────
const lx = D('골드·메탈');
const LUXE = [
  lx('gold-classic', '골드 클래식', '골드 에디션', 'Nanum Myeongjo', 800, metal(GOLD), '#1a1512', [sh('#000000', 0.03, 0.05, 0.03, { o: 0.7 }), stroke('#5a3708', 0.014), fill(), inner('#fffbe6', 0.008, 0.012, 0.004, { o: 0.8 })]),
  lx('gold-rose', '로즈골드', 'Rosé Moment', 'Playfair Display', 900, metal(ROSE), '#2b1d1f', [sh('#000000', 0.02, 0.04, 0.04, { o: 0.55 }), fill(), inner('#fff6f2', 0.008, 0.01, 0.004, { o: 0.8 })], { italic: true }),
  lx('metal-chrome', '실버 크롬', 'CHROME', 'Anton', 400, lin(180, [0, '#eef6ff'], [0.42, '#8fb2d6'], [0.5, '#1d2b3d'], [0.56, '#6d7f93'], [1, '#f4f8fc']), '#3a4657', [sh('#000000', 0.03, 0.06, 0.04, { o: 0.6 }), stroke('#f4f8fc', 0.03), stroke('#26323f', 0.012), fill()], { ls: 0.04 }),
  lx('metal-bronze', '브론즈', '명예의 전당', 'Song Myung', 400, metal(['#ffe2bf', '#d18f4f', '#7a4417', '#f0b87c', '#5f3210']), '#efe6d8', [sh('#4a2a10', 0.03, 0.05, 0.03, { o: 0.45 }), stroke('#4f2a0c', 0.016), fill()]),
  lx('gold-foil', '금박', '새해 복 많이', 'Yeon Sung', 400, tex('foil', '#e2ab3c', null, 0.8), '#7a1420', [sh('#2e0408', 0.02, 0.035, 0.02, { o: 0.8 }), fill(), inner('#fff7d6', 0.008, 0.01, 0.003, { o: 0.7 })]),
  lx('lux-crystal', '크리스털', 'Crystal', 'Abril Fatface', 400, lin(160, '#f6fdff', '#a5dcf5', '#e9f9ff', '#79bfe6'), '#12304a', [glow('#9fe3ff', 0.16, 1, { o: 0.7 }), stroke('#ffffff', 0.014), fill('@', { o: 0.86 }), inner('#ffffff', 0.03, 0.03, 0.012), inner('#2f7fb0', -0.03, -0.035, 0.02, { o: 0.7 }), gloss({ h: 0.4, o: 0.5, e: 0.02 })], { deco: [{ s: 'sparkle', x: 0.98, y: 0.16, z: 0.5, c: '#ffffff' }, { s: 'sparkle', x: 0.03, y: 0.8, z: 0.28, c: '#d8f4ff' }] }),
  lx('gold-black', '블랙 골드', 'PREMIUM', 'Cinzel', 900, '#101010', '#f3ead6', [stroke(metal(GOLD), 0.045), stroke('#6b430d', 0.006), fill(), inner('#8a6a2a', 0.012, 0.014, 0.01, { o: 0.8 })], { ls: 0.06 }),
  lx('lux-holo', '홀로그램', 'HOLOGRAM', 'Archivo Black', 400, tex('holo', null, null, 1), '#22222c', [glow('#b8a6ff', 0.12, 1, { o: 0.6 }), fill(), inner('#ffffff', 0.012, 0.014, 0.004)], { ls: 0.01 }),
  lx('lux-vip', 'VIP 초대', '초대합니다', 'Gowun Batang', 700, '#f3d58e', '#4a0f1d', [fill()], { box: { k: 'frame', style: 'double', c: '#d9b061', w: 0.04, w2: 0.015, gap: 0.09, px: 0.6, py: 0.26 }, deco: [{ s: 'crown', x: 0.5, y: 0, dy: -0.02, z: 0.52, c: '#e7c377', st: { c: '#4a0f1d', w: 0.05 } }], ls: 0.08 }),
  lx('lux-minimal', '모던 라인', 'MAISON', 'Cinzel', 400, '#2a2622', '#efe9e1', [fill()], { box: { k: 'frame', style: 'topbottom', c: '#a88b5e', w: 0.02, px: 0.35, py: 0.16 }, ls: 0.24 }),
];

// ── 5. 팝·귀여움 ────────────────────────────────────────────────────────────
const cu = D('팝·귀여움');
const CUTE = [
  cu('pop-jelly', '젤리', '말랑 젤리', 'Bagel Fat One', 400, lin(180, '#9cf06b', '#3cc43b'), '#fff8d6', [sh('#1f7a2b55', 0, 0.1, 0.05), stroke('#2b9b34', 0.03), fill(), inner('#0f7a24', -0.03, -0.05, 0.04, { o: 0.55 }), gloss({ e: 0.05, h: 0.36, o: 0.85 })]),
  cu('pop-cotton', '솜사탕', '솜사탕 구름', 'Jua', 400, lin(90, '#ff9ed2', '#b9a4ff', '#8fd6ff'), '#fff4fa', [sh('#c79bff55', 0, 0.09, 0.07, { w: 0.08 }), stroke('#ffffff', 0.1), stroke('#f3c9ff', 0.02), fill()]),
  cu('pop-crayon', '알록달록', '신나는 하루', 'Jua', 400, '#ff6b6b', '#fffbe8', [sh('#00000022', 0.02, 0.06, 0.03, { w: 0.08 }), stroke('#ffffff', 0.09), fill()], { chars: { colors: ['#ff5d5d', '#ff9f1c', '#2ec4b6', '#3a86ff', '#b15dff'], rot: [-7, 5, -4, 8, -5], dy: [0, -0.06, 0.04, -0.03, 0.05] }, ls: 0.04 }),
  cu('pop-tiles', '글자 블록', '어린이날', 'Do Hyeon', 400, '#ffffff', '#dff3e4', [fill()], { box: { k: 'cells', z: 1.2, r: 0.2, colors: ['#ff6b6b', '#ffb703', '#2ec4b6', '#5a7dff', '#c77dff'], sh: { c: '#00000030', y: 0.07, b: 0.02 }, px: 0.24, py: 0.12 }, chars: { rot: [-4, 3, -3, 4] }, ls: 0.46 }),
  cu('pop-sticker', '스티커', '참 잘했어요', 'Jua', 400, '#ff7a00', '#bfe3f2', [sh('#0b2f4055', 0.03, 0.08, 0.05, { w: 0.15 }), stroke('#ffffff', 0.15), stroke('#7a2d00', 0.03), fill()]),
  cu('pop-cloud', '몽글 구름', '몽글몽글', 'Jua', 400, '#f6fbff', '#7cc3f2', [sh('#1f6fa366', 0, 0.12, 0.06, { w: 0.08 }), stroke('#ffffff', 0.1), stroke('#9fd2f3', 0.022), fill(), inner('#8cc6ee', -0.015, -0.04, 0.03)]),
  cu('pop-berry', '딸기우유', '딸기우유', 'Bagel Fat One', 400, pat('dots', '#ffffff', '#ff5c7c', 0.55), '#ffe3ea', [ext('#d43a5a', 0, 0.06, { w: 0.05 }), stroke('#ffffff', 0.05), fill()], { deco: [{ s: 'leaf', x: 0.04, y: 0.06, dx: 0.02, z: 0.42, rot: -10, c: '#4fbf5b' }] }),
  cu('pop-bounce', '통통 튀는', '퐁당퐁당', 'Gaegu', 700, '#00a3c4', '#e6fbff', [stroke('#ffffff', 0.08), fill()], { chars: { wave: [0.16, 1.6], rot: [-6, 6], colors: ['#00a3c4', '#0077b6'] }, box: { k: 'under', style: 'wave', c: '#7fdcec', w: 0.06, gap: 0.42 } }),
  cu('pop-cookie', '초코 쿠키', '초코 쿠키', 'Bagel Fat One', 400, pat('confetti', '#5b2e12', '#d9974f', 0.9), '#fff1dc', [sh('#5b2e1255', 0.02, 0.1, 0.04), ext('#a3642a', 0, 0.06), fill(), inner('#7d4517', -0.02, -0.03, 0.03, { o: 0.7 }), inner('#ffdca8', 0.015, 0.02, 0.01, { o: 0.8 })]),
  cu('pop-rainbow', '무지개', '무지개다리', 'Black Han Sans', 400, lin(180, [0.05, '#ff4d4d'], [0.24, '#ff9f1c'], [0.42, '#ffe14d'], [0.6, '#2ecc71'], [0.78, '#3a86ff'], [0.95, '#9b5de5']), '#eaf7ff', [sh('#2b3a6733', 0.02, 0.07, 0.03, { w: 0.08 }), stroke('#ffffff', 0.075), fill()]),
];

// ── 6. 레트로 ───────────────────────────────────────────────────────────────
const re = D('레트로');
const RETRO = [
  re('retro-sunset', '80 선셋', 'RETRO 84', 'Righteous', 400, lin(180, [0, '#ffe66d'], [0.44, '#ff8c42'], [0.45, '#d6266e'], [0.62, '#d6266e'], [0.63, '#7b1fa2'], [1, '#3a0ca3']), '#160a2e', [glow('#ff2f92', 0.2, 1, { o: 0.7 }), ext('#00d9ff', 0.03, 0.045, { w: 0.012 }), stroke('#fff0fb', 0.018), fill()]),
  re('retro-dabang', '옛날 다방', '청춘 다방', 'Gugi', 400, '#c8321f', '#f6e7c1', [ext('#1f3b57', 0.055, 0.06, { w: 0.035 }), stroke('#fff6df', 0.04), fill()], { ls: 0.03 }),
  re('retro-stamp', '빈티지 도장', '검수 완료', 'Black Han Sans', 400, '#c2261c', '#f4efe4', [fill()], { box: [{ k: 'rect', c: 'none', s: { c: '#c2261c', w: 0.075 }, px: 0.42, py: 0.16, r: 0.1 }, { k: 'rect', c: 'none', s: { c: '#c2261c', w: 0.022 }, px: 0.42, py: 0.16, r: 0.06, out: -0.1 }], post: [{ t: 'wear', all: true, z: 2.6, o: 0.92 }] }),
  re('retro-poster', '흘러간 영화', '맨발의 청춘', 'Yeon Sung', 400, '#ffe08a', '#2c5f6e', [ext('#a8281e', 0.06, 0.07, { w: 0.02 }), stroke('#a8281e', 0.025), fill()], { post: [{ t: 'warp', k: 'arch', a: 0.42 }] }),
  re('retro-pixel', '픽셀 게임', 'GAME OVER', 'Press Start 2P', 400, '#ffe600', '#101035', [ext('#d6006c', 0.1, 0.1), stroke('#101035', 0.02, { j: 'miter' }), fill()], { lh: 1.4 }),
  re('retro-type', '타자기', '그날의 기록', 'Nanum Myeongjo', 800, '#2b2622', '#e9e0cc', [fill()], { post: [{ t: 'wear', z: 1.1, o: 0.7 }], box: { k: 'under', c: '#2b2622', w: 0.025, dash: [0.12, 0.08], gap: 0.3, over: 0.1 }, ls: 0.12 }),
  re('retro-groovy', '그루비', 'groovy', 'Shrikhand', 400, '#fff3d1', '#6b2d1a', [stroke('#7fb685', 0.2), stroke('#f4c95d', 0.15), stroke('#ee7b30', 0.1), stroke('#b5271d', 0.05), fill()]),
  re('retro-riso', '리소 인쇄', '리소 프린트', 'Black Han Sans', 400, '#ff4e50', '#f7f3e8', [fill('#ff4e50', { m: 'multiply', x: -0.035, y: -0.02, o: 0.92 }), fill('#0c8ec4', { m: 'multiply', x: 0.035, y: 0.025, o: 0.85, plain: true })], { post: [{ t: 'wear', z: 0.9, o: 0.5 }] }),
  re('retro-paper', '신문 호외', '호외요 호외', 'Noto Serif KR', 900, '#1a1a1a', '#e6e1d3', [fill()], { box: { k: 'frame', style: 'topbottom', c: '#1a1a1a', w: 0.06, thin: 0.018, gap: 0.09, px: 0.2, py: 0.2 }, ls: -0.02 }),
  re('retro-diner', '다이너 간판', 'Diner', 'Lobster', 400, '#ffffff', '#1fa6a0', [ext('#8f1322', 0.07, 0.09, { w: 0.05 }), stroke('#e63946', 0.05), fill()], { box: { k: 'under', style: 'swoosh', c: '#ffffff', w: 0.05, gap: 0.3 } }),
];

// ── 7. 라벨·배지 ────────────────────────────────────────────────────────────
const la = D('라벨·배지');
const LABEL = [
  la('label-marker', '형광펜', '밑줄 쫙!', 'Pretendard', 800, '#1c1c1e', '#ffffff', [fill()], { box: { k: 'marker', c: '#fff04d' } }),
  la('label-tape', '마스킹 테이프', '오늘 할 일', 'Gaegu', 700, '#3b3a36', '#fbf7ef', [fill()], { box: { k: 'tape', c: pat('diag', '#ffffff66', '#ffc9b5e6', 0.6), px: 0.55, py: 0.06, rot: -2, sh: { c: '#00000022', y: 0.03, b: 0.03 } } }),
  la('label-ribbon', '리본 배너', '축하합니다', 'Do Hyeon', 400, '#ffffff', '#fdf1e6', [sh('#00000040', 0, 0.03, 0.01), fill()], { box: { k: 'shape', shape: 'ribbon', c: '#e23e57', px: 1.15, py: 0.22, y: 0.13, out: 0.02 }, ls: 0.04 }),
  la('label-pill', '알약 라벨', 'NEW 신메뉴', 'Pretendard', 800, '#ffffff', '#eef1f6', [fill()], { box: { k: 'rect', c: '#1f6feb', px: 0.6, py: 0.1, r: 9 } }),
  la('label-slash', '사선 라벨', '한정 수량', 'Black Han Sans', 400, '#ffe600', '#e8e8e8', [fill()], { box: [{ k: 'rect', c: '#ff3d2e', px: 0.5, py: 0.06, sk: 0.16, x: 0.09, y: 0.09 }, { k: 'rect', c: '#121212', px: 0.5, py: 0.06, sk: 0.16 }] }),
  la('label-note', '포스트잇', '잊지 말기', 'Nanum Pen Script', 400, '#3a3320', '#e7ecef', [fill()], { box: { k: 'rect', c: lin(180, '#fff3a1', '#ffe45e'), px: 0.55, py: 0.5, rot: -3, sh: { c: '#00000040', x: 0.02, y: 0.08, b: 0.07 } }, deco: [{ s: 'ellipse', x: 0.5, y: 0.08, z: 0.2, c: '#e23e57', sh: { c: '#00000055', y: 0.04, b: 0.03 } }] }),
  la('label-ticket', '입장권', '입장권 1매', 'Black Han Sans', 400, '#5a2d0c', '#2f4858', [fill()], { box: [{ k: 'shape', shape: 'ticket', c: '#f6c667', px: 0.75, py: 0.36, sh: { c: '#00000044', y: 0.05, b: 0.04 } }, { k: 'rect', c: 'none', s: { c: '#a86a1f', w: 0.025, dash: [0.08, 0.07] }, r: 0.06, out: -0.16 }] }),
  la('label-brush', '붓 배경', '맛집 탐방', 'Nanum Brush Script', 400, '#ffffff', '#f5efe6', [fill()], { box: { k: 'brush', c: '#1d1b19', px: 0.7, py: 0.14, seed: 4 }, lh: 1.15 }),
  la('label-crop', '크롭 프레임', '오늘의 발견', 'Pretendard', 700, '#16181d', '#f2f2f0', [fill()], { box: { k: 'frame', style: 'crop', c: '#ff5a3c', w: 0.075, len: 0.62, px: 0.42, py: 0.24 } }),
  la('label-story', '스토리 자막', '오늘의 기분은\n아주 맑음', 'Pretendard', 700, '#16181d', '#8fb7a5', [fill()], { box: { k: 'line', c: '#ffffff', r: 0.18, lx: 0.32, ly: -0.02, px: 0.32, py: 0.02 }, lh: 1.42 }),
];

// ── 8. 감성 손글씨 ──────────────────────────────────────────────────────────
const em = D('감성 손글씨');
const MOOD = [
  em('mood-brush', '붓글씨', '봄이 온다', 'Nanum Brush Script', 400, '#1b1b1b', '#f7f3ea', [fill()], { deco: [{ s: 'rect', x: 1, y: 0.82, dx: 0.12, z: 0.26, p: { r: 0.3 }, c: '#c8321f' }, { s: 'char', t: '봄', font: 'Nanum Myeongjo', x: 1, y: 0.82, dx: 0.12, z: 0.17, c: '#fff6ec' }], lh: 1.1 }),
  em('mood-letter', '손편지', '보고 싶은 너에게', 'Nanum Pen Script', 400, '#2f4a78', '#fffdf6', [fill()], { box: { k: 'under', c: '#9fb4d6', w: 0.022, gap: 0.2, over: 0.2 }, lh: 1.2 }),
  em('mood-goldink', '금빛 캘리', '꽃길만 걷자', 'East Sea Dokdo', 400, lin(100, '#ffe9ad', '#d29a35', '#fff0c2', '#b67d22'), '#23302c', [sh('#000000', 0.02, 0.04, 0.03, { o: 0.5 }), fill()], { lh: 1.05 }),
  em('mood-water', '수채화', '물빛 하루', 'Hahmlet', 800, tex('watercolor', '#3f8fd9', '#e67fae', 0.9), '#fbfbf8', [sh(lin(90, '#6db1ee', '#f1a6c8'), 0, 0, 0.09, { o: 0.45 }), fill(), inner('#2c5f9e', 0, 0, 0.02, { o: 0.45 })]),
  em('mood-chalk', '칠판 분필', '수업 시작!', 'Gaegu', 700, tex('chalk', '#ffffff', null, 0.5), '#2f4a3c', [fill()], { box: { k: 'under', style: 'scribble', c: '#ffd9a0', w: 0.03, gap: 0.3 } }),
  em('mood-crayon', '크레용', '내 그림일기', 'Gamja Flower', 400, '#3f7ddb', '#fffaf0', [fill(tex('crayon', '#3f7ddb', null, 0.45)), stroke(tex('crayon', '#3f7ddb', null, 0.45), 0.016)], { deco: [{ s: 'sun', x: 1, y: 0.05, dx: 0.06, z: 0.55, c: tex('crayon', '#ff9f1c', null, 0.45) }], lh: 1.2 }),
  em('mood-poem', '시집', '어느 가을날', 'Gowun Batang', 400, '#4b3b32', '#f1e7da', [fill()], { box: { k: 'frame', style: 'sides', c: '#a78468', w: 0.022, len: 0.85, px: 1.2, py: 0.05 }, ls: 0.16 }),
  em('mood-circle', '동그라미 메모', '꼭 기억해', 'Hi Melody', 400, '#24303f', '#fffef9', [fill()], { box: { k: 'circle', c: '#f25f4c', w: 0.04, px: 0.5, py: 0.16 } }),
  em('mood-leaf', '초록 식물', '초록이 좋아', 'Poor Story', 400, '#3f7d4e', '#f3f8ef', [stroke('#ffffff', 0.05), fill()], { deco: [{ s: 'leaf', x: 0, y: 0.1, dx: -0.12, z: 0.42, rot: -70, c: '#6fbf73' }, { s: 'leaf', x: 1, y: 0.9, dx: 0.1, z: 0.36, rot: 120, c: '#9ad19a' }] }),
  em('mood-script', '영문 필기체', 'With Love', 'Great Vibes', 400, '#b14a63', '#fff1f3', [fill()], { deco: [{ s: 'heart', x: 1, y: 0.18, dx: 0.12, z: 0.26, rot: 14, c: '#e58a9d' }], lh: 1.3 }),
];

// ── 9. 세일·쇼핑 ────────────────────────────────────────────────────────────
const sa = D('세일·쇼핑');
const SALE = [
  sa('sale-big', '빅 세일', 'BIG SALE', 'Archivo Black', 400, '#ffffff', '#ffd400', [ext('#7a0010', 0.05, 0.1, { w: 0.07 }), stroke('#e3001b', 0.07), fill()], { post: [{ t: 'warp', k: 'bulge', a: 0.7 }] }),
  sa('sale-burst', '반값 폭탄', '50%\nOFF', 'Anton', 400, '#ffffff', '#fff4d6', [sh('#8f000d66', 0.03, 0.04, 0), fill()], { box: { k: 'shape', shape: 'burst', p: { n: 18, k: 0.84 }, sq: true, c: '#ff2d2d', px: 0.72, py: 0.5, sh: { c: '#00000033', y: 0.05, b: 0.04 } }, lh: 1.12, deco: [] }),
  sa('sale-today', '오늘만 특가', '오늘만 특가', 'Black Han Sans', 400, '#111111', '#2d2a7a', [stroke('#ffffff', 0.045), fill()], { box: { k: 'rect', c: '#ffe600', px: 0.45, py: 0.08, sk: 0.12, s: { c: '#111111', w: 0.05 } }, chars: { colors: ['#e3001b', '#e3001b', '#e3001b', '#111111', '#111111'] } }),
  sa('sale-new', '신상 입고', '신상 입고', 'Jua', 400, '#ffffff', '#f5fbf9', [fill()], { box: { k: 'rect', c: lin(90, '#12c2a9', '#1fd18f'), px: 0.65, py: 0.12, r: 9, sh: { c: '#12c2a955', y: 0.08, b: 0.07 } }, deco: [{ s: 'sparkle', x: 0.97, y: 0.06, z: 0.5, c: '#ffd23f', st: { c: '#ffffff', w: 0.03 } }, { s: 'sparkle', x: 0.04, y: 0.95, z: 0.32, c: '#ffd23f', st: { c: '#ffffff', w: 0.03 } }] }),
  sa('sale-oneplus', '1+1 행사', '1+1', 'Bagel Fat One', 400, '#ffee32', '#e8f6ff', [stroke('#7a0012', 0.06), fill()], { box: { k: 'shape', shape: 'seal', p: { n: 14 }, sq: true, c: '#e5383b', px: 0.6, py: 0.72, s: { c: '#ffffff', w: 0.05 }, sh: { c: '#00000040', y: 0.06, b: 0.05 } }, chars: { colors: ['#ffffff', '#ffee32', '#ffffff'] } }),
  sa('sale-black', '블랙 프라이데이', 'BLACK\nFRIDAY', 'Anton', 400, '#ffffff', '#0d0d0f', [fill()], { box: [{ k: 'rect', c: 'none', s: { c: '#ffe600', w: 0.06 }, px: 0.4, py: 0.18 }], chars: { colors: ['#ffffff', '#ffffff', '#ffffff', '#ffffff', '#ffffff', '#ffe600', '#ffe600', '#ffe600', '#ffe600', '#ffe600', '#ffe600'] }, lh: 1.16, ls: 0.03 }),
  sa('sale-coupon', '할인 쿠폰', '5,000원 할인', 'Pretendard', 900, '#ffffff', '#fff0ea', [fill()], { box: [{ k: 'shape', shape: 'coupon', c: lin(90, '#ff6a3d', '#ff2e63'), px: 0.85, py: 0.42, sh: { c: '#ff2e6344', y: 0.08, b: 0.07 } }, { k: 'rect', c: 'none', s: { c: '#ffffffaa', w: 0.02, dash: [0.07, 0.06] }, out: -0.2, r: 0.05 }] }),
  sa('sale-ship', '무료 배송', '무료 배송', 'Do Hyeon', 400, '#ffffff', '#eaf3ff', [fill()], { box: { k: 'shape', shape: 'homeplate', p: { k: 0.16 }, c: '#0b63f6', px: 0.95, py: 0.12, il: 0.58 }, italic: true, deco: [0.24, 0.5, 0.76].map((y, i) => ({ s: 'rect', x: 0, y, dx: [0.27, 0.2, 0.27][i], z: [0.42, 0.52, 0.42][i], ratio: 6, p: { r: 1 }, c: '#7db0ff' })) }),
  sa('sale-tag', '가격표', '₩9,900', 'Pretendard', 900, '#ffffff', '#f4f1ec', [fill()], { box: { k: 'shape', shape: 'tag', c: '#1f9d55', px: 0.5, py: 0.24, il: -0.95, sh: { c: '#00000033', x: 0.03, y: 0.06, b: 0.04 } } }),
  sa('sale-last', '마감 임박', '마감 임박', 'Black Han Sans', 400, '#111111', '#fafafa', [fill()], { box: [{ k: 'rect', c: pat('diag', '#111111', '#ffd400', 0.9), px: 0.62, py: 0.32 }, { k: 'rect', c: '#ffd400', px: 0.62, py: 0.32, out: -0.17 }] }),
];

// ── 10. 특수 효과 ───────────────────────────────────────────────────────────
const sp = D('특수 효과');
const SPECIAL = [
  sp('fx-glitch', '글리치', 'ERROR 404', 'Archivo Black', 400, '#ffffff', '#0c0c14', [fill('#00eaff', { x: -0.05, y: 0.01, m: 'screen' }), fill('#ff0055', { x: 0.05, y: -0.01, m: 'screen' }), fill()], { post: [{ t: 'slices', list: [[0.3, 0], [0.06, 0.07], [0.12, -0.015], [0.05, -0.1], [0.1, 0.02], [0.05, 0.06], [0.32, 0]] }] }),
  sp('fx-fire', '불꽃', '불타오르네', 'Black Han Sans', 400, tex('fire', '#ff5a00', '#ffe45c', 0.5), '#140504', [glow('#ff2a00', 0.3, 2, { o: 0.75, y: -0.06 }), glow('#ffb300', 0.1, 1, { y: -0.03 }), stroke('#6b1200', 0.02), fill(), inner('#fff7c2', 0, -0.03, 0.02, { o: 0.65 })]),
  sp('fx-ice', '얼음', '꽁꽁 겨울왕국', 'Black Han Sans', 400, tex('ice', '#6fcdf5', '#ffffff', 0.45), '#1c4e80', [glow('#bdeaff', 0.16, 1, { o: 0.7 }), stroke('#f2fbff', 0.035), stroke('#2f8dc6', 0.014), fill(), inner('#1f7fbd', -0.02, -0.04, 0.03, { o: 0.6 }), inner('#ffffff', 0.02, 0.025, 0.006)]),
  sp('fx-galaxy', '은하수', '우주 여행', 'Black Han Sans', 400, tex('galaxy', '#6b35b8', '#ff8fd0', 0.6), '#dcd7f5', [glow('#8a5cff', 0.12, 1, { o: 0.55 }), stroke('#ffffff', 0.045), fill()], { deco: [{ s: 'sparkle', x: 1, y: 0.1, dx: 0.05, z: 0.46, c: '#8a5cff' }, { s: 'sparkle', x: 0, y: 0.9, dx: -0.06, z: 0.3, c: '#ff8fd0' }] }),
  sp('fx-lava', '용암', '활화산', 'Black Han Sans', 400, tex('lava', '#ff6a10', '#ffe066', 0.4), '#2a1512', [glow('#ff3d00', 0.18, 2, { o: 0.65 }), stroke('#ff7a1f', 0.055), stroke('#1a0a06', 0.035), fill(), inner('#ffcf6b', 0.012, 0.014, 0.005, { o: 0.75 })]),
  sp('fx-stone', '돌 조각', '고대 유적', 'Gasoek One', 400, tex('crack', '#cbb68f', '#4b3a26', 0.55), '#7f8f76', [ext('#5d4a30', 0.05, 0.08, { c2: '#33281a' }), fill(), inner('#fff2d1', 0.018, 0.02, 0.006, { o: 0.9 }), inner('#4b3a26', -0.02, -0.022, 0.012, { o: 0.75 })]),
  sp('fx-wood', '나무 간판', '숲속 캠핑', 'Do Hyeon', 400, '#fff1d6', '#a9c29a', [fill('#3b2110', { x: -0.012, y: -0.016 }), fill(), inner('#8a5a2b', 0.02, 0.028, 0.016, { o: 0.75 })], { box: { k: 'rect', c: tex('wood', '#a8703c', '#6b4220', 0.9), px: 0.55, py: 0.22, r: 0.14, s: { c: '#4a2a12', w: 0.045 }, sh: { c: '#00000055', x: 0.02, y: 0.07, b: 0.04 } } }),
  sp('fx-slime', '슬라임', '슬라임 공격', 'Bagel Fat One', 400, tex('slime', '#7ddb2f', '#eaffb0', 0.42), '#2b1840', [glow('#7ddb2f', 0.16, 1, { o: 0.5 }), stroke('#17330a', 0.045), fill(), inner('#245c0d', -0.02, -0.045, 0.03, { o: 0.7 }), gloss({ e: 0.05, h: 0.28, o: 0.7, c2: '#ffffff00' })]),
  sp('fx-mirror', '물에 비친', '물에 비친 달', 'Gowun Batang', 700, lin(180, '#ffffff', '#b8d8f5'), '#123049', [glow('#7fc4ff', 0.12, 1, { o: 0.5 }), fill()], { post: [{ t: 'reflect', o: 0.5, gap: 0.02 }], ls: 0.04 }),
  sp('fx-horror', '공포', '뒤돌아보지 마', 'East Sea Dokdo', 400, lin(180, '#ff2a2a', '#7a0000'), '#0b0708', [glow('#a80000', 0.2, 2, { o: 0.7 }), sh('#000000', 0.04, 0.06, 0.01), fill(), inner('#ff9a8a', 0.008, 0.01, 0.004, { o: 0.45 })], { post: [{ t: 'wear', z: 1.5, o: 0.6 }], lh: 1.05 }),
];

export const TEXT_DESIGNS = [...TV, ...NEON, ...THREE_D, ...LUXE, ...CUTE, ...RETRO, ...LABEL, ...MOOD, ...SALE, ...SPECIAL];
export const designById = (id) => TEXT_DESIGNS.find((d) => d.id === id);

/** 디자인을 글자 요소에 입힐 때 바뀌는 속성만 골라 낸다 */
export function designProps(d) {
  return { font: d.font, weight: d.weight, italic: !!d.italic, fill: d.fill, ls: d.ls, lh: d.lh, align: d.align, caps: !!d.caps, underline: false, strike: false, spans: [], fx: { design: d.id, ...structuredClone(d.fx) } };
}
export { conic };
