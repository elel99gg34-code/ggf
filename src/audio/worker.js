// 소리를 따로 굽는 일꾼: 산과 배를 그리는 동안 옆에서 북을 메운다
import { bake } from './bank.js';
const it = bake(); let r, last = 0; postMessage({ hi: 1 });
while (!(r = it.next()).done) if (r.value - last > 0.05) { last = r.value; postMessage({ p: last }); }
const out = {}, tr = []; for (const k in r.value) { const { v, o } = r.value[k]; out[k] = { o, v: v.map((s) => { tr.push(s.d.buffer); return { d: s.d, n: s.n, sr: s.sr }; }) }; }
postMessage({ out }, tr); close();
