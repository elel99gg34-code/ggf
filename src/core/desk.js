// 데스크톱판이면 껍데기가 건네는 손잡이(window.desktop)가 있다. 브라우저에서는 null
export const desk = (typeof window !== 'undefined' && window.desktop) || null;

// 전체 화면: 데스크톱판은 창이, 브라우저는 문서가 맡는다
let on = false; const subs = new Set(), tell = () => { for (const f of subs) f(); };
if (desk) { desk.isFull().then((v) => { on = v; tell(); }).catch(() => {}); desk.onFull((v) => { on = v; tell(); }); } else if (typeof document !== 'undefined') document.addEventListener('fullscreenchange', tell);
export const canFull = () => !!desk || !!document.fullscreenEnabled;
export const isFull = () => (desk ? on : !!document.fullscreenElement);
export const onFull = (f) => { subs.add(f); return () => subs.delete(f); };
export function setFull(v) {
  if (desk) { on = v; desk.full(v); return; }
  try { const p = v ? document.documentElement.requestFullscreen({ navigationUI: 'hide' }) : document.exitFullscreen(); if (p && p.catch) p.catch(() => {}); } catch { /* 막힌 곳에서는 그대로 둔다 */ }
}
