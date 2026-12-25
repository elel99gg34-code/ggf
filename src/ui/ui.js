// 화면 총괄: 게임이 부르는 모든 UI 함수가 여기 모인다
import { el, re } from './dom.js';
import { Hud } from './hud.js';
import { Menus } from './menus.js';
import { Talismans } from './talisman.js';
import { Diary } from './diary.js';
import { paper, swash, rope } from './brush.js';
import { G, after, sfx } from '../game/core.js';
import { startRun, startStage, sailOn, DIFF, STAGES, clearWorld } from '../game/game.js';
import { setPal } from '../gfx/palette.js';
import { enterTitle, prologue, epilogue } from '../game/title.js';
import { save } from '../core/save.js';
import { ease, clamp } from '../core/math.js';

const blob = (c, type = 'image/jpeg', q = 0.86) => new Promise((r) => c.toBlob((b) => r(URL.createObjectURL(b)), type, q));
export class UI {
  constructor(root) { this.root = root; this.hud = new Hud(root, this); this.cardsUI = new Talismans(root, this); this.diary = new Diary(root, this); this.menus = new Menus(root, this); this.card = el('div#stage'); this.cap = el('div#caption', null, el('p'), el('button.skip', { text: '건너뛰기', onclick: () => this.skip && this.skip() })); root.append(this.card, this.cap); this.wp = null; this.hold = 0; }
  // 종이와 획을 구워 CSS 변수로 넘긴다
  static async bake() {
    const R = document.documentElement.style, S = { hanji: paper(512, 512, { base: [236, 222, 186], dark: 0, fib: 620, tile: true, stain: 0.07 }), yel: paper(300, 460, { base: [231, 190, 96], dark: 0.13, fib: 260, seed: 11 }), pale: paper(300, 460, { base: [236, 226, 200], dark: 0.12, fib: 260, seed: 12 }), red: paper(300, 460, { base: [166, 40, 26], dark: 0.16, fib: 240, seed: 13, fibCol: 'rgba(255,190,140,.10)' }), jade: paper(300, 460, { base: [176, 205, 178], dark: 0.13, fib: 260, seed: 14 }), evo: paper(300, 460, { base: [24, 34, 72], dark: 0.2, fib: 220, seed: 15, fibCol: 'rgba(238,204,120,.13)' }), book: paper(640, 640, { base: [240, 229, 198], dark: 0, fib: 900, seed: 16, tile: true, stain: 0.07 }) };
    await Promise.all(Object.entries(S).map(async ([k, c]) => R.setProperty('--p-' + k, `url(${await blob(c)})`))); const W = { sw1: swash(1280, 220, '#000000', 5, 0.62), sw2: swash(760, 96, '#000000', 8, 0.30), sw3: swash(760, 200, '#000000', 12, 0.40), rope: rope() }; await Promise.all(Object.entries(W).map(async ([k, c]) => R.setProperty('--' + k, `url(${await blob(c, 'image/png')})`)));
    const b = document.createElement('canvas'); b.width = 256; b.height = 1024; const x = b.getContext('2d'); x.fillStyle = '#000'; x.beginPath(); x.moveTo(0, 0); for (let i = 0; i <= 64; i++) x.lineTo(i * 4, 512 + Math.sin(i * 0.7) * 12 + Math.sin(i * 1.9 + 1) * 9 + (Math.random() - 0.5) * 16 + Math.sin(i * 0.23) * 22); x.lineTo(256, 0); x.fill(); R.setProperty('--burn', `url(${await blob(b, 'image/png')})`);
  }
  // ---- 게임이 부르는 것
  toast(a, b) { this.hud.toast(a, b); } shout(t) { this.hud.shout(t); } warn(n) { this.hud.warnBoss(n, STAGES[G.stage % 3].n === '월하해' ? '白骨大將船' : STAGES[G.stage % 3].n === '뇌우해' ? '蛟龍' : '黑龍'); }
  boss(e) { this.hud.boss(e); } kill(T) { after(1.2, () => { this.hud.toast(`${T.name} 격침`, '바다가 잠시 숨을 고른다'); }); const k = { 백골대장선: 'flagship', 이무기: 'imugi', 흑룡: 'dragon' }[T.name]; if (k) { G.save.foes[k] = (G.save.foes[k] || 0) + 1; save(); } }
  foe() {} ready(k) { if (k === 'dash') re(this.hud.n.da, 'flash'); } xpPulse() { re(this.hud.n.xpg, 'pop'); }
  joy(j) { const n = this.hud.n.joy; n.classList.toggle('on', !!j); if (j) { n.style.transform = `translate(${j.x0}px,${j.y0}px)`; n.firstChild.style.transform = `translate(${j.x * 46}px,${-j.y * 46}px)`; } }
  cards(L) { this.cardsUI.open(L); if (G.au) G.au.duck(1); } chest(L) { this.cardsUI.chest(L); if (G.au) G.au.duck(1); }
  stage(S, i) { const c = this.card; c.replaceChildren(el('div.sw'), el('span', { text: S.h }), el('strong', { text: S.n }), el('p', { text: S.s }), G.loop ? el('em', { text: `${G.loop + 1}회차` }) : ''); if (!G.bot || G.botUi) re(c, 'on'); this.hud.reset(); this.hud.show(true); void i; }
  tip(t) { this.hud.tip(t); }
  caption(t) { const p = this.cap.firstChild; this.cap.classList.toggle('on', t !== null); if (t !== null) { p.textContent = t; re(p, 'in'); } }
  // 먹이 번졌다가 걷힌다
  wipe(fn, o = {}) { if (this.wp) { if (this.wp.s === 0) { const f = this.wp.fn; this.wp.fn = () => { f(); fn(); }; } else this.nx = [fn, o]; return; } this.wp = { t: 0, fn, d: o.d || 0.75, h: o.h || 0.12, s: 0 }; sfx('ink'); }
  pause() { if (G.mode !== 'play' || this.wp || G.P.dead) return; G.mode = 'pause'; G.inp.keys.clear(); this.menus.open('pause'); if (G.au) G.au.duck(1); }
  resume() { if (G.mode === 'pause') { G.mode = 'play'; G.inp.clear(); if (G.au) G.au.duck(0); } }
  open(id) { this.menus.open(id); }
  // r: 세워 둔 배. 있으면 그 바다 어귀에서 잇는다
  start(diff, r) {
    this.menus.closeAll(); if (G.au) G.au.unlock(); const first = !G.save.intro; this.wipe(() => { this.menus.title(false); G.titleOff && G.titleOff(); if (r) { let i = 0; try { sailOn(r); i = r.g.stage; } catch (e) { console.error(e); startRun(1); } this.launch(i); return; } startRun(diff); if (first) { G.save.intro = 1; save(); prologue(this, () => this.wipe(() => this.launch())); } else this.launch(); });
  }
  launch(i = 0) { G.titleOff && G.titleOff(); G.mode = 'play'; startStage(i, false); if (i) setPal(STAGES[i % 3].pal, 0); G.cam.release(0); G.cam.shot = null; G.cam.rel = 0; G.cam.snap(); if (!G.save.tip.move) this.teach(); }
  // 첫 출항에서만 짧게 가르친다
  teach() {
    const T = G.save.tip, tc = () => G.inp.touch; const ask = [[() => (tc() ? '화면 <b>왼쪽을 끌어</b> 배를 돌린다' : '<kbd>A</kbd><kbd>D</kbd> 로 배를 돌린다'), () => Math.abs(G.P.w) > 0.45, 1.2], [() => '적을 <b>옆구리</b>에 두면 대포가 저절로 쏜다', () => G.kills >= 3, 0], [() => (tc() ? '<b>충파</b> 단추로 들이받는다. 그동안은 맞지 않는다' : '<kbd>Space</kbd> 로 들이받는다. 그동안은 맞지 않는다'), () => G.stat.dash >= 1, 0], [() => '초록 <b>혼불</b>을 모으면 부적을 고른다', () => G.P.level >= 2, 0], [() => (tc() ? '용머리가 달아올랐다. <b>숨결</b> 단추를 누른다' : '용머리가 달아올랐다. <kbd>E</kbd> 로 불을 뿜는다'), () => G.stat.breath >= 1, 0, () => G.P.gauge >= 1]]; T.move = 1; save(); this.tq = ask; this.th = 0; this.tw = 2.8;
  }
  teachStep(dt) { if (!this.tq) return; if (G.mode !== 'play' || G.P.dead) { this.tip(null); this.tOn = 0; return; } if (this.tw > 0) { this.tw -= dt; return; } const q = this.tq[0]; if (!q) { this.tq = null; this.tip(null); return; } if (q[3] && !q[3]()) { if (this.tOn) { this.tip(null); this.tOn = 0; } return; } if (!this.tOn) { this.tOn = 1; this.tip(q[0]()); } if (q[1]()) { this.th += dt; if (this.th > (q[2] || 0.1)) { this.tq.shift(); this.tip(null); this.tOn = 0; this.th = 0; this.tw = 0.9; } } }
  // ---- 끝맺음
  settle(win) { if (win) G.bonus += 250; const S = G.save, k = DIFF[G.diff].coin * (1 + (G.P.S.coin - 1)); let c = Math.round((G.coins + G.kills * 0.05 + G.stat.bosses.length * 60 + G.bonus) * k) - (G.paid || 0); c = Math.max(0, c); G.paid = (G.paid || 0) + c; S.coins += c; if (!G.counted) { S.runs++; G.counted = 1; } if (win) S.wins++; for (const t in G.stat.kills) { const n = Math.max(0, G.stat.kills[t] - (G.kc[t] || 0)); S.foes[t] = (S.foes[t] || 0) + n; G.kc[t] = (G.kc[t] || 0) + n; } if (S.run) { Object.assign(S.run.g, { paid: G.paid, counted: 1 }); S.run.kc = { ...G.kc }; } const b = S.best; b.t = Math.max(b.t, G.runT); b.kills = Math.max(b.kills, G.kills); b.stage = Math.max(b.stage, G.stat.bosses.length); b.combo = Math.max(b.combo, G.stat.maxCombo); save(); return c; }
  // 창이 닫히거나 화면이 끊길 때 여태 번 것을 챙긴다. 여러 번 불려도 두 번 주지 않는다
  bank() { if (G.mode === 'play' || G.mode === 'pause' || G.mode === 'card') this.settle(false); }
  result(win) { this.settle(win); const c = G.paid - (G.told || 0); G.told = G.paid; this.hud.show(false); this.tip(null); this.diary.open(win, c); if (win && G.au) G.au.play('gong'); }
  again() { this.wipe(() => { if (G.au) G.au.duck(0); this.diary.close(); startRun(G.diff); this.launch(); }); }
  deeper() { this.wipe(() => { this.diary.close(); G.loop++; G.win = 0; G.lvLock = false; G.P.inv = 3; G.mode = 'play'; startStage(G.loop * 3, false); G.cam.release(0); G.cam.shot = null; G.cam.rel = 0; G.cam.snap(); this.hud.show(true); }); }
  quit() { this.wipe(() => { this.settle(false); this.goHome(); }); }
  home() { this.wipe(() => this.goHome()); }
  goHome() { if (G.au) G.au.duck(0); this.diary.close(); this.menus.closeAll(); this.hud.show(false); this.hud.boss(null); this.tip(null); this.tq = null; clearWorld(); enterTitle(); this.menus.title(true); }
  ending() { this.hud.show(false); this.tip(null); epilogue(this, () => this.result(true)); }
  applyOpt(k) { const o = G.save.opt; if (k === 'mus' || k === 'sfx') G.au && G.au.vol(o.mus, o.sfx); G.opt.shake = o.shake; G.opt.dmgNum = !!o.num; G.opt.flash = o.flash; }
  key(code, e) {
    if (this.wp) return; if (this.skip && (code === 'Space' || code === 'Enter' || code === 'Escape' || code === 'PadA')) { this.skip(); return; } if (this.cardsUI.key(code)) { if (e) e.preventDefault(); return; } if (this.menus.key(code)) { if (e) e.preventDefault(); return; } if (code === 'Escape' || code === 'KeyP') { if (G.mode === 'play') this.pause(); }
  }
  update(rdt) {
    const mu = G.mode === 'card' || G.mode === 'pause' || G.mode === 'over'; if (mu !== this.mu) { this.mu = mu; this.root.classList.toggle('mute', mu); } this.hud.update(rdt); this.teachStep(rdt); const w = this.wp, F = G.E.fx; if (w) { w.t += rdt; if (w.s === 0) { const k = clamp(w.t / w.d); F.ink = ease.io2(k); F.inkMode = 1; if (k >= 1) { w.s = 1; w.t = 0; const f = w.fn; f(); this.wpHold = 2; } } else if (w.s === 1) { F.ink = 1; if (this.wpHold-- <= 0 && w.t > w.h) { w.s = 2; w.t = 0; } } else { const k = clamp(w.t / (w.d * 1.25)); F.ink = 1 - ease.io2(k); F.inkMode = 1; if (k >= 1) { F.ink = 0; this.wp = null; if (this.nx) { const [f, o] = this.nx; this.nx = null; this.wipe(f, o); } } } }
  }
}
