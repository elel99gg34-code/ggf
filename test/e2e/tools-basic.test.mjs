// 도구 시험 1: 선택·보기, 글자, 도형, 선, 만들기
import fs from 'node:fs';
import { assert, at, click, drag, fresh, last, near, nodes, page, pick, settle, state, test, tool } from './tool-kit.mjs';

// ── 선택·보기 ──
tool('select', '선택', async () => {
  await state(() => { const { app } = window; app.insert(app.make.shape('rect', { w: 200, h: 200 }), { at: { x: 300, y: 300 } }); app.store.select([]); });
  await click(page, 300, 300); assert.equal((await state(() => window.app.store.sel)).length, 1);
  await drag(page, [[300, 300], [520, 430]], { hold: ['Control'] }); const n = await last(); near(n.x, 420, 2, 'x'); near(n.y, 330, 2, 'y');
  await drag(page, [[520, 430], [700, 430]], { hold: ['Alt'] }); assert.equal((await nodes(page)).length, 2, 'Alt로 끌면 복제');
  await drag(page, [[60, 60], [1000, 900]]); assert.equal((await state(() => window.app.store.sel)).length, 2, '빈 곳을 끌면 여러 개 선택');
});
tool('lasso', '올가미 선택', async () => {
  await state(() => { const { app } = window; for (const x of [200, 500, 850]) app.insert(app.make.shape('ellipse', { w: 120, h: 120 }), { at: { x, y: 500 } }); app.store.select([]); }); await pick('lasso');
  await drag(page, [[100, 380], [600, 380], [620, 620], [100, 620], [100, 380]]); assert.equal((await state(() => window.app.store.sel)).length, 2);
});
tool('hand', '화면 이동', async () => { const a = await state(() => ({ ...window.app.stage.view })); await pick('hand'); await drag(page, [[500, 500], [600, 560]]); const b = await state(() => ({ ...window.app.stage.view })); assert.ok(b.x > a.x && b.y > a.y); });
tool('zoom', '돋보기', async () => { const z = () => state(() => window.app.stage.view.z); const a = await z(); await pick('zoom'); await click(page, 500, 500); const b = await z(); assert.ok(b > a); await drag(page, [[400, 400], [500, 500]]); assert.ok(await z() > b); });
tool('measure', '거리 재기', async () => { await pick('measure', { keep: true }); await drag(page, [[200, 200], [600, 500]]); const l = await nodes(page); assert.ok(l.length >= 1, '치수선이 남아야 해요'); assert.match(JSON.stringify(l), /500/); });
tool('eyedropper', '색 뽑기', async () => { await state(() => window.app.store.patchPage({ bg: '#2266cc' }, '배경')); await settle(page); await pick('eyedropper'); await click(page, 500, 500); assert.equal((await state(() => window.app.color)).toLowerCase(), '#2266cc'); });
tool('slice', '영역 내보내기', async () => { await pick('slice'); await drag(page, [[200, 200], [700, 500]]); await page.waitForSelector('dialog.export'); assert.match(await page.textContent('dialog.export .note'), /500 × 300px/); await page.keyboard.press('Escape'); await page.waitForSelector('dialog.export', { state: 'detached' }); });

// ── 글자 ──
const typing = (id, name, check) => tool(id, name, async () => { await pick(id); await click(page, 400, 400); await page.keyboard.type('안녕 GGF'); await page.keyboard.press('Escape'); const n = await last(); assert.equal(n.type, 'text'); assert.equal(n.text, '안녕 GGF'); check?.(n); });
typing('text', '글자'); typing('vtext', '세로 글자', (n) => { assert.equal(n.vertical, true); assert.ok(n.h > n.w); }); typing('arctext', '둥근 글자', (n) => { assert.equal(n.bend, 45); });
tool('painter', '서식 복사', async () => {
  await state(() => { const { app } = window; app.insert(app.make.shape('rect', { w: 200, h: 200, fill: '#00aa55' }), { at: { x: 250, y: 300 } }); app.insert(app.make.shape('star', { w: 200, h: 200, fill: '#ff0000' }), { at: { x: 700, y: 300 } }); app.store.select([]); });
  await pick('painter'); await click(page, 250, 300); await click(page, 700, 320); assert.equal((await last()).fill, '#00aa55');
});
tool('number', '번호 도장', async () => { await pick('number'); for (const x of [200, 400, 600]) await click(page, x, 300); const l = await nodes(page); assert.equal(l.length, 3); assert.deepEqual(l.map((n) => n.children.find((c) => c.type === 'text').text), ['1', '2', '3']); });
tool('note', '메모지', async () => { await pick('note'); await click(page, 500, 400); await page.keyboard.type('우유 사기'); await page.keyboard.press('Escape'); const s = JSON.stringify(await nodes(page)); assert.match(s, /우유 사기/); });

