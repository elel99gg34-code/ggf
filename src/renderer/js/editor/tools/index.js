// 도구 60종 등록부.  이름·단축키·도움말·옵션은 여기에만 적고, 동작은 옆 파일들이 맡는다.
import { LINE_KINDS, CAPS, DASHES } from '../../core/lines.js';
import { BARCODE_FORMATS, CHART_KINDS } from '../../core/widgets.js';
import { BRUSHES, STAMPS } from '../../core/brushes.js';
import { PATTERNS } from '../../core/textures.js';
import { SHAPES } from '../../core/shapes.js';
import * as nav from './nav.js';
import * as create from './create.js';
import * as draw from './draw.js';
import * as color from './color.js';
import * as photo from './photo.js';

export const TOOL_CATS = [['view', '선택·보기'], ['text', '글자'], ['shape', '도형'], ['line', '선'], ['draw', '그리기'], ['color', '색'], ['photo', '사진'], ['make', '만들기']];

// ── 옵션 조각.  px 옵션은 큰 작업 크기에서 기본값과 최댓값이 함께 커진다 ──
const pairs = (o) => Object.entries(o);
const size = (def, max = 200, label = '굵기') => ({ key: 'size', type: 'range', label, min: 1, max, def, px: true });
const pct = (key, label, def, o = {}) => ({ key, type: 'range', label, min: 0, max: 100, def, unit: '%', ...o });
const toggle = (key, label, def = false) => ({ key, type: 'toggle', label, def });
const select = (key, label, values, def = values[0][0]) => ({ key, type: 'select', label, values, def });
const again = toggle('again', '계속 그리기');
const smooth = (def = 45) => pct('smooth', '손떨림 보정', def);
const join = toggle('join', '한 덩어리로', true);
const brush = (def, max, extra = []) => [size(def, max), ...extra, smooth(), join];
const photoSize = (def) => size(def, 600, '붓 크기');
const hard = pct('hard', '가장자리 단단하게', 55);
const shapeStyle = [toggle('hollow', '테두리만'), { key: 'sw', type: 'range', label: '테두리', min: 0, max: 60, def: 0, px: true }, again];
const names = (list) => list.map((id) => [id, SHAPES[id].name]);
const font = [{ key: 'font', type: 'font', label: '글꼴', def: 'Pretendard' }, { key: 'size', type: 'range', label: '크기', min: 8, max: 400, def: 72, px: true }, select('weight', '굵기', [[300, '얇게'], [400, '보통'], [500, '중간'], [700, '굵게'], [900, '아주 굵게']], 700)];

/** colors: 옵션 막대에 보여 줄 색 칸 수,  fills: 그라디언트·패턴까지 쓸 수 있는지 */
const T = (id, name, cat, icon, make, hint, o = {}) => ({ id, name, cat, icon, make, hint, key: '', colors: 0, options: [], ...o });

