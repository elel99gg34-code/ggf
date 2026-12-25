// 왼쪽 패널 시험: 텍스트 디자인 100종, 기본 요소 100종, 스티커·아이콘·틀·표·차트, 템플릿, 배경, 글꼴을 하나도 빠짐없이 눌러 본다
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { at, fresh, nodes, open, settle } from './kit.mjs';

let ui; let page;
before(async () => { ui = await open(); page = ui.page; page.setDefaultTimeout(8000); await page.evaluate(() => {
  /** 누른 것과 같은 일을 한다 (키보드 Enter) */
  window.press = (el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  window.until = async (fn, ms = 4000) => { const t = performance.now(); for (;;) { const v = fn(); if (v) return v; if (performance.now() - t > ms) throw new Error(`기다려도 안 돼요: ${fn}`); await new Promise((r) => { setTimeout(r, 4); }); } };
  /** 흰 바탕과 다른 점의 비율(%) */
  window.ink = async () => { const c = await window.app.thumb(240); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 250 || d[i + 1] < 250 || d[i + 2] < 250) n++; return (n * 400) / d.length; };
  /** 물건을 하나씩 빈 페이지에 넣어 보고 이상한 것을 모은다 */
  window.tryAll = async (list, check = () => null) => { const { app } = window; const bad = []; for (const el of list) { const name = el.getAttribute('aria-label') || el.title; app.run('pageClear'); app.store.select([]); await window.until(() => !app.store.page.nodes.length); window.press(el); try { const n = await window.until(() => app.store.page.nodes[0]); const ink = await window.ink(); const { width: W, height: H } = app.store.size; if (ink < 0.05) bad.push(`${name}: 아무것도 안 보임`); if (![n.x, n.y, n.w, n.h].every(Number.isFinite) || n.w <= 0 || n.h < 0) bad.push(`${name}: 크기 이상 ${[n.x, n.y, n.w, n.h]}`); if (n.x < -W * 0.1 || n.y < -H * 0.1 || n.x + n.w > W * 1.1 || n.y + n.h > H * 1.1) bad.push(`${name}: 페이지 밖으로 나감 ${[n.x, n.y, n.w, n.h].map(Math.round)}`); const more = check(n, el); if (more) bad.push(`${name}: ${more}`); } catch (e) { bad.push(`${name}: ${e.message}`); } } return bad; };
}); });
after(async () => { await ui?.close(); });
beforeEach(async () => { ui.errors.length = 0; await fresh(page); });
const state = (fn, arg) => page.evaluate(fn, arg); const clean = () => assert.deepEqual(ui.errors, []);
const kind = async (id) => { await state((k) => { window.app.openLeft('elements'); document.querySelector(`[data-kind="${k}"]`).click(); }, id); await settle(page, 30); };

