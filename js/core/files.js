// Binary files. A plain server hands out .glb and .bin as they are. Some hosts only serve web formats, so tools/pack.mjs
// can write them as JSON (a .glb becomes an embedded glTF) and mark the page with <html data-pack>.
const BASE = new URL('../../', import.meta.url).href, packed = document.documentElement.dataset.pack != null; export const asset = p => BASE + p;
const get = async p => { const r = await fetch(asset(p)); if (!r.ok) throw new Error(p + ' ' + r.status); return r; };
const bytes = s => { const t = atob(s), n = t.length, u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = t.charCodeAt(i); return u; };
const toGlb = J => {
  const bin = bytes(J.buffers[0].uri.split(',')[1]); delete J.buffers[0].uri; let js = new TextEncoder().encode(JSON.stringify(J)); const jl = js.length + 3 & ~3, bl = bin.length + 3 & ~3, out = new ArrayBuffer(28 + jl + bl), d = new DataView(out), u = new Uint8Array(out);
  [0x46546C67, 2, out.byteLength, jl, 0x4E4F534A].forEach((v, i) => d.setUint32(i * 4, v, true)); u.fill(32, 20, 20 + jl); u.set(js, 20); d.setUint32(20 + jl, bl, true); d.setUint32(24 + jl, 0x004E4942, true); u.set(bin, 28 + jl); return out;
};
export const loadBin = async p => { if (!packed) return (await get(p)).arrayBuffer(); const J = await (await get(p + '.json')).json(); return J.asset ? toGlb(J) : bytes(J.data).buffer; };
