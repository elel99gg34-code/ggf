// 오른쪽 ‘속성’: 고른 요소에 맞는 설정만 보여 준다.
// 요소의 종류나 구조가 바뀌면 새로 만들고, 값만 바뀌면 이미 있는 부품의 값만 고친다.
import { ADJUST, FILTERS, applyFilters } from '../core/filters.js';
import { BARCODE_FORMATS, CHART_COLORS, CHART_KINDS } from '../core/widgets.js';
import { BRUSHES, STAMPS } from '../core/brushes.js';
import { CAPS, DASHES, LINE_KINDS } from '../core/lines.js';
import { FRAMES } from '../core/frames.js';
import { PARAM_INFO, SHAPES } from '../core/shapes.js';
import { isNone, mainColor } from '../core/fill.js';
import { fontInfo } from '../core/fonts.js';
import { TYPE_NAME, make, nodeLabel, scaleNode, walk } from '../core/doc.js';
import { applySpan } from '../core/text.js';
import { vectorColors } from '../core/vector.js';
import { nodeBounds, unionBounds } from '../core/geometry.js';
import { getAsset, load } from '../core/assets.js';
import { countColors, recolor } from '../core/recolor.js';
import { debounce, makeCanvas } from '../core/util.js';
import { removeBackground } from '../editor/tools/photo.js';
import { PHOTO_SHAPES } from '../data/elements.js';
import { QUICK_FX } from '../data/quick-fx.js';
import { btn, iconBtn, iconToggle, number, row, section, segmented, select, slider, swatch, textField, toggle } from './controls.js';
import { openColorPicker } from './colorpicker.js';
import { clear, closePopovers, h, popover, popoverOpen } from './dom.js';
import { byId, usable } from './commands.js';
import { fontButton } from './fontpicker.js';
import { ic } from './icons.js';
import { later, nodeThumb } from './thumbs.js';

const BLENDS = [['', '보통'], ['multiply', '곱하기'], ['screen', '스크린'], ['overlay', '오버레이'], ['darken', '어둡게'], ['lighten', '밝게'], ['color-dodge', '색 닷지'], ['color-burn', '색 번'], ['soft-light', '소프트 라이트'], ['hard-light', '하드 라이트'], ['difference', '차이'], ['hue', '색조'], ['saturation', '채도'], ['color', '색상'], ['luminosity', '광도']];
const WEIGHTS = { 100: '아주 얇게', 200: '더 얇게', 300: '얇게', 400: '보통', 500: '중간', 600: '조금 굵게', 700: '굵게', 800: '더 굵게', 900: '아주 굵게' };
const near = (list, v) => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));

