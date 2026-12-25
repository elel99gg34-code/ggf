// 도구 시험 2: 그리기와 색
import { assert, at, click, drag, last, near, page, pick, pixel, state, tool } from './tool-kit.mjs';

// ── 그리기 ──
const brush = (id, name, o, check) => tool(id, name, async () => {
  await pick(id, o); await drag(page, [[200, 300], [420, 500], [640, 300], [860, 520]], { steps: 8 }); const n = await last(); assert.equal(n?.type, 'draw'); assert.ok(n.strokes.length >= 1); assert.ok(n.strokes[0].length > 9, '획에 점이 여러 개 있어야 해요'); assert.ok(n.w > 500, `너비 ${n.w}`); check?.(n);
  await state(() => window.app.setTool('select')); const px = await state(async () => { const c = await window.app.thumb(540); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 740) k++; return k; }); assert.ok(px > 60, `칠해진 점 ${px}개`);
});
for (const [id, name] of [['pen', '펜'], ['pencil', '연필'], ['brush', '붓'], ['marker', '마커'], ['highlighter', '형광펜'], ['calligraphy', '캘리그래피'], ['crayon', '크레용'], ['spray', '스프레이'], ['neon', '네온 펜'], ['rainbow', '무지개 펜'], ['dotted', '점선 펜'], ['stamp', '모양 도장'], ['pixel', '픽셀 펜']]) brush(id, name, undefined, (n) => assert.equal(n.brush, id));
brush('mirror', '대칭 그리기', { mode: 'quad' }, (n) => assert.equal(n.strokes.length, 4));
tool('bezier', '벡터 펜', async () => { await pick('bezier'); await click(page, 200, 500); await drag(page, [[450, 250], [560, 250]]); await click(page, 700, 500); await click(page, 200, 500); const n = await last(); assert.equal(n.type, 'path'); assert.match(n.d, /[zZ]/); assert.match(n.d, /C/); });
tool('eraser', '지우개', async () => {
  await state(() => { const { app } = window; app.insert(app.make.shape('rect', { w: 600, h: 400, fill: '#3355ff' }), { at: { x: 540, y: 500 } }); }); await pick('eraser', { size: 80 }); await drag(page, [[300, 500], [780, 500]]); const n = await last(); assert.equal(n.type, 'shape', '원래 도형은 남아 있어야 해요'); assert.ok(n.erase); const p = await pixel(page, 540, 500); assert.ok(p[0] > 240 && p[2] > 240, `지운 곳 ${p}`); const q = await pixel(page, 540, 380); assert.ok(q[2] > 200 && q[0] < 90, `남은 곳 ${q}`);
  await state(() => window.app.run('undo')); const r = await pixel(page, 540, 500); assert.ok(r[0] < 90, '되돌리면 다시 보여야 해요');
});

// ── 색 ──
tool('bucket', '색 채우기', async () => { await state(() => { const { app } = window; app.insert(app.make.shape('rect', { w: 300, h: 300 }), { at: { x: 400, y: 400 } }); app.setColor('#12ab34'); }); await pick('bucket'); await click(page, 400, 400); assert.equal((await last()).fill, '#12ab34'); await click(page, 900, 900); assert.equal(await state(() => window.app.store.page.bg), '#12ab34'); });
tool('gradient', '그라디언트', async () => { await state(() => { const { app } = window; app.insert(app.make.shape('rect', { w: 400, h: 400 }), { at: { x: 500, y: 500 } }); }); await pick('gradient'); await drag(page, [[300, 500], [700, 500]]); const f = (await last()).fill; assert.equal(f.t, 'lin'); assert.equal(f.s.length, 2); near(((f.a % 360) + 360) % 360, 90, 2, '각도'); });
tool('pattern', '패턴 채우기', async () => { await state(() => { const { app } = window; app.insert(app.make.shape('ellipse', { w: 400, h: 400 }), { at: { x: 500, y: 500 } }); }); await pick('pattern'); await click(page, 500, 500); assert.equal((await last()).fill.t, 'pat'); });
