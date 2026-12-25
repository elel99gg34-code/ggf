// 왼쪽 패널의 물건을 누르면 가운데에, 끌면 놓은 자리에 넣는다
import { h } from './dom.js';

/**
 * el 을 넣을 수 있는 물건으로 만든다.
 *   make()  넣을 요소를 돌려준다 (약속도 된다)
 *   ghost() 끄는 동안 따라다닐 그림 요소
 *   drop(at, target) 이 있으면 넣는 대신 이것을 부른다 (true 를 돌려주면 처리한 것)
 */
export function insertable(app, el, { make, label, ghost, drop, click }) {
  const go = async (at) => { const n = await make(); if (n) app.insert(n, { at, label }); };
  el.addEventListener('pointerdown', (e) => {
    if (e.button || e.target.closest('.no-drag')) return; const x0 = e.clientX; const y0 = e.clientY; let shade = null; e.preventDefault(); el.focus({ preventScroll: true });
    const over = (q) => { const r = app.stage.over.getBoundingClientRect(); return document.elementFromPoint(q.clientX, q.clientY) === app.stage.over && q.clientX >= r.left && q.clientX <= r.right; };
    const move = (q) => { if (!shade) { if (Math.hypot(q.clientX - x0, q.clientY - y0) < 6) return; shade = h('div.ghost', ghost?.() || el.cloneNode(true)); document.body.append(shade); document.body.classList.add('dragging'); } shade.style.transform = `translate(${q.clientX}px, ${q.clientY}px) translate(-50%, -50%)`; const at = over(q); shade.classList.toggle('ok', at); if (at && drop) { const s = app.stage.event(q); app.stage.hover = drop({ x: s.x, y: s.y }, s, true) || null; app.stage.invalidate('over'); } };
    const end = (q) => { removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', cancel); removeEventListener('keydown', key, true); document.body.classList.remove('dragging'); app.stage.hover = null; if (!shade) { if (click) click(); else go(null); return; } shade.remove(); if (q && over(q)) { const s = app.stage.event(q); if (!drop?.({ x: s.x, y: s.y }, s, false)) go({ x: s.x, y: s.y }); } };
    const cancel = () => { shade ||= h('i'); end(null); }; const key = (k) => { if (k.key === 'Escape' && shade) { k.stopPropagation(); cancel(); } }; addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', cancel); addEventListener('keydown', key, true);
  });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (click) click(); else go(null); } });
}
