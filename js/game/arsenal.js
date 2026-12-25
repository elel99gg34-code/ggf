// Every weapon: how it hurts, how it feels, how it is held.
// spread in radians [hip, ads, per-shot bloom, moving], kick [up, side, view punch], fall [start m, end m, min mult]
const g = o => ({ kind: 'gun', slot: 0, head: 1.6, limb: .82, pellets: 1, auto: 0, zoom: 1.25, adsT: .19, move: .95, draw: .42, fall: [20, 55, .62], fp: [.098, -.142, -.265], ez: .20, hold: 'rifle', tracer: 1, ...o });
export const ARMS = {
  // ---- 주무기
  haetae: g({ n: '해태', cls: '돌격소총', d: '흔들리지 않는 기본기. 어느 거리든 답이 나온다.', dmg: 24, rpm: 640, auto: 1, mag: 30, rl: 2.05, rlt: 1.65, spread: [.026, .0026, .0030, .020], kick: [.0125, .0050, 1], zoom: 1.4, snd: 'ar', act: 'bolt', bz: .062, st: [6, 7, 7, 6] }),
  beolsae: g({ n: '벌새', cls: '기관단총', d: '붙으면 이긴다. 떨어지면 진다.', dmg: 17, head: 1.45, rpm: 960, auto: 1, mag: 34, rl: 1.75, rlt: 1.4, spread: [.030, .009, .0022, .010], kick: [.0078, .0062, .7], zoom: 1.2, adsT: .14, move: 1.03, fall: [11, 32, .5], fp: [.092, -.138, -.235], ez: .19, snd: 'smg', act: 'bolt', bz: .045, st: [5, 9, 4, 8] }),
  cheondung: g({ n: '천둥', cls: '산탄총', d: '한 발이면 된다. 대신 한 발뿐이라고 생각해라.', dmg: 9.5, pellets: 12, head: 1.25, limb: .9, rpm: 72, mag: 6, shell: .46, spread: [.052, .040, 0, .008], kick: [.052, .012, 3.2], zoom: 1.12, move: .97, fall: [8, 22, .22], fp: [.098, -.150, -.26], ez: .24, snd: 'shotgun', act: 'pump', st: [10, 5, 2, 4] }),
  baegya: g({ n: '백야', cls: '저격총', d: '숨 참고, 당기고, 끝.', dmg: 92, head: 2.2, limb: .8, rpm: 48, mag: 5, rl: 2.6, rlt: 2.2, spread: [.075, .0003, 0, .05], kick: [.050, .012, 3], zoom: 4.2, scope: 1, adsT: .30, move: .88, draw: .55, fall: [80, 120, .9], fp: [.100, -.150, -.255], ez: .13, snd: 'sniper', act: 'boltgun', st: [10, 3, 10, 2] }),
  gakgung: g({ n: '각궁', cls: '활', kind: 'bow', d: '당긴 만큼 아프다. 소리 없이.', dmg: 98, min: 34, head: 1.75, rpm: 92, mag: 1, charge: .62, spread: [.012, .0015, 0, .01], kick: [.008, .003, .6], zoom: 1.45, move: 1.0, fall: [90, 120, 1], speed: 74, fp: [-.10, -.10, -.52], hold: 'bow', snd: 'bow', st: [9, 4, 8, 7] }),
  // ---- 보조무기
  songgot: g({ n: '송곳', cls: '권총', slot: 1, d: '빠르게 꺼내서 빠르게 끝내는 놈.', dmg: 27, rpm: 400, mag: 13, rl: 1.45, rlt: 1.15, spread: [.018, .0040, .0050, .010], kick: [.018, .005, 1], zoom: 1.2, adsT: .12, move: 1.04, draw: .26, fall: [14, 38, .5], fp: [.075, -.118, -.36], ez: .34, hold: 'pistol', snd: 'pistol', act: 'slide', bz: .028, st: [5, 6, 5, 9] }),
  yukhyeolpo: g({ n: '육혈포', cls: '리볼버', slot: 1, d: '여섯 발. 머리에 맞으면 한 발이면 돼.', dmg: 50, head: 2.0, rpm: 165, mag: 6, rl: 2.1, rlt: 2.1, spread: [.022, .0024, .010, .012], kick: [.046, .010, 2.2], zoom: 1.28, adsT: .16, move: 1.0, draw: .32, fall: [20, 50, .65], fp: [.078, -.120, -.36], ez: .34, hold: 'pistol', snd: 'revolver', act: 'cyl', st: [8, 3, 7, 7] }),
  jjalbeun: g({ n: '짧은말', cls: '더블배럴', slot: 1, d: '두 발 다 박으면 벽도 뚫린다. 거짓말이다.', dmg: 8.5, pellets: 13, head: 1.2, limb: .9, rpm: 210, mag: 2, rl: 1.75, rlt: 1.75, spread: [.072, .060, 0, .008], kick: [.060, .016, 3.4], zoom: 1.08, move: 1.02, draw: .34, fall: [6, 16, .15], fp: [.085, -.130, -.30], ez: .30, hold: 'rifle', snd: 'sawed', act: 'break', st: [10, 4, 1, 7] }),
  // ---- 근접
  hwando: { n: '환도', cls: '도', kind: 'melee', slot: 2, d: '베기 전에 한 발 파고든다.', dmg: 48, reach: 2.7, arc: .62, rate: .46, lunge: 9.5, move: 1.10, draw: .24, back: 1.35, hold: 'blade', snd: 'blade', st: [6, 7, 5, 9] },
  ppatta: { n: '빠따', cls: '둔기', kind: 'melee', slot: 2, d: '맞으면 날아간다. 진짜로.', dmg: 58, reach: 2.4, arc: .8, rate: .66, lunge: 5, push: 11, move: 1.06, draw: .3, back: 1.2, hold: 'bat', snd: 'bat', st: [8, 4, 4, 8] },
  dando: { n: '단도', cls: '단검', kind: 'melee', slot: 2, d: '정면은 간지럽고, 등 뒤는 끝이다.', dmg: 34, reach: 2.0, arc: .5, rate: .30, lunge: 6, move: 1.16, draw: .16, back: 4, hold: 'knife', snd: 'knife', st: [4, 10, 2, 10] },
  // ---- 도구
  suryutan: { n: '수류탄', cls: '폭발', kind: 'util', slot: 3, d: '3초. 길게 쥐고 있으면 네 손에서 터진다.', n0: 2, cd: 9, fuse: 2.6, dmg: 115, r: 6.2, draw: .22, move: 1, hold: 'ball', st: [9, 0, 0, 0] },
  seomgwang: { n: '섬광탄', cls: '무력화', kind: 'util', slot: 3, d: '보면 안 보인다. 너도 보지 마.', n0: 2, cd: 10, fuse: 1.35, r: 22, draw: .2, move: 1, hold: 'ball', st: [0, 0, 0, 0] },
  yeonmak: { n: '연막탄', cls: '차단', kind: 'util', slot: 3, d: '길을 지운다. 네 길은 네가 기억하고.', n0: 2, cd: 14, fuse: 1.1, r: 4.2, life: 11, draw: .2, move: 1, hold: 'ball', st: [0, 0, 0, 0] },
  hwayeom: { n: '화염병', cls: '차단', kind: 'util', slot: 3, d: '구석에 숨은 놈한테 주는 선물.', n0: 1, cd: 15, fuse: 9, dps: 34, r: 3.1, life: 6.5, draw: .24, move: 1, hold: 'bottle', st: [5, 0, 0, 0] },
  jusa: { n: '아드레날린', cls: '회복', kind: 'util', slot: 3, d: '체력 60. 찌르는 동안은 무방비.', n0: 1, cd: 22, heal: 60, use: .95, draw: .2, move: .8, hold: 'inject', st: [0, 0, 0, 0] },
};
for (const k in ARMS) ARMS[k].id = k;
export const SLOTS = [['haetae', 'beolsae', 'cheondung', 'baegya', 'gakgung'], ['songgot', 'yukhyeolpo', 'jjalbeun'], ['hwando', 'ppatta', 'dando'], ['suryutan', 'seomgwang', 'yeonmak', 'hwayeom', 'jusa']];
export const SLOT_N = ['주무기', '보조무기', '근접무기', '도구'], STAT_N = ['위력', '연사', '사거리', '기동'];
