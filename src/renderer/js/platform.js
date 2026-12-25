// 프로그램(Electron)과 브라우저의 차이를 여기서만 다룬다. 브라우저에서도 똑같이 돌아가서 시험하기 쉽다.
import { zipSync } from 'fflate';

const bridge = window.ggf || null;
export const desktop = !!bridge;
export const version = bridge?.version || '1.0.0';
export const isMac = /Mac/.test(navigator.platform);

const ACCEPT = { image: 'image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif,image/svg+xml,.png,.jpg,.jpeg,.jfif,.webp,.gif,.bmp,.avif,.svg', project: '.ggf', any: '.ggf,image/*,.svg', font: '.ttf,.otf,.woff,.woff2', data: '.csv,.txt,.tsv' };
/** 파일 고르기 창을 띄운다 → File[] */
export function pickFiles(kind = 'image', multiple = false) {
  return new Promise((resolve) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: ACCEPT[kind], multiple }); input.className = 'file-picker'; input.dataset.kind = kind; document.body.append(input);
    const end = () => { const list = [...input.files]; input.remove(); resolve(list); }; input.addEventListener('change', end); input.addEventListener('cancel', end); input.click();
  });
}
/** 끌어다 놓거나 고른 파일의 실제 경로 (프로그램에서만) */
export const pathOf = (file) => bridge?.pathOf(file) || null;

function download(blob, name) { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
export const safeName = (s) => (s || '디자인').replace(/[\\/:*?"<>|\n\r\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || '디자인';
const check = (r) => { if (r?.error) throw new Error(r.error); return r; };
/** 파일 하나 저장. path 를 주면 묻지 않고 그 자리에 쓴다. 취소하면 null */
export async function saveFile(name, blob, { path = null } = {}) {
  if (!bridge) { download(blob, name); return { path: null }; }
  return check(await bridge.save({ name, path, data: new Uint8Array(await blob.arrayBuffer()) }));
}
/** 여러 파일 저장: 프로그램에서는 폴더를 고르고, 브라우저에서는 zip 하나로 받는다 */
export async function saveMany(name, files) {
  const data = await Promise.all(files.map(async (f) => ({ name: f.name, data: new Uint8Array(await f.blob.arrayBuffer()) })));
  if (bridge) return check(await bridge.saveMany(data));
  download(new Blob([zipSync(Object.fromEntries(data.map((f) => [f.name, f.data])), { level: 0 })], { type: 'application/zip' }), `${name}.zip`); return { path: null };
}
export const reveal = (path) => bridge?.reveal(path);
export const setTheme = (dark) => bridge?.theme(dark);
/** 탐색기에서 .ggf 를 두 번 눌러 열었을 때 */
export const onOpenFile = (fn) => bridge?.onOpen((f) => fn({ name: f.name, path: f.path, blob: new Blob([f.data]) }));
/** 창을 닫기 직전. fn 이 false 를 돌려주면 닫지 않는다 */
export function onClose(fn) { if (bridge) bridge.onClose(fn); else addEventListener('pagehide', () => { fn(true); }); }
export const setTitle = (t) => { document.title = t; };
