// 요소나 문서에 들어 있는 색을 모으고 한꺼번에 바꾼다.  글 내용이나 이름은 건드리지 않는다.
const SKIP = new Set(['id', 'text', 't', 'name', 'label', 'title', 'ref', 'asset', 'font', 'value', 'd', 'strokes', 'erase']);

/** 값 안에 있는 색을 나온 순서대로 모두 */
export function colorsIn(v, out = []) {
  if (Array.isArray(v)) for (const q of v) colorsIn(q, out);
  else if (v && typeof v === 'object') { for (const [k, q] of Object.entries(v)) if (!SKIP.has(k)) colorsIn(q, out); } else if (typeof v === 'string' && v[0] === '#') out.push(v.toLowerCase());
  return out;
}
/** 겹치는 것을 빼고 많이 쓴 순서로 */
export function countColors(v) { const seen = new Map(); for (const c of colorsIn(v)) seen.set(c, (seen.get(c) || 0) + 1); return [...seen].sort((a, b) => b[1] - a[1]).map(([c]) => c); }

/** from 색을 모두 to 로 바꾼 새 값. 바뀐 것이 없으면 원래 것을 그대로 돌려준다 */
export function recolor(v, from, to) {
  if (Array.isArray(v)) { let hit = false; const out = v.map((q) => { const r = recolor(q, from, to); if (r !== q) hit = true; return r; }); return hit ? out : v; }
  if (v && typeof v === 'object') {
    let out = v;
    for (const [k, q] of Object.entries(v)) { if (SKIP.has(k)) continue; const r = recolor(q, from, to); if (r !== q) { if (out === v) out = { ...v }; out[k] = r; } }
    return out;
  }
  return typeof v === 'string' && v[0] === '#' && v.toLowerCase() === from ? to : v;
}
