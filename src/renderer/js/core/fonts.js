// 글꼴 목록·등록·지연 로드.  내장 글꼴 + 사용자가 올린 글꼴 + 내 PC 글꼴
import manifest from '../data/fonts.json' with { type: 'json' };
import { bumpFonts } from './text.js';

export const FONTS = [
  { family: 'Pretendard', label: '프리텐다드', cat: '고딕', files: { '45 920': 'PretendardVariable.woff2' }, weights: [300, 400, 500, 600, 700, 800, 900] },
  ...manifest.map((f) => ({ ...f, weights: Object.keys(f.files).map(Number) })),
];
export const FONT_CATS = ['고딕', '명조', '제목', '손글씨', '영문', '내 글꼴', '내 PC'];
const byFamily = new Map(FONTS.map((f) => [f.family, f]));
export const fontInfo = (family) => byFamily.get(family);
export const fontLabel = (family) => byFamily.get(family)?.label || family;

export function registerFonts(base = 'fonts/') {
  const css = FONTS.flatMap((f) => Object.entries(f.files || {}).map(([w, file]) =>
    `@font-face{font-family:"${f.family}";font-weight:${w};src:url("${base}${file}") format("woff2");font-display:block}`)).join('\n');
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
}

const loaded = new Map(); // 'family|weight' → Promise | true
const listeners = new Set();
export const onFontsLoaded = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
let pending = 0;
let timer = 0;
const arrived = new Set();
function announce(family) {
  arrived.add(family);
  // 여러 글꼴이 한꺼번에 도착해도 화면은 한 번만 다시 그린다
  clearTimeout(timer);
  timer = setTimeout(() => { bumpFonts(arrived); arrived.clear(); for (const fn of listeners) fn(); }, 16);
}
const nearest = (family, weight) => {
  const ws = byFamily.get(family)?.weights;
  if (!ws?.length) return weight;
  return ws.reduce((a, b) => (Math.abs(b - weight) < Math.abs(a - weight) ? b : a));
};
export const nearestWeight = nearest;

export function loadFont(family, weight = 400) {
  const key = `${family}|${nearest(family, weight)}`;
  const known = loaded.get(key);
  if (known) return known === true ? Promise.resolve() : known;
  pending++;
  const p = document.fonts.load(`${weight} 24px "${family}"`, '가A1').catch(() => []).then((faces) => {
    pending--;
    loaded.set(key, true);
    if (faces.length) announce(family);
  });
  loaded.set(key, p);
  return p;
}
export const fontsPending = () => pending > 0;

/** 요소들이 쓰는 글꼴을 모두 불러온다 */
export function loadFontsFor(nodes) {
  const jobs = [loadFont('Noto Sans KR', 400)];
  const visit = (n) => {
    if (n.children) n.children.forEach(visit);
    if (n.font) jobs.push(loadFont(n.font, n.weight || 400));
    for (const sp of n.spans || []) jobs.push(loadFont(sp.font || n.font, sp.weight || n.weight || 400));
    if (n.fx?.deco) for (const d of n.fx.deco) if (d.font) jobs.push(loadFont(d.font, 400));
    if (n.type === 'text' && (n.weight || 400) >= 600) jobs.push(loadFont('Noto Sans KR', n.weight));
    if (n.type === 'table' || n.type === 'chart') jobs.push(loadFont(n.font || 'Pretendard', 400));
  };
  nodes.forEach(visit);
  return Promise.all(jobs);
}

/** 사용자가 올린 글꼴 파일을 등록한다 */
export async function addUserFont(name, buffer) {
  const family = name.replace(/\.(ttf|otf|woff2?)$/i, '').replace(/["\\]/g, '').trim();
  const face = new FontFace(family, buffer);
  await face.load();
  document.fonts.add(face);
  if (!byFamily.has(family)) {
    const info = { family, label: family, cat: '내 글꼴', files: {}, weights: [400], user: true, data: buffer }; // data: 작업 파일에 함께 담기 위해 둔다
    FONTS.push(info);
    byFamily.set(family, info);
  }
  loaded.set(`${family}|400`, true);
  announce(family);
  return family;
}
/** 윈도우에 설치된 글꼴 목록을 더한다 */
export async function addSystemFonts() {
  if (!window.queryLocalFonts) return 0;
  const seen = new Set();
  for (const f of await window.queryLocalFonts()) {
    if (byFamily.has(f.family) || seen.has(f.family)) continue;
    seen.add(f.family);
    const info = { family: f.family, label: f.family, cat: '내 PC', files: {}, weights: [400, 700], system: true };
    FONTS.push(info);
    byFamily.set(f.family, info);
  }
  return seen.size;
}
