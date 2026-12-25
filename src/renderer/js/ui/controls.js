// 입력 부품. 모두 { el, set(값) } 을 돌려주고, 값이 바뀌면 onChange 를 부른다.
import { clamp, round } from '../core/util.js';
import { isNone, toCss } from '../core/fill.js';
import { dragging, h, menu } from './dom.js';
import { ic } from './icons.js';

export const btn = (label, onclick, { icon, main, danger, wide, title, small } = {}) => h('button.btn', { type: 'button', class: `${main ? 'main ' : ''}${danger ? 'danger ' : ''}${wide ? 'wide ' : ''}${small ? 'small' : ''}`, onclick, title }, icon && ic(icon, 16), label);
export function iconBtn(icon, title, onclick, { on = false, disabled = false, size = 18, key, className = '' } = {}) {
  const b = h('button.icon-btn', { type: 'button', class: className, title: key ? `${title} (${key})` : title, 'aria-label': title, disabled, onclick: (e) => onclick(e, b) }, ic(icon, size)); if (on) b.classList.add('on'); return b;
}
/** 켜고 끄는 아이콘 버튼 */
export function iconToggle(icon, title, value, onChange, opt) { const el = iconBtn(icon, title, () => onChange(!el.classList.contains('on')), opt); const set = (v) => { el.classList.toggle('on', !!v); el.setAttribute('aria-pressed', !!v); }; set(value); return { el, set }; }

