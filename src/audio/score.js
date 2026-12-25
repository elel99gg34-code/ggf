// 악보: 장단과 가락. 계면조(레 파 솔 라 도)로 싸우고, 평조(솔 라 시 레 미)로 아침을 맞는다
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const nt = (s) => { const m = /^([A-G])(b|#)?(\d)$/.exec(s); return PC[m[1]] + (m[2] === 'b' ? -1 : m[2] === '#' ? 1 : 0) + (+m[3] + 1) * 12; };
// 'A3.3~ C4.1* -.2': 음이름.길이, ~ 떠는음, * 꺾는음, ' 앞꾸밈(위), , 앞꾸밈(아래), / 앞 음에서 미끄러짐, ^ 세게
export const mel = (s) => { let p = 0; const L = []; for (const w of s.trim().split(/\s+/)) { if (w === '|') continue; const m = /^(-|[A-G][b#]?\d)\.(\d+)(.*)$/.exec(w), l = +m[2]; if (m[1] !== '-') L.push({ p, l, m: nt(m[1]), v: m[3].includes('~'), k: m[3].includes('*'), g: m[3].includes("'") ? 1 : m[3].includes(',') ? -1 : 0, s: m[3].includes('/'), a: m[3].includes('^') }); p += l; } L.len = p; return L; };

// 귀선의 가락: 표제에서 흐느끼고, 싸움에서 외치고, 아침에 웃는다
const T = {
  a: mel("A3.3, D4.6 F4.1 E4.1/ D4.1 | A3.6~ -.2 C4.4 | D4.3 G4.3' F4.1 E4.1/ D4.1 C4.3 | D4.9~ -.3"),
  b: mel("A4.6~ G4.1 A4.2 C5.3 | A4.3' G4.2 F4.1 E4.1/ D4.5 | F4.3 G4.3 A4.2 G4.1 F4.1 E4.1/ D4.1 | C4.2 A3.1 D4.7~ -.2"),
  c: mel("D5.5~ C5.1 A4.3 C5.3' | D5.3^ C5.2 A4.1 G4.6~ | A4.3 G4.2 F4.1 D4.3 F4.1 E4.1/ D4.1 | C4.3 A3.3 D4.5~ -.1"),
  // 평조로 바꾼 아침 노래
  A: mel("D4.3, G4.6 A4.1 G4.1 E4.1 | D4.6~ -.2 E4.4 | G4.3 A4.3' B4.2 A4.1 G4.3 | G4.9~ -.3"),
  B: mel("D5.6~ B4.1 D5.2 E5.3 | D5.3' B4.2 A4.1 G4.6 | A4.3 B4.3 D5.2 B4.1 A4.1 G4.1 E4.1 | D4.2 E4.1 G4.7~ -.2"),
  C: mel("G5.5~ E5.1 D5.3 E5.3' | G5.3^ E5.2 D5.1 B4.6~ | D5.3 B4.2 A4.1 G4.3 A4.1 G4.1 E4.1 | D4.3 E4.3 G4.5~ -.1"),
};
// 뇌우해: 솔 계면조, 한 마디 열여섯
const R = {
  a: mel("D5.10~ C5.2 Bb4.2 A4.2/ | G4.8 D4.4~ F4.4 | G4.6 Bb4.2 C5.4' D5.4 | C5.4 Bb4.2 A4.2/ G4.7~ -.1"),
  b: mel("F5.6 D5.2 F5.4 G5.4' | F5.4 D5.4 C5.2 D5.6~ | C5.4 Bb4.2 A4.2/ G4.4 F4.4 | D4.4 F4.4 G4.7~ -.1"),
  c: mel("G5.3^ F5.3 D5.2 F5.3 D5.3 C5.2 | D5.3 C5.3 Bb4.1 A4.1/ G4.8~ | Bb4.3 C5.3 D5.2 F5.3 D5.3 C5.2 | D5.4~ C5.2 Bb4.1 A4.1/ G4.7 -.1"),
};
// 일식해: 엇모리 열 박(3+2+3+2)
const Q = {
  a: mel("D4.5~ F4.2 E4.1/ D4.2 | A3.7~ C4.3 | D4.3 F4.2 G4.3' F4.2 | F4.1 E4.2/ D4.6~ -.1"),
  b: mel("A4.5~ C5.3' A4.2 | G4.3 F4.2 E4.1/ D4.4~ | F4.3 D4.2 C4.3 A3.2 | C4.2 D4.7~ -.1"),
  c: mel("D5.3^ C5.2 A4.3 C5.2 | D5.5~ A4.3 G4.2 | A4.3' G4.2 F4.1 E4.2/ D4.2 | C4.3 A3.2 D4.4~ -.1"),
};

// 가야금 흩은 화음
const ARP = { D: [50, 57, 62, 65, 69, 62], G: [43, 50, 55, 62, 67, 60], F: [53, 57, 60, 65, 72, 69], A: [45, 57, 60, 62, 69, 64], C: [48, 55, 60, 64, 67, 72], Gj: [43, 50, 55, 59, 62, 67], Ej: [52, 55, 59, 64, 67, 71], Cj: [48, 55, 60, 64, 67, 74], Dj: [50, 57, 62, 66, 69, 74], Bb: [46, 53, 58, 62, 65, 70], Gm: [43, 50, 55, 58, 62, 67] };
const arp = (c, t, ch, v, o = {}) => ARP[ch].forEach((m, i) => { if (o.sk && c.rnd() < o.sk && i) return; c.pl('gaya', t + i * 2 * c.u * (o.k || 1) + c.rnd() * 0.012, m + (o.tr || 0), v * (i ? 0.62 + 0.12 * Math.sin(i * 2.1) : 1)); });
// 장단 글자판: 한 글자가 한 박자. 장구 O덩 K쿵 T덕 t덕(여리게) g기덕 r더러러러 / 쇠 G갠 g갠(여리게) j지 k(암쇠) / 북 D대북 d B북 b x테 J징
const pat = (c, s, t, v = 1) => { for (let i = 0; i < s.length; i++) { const f = HIT[s[i]]; if (f) f(c, t + (i + (c.sw ? c.sw[i % c.sw.length] : 0)) * c.u, v * (0.92 + c.rnd() * 0.16)); } };
const HIT = {
  O: (c, t, v) => { c.hit('kung', t, v); c.hit('deok', t + 0.004, v * 0.8); }, K: (c, t, v) => c.hit('kung', t, v * 0.92), k: (c, t, v) => c.hit('kung', t, v * 0.5), T: (c, t, v) => c.hit('deok', t, v * 0.95), t: (c, t, v) => c.hit('deok', t, v * 0.5), g: (c, t, v) => { c.hit('deok', t - 0.038, v * 0.32); c.hit('deok', t, v * 0.85); }, r: (c, t, v) => { for (let i = 0; i < 4; i++) c.hit('deok', t + (i * c.u) / 4, v * (0.46 - i * 0.07)); },
  D: (c, t, v) => c.hit('dae', t, v), d: (c, t, v) => c.hit('dae', t, v * 0.5), B: (c, t, v) => c.hit('buk', t, v), b: (c, t, v) => c.hit('buk', t, v * 0.48), x: (c, t, v) => c.hit('bukx', t, v * 0.7), J: (c, t, v) => c.hit('jing', t, v), S: (c, t, v) => c.hit('jingS', t, v),
  G: (c, t, v) => c.hit('kk', t, v), q: (c, t, v) => c.hit('kk', t, v * 0.5), j: (c, t, v) => c.hit('kkm', t, v * 0.7), a: (c, t, v) => c.hit('kk2', t, v * 0.8), C: (c, t, v) => c.hit('bara', t, v),
};
// 거문고 받침: [박, 음, 세기]
const bass = (c, t, root, P, v = 1) => { for (const [i, d, a = 1, l = 2] of P) { c.pl('geo', t + i * c.u, root + d, v * a, { gl: d === 1 ? 1 : 0 }); c.sub(t + i * c.u, root + d, l * c.u, v * a * 0.8); } };
const roll = (c, t, n, u, f, v0, v1) => { for (let i = 0; i < n; i++) f(c, t + i * u, v0 + (v1 - v0) * (i / n) ** 1.5); };

const D2 = 38, G2 = 43, F2 = 41, A1 = 33, C2 = 36, Bb1 = 34;
const RIDE = [[0, 0, 1], [2, 0, 0.55, 1], [3, 0, 0.8, 2], [5, 3, 0.7, 1], [6, 0, 0.95, 2], [8, -2, 0.7, 1], [9, 0, 0.85, 3]], RIDE2 = [[0, 0, 1], [2, 12, 0.6, 1], [3, 0, 0.8, 2], [5, 0, 0.55, 1], [6, 5, 0.9, 2], [8, 3, 0.75, 1], [9, 0, 0.8, 2], [11, -2, 0.6, 1]];
const GAL = [[0, 0, 1, 2], [3, 0, 0.7, 2], [6, 0, 0.85, 2], [8, 12, 0.6, 2], [11, 0, 0.75, 2], [14, -2, 0.7, 2]], GAL2 = [[0, 0, 1, 2], [2, 0, 0.5, 1], [3, 0, 0.75, 2], [6, 3, 0.85, 2], [8, 0, 0.9, 2], [10, 0, 0.5, 1], [11, 5, 0.75, 2], [14, 3, 0.7, 2]];
const UT = [[0, 0, 1, 3], [3, 0, 0.75, 2], [5, 3, 0.9, 3], [8, -2, 0.75, 2]], UT2 = [[0, 0, 1, 2], [2, 0, 0.5, 1], [3, 0, 0.75, 2], [5, 5, 0.9, 2], [7, 3, 0.7, 1], [8, 0, 0.75, 2]];

export const CUES = {
  // ---- 표제: 느린 굿거리. 대금이 달을 부르고 가야금이 받는다
  title: {
    u: 0.352, n: 12, fade: 2.6, lead: 0.15, amb: { sea: 0.9, wind: 0.35 }, sw: [0, 0.05, 0.02], sc: [2, 5, 7, 9, 0],
    bar(c, b, t) {
      const B = b % 24, CH = ['D', 'A', 'G', 'D', 'F', 'D', 'G', 'D', 'D', 'C', 'G', 'D'][B % 12]; if (b % 4 === 0) { c.pad('cho', t, c.u * 48, [38 + (B === 8 ? 0 : 0), 45], 0.35); c.bow(t, c.u * 47, [38, 45], 0.30); }
      if (b === 0) { c.hit('tbell', t, 0.55); } arp(c, t, CH, 0.62, { sk: 0.16 }); if (B >= 4) { c.hit('dae', t, 0.34); c.hit('dae', t + 6 * c.u, 0.16); } if (b % 8 === 4) c.hit('jing', t, 0.24); if (c.rnd() < 0.5) c.hit('chime', t + c.rnd() * 10 * c.u, 0.4 + c.rnd() * 0.3, { r: [1, 0.75, 1.125][Math.floor(c.rnd() * 3)] });
      if (B >= 12) pat(c, B % 4 === 3 ? 'O.gK.rK.gKrr' : 'O..k.tk..k.t', t, 0.30);
      if (B === 2) c.line('dae', T.a, t, 0.8); if (B === 6) c.line('dae', T.b, t, 0.85); if (B === 10) { c.line('dae', T.c, t, 0.9); c.mel('gaya', T.c, t, 0.35, -12); } if (B === 14) c.line('hae', T.a, t, 0.6); if (B === 18) { c.line('hae', T.b, t, 0.6); c.line('dae', T.b, t + 0.05, 0.5, { tr: 12, sp: 1 }); }
    },
  },
  // ---- 서막: 그림에 시간을 맞춘 한 곡
  prologue: {
    u: 0.25, n: 80, fade: 0.8, lead: 0.05, once: 1, amb: { sea: 1, wind: 0.5 }, sc: [2, 5, 7, 9, 0],
    bar(c, b, t) {
      if (b) return; const H = (n, s, v, o) => c.hit(n, t + s, v, o); c.pad('cho', t, 5, [38, 45], 0.3); arp({ ...c, u: 0.30, rnd: c.rnd, pl: c.pl.bind(c) }, t + 0.1, 'D', 0.6); arp({ ...c, u: 0.30, rnd: c.rnd, pl: c.pl.bind(c) }, t + 2.3, 'A', 0.5); c.line('dae', mel("A3.3, D4.8 F4.1 E4.1/ D4.1 A3.6~"), t + 0.5, 0.85, { u: 0.21 });
      // 물이 끓고, 용이 솟는다
      roll(c, t + 3.3, 26, 0.095, HIT.D, 0.10, 0.62); c.hit('swell', t + 4.65, 0.9); c.bow(t + 3.4, 3.7, [26, 33, 38], 0.75); c.pad('cho', t + 4.2, 3.0, [38, 39, 45], 0.95, { at: 1.6 }); H('dae', 5.75, 0.9); H('dae', 6.05, 0.95); H('dae', 6.3, 1); H('dae', 6.5, 1);
      // 해를 삼킨다. 큰 징 하나와 고요
      H('dae', 7.03, 1.2); H('bara', 7.03, 0.9); H('jing', 7.03, 0.8); c.sub(t + 7.03, 26, 2.4, 1); c.pad('chu', t + 7.6, 6, [57, 58], 0.35, { at: 2 }); H('tbell', 8.4, 0.75); c.line('dae', mel("A4.9~ G4.1 F4.1 E4.2/ D4.8~"), t + 8.7, 0.5, { u: 0.2 });
      // 가라앉은 것들이 올라온다
      c.bow(t + 9.3, 4.4, [26, 32, 38], 0.55); [9.5, 10.5, 11.4, 12.2, 12.85, 13.35].forEach((s, i) => { H('dae', s, 0.42 + i * 0.06); H('dae', s + 0.22, 0.24 + i * 0.05); }); H('rattle', 9.6, 0.7); H('rattle', 10.9, 0.8); H('rattle', 12.1, 0.9); c.pad('cho', t + 9.6, 4.2, [38, 41, 44], 0.7, { at: 1.8 });
      // 하나 남은 등불
      const q = 14.0, u = 0.178; const d = { ...c, u, rnd: c.rnd, hit: c.hit.bind(c), pl: c.pl.bind(c), sub: c.sub.bind(c) }; H('jingS', q, 0.8); H('dae', q, 1.1); pat(d, 'O.tK.tKtK.t.', t + q, 0.9); pat(d, 'O.gK.tKtKrrr', t + q + 12 * u, 1); bass(d, t + q, D2, RIDE, 0.95); bass(d, t + q + 12 * u, D2, RIDE2, 1); pat(d, 'D..d..D.D.DD', t + q + 12 * u, 0.9); c.line('tps', mel("A4.3, D5.8 F5.1 E5.1/ D5.1 A4.8~"), t + q + 0.05, 0.62, { u });
    },
  },
  // ---- 월하해: 자진모리
  moon: {
    u: 0.1887, n: 12, fade: 1.2, lead: 0.5, amb: { sea: 0.75, wind: 0.35 }, sw: [0, 0.035, 0.015], sc: [2, 5, 7, 9, 0],
    bar(c, b, t, k) {
      const B = b % 24, W = Math.floor(b / 24), sec = B >> 2, i = B & 3, rt = [D2, D2, G2, D2, D2, D2, G2, D2, D2, D2, G2, D2, F2, D2, G2, A1, D2, C2, G2, A1, D2, D2, D2, D2][B], last = i === 3;
      bass(c, t, rt, sec === 5 ? RIDE : i & 1 ? RIDE2 : RIDE, 0.8 + k * 0.2); pat(c, last ? (sec & 1 ? 'OttKttKrrKrr' : 'O.tKttK.gKrr') : i === 1 ? 'O.tKttKtKt.t' : 'O.tK.tKtK.t.', t, 0.62 + k * 0.3);
      if (k > 0.18 || sec === 5) pat(c, last ? 'B..b..BbbBBB' : i & 1 ? 'B..b..B..bb.' : 'B.....B..b..', t, 0.5 + k * 0.4); if (i === 0) c.hit('jing', t, 0.34 + k * 0.3);
      if (k > 0.42 || sec === 5) pat(c, last && sec & 1 ? 'D..D.D.DDDDD' : 'D.....d..d..', t, 0.45 + k * 0.45); if (k > 0.52) pat(c, last ? 'G.jGjjGjGGGG' : 'G.jG.jGjGjGj', t, 0.26 + k * 0.34); if (k > 0.8) { pat(c, 'a....a..a.a.', t, 0.4); if (i === 0) c.hit('bara', t, 0.5); }
      if (sec > 0 && sec < 5 && i === 0) { const m = [null, T.a, T.a, T.b, T.c][sec], alt = (W + (sec === 2 ? 1 : 0)) & 1; if (alt) { c.line('dae', m, t, 0.62, { tr: 12 }); c.mel('gaya', m, t, 0.55); } else { c.line('hae', m, t, 0.72); if (sec >= 3) c.mel('gaya', m, t, 0.42, -12); } if (k > 0.72 && sec === 4) c.line('tps', m, t, 0.30); c.pad('cho', t, 48 * c.u, [38, 45, 50], 0.16 + k * 0.34); }
      if (sec === 0 || sec === 5 || k > 0.3) { const F = [[62, 57, 62, 65, 62, 57, 60, 62, 60, 57, 55, 57], [62, 65, 67, 69, 67, 65, 67, 65, 62, 60, 62, 57], [67, 62, 67, 69, 67, 62, 65, 67, 65, 62, 60, 62], [69, 67, 65, 62, 65, 62, 60, 62, 60, 57, 60, 62]][i]; F.forEach((m, j) => { if ((sec > 0 && sec < 5 && j % 3 === 1) || c.rnd() < 0.08) return; c.pl('gaya', t + j * c.u, m, (j % 3 ? 0.20 : 0.32) * (sec === 0 || sec === 5 ? 1.35 : 1)); }); }
      if (B === 23) c.hit('swell', t + 12 * c.u - 2.1, 0.5 + k * 0.4);
    },
  },
  // ---- 뇌우해: 휘모리
  storm: {
    u: 0.1086, n: 16, fade: 1.2, lead: 0.4, amb: { sea: 0.6, wind: 0.9, rain: 1 }, sc: [7, 10, 0, 2, 5],
    bar(c, b, t, k) {
      const B = b % 28, W = Math.floor(b / 28), sec = B >> 2, i = B & 3, last = i === 3, rt = [[G2, G2, G2, F2], [G2, G2, C2, G2], [G2, G2, C2, G2], [Bb1 + 12, F2, C2, G2], [G2, G2, Bb1 + 12, G2], [G2, F2, G2, D2], [Bb1 + 12, F2, C2, D2]][sec][i] - (i === 0 && sec === 0 ? 0 : 0);
      bass(c, t, rt >= 43 ? rt - 12 : rt, i & 1 ? GAL2 : GAL, 0.85 + k * 0.2); pat(c, last ? 'O.t.K.ttKtKtrrrr' : i & 1 ? 'O.t.O.t.K.T.K.tt' : 'O...O.t.K.T.K.t.', t, 0.62 + k * 0.3); pat(c, last ? 'D..D..D.D.D.DDDD' : 'D..d..D...d.D...', t, 0.42 + k * 0.42);
      if (k > 0.2) pat(c, i & 1 ? 'B...b..bB...b.b.' : 'B...b...B...b...', t, 0.45 + k * 0.4); if (i === 0) c.hit('jing', t, 0.32 + k * 0.32, { r: 1.335 }); if (k > 0.45) pat(c, last ? 'G.j.GjGjG.GjGGGG' : 'G.j.G.j.GjG.G.j.', t, 0.24 + k * 0.34); if (k > 0.75) { pat(c, '..a...a...a.a...', t, 0.38); if (i === 0) c.hit('bara', t, 0.5); }
      if (sec > 0 && sec !== 5 && i === 0) { const m = [0, R.a, R.a, R.b, R.c, 0, R.b][sec]; if ((sec + W) & 1) { c.line('hae', m, t, 0.75, { tr: -0 }); if (sec > 2) c.mel('gaya', m, t, 0.40, -12); } else { c.line('dae', m, t, 0.66, { tr: 0 }); c.line('hae', m, t + 0.03, 0.42, { tr: -12 }); } if (k > 0.7 && sec >= 4) c.line('tps', m, t, 0.3); }
      if (i === 0) c.pad('cho', t, 64 * c.u, sec & 1 ? [43, 50] : [43, 50, 55], 0.2 + k * 0.36); if (sec === 0 || sec === 5 || k > 0.35) { const F = [[67, 62, 58, 62, 67, 62, 58, 62], [70, 67, 62, 67, 72, 67, 62, 67], [74, 70, 67, 62, 72, 67, 62, 60], [65, 62, 58, 62, 67, 69, 70, 72]][i]; F.forEach((m, j) => c.pl('gaya', t + j * 2 * c.u, m, (j % 4 ? 0.2 : 0.32) * (sec === 0 || sec === 5 ? 1.3 : 0.9))); }
      if (B === 27) c.hit('swell', t + 16 * c.u - 2.1, 0.5 + k * 0.4);
    },
  },
  // ---- 일식해: 엇모리. 절뚝이며 다가오는 큰 것
  eclipse: {
    u: 0.172, n: 10, fade: 1.4, lead: 0.5, amb: { sea: 0.45, wind: 0.5, ember: 1 }, sc: [2, 5, 7, 9, 0],
    bar(c, b, t, k) {
      const B = b % 24, W = Math.floor(b / 24), sec = B >> 2, i = B & 3, last = i === 3, rt = [[D2, D2, D2, C2], [D2, A1, D2, D2], [F2, D2, C2, D2], [D2, D2, A1, D2], [D2, G2, F2, D2], [D2, D2, C2, A1]][sec][i];
      bass(c, t, rt, last ? UT2 : i === 1 ? UT2 : UT, 0.95 + k * 0.15); pat(c, last ? 'D..D.DDDDD' : 'D..D.D..D.', t, 0.55 + k * 0.4); pat(c, last ? 'O.gKtKrrKr' : i & 1 ? 'O.tKtKttKt' : 'O.tK.K.tK.', t, 0.55 + k * 0.32); if (i === 0) { c.hit('jing', t, 0.5 + k * 0.3, { r: 0.75 }); if (k > 0.6) c.hit('bara', t, 0.5); }
      if (k > 0.25) pat(c, last ? 'B.BB.B.BBB' : 'B..b.B..b.', t, 0.4 + k * 0.4); if (k > 0.5) pat(c, last ? 'G.jGjGjGGG' : 'G.jGjG.jGj', t, 0.22 + k * 0.34); if (k > 0.78) pat(c, '...a....a.', t, 0.42);
      if (i === 0) { c.pad('cho', t, 40 * c.u, sec % 3 === 2 ? [41, 45, 48] : [38, 45, 50], 0.42 + k * 0.4); if (sec % 2 === 0) c.brs(t, 9 * c.u, [26, 38], 0.32 + k * 0.3); }
      if (sec > 0 && sec !== 5 && i === 0) { const m = [0, Q.a, Q.b, Q.a, Q.c][sec]; if ((sec + W) & 1) c.line('dae', m, t, 0.66, { tr: sec === 3 ? 12 : 0 }); else c.line('hae', m, t, 0.72, { tr: 0 }); c.mel('gaya', m, t, 0.36, sec === 1 ? 0 : -12); if (k > 0.7 && sec > 2) c.line('tps', m, t, 0.32, { tr: sec === 3 ? 12 : 0 }); }
      if (sec === 0 || sec === 5) [[62, 57, 53, 57, 62, 65, 62, 57, 53, 57], [60, 57, 55, 57, 60, 62, 60, 57, 55, 53], [62, 57, 53, 57, 65, 67, 65, 62, 57, 53], [57, 60, 62, 65, 67, 69, 67, 65, 62, 60]][i].forEach((m, j) => c.pl('gaya', t + j * c.u, m, j === 0 || j === 3 || j === 5 || j === 8 ? 0.34 : 0.2)); if (B === 23) c.hit('swell', t + 10 * c.u - 2.1, 0.6 + k * 0.3);
    },
  },
  // ---- 백골대장선: 빠른 자진모리에 태평소
  boss0: {
    u: 0.158, n: 12, fade: 0.5, lead: 1.4, sw: [0, 0.03, 0.01], sc: [2, 5, 7, 9, 0], hot: 0.62,
    bar(c, b, t, k) {
      const B = b % 20, sec = B >> 2, i = B & 3, last = i === 3, rt = [D2, D2, C2, D2, D2, D2, G2, D2, F2, D2, G2, A1, D2, C2, G2, A1, D2, D2, F2, C2][B]; if (b === 0) { c.hit('bara', t, 0.9); c.hit('dae', t, 1.1); c.brs(t, 1.9, [26, 38, 45], 0.8); }
      bass(c, t, rt, i & 1 ? RIDE2 : RIDE, 1.05); pat(c, last ? 'OttKttKrrKrr' : 'O.tKttKtKt.t', t, 0.9); pat(c, last ? 'D..D.D.DDDDD' : 'D..d..D.d.D.', t, 0.8 + k * 0.2); pat(c, last ? 'GjjGjjGjGGGG' : 'G.jG.jGjGjGj', t, 0.40 + k * 0.2); pat(c, 'B..b.bB..bb.', t, 0.75); if (i === 0) { c.hit('jing', t, 0.7); c.hit('bara', t, 0.45); } if (k > 0.85) pat(c, 'a..a.aa..a.a', t, 0.4);
      if (sec > 0 && i === 0) { const m = [0, T.a, T.b, T.c, T.a][sec]; c.line('tps', m, t, 0.58, { tr: sec === 1 || sec === 4 ? 12 : 0 }); c.line('hae', m, t + 0.02, 0.34, { tr: 0 }); if (sec === 3) c.mel('gaya', m, t, 0.4, -12); } if (i === 0) { c.pad('cho', t, 48 * c.u, [38, 45, 50], 0.6); c.brs(t, 11 * c.u, [38, 45], 0.42); } if (i === 2) c.brs(t, 5 * c.u, [36, 43], 0.36); if (sec === 0) [62, 57, 62, 65, 62, 57, 65, 62, 57, 60, 57, 53].forEach((m, j) => c.pl('gaya', t + j * c.u, m, 0.3));
    },
  },
  // ---- 이무기: 몰아치는 휘모리
  boss1: {
    u: 0.0985, n: 16, fade: 0.5, lead: 1.3, sc: [7, 10, 0, 2, 5], hot: 0.65,
    bar(c, b, t, k) {
      const B = b % 20, sec = B >> 2, i = B & 3, last = i === 3, rt = [[31, 31, 34, 29], [31, 31, 36, 31], [34, 29, 36, 31], [31, 34, 31, 36], [31, 31, 36, 31]][sec][i]; if (b === 0) { c.hit('bara', t, 0.9); c.hit('dae', t, 1.1); c.brs(t, 1.8, [31, 38, 43], 0.8); }
      bass(c, t, rt, i & 1 ? GAL2 : GAL, 1.1); pat(c, last ? 'O.t.K.ttKtKtrrrr' : 'O.t.O.t.K.T.K.tt', t, 0.9); pat(c, last ? 'D..D..D.D.D.DDDD' : 'D..D..D...D.D...', t, 0.82 + k * 0.2); pat(c, last ? 'G.jjG.jjG.GjGGGG' : 'G.jjG.jjG.jjG.j.', t, 0.40 + k * 0.18); pat(c, 'B..b..B.b.B.b.b.', t, 0.72); if (i === 0) { c.hit('jing', t, 0.7, { r: 1.335 }); c.hit('bara', t, 0.45); } if (k > 0.85) pat(c, 'a..a..a.a..a..a.', t, 0.4);
      if (sec > 0 && i === 0) { const m = [0, R.a, R.b, R.c, R.a][sec]; c.line('tps', m, t, 0.58); c.line('hae', m, t + 0.02, 0.34, { tr: -12 }); if (sec === 3) c.line('dae', m, t, 0.4, { tr: 0 }); } if (i === 0) { c.pad('cho', t, 64 * c.u, [43, 50, 55], 0.6); c.brs(t, 14 * c.u, [31, 43], 0.42); } if (i === 2) c.brs(t, 7 * c.u, [36, 48], 0.36); if (sec === 0) [67, 62, 58, 62, 70, 67, 62, 58].forEach((m, j) => c.pl('gaya', t + j * 2 * c.u, m, 0.3));
    },
  },
  // ---- 흑룡: 엇모리가 끝내 달음박질친다
  boss2: {
    u: 0.150, n: 10, fade: 0.5, lead: 1.4, sc: [2, 5, 7, 9, 0], hot: 0.72,
    bar(c, b, t, k) {
      const B = b % 24, sec = B >> 2, i = B & 3, last = i === 3, rt = [[D2, D2, C2, D2], [D2, A1, D2, D2], [F2, D2, C2, D2], [D2, C2, G2, D2], [D2, A1, D2, D2], [F2, G2, F2, C2]][sec][i]; if (b === 0) { c.hit('bara', t, 1); c.hit('dae', t, 1.2); c.brs(t, 2.2, [26, 33, 38], 0.9); }
      bass(c, t, rt, i & 1 ? UT2 : UT, 1.15); pat(c, last ? 'D.DD.DDDDD' : 'D..D.D..D.', t, 0.95 + k * 0.15); pat(c, last ? 'O.gKtKrrKr' : 'O.tKtKttKt', t, 0.88); pat(c, last ? 'GjjGjGjGGG' : 'G.jGjG.jGj', t, 0.40 + k * 0.18); pat(c, 'B..B.B.bB.', t, 0.7); if (i === 0) { c.hit('jing', t, 0.8, { r: 0.75 }); c.hit('bara', t, 0.5); } if (k > 0.85) pat(c, 'a..a.a..a.', t, 0.42);
      if (sec > 0 && sec < 5 && i === 0) { const m = [0, Q.a, Q.b, Q.c, Q.a][sec]; c.line('tps', m, t, 0.58, { tr: sec === 1 || sec === 4 ? 12 : 0 }); c.line('hae', m, t + 0.02, 0.36, { tr: 0 }); if (sec === 4) c.line('dae', m, t, 0.45, { tr: 12 }); } if (i === 0) { c.pad('cho', t, 40 * c.u, sec === 2 || sec === 5 ? [41, 45, 48, 53] : [38, 45, 50, 53], 0.85); c.brs(t, 9 * c.u, [26, 38, 45], 0.5); } if (i === 2) c.brs(t, 5 * c.u, [36, 43], 0.42); if (sec === 0 || sec === 5) [62, 57, 53, 57, 62, 65, 62, 57, 53, 57].forEach((m, j) => c.pl('gaya', t + j * c.u, m, 0.28));
    },
  },
  // ---- 싸움이 끝난 물 위
  calm: { u: 0.31, n: 12, fade: 1.0, lead: 1.2, sc: [2, 5, 7, 9, 0], amb: { sea: 0.9, wind: 0.3 }, bar(c, b, t) { const B = b % 8; if (B % 4 === 0) { c.pad('chu', t, 48 * c.u, [57, 62], 0.22); c.bow(t, 47 * c.u, [38, 45], 0.25); } arp(c, t, ['D', 'F', 'G', 'D'][B & 3], 0.58, { sk: 0.2 }); if (B === 0) c.line('dae', T.a, t, 0.75); if (B === 4) c.line('hae', T.b, t, 0.5); if (c.rnd() < 0.5) c.hit('chime', t + c.rnd() * 10 * c.u, 0.5); } },
  // ---- 만가: 가라앉은 뒤
  dirge: {
    u: 0.40, n: 12, fade: 1.8, lead: 1.2, sc: [2, 5, 7, 9, 0], amb: { sea: 0.7, wind: 0.6 },
    bar(c, b, t) { const B = b % 16; if (B % 4 === 0) { c.hit('tbell', t, 0.7); c.pad('cho', t, 48 * c.u, [38, 45], 0.45); c.bow(t, 47 * c.u, [26, 38], 0.35); } c.hit('dae', t, 0.4); c.hit('dae', t + 0.34, 0.2); if (B === 0) c.line('aja', T.a, t, 0.9, { tr: -12 }); if (B === 4) c.line('dae', T.b, t, 0.7); if (B === 8) { c.line('aja', T.c, t, 0.85, { tr: -12 }); } if (B === 12) { c.line('dae', T.a, t, 0.6, { tr: 0 }); c.line('aja', T.a, t + 0.06, 0.5, { tr: -12 }); } if (B > 3) arp(c, t, ['D', 'A', 'G', 'D'][B & 3], 0.42, { sk: 0.45 }); },
  },
  // ---- 아침: 평조 굿거리
  dawn: {
    u: 0.292, n: 12, fade: 2.2, lead: 1.6, sc: [7, 9, 11, 2, 4], amb: { sea: 1, wind: 0.2 }, sw: [0, 0.05, 0.02],
    bar(c, b, t) {
      const B = b % 20, sec = B >> 2, i = B & 3, CH = ['Gj', 'Dj', 'Cj', 'Gj', 'Gj', 'Ej', 'Cj', 'Gj'][(sec >= 2 ? 4 : 0) + i]; if (i === 0) { c.pad('chu', t, 48 * c.u, [55, 62, 67], 0.42); c.pad('cho', t, 48 * c.u, [43, 50], 0.36); c.bow(t, 47 * c.u, [43, 50], 0.26); c.hit('jingS', t, 0.3, { r: 0.89 }); } arp(c, t, CH, 0.66, { sk: 0.08 }); c.sub(t, { Gj: 43, Dj: 38, Cj: 36, Ej: 40 }[CH], 10 * c.u, 0.4);
      if (b > 3) { pat(c, last(i) ? 'O.gK.rK.gKrr' : 'O.gK.rk.gK.r', t, 0.5); pat(c, 'D.....d.....', t, 0.42); } if (sec >= 2) pat(c, 'q.jq.jq.jqjj', t, 0.16); if (i === 0 && sec > 0) { const m = [0, T.A, T.B, T.C, T.A][sec]; c.line(sec & 1 ? 'dae' : 'hae', m, t, 0.75, { tr: sec === 3 ? 0 : 0 }); if (sec >= 2) { c.mel('gaya', m, t, 0.5, sec === 3 ? -12 : 0); c.line(sec & 1 ? 'hae' : 'dae', m, t + 0.04, 0.46, { tr: sec === 3 ? -12 : 0 }); } if (sec === 3) c.line('tps', m, t, 0.18); } if (c.rnd() < 0.6) c.hit('chime', t + c.rnd() * 10 * c.u, 0.5, { r: 1.335 });
    },
  },
};
function last(i) { return i === 3; }
