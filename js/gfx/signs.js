// Painted signage. Everything is drawn on canvas; no brands, no real shops.
import * as THREE from 'three';
const F = "'Black Han Sans','IBM Plex Sans KR','Apple SD Gothic Neo','Malgun Gothic',sans-serif", B = "'IBM Plex Sans KR','Apple SD Gothic Neo','Malgun Gothic',sans-serif";
function fit(c, t, x, y, w, h, font, col, al = 'center') { let s = h; c.font = `${s}px ${font}`; const m = c.measureText(t).width; if (m > w) s *= w / m; c.font = `${s}px ${font}`; c.fillStyle = col; c.textAlign = al; c.textBaseline = 'middle'; c.fillText(t, x, y); return s; }
export function drawSign(s, rand) {
  const k = s.w / s.h, H = s.w * s.h > 1.2 ? 256 : 160, W = Math.min(1024, Math.max(48, Math.round(H * k))), h = Math.round(W / k), cv = document.createElement('canvas'); cv.width = W; cv.height = h; const c = cv.getContext('2d'); const bg = s.bg || '#ddd8c8', fg = s.fg || '#1a1714';
  c.fillStyle = bg; c.fillRect(0, 0, W, h);
  if (s.k === 'mosaic') {   // tile lettering
    const q = document.createElement('canvas'), n = 5; q.width = Math.round(W / n); q.height = Math.round(h / n); const d = q.getContext('2d'); d.fillStyle = '#cfe0d6'; d.fillRect(0, 0, q.width, q.height); fit(d, s.t, q.width / 2, q.height * .54, q.width * .92, q.height * .82, F, '#0f4a52'); const im = d.getImageData(0, 0, q.width, q.height).data; c.fillStyle = '#8f938a'; c.fillRect(0, 0, W, h);
    for (let y = 0; y < q.height; y++) for (let x = 0; x < q.width; x++) { const i = (y * q.width + x) * 4, v = .86 + rand() * .22; c.fillStyle = `rgb(${im[i] * v | 0},${im[i + 1] * v | 0},${im[i + 2] * v | 0})`; if (rand() > .012) c.fillRect(x * n + .6, y * n + .6, n - 1, n - 1); }
  } else if (s.k === 'price') { c.fillStyle = '#f0ecdc'; c.fillRect(0, 0, W, h); c.fillStyle = '#9c1c16'; c.fillRect(0, 0, W, h * .22); fit(c, s.t, W / 2, h * .115, W * .86, h * .15, F, '#f6f1e0'); s.rows.forEach((r, i) => { const y = h * (.33 + i * .17); fit(c, r[0], W * .07, y, W * .4, h * .11, B, '#201c18', 'left'); fit(c, r[1], W * .93, y, W * .4, h * .11, B, '#201c18', 'right'); c.fillStyle = 'rgba(30,20,10,.25)'; c.fillRect(W * .06, y + h * .075, W * .88, 1.5); }); }
  else if (s.k === 'notice') { c.fillStyle = '#efead9'; c.fillRect(0, 0, W, h); fit(c, s.t, W / 2, h * .13, W * .5, h * .15, F, '#a11a14'); s.body.split('\n').forEach((l, i, a) => fit(c, l, W / 2, h * (.34 + i * .56 / a.length), W * .86, h * .095, B, '#1c1916')); }
  else if (s.k === 'vert') { const n = s.t.length; for (let i = 0; i < n; i++) fit(c, s.t[i], W / 2, h * ((i + .5) / n * .94 + .035), W * .82, h / n * .82, F, fg); }
  else if (s.k === 'two') { fit(c, s.t, W / 2, h * .38, W * .92, h * .54, F, fg); fit(c, s.s, W / 2, h * .80, W * .9, h * .2, B, s.fg2 || fg); }
  else if (s.k === 'arrow') { fit(c, s.t, W * .42, h * .54, W * .7, h * .62, F, fg); c.beginPath(); c.moveTo(W * .82, h * .25); c.lineTo(W * .95, h * .5); c.lineTo(W * .82, h * .75); c.fill(); }
  else if (s.k === 'stripe') { for (let i = -h; i < W + h; i += h * .9) { c.fillStyle = fg; c.beginPath(); c.moveTo(i, h); c.lineTo(i + h * .45, h); c.lineTo(i + h * 1.45, 0); c.lineTo(i + h, 0); c.fill(); } }
  else fit(c, s.t, W / 2, h * .54, W * .92, h * .74, F, fg);
  if (!s.glow) { for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(${40 + rand() * 40 | 0},${28 + rand() * 20 | 0},14,${rand() * .10})`; const r = rand() * h * .3; c.beginPath(); c.ellipse(rand() * W, rand() * h, r, r * (.3 + rand()), rand() * 3, 0, 7); c.fill(); } for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(40,24,12,${.06 + rand() * .12})`; c.fillRect(rand() * W, 0, 1 + rand() * 2.5, h * rand()); } }
  else { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,0,0,.28)'); g.addColorStop(.3, 'rgba(0,0,0,0)'); g.addColorStop(.75, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.3)'); c.fillStyle = g; c.fillRect(0, 0, W, h); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
