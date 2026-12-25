// 시작점: 불러오기, 고리, 화질 조절
import { Engine, bakePano } from './gfx/engine.js';
import { Fx } from './gfx/fx.js';
import { G } from './game/core.js';
import { buildAssets, forge, grain, warm } from './game/assets.js';
import { Player } from './game/player.js';
import { Cam } from './game/camera.js';
import { Input } from './game/input.js';
import { tick, render, flow, startStage, startRun, STAGES } from './game/game.js';
import { enterTitle } from './game/title.js';
import { UI } from './ui/ui.js';
import { load } from './core/save.js';
import { Audio } from './audio/engine.js';
import { desk } from './core/desk.js';

const $ = (i) => document.getElementById(i), bar = (k, t) => { $('bbar').style.transform = `scaleX(${k})`; if (t) $('bmsg').textContent = t; }, breathe = () => new Promise((r) => setTimeout(r, 0));
const phone = matchMedia('(pointer: coarse)').matches; const au = (G.au = new Audio({ q: 1 })); const Q = new URLSearchParams(location.search);

function guess() { const m = navigator.deviceMemory || 8, c = navigator.hardwareConcurrency || 4; return phone ? (m >= 6 && c >= 6 ? 1 : 0) : c >= 6 ? 2 : 1; }
async function boot() {
  au.hire();
  G.save = load(); const o = G.save.opt, q = Q.has('q') ? +Q.get('q') : o.q >= 0 ? o.q : guess(); bar(0.03, '먹을 가는 중'); await breathe();
  const canvas = $('gl'); let E; try { E = G.E = new Engine(canvas, { quality: q }); } catch (e) { $('bmsg').textContent = desk ? '이 컴퓨터에서 3D 화면을 열지 못했다. 그래픽 드라이버를 새로 깔고 다시 켜 줘.' : '이 브라우저에서는 3D 화면(WebGL2)을 열 수 없어. 다른 브라우저로 열어 줘.'; console.error(e); return; }
  const dpr = () => Math.min(devicePixelRatio || 1, q >= 2 ? 2 : q === 1 ? 1.5 : 1.15) * (phone && q < 2 ? 0.9 : 1); const fit = () => { E.resize(innerWidth, innerHeight, dpr()); }; fit(); addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 250));
  bar(0.10, '종이를 펴는 중'); await breathe(); const fonts = Promise.all(['64px dokdo', '32px "Yuji Boku"', '20px song', '16px gowun', '700 16px gowun'].map((f) => document.fonts.load(f, '귀龜'))).catch(() => {}); await UI.bake();
  bar(0.2, '산을 그리는 중'); const pano = bakePano(E.r, q ? 4096 : 2048, q ? 256 : 128); let k; while ((k = pano.step()) < 1) { bar(0.2 + k * 0.14); await breathe(); }
  grain(q); let i = 0; const T = ['배를 짓는 중', '노를 거는 중', '화약을 재는 중', '귀신을 부르는 중']; for (const p of buildAssets(E.scene)) { bar(0.34 + p * 0.34, T[Math.min(3, Math.floor(p * 4))]); if (i++ % 2) await breathe(); }
  bar(0.69, '용을 깨우는 중'); for (const _ of forge()) await breathe();
  G.fx = new Fx(E.scene, q); G.P = new Player(E.scene); G.cam = new Cam(E.cam); G.inp = new Input(canvas); document.documentElement.classList.toggle('touch', G.inp.touch); bar(0.72, '줄을 고르는 중'); await breathe();
  au.o.q = q; for (const p of au.build()) { bar(0.72 + p * 0.24); await (p < 0.97 && au.job ? new Promise((r) => setTimeout(r, 30)) : breathe()); } await fonts; const ui = (G.ui = new UI($('ui'))); ui.qNow = q; for (const n of ['mus', 'shake']) ui.applyOpt(n);
  document.addEventListener('visibilitychange', () => { au.hide(document.hidden); if (document.hidden && G.mode === 'play') ui.pause(); }); const wake = () => { au.unlock(); }; addEventListener('pointerdown', wake); addEventListener('keydown', wake); let seen = 0; addEventListener('pointermove', () => { seen = performance.now(); });
  enterTitle(); ui.menus.title(true); if (desk) wake(); else ui.menus.platform(); bar(0.98, '닻을 올리는 중'); await breathe(); const td = G.titleDraw; let cool; G.titleDraw = (dt) => { td(dt); cool = warm(E.scene, G.fx, 0, 30); }; render(0.016, 0.016); cool(); G.titleDraw = td; bar(1); await breathe();
  // 화질을 저절로 맞춘다
  let last = performance.now(), acc = 0, n = 0, low = 0, high = 0, tries = 0, base = 0, stuck = false, hush = false, busy = false; const auto = o.q < 0;
  const adapt = (f) => {
    if (f < 46) { low++; high = 0; } else { low = 0; high = f > 57 ? high + 1 : 0; }
    if (low >= 2) {
      low = 0; if (!tries++) base = f;
      if (!stuck && tries === 3 && f < base * 1.08) { stuck = true; E.setScale(1); } // 해상도를 낮춰도 그대로면 화면 주사율이 묶인 것이다
      else if (!stuck && E.scale > 0.62) E.setScale(Math.max(0.6, E.scale - 0.12)); else if (auto && E.reflOn !== false) E.reflOn = false; else if (auto && E.shadowOn !== false) E.shadowOn = false;
    }
    if (high > 14 && E.scale < 1) { high = 0; E.setScale(Math.min(1, E.scale + 0.08)); }
  };
  const loop = (now) => {
    requestAnimationFrame(loop); if (window.__hold) return; const raw = (now - last) / 1000; last = now; const rdt = Math.min(raw, 0.05); G.inp.poll(); const dt = tick(rdt); ui.update(rdt); if (G.au) G.au.update(rdt); render(dt, rdt);
    const calm = G.mode === 'play' && now - seen > 2500; if (calm !== hush) { hush = calm; document.documentElement.classList.toggle('hush', calm); } if (desk && busy !== (G.mode === 'play')) desk.awake((busy = !busy));
    if (raw < 1 && !document.hidden) { acc += raw; n++; if (acc > 1) { adapt(n / acc); acc = n = 0; } }
  }; requestAnimationFrame(loop); setTimeout(() => $('boot').classList.add('off'), 120); setTimeout(() => $('boot').remove(), 1400); window.__ready = 1; if (Q.has('dev')) window.__dev = { G: { startStage, startRun, STAGES }, ui, tick, render, step: (sec, dt = 1 / 30) => { for (let t = 0; t < sec; t += dt) { const d = tick(dt); ui.update(dt); flow(d, dt); E.surf.fs.n = E.surf.ds.n = 0; } }, draw: (n = 2, dt = 1 / 30) => { for (let i = 0; i < n; i++) { const d = tick(dt); ui.update(dt); render(d, dt); } } };
}
boot();
