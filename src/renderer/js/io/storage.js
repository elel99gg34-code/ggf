// 내 컴퓨터 안 보관함(IndexedDB): 자동 저장된 작업, 올린 사진, 올린 글꼴.
// 사진 원본은 한 번만 쓰고 여러 작업이 나눠 쓴다.
import { blobOf, getAsset, hasAsset, putAsset } from '../core/assets.js';

let opening = null;
function db() {
  opening ||= new Promise((resolve, reject) => {
    const q = indexedDB.open('ggf', 1); q.onupgradeneeded = () => { for (const s of ['drafts', 'uploads', 'fonts', 'assets']) q.result.createObjectStore(s, { keyPath: 'id' }); };
    q.onsuccess = () => resolve(q.result); q.onerror = () => reject(q.error);
  });
  return opening;
}
const done = (q) => new Promise((resolve, reject) => { q.onsuccess = () => resolve(q.result); q.onerror = () => reject(q.error); });
const read = async (store, fn) => done(fn((await db()).transaction(store).objectStore(store)));
async function write(store, fn) { const t = (await db()).transaction(store, 'readwrite'); fn(t.objectStore(store)); return new Promise((resolve, reject) => { t.oncomplete = () => resolve(); t.onerror = () => reject(t.error); t.onabort = () => reject(t.error); }); }

const stored = new Set();
async function storeAsset(id) {
  if (stored.has(id)) return; const blob = await blobOf(id); const a = getAsset(id); if (!blob || !a) return;
  await write('assets', (s) => s.put({ id, blob, name: a.name, w: a.w, h: a.h, vector: a.vector, alpha: a.alpha })); stored.add(id);
}
async function loadAsset(id) {
  if (hasAsset(id)) return true; const r = await read('assets', (s) => s.get(id)); if (!r) return false;
  const a = putAsset({ id, name: r.name, blob: r.blob, w: r.w, h: r.h, vector: r.vector }); a.alpha = r.alpha; stored.add(id); return true;
}

/** 자동 저장된 작업 */
export const drafts = {
  /** 최근 순서. 목록에는 본문을 빼고 돌려준다 */
  async list() { return (await read('drafts', (s) => s.getAll())).map(({ doc: _doc, ...d }) => d).sort((a, b) => b.updated - a.updated); },
  async save(doc, { assets, thumb, path }) { for (const id of assets) await storeAsset(id); await write('drafts', (s) => s.put({ id: doc.id, title: doc.title, width: doc.width, height: doc.height, pages: doc.pages.length, updated: Date.now(), doc, assets: [...assets], thumb, path })); },
  async open(id) { const r = await read('drafts', (s) => s.get(id)); if (!r) return null; await Promise.all(r.assets.map(loadAsset)); return { doc: r.doc, path: r.path }; },
  async rename(id, title) { const r = await read('drafts', (s) => s.get(id)); if (r) await write('drafts', (s) => s.put({ ...r, title, doc: { ...r.doc, title } })); },
  remove: (id) => write('drafts', (s) => s.delete(id)),
};
/** 업로드 보관함 */
export const uploads = {
  async list() { return (await read('uploads', (s) => s.getAll())).sort((a, b) => b.added - a.added); },
  async add(assetId, { name, w, h, thumb }) { await storeAsset(assetId); const r = { id: assetId, name, w, h, thumb, added: Date.now() }; await write('uploads', (s) => s.put(r)); return r; },
  load: loadAsset, remove: (id) => write('uploads', (s) => s.delete(id)),
};
export const fonts = { list: () => read('fonts', (s) => s.getAll()), add: (family, data) => write('fonts', (s) => s.put({ id: family, data })), remove: (id) => write('fonts', (s) => s.delete(id)) };

/** 아무 작업도 쓰지 않는 사진을 치운다 (켤 때 한 번) */
export async function tidy() {
  const used = new Set((await read('uploads', (s) => s.getAllKeys()))); for (const d of await read('drafts', (s) => s.getAll())) d.assets.forEach((a) => used.add(a));
  const all = await read('assets', (s) => s.getAllKeys()); const gone = all.filter((id) => !used.has(id) && !hasAsset(id)); if (gone.length) await write('assets', (s) => gone.forEach((id) => s.delete(id))); return gone.length;
}