export function createInspector(app) {
  const { store } = app; const root = h('div.inspector'); let live = []; let who = null; let shape = null;
  const sel = () => store.selected; const one = () => store.single;
  const get = (k, d) => { const v = sel()[0]?.[k]; return v === undefined || v === null ? d : v; };
  const patch = (change, label, opt) => store.patch(store.sel, change, label, opt);
  /** 값이 바뀌면 다시 읽어 채울 부품으로 등록한다 */
  const bind = (c, read) => { live.push(() => c.set(read())); return c; };

  // ── 자주 쓰는 부품 ──
  const slide = (label, read, write, o = {}) => bind(slider({ label, value: read(), onStart: () => store.begin(o.log || label), onEnd: () => store.end(), onChange: write, ...o }), read).el;
  const color = (label, read, write, o = {}) => bind(swatch({ label, title: o.title || label, value: read(), open: (b) => openColorPicker(b, { value: read(), side: 'left', title: o.title || label, fills: o.fills, none: o.none, alpha: o.alpha, onChange: write, onClose: () => setTimeout(update) }) }), read).el;
  const pick = (label, values, read, write) => bind(select({ label, values, value: read(), onChange: write }), read).el;
  const flag = (label, read, write) => bind(toggle({ label, value: read(), onChange: write }), read).el;
  const cmd = (id, o = {}) => { const c = byId[id]; const b = iconBtn(o.icon || c.icon, c.label, () => app.run(id), { key: c.key, size: 17 }); live.push(() => { b.disabled = !usable(app, id); }); return b; };
  /** 색 견본을 늘어놓고 누른 색만 바꾼다 */
  const palette = (colors, change) => h('div.pal', colors.slice(0, 24).map((c0) => {
    let c = c0; const s = swatch({ title: `${c0.toUpperCase()} 바꾸기`, value: c, open: (b) => openColorPicker(b, { value: c, title: '색 바꾸기', side: 'left', onChange: (v) => { change(c, v.toLowerCase()); c = v.toLowerCase(); s.set(c); }, onClose: () => setTimeout(update) }) }); return s.el;
  }));
  const tiles = (list, on, draw, choose, cls = '') => { const bs = list.map(([id, name]) => { const b = h('button.pick', { type: 'button', title: name, 'aria-label': name, onclick: () => choose(id) }); later(() => { b.append(draw(id)); }); return [id, b]; }); const mark = () => { const v = on(); for (const [id, b] of bs) { b.classList.toggle('on', id === v); b.setAttribute('aria-pressed', id === v); } }; mark(); live.push(mark); return h('div.picks', { class: cls }, bs.map(([, b]) => b)); };

  // ── 위치·투명도·테두리 ──
  const place = () => {
    const box = () => { const l = sel(); if (!l.length) return { x: 0, y: 0, w: 0, h: 0 }; return l.length === 1 ? l[0] : unionBounds(l.map((n) => nodeBounds(n))); };
    const move = (k) => (v) => { const d = v - box()[k]; patch((n) => ({ [k]: n[k] + d }), '옮기기', { merge: `m${k}` }); };
    const size = (k) => (v) => {
      const b = box(); const f = v / Math.max(0.01, b[k]); if (!(f > 0)) return; const many = store.sel.length > 1;
      patch((n) => {
        if (n.type === 'text' && k === 'w' && !many && !n.vertical && !n.bend) return { autoW: false, w: v };
        if (many || ['group', 'svg', 'qr', 'text'].includes(n.type)) { const { id: _id, x: _x, y: _y, ...m } = scaleNode({ ...n, x: 0, y: 0 }, f); return { ...m, x: b.x + (n.x - b.x) * f, y: b.y + (n.y - b.y) * f }; }
        return { [k]: v };
      }, '크기 바꾸기', { merge: `s${k}` });
    };
    const num = (label, k, write, title, min) => bind(number({ label, value: box()[k], digits: 1, min, title, onChange: write }), () => box()[k]).el; const line = one()?.type === 'line';
    return section('위치와 크기', [
      h('div.grid2', num('X', 'x', move('x'), '가로 위치'), num('Y', 'y', move('y'), '세로 위치'), !line && num('W', 'w', size('w'), '너비', 1), !line && num('H', 'h', size('h'), '높이', 1)),
      !line && one() && row(bind(number({ label: '회전', value: get('rot', 0), unit: '°', digits: 1, title: '회전 각도', onChange: (v) => patch({ rot: ((v % 360) + 360) % 360 }, '회전', { merge: 'rot' }) }), () => get('rot', 0)).el, cmd('rotateLeft'), cmd('rotateRight'), cmd('flipX'), cmd('flipY')),
    ], { id: 'place' });
  };
  const effects = () => {
    const u = app.unit; const sh = () => get('shadow'); const set = (o) => patch((n) => ({ shadow: { x: 0, y: 10 * u, b: 24 * u, c: '#00000059', ...n.shadow, ...o } }), '그림자', { merge: 'shadow' });
    return section('투명도와 그림자', [
      slide('불투명도', () => Math.round(get('opacity', 1) * 100), (v) => patch({ opacity: v / 100 }, '불투명도', { merge: 'op' }), { unit: '%', def: 100 }),
      pick('섞는 방식', BLENDS, () => get('blend', ''), (v) => patch({ blend: v || undefined }, '섞는 방식')),
      flag('그림자', () => !!sh(), (v) => { if (v) set({}); else patch({ shadow: undefined }, '그림자 없애기'); }),
      sh() && [
        color('그림자 색', () => sh()?.c, (c) => set({ c })),
        slide('흐림', () => Math.round((sh()?.b || 0) / u), (v) => set({ b: v * u }), { log: '그림자' }),
        slide('가로 이동', () => Math.round((sh()?.x || 0) / u), (v) => set({ x: v * u }), { min: -100, def: 0, log: '그림자' }),
        slide('세로 이동', () => Math.round((sh()?.y || 0) / u), (v) => set({ y: v * u }), { min: -100, def: 0, log: '그림자' }),
      ],
    ], { id: 'effects' });
  };
  const outline = (title = '테두리') => {
    const s = () => get('stroke'); const set = (o) => patch((n) => ({ stroke: { c: '#1c1c1f', w: Math.max(1, Math.round(6 * app.unit)), ...n.stroke, ...o } }), '테두리', { merge: 'stroke' });
    return section(title, [
      flag('테두리 그리기', () => !!s(), (v) => { if (v) set({}); else patch({ stroke: null }, '테두리 없애기'); }),
      s() && [color('테두리 색', () => s()?.c, (c) => set({ c }), { fills: true }), slide('굵기', () => s()?.w || 0, (v) => set({ w: v }), { min: 1, max: Math.round(80 * app.unit), curve: 1.6, log: '테두리' }), pick('선 종류', Object.entries(DASHES), () => s()?.dash || 'solid', (v) => set({ dash: v === 'solid' ? undefined : v }))],
    ], { id: 'stroke' });
  };
  const filling = (label = '채우기') => color(label, () => get('fill', 'none'), (c) => patch({ fill: c }, '색 바꾸기', { merge: 'fill' }), { fills: true, none: true });

  // ── 글자 ──
  /** 지금 서식: 편집 중에 일부를 골랐으면 그 부분의 서식 */
  const cur = () => { const n = sel().find((k) => k.type === 'text') || {}; return app.text.active && app.text.id === n.id ? { ...n, ...app.text.current() } : n; };
  const text = () => {
    const st = (p, label, merge) => app.styleText(p, label, merge); const bump = (d) => patch((n) => ({ size: Math.max(4, Math.round(n.size + d * Math.max(1, n.size * 0.06))) }), '글자 크기', { merge: 'size' });
    const font = bind(fontButton(app, { value: cur().font, side: 'left', onChange: (f) => st({ font: f }, '글꼴') }), () => cur().font);
    const weights = h('div.grow'); const drawW = () => { const w = fontInfo(cur().font)?.weights || [400]; const list = w.length > 1 ? w : [400, 700]; const now = near(list, cur().weight || 400); const k = `${list}|${now}`; if (weights.dataset.k === k) return; weights.dataset.k = k; clear(weights, select({ title: '굵기', value: now, values: list.map((v) => [v, WEIGHTS[v] || String(v)]), onChange: (v) => st({ weight: v }, '굵기') }).el); }; drawW(); live.push(drawW);
    const size = bind(number({ value: get('size', 60), min: 4, max: 4000, digits: 1, title: '글자 크기', onChange: (v) => patch({ size: v }, '글자 크기', { merge: 'size' }) }), () => get('size', 60)).el;
    const tog = (icon, name, k, key) => bind(iconToggle(icon, name, !!cur()[k], (v) => st({ [k]: v || undefined }, name), { key, size: 17 }), () => !!cur()[k]).el; const n = one();
    const back = (c) => { const hl = isNone(c) ? undefined : c; const [a, b] = app.text.active ? app.text.range : [0, 0]; if (a !== b) st({ hl }, '형광펜', 'hl'); else patch((q) => ({ spans: applySpan(q.spans, 0, q.text.length, { hl }) }), '형광펜', { merge: 'hl' }); };
    return section('글자', [
      font.el, row(weights, h('div.stepper', iconBtn('minus', '글자 작게', () => bump(-1), { size: 14 }), size, iconBtn('plus', '글자 크게', () => bump(1), { size: 14 }))),
      h('div.row.tight', bind(iconToggle('bold', '굵게', (cur().weight || 400) >= 600, () => app.run('bold'), { key: 'Ctrl+B', size: 17 }), () => (cur().weight || 400) >= 600).el, tog('italic', '기울임', 'italic', 'Ctrl+I'), tog('underline', '밑줄', 'underline', 'Ctrl+U'), tog('strikethrough', '취소선', 'strike', 'Ctrl+Shift+X'), bind(iconToggle('case-upper', '영문 대문자로', !!get('caps'), (v) => patch({ caps: v || undefined }, '영문 대문자로'), { size: 17 }), () => !!get('caps')).el),
      row(color('글자색', () => cur().fill, (c) => st({ fill: c }, '글자색', 'tcolor'), { fills: true }), color('형광펜', () => cur().hl || 'none', back, { none: true, title: '글자 뒤에 칠하는 색' })),
      bind(segmented({ icons: true, value: get('align', 'left'), values: [['left', 'text-align-start', '왼쪽 정렬'], ['center', 'text-align-center', '가운데 정렬'], ['right', 'text-align-end', '오른쪽 정렬']], onChange: (v) => patch({ align: v }, '글자 정렬') }), () => get('align', 'left')).el,
      slide('자간', () => Math.round(get('ls', 0) * 100), (v) => patch({ ls: v / 100 }, '자간', { merge: 'ls' }), { min: -20, def: 0 }),
      slide('행간', () => get('lh', 1.3), (v) => patch({ lh: v }, '행간', { merge: 'lh' }), { min: 0.7, max: 3, step: 0.05 }),
      n && !n.vertical && slide('휘기', () => Math.round(get('bend', 0)), (v) => patch({ bend: v || undefined, ...(v && { autoW: true }) }, '글자 휘기', { merge: 'bend' }), { min: -100, def: 0 }),
      !get('bend') && flag('세로로 쓰기', () => !!get('vertical'), (v) => patch({ vertical: v || undefined, autoW: true }, '세로로 쓰기')),
    ], { id: 'text' });
  };
  const textEffects = () => {
    const n = sel()[0]; const colors = countColors(n.fx).filter((c) => c.length > 1); const now = () => { const fx = JSON.stringify(sel()[0]?.fx || null); return QUICK_FX.find(([, , f]) => JSON.stringify(f) === fx)?.[0]; };
    return section('글자 효과', [
      tiles(QUICK_FX, now, (id) => nodeThumb(make.text('가나', { font: n.font, weight: n.weight, size: 60, fill: mainColor(n.fill, '#1c1c1f') === '#ffffff' ? '#ff5a3c' : mainColor(n.fill, '#1c1c1f'), fx: QUICK_FX.find(([k]) => k === id)[2] }), 52, 40, { pad: 5, max: 0.3 }), (id) => patch({ fx: structuredClone(QUICK_FX.find(([k]) => k === id)[2]) }, '글자 효과'), 'four light'),
      colors.length > 0 && [h('span.field-label', '효과 색'), palette(colors, (a, b) => patch((q) => ({ fx: recolor(q.fx, a, b) }), '효과 색', { merge: 'fxc' }))],
      btn('텍스트 디자인 100종 보기', () => app.openLeft('text'), { icon: 'type', wide: true }),
    ], { id: 'fx' });
  };

  // ── 도형·선·그림 ──
  const paramSliders = (list, read, write) => Object.keys(list).filter((k) => PARAM_INFO[k]).map((k) => { const i = PARAM_INFO[k]; const f = i.pct ? 100 : 1; return slide(i.label, () => Math.round(read(k) * f), (v) => write(k, v / f), { min: Math.round(i.min * f), max: Math.round(i.max * f), step: i.pct ? 1 : i.step, unit: i.pct ? '%' : i.unit || '', log: i.label }); });
  const shapePart = () => {
    const n = one(); const def = n && SHAPES[n.shape]; const all = () => popover(root.querySelector('.shape-now'), h('div.shape-pop', tiles(Object.entries(SHAPES).map(([id, s]) => [id, s.name]), () => one()?.shape, (id) => nodeThumb(make.shape(id, { fill: '#8d8d96' }), 40, 40, { pad: 5 }), (id) => { patch({ shape: id, p: {} }, '도형 바꾸기'); closePopovers(); }, 'six')), { side: 'left', onClose: () => setTimeout(update) });
    return section('도형', [filling(), n && h('button.select.shape-now', { type: 'button', onclick: all }, h('span.select-text', `모양: ${def?.name || n.shape}`), ic('chevron-down', 14)), def && paramSliders(def.p || {}, (k) => one()?.p[k] ?? def.p[k], (k, v) => patch((q) => ({ p: { ...q.p, [k]: v } }), PARAM_INFO[k].label, { merge: `p${k}` }))], { id: 'shape' });
  };
  const linePart = () => {
    const s = () => get('stroke', { c: '#1c1c1f', w: 6 }); const set = (o) => patch((n) => ({ stroke: { ...n.stroke, ...o } }), '선 모양', { merge: 'stroke' }); const cap = (label, k) => pick(label, Object.entries(CAPS), () => get(k, 'none'), (v) => patch({ [k]: v }, '선 끝 모양'));
    return section('선', [color('선 색', () => s().c, (c) => set({ c }), { fills: true }), slide('굵기', () => s().w, (v) => set({ w: v }), { min: 1, max: Math.round(80 * app.unit), curve: 1.6, log: '선 굵기' }), pick('모양', Object.entries(LINE_KINDS), () => get('kind', 'straight'), (v) => patch((n) => ({ kind: v, bend: v === 'curve' ? n.bend || 0.25 : n.bend }), '선 모양')), pick('선 종류', Object.entries(DASHES), () => s().dash || 'solid', (v) => set({ dash: v === 'solid' ? undefined : v })), cap('시작 끝', 'cap1'), cap('마지막 끝', 'cap2'), get('kind') === 'curve' && slide('휘는 정도', () => Math.round(get('bend', 0) * 100), (v) => patch({ bend: v / 100 }, '휘는 정도', { merge: 'bend' }), { min: -100, def: 0 })], { id: 'line' });
  };
  const drawPart = () => section('그림', [
    color('색', () => get('color'), (c) => patch({ color: c }, '색 바꾸기', { merge: 'fill' })), pick('붓 종류', Object.entries(BRUSHES), () => get('brush'), (v) => patch({ brush: v }, '붓 바꾸기')), get('brush') === 'stamp' && pick('도장 모양', STAMPS, () => get('stamp', 'star'), (v) => patch({ stamp: v }, '도장 모양')),
    slide('굵기', () => get('size', 12), (v) => patch({ size: v }, '붓 굵기', { merge: 'size' }), { min: 1, max: Math.round(200 * app.unit), curve: 1.8 }),
  ], { id: 'draw' });
  const vectorPart = () => {
    const n = one(); if (!n) return null;
    if (n.ref.startsWith('lu:')) return section('아이콘', [color('아이콘 색', () => get('fill'), (c) => patch({ fill: c }, '색 바꾸기', { merge: 'fill' })), slide('선 굵기', () => get('sw', 2), (v) => patch({ sw: v }, '선 굵기', { merge: 'sw' }), { min: 0.5, max: 4, step: 0.25 })], { id: 'icon' });
    const base = vectorColors(n.ref); const s = base.map((c0) => { const read = () => one()?.colors?.[c0] || c0; return bind(swatch({ title: '스티커 색 바꾸기', value: read(), open: (b) => openColorPicker(b, { value: read(), side: 'left', title: '스티커 색 바꾸기', onChange: (c) => patch((q) => ({ colors: { ...q.colors, [c0]: c } }), '스티커 색', { merge: `v${c0}` }) }) }), read).el; });
    return section('스티커 색', [h('div.pal', s), Object.keys(n.colors || {}).length > 0 && btn('원래 색으로', () => patch({ colors: {} }, '원래 색으로'), { icon: 'rotate-ccw', small: true })], { id: 'sticker' });
  };

  // ── 사진 ──
  const shots = new Map(); // 사진 id → 작은 원본
  async function shot(id) { if (!shots.has(id)) { const a = getAsset(id); if (!a) return null; await load(a).catch(() => null); if (!a.src) return null; const c = makeCanvas(96, 72); const s = Math.max(96 / a.w, 72 / a.h); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(a.src, (96 - a.w * s) / 2, (72 - a.h * s) / 2, a.w * s, a.h * s); shots.set(id, c); if (shots.size > 12) shots.delete(shots.keys().next().value); } return shots.get(id); }
  const photoPart = () => {
    const n = one(); if (!n) return null; const swap = () => app.pickPhotoFor(n.id);
    if (!n.asset) return section('사진 틀', [btn('사진 넣기', swap, { icon: 'image-plus', main: true, wide: true }), h('p.note', '사진을 끌어다 놓아도 틀에 맞게 들어가요.')], { id: 'photo' });
    return section('사진', [h('div.grid2.photo-acts', btn('사진 바꾸기', swap, { icon: 'image-up' }), btn('자르기', () => app.setTool('crop'), { icon: 'crop' }), btn('배경 제거', () => removeBackground(app, one()), { icon: 'x-bgremove' }), btn('배경으로', () => app.run('toBackground'), { icon: 'wallpaper' })), btn('사진 도구 모두 보기', () => app.openLeft('tools', '사진'), { icon: 'layout-grid', wide: true })], { id: 'photo' });
  };
  const photoShape = () => {
    const n = one(); if (!n) return null; const same = (a, b) => JSON.stringify(a || {}) === JSON.stringify(b || {}); const now = () => { const q = one(); if (!q || q.frame) return null; if (!q.mask || (q.mask.shape === 'rect' && q.mask.p?.r !== undefined)) return -1; return PHOTO_SHAPES.findIndex(([s, p]) => s === q.mask.shape && same(p, q.mask.p)); };
    const shapes = [[-1, '네모'], ...PHOTO_SHAPES.map(([, , name], i) => [i, name])]; const r = () => { const q = one(); return Math.round((q?.mask?.shape === 'rect' && q.mask.p?.r) * 100 || 0); };
    return section('모양과 액자', [
      !n.frame && (!n.mask || n.mask.shape === 'rect') && slide('모서리 둥글기', r, (v) => patch({ mask: v ? { shape: 'rect', p: { r: v / 100 } } : null }, '모서리 둥글기', { merge: 'mr' }), { unit: '%', def: 0 }),
      tiles(shapes, now, (i) => nodeThumb(make.shape(i < 0 ? 'rect' : PHOTO_SHAPES[i][0], { w: 40 * Math.min(1, i < 0 ? 1 : PHOTO_SHAPES[i][3]), h: 40 / Math.max(1, i < 0 ? 1 : PHOTO_SHAPES[i][3]), p: (i >= 0 && PHOTO_SHAPES[i][1]) || {}, fill: '#8d8d96' }), 34, 34, { pad: 4 }), (i) => patch({ frame: null, mask: i < 0 ? null : { shape: PHOTO_SHAPES[i][0], ...(PHOTO_SHAPES[i][1] && { p: PHOTO_SHAPES[i][1] }) } }, '사진 모양'), 'six'),
      pick('액자', [['', '없음'], ...Object.entries(FRAMES).map(([id, f]) => [id, f.name])], () => get('frame', ''), (v) => patch({ frame: v || null, mask: null, frameColor: undefined }, '액자')),
      n.frame && color('액자 색', () => get('frameColor') || FRAMES[one()?.frame]?.color, (c) => patch({ frameColor: c }, '액자 색', { merge: 'fc' })),
    ], { id: 'photo-shape' });
  };
  const photoFilters = () => {
    const n = one(); if (!n?.asset) return null; const { asset } = n; const list = [['', '원본'], ...FILTERS.map((f) => [f.id, f.name])];
    const grid = h('div.filters', list.map(([id, name]) => { const pic = h('span.filter-pic'); const b = h('button.filter', { type: 'button', title: name, onclick: () => patch({ filter: id || null, fstr: 100 }, '필터') }, pic, h('span', name)); later(async () => { const s = await shot(asset); if (s) pic.append(id ? applyFilters(s, { filter: id, fstr: 100, adj: {} }, 0.1) : (() => { const c = makeCanvas(s.width, s.height); c.getContext('2d').drawImage(s, 0, 0); return c; })()); }); live.push(() => b.classList.toggle('on', get('filter', '') === id)); return b; }));
    for (const f of live.slice(-list.length)) f(); return section(`필터 ${FILTERS.length}가지`, [n.filter && slide('필터 세기', () => get('fstr', 100), (v) => patch({ fstr: v }, '필터 세기', { merge: 'fstr' }), { unit: '%', def: 100 }), grid], { id: 'filter' });
  };
  const photoAdjust = () => {
    const n = one(); if (!n?.asset) return null; const changed = () => Object.values(one()?.adj || {}).some(Boolean); const back = btn('보정 되돌리기', () => patch({ adj: {} }, '보정 되돌리기'), { icon: 'rotate-ccw', small: true }); live.push(() => { back.disabled = !changed(); }); back.disabled = !changed();
    return section(`보정 ${ADJUST.length}가지`, [ADJUST.map((a) => slide(a.label, () => one()?.adj?.[a.key] || 0, (v) => patch((q) => ({ adj: { ...q.adj, [a.key]: v || undefined } }), a.label, { merge: `a${a.key}` }), { min: a.min, max: a.max, def: 0 })), back], { id: 'adjust' });
  };

  // ── 표·차트·코드 ──
  const tablePart = () => {
    const n = one(); if (!n) return null; const fit = (a, k) => { const b = Array.from({ length: k }, (_, i) => a?.[i] ?? 1 / k); const t = b.reduce((x, y) => x + y, 0); return b.map((v) => v / t); };
    const resize = (rows, cols) => patch((q) => { const cw = q.w / q.cols; const rh = q.h / q.rows; return { rows, cols, w: cw * cols, h: rh * rows, cells: Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_v, c) => q.cells[r]?.[c] || { t: '' })), ...(q.cw && { cw: fit(q.cw, cols) }), ...(q.rh && { rh: fit(q.rh, rows) }) }; }, '표 줄과 칸', { merge: 'rc' });
    return [section('표', [
      row(bind(number({ label: '줄', value: n.rows, min: 1, max: 60, onChange: (v) => resize(Math.round(v), one().cols) }), () => get('rows')).el, bind(number({ label: '칸', value: n.cols, min: 1, max: 30, onChange: (v) => resize(one().rows, Math.round(v)) }), () => get('cols')).el),
      h('p.note', '칸을 두 번 누르면 글을 쓰고, Tab으로 다음 칸으로 가요.'),
      bind(fontButton(app, { value: n.font, side: 'left', onChange: (f) => app.styleText({ font: f }, '글꼴') }), () => get('font')).el, slide('글자 크기', () => get('size'), (v) => patch({ size: v }, '글자 크기', { merge: 'size' }), { min: 4, max: Math.round(160 * app.unit), curve: 1.5 }),
      bind(segmented({ icons: true, value: n.align, values: [['left', 'text-align-start', '왼쪽 정렬'], ['center', 'text-align-center', '가운데 정렬'], ['right', 'text-align-end', '오른쪽 정렬']], onChange: (v) => patch({ align: v }, '글자 정렬') }), () => get('align')).el,
    ], { id: 'table' }), section('표 색', [
      flag('첫 줄을 제목으로', () => !isNone(get('head', 'none')), (v) => patch({ head: v ? '#2b2f38' : 'none' }, '제목 줄')), !isNone(n.head ?? 'none') && row(color('제목 줄', () => get('head'), (c) => patch({ head: c }, '표 색', { merge: 'head' }), { fills: true }), color('제목 글자', () => get('headColor'), (c) => patch({ headColor: c }, '표 색', { merge: 'headc' }))),
      row(color('칸', () => get('fill'), (c) => patch({ fill: c }, '표 색', { merge: 'fill' }), { fills: true, none: true }), color('글자', () => get('color'), (c) => patch({ color: c }, '표 색', { merge: 'color' }))),
      row(color('번갈아', () => get('zebra', 'none'), (c) => patch({ zebra: isNone(c) ? null : c }, '표 색', { merge: 'zebra' }), { none: true, title: '한 줄씩 번갈아 칠하는 색' }), color('선', () => get('line')?.c || 'none', (c) => patch((q) => ({ line: { w: 2, ...q.line, c } }), '표 색', { merge: 'line' }))),
      slide('선 굵기', () => get('line')?.w || 0, (v) => patch((q) => ({ line: { c: '#c9ccd3', ...q.line, w: v } }), '표 선 굵기', { merge: 'lw' }), { max: Math.round(20 * app.unit), step: 0.5 }),
    ], { id: 'table-color' })];
  };
  const chartPart = () => {
    const n = one(); if (!n) return null; const pie = ['pie', 'donut'].includes(n.kind); const list = h('div.data-list'); const setData = (fn, label = '차트 숫자', merge) => patch((q) => ({ data: fn(q.data) }), label, { merge });
    const colorsOf = () => one()?.colors || CHART_COLORS; const setColor = (i, c) => patch((q) => { const a = [...(q.colors || CHART_COLORS)]; a[i] = c; return { colors: a }; }, '차트 색', { merge: `cc${i}` });
    const line = (d, i) => { const name = textField({ value: d.label, placeholder: '이름', onChange: (v) => setData((l) => l.map((q, j) => (j === i ? { ...q, label: v } : q)), '차트 숫자', `cl${i}`) }); const val = number({ value: d.value, digits: 2, title: `${d.label || i + 1} 값`, onChange: (v) => setData((l) => l.map((q, j) => (j === i ? { ...q, value: v } : q)), '차트 숫자', `cv${i}`) }); live.push(() => { const q = one()?.data?.[i]; if (q) { name.set(q.label); val.set(q.value); } }); return h('div.data-row', pie && color('', () => colorsOf()[i % colorsOf().length], (c) => setColor(i, c), { title: '조각 색' }), name.el, val.el, iconBtn('x', '이 줄 지우기', () => setData((l) => l.filter((_, j) => j !== i), '차트 줄 지우기'), { size: 14, disabled: n.data.length < 2 })); };
    list.append(...n.data.map(line)); const load0 = async () => { const [f] = await app.platform.pickFiles('data'); if (!f) return; const rows = parseTable(await readText(f)); if (rows.length) setData(() => rows, '차트 숫자 가져오기'); else app.toast('이름과 숫자가 두 칸으로 된 CSV 파일을 골라 주세요', { kind: 'bad' }); };
    return [section('차트', [pick('종류', Object.entries(CHART_KINDS), () => get('kind'), (v) => patch({ kind: v }, '차트 종류')), bind(textField({ label: '제목', value: n.title, placeholder: '없음', onChange: (v) => patch({ title: v }, '차트 제목', { merge: 'ct' }) }), () => get('title', '')).el, row(!pie && color('막대·선', () => colorsOf()[0], (c) => setColor(0, c)), color('글자', () => get('color'), (c) => patch({ color: c }, '차트 글자색', { merge: 'color' }))), bind(fontButton(app, { value: n.font, side: 'left', onChange: (f) => app.styleText({ font: f }, '글꼴') }), () => get('font')).el, flag('숫자 보이기', () => get('values', true), (v) => patch({ values: v }, '차트 숫자 보이기')), !pie && flag('눈금 보이기', () => get('grid', true), (v) => patch({ grid: v }, '차트 눈금'))], { id: 'chart' }),
      section('차트 숫자', [list, row(btn('줄 추가', () => setData((l) => [...l, { label: `항목 ${l.length + 1}`, value: 10 }], '차트 줄 추가'), { icon: 'plus', small: true }), btn('CSV 가져오기', load0, { icon: 'upload', small: true, title: '첫 칸은 이름, 둘째 칸은 숫자' }))], { id: 'chart-data' })];
  };
  const codePart = () => {
    const n = one(); if (!n) return null; const qr = n.type === 'qr';
    return section(qr ? 'QR 코드' : '바코드', [
      bind(textField({ label: qr ? '담을 내용' : '번호', rows: qr ? 3 : 1, value: n.text, placeholder: qr ? '주소나 글' : '번호', onChange: (v) => patch({ text: v }, '내용 바꾸기', { merge: 'code' }) }), () => get('text', '')).el,
      qr ? pick('모양', [['square', '네모'], ['round', '둥글게'], ['dot', '점']], () => get('style', 'square'), (v) => patch({ style: v }, 'QR 모양')) : [pick('형식', Object.entries(BARCODE_FORMATS), () => get('format'), (v) => patch({ format: v }, '바코드 형식')), flag('아래에 번호 쓰기', () => get('label', true), (v) => patch({ label: v }, '바코드 번호'))],
      row(color(qr ? '코드 색' : '막대 색', () => get('fill'), (c) => patch({ fill: c }, '색 바꾸기', { merge: 'fill' }), { fills: qr }), color('바탕', () => get('bg', 'none'), (c) => patch({ bg: c }, '바탕색', { merge: 'bg' }), { none: true })),
      qr && h('p.note', '코드는 바탕보다 진해야 잘 읽혀요. 내보낸 뒤 휴대폰으로 한 번 찍어 보세요.'),
    ], { id: 'code' });
  };

  // ── 여러 개·그룹·페이지 ──
  const together = () => {
    const nodes = sel(); const colors = countColors(nodes); if (!colors.length) return null;
    return section('들어 있는 색', [palette(colors, (a, b) => store.setNodes(replaceIn(store.page.nodes, new Set(store.sel), (n) => recolor(n, a, b)), '색 바꾸기', { merge: 'recolor' }))], { id: 'colors' });
  };
  const page = () => {
    const { doc } = store; const colors = countColors(doc.pages.map((p) => [p.bg, p.nodes])); const fonts = [...new Set(doc.pages.flatMap((p) => [...walk(p.nodes)].flatMap((n) => [n.font, ...(n.spans || []).map((s) => s.font)])).filter(Boolean))]; const everywhere = (fn, label, opt) => store.commit({ ...doc, ...{ pages: store.doc.pages.map(fn) } }, label, opt);
    const size = doc.dpi ? `${Math.round((doc.width * 25.4) / doc.dpi)} × ${Math.round((doc.height * 25.4) / doc.dpi)}mm` : `${doc.width} × ${doc.height}px`;
    const swapFont = (from, to) => { const fix = (n) => { const c = n.font === from || n.spans?.some((s) => s.font === from) ? { ...n, ...(n.font === from && { font: to }), ...(n.spans && { spans: n.spans.map((s) => (s.font === from ? { ...s, font: to } : s)) }) } : n; return c.children ? { ...c, children: c.children.map(fix) } : c; }; store.commit({ ...store.doc, pages: store.doc.pages.map((p) => ({ ...p, nodes: p.nodes.map(fix) })) }, '글꼴 한꺼번에 바꾸기'); store.refreshText(); };
    return [
      section('페이지', [h('div.row.spread', h('span.big-size', size), btn('크기 바꾸기', () => app.run('resize'), { icon: 'scaling', small: true })), color('배경', () => store.page.bg, (c) => store.patchPage({ bg: c }, '배경 바꾸기', { merge: 'bg' }), { fills: true, none: true }), btn('배경 더 보기', () => app.openLeft('background'), { icon: 'wallpaper', wide: true })], { id: 'page' }),
      colors.length > 0 && section('이 디자인의 색', [h('p.note', '색을 바꾸면 모든 페이지에서 한꺼번에 바뀌어요.'), palette(colors, (a, b) => everywhere((p) => ({ ...p, bg: recolor(p.bg, a, b), nodes: recolor(p.nodes, a, b) }), '색 한꺼번에 바꾸기', { merge: 'docolor' }))], { id: 'doc-colors' }),
      fonts.length > 0 && section('이 디자인의 글꼴', [h('p.note', '글꼴을 바꾸면 모든 페이지에서 한꺼번에 바뀌어요.'), fonts.slice(0, 12).map((f) => fontButton(app, { value: f, side: 'left', onChange: (to) => swapFont(f, to) }).el)], { id: 'doc-fonts' }),
    ];
  };

  // ── 모으기 ──
  const PARTS = {
    text: () => [text(), textEffects()], shape: () => [shapePart(), outline()], path: () => [section('도형', [filling()], { id: 'shape' }), outline('선')], line: () => [linePart()], draw: () => [drawPart()], svg: () => [vectorPart()], image: () => [photoPart(), photoShape(), photoFilters(), photoAdjust(), outline()], table: () => tablePart(), chart: () => chartPart(), qr: () => [codePart()], barcode: () => [codePart()], group: () => [together()],
  };
  const title = () => {
    const l = sel(); const n = one(); const lock = iconToggle('lock', '잠그기 / 풀기', l.every((k) => k.locked), () => app.run('lock'), { key: 'Ctrl+L', size: 16 }); live.push(() => lock.set(sel().every((k) => k.locked))); const name = h('b'); const show = () => { name.textContent = one() ? nodeLabel(one()) : `${sel().length}개 선택`; }; show(); live.push(show);
    return h('div.insp-head', h('div.insp-name', name, n && h('span', TYPE_NAME[n.type])), lock.el, iconBtn('copy-plus', '복제', () => app.run('duplicate'), { key: 'Ctrl+D', size: 16 }), iconBtn('trash', '지우기', () => app.run('delete'), { key: 'Del', size: 16 }));
  };
  const arrange = () => section('맞춤과 순서', [h('div.row.tight', ['alignLeft', 'alignCenter', 'alignRight', 'alignTop', 'alignMiddle', 'alignBottom'].map((id) => cmd(id))), h('div.row.tight', ['front', 'forward', 'backward', 'back'].map((id) => cmd(id)), h('i.bar-line'), store.sel.length > 2 && [cmd('spaceX'), cmd('spaceY')], one()?.type === 'group' ? cmd('ungroup') : store.sel.length > 1 && cmd('group'), one() && cmd('fillPage'))], { id: 'arrange' });

  /** 이 값이 달라지면 부품을 새로 만들어야 한다 */
  const structure = () => {
    const l = sel(); const u = app.unit; if (!l.length) return JSON.stringify([u, countColors(store.doc.pages.map((p) => [p.bg, p.nodes])), store.doc.width, store.doc.height, [...new Set(store.doc.pages.flatMap((p) => [...walk(p.nodes)].map((n) => n.font)))]]);
    return JSON.stringify([u, l.map((n) => [n.type, !!n.shadow, !!n.stroke, n.kind, n.shape, n.frame, n.mask?.shape, !!n.bend, !!n.vertical, n.filter, n.asset, n.brush, n.ref, n.data?.length, isNone(n.head ?? 'none'), Object.keys(n.colors || {}).length > 0, n.fx && countColors(n.fx).length, n.type === 'group' && countColors(n)]), l.length > 1 && countColors(l)]);
  };
  const build = () => {
    live = []; const l = sel(); const types = new Set(l.map((n) => n.type)); let kids;
    if (!l.length) kids = page(); else if (types.size === 1 && (l.length === 1 || ['text', 'shape', 'line', 'draw', 'path'].includes(l[0].type))) kids = [title(), arrange(), PARTS[l[0].type]?.(), effects(), place()]; else kids = [title(), arrange(), l.some((n) => n.type === 'text') && l.every((n) => n.type === 'text') && text(), together(), effects(), place()];
    clear(root, kids); refresh();
  };
  const refresh = () => { for (const f of live) f(); };
  const hidden = () => !app.prefs.rightOpen || app.prefs.right !== 'props';
  function update() {
    if (hidden()) return; const w = `${store.sel.join()}|${store.sel.length ? '' : store.doc.id}`;
    if (w !== who) { if (popoverOpen() && root.contains(document.querySelector('[data-open]'))) closePopovers(); who = w; shape = structure(); build(); root.scrollTop = 0; return; }
    if (store.gesture || (popoverOpen() && root.querySelector('[data-open]'))) { refresh(); return; } // 끄는 중이거나 색을 고르는 중에는 부품을 갈아 끼우지 않는다
    const s = structure(); if (s !== shape) { shape = s; build(); } else refresh();
  }
  const slow = debounce(update, 60); store.on('sel', update); store.on('doc', () => { if (store.sel.length) update(); else slow(); }); store.on('settled', update); store.on('load', () => { who = null; update(); }); app.text.on.add(() => { if (store.sel.length) refresh(); }); app.on('prefs', (k) => { if (k === 'right' || k === 'rightOpen') { who = null; update(); } }); app.on('library', () => { who = null; update(); }); update(); return { el: root, update };
}

