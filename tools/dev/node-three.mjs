// node --import ./tools/dev/node-three.mjs script.mjs  -> lets game modules import 'three' outside a browser
import { registerHooks } from 'node:module'; const url = new URL('../../vendor/three/three.module.min.js', import.meta.url).href;
registerHooks({ resolve(s, c, n) { return s === 'three' ? { url, shortCircuit: true } : n(s, c); } });
