// 속성창에서 바로 고르는 간단한 글자 효과. 수치는 글자 크기(1em) 기준이다
const fill = { k: 'fill', c: '@' };
const stroke = (c, w, o) => ({ k: 'stroke', c, w, ...o });
const sh = (c, x, y, b, o) => ({ k: 'sh', c, x, y, b, ...o });
export const QUICK_FX = [
  ['none', '효과 없음', null],
  ['outline', '흰 외곽선', { layers: [sh('#00000040', 0, 0.03, 0.05, { w: 0.08 }), stroke('#ffffff', 0.08), fill] }],
  ['outline-dark', '검은 외곽선', { layers: [stroke('#111111', 0.08), fill] }],
  ['double', '두 겹 외곽선', { layers: [stroke('#111111', 0.14), stroke('#ffffff', 0.08), fill] }],
  ['shadow', '부드러운 그림자', { layers: [sh('#00000066', 0.02, 0.06, 0.08), fill] }],
  ['drop', '또렷한 그림자', { layers: [sh('#0000004d', 0.06, 0.06, 0), fill] }],
  ['block', '입체', { layers: [{ k: 'ext', c: '#1c1c1f', x: 0.09, y: 0.1 }, fill] }],
  ['echo', '메아리', { layers: [{ ...fill, x: 0.14, y: 0.14, o: 0.22 }, { ...fill, x: 0.07, y: 0.07, o: 0.45 }, fill] }],
  ['hollow', '속 빈 글자', { layers: [stroke('@', 0.022, { cut: true })] }],
  ['splice', '어긋난 외곽선', { layers: [{ ...fill, x: 0.05, y: 0.05, o: 0.45 }, stroke('#1c1c1f', 0.012, { cut: true })] }],
  ['neon', '네온', { layers: [sh('@', 0, 0, 0.3, { n: 2, o: 0.7 }), sh('@', 0, 0, 0.11, { n: 2 }), stroke('@', 0.02), { ...fill, c: '#ffffff' }] }],
  ['glitch', '글리치', { layers: [{ ...fill, c: '#00e5ff', x: -0.035, y: 0.01, m: 'multiply' }, { ...fill, c: '#ff2d6f', x: 0.035, y: -0.01, m: 'multiply' }, fill] }],
  ['box', '배경 상자', { layers: [fill], box: { k: 'rect', c: '#ffe14d', px: 0.35, py: 0.1, r: 0.06 } }],
  ['pill', '알약 배경', { layers: [fill], box: { k: 'rect', c: '#e4edff', px: 0.55, py: 0.16, r: 0.9 } }],
  ['line', '줄마다 배경', { layers: [fill], box: { k: 'line', c: '#ffd6e6', lx: 0.22, r: 0.1 } }],
  ['marker', '형광펜 밑줄', { layers: [fill], box: { k: 'marker', c: '#fff06b' } }],
];
