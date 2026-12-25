// 아주 작은 DOM 도우미
export const $ = (s, r = document) => r.querySelector(s);
export function el(tag, a, ...kids) {
  const [q, ...cl] = tag.split('.'), [t, id] = q.split('#'); const n = document.createElement(t || 'div'); if (id) n.id = id; if (cl.length) n.className = cl.join(' ');
  if (a) for (const k in a) { const v = a[k]; if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'style') { for (const p in v) if (p.startsWith('--')) n.style.setProperty(p, v[p]); else n.style[p] = v[p]; } else if (k === 'html') n.innerHTML = v; else if (k === 'text') n.textContent = v; else n.setAttribute(k, v === true ? '' : v); }
  for (const k of kids.flat(3)) if (k !== null && k !== undefined && k !== false) n.append(k); return n;
}
export const num = (v) => Math.round(v).toLocaleString('ko-KR');
export const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
// 값이 바뀔 때만 DOM을 건드린다
export const once = () => { const m = new Map(); return (k, v, f) => { if (m.get(k) !== v) { m.set(k, v); f(v); } }; };
export const re = (n, c) => { n.classList.remove(c); void n.offsetWidth; n.classList.add(c); };
