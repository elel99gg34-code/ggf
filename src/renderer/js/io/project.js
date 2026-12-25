// .ggf 파일: zip 하나에 project.json, 사진 원본, 올린 글꼴, 미리보기 그림을 담는다
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { walk } from '../core/doc.js';
import { blobOf, getAsset, hasAsset, importBlob, putAsset } from '../core/assets.js';
import { addUserFont, fontInfo } from '../core/fonts.js';

const FORMAT = 1;
/** 쪽(들)이 쓰는 사진 id */
export function assetsOf(pages) { const ids = new Set(); for (const p of pages) { if (p.photo?.asset) ids.add(p.photo.asset); for (const n of walk(p.nodes)) if (n.asset) ids.add(n.asset); } return ids; }
const fontsOf = (doc) => { const f = new Set(); for (const p of doc.pages) for (const n of walk(p.nodes)) { if (n.font) f.add(n.font); for (const s of n.spans || []) if (s.font) f.add(s.font); } return f; };

export async function packProject(doc, thumb) {
  const files = {}; const assets = {};
  for (const id of assetsOf(doc.pages)) { const blob = await blobOf(id); const a = getAsset(id); if (!blob) continue; assets[id] = { name: a.name, type: blob.type, w: a.w, h: a.h, vector: a.vector || undefined, alpha: a.alpha }; files[`assets/${id}`] = new Uint8Array(await blob.arrayBuffer()); }
  const fonts = []; for (const f of fontsOf(doc)) { const data = fontInfo(f)?.data; if (data) { files[`fonts/${fonts.length}`] = new Uint8Array(data); fonts.push(f); } }
  if (thumb) files['thumb.png'] = new Uint8Array(await thumb.arrayBuffer());
  files['project.json'] = [strToU8(JSON.stringify({ app: 'GGF Studio', format: FORMAT, assets, fonts, doc })), { level: 6 }];
  return new Blob([zipSync(files, { level: 0 })], { type: 'application/x-ggf' });
}
const bad = () => new Error('GGF 작업 파일이 아니거나 파일이 손상됐어요');
export async function unpackProject(blob) {
  let zip; try { zip = unzipSync(new Uint8Array(await blob.arrayBuffer())); } catch { throw bad(); }
  let data; try { data = JSON.parse(strFromU8(zip['project.json'])); } catch { throw bad(); }
  if (data.format > FORMAT) throw new Error('더 새로운 버전에서 만든 파일이에요. 프로그램을 최신 버전으로 바꿔 주세요');
  const doc = checkDoc(data.doc);
  for (const [i, f] of (data.fonts || []).entries()) if (!fontInfo(f) && zip[`fonts/${i}`]) await addUserFont(f, zip[`fonts/${i}`].slice().buffer).catch(() => {});
  for (const [id, a] of Object.entries(data.assets || {})) {
    const raw = zip[`assets/${id}`]; if (!raw || hasAsset(id)) continue; const file = new Blob([raw], { type: a.type });
    if (a.vector) await importBlob(file, a.name, id).catch(() => {}); else { const p = putAsset({ id, name: a.name, blob: file, w: a.w, h: a.h }); p.alpha = a.alpha; }
  }
  return doc;
}
/** 최소한의 모양 검사. 망가진 파일이 화면을 멈추게 하지 않도록 한다 */
export function checkDoc(doc) {
  const ok = doc && Number.isFinite(doc.width) && Number.isFinite(doc.height) && doc.width > 0 && doc.height > 0 && doc.width <= 20000 && doc.height <= 20000 && Array.isArray(doc.pages) && doc.pages.length && doc.pages.every((p) => p && Array.isArray(p.nodes) && [...walk(p.nodes)].every((n) => n && typeof n.id === 'string' && ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(n[k]))));
  if (!ok) throw bad();
  return { title: '제목 없는 디자인', ...doc, pages: doc.pages.map((p) => ({ guides: { v: [], h: [] }, ...p })) };
}