export const TOOLS = [
  // ── 선택·보기 7 ──
  T('select', '선택', 'view', 'mouse-pointer-2', nav.selectTool, '누르면 선택, 끌면 이동해요. Shift로 여러 개를 고르고 Alt로 끌면 복제돼요', { key: 'V' }),
  T('lasso', '올가미 선택', 'view', 'lasso-select', nav.lassoTool, '고르고 싶은 요소를 둘러 그려 주세요', { key: 'Q' }),
  T('hand', '화면 이동', 'view', 'hand', nav.handTool, '끌어서 화면을 옮겨요. 다른 도구를 쓰다가도 Space를 누르면 잠깐 쓸 수 있어요', { key: 'H' }),
  T('zoom', '돋보기', 'view', 'zoom-in', nav.zoomTool, '누르면 확대, Alt와 함께 누르면 축소해요. 끌면 그 부분만 크게 볼 수 있어요', { key: 'Z', options: [toggle('out', '축소하기')] }),
  T('measure', '거리 재기', 'view', 'ruler', nav.measureTool, '두 지점을 끌면 거리와 각도를 알려줘요', { key: 'M', options: [toggle('keep', '치수선으로 남기기')] }),
  T('eyedropper', '색 뽑기', 'view', 'pipette', nav.eyedropperTool, '화면에서 원하는 색을 눌러 주세요. Shift를 누르면 이어서 뽑을 수 있어요', { key: 'I', colors: 1 }),
  T('slice', '영역 내보내기', 'view', 'scan', nav.sliceTool, '끌어서 고른 부분만 그림 파일로 저장해요', { key: 'K' }),
  // ── 글자 6 ──
  T('text', '글자', 'text', 'type', create.text, '누르면 한 줄 글자, 가로로 끌면 폭이 정해진 글상자가 생겨요', { key: 'T', colors: 1, fills: true, options: font }),
  T('vtext', '세로 글자', 'text', 'x-vtext', create.vtext, '누른 자리에 위에서 아래로 쓰는 글자를 넣어요', { colors: 1, fills: true, options: font }),
  T('arctext', '둥근 글자', 'text', 'x-arctext', create.arctext, '누른 자리에 둥글게 휘는 글자를 넣어요', { colors: 1, fills: true, options: [...font, { key: 'bend', type: 'range', label: '휘기', min: -100, max: 100, def: 45, unit: '%' }] }),
  T('painter', '서식 복사', 'text', 'paint-roller', create.painter, '서식을 가져올 요소를 누른 다음, 입힐 요소를 눌러 주세요', { options: [toggle('keep', '여러 번 입히기')] }),
  T('number', '번호 도장', 'text', 'x-number', create.numberStamp, '누를 때마다 1, 2, 3 순서로 번호가 찍혀요', { colors: 1, options: [size(84, 300, '크기'), select('style', '모양', [['circle', '동그라미'], ['round', '둥근 네모'], ['pin', '핀'], ['seal', '인장']]), { key: 'next', type: 'number', label: '다음 번호', min: 0, max: 999, def: 1 }] }),
  T('note', '메모지', 'text', 'sticky-note', create.note, '누른 자리에 메모지를 붙이고 바로 글을 써요', { options: [select('color', '색', [['yellow', '노랑'], ['pink', '분홍'], ['mint', '민트'], ['blue', '하늘'], ['white', '하양']]), size(40, 160, '글자 크기'), toggle('tilt', '살짝 기울이기', true)] }),
  // ── 도형 9 ──
  T('rect', '사각형', 'shape', 'square', create.rect, '끌어서 그려요. Shift를 누르면 정사각형, Alt를 누르면 가운데부터 그려요', { key: 'R', colors: 2, fills: true, options: shapeStyle }),
  T('roundrect', '둥근 사각형', 'shape', 'squircle', create.roundrect, '끌어서 모서리가 둥근 사각형을 그려요', { colors: 2, fills: true, options: [pct('r', '모서리', 28), ...shapeStyle] }),
  T('ellipse', '원', 'shape', 'circle', create.ellipse, '끌어서 그려요. Shift를 누르면 동그란 원이 돼요', { key: 'O', colors: 2, fills: true, options: shapeStyle }),
  T('polygon', '다각형', 'shape', 'hexagon', create.polygon, '각의 수를 고르고 끌어서 그려요', { colors: 2, fills: true, options: [{ key: 'n', type: 'range', label: '각', min: 3, max: 16, def: 6 }, ...shapeStyle] }),
  T('star', '별', 'shape', 'star', create.star, '꼭짓점 수와 깊이를 고르고 끌어서 그려요', { colors: 2, fills: true, options: [{ key: 'n', type: 'range', label: '꼭짓점', min: 3, max: 24, def: 5 }, pct('k', '깊이', 42, { min: 10, max: 95 }), ...shapeStyle] }),
  T('bubble', '말풍선', 'shape', 'message-circle', create.bubble, '끌어서 말풍선을 그려요', { colors: 2, fills: true, options: [select('style', '모양', names(['bubble', 'bubbleoval', 'bubblethink', 'bubbleshout', 'bubblecloud', 'chat', 'tooltip'])), ...shapeStyle] }),
  T('freepoly', '자유 다각형', 'shape', 'vector-polygon', create.freepoly, '꼭짓점을 차례로 누르고, 첫 점을 누르거나 Enter로 마무리해요', { colors: 1, fills: true, options: [again] }),
  T('frame', '사진 틀', 'shape', 'image', create.frame, '끌어서 틀을 만들고, 사진을 끌어다 놓아 채워요', { options: [select('shape', '모양', names(['rect', 'ellipse', 'squircle', 'heart', 'star', 'poly', 'flower', 'arch', 'blob', 'diamond', 'triangle', 'cloud', 'drop', 'shield', 'brush', 'torn'])), again] }),
  T('table', '표', 'shape', 'table', create.table, '줄과 칸 수를 고르고 끌어서 그려요', { options: [{ key: 'rows', type: 'number', label: '줄', min: 1, max: 30, def: 4 }, { key: 'cols', type: 'number', label: '칸', min: 1, max: 20, def: 3 }] }),
  // ── 선 3 ──
  T('line', '선', 'line', 'slash', create.line, '끌어서 그려요. Shift를 누르면 15도씩 맞춰져요', { key: 'L', colors: 1, options: [{ ...size(6, 80), key: 'w' }, select('dash', '종류', pairs(DASHES)), select('kind', '모양', pairs(LINE_KINDS)), again] }),
  T('arrow', '화살표', 'line', 'move-up-right', create.arrow, '시작점에서 가리킬 곳까지 끌어 주세요', { key: 'A', colors: 1, options: [{ ...size(8, 80), key: 'w' }, select('dash', '종류', pairs(DASHES)), select('cap', '화살촉', pairs(CAPS).filter(([k]) => k !== 'none'), 'tri'), toggle('both', '양쪽 화살표'), again] }),
  T('curve', '곡선', 'line', 'spline', create.curve, '끌어서 휘어진 선을 그려요. 그린 뒤 가운데 점을 끌면 휘는 정도가 바뀌어요', { colors: 1, options: [{ ...size(6, 80), key: 'w' }, select('dash', '종류', pairs(DASHES)), { key: 'bend', type: 'range', label: '휘기', min: -100, max: 100, def: 35, unit: '%' }, toggle('arrow', '끝에 화살표'), again] }),
  // ── 그리기 16 ──
  T('pen', '펜', 'draw', 'pen', (a) => draw.brushTool(a, 'pen'), '일정한 굵기로 또렷하게 그려요. Shift를 누르면 곧은 선이 그어져요', { key: 'P', colors: 1, options: brush(10, 120) }),
  T('pencil', '연필', 'draw', 'pencil', (a) => draw.brushTool(a, 'pencil'), '사각거리는 연필 느낌으로 그려요', { colors: 1, options: brush(8, 60) }),
  T('brush', '붓', 'draw', 'paintbrush', (a) => draw.brushTool(a, 'brush'), '빠르기에 따라 굵기가 달라지는 붓이에요', { key: 'B', colors: 1, options: brush(34, 200) }),
  T('marker', '마커', 'draw', 'x-marker', (a) => draw.brushTool(a, 'marker'), '굵고 진하게 칠해요', { colors: 1, options: brush(30, 160) }),
  T('highlighter', '형광펜', 'draw', 'highlighter', (a) => draw.brushTool(a, 'highlighter'), '글자 위에 덧칠해도 글자가 비쳐 보여요', { colors: 1, color: '#ffe14d', options: brush(30, 120) }),
  T('calligraphy', '캘리그래피', 'draw', 'pen-tool', (a) => draw.brushTool(a, 'calligraphy'), '납작한 펜촉처럼 방향에 따라 굵기가 달라져요', { colors: 1, options: brush(26, 120) }),
  T('crayon', '크레용', 'draw', 'x-crayon', (a) => draw.brushTool(a, 'crayon'), '거친 질감으로 칠해요', { colors: 1, options: brush(30, 140) }),
  T('spray', '스프레이', 'draw', 'spray-can', (a) => draw.brushTool(a, 'spray'), '작은 점을 흩뿌려요', { colors: 1, options: brush(48, 200) }),
  T('neon', '네온 펜', 'draw', 'x-neon', (a) => draw.brushTool(a, 'neon'), '어두운 배경에서 빛나는 선을 그려요', { colors: 1, color: '#ff4fd8', options: brush(12, 60) }),
  T('rainbow', '무지개 펜', 'draw', 'rainbow', (a) => draw.brushTool(a, 'rainbow'), '그릴수록 색이 바뀌어요', { options: brush(20, 120) }),
  T('dotted', '점선 펜', 'draw', 'x-dotted', (a) => draw.brushTool(a, 'dotted'), '손으로 그은 대로 점선이 이어져요', { colors: 1, options: brush(12, 80, [select('dash', '종류', [['dot', '동글 점'], ['dash', '긴 점'], ['mix', '섞어서']])]) }),
  T('stamp', '모양 도장', 'draw', 'stamp', (a) => draw.brushTool(a, 'stamp'), '누르면 하나씩, 끌면 줄줄이 찍혀요', { colors: 1, options: [size(60, 300, '크기'), select('stamp', '모양', STAMPS), join] }),
  T('mirror', '대칭 그리기', 'draw', 'x-mirror', (a) => draw.brushTool(a, 'mirror', 'brush', draw.mirrored), '한쪽을 그리면 반대쪽도 똑같이 그려져요', { colors: 1, options: [select('mode', '대칭', [['v', '좌우'], ['h', '위아래'], ['quad', '네 방향'], ['radial', '6칸 돌림'], ['radial12', '12칸 돌림']]), select('brush', '붓', pairs(BRUSHES).filter(([k]) => ['pen', 'brush', 'marker', 'neon', 'rainbow', 'crayon', 'calligraphy'].includes(k))), size(14, 120), smooth(), join] }),
  T('pixel', '픽셀 펜', 'draw', 'grid-3x3', (a) => draw.brushTool(a, 'pixel'), '네모 칸을 채우듯 그려요', { colors: 1, options: [size(24, 120, '칸 크기'), join] }),
  T('bezier', '벡터 펜', 'draw', 'spline-pointer', draw.bezier, '누르면 꺾이고 끌면 휘어요. 첫 점을 누르면 닫히고 Enter로 끝내요', { colors: 1, fills: true, options: [size(6, 60), toggle('fill', '닫으면 색 채우기', true), again] }),
  T('eraser', '지우개', 'draw', 'eraser', draw.eraser, '문질러서 지워요. 사진과 도형도 원본을 지키면서 지울 수 있어요', { key: 'E', options: [select('mode', '방식', [['mask', '문질러 지우기'], ['stroke', '붓 획 하나씩'], ['object', '요소째 지우기']]), size(60, 400, '크기'), toggle('soft', '부드럽게')] }),
  // ── 색 3 ──
  T('bucket', '색 채우기', 'color', 'paint-bucket', color.bucket, '도형, 글자, 배경을 누르면 색이 바뀌어요. Shift를 누르면 테두리에 칠해요', { key: 'G', colors: 1, fills: true }),
  T('gradient', '그라디언트', 'color', 'blend', color.gradient, '채울 요소나 배경 위에서 끌어 색이 번지는 방향을 정해요', { colors: 2, options: [select('kind', '모양', [['lin', '직선'], ['rad', '둥글게'], ['con', '빙 두르기']]), toggle('flip', '색 순서 바꾸기')] }),
  T('pattern', '패턴 채우기', 'color', 'x-pattern', color.pattern, '무늬를 고르고 채울 곳을 눌러 주세요', { colors: 2, options: [select('kind', '무늬', pairs(PATTERNS).map(([k, v]) => [k, v.name])), pct('k', '무늬 크기', 100, { min: 20, max: 400 }), toggle('clear', '바탕 투명하게')] }),
  // ── 사진 13 ──
  T('crop', '자르기', 'photo', 'crop', photo.crop, '모서리를 끌어 자르고, 안쪽을 끌어 위치를 맞춰요', { key: 'C', options: [select('ratio', '비율', pairs(photo.RATIOS).map(([k, v]) => [k, v[0]])), { key: 'zoom', type: 'range', label: '확대', min: 100, max: 500, def: 100, unit: '%' }, { key: 'reset', type: 'button', label: '처음으로' }, { key: 'done', type: 'button', label: '완료', main: true }] }),
  T('cutout', '자유 오리기', 'photo', 'scissors', photo.cutout, '남길 부분을 가위질하듯 둘러 그려 주세요', { options: [{ key: 'soft', type: 'range', label: '가장자리 흐림', min: 0, max: 60, def: 4 }, toggle('keep', '원본 남기기')] }),
  T('wand', '마법봉', 'photo', 'wand-sparkles', photo.wand, '누른 곳과 비슷한 색을 한 번에 지워요', { key: 'W', options: [pct('tol', '비슷한 정도', 24, { unit: '' }), toggle('all', '떨어진 곳까지')] }),
  T('bgremove', '배경 제거', 'photo', 'x-bgremove', photo.bgremove, '남기고 싶은 사람이나 물건을 누르면 나머지를 지워요', { options: [select('mode', '방식', [['ai', '사람·물건 찾기'], ['color', '단색 배경 지우기']]), pct('tol', '단색 허용 범위', 24, { unit: '' })] }),
  T('mosaic', '모자이크', 'photo', 'x-mosaic', photo.mosaic, '가리고 싶은 부분을 문질러 주세요', { options: [photoSize(110), { key: 'block', type: 'range', label: '칸 크기', min: 4, max: 120, def: 22, px: true }, { ...hard, def: 85 }] }),
  T('blur', '흐리게', 'photo', 'droplet', photo.blur, '문지른 곳이 부드럽게 흐려져요', { options: [photoSize(120), pct('amount', '세기', 40), hard] }),
  T('sharpen', '선명하게', 'photo', 'triangle', photo.sharpenBrush, '문지른 곳의 윤곽이 또렷해져요', { options: [photoSize(120), pct('amount', '세기', 40)] }),
  T('dodge', '밝게', 'photo', 'sun', photo.dodge, '문지른 곳이 밝아져요. 여러 번 문지르면 더 밝아져요', { options: [photoSize(140), pct('amount', '세기', 35)] }),
  T('burn', '어둡게', 'photo', 'moon', photo.burn, '문지른 곳이 어두워져요', { options: [photoSize(140), pct('amount', '세기', 35)] }),
  T('clone', '복제 도장', 'photo', 'x-clone', photo.clone, 'Alt를 누른 채 복사할 곳을 누르고, 덮을 곳을 문질러요', { key: 'S', options: [photoSize(90), pct('amount', '진하기', 100, { min: 10 }), hard, toggle('fixed', '이어서 복사', true)] }),
  T('heal', '잡티 제거', 'photo', 'bandage', photo.heal, '점이나 흠집을 문지르면 주변 피부처럼 자연스럽게 메워져요', { key: 'J', options: [photoSize(46)] }),
  T('liquify', '픽셀 유동화', 'photo', 'x-liquify', photo.liquify, '사진을 밀거나 부풀려서 모양을 바꿔요', { options: [select('mode', '방식', [['push', '밀기'], ['bloat', '부풀리기'], ['pinch', '오므리기']]), photoSize(180), pct('amount', '세기', 50)] }),
  T('perspective', '원근 맞추기', 'photo', 'x-perspective', photo.perspective, '네 모서리를 끌어 사진을 비틀거나 바로잡아요', { options: [{ key: 'reset', type: 'button', label: '처음으로' }, { key: 'done', type: 'button', label: '완료', main: true }] }),
  // ── 만들기 3 ──
  T('qr', 'QR 코드', 'make', 'qr-code', create.qr, '주소나 글을 적고 화면에 끌어 주세요', { options: [{ key: 'text', type: 'text', label: '내용', def: 'https://', wide: true }, select('style', '모양', [['square', '네모'], ['dot', '동글'], ['round', '둥근 네모']])] }),
  T('barcode', '바코드', 'make', 'barcode', create.barcode, '번호를 적고 화면에 끌어 주세요', { options: [{ key: 'text', type: 'text', label: '번호', def: '1234567890' }, select('format', '종류', pairs(BARCODE_FORMATS))] }),
  T('chart', '차트', 'make', 'chart-column', create.chart, '종류를 고르고 끌어서 그린 다음, 오른쪽에서 숫자를 바꿔요', { options: [select('kind', '종류', pairs(CHART_KINDS))] }),
];
export const toolById = Object.fromEntries(TOOLS.map((t) => [t.id, t]));
export const TOOL_KEYS = Object.fromEntries(TOOLS.filter((t) => t.key).map((t) => [t.key, t.id]));
