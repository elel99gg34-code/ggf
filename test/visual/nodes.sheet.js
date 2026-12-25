// 요소 종류별 모음: 붓, 선, 표·차트·QR·바코드, 액자, 필터
import { make } from '../../src/renderer/js/core/doc.js';
import { registerFonts, loadFontsFor } from '../../src/renderer/js/core/fonts.js';
import { drawNode } from '../../src/renderer/js/core/render.js';
import { BRUSHES } from '../../src/renderer/js/core/brushes.js';
import { CAPS, DASHES, LINE_KINDS } from '../../src/renderer/js/core/lines.js';
import { CHART_KINDS } from '../../src/renderer/js/core/widgets.js';
import { FRAMES } from '../../src/renderer/js/core/frames.js';
import { FILTERS } from '../../src/renderer/js/core/filters.js';
import { assetFromCanvas } from '../../src/renderer/js/core/assets.js';
import { samplePhoto } from './sample.js';

export default async function run(root) {
  registerFonts('fonts/');
  await loadFontsFor([{ font: 'Pretendard', weight: 700 }, { font: 'IBM Plex Sans KR', weight: 500 }]);
  const only = new URLSearchParams(location.search).get('only') || (typeof ONLY === 'string' ? ONLY : '');
  const section = (title, cols) => { const h = document.createElement('h3'); h.textContent = title; const d = document.createElement('div'); d.style.cssText = `display:grid;grid-template-columns:repeat(${cols},1fr);gap:12px`; root.append(h, d); return d; };
  const cell = (host, n, W, H, label, bg = '#ffffff') => {
    const S = 2; const c = Object.assign(document.createElement('canvas'), { width: W * S, height: H * S }); c.style.cssText = `width:${W}px;height:${H}px;display:block;border:1px solid #e3e5ea`;
    const g = c.getContext('2d'); g.scale(S, S); g.fillStyle = bg; g.fillRect(0, 0, W, H); const t = performance.now();
    drawNode(g, { ...n, x: (W - n.w) / 2, y: (H - n.h) / 2 }, { S, cache: null, exact: true }); const ms = Math.round(performance.now() - t);
    const box = document.createElement('div'); box.append(c, `${label} · ${ms}ms`); host.append(box);
  };
  const show = (k) => !only || only === k;
  if (show('brush')) {
    const d = section('붓', 5); const flat = []; for (let i = 0; i <= 60; i++) { const t = i / 60; flat.push(20 + t * 200, 50 + Math.sin(t * 7) * 28, 0.35 + 0.5 * Math.sin(t * Math.PI)); }
    for (const [id, name] of Object.entries(BRUSHES)) cell(d, make.draw(id, { w: 240, h: 100, bw: 240, bh: 100, size: { pixel: 8, spray: 16, stamp: 16, highlighter: 14, neon: 6, pencil: 5 }[id] || 9, color: id === 'neon' ? '#ff2fb0' : id === 'highlighter' ? '#ffe600' : '#e8431f', strokes: [flat], pressure: true }), 270, 120, name, id === 'neon' ? '#15131f' : '#ffffff');
  }
  if (show('line')) {
    const d = section('선', 6);
    for (const [k, name] of Object.entries(LINE_KINDS)) cell(d, make.line(0, 0, 180, 50, { kind: k, bend: 0.25, stroke: { c: '#1c1c1f', w: 5 }, cap2: 'tri' }), 230, 100, name);
    for (const [k, name] of Object.entries(DASHES)) cell(d, make.line(0, 0, 180, 0, { stroke: { c: '#257de0', w: 6, dash: k } }), 230, 60, name);
    for (const [k, name] of Object.entries(CAPS)) cell(d, make.line(0, 0, 160, 0, { stroke: { c: '#e8431f', w: 6 }, cap1: k, cap2: k }), 230, 60, name);
  }
  if (show('widget')) {
    const d = section('표·차트·코드', 3);
    const t = make.table(4, 3, { w: 400, h: 230, size: 20 }); [['메뉴', '가격', '비고'], ['아메리카노', '4,500원', '따뜻하게'], ['카페라떼', '5,000원', ''], ['수제 레몬에이드', '6,200원', '여름 한정으로 판매해요']].forEach((r, i) => r.forEach((c, j) => { t.cells[i][j] = { t: c }; }));
    cell(d, t, 440, 270, '표');
    const data = [{ label: '1월', value: 1240 }, { label: '2월', value: 1810 }, { label: '3월', value: 1530 }, { label: '4월', value: 2360 }, { label: '5월', value: 2790 }];
    for (const [k, name] of Object.entries(CHART_KINDS)) cell(d, make.chart(k, { data, title: '월별 방문자', w: 400, h: 260 }), 440, 300, name);
    cell(d, make.chart('donut', { data: Array.from({ length: 11 }, (_, i) => ({ label: `항목 ${i + 1}`, value: 30 - i * 2 })), w: 400, h: 260 }), 440, 300, '도넛(11개)');
    for (const s of ['square', 'dot', 'round']) cell(d, make.qr('https://example.com/menu', { style: s, w: 200, h: 200 }), 440, 230, `QR ${s}`);
    cell(d, make.barcode('8801234567893', { format: 'EAN13' }), 440, 200, '바코드 EAN13'); cell(d, make.barcode('GGF-2026', {}), 440, 200, '바코드 CODE128'); cell(d, make.barcode('123', { format: 'EAN13' }), 440, 200, '바코드 잘못된 값');
  }
  if (show('frame')) {
    const d = section('액자', 6); const a = assetFromCanvas(samplePhoto(900, 700), '표본', { alpha: false });
    for (const [k, F] of Object.entries(FRAMES)) { const h = F.ratio >= 1 ? 190 / F.ratio : 190; cell(d, make.image(a.id, { frame: k, w: h * F.ratio, h }), 230, 230, F.name, '#eef0f4'); }
    for (const s of ['heart', 'arch', 'ellipse', 'blob', 'ring', 'cloud', 'star']) cell(d, make.image(a.id, { mask: { shape: s, p: {} }, w: 180, h: 180, stroke: s === 'heart' ? { c: '#ff5a3c', w: 6 } : null }), 230, 230, `모양 ${s}`);
    cell(d, make.image(null, { mask: { shape: 'arch', p: {} }, w: 140, h: 180 }), 230, 230, '빈 액자');
    cell(d, make.image(a.id, { w: 180, h: 120, shadow: { x: 0, y: 10, b: 24, c: '#00000066' }, erase: [{ size: 30, bw: 180, bh: 120, soft: true, pts: [10, 10, 60, 60, 100, 30] }] }), 230, 230, '그림자+지우개');
  }
  if (show('filter')) {
    const d = section('필터', 6); const a = assetFromCanvas(samplePhoto(900, 700), '표본', { alpha: false });
    cell(d, make.image(a.id, { w: 225, h: 160 }), 230, 165, '원본');
    for (const f of FILTERS) cell(d, make.image(a.id, { w: 225, h: 160, filter: f.id }), 230, 165, f.name);
    for (const [k, v] of [['br', 60], ['ct', 60], ['ex', 50], ['hl', -80], ['sd', 80], ['st', -100], ['vb', 100], ['tp', 80], ['tn', 80], ['hu', 120], ['fd', 100], ['sh', 100], ['bl', 40], ['vg', 100], ['gr', 100]]) cell(d, make.image(a.id, { w: 225, h: 160, adj: { [k]: v } }), 230, 165, `${k} ${v}`);
  }
}
