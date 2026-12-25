// 시험 도우미: 앱을 띄우고, 마우스·키보드로 조작하고, 결과를 확인한다
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
const load = () => { for (const from of [require, createRequire('/opt/')]) { try { return from('playwright'); } catch { /* 다음 곳에서 찾는다 */ } } throw new Error('playwright 를 찾지 못했어요. npm i -D playwright 로 설치해 주세요'); };

/** 앱을 띄운다. errors 에는 화면에서 난 모든 오류가 쌓인다 */
export async function open({ width = 1440, height = 900, scale = 1 } = {}) {
  const { chromium } = load(); const server = await serve(); const browser = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } }); const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] }); const page = await context.newPage(); const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/^INFO:/.test(m.text())) errors.push(m.text()); }); page.on('filechooser', () => {}); /* 파일 창 가로채기를 늘 켜 둔다. 켜고 끄기를 되풀이하면 놓칠 때가 있다 */ page.on('pageerror', (e) => errors.push(e.stack || e.message));
  await page.goto(server.url); await page.waitForFunction(() => document.documentElement.classList.contains('ready') && window.app); return { page, context, browser, server, errors, async close() { await browser.close(); server.close(); } };
}
/** 새 작업을 만들고 편집 화면으로 간다 */
export async function fresh(page, { width = 1080, height = 1080, bg = '#ffffff' } = {}) {
  await page.evaluate(async ([w, h, c]) => { const { app } = window; app.setTool('select'); await app.create({ width: w, height: h }); if (c !== '#ffffff') app.store.patchPage({ bg: c }, '배경'); app.store.past = []; app.ui.start.close(); app.prefs.tools = {}; app.prefs.color = '#ff5a3c'; app.prefs.color2 = '#1c1c1f'; app.stage.zoomFit(); }, [width, height, bg]);
}
/** 페이지 좌표 → 창 좌표 */
export const at = (page, x, y) => page.evaluate(([px, py]) => { const r = window.app.stage.over.getBoundingClientRect(); const [sx, sy] = window.app.stage.toScreen(px, py); return [r.left + sx, r.top + sy]; }, [x, y]);
/** 페이지 좌표 점들을 따라 끈다 */
export async function drag(page, pts, { steps = 5, hold = [] } = {}) {
  for (const k of hold) await page.keyboard.down(k); const [x0, y0] = await at(page, ...pts[0]); await page.mouse.move(x0, y0); await page.mouse.down(); for (const p of pts.slice(1)) { const [x, y] = await at(page, ...p); await page.mouse.move(x, y, { steps }); } await page.mouse.up(); for (const k of hold) await page.keyboard.up(k);
}
export async function click(page, x, y, opt = {}) { const [px, py] = await at(page, x, y); await page.mouse.click(px, py, opt); }
export const nodes = (page) => page.evaluate(() => window.app.store.page.nodes);
export const settle = (page, ms = 60) => page.evaluate((t) => new Promise((r) => { requestAnimationFrame(() => setTimeout(r, t)); }), ms);
/** 시험용 사진(하늘과 언덕, 붉은 공)을 넣고 그 요소를 돌려준다 */
export async function addPhoto(page, { w = 800, h = 600, plain = false } = {}) {
  const id = await page.evaluate(async ([W, H, flat]) => {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); const s = g.createLinearGradient(0, 0, 0, H); s.addColorStop(0, '#5aa9e6'); s.addColorStop(1, '#d7efff'); g.fillStyle = flat ? '#f3f4f6' : s; g.fillRect(0, 0, W, H); if (!flat) { g.fillStyle = '#4c9a5b'; g.beginPath(); g.ellipse(W * 0.4, H * 1.05, W * 0.8, H * 0.35, 0, 0, 7); g.fill(); } g.fillStyle = '#d7263d'; g.beginPath(); g.arc(W / 2, H / 2, H * 0.2, 0, 7); g.fill(); for (let i = 0; i < (flat ? 0 : 24); i++) { g.fillStyle = i % 2 ? '#222' : '#fff'; g.fillRect(W * 0.1 + i * 6, H * 0.15, 6, 40); }
    const blob = await new Promise((r) => { c.toBlob(r, 'image/png'); }); const { app } = window; app.placeImages(await app.readImages([new File([blob], '시험 사진.png', { type: 'image/png' })])); return app.store.sel[0];
  }, [w, h, plain]); await settle(page); return id;
}
/** 지금 페이지를 그려서 색을 읽는다 */
export const pixel = (page, x, y) => page.evaluate(async ([px, py]) => { const { app } = window; const c = await app.thumb(app.store.size.width); const d = c.getContext('2d').getImageData(Math.round(px), Math.round(py), 1, 1).data; return [...d]; }, [x, y]);
