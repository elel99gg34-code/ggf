// 속성창 시험: 요소 종류마다 모든 막대·스위치·고르기·색을 움직여 보고, 되돌리면 처음으로 돌아오는지 본다
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { addPhoto, fresh, open, settle } from './kit.mjs';

let ui; let page;
before(async () => { ui = await open(); page = ui.page; page.setDefaultTimeout(8000); await page.evaluate(() => {
  window.print = () => {}; const tick = () => new Promise((r) => { setTimeout(r, 0); });
  const ok = (doc) => doc.pages.every((p) => p.nodes.every(function good(n) { return ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(n[k])) && (n.rot === undefined || Number.isFinite(n.rot)) && (!n.children || n.children.every(good)); }));
  /** 속성창의 모든 부품을 움직인다. 고칠 때마다 문서가 멀쩡한지 보고, 끝나면 처음으로 되돌아가는지 본다 */
  window.exercise = async () => {
    const { app } = window; const root = document.querySelector('.inspector'); const bad = []; const start = JSON.stringify(app.store.doc); const sel = app.store.sel.join(); let count = 0;
    const slow = []; const each = async (css, act, limit = 60) => { for (let i = 0; i < limit; i++) { const t0 = performance.now(); const el = root.querySelectorAll(css)[i]; if (!el) break; const name = el.getAttribute('aria-label') || el.title || el.textContent || css; try { await act(el, css, i); } catch (e) { bad.push(`${name}: ${e.message}`); } await tick(); count++; const ms = performance.now() - t0; if (ms > 400) slow.push(`${name} ${Math.round(ms)}ms`); if (!ok(app.store.doc)) { bad.push(`${name}: 문서가 망가짐`); return; } if (app.store.sel.join() !== sel) app.store.select(sel.split(',').filter(Boolean)); } };
    for (const s of root.querySelectorAll('.section.shut .section-head, .shut > .section-head')) s.click();
    await each('input.range', async (el) => { for (const v of [0, 1000, 430]) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } await app.thumb(60); });
    await each('input[type=checkbox]', async (el, css, i) => { el.click(); await tick(); await app.thumb(60); root.querySelectorAll(css)[i]?.click(); });
    await each('.seg button', async (el) => { el.click(); await app.thumb(60); });
    await each('.num input', async (el) => { for (const v of ['17', '-3', '글자', '1400']) { el.focus(); el.value = v; el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); } el.blur(); await app.thumb(60); });
    await each('button.select:not(.shape-now):not(.font-btn)', async (el, css, i) => { el.click(); const n = document.querySelectorAll('.menu button').length; if (!n) throw new Error('메뉴가 안 열려요'); for (let k = 0; k < n; k++) { if (!document.querySelector('.menu')) root.querySelectorAll(css)[i]?.click(); const b = document.querySelectorAll('.menu button')[k]; b?.click(); await tick(); await app.thumb(40); } document.querySelectorAll('.menu').forEach((m) => m.remove()); });
    await each('.swatch', async (el) => { el.click(); await tick(); const p = document.querySelector('.picker'); if (!p) throw new Error('색 고르기 창이 안 열려요'); const c = [...p.querySelectorAll('.colors button, .pick-colors button, .chip, button.color')].at(-1); c?.click(); await tick(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); document.querySelector('.canvas-area').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await tick(); }, 30);
    await each('.pick, .filter', async (el) => { el.click(); await app.thumb(40); });
    await each('textarea, .field input[type=text]', async (el) => { el.value = '시험 123'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); await app.thumb(60); });
    const changed = JSON.stringify(app.store.doc) !== start; for (let i = 0; i < 400 && app.store.past.length > window.mark; i++) app.run('undo'); if (JSON.stringify(app.store.doc) !== start) bad.push('되돌려도 처음과 다름'); return { bad, count, changed, slow };
  };
}); });
after(async () => { await ui?.close(); });
beforeEach(async () => { ui.errors.length = 0; await fresh(page); });
const state = (fn, arg) => page.evaluate(fn, arg); const clean = () => assert.deepEqual(ui.errors, []);

