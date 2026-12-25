// 시험용 사진(저작권 걱정 없는 그림)을 코드로 만든다: 노을 진 바다와 사람 얼굴 비슷한 모양
import { makeCanvas, rng } from '../../src/renderer/js/core/util.js';

export function samplePhoto(w = 900, h = 700) {
  const c = makeCanvas(w, h); const g = c.getContext('2d'); const r = rng(5);
  let q = g.createLinearGradient(0, 0, 0, h * 0.62); q.addColorStop(0, '#2b4c8c'); q.addColorStop(0.55, '#e58a6a'); q.addColorStop(1, '#ffd79a'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff4d8'; g.beginPath(); g.arc(w * 0.68, h * 0.42, h * 0.08, 0, 7); g.fill();
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.12})`; g.beginPath(); g.ellipse(r() * w, r() * h * 0.4, 60 + r() * 120, 8 + r() * 16, 0, 0, 7); g.fill(); }
  q = g.createLinearGradient(0, h * 0.6, 0, h); q.addColorStop(0, '#c98a78'); q.addColorStop(0.25, '#3f6d8f'); q.addColorStop(1, '#16324f'); g.fillStyle = q; g.fillRect(0, h * 0.6, w, h * 0.4);
  for (let i = 0; i < 260; i++) { const y = h * (0.61 + r() * 0.38); g.fillStyle = `rgba(255,220,170,${0.05 + r() * 0.25})`; g.fillRect(r() * w, y, 20 + r() * 60, 1 + r() * 2.4); }
  g.fillStyle = '#26323b'; g.beginPath(); g.moveTo(0, h * 0.62); g.lineTo(w * 0.12, h * 0.47); g.lineTo(w * 0.22, h * 0.55); g.lineTo(w * 0.34, h * 0.62); g.fill();
  // 사람
  g.fillStyle = '#c9402f'; g.beginPath(); g.ellipse(w * 0.36, h * 1.02, w * 0.16, h * 0.3, 0, 0, 7); g.fill();
  g.fillStyle = '#f0c3a0'; g.fillRect(w * 0.335, h * 0.62, w * 0.05, h * 0.13); g.beginPath(); g.ellipse(w * 0.36, h * 0.55, w * 0.065, h * 0.11, 0, 0, 7); g.fill();
  g.fillStyle = '#3a241c'; g.beginPath(); g.ellipse(w * 0.36, h * 0.49, w * 0.075, h * 0.085, 0, Math.PI, 0); g.fill(); g.fillRect(w * 0.285, h * 0.48, w * 0.022, h * 0.14); g.fillRect(w * 0.413, h * 0.48, w * 0.022, h * 0.14);
  g.fillStyle = '#2a1c18'; for (const x of [0.338, 0.382]) { g.beginPath(); g.arc(w * x, h * 0.555, w * 0.006, 0, 7); g.fill(); }
  g.strokeStyle = '#a5443a'; g.lineWidth = w * 0.004; g.beginPath(); g.arc(w * 0.36, h * 0.595, w * 0.018, 0.3, 2.84); g.stroke();
  return c;
}