test('텍스트 디자인 100종이 모두 들어간다', async () => {
  await state(() => window.app.openLeft('text')); const r = await state(async () => { const list = [...document.querySelectorAll('[data-design]')]; return { count: list.length, ids: new Set(list.map((e) => e.dataset.design)).size, names: new Set(list.map((e) => e.title)).size, bad: await window.tryAll(list, (n) => (n.type !== 'text' ? '글자가 아님' : null)) }; }); assert.deepEqual([r.count, r.ids, r.names], [100, 100, 100]); assert.deepEqual(r.bad, []); clean();
});
test('고른 글자에 디자인을 입히면 글은 그대로, 모양만 바뀐다', async () => {
  await state(() => { const { app } = window; app.openLeft('text'); app.insert(app.make.text('내가 쓴 글', { size: 90 })); }); const r = await state(async () => { const { app } = window; const { id } = app.store.single; const looks = new Set(); const bad = []; for (const el of document.querySelectorAll('[data-design]')) { const past = app.store.past.length; app.store.select([id]); window.press(el); await window.until(() => app.store.past.length > past || app.store.page.nodes.length > 1); const n = app.store.find(id); if (app.store.page.nodes.length !== 1) { bad.push(`${el.title}: 새 글자가 생김`); break; } if (n.text !== '내가 쓴 글' || n.size !== 90) bad.push(`${el.title}: ${n.text} ${n.size}`); looks.add(JSON.stringify([n.font, n.fill, n.fx, n.weight])); } return { bad, looks: looks.size }; }); assert.deepEqual(r.bad, []); assert.ok(r.looks >= 99, `서로 다른 모양 ${r.looks}`); clean();
});
test('기본 요소 100종이 모두 들어간다', async () => { await kind('basic'); const r = await state(async () => { const list = [...document.querySelectorAll('.el-tile')]; return { count: list.length, names: new Set(list.map((e) => e.title)).size, bad: await window.tryAll(list) }; }); assert.deepEqual([r.count, r.names], [100, 100]); assert.deepEqual(r.bad, []); clean(); });
test('사진 틀, 표, 차트가 모두 들어간다', async () => { for (const [id, least] of [['frame', 30], ['data', 9]]) { await kind(id); const r = await state(async () => { const list = [...document.querySelectorAll('.el-tile')]; return { count: list.length, bad: await window.tryAll(list) }; }); assert.ok(r.count >= least, `${id} ${r.count}개`); assert.deepEqual(r.bad, []); } clean(); });
test('스티커와 아이콘: 찾기, 분류, 넣기, 끝없이 내려 보기', async () => {
  for (const [id, prefix, total] of [['sticker', 'fe', 1500], ['icon', 'lu', 1700]]) {
    await kind(id); await page.waitForSelector('.el-tile'); const first = await page.locator('.el-tile').count(); await state(() => { const b = document.querySelector('.left-panel .panel:not([hidden]) .panel-body') || [...document.querySelectorAll('.panel-body')].find((e) => e.offsetParent); b.scrollTop = b.scrollHeight; }); await page.waitForFunction((n) => document.querySelectorAll('.el-tile').length > n, first); assert.ok(await state((p) => Object.keys(window.app.lab.library(p).items).length, prefix) > total);
    await page.fill('.panel:visible input[type=search], .panel:visible .search input', '하트'); await settle(page, 250); const found = await page.locator('.el-tile').count(); assert.ok(found >= 3, `하트 ${found}개`); const bad = await state(async () => window.tryAll([...document.querySelectorAll('.el-tile')].slice(0, 12), (n) => (n.type !== 'svg' ? '벡터가 아님' : null))); assert.deepEqual(bad, []); await page.fill('.panel:visible input[type=search], .panel:visible .search input', '');
  } clean();
});
test('끌어다 놓으면 놓은 자리에 들어간다', async () => {
  await kind('basic'); const b = await page.locator('.el-tile').first().boundingBox(); const [x, y] = await at(page, 300, 800); await page.mouse.move(b.x + 20, b.y + 20); await page.mouse.down(); await page.mouse.move(b.x + 60, b.y + 40, { steps: 3 }); await page.mouse.move(x, y, { steps: 6 }); await page.mouse.up(); const [n] = await nodes(page); assert.ok(Math.abs(n.x + n.w / 2 - 300) < 3 && Math.abs(n.y + n.h / 2 - 800) < 3, `${n.x + n.w / 2}, ${n.y + n.h / 2}`); clean();
});
test('템플릿이 모두 열리고, 쪽마다 내용이 있다', async () => {
  const r = await state(async () => { const { app } = window; app.openLeft('templates'); const bad = []; const list = [...document.querySelectorAll('.left-panel .tp-card, .panel .tp-card')]; const names = new Set(); for (const el of list) { await app.create({ width: 500, height: 500 }); app.openLeft('templates'); window.press(el); el.click(); await window.until(() => app.title === el.title && !app.working); names.add(app.title); const { pages, width: W, height: H } = app.store.doc; for (const [i, p] of pages.entries()) { if (!p.nodes.length && !p.photo) bad.push(`${el.title} ${i + 1}쪽: 비었음`); for (const n of p.nodes) if (n.x > W || n.y > H || n.x + n.w < 0 || n.y + n.h < 0) bad.push(`${el.title} ${i + 1}쪽: ${n.type} 이 밖에 있음`); } if (await window.ink() < 0.5) bad.push(`${el.title}: 아무것도 안 보임`); } return { count: list.length, names: names.size, bad }; });
  assert.ok(r.count >= 30); assert.equal(r.names, r.count); assert.deepEqual(r.bad, []); clean();
});
test('작업 중에 템플릿을 누르면 새 작업으로 열지, 페이지로 넣을지 물어본다', async () => {
  await state(() => { const { app } = window; app.insert(app.make.shape('rect', { w: 100, h: 100 })); app.openLeft('templates'); }); await page.locator('.panel .tp-card').first().click(); await page.waitForSelector('.menu'); const names = await page.$$eval('.menu button', (l) => l.map((e) => e.textContent)); assert.ok(names.length >= 2, names.join()); await page.locator('.menu button').nth(1).click(); await page.waitForFunction(() => window.app.store.doc.pages.length > 1); assert.equal(await state(() => window.app.store.doc.pages[0].nodes.length), 1); clean();
});
test('배경: 색·그라디언트·무늬·질감을 모두 입힌다', async () => {
  await state(() => window.app.openLeft('background')); await settle(page, 500); const r = await state(async () => { const { app } = window; const list = [...document.querySelectorAll('.bg-tile')]; const bad = []; const seen = new Set(); for (const el of list) { el.click(); await new Promise((r2) => { setTimeout(r2, 0); }); seen.add(JSON.stringify(app.store.page.bg)); if (!el.classList.contains('on')) bad.push(`${el.title}: 고른 표시 없음`); await app.thumb(80); } return { count: list.length, seen: seen.size, bad }; }); assert.ok(r.count >= 100, `배경 ${r.count}가지`); assert.equal(r.seen, r.count); assert.deepEqual(r.bad, []); clean();
});
test('글꼴이 모두 실제로 열린다', async () => {
  await state(() => { const { app } = window; app.insert(app.make.text('글꼴', { size: 90 })); }); await page.click('.inspector .font-btn'); await page.waitForSelector('.font-list, .fonts, .popover'); const r = await state(async () => { const { app } = window; const list = [...new Set([...document.fonts].map((f) => `${f.weight.split(' ')[0]} 40px "${f.family.replaceAll('"', '')}"`))]; const bad = []; for (const f of list) { try { const got = await document.fonts.load(f, '가A1'); if (!got.length) bad.push(f); } catch (e) { bad.push(`${f}: ${e.message}`); } } void app; return { families: new Set([...document.fonts].map((f) => f.family)).size, bad }; }); assert.ok(r.families >= 60, `글꼴 ${r.families}가지`); assert.deepEqual(r.bad, []); await page.keyboard.press('Escape'); clean();
});
test('찾기: 결과가 없으면 안내가 나오고, 지우면 돌아온다', async () => {
  for (const id of ['templates', 'text', 'elements', 'tools']) { await state((t) => window.app.openLeft(t), id); const box = page.locator('.panel:visible input').first(); await box.fill('없는것없는것'); await settle(page, 200); const t = await state(() => [...document.querySelectorAll('.panel')].find((e) => e.offsetParent).textContent); assert.match(t, /없어요/, `${id} 안내`); await box.fill(''); await settle(page, 200); } clean();
});
