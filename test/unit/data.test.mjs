// 자료 시험: 개수, 겹치는 이름, 쓰는 도형·글꼴·스티커가 실제로 있는지, 표 읽기, 사진 계산, 해상도 표시
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { icons, stickers } from '../../scripts/library.mjs';
import { ELEMENTS } from '../../src/renderer/js/data/elements.js';
import { SIZES } from '../../src/renderer/js/data/sizes.js';
import { TEMPLATES, buildTemplate } from '../../src/renderer/js/data/templates.js';
import { TEXT_DESIGNS } from '../../src/renderer/js/data/text-designs.js';
import { FONTS } from '../../src/renderer/js/core/fonts.js';
import { SHAPES } from '../../src/renderer/js/core/shapes.js';
import { walk } from '../../src/renderer/js/core/doc.js';
import { TOOLS, TOOL_KEYS } from '../../src/renderer/js/editor/tools/index.js';
import { ADJUST, FILTERS } from '../../src/renderer/js/core/filters.js';
import { invertQuad, opaqueBox, quadMatrix, wandErase } from '../../src/renderer/js/core/pixels.js';
import { withDpi } from '../../src/renderer/js/io/export.js';
import { parseTable, readText } from '../../src/renderer/js/io/csv.js';
import { checkDoc } from '../../src/renderer/js/io/project.js';
import { newDoc } from '../../src/renderer/js/core/doc.js';

const unique = (list, what) => assert.equal(new Set(list).size, list.length, `겹치는 ${what}: ${list.filter((v, i) => list.indexOf(v) !== i)}`); const fonts = new Set(FONTS.map((f) => f.family));
test('약속한 개수: 텍스트 디자인 100, 기본 요소 100, 도구 60', () => { assert.equal(TEXT_DESIGNS.length, 100); assert.equal(ELEMENTS.length, 100); assert.equal(TOOLS.length, 60); assert.ok(TEMPLATES.length >= 30); assert.ok(FONTS.length >= 60); assert.equal(FILTERS.length, 26); assert.equal(ADJUST.length, 15); });
test('id 와 이름이 겹치지 않는다', () => { for (const [l, w] of [[TEXT_DESIGNS, '텍스트 디자인'], [ELEMENTS, '요소'], [TOOLS, '도구'], [TEMPLATES, '템플릿']]) { unique(l.map((q) => q.name), `${w} 이름`); if (l[0].id) unique(l.map((q) => q.id), `${w} id`); } unique(SIZES.flatMap((s) => (s.items || [s]).map((q) => q.name)), '크기'); unique(Object.keys(TOOL_KEYS), '도구 단축키'); });
test('도구마다 설명과 아이콘이 있다', () => { for (const t of TOOLS) assert.ok(t.name && t.icon && t.hint && t.cat, t.id); });
test('디자인과 템플릿이 쓰는 글꼴·도형·스티커가 모두 들어 있다', () => {
  const st = stickers(); const ic = icons(); const has = { fe: new Set(Object.keys(st.items || st)), lu: new Set(Object.keys(ic.items || ic)) }; const check = (n, where) => { if (n.font) assert.ok(fonts.has(n.font), `${where}: 글꼴 ${n.font}`); if (n.type === 'shape') assert.ok(SHAPES[n.shape], `${where}: 도형 ${n.shape}`); if (n.type === 'svg') { const [p, id] = n.ref.split(':'); assert.ok(has[p].has(id), `${where}: ${n.ref}`); } for (const k of ['x', 'y', 'w', 'h']) assert.ok(Number.isFinite(n[k]), `${where}: ${k}`); };
  for (const d of TEXT_DESIGNS) assert.ok(fonts.has(d.font || 'Pretendard'), `${d.name}: ${d.font}`); for (const t of TEMPLATES) for (const p of buildTemplate(t)) for (const n of walk(p.nodes)) check(n, t.name); for (const e of ELEMENTS) for (const n of walk([e.make(1)])) check(n, e.name);
});
test('CSV 읽기: 따옴표, 탭, 쉼표 든 금액, 제목 줄, 엑셀의 EUC-KR', async () => {
  assert.deepEqual(parseTable('이름,값\n사과,"1,200"\n"배, 큰 것",3.5\n\n'), [{ label: '사과', value: 1200 }, { label: '배, 큰 것', value: 3.5 }]); assert.deepEqual(parseTable('가\t10\n나\t20%'), [{ label: '가', value: 10 }, { label: '나', value: 20 }]); assert.deepEqual(parseTable('﻿가,₩3,000'), [{ label: '가', value: 3 }]); assert.deepEqual(parseTable('아무 숫자도 없음'), []); assert.equal(await readText(new Blob([Uint8Array.from([0xb0, 0xa1, 0x2c, 0x31])])), '가,1'); assert.equal(await readText(new Blob(['가,1'])), '가,1');
});
test('마술봉은 이어진 같은 색만 지운다', () => { const w = 9; const h = 5; const data = new Uint8ClampedArray(w * h * 4).fill(255); for (let y = 0; y < h; y++) data.set([0, 0, 0, 255], (y * w + 4) * 4); const img = { width: w, height: h, data }; const m = wandErase(img, 1, 1, 10, true); const hit = m?.data ? m.data : m; const cleared = (x, y) => (hit instanceof Uint8Array || hit instanceof Uint8ClampedArray || hit instanceof Float32Array) && hit.length === w * h ? hit[y * w + x] : data[(y * w + x) * 4 + 3]; assert.notEqual(cleared(0, 0), cleared(8, 0), '검은 줄 너머는 그대로'); });
test('비어 있지 않은 상자와 원근 계산', () => { const w = 10; const h = 8; const data = new Uint8ClampedArray(w * h * 4); for (const [x, y] of [[2, 3], [6, 5]]) data[(y * w + x) * 4 + 3] = 255; const b = opaqueBox({ width: w, height: h, data }); assert.deepEqual([b.x, b.y, b.w, b.h], [2, 3, 5, 3]); const q = [[0, 0], [100, 10], [90, 80], [5, 70]]; const M = quadMatrix(q); const at = (m, x, y) => { const k = m[6] * x + m[7] * y + (m[8] ?? 1); return [(m[0] * x + m[1] * y + m[2]) / k, (m[3] * x + m[4] * y + m[5]) / k]; }; [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, v], i) => { const p = at(M, u, v); assert.ok(Math.hypot(p[0] - q[i][0], p[1] - q[i][1]) < 1e-6, `${p}`); }); const I = invertQuad(M); const r = at(I, ...at(M, 0.3, 0.6)); assert.ok(Math.abs(r[0] - 0.3) < 1e-6 && Math.abs(r[1] - 0.6) < 1e-6); });
test('PNG 에 인쇄 해상도를 적는다', async () => { const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'); const b = Buffer.from(await (await withDpi(new Blob([png], { type: 'image/png' }), 300)).arrayBuffer()); const i = b.indexOf('pHYs'); assert.ok(i > 0 && i < b.indexOf('IDAT')); assert.equal(b.readUInt32BE(i + 4), 11811); });
test('망가진 작업 파일은 거절한다', () => { assert.ok(checkDoc(newDoc())); for (const bad of [null, {}, { ...newDoc(), width: -1 }, { ...newDoc(), pages: [] }, { ...newDoc(), pages: [{ nodes: [{ id: 'a', x: 'NaN' }] }] }]) assert.throws(() => checkDoc(bad), /손상|아니/); });
