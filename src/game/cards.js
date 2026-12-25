// 부적(강화 카드): 무장, 보급, 비기, 각성
import { G } from './core.js';
import { BASE } from './player.js';
import { rnd, R } from '../core/math.js';

export const WEAPONS = {
  cannon: { n: '천자총통', h: '天字銃筒', t: '양 뱃전의 대포. 적을 옆구리에 두면 저절로 불을 뿜는다.', lv: ['', '포탄 피해 증가', '뱃전마다 포 1문 추가', '포탄 피해 크게 증가', '포 1문 추가, 포탄이 배를 꿰뚫는다'], evo: { n: '천뢰포', h: '天雷砲', need: 'powder', t: '일곱 문의 포구가 벼락을 토한다. 맞은 자리마다 폭발한다.' }, lore: '조선 화포의 맏이. 『천자문』의 첫 글자 天을 이름으로 받았다.' },
  rocket: { n: '신기전', h: '神機箭', t: '갑판에서 불화살 떼가 솟아 적을 쫓아간다.', lv: ['', '화살 1발 추가', '화살 1발 추가, 화약 증량', '화살 2발 추가', '화살 1발 추가, 폭발 확대'], evo: { n: '산화신기전', h: '散火神機箭', need: 'drill', t: '하늘을 뒤덮는 열여섯 줄기 불꽃. 터지고 또 터진다.' }, lore: '세종 때 완성한 로켓 화살. 설계도가 『국조오례서례』에 남아 있다.' },
  bomb: { n: '비격진천뢰', h: '飛擊震天雷', t: '적이 가장 몰린 곳에 시한폭탄을 던진다.', lv: ['', '폭발 피해 증가', '한 번에 두 발', '폭발 확대', '한 번에 세 발'], evo: { n: '진천뢰우', h: '震天雷雨', need: 'watch', t: '여섯 발의 천둥이 비처럼 쏟아지고 바다가 불탄다.' }, lore: '화포장 이장손이 만든 시한폭탄. 경주성을 되찾는 데 쓰였다.' },
  mine: { n: '질려포통', h: '蒺藜砲筒', t: '지나온 물길에 마름쇠 기뢰를 흘린다.', lv: ['', '피해와 범위 증가', '한 번에 두 개', '피해와 범위 증가', '한 번에 세 개'], evo: { n: '지옥질려', h: '地獄蒺藜', need: 'rower', t: '하나가 터지면 모두 터진다. 불타는 바다가 적의 발을 묶는다.' }, lore: '나무통에 화약과 마름쇠를 채운 폭탄. 적선의 갑판을 못 쓰게 만들었다.' },
  ally: { n: '학익진', h: '鶴翼陣', t: '판옥선이 곁을 지키며 함께 포를 쏜다.', lv: ['', '판옥선 한 척 추가', '포탄 추가', '판옥선 한 척 추가', '장전이 빨라진다'], evo: { n: '만학익진', h: '萬鶴翼陣', need: 'farm', t: '다섯 척이 학의 날개를 펴고 바다를 감싼다.' }, lore: '한산도 앞바다에서 펼친 포위 진형. 학이 날개를 편 모양이다.' },
  bolt: { n: '벽조목 부적', h: '霹棗木符', t: '벼락 맞은 대추나무 부적이 적에게 천둥을 부른다.', lv: ['', '벼락 한 줄기 추가', '피해와 범위 증가', '벼락 한 줄기 추가', '벼락 한 줄기 추가'], evo: { n: '천벌', h: '天罰', need: 'talis', t: '황금 벼락이 적에서 적으로 옮겨 튄다.' }, lore: '벼락 맞은 대추나무는 귀신이 가장 두려워하는 나무다.' },
  drum: { n: '승전고', h: '勝戰鼓', t: '북소리가 둥글게 퍼져 적을 밀쳐 낸다.', lv: ['', '울림이 넓고 세진다', '북을 더 자주 친다', '울림이 넓고 세진다', '울림이 크게 세진다'], evo: { n: '진군의 북소리', h: '進軍鼓', need: 'iron', t: '연달아 치는 북소리가 적의 탄환까지 부순다.' }, lore: '싸움이 급하니 부디 북을 멈추지 말라.' },
  spout: { n: '용오름', h: '龍卷', t: '물기둥이 솟아 적을 빨아들이고 찢는다.', lv: ['', '피해와 지속 증가', '피해와 범위 증가', '물기둥 두 개', '더 크게, 더 오래'], evo: { n: '쌍룡오름', h: '雙龍卷', need: 'fan', t: '두 마리 물용이 바다를 집어삼킨다.' }, lore: '용이 하늘로 오르는 자리에는 물기둥이 선다고 한다.' },
  arrow: { n: '편전', h: '片箭', t: '뱃머리 쪽 적에게 애기살을 연달아 쏜다.', lv: ['', '화살 한 대 추가', '적을 꿰뚫는다', '화살 한 대 추가', '관통과 피해 증가'], evo: { n: '만궁일제', h: '萬弓一齊', need: 'sharp', t: '만 개의 활이 한꺼번에 운다. 화살이 부채처럼 퍼진다.' }, lore: '통아에 넣어 쏘는 짧은 화살. 적이 주워도 되쏠 수 없었다.' },
  orb: { n: '도깨비불', h: '鬼火', t: '푸른 불덩이가 배를 맴돌며 적을 태운다.', lv: ['', '불덩이 하나 추가', '피해 증가', '불덩이 하나 추가', '불덩이 하나 추가'], evo: { n: '백귀야행', h: '百鬼夜行', need: 'lamp', t: '두 겹의 불덩이가 탄환을 삼키고, 스스로 적을 사냥한다.' }, lore: '흐린 밤 물가에 뜬다. 메밀묵을 주면 길을 비켜 준다.' },
};
export const PASSIVES = {
  powder: { n: '화약고', h: '火藥庫', max: 5, t: '모든 피해 +10%', ap: (S, l) => { S.dmg += 0.10 * l; } },
  drill: { n: '장전 조련', h: '裝塡', max: 5, t: '모든 무장의 재장전 −7%', ap: (S, l) => { S.cd *= Math.pow(0.93, l); } },
  watch: { n: '망루', h: '望樓', max: 5, t: '사거리와 폭발 범위 +9%', ap: (S, l) => { S.area += 0.09 * l; } },
  rower: { n: '격군', h: '格軍', max: 5, t: '배 속도 +6%, 선회 +8%', ap: (S, l) => { S.spd += 0.06 * l; S.turn += 0.08 * l; } },
  farm: { n: '둔전', h: '屯田', max: 5, t: '초당 내구 +0.4 회복', ap: (S, l) => { S.regen += 0.4 * l; } },
  talis: { n: '부적함', h: '符籍函', max: 5, t: '치명타 +6%, 행운 +8%', ap: (S, l) => { S.crit += 0.06 * l; S.luck += 0.08 * l; } },
  iron: { n: '철갑', h: '鐵甲', max: 5, t: '최대 내구 +20, 피해 감소 +1', ap: (S, l) => { S.hp += 20 * l; S.armor += l; } },
  fan: { n: '풍백의 부채', h: '風伯扇', max: 5, t: '지속 시간 +14%, 밀치기 +20%', ap: (S, l) => { S.dur += 0.14 * l; S.kb += 0.2 * l; } },
  sharp: { n: '정예 사수', h: '精銳射手', max: 3, t: '모든 무장의 발사 수 +1', tl: ['모든 무장의 발사 수 +1', '투사체 속도와 피해 +8%', '모든 무장의 발사 수 +1'], ap: (S, l) => { S.proj += l >= 3 ? 2 : 1; if (l >= 2) { S.pspd += 0.15; S.dmg += 0.08; } } },
  lamp: { n: '혼불 등롱', h: '魂火燈', max: 5, t: '혼불을 끄는 힘 +28%, 경험 +7%', ap: (S, l) => { S.magnet *= 1 + 0.28 * l; S.xp += 0.07 * l; } },
};
export const SKILLS = {
  ram: { n: '충파', h: '衝破', max: 5, t: '돌진 피해 +30%', tl: ['돌진 피해 +30%, 재사용 −8%', '돌진 피해 +30%, 재사용 −8%', '돌진 끝에 충격파가 터진다', '돌진 피해 +30%, 재사용 −8%', '돌진을 두 번 이어 쓸 수 있다'], ap: (S, l) => { S.ram += 0.30 * l; S.ramCd *= Math.pow(0.92, l); if (l >= 5) S.ramN = 2; } },
  breath: { n: '용화', h: '龍火', max: 5, t: '용의 숨결 피해 +28%', tl: ['숨결 피해 +28%, 기운이 빨리 찬다', '숨결이 더 오래 간다', '숨결이 바다를 불태운다', '숨결 피해 +28%, 더 오래 간다', '푸른 용화. 피해 크게 증가'], ap: (S, l) => { S.breath += 0.28 * l + (l >= 5 ? 0.6 : 0); S.breathT += 0.28 * l; S.gauge += 0.14 * l; } },
};
export const META = [
  { id: 'hp', n: '선체 보강', h: '船體', max: 10, c: 30, t: '최대 내구 +8', ap: (S, l) => { S.hp += 8 * l; } },
  { id: 'dmg', n: '화포 주조', h: '火砲', max: 10, c: 40, t: '모든 피해 +4%', ap: (S, l) => { S.dmg += 0.04 * l; } },
  { id: 'cd', n: '포수 훈련', h: '砲手', max: 6, c: 60, t: '재장전 −3%', ap: (S, l) => { S.cd *= Math.pow(0.97, l); } },
  { id: 'spd', n: '노 정비', h: '櫓', max: 6, c: 45, t: '속도와 선회 +3%', ap: (S, l) => { S.spd += 0.03 * l; S.turn += 0.03 * l; } },
  { id: 'ram', n: '충각 단조', h: '衝角', max: 6, c: 50, t: '돌진 피해 +10%, 재사용 −3%', ap: (S, l) => { S.ram += 0.1 * l; S.ramCd *= Math.pow(0.97, l); } },
  { id: 'breath', n: '용머리 세공', h: '龍頭', max: 6, c: 50, t: '숨결 피해와 기운 +8%', ap: (S, l) => { S.breath += 0.08 * l; S.gauge += 0.08 * l; } },
  { id: 'regen', n: '목수 승선', h: '木手', max: 5, c: 70, t: '초당 내구 +0.2 회복', ap: (S, l) => { S.regen += 0.2 * l; } },
  { id: 'magnet', n: '넋건지기', h: '招魂', max: 5, c: 35, t: '혼불을 끄는 힘 +12%', ap: (S, l) => { S.magnet *= 1 + 0.12 * l; } },
  { id: 'xp', n: '장계 작성', h: '狀啓', max: 5, c: 60, t: '경험 +4%', ap: (S, l) => { S.xp += 0.04 * l; } },
  { id: 'coin', n: '도깨비 감투', h: '감투', max: 5, c: 45, t: '엽전 +15%', ap: (S, l) => { S.coin += 0.15 * l; } },
  { id: 'reroll', n: '척자점', h: '擲字占', max: 3, c: 90, t: '부적 다시 뽑기 +1', ap: (S, l) => { S.reroll += l; } },
  { id: 'revive', n: '필사즉생', h: '必死則生', max: 1, c: 600, t: '한 번 되살아난다', ap: (S, l) => { S.revive += l; } },
];
export const metaCost = (m, l) => Math.round((m.c * Math.pow(1.42, l)) / 5) * 5;