/** 숫자 칸: 직접 쓰기, 위아래 화살표, 이름표를 좌우로 끌기 */
export function number({ label, value = 0, min = -Infinity, max = Infinity, step = 1, unit = '', digits = step < 1 ? 2 : 0, onChange, onStart, onEnd, title }) {
  let cur = value; const input = h('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', 'aria-label': title || label || '값' }); const show = () => { input.value = cur === null ? '' : `${round(cur, digits)}${unit}`; };
  const put = (v, final = true) => { v = clamp(v, min, max); if (!Number.isFinite(v)) { show(); return; } cur = v; show(); onChange?.(v, final); };
  const read = () => { const v = parseFloat(input.value.replace(/[^\d.+\-eE]/g, '')); if (Number.isFinite(v) && round(v, digits) !== round(cur ?? NaN, digits)) put(v); else show(); };
  input.addEventListener('focus', () => { input.select(); }); input.addEventListener('blur', read);
  input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { read(); input.select(); } else if (e.key === 'Escape') { show(); input.blur(); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); read(); put(round((cur || 0) + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1), digits + 1)); input.select(); } });
  const tag = label && h('span.num-label', label); const el = h('label.num', { title: title || label }, tag, input);
  if (tag) dragging(tag, { down: (e) => { onStart?.(); return { x: e.clientX, v: cur || 0, moved: false }; }, move: (e, s) => { const d = Math.round((e.clientX - s.x) / 2); if (d) s.moved = true; if (s.moved) put(round(s.v + d * step, digits + 1), false); }, up: (e, s) => { onEnd?.(); if (!s.moved) input.focus(); } });
  show(); return { el, set(v) { if (document.activeElement === input && document.hasFocus()) return; cur = v; show(); } };
}
/** 이름 + 막대 + 숫자 칸 */
export function slider({ label, value = 0, min = 0, max = 100, step = 1, unit = '', def, curve = 1, onChange, onStart, onEnd }) {
  const toBar = (v) => ((clamp(v, min, max) - min) / (max - min)) ** (1 / curve) * 1000; const fromBar = (b) => { const v = min + (max - min) * (b / 1000) ** curve; return round(Math.round(v / step) * step, 4); };
  const bar = h('input.range', { type: 'range', min: 0, max: 1000, step: 1, 'aria-label': label }); const paint = () => { const zero = min < 0 && max > 0 ? toBar(0) : 0; const v = Number(bar.value); bar.style.setProperty('--a', `${Math.min(zero, v) / 10}%`); bar.style.setProperty('--b', `${Math.max(zero, v) / 10}%`); };
  const num = number({ value, min, max, step, unit, title: label, onChange: (v, f) => { bar.value = toBar(v); paint(); onChange?.(v, f); } }); let live = false;
  bar.addEventListener('pointerdown', () => { live = true; onStart?.(); }); const stop = () => { if (live) { live = false; onEnd?.(); } }; bar.addEventListener('pointerup', stop); bar.addEventListener('change', stop); bar.addEventListener('pointercancel', stop);
  bar.addEventListener('input', () => { let v = fromBar(Number(bar.value)); if (def !== undefined && min < 0 && Math.abs(v - def) < (max - min) * 0.015) v = def; paint(); num.set(v); onChange?.(v, !live); });
  if (def !== undefined) bar.addEventListener('dblclick', () => { bar.value = toBar(def); paint(); num.set(def); onChange?.(def, true); });
  const set = (v) => { if (live) return; bar.value = toBar(v ?? def ?? min); paint(); num.set(v ?? def ?? min); }; set(value); return { el: h('div.slider', label && h('span.slider-label', { title: label }, label), bar, num.el), set };
}
export function toggle({ label, value, onChange, title }) { const box = h('input', { type: 'checkbox', role: 'switch', onchange: () => onChange?.(box.checked) }); box.checked = !!value; return { el: h('label.toggle', { title }, h('span', label), box, h('i')), set: (v) => { box.checked = !!v; } }; }
export function select({ label, value, values, onChange, title, render }) {
  let cur = value; const text = h('span.select-text'); const name = () => (values.find(([v]) => v === cur) || values[0])?.[1] ?? ''; const show = () => { text.textContent = name(); }; show();
  const b = h('button.select', { type: 'button', title: title || label, 'aria-label': `${label || title || '고르기'}: ${name()}`, onclick: () => { menu(b, values.map(([v, t]) => ({ label: t, checked: v === cur, run: () => { cur = v; show(); onChange?.(v); } }))); b.ownerDocument.querySelector('.menu .ic')?.closest('button')?.scrollIntoView({ block: 'center' }); } }, render?.(), text, ic('chevron-down', 14)); return { el: label ? h('div.field', h('span.field-label', label), b) : b, set: (v) => { cur = v; show(); } };
}
/** 나란한 버튼 중 하나 고르기.  values: [값, 글 또는 아이콘, 설명] */
export function segmented({ label, value, values, onChange, icons = false }) {
  let cur = value; const group = h('div.seg', { role: 'group', 'aria-label': label }); const bs = values.map(([v, t, tip]) => h('button', { type: 'button', title: tip || (icons ? '' : t), 'aria-label': tip || t, onclick: () => { cur = v; show(); onChange?.(v); } }, icons ? ic(t, 17) : t)); const show = () => bs.forEach((b, i) => { b.classList.toggle('on', values[i][0] === cur); b.setAttribute('aria-pressed', values[i][0] === cur); }); group.append(...bs); show(); return { el: label ? h('div.field', h('span.field-label', label), group) : group, set: (v) => { cur = v; show(); } };
}
export function textField({ label, value = '', placeholder = '', rows = 1, onChange, onDone, maxLength }) {
  const input = rows > 1 ? h('textarea.text-input', { rows, placeholder, value, ...(maxLength && { maxLength }) }) : h('input.text-input', { type: 'text', placeholder, value, ...(maxLength && { maxLength }) }); input.spellcheck = false; input.setAttribute('aria-label', label || placeholder);
  input.addEventListener('input', () => onChange?.(input.value)); input.addEventListener('change', () => onDone?.(input.value)); input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape' || (e.key === 'Enter' && rows === 1 && !e.isComposing)) input.blur(); });
  return { el: label ? h('div.field', { class: rows > 1 ? 'tall' : '' }, h('span.field-label', label), input) : input, input, set: (v) => { if (document.activeElement !== input) input.value = v ?? ''; } };
}
/** 색 견본 버튼. open(버튼) 이 색 고르기 창을 띄운다 */
export function swatch({ label, value, open, title }) {
  const inner = h('i'); const b = h('button.swatch', { type: 'button', title: title || label, 'aria-label': `${label || title || '색'} 고르기`, onclick: () => open(b) }, inner); const set = (v) => { b.classList.toggle('none', isNone(v)); inner.style.background = isNone(v) ? '' : toCss(v); b.classList.toggle('mixed', v === undefined); }; set(value); return { el: label ? h('div.field', h('span.field-label', label), b) : b, button: b, set };
}
/** 접을 수 있는 묶음 */
const folded = new Set(JSON.parse(localStorage.getItem('ggf.folded') || '[]'));
export function section(title, kids, { open = true, side, id = title } = {}) {
  const shut = folded.has(id) !== !open; const body = h('div.section-body', kids); const head = h('button.section-head', { type: 'button', 'aria-expanded': !shut, onclick: () => { const now = el.classList.toggle('shut'); head.setAttribute('aria-expanded', !now); if (now === open) folded.add(id); else folded.delete(id); localStorage.setItem('ggf.folded', JSON.stringify([...folded])); } }, ic('chevron-down', 14), h('span', title)); const el = h('section.section', { class: shut ? 'shut' : '' }, h('div.section-top', head, side), body); return el;
}
export const row = (...kids) => h('div.row', kids);
