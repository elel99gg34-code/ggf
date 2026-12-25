// SHARP=<node_modules> node tools/dev/cards.mjs [map...] -- renders the map pictures used by the menus
import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const sharp = createRequire(path.resolve(process.env.SHARP || 'node_modules') + '/')('sharp');
const V = { golmok: ['12.6,1.6,8.8', '0,3.3,1.2', 62], sujeong: ['7.8,1.5,6.6', '-2.4,2.1,-2.6', 66], budu: ['-21,3.3,1.6', '0,4.2,2.6', 64] }, ids = process.argv.slice(2);
for (const id of ids.length ? ids : Object.keys(V)) { const [c, a, f] = V[id], t = path.join(os.tmpdir(), `card_${id}.png`); execFileSync('node', ['tools/dev/shot.mjs', `/tools/dev/map.html?m=${id}&cam=${c}&at=${a}&fov=${f}`, t, '960', '1080'], { stdio: 'ignore' }); await sharp(t).resize(640, 720).webp({ quality: 82 }).toFile(`assets/ui/m_${id}.webp`); fs.rmSync(t); console.log(id, fs.statSync(`assets/ui/m_${id}.webp`).size); }