/** ids 에 든 요소(와 그 자식)에만 fn 을 적용한다 */
const replaceIn = (nodes, ids, fn) => nodes.map((n) => (ids.has(n.id) ? fn(n) : n.children ? { ...n, children: replaceIn(n.children, ids, fn) } : n));

/** 엑셀이 만든 CSV 는 한글이 EUC-KR 로 들어 있을 때가 많다 */
async function readText(file) { const b = await file.arrayBuffer(); try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('euc-kr').decode(b); } }
/** ‘이름, 숫자’ 두 칸짜리 표를 읽는다. 첫 줄이 제목이면 건너뛴다 */
export function parseTable(text) {
  const rows = text.replace(/^\ufeff/, '').split(/\r?\n/).filter((l) => l.trim()).map((l) => { const cells = []; let q = ''; let quoted = false; const sep = l.includes('\t') ? '\t' : ','; for (let i = 0; i < l.length; i++) { const c = l[i]; if (c === '"') { if (quoted && l[i + 1] === '"') { q += '"'; i++; } else quoted = !quoted; } else if (c === sep && !quoted) { cells.push(q); q = ''; } else q += c; } cells.push(q); return cells.map((c) => c.trim()); });
  return rows.map(([label, value]) => ({ label: label || '', value: parseFloat(String(value ?? '').replace(/[,\s₩$%원]/g, '')) })).filter((d) => Number.isFinite(d.value)).slice(0, 40);
}