export function applyStats() {
  const P = G.P, hp0 = P.S.hp, S = { ...BASE }; for (const m of META) { const l = (G.save && G.save.meta[m.id]) || 0; if (l) m.ap(S, l); } for (const p of P.ps) PASSIVES[p.id].ap(S, p.lv); if (P.ramLv) SKILLS.ram.ap(S, P.ramLv); if (P.brLv) SKILLS.breath.ap(S, P.brLv); P.S = S; if (S.hp > hp0) P.hp += S.hp - hp0; P.hp = Math.min(P.hp, S.hp); P.dashN = Math.max(P.dashN, 0);
}
export const newLoadout = () => { const P = G.P; P.wp = [{ id: 'cannon', lv: 1, evo: 0, t: 0 }]; P.ps = []; P.ramLv = P.brLv = 0; P.S = { ...BASE, hp: 0 }; P.hp = 0; applyStats(); P.hp = P.S.hp; P.rr = P.S.reroll; };
const MAXW = 6, MAXP = 6;
const evoReady = () => G.P.wp.filter((w) => w.lv >= 5 && !w.evo && G.P.ps.some((p) => p.id === WEAPONS[w.id].evo.need));
export function describe(c) {
  const P = G.P; if (c.k === 'evo') { const w = WEAPONS[c.id]; return { ...c, name: w.evo.n, hj: w.evo.h, desc: w.evo.t, tag: '각성', from: w.n }; }
  if (c.k === 'w') { const w = WEAPONS[c.id], o = P.wp.find((x) => x.id === c.id); const l0 = o ? o.lv : 0, l1 = Math.min(5, l0 + c.n); const nd = w.evo.need, has = P.ps.some((p) => p.id === nd); return { ...c, name: w.n, hj: w.h, l0, l1, max: 5, desc: l0 ? [...new Set(w.lv.slice(l0, l1))].join('. ') : w.t, tag: l0 ? '무장 강화' : '새 무장', hint: `${PASSIVES[nd].n}${jong(PASSIVES[nd].n) ? '과' : '와'} 함께라면 각성`, hintOn: has }; }
  if (c.k === 'p') { const d = PASSIVES[c.id], o = P.ps.find((x) => x.id === c.id); const l0 = o ? o.lv : 0, l1 = Math.min(d.max, l0 + c.n); const w = Object.values(WEAPONS).find((x) => x.evo.need === c.id); return { ...c, name: d.n, hj: d.h, l0, l1, max: d.max, desc: (d.tl ? d.tl[l1 - 1] : d.t) + (c.n > 1 && l1 - l0 > 1 ? ` (${l1 - l0}단계)` : ''), tag: l0 ? '보급 강화' : '새 보급', hint: `${w.n}${jong(w.n) ? '을' : '를'} 각성시킨다`, hintOn: P.wp.some((x) => WEAPONS[x.id] === w) }; }
  if (c.k === 's') { const d = SKILLS[c.id], l0 = c.id === 'ram' ? P.ramLv : P.brLv, l1 = Math.min(5, l0 + c.n); return { ...c, name: d.n, hj: d.h, l0, l1, max: 5, desc: d.tl[l1 - 1], tag: '비기' }; }
  if (c.k === 'heal') return { ...c, name: '군량', hj: '軍糧', desc: '내구를 40% 회복한다', tag: '보급' }; return { ...c, name: '엽전 꾸러미', hj: '葉錢', desc: '엽전 50닢을 얻는다', tag: '보급' };
}
export const jong = (s) => { const c = s.charCodeAt(s.length - 1) - 0xac00; return c >= 0 && c % 28 !== 0; };
export function rollCards(n = 3) {
  const P = G.P, out = []; for (const w of evoReady()) { if (out.length < 1) out.push({ k: 'evo', id: w.id, n: 1, rare: 3 }); }
  const pool = []; for (const id in WEAPONS) { const o = P.wp.find((w) => w.id === id); if (o) { if (o.lv < 5) pool.push([{ k: 'w', id }, 1.35]); } else if (P.wp.length < MAXW) pool.push([{ k: 'w', id }, P.wp.length < 3 ? 1.25 : 0.85]); }
  for (const id in PASSIVES) { const o = P.ps.find((w) => w.id === id); const pair = P.wp.some((w) => WEAPONS[w.id].evo.need === id); if (o) { if (o.lv < PASSIVES[id].max) pool.push([{ k: 'p', id }, 1.05]); } else if (P.ps.length < MAXP) pool.push([{ k: 'p', id }, pair ? 1.25 : 0.6]); }
  if (P.ramLv < 5) pool.push([{ k: 's', id: 'ram' }, 0.75]); if (P.brLv < 5) pool.push([{ k: 's', id: 'breath' }, 0.75]);
  while (out.length < n && pool.length) { let s = 0; for (const p of pool) s += p[1]; let r = rnd(s), i = 0; while (i < pool.length - 1 && (r -= pool[i][1]) > 0) i++; const c = pool.splice(i, 1)[0][0]; const lk = rnd(); c.n = lk < 0.07 + P.S.luck * 0.18 ? 2 : 1; c.rare = c.n > 1 ? 2 : 1; out.push(c); }
  // 처음 몇 번은 새 무장이 하나는 나오게 한다
  if (P.wp.length < 3 && !out.some((c) => c.k === 'w' && !P.wp.some((w) => w.id === c.id))) { const L = Object.keys(WEAPONS).filter((id) => !P.wp.some((w) => w.id === id)); out[out.length - 1] = { k: 'w', id: L[Math.floor(rnd(L.length))], n: 1, rare: 1 }; }
  while (out.length < n) out.push(out.some((c) => c.k === 'heal') ? { k: 'coin', n: 1, rare: 0 } : { k: 'heal', n: 1, rare: 0 }); return R.shuffle(out).map(describe);
}
export function takeCard(c) {
  const P = G.P; if (c.k === 'evo') { const w = P.wp.find((x) => x.id === c.id); w.evo = 1; w.t = 0; G.stat.evo.push(c.id); if (G.save) G.save.evo[c.id] = 1; }
  else if (c.k === 'w') { const w = P.wp.find((x) => x.id === c.id); if (w) w.lv = Math.min(5, w.lv + c.n); else P.wp.push({ id: c.id, lv: Math.min(5, c.n), evo: 0, t: 0.4 }); if (G.save) G.save.seen[c.id] = 1; }
  else if (c.k === 'p') { const p = P.ps.find((x) => x.id === c.id); if (p) p.lv = Math.min(PASSIVES[c.id].max, p.lv + c.n); else P.ps.push({ id: c.id, lv: Math.min(PASSIVES[c.id].max, c.n) }); if (G.save) G.save.seen[c.id] = 1; }
  else if (c.k === 's') { if (c.id === 'ram') P.ramLv = Math.min(5, P.ramLv + c.n); else P.brLv = Math.min(5, P.brLv + c.n); } else if (c.k === 'heal') P.heal(P.S.hp * 0.4); else if (c.k === 'coin') G.coins += 50; applyStats();
}
// 보물궤: 각성이 준비됐으면 각성, 아니면 가진 것 1~3개 강화
export function rollChest() {
  const P = G.P, ev = evoReady(); if (ev.length) return [describe({ k: 'evo', id: ev[0].id, n: 1, rare: 3 })]; const k = rnd() < 0.12 + P.S.luck * 0.2 ? 3 : rnd() < 0.42 ? 2 : 1, out = [];
  const tmp = () => { const L = []; for (const w of P.wp) if (w.lv < 5 && !out.some((c) => c.id === w.id)) L.push({ k: 'w', id: w.id }); for (const p of P.ps) if (p.lv < PASSIVES[p.id].max && !out.some((c) => c.id === p.id)) L.push({ k: 'p', id: p.id }); if (P.ramLv < 5 && !out.some((c) => c.id === 'ram')) L.push({ k: 's', id: 'ram' }); if (P.brLv < 5 && !out.some((c) => c.id === 'breath')) L.push({ k: 's', id: 'breath' }); return L; };
  for (let i = 0; i < k; i++) { const L = tmp(); if (!L.length) break; out.push(describe({ ...L[Math.floor(rnd(L.length))], n: 1, rare: k >= 3 ? 2 : 1 })); } if (!out.length) out.push(describe({ k: 'coin', n: 1, rare: 0 })); return out;
}
