// 작은 DOM 도우미: 요소 만들기, 떠 있는 창, 메뉴, 알림, 대화상자
import { ic } from './icons.js';

/** h('button.primary', { onclick }, '글', 자식…) */
export function h(spec, props, ...kids) {
  const [tag, ...cls] = spec.split('.'); const el = document.createElement(tag || 'div'); if (cls.length) el.className = cls.join(' ');
  if (props && (props instanceof Node || typeof props !== 'object' || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className += ` ${v}`;
    else if (k === 'style' && typeof v === 'object') { for (const [p, q] of Object.entries(v)) if (p.startsWith('--')) el.style.setProperty(p, q); else el.style[p] = q; } else if (k === 'html') el.innerHTML = v;
    else if (k in el && !k.startsWith('aria') && k !== 'list' && k !== 'role') el[k] = v; else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(3).filter((k) => k !== null && k !== undefined && k !== false)); return el;
}
export const $ = (sel, root = document) => root.querySelector(sel);
export const clear = (el, ...kids) => { el.replaceChildren(...kids.flat(3).filter(Boolean)); return el; };

// ── 떠 있는 창 ───────────────────────────────────────────────────────────────
const stack = [];
export const closePopovers = (from = 0) => { while (stack.length > from) stack.pop().shut(); };
export const popoverOpen = () => stack.length > 0;
/**
 * anchor(요소 또는 {x,y}) 옆에 창을 띄운다. 바깥을 누르거나 Esc 로 닫힌다.
 * side: 'bottom' | 'right' | 'left' | 'top'
 */
export function popover(anchor, content, { side = 'bottom', gap = 6, align = 'start', onClose, className = '', keep = false } = {}) {
  if (!keep) { const at = stack.findIndex((p) => anchor instanceof Node && p.el.contains(anchor)); closePopovers(at + 1); }
  const el = h('div.popover', { class: className, tabIndex: -1 }, content); ((anchor instanceof Element && anchor.closest('dialog')) || document.body).append(el); // 대화상자 안에서 열면 그 안에 띄워야 가려지지 않는다
  const me = { el, anchor, shut() { el.remove(); removeEventListener('pointerdown', out, true); removeEventListener('keydown', esc, true); removeEventListener('resize', place); watch.disconnect(); if (anchor instanceof Element) anchor.removeAttribute('data-open'); onClose?.(); } };
  const close = () => { const i = stack.indexOf(me); if (i >= 0) closePopovers(i); };
  const out = (e) => { if (stack.some((p, i) => i >= stack.indexOf(me) && p.el.contains(e.target))) return; if (anchor instanceof Node && anchor.contains(e.target)) { if (stack.at(-1) === me) { e.stopPropagation(); e.preventDefault(); const stop = (q) => { q.stopPropagation(); q.preventDefault(); }; addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => removeEventListener('click', stop, true), 400); close(); } return; } close(); };
  const esc = (e) => { if (e.key === 'Escape' && stack.at(-1) === me) { e.stopPropagation(); e.preventDefault(); close(); if (anchor instanceof HTMLElement) anchor.focus(); } };
  const place = () => {
    const r = anchor instanceof Element ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y, width: 0, height: 0 }; const w = el.offsetWidth; const hh = el.offsetHeight; const W = innerWidth; const H = innerHeight; let x; let y;
    if (side === 'right' || side === 'left') { x = side === 'right' ? r.right + gap : r.left - w - gap; if (x + w > W - 8) x = r.left - w - gap; if (x < 8) x = r.right + gap; y = align === 'center' ? r.top + r.height / 2 - hh / 2 : r.top; } else { y = side === 'top' ? r.top - hh - gap : r.bottom + gap; if (y + hh > H - 8 && r.top - hh - gap > 8) y = r.top - hh - gap; if (y < 8) y = r.bottom + gap; x = align === 'end' ? r.right - w : align === 'center' ? r.left + r.width / 2 - w / 2 : r.left; }
    el.style.left = `${Math.max(8, Math.min(W - w - 8, x))}px`; el.style.top = `${Math.max(8, Math.min(H - hh - 8, y))}px`;
  };
  const watch = new ResizeObserver(place); watch.observe(el); addEventListener('pointerdown', out, true); addEventListener('keydown', esc, true); addEventListener('resize', place); if (anchor instanceof Element) anchor.setAttribute('data-open', ''); stack.push(me); place(); return { el, close, place };
}

