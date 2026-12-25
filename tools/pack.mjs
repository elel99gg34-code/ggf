// node tools/pack.mjs <out dir> -- copies the playable files, with .glb and .bin rewritten as JSON, for hosts that only serve web formats
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.resolve(process.argv[2] || 'dist'); let n = 0, size = 0;
if (out === root || root.startsWith(out + path.sep)) throw new Error('pick an output folder that does not contain the project');
const put = (p, d) => { const f = path.join(out, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, d); n++; size += fs.statSync(f).size; };
const walk = d => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
for (const p of ['index.html', ...['css', 'js', 'vendor', 'assets'].flatMap(walk)]) {
  const b = fs.readFileSync(path.join(root, p));
  if (p === 'index.html') put(p, b.toString().replace('<html ', '<html data-pack '));
  else if (p.endsWith('.glb')) { const jl = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + jl)), bl = J.buffers[0].byteLength, o = 28 + jl; J.buffers[0].uri = 'data:application/octet-stream;base64,' + b.subarray(o, o + bl).toString('base64'); put(p + '.json', JSON.stringify(J)); }
  else if (p.endsWith('.bin')) put(p + '.json', JSON.stringify({ byteLength: b.length, data: b.toString('base64') }));
  else put(path.extname(p) ? p : p + '.txt', b);
}
console.log(`${n} files, ${(size / 1e6).toFixed(1)} MB in ${out}`);
