// 전투 화면: 내구, 경험, 무장, 비기, 해도, 우두머리, 길잡이
import * as THREE from '../../vendor/three.module.min.js';
import { el, num, mmss, once, re } from './dom.js';
import { icon } from './brush.js';
import { G } from '../game/core.js';
import { WEAPONS, PASSIVES } from '../game/cards.js';
import { STAGES } from '../game/director.js';
import { clamp, dist2, TAU } from '../core/math.js';

const V = new THREE.Vector3();
export class Hud {
  constructor(root, ui) {
    this.ui = ui; this.o = once(); const n = (this.n = {});
    const slot = (k) => el('div.slot' + (k ? '.sm' : ''), null, el('img', { alt: '' }), el('i'));
    this.root = el('div#hud', null,
      el('div.xp', null, n.xp = el('b'), n.xpg = el('i')),
      el('div.tl', null,
        el('div.lvrow', null, n.lv = el('div.lv', { text: '1' }), el('div.hpw', null, el('div.hpb', null, n.hpl = el('em'), n.hp = el('b')), n.hpt = el('span.hpt'))),
        n.wp = el('div.wps', null, Array.from({ length: 6 }, () => slot(0))), n.ps = el('div.wps.p', null, Array.from({ length: 6 }, () => slot(1)))),
      n.top = el('div.tc', null, n.time = el('div.time', { text: '0:00' }), el('div.route', null, n.rt = el('b'), n.rs = el('i'), el('s')), n.sn = el('div.sn')),
      n.boss = el('div.boss', null, el('div.bn', null, n.bh = el('span'), n.bn = el('b')), el('div.bbar', null, n.bl = el('em'), n.bb = el('b'), n.bp = el('u')), n.bs = el('div.bsub')),
      el('div.tr', null, el('div.cnt', null, el('span', null, el('img', { src: icon('kill', 40), alt: '격침' }), n.kill = el('b', { text: '0' })), el('span', null, el('img', { src: icon('coin', 40), alt: '엽전' }), n.coin = el('b', { text: '0' })), n.pz = el('button.pz', { 'aria-label': '일시정지', title: '일시정지 (Esc)' }, el('i'), el('i'))), n.map = el('canvas.map', { width: 264, height: 264, 'aria-hidden': 'true' })),
      n.combo = el('div.combo', null, n.cn = el('b'), el('span', { text: '연파' })),
      el('div.br', null, n.br = this.dial('breath', '용의 숨결', 'E'), n.da = this.dial('ram', '충파', 'Space')),
      n.mk = el('div.mks'), n.toast = el('div.toast', { role: 'status' }), n.shout = el('div.shout'), n.warn = el('div.warn'), n.tip = el('div.tip'), n.joy = el('div.joy', null, el('i')));
    root.append(this.root); this.mk = []; for (let i = 0; i < 12; i++) { const m = el('div.mk', null, el('i'), el('b')); n.mk.append(m); this.mk.push(m); } this.bars = []; for (let i = 0; i < 7; i++) { const b = el('div.eb', null, el('b')); n.mk.append(b); this.bars.push(b); }
    n.pz.addEventListener('click', () => ui.pause()); const tap = (b, k) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (G.mode === 'play') { G.inp[k] = true; re(b, 'hit'); } }); tap(n.da, 'dash'); tap(n.br, 'breath');
    this.mx = n.map.getContext('2d'); this.hpL = 1; this.bL = 1; this.f = 0; this.q = []; this.tT = 0; this.wsig = '';
  }
  dial(ic, name, key) { return el('button.dial.' + ic, { 'aria-label': name, tabindex: -1 }, el('div.ring'), el('img', { src: icon(ic, 96), alt: '' }), el('span', { text: name }), el('kbd', { text: key })); }
  show(v) { this.root.classList.toggle('on', v); }
  reset() { this.hpL = 1; this.q.length = 0; this.tT = 0; this.wsig = ''; const n = this.n; n.toast.className = 'toast'; n.shout.className = 'shout'; n.warn.className = 'warn'; n.boss.classList.remove('on'); n.tip.classList.remove('on'); this.o = once(); }
  toast(a, b) { this.q.push([a, b]); if (this.q.length > 3) this.q.splice(0, this.q.length - 3); }
  shout(t) { const s = this.n.shout; s.replaceChildren(...[...t].map((c, i) => el('span', { text: c === ' ' ? '\u00a0' : c, style: { animationDelay: i * 0.05 + 's' } }))); re(s, 'on'); }
  tip(t) { const n = this.n.tip; if (!t) { n.classList.remove('on'); return; } n.innerHTML = t; n.classList.add('on'); }
  warnBoss(name, hj) { const w = this.n.warn; w.replaceChildren(el('div.wb', null, el('p', { text: (hj + '　').repeat(8) })), el('strong', { text: name }), el('span', { text: '물이 끓어오른다' }), el('div.wb.b', null, el('p', { text: (hj + '　').repeat(8) }))); re(w, 'on'); }
  boss(e) { const n = this.n; this.b = e; n.boss.classList.toggle('on', !!e); n.top.classList.toggle('off', !!e); if (e) { this.bL = 1; n.bn.textContent = e.T.name; n.bh.textContent = e.T.hj; } }
  weapons() {
    const P = G.P, sig = P.wp.map((w) => w.id + w.lv + w.evo).join() + '|' + P.ps.map((w) => w.id + w.lv).join() + P.ramLv + P.brLv; if (sig === this.wsig) return; this.wsig = sig; const put = (s, w, max, evo) => { s.classList.toggle('has', !!w); s.classList.toggle('evo', !!evo); if (w) { s.firstChild.src = icon(w.id, 72, !!evo); s.title = (evo ? WEAPONS[w.id].evo.n : (WEAPONS[w.id] || PASSIVES[w.id]).n) + (evo ? '' : ` ${w.lv}단계`); s.lastChild.style.setProperty('--n', evo ? 5 : w.lv); s.lastChild.style.setProperty('--m', max); } };
    [...this.n.wp.children].forEach((s, i) => { const w = P.wp[i]; put(s, w, 5, w && w.evo); }); [...this.n.ps.children].forEach((s, i) => { const w = P.ps[i]; put(s, w, w ? PASSIVES[w.id].max : 5); });
  }
  update(rdt) {
    const P = G.P, n = this.n, o = this.o; if (!this.root.classList.contains('on')) return; this.f++;
    const k = clamp(P.hp / P.S.hp); this.hpL = this.hpL > k ? Math.max(k, this.hpL - rdt * 0.35) : k; o('hp', Math.round(k * 500), () => { n.hp.style.transform = `scaleX(${k})`; }); o('hpl', Math.round(this.hpL * 500), () => { n.hpl.style.transform = `scaleX(${this.hpL})`; }); o('hpt', Math.max(0, Math.ceil(P.hp)) + '/' + Math.round(P.S.hp), (v) => { const [a, b] = v.split('/'); n.hpt.innerHTML = `${a}<small>/${b}</small>`; }); o('low', k < 0.3, (v) => this.root.classList.toggle('low', v));
    const x = clamp(P.xp / P.need()); o('xp', Math.round(x * 400), () => { n.xp.style.transform = `scaleX(${x})`; n.xpg.style.left = x * 100 + '%'; }); o('lv', P.level, (v) => { n.lv.textContent = v; re(n.lv, 'pop'); });
    o('t', Math.floor(G.runT), (v) => { n.time.textContent = mmss(v); }); const S = STAGES[G.stage % 3]; o('sn', G.stage, () => { n.sn.textContent = S.n; }); const r = clamp((G.stageT || 0) / S.T); o('rt', Math.round(r * 300), () => { n.rt.style.width = r * 100 + '%'; n.rs.style.left = r * 100 + '%'; });
    o('kill', G.kills, (v) => { n.kill.textContent = num(v); }); o('coin', Math.floor(G.coins), (v) => { n.coin.textContent = num(v); re(n.coin, 'pop'); }); this.weapons();
    o('combo', G.combo, (v) => { n.combo.classList.toggle('on', v >= 8); if (v >= 8) { n.cn.textContent = v; n.cn.style.setProperty('--s', 1 + Math.min(0.6, v / 260)); re(n.cn, 'pop'); } });
    // 비기
    const cd = P.dashN >= 1 ? 1 : 1 - clamp(P.dashCd / P.cdMax()); o('da', Math.round(cd * 90), () => { n.da.style.setProperty('--k', cd); n.da.classList.toggle('rdy', cd >= 1); }); o('dn', P.S.ramN > 1 ? P.dashN : 0, (v) => { n.da.dataset.n = v || ''; }); const g = P.brT > 0 ? P.brT / P.S.breathT : P.gauge; o('br', Math.round(g * 120) + (P.brT > 0 ? 1000 : 0), () => { n.br.style.setProperty('--k', g); n.br.classList.toggle('rdy', P.gauge >= 1); n.br.classList.toggle('act', P.brT > 0); });
    if (this.b) { const e = this.b, h = clamp(e.hp / e.max); this.bL = this.bL > h ? Math.max(h, this.bL - rdt * 0.12) : h; o('bb', Math.round(h * 800), () => { n.bb.style.transform = `scaleX(${h})`; }); o('bl', Math.round(this.bL * 800), () => { n.bl.style.transform = `scaleX(${this.bL})`; }); o('bs', e.safe && !e.dying ? (e.under ? '물속에 숨었다' : '') : e.vuln ? '빈틈!' : '', (v) => { n.bs.textContent = v; }); }
    // 알림 줄
    this.tT -= rdt; if (this.tT <= 0 && this.q.length) { const [a, b] = this.q.shift(); n.toast.replaceChildren(el('strong', { text: a }), b ? el('span', { text: b }) : ''); re(n.toast, 'on'); this.tT = this.q.length ? 1.5 : 2.5; }
    this.marks(); if (this.f % 2 === 0) this.minimap();
  }
  // 화면 밖을 가리키는 길잡이와 적장의 내구
  marks() {
    const c = G.E.cam, W = innerWidth, H = innerHeight, P = G.P; let i = 0, j = 0; const T = []; if (G.boss && !G.boss.dead && !G.boss.dying) T.push([G.boss.x, G.boss.z, 'boss', '', 10]); for (const e of G.en) { if (e.boss && e !== G.boss && !e.dying) T.push([e.x, e.z, 'elite', '', 5]); else if (e.elite) T.push([e.x, e.z, 'elite', '', 6]); else if (e.type === 'treasure') T.push([e.x, e.z, 'gold', '', 6]); else if (e.prop && dist2(e.x, e.z, P.x, P.z) < 32000) T.push([e.x, e.z, 'crate', '', 3]); }
    for (const p of G.picks) if (p.k === 'chest') T.push([p.x, p.z, 'gold', '', 3]); else if (p.k !== 'coin' && dist2(p.x, p.z, P.x, P.z) > 900) T.push([p.x, p.z, 'crate', '', 2]); const s = G.dir.shr; if (s && !s.done) T.push([s.x, s.z, 'shr', '', 6]);
    const m = Math.min(W, H) * 0.075 + 20; for (const [x, z, k, , y] of T) {
      if (i >= this.mk.length) break; V.set(x, y, z).project(c); const back = V.z > 1; let sx = (V.x * 0.5 + 0.5) * W, sy = (-V.y * 0.5 + 0.5) * H; if (!back && sx > m * 0.6 && sx < W - m * 0.6 && sy > 40 && sy < H - 30) continue; let dx = sx - W / 2, dy = sy - H / 2; if (back) { dx = -dx; dy = Math.abs(dy) + H * 0.2; } const a = Math.atan2(dy, dx), hx = W / 2 - m, hy = H / 2 - m - 26; const q = Math.min(hx / Math.max(1e-3, Math.abs(Math.cos(a))), hy / Math.max(1e-3, Math.abs(Math.sin(a)))); const px = W / 2 + Math.cos(a) * q, py = H / 2 + Math.sin(a) * q + 10;
      const e = this.mk[i++]; if (e._k !== k) { e.className = 'mk on ' + k; e._k = k; } e.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`; e.firstChild.style.transform = `rotate(${(a * 57.2958).toFixed(0)}deg)`; const d = Math.round(Math.sqrt(dist2(x, z, P.x, P.z))); if (e._d !== d) { e._d = d; e.lastChild.textContent = d; }
    }
    for (; i < this.mk.length; i++) if (this.mk[i]._k) { this.mk[i].className = 'mk'; this.mk[i]._k = 0; }
    for (const e of G.en) { if (j >= this.bars.length) break; if (!(e.elite || e.type === 'treasure' || (e.boss && e !== G.boss) || e.type === 'armored') || e.dead || e.dying || e.under || e.hp >= e.max) continue; V.set(e.x, e.y + (e.serp ? 9 : 10 * (e.s || 1)), e.z).project(c); if (V.z > 1 || Math.abs(V.x) > 1 || Math.abs(V.y) > 1) continue; const b = this.bars[j++]; b.classList.add('on'); b.style.transform = `translate(${((V.x * 0.5 + 0.5) * W).toFixed(1)}px,${((-V.y * 0.5 + 0.5) * H).toFixed(1)}px)`; b.firstChild.style.transform = `scaleX(${clamp(e.hp / e.max).toFixed(3)})`; }
    for (; j < this.bars.length; j++) this.bars[j].classList.remove('on');
  }
  minimap() {
    const x = this.mx, P = G.P, R = 132, S = R / 165; x.clearRect(0, 0, 264, 264); x.save(); x.translate(R, R); x.beginPath(); x.arc(0, 0, R - 9, 0, TAU); x.clip(); const y = G.cam.yaw + G.cam.side + G.cam.ox, c = Math.cos(y), s = Math.sin(y); const T = (wx, wz) => { const dx = wx - P.x, dz = wz - P.z; return [-(dx * c - dz * s) * S, -(dx * s + dz * c) * S]; };
    x.fillStyle = 'rgba(28,21,18,.72)'; for (const i of G.isles) { const [a, b] = T(i.x, i.z); x.beginPath(); x.arc(a, b, Math.max(4, i.r * S * 1.1), 0, TAU); x.fill(); } const sh = G.dir.shr; if (sh) { const [a, b] = T(sh.x, sh.z); x.strokeStyle = '#c8741c'; x.lineWidth = 4; x.beginPath(); x.arc(a, b, sh.r * S, 0, TAU); x.stroke(); }
    const dot = (wx, wz, r, col) => { const [a, b] = T(wx, wz); const l = Math.hypot(a, b), k = l > R - 18 ? (R - 18) / l : 1; if (k < 1 && r < 6) return; x.fillStyle = col; x.beginPath(); x.arc(a * k, b * k, r, 0, TAU); x.fill(); };
    for (const e of G.en) if (e.prop) dot(e.x, e.z, 4, '#7a5a2a'); else if (e.type === 'treasure') dot(e.x, e.z, 7, '#d99a20'); else if (e.elite || (e.boss && e.mini)) dot(e.x, e.z, 8, '#1f7a5c'); else if (e.boss) { if (!e.under) dot(e.x, e.z, 13, '#a81f12'); } else dot(e.x, e.z, e.big ? 5.5 : 3.6, '#b3291a'); for (const p of G.picks) if (p.k !== 'coin') dot(p.x, p.z, 6, '#d99a20');
    x.rotate(-(P.h - y)); x.fillStyle = '#1c1512'; x.beginPath(); x.moveTo(0, -14); x.quadraticCurveTo(8, -2, 6, 11); x.lineTo(0, 7); x.lineTo(-6, 11); x.quadraticCurveTo(-8, -2, 0, -14); x.fill(); x.restore();
    const na = y; const nx = R + Math.sin(na) * (R - 24), ny = R - Math.cos(na) * (R - 24); x.fillStyle = '#b3291a'; x.font = '26px dokdo'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('북', nx, ny);
  }
}
