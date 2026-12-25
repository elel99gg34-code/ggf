// 왼쪽: 탭(템플릿·텍스트·요소·업로드·배경·도구)과 그 내용
import { clear, h } from '../dom.js';
import { ic } from '../icons.js';
import { templatesPanel } from './templates.js';
import { textPanel } from './text.js';
import { elementsPanel } from './elements.js';
import { uploadsPanel } from './uploads.js';
import { backgroundPanel } from './background.js';
import { toolsPanel } from './tools.js';

const TABS = [['templates', '템플릿', 'layout-template', templatesPanel], ['text', '텍스트', 'type', textPanel], ['elements', '요소', 'shapes', elementsPanel], ['uploads', '업로드', 'cloud-upload', uploadsPanel], ['background', '배경', 'wallpaper', backgroundPanel], ['tools', '도구', 'layout-grid', toolsPanel]];
export function createLeft(app) {
  const made = new Map(); const panel = h('aside.left-panel', { 'aria-label': '재료' }); const rail = h('nav.rail', { 'aria-label': '재료 종류' }, TABS.map(([id, name, icon]) => h('button', { type: 'button', 'data-tab': id, onclick: () => { const open = app.prefs.leftOpen && app.prefs.left === id; app.setPref('left', id); app.setPref('leftOpen', !open); } }, ic(icon, 21), h('span', name))));
  const show = (at) => {
    const { left, leftOpen } = app.prefs; const tab = TABS.find((t) => t[0] === left) || TABS[0]; for (const b of rail.children) { const on = b.dataset.tab === tab[0] && leftOpen; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
    panel.hidden = !leftOpen; if (!leftOpen) return; if (!made.has(tab[0])) made.set(tab[0], tab[3](app)); const p = made.get(tab[0]); if (panel.firstChild !== p.el) clear(panel, p.el); p.show?.(at);
  };
  app.on('prefs', (k) => { if (k === 'left' || k === 'leftOpen') show(); }); show(); return { rail, panel, open(id, at) { app.setPref('left', id); app.setPref('leftOpen', true); if (at) show(at); } };
}
