// 입력: 키보드, 마우스, 터치 조이스틱, 게임패드
import { clamp, angDiff } from '../core/math.js';
import { G } from './core.js';

export class Input {
  constructor(el) {
    this.keys = new Set(); this.steer = 0; this.thr = 0; this.dash = false; this.breath = false; this.breathHold = false; this.cx = this.cy = this.cz = 0; this.dragging = false; this.touch = matchMedia('(pointer: coarse)').matches; this.joy = null; this.look = null; this.padPrev = []; this.any = false;
    const K = this.keys; addEventListener('keydown', (e) => { if (e.repeat) return; K.add(e.code); this.any = true; if (G.mode === 'play' && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault(); if (G.mode === 'play') { if (e.code === 'Space' || e.code === 'ShiftLeft') this.dash = true; if (e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'KeyJ') this.breath = true; } if (G.ui) G.ui.key(e.code, e); });
    addEventListener('keyup', (e) => K.delete(e.code)); addEventListener('blur', () => { K.clear(); this.joy = null; if (G.mode === 'play' && G.ui && !G.bot) G.ui.pause(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && G.mode === 'play' && G.ui && !G.bot) G.ui.pause(); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    const down = (e) => {
      this.any = true; if (e.pointerType === 'touch') this.setTouch(true); else if (e.pointerType === 'mouse') this.setTouch(false);
      if (G.mode !== 'play') return; try { el.setPointerCapture(e.pointerId); } catch {}
      if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.5 && !this.joy) { this.joy = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 }; if (G.ui) G.ui.joy(this.joy); }
      else { this.look = { id: e.pointerId, x: e.clientX, y: e.clientY }; this.dragging = true; }
    };
    const move = (e) => {
      const j = this.joy; if (j && j.id === e.pointerId) { const R = 56; let dx = e.clientX - j.x0, dy = e.clientY - j.y0; const l = Math.hypot(dx, dy); if (l > R * 1.35) { const k = (l - R * 1.35) / l; j.x0 += dx * k; j.y0 += dy * k; dx = e.clientX - j.x0; dy = e.clientY - j.y0; } j.x = clamp(dx / R, -1, 1); j.y = clamp(-dy / R, -1, 1); if (G.ui) G.ui.joy(j); }
      const l = this.look; if (l && l.id === e.pointerId) { this.cx += e.clientX - l.x; this.cy += e.clientY - l.y; l.x = e.clientX; l.y = e.clientY; }
    };
    const up = (e) => { if (this.joy && this.joy.id === e.pointerId) { this.joy = null; if (G.ui) G.ui.joy(null); } if (this.look && this.look.id === e.pointerId) { this.look = null; this.dragging = false; } };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => { this.cz += e.deltaY; e.preventDefault(); }, { passive: false });
  }
  setTouch(v) { if (v === this.touch) return; this.touch = v; document.documentElement.classList.toggle('touch', v); }
  poll() {
    const K = this.keys; let s = 0, t = 0; if (K.has('KeyA') || K.has('ArrowLeft')) s -= 1; if (K.has('KeyD') || K.has('ArrowRight')) s += 1; if (K.has('KeyW') || K.has('ArrowUp')) t = 1; else if (K.has('KeyS') || K.has('ArrowDown')) t = -1; else if (s) t = 0.6;
    const j = this.joy; if (j && G.P) { const m = Math.min(1, Math.hypot(j.x, j.y)); if (m > 0.16) { const want = G.cam.yaw + G.cam.side + G.cam.ox - Math.atan2(j.x, j.y); s = clamp(-angDiff(G.P.h, want) * 1.9, -1, 1); t = m; } }
    const pads = navigator.getGamepads ? navigator.getGamepads() : []; for (const p of pads) if (p && p.connected) {
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0; const m = Math.hypot(ax, ay); if (m > 0.22 && G.P) { const want = G.cam.yaw + G.cam.side + G.cam.ox - Math.atan2(ax, -ay); s = clamp(-angDiff(G.P.h, want) * 1.9, -1, 1); t = Math.min(1, m); }
      const rx = p.axes[2] || 0, ry = p.axes[3] || 0; if (Math.hypot(rx, ry) > 0.2) { this.cx += rx * 9; this.cy += ry * 6; } const b = p.buttons.map((x) => x.pressed), q = this.padPrev; if (b[0] && !q[0]) { if (G.mode === 'play') this.dash = true; else if (G.ui) G.ui.key('PadA'); } if ((b[2] && !q[2]) || (b[7] && !q[7])) this.breath = true; if (b[9] && !q[9] && G.ui) G.ui.key('Escape'); const ui = G.ui, mv = G.mode !== 'play', nav = Math.abs(ax) > 0.6 ? (ax < 0 ? 'ArrowLeft' : 'ArrowRight') : Math.abs(ay) > 0.6 ? (ay < 0 ? 'ArrowUp' : 'ArrowDown') : ''; if (ui) { for (const [i, k] of [[12, 'ArrowUp'], [13, 'ArrowDown'], [14, 'ArrowLeft'], [15, 'ArrowRight']]) if (b[i] && !q[i]) ui.key(k); if (mv && b[1] && !q[1]) ui.key('Escape'); if (mv && nav && nav !== this.padNav) ui.key(nav); } this.padNav = nav; this.padPrev = b; break;
    }
    this.steer = s; this.thr = t;
  }
  clear() { this.dash = this.breath = false; this.cx = this.cy = this.cz = 0; }
}