const MAKE = {
  글자: () => ({ make: 'text', args: ['시험 글자', { size: 90, weight: 700 }] }), '효과 있는 글자': () => ({ make: 'text', args: ['효과', { size: 120, fx: [{ t: 'stroke', c: '#1463ff', w: 0.08 }, { t: 'shadow', c: '#00000088', x: 0.05, y: 0.05, b: 0.02 }] }] }),
  도형: () => ({ make: 'shape', args: ['star', { w: 300, h: 300, fill: '#ff5a3c', stroke: { c: '#1c1c1f', w: 6 } }] }), 말풍선: () => ({ make: 'shape', args: ['rect', { w: 300, h: 200, fill: { t: 'lin', a: 45, s: [[0, '#ff5a3c'], [1, '#ffd400']] } }] }), 선: () => ({ make: 'line', args: [200, 300, 800, 500, { stroke: { c: '#1463ff', w: 12 }, cap2: 'tri' }] }),
  스티커: () => ({ make: 'svg', args: ['fe:red-heart', { w: 300, h: 300 }] }), 아이콘: () => ({ make: 'svg', args: ['lu:camera', { w: 300, h: 300 }] }), '빈 사진 틀': () => ({ make: 'image', args: [null, { w: 400, h: 400, mask: { shape: 'heart' } }] }), 표: () => ({ make: 'table', args: [3, 3, { w: 600, h: 300 }] }), 차트: () => ({ make: 'chart', args: ['bar', { w: 600, h: 400 }] }), '원형 차트': () => ({ make: 'chart', args: ['pie', { w: 500, h: 500 }] }), QR: () => ({ make: 'qr', args: ['https://example.com', { w: 300, h: 300 }] }), 바코드: () => ({ make: 'barcode', args: ['8801234567893', { w: 400, h: 200 }] }),
};
for (const [name, spec] of Object.entries(MAKE)) {
  test(`속성창: ${name}`, async () => { await state(async ({ make, args }) => { const { app } = window; app.setPref('right', 'props'); const n = app.make[make](...args); app.insert(n, { at: { x: 540, y: 540 } }); window.mark = app.store.past.length; }, spec()); const r = await state(() => window.exercise()); assert.deepEqual(r.bad, []); assert.ok(r.count > 5 && r.changed, `부품 ${r.count}개`); clean(); });
}
test('속성창: 사진', async () => { await addPhoto(page); await state(() => { window.mark = window.app.store.past.length; }); const r = await state(() => window.exercise()); assert.deepEqual(r.bad, []); assert.ok(r.count > 60, `부품 ${r.count}개`); clean(); });
test('속성창: 붓으로 그린 것, 자유 도형, 그룹, 여러 개, 아무것도 안 골랐을 때', async () => {
  for (const how of ['draw', 'path', 'group', 'many', 'texts', 'none']) {
    await fresh(page); await state((h) => { const { app } = window; const { make } = app; const put = (n, x, y) => app.insert(n, { at: { x, y } }).id; if (h === 'draw') put(make.draw([[100, 100, 0.5], [300, 200, 0.6], [500, 120, 0.5]], { brush: 'pen', color: '#ff5a3c', size: 20 }), 500, 500); else if (h === 'path') put(make.path('M0 0L300 60L160 300Z', 300, 300, { fill: '#00aa55' }), 500, 500); else { const a = put(h === 'texts' ? make.text('하나', { size: 80 }) : make.shape('rect', { w: 200, h: 200, fill: '#ff5a3c' }), 300, 300); const b = put(h === 'texts' ? make.text('둘', { size: 60 }) : make.shape('star', { w: 200, h: 200, fill: '#1463ff' }), 700, 700); app.store.select(h === 'none' ? [] : [a, b]); if (h === 'group') app.run('group'); } window.mark = app.store.past.length; }, how); const r = await state(() => window.exercise()); assert.deepEqual(r.bad, [], how); assert.ok(r.count > 1, `${how} 부품 ${r.count}개`); assert.deepEqual(ui.errors, [], how);
  }
});
test('터무니없이 큰 값을 넣어도 멈추지 않는다', async () => {
  const r = await state(async () => { const { app } = window; const { TEXT_DESIGNS, designProps } = app.lab; const out = []; const d = TEXT_DESIGNS.find((q) => q.name === '영화 타이틀'); for (const [name, n, change] of [['글자', app.make.text('큰 글자', { ...designProps(d), size: 120 }), { size: 4000 }], ['도형', app.make.shape('star', { w: 200, h: 200, shadow: { x: 9, y: 9, b: 40, c: '#000000' } }), { w: 99999, h: 99999 }], ['사진 틀', app.make.image(null, { w: 200, h: 200, frame: 'polaroid' }), { w: 99999, h: 99999 }], ['표', app.make.table(3, 3, { w: 300, h: 200 }), { w: 99999, h: 99999 }]]) { app.insert(n, { at: { x: 540, y: 540 } }); const t = performance.now(); app.store.patch(app.store.sel, change, '크게'); app.stage.flush(); app.stage.scene.getContext('2d').getImageData(0, 0, 1, 1); out.push([name, Math.round(performance.now() - t)]); app.run('delete'); } return out; }); for (const [name, ms] of r) assert.ok(ms < 6000, `${name} ${ms}ms`); clean();
});
