// 복사·붙여넣기.  요소는 프로그램 안 형식으로, 글과 그림은 다른 프로그램과도 주고받는다.
import { cloneNode, make, walk } from '../core/doc.js';
import { remove } from '../editor/actions.js';
import { isTyping } from '../editor/stage.js';
import { hasAsset } from '../core/assets.js';
import { nodeBounds, unionBounds } from '../core/geometry.js';
import { checkDoc } from '../io/project.js';
import { toast } from './dom.js';

const TYPE = 'application/x-ggf'; let kept = null; // 마지막으로 복사한 요소
const textOf = (nodes) => [...walk(nodes)].filter((n) => n.type === 'text').map((n) => n.text).join('\n');
const pack = (app) => { const nodes = app.store.selected; kept = { nodes, page: app.store.page.id, times: 0, stamp: Date.now() }; return JSON.stringify({ stamp: kept.stamp, nodes }); };
/** 문서를 옮겨 다녀도 없는 사진을 가리키지 않게 거른다 */
const usableNodes = (nodes) => nodes.filter((n) => [...walk([n])].every((k) => !k.asset || hasAsset(k.asset)));

function put(app, nodes, samePage) {
  const list = usableNodes(nodes).map(cloneNode); if (!list.length) return; const s = app.store; const { width: W, height: H } = s.size; let dx = 0; let dy = 0;
  if (samePage) { kept.times += 1; dx = dy = 24 * app.unit * kept.times; } else { const b = unionBounds(list.map((n) => nodeBounds(n))); if (b.x + b.w < 10 || b.y + b.h < 10 || b.x > W - 10 || b.y > H - 10) { dx = W / 2 - b.x - b.w / 2; dy = H / 2 - b.y - b.h / 2; } }
  if (app.tool !== 'select') app.setTool('select'); s.add(list.map((n) => ({ ...n, x: n.x + dx, y: n.y + dy, locked: undefined })), '붙여넣기');
}
/** 메뉴에서 고른 경우: 브라우저의 복사 이벤트를 일부러 일으킨다 */
export const copy = () => { document.execCommand('copy'); }; export const cut = () => { document.execCommand('cut'); };
export async function paste(app) {
  if (kept && Date.now() - kept.stamp < 1000 * 60 * 30) { let newer = false; try { newer = (await navigator.clipboard.read()).some((i) => i.types.some((t) => t.startsWith('image/'))); } catch { /* 권한이 없으면 안쪽 복사본을 쓴다 */ } if (!newer) { put(app, kept.nodes, kept.page === app.store.page.id); return; } }
  try {
    for (const it of await navigator.clipboard.read()) { const t = it.types.find((k) => k.startsWith('image/')); if (t) { app.importFiles([new File([await it.getType(t)], '붙여 넣은 사진.png', { type: t })]); return; } if (it.types.includes('text/plain')) { pasteText(app, await (await it.getType('text/plain')).text()); return; } }
    toast('붙여 넣을 것이 없어요');
  } catch { toast('Ctrl+V를 눌러 붙여 넣어 주세요'); }
}
function pasteText(app, text) {
  const t = text.replace(/\r\n?/g, '\n').trim(); if (!t) return;
  if (/^<\?xml[\s\S]*<svg|^<svg[\s>]/i.test(t)) { app.importFiles([new File([t], '붙여 넣은 그림.svg', { type: 'image/svg+xml' })]); return; }
  const size = Math.round((t.length > 80 ? 32 : 56) * app.unit); const n = make.text(t.slice(0, 20000), { size, weight: 500 }); const W = app.store.size.width * 0.8; app.insert(n.w > W ? make.text(n.text, { size, weight: 500, autoW: false, w: W }) : n, { label: '글 붙여넣기' });
}
export function bindClipboard(app) {
  const mine = (e) => !isTyping(e.target) && !document.querySelector('dialog[open], .start:not([hidden]), .present');
  const onCopy = (e, erase) => { if (!mine(e) || !app.store.sel.length) return; e.preventDefault(); e.clipboardData.setData(TYPE, pack(app)); const t = textOf(app.store.selected); if (t) e.clipboardData.setData('text/plain', t); if (erase) remove(app.store); };
  document.addEventListener('copy', (e) => onCopy(e, false)); document.addEventListener('cut', (e) => onCopy(e, true));
  document.addEventListener('paste', (e) => {
    if (!mine(e)) return; const d = e.clipboardData; e.preventDefault(); const own = d.getData(TYPE);
    if (own) { try { const { nodes, stamp } = JSON.parse(own); checkDoc({ width: 1, height: 1, pages: [{ nodes }] }); if (!kept || kept.stamp !== stamp) kept = { nodes, page: null, times: 0, stamp }; put(app, nodes, kept.page === app.store.page.id); return; } catch { /* 다른 형식으로 이어간다 */ } }
    const files = [...d.files]; if (files.length) { app.importFiles(files); return; } const text = d.getData('text/plain'); if (text) pasteText(app, text);
  });
}
