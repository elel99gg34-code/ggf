// Progress and preferences, kept in this browser only.
const K = 'matsu.v1', D = { beat: [], load: ['haetae', 'songgot', 'hwando', 'suryutan'], char: 'mumyeong', st: { w: 0, l: 0, k: 0, h: 0 }, seen: 0, team: { n: 2, map: 'golmok', lv: 1 }, set: { sens: 1, ads: 1, fov: 80, vol: 80, mus: 55, q: 'auto', shake: 100, ads2: 0, inv: 0, cross: '#ffffff', auto: 1 } };
let s = structuredClone(D); try { const r = JSON.parse(localStorage.getItem(K)); if (r) s = { ...s, ...r, st: { ...D.st, ...r.st }, set: { ...D.set, ...r.set }, team: { ...D.team, ...r.team } }; } catch { }
export const save = s; export const store = () => { try { localStorage.setItem(K, JSON.stringify(s)); } catch { } }; export const wipe = () => { s.beat = []; s.char = 'mumyeong'; s.st = { ...D.st }; store(); };
