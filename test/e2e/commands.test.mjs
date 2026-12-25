// 명령 시험: 모든 명령을 여러 상황에서 실행하고, 단축키·이름·우클릭 메뉴를 확인한다
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { fresh, open, settle } from './kit.mjs';

let ui; let page;
before(async () => { ui = await open(); page = ui.page; page.setDefaultTimeout(8000); await page.evaluate(() => { window.print = () => {}; }); });
after(async () => { await ui?.close(); });
beforeEach(async () => { ui.errors.length = 0; await fresh(page); });
const state = (fn, arg) => page.evaluate(fn, arg); const clean = () => assert.deepEqual(ui.errors, []);

for (const how of ['없음', '도형', '여럿', '글자', '사진', '그룹', '편집 중', '잠긴 것']) {
  test(`모든 명령을 실행해도 오류가 없다 (고른 것: ${how})`, async () => {
  const skip = ['open', 'save', 'saveAs', 'import']; const ids = await state(async (no) => { const { COMMANDS } = window.app.lab; return COMMANDS.map((c) => c.id).filter((i) => !no.includes(i)); }, skip); assert.ok(ids.length > 60, `명령 ${ids.length}개`);
    const bad = await state(async ([list, h]) => {
      const { app } = window; const { make } = app; const out = []; const tick = (ms = 0) => new Promise((r) => { setTimeout(r, ms); }); window.photoAsset ||= await (async () => { const c = document.createElement('canvas'); c.width = 60; c.height = 40; c.getContext('2d').fillRect(0, 0, 30, 40); const b = await new Promise((r) => { c.toBlob(r); }); return (await app.readImages([new File([b], 'p.png', { type: 'image/png' })]))[0]; })();
      for (const id of list) {
        app.savedDraft = app.store.doc; await app.create({ width: 1080, height: 1080 }); app.ui.start.close(); const put = (n, x, y) => app.insert(n, { at: { x, y } }).id; const l = [];
        if (h !== '없음') l.push(put(h === '글자' || h === '편집 중' ? make.text('글자', { size: 90 }) : h === '사진' ? app.imageNode(window.photoAsset) : make.shape('rect', { w: 200, h: 160 }), 400, 400)); if (['여럿', '그룹'].includes(h)) { l.push(put(make.shape('star', { w: 100, h: 100 }), 700, 500), put(make.text('셋', { size: 50 }), 200, 800)); } app.store.select(l); if (h === '그룹') app.run('group'); if (h === '편집 중') app.text.start(l[0], { all: true }); if (h === '잠긴 것') app.run('lock');
        try { app.run(id); await tick(); if (!app.store.doc.pages.length || !app.store.page) out.push(`${id}: 페이지가 없어짐`); await app.thumb(30); } catch (e) { out.push(`${id}: ${e.message}`); }
        for (let k = 0; k < 3 && document.querySelector('dialog[open], .present, .menu'); k++) { const d = document.querySelector('dialog[open]'); if (d) d.dispatchEvent(new Event('cancel', { cancelable: true })); document.querySelector('.present')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); document.querySelectorAll('dialog[open]').forEach((q) => q.close()); await tick(); } if (document.querySelector('dialog[open], .present')) out.push(`${id}: 창이 안 닫힘`); app.setPref('leftOpen', true); app.setPref('rightOpen', true); if (app.prefs.theme !== 'dark') app.setTheme('dark'); await window.app.working;
      } return out;
    }, [ids, how]); assert.deepEqual(bad, []); clean();
  });
}
test('단축키가 겹치지 않고, 모든 단추에 이름이 있다', async () => {
  const r = await state(() => { const { COMMANDS, TOOLS } = window.app.lab; const keys = [...COMMANDS.flatMap((c) => [c.key, c.alt]), ...TOOLS.map((t) => t.key)].filter(Boolean); const twice = keys.filter((k, i) => keys.indexOf(k) !== i); const noName = [...document.querySelectorAll('button, input, [role=button]')].filter((b) => !(b.getAttribute('aria-label') || b.title || b.textContent.trim() || b.labels?.[0]?.textContent.trim())).map((b) => b.outerHTML.slice(0, 120)); return { twice, noName }; }); assert.deepEqual(r.twice, []); assert.deepEqual(r.noName, []); clean();
});
test('우클릭 메뉴: 도형, 글자, 사진, 빈 곳', async () => {
  await state(() => { const { app } = window; app.insert(app.make.shape('rect', { w: 300, h: 300 }), { at: { x: 300, y: 300 } }); app.insert(app.make.text('글자', { size: 120 }), { at: { x: 800, y: 300 } }); app.store.select([]); }); for (const [x, y] of [[300, 300], [800, 300], [540, 900]]) { const [px, py] = await state(([a, b]) => { const r = window.app.stage.over.getBoundingClientRect(); const [sx, sy] = window.app.stage.toScreen(a, b); return [r.left + sx, r.top + sy]; }, [x, y]); await page.mouse.click(px, py, { button: 'right' }); await page.waitForSelector('.menu'); assert.ok(await page.locator('.menu button').count() >= 4); const box = await page.locator('.menu').boundingBox(); assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 1440 && box.y + box.height <= 900, '메뉴가 화면 안에'); await page.keyboard.press('Escape'); await settle(page); } clean();
});