// ── 메뉴 ────────────────────────────────────────────────────────────────────
/** items: '-' | { label, icon, key, run, disabled, checked, danger, items } */
export function menu(anchor, items, opt = {}) {
  const list = h('div.menu', { role: 'menu' }); let pop = null; let sub = null;
  const rows = items.filter(Boolean).map((it) => {
    if (it === '-') return h('div.menu-line');
    if (it.head) return h('div.menu-head', it.head);
    const b = h('button.menu-item', { role: 'menuitem', disabled: it.disabled, class: `${it.danger ? 'danger' : ''}`, type: 'button' }, h('span.menu-icon', it.checked !== undefined ? it.checked && ic('check', 16) : it.icon && ic(it.icon, 16)), h('span.menu-label', it.label), it.key && h('kbd', it.key), it.items && ic('chevron-right', 14));
    if (it.items) { const open = () => { sub?.close(); sub = menu(b, it.items, { side: 'right', gap: 2, root: pop, keep: true }); }; b.addEventListener('pointerenter', open); b.addEventListener('click', open); } else { b.addEventListener('pointerenter', () => { sub?.close(); sub = null; }); b.addEventListener('click', () => { closePopovers(); it.run?.(); }); }
    return b;
  });
  list.append(...rows);
  list.addEventListener('keydown', (e) => { const on = rows.filter((r) => r.matches('button:not(:disabled)')); const i = on.indexOf(document.activeElement); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); on.at((i + (e.key === 'ArrowDown' ? 1 : i < 0 ? 0 : -1)) % on.length)?.focus(); } else if (e.key === 'ArrowRight' && document.activeElement?.querySelector('.ic:last-child')) document.activeElement.click(); });
  pop = popover(anchor, list, { ...opt, className: 'menu-pop' }); (list.querySelector('button:not(:disabled)') || list).focus({ preventScroll: true }); return pop;
}

// ── 알림 ────────────────────────────────────────────────────────────────────
let tray = null;
export function toast(text, { action, run, kind = '', ms = 3200 } = {}) {
  tray ||= document.body.appendChild(h('div.toasts', { role: 'status', 'aria-live': 'polite', popover: 'manual' }));
  if (tray.matches(':popover-open')) tray.hidePopover(); tray.showPopover(); // 대화상자보다 위에 보이도록 맨 위 층으로 올린다
  for (const t of tray.children) if (t.dataset.text === text) t.remove();
  const el = h('div.toast', { class: kind }, h('span', text), action && h('button', { type: 'button', onclick: () => { el.remove(); run(); } }, action)); el.dataset.text = text; tray.append(el); while (tray.children.length > 3) tray.firstChild.remove(); setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 220); }, ms); return el;
}

// ── 대화상자 ─────────────────────────────────────────────────────────────────
/** 버튼을 누르면 그 값으로 끝나는 약속을 돌려준다. 닫으면 null */
export function dialog({ title, body, actions = [], wide = false, className = '', onOpen, closable = true }) {
  closePopovers();
  return new Promise((resolve) => {
    let result = null; const d = h('dialog.dialog', { class: `${wide ? 'wide' : ''} ${className}` }); const end = (v) => { result = v; d.close(); };
    const foot = actions.length && h('footer', actions.map((a) => h('button', { type: 'button', class: a.main ? 'btn main' : a.danger ? 'btn danger' : 'btn', onclick: async () => { const v = a.value === undefined ? a.label : a.value; if (a.run) { const r = await a.run(); if (r === false) return; end(r === undefined ? v : r); } else end(v); } }, a.label)));
    d.append(h('header', h('h2', title), closable && h('button.icon-btn', { type: 'button', title: '닫기', 'aria-label': '닫기', onclick: () => end(null) }, ic('x', 18))), h('div.dialog-body', typeof body === 'function' ? body(end) : body), ...(foot ? [foot] : []));
    d.addEventListener('close', () => { d.remove(); resolve(result); }); d.addEventListener('cancel', (e) => { if (!closable) e.preventDefault(); }); d.addEventListener('keydown', (e) => e.stopPropagation());
    d.addEventListener('pointerdown', (e) => { if (e.target === d && closable) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) end(null); } });
    document.body.append(d); d.showModal(); onOpen?.(d, end); (d.querySelector('[autofocus]') || d.querySelector('.btn.main') || d).focus();
  });
}
export const confirmBox = (title, text, ok, { danger = false } = {}) => dialog({ title, body: h('p', text), actions: [{ label: '취소', value: false }, { label: ok, value: true, main: !danger, danger }] });

/** 끌어서 가로세로 스크롤 없이 보이는 만큼만 채우는 목록에 쓴다: 요소가 화면에 들어올 때 한 번 부른다 */
export function lazy(root) {
  const run = new WeakMap(); const io = new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) { io.unobserve(e.target); const fn = run.get(e.target); run.delete(e.target); fn?.(); } }, { root, rootMargin: '300px' });
  return (el, fn) => { run.set(el, fn); io.observe(el); };
}
/** 포인터로 끌기: 눌린 뒤 움직이는 동안 move 를 부른다 */
export function dragging(el, { down, move, up }) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button) return; const state = down?.(e); if (state === false) return; e.preventDefault();
    const go = (q) => move?.(q, state); const end = (q) => { removeEventListener('pointermove', go); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); up?.(q, state); };
    addEventListener('pointermove', go); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  });
}