// ── 도형 ──
const drawn = (id, name, check, o) => tool(id, name, async () => { await pick(id, o); await drag(page, [[200, 250], [600, 550]], { hold: ['Control'] }); const n = await last(); assert.ok(n, '요소가 생겨야 해요'); near(n.w, 400, 3, '너비'); near(n.h, 300, 3, '높이'); check?.(n); assert.equal(await state(() => window.app.tool), 'select', '다 그리면 선택 도구로'); });
drawn('rect', '사각형', (n) => { assert.equal(n.shape, 'rect'); assert.equal(n.stroke, null, '테두리 기본값은 없음'); }); drawn('roundrect', '둥근 사각형', (n) => { near(n.p.r, 0.28, 0.001); }); drawn('ellipse', '원', (n) => { assert.equal(n.shape, 'ellipse'); }); drawn('polygon', '다각형', (n) => { assert.equal(n.p.n, 8); }, { n: 8 }); drawn('star', '별', (n) => { assert.equal(n.p.n, 7); }, { n: 7 }); drawn('bubble', '말풍선', (n) => { assert.equal(n.shape, 'chat'); }, { style: 'chat' });
drawn('frame', '사진 틀', (n) => { assert.equal(n.type, 'image'); assert.equal(n.asset, null); assert.equal(n.mask.shape, 'heart'); }, { shape: 'heart' }); drawn('table', '표', (n) => { assert.equal(n.rows, 5); assert.equal(n.cols, 4); assert.equal(n.cells.length, 5); }, { rows: 5, cols: 4 });
tool('freepoly', '자유 다각형', async () => { await pick('freepoly'); for (const p of [[200, 200], [600, 220], [500, 600]]) await click(page, ...p); await page.keyboard.press('Enter'); const n = await last(); assert.equal(n.type, 'path'); near(n.w, 400, 8); near(n.h, 400, 8); });

// ── 선 ──
const lined = (id, name, check, o) => tool(id, name, async () => { await pick(id, o); await drag(page, [[200, 300], [700, 500]], { hold: ['Control'] }); const n = await last(); assert.equal(n.type, 'line'); near(n.w, 500, 3); near(n.h, 200, 3); check?.(n); });
lined('line', '선', (n) => assert.equal(n.stroke.dash, 'dot'), { dash: 'dot' }); lined('arrow', '화살표', (n) => { assert.equal(n.cap2, 'tri'); assert.equal(n.cap1, 'tri'); }, { both: true }); lined('curve', '곡선', (n) => { assert.equal(n.kind, 'curve'); assert.notEqual(n.bend, 0); });

// ── 만들기 ──
tool('qr', 'QR 코드', async () => { await pick('qr', { text: 'https://ggf.example' }); await drag(page, [[300, 300], [600, 620]]); const n = await last(); assert.equal(n.type, 'qr'); assert.equal(n.text, 'https://ggf.example'); near(n.w, n.h, 0.5); });
tool('barcode', '바코드', async () => { await pick('barcode', { text: '8801234567893', format: 'EAN13' }); await drag(page, [[300, 300], [700, 480]]); const n = await last(); assert.equal(n.type, 'barcode'); assert.equal(n.format, 'EAN13'); });
tool('chart', '차트', async () => { await pick('chart', { kind: 'donut' }); await drag(page, [[200, 200], [800, 700]]); const n = await last(); assert.equal(n.type, 'chart'); assert.equal(n.kind, 'donut'); assert.ok(n.data.length > 2); });

test('도구가 정확히 60가지이고 시험이 빠진 것이 없다', async () => {
  const ids = await state(() => Object.keys(window.app.tools)); assert.equal(ids.length, 60); const src = ['basic', 'draw', 'photo'].map((f) => fs.readFileSync(new URL(`./tools-${f}.test.mjs`, import.meta.url), 'utf8')).join(''); assert.deepEqual(ids.filter((i) => !src.includes(`'${i}', '`)), []);
});
test('단축키로 도구가 바뀐다', async () => { await fresh(page); const keys = { V: 'select', T: 'text', R: 'rect', O: 'ellipse', L: 'line', A: 'arrow', P: 'pen', B: 'brush', E: 'eraser', G: 'bucket', I: 'eyedropper', H: 'hand', Z: 'zoom', M: 'measure', Q: 'lasso', K: 'slice', C: 'crop', W: 'wand', S: 'clone', J: 'heal' }; await click(page, 5, 5); for (const [k, id] of Object.entries(keys)) { await page.keyboard.press(`Key${k}`); assert.equal(await state(() => window.app.tool), id, k); } const [x] = await at(page, 0, 0); assert.ok(x > 0); });
