// 도구 시험이 함께 쓰는 것: 앱 하나를 띄워 두고 도구마다 새 작업에서 시험한다
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { addPhoto, at, click, drag, fresh, nodes, open, pixel, settle } from './kit.mjs';

export { addPhoto, assert, at, click, drag, fresh, nodes, pixel, settle, test };
export let page; export let ui; // eslint-disable-line import/no-mutable-exports
before(async () => { ui = await open(); page = ui.page; page.setDefaultTimeout(8000); });
after(async () => { await ui?.close(); });

const setOpt = (id, o) => page.evaluate(([t, v]) => { for (const [k, x] of Object.entries(v)) window.app.setOpt(t, k, x); }, [id, o]);
export const pick = async (id, o) => { if (o) await setOpt(id, o); await page.evaluate((t) => window.app.setTool(t), id); assert.equal(await page.evaluate(() => window.app.tool), id); };
export const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || '값'}: ${a} 이(가) ${b} 근처(±${tol})여야 해요`);
export const state = (fn, arg) => page.evaluate(fn, arg);
export const last = async () => (await nodes(page)).at(-1);
/** 사진의 한 점(0~1)에서 색과 투명도를 읽는다 */
export const photoPixel = (id, u, v) => state(async ([i, x, y]) => { const { app } = window; const n = app.store.find(i); const c = await app.testCanvas(n.asset); const d = c.getContext('2d').getImageData(Math.round(x * (c.width - 1)), Math.round(y * (c.height - 1)), 1, 1).data; return [...d]; }, [id, u, v]);

/** 도구 하나를 시험한다. 끝날 때 화면 오류가 없어야 한다 */
export function tool(id, name, fn, opt = {}) {
  test(`${name} (${id})`, async () => { ui.errors.length = 0; await fresh(page, opt); await fn(); await settle(page); assert.deepEqual(ui.errors, [], '화면에서 오류가 났어요'); });
}
