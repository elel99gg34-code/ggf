// dist/renderer 를 그대로 내보내는 작은 서버 (브라우저 시험용)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../dist/renderer');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.tflite': 'application/octet-stream', '.map': 'application/json' };
export function serve(port = 0) {
  const server = http.createServer((req, res) => { const file = path.join(WEB, path.normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/\/$/, '/index.html')); fs.readFile(file, (e, data) => { if (e) { res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(data); }); });
  return new Promise((resolve) => { server.listen(port, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${server.address().port}/index.html?test=1`, close: () => server.close() })); });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log((await serve(Number(process.argv[2]) || 8123)).url);
