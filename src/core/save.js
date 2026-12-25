// 저장: 이 브라우저에만 남는다. 막혀 있어도 게임은 돈다.
const KEY = 'gwiseon.v1';
const base = () => ({ coins: 0, meta: {}, seen: {}, evo: {}, foes: {}, runs: 0, wins: 0, best: { t: 0, kills: 0, stage: 0, combo: 0 }, unlock: 1, intro: 0, tip: {}, diary: [], opt: { mus: 0.7, sfx: 0.85, q: -1, shake: 1, num: 1, flash: 1 } });
const merge = (a, b) => { for (const k in b) if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') merge(a[k], b[k]); else if (b[k] !== undefined) a[k] = b[k]; return a; };
let mem = null;
export function load() { const d = base(); try { const s = localStorage.getItem(KEY); if (s) merge(d, JSON.parse(s)); } catch { /* 저장소가 없는 환경 */ } mem = d; return d; }
export function save() { if (!mem) return; try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* 무시 */ } }
export function wipe() { const o = mem.opt; for (const k in mem) delete mem[k]; Object.assign(mem, base()); mem.opt = o; save(); return mem; }
