// 스티커(Fluent Emoji, MIT)와 아이콘(Lucide, ISC)을 앱이 읽는 파일로 만든다 → dist/renderer/data/*.json
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { ICON_POPULAR, ICON_SKIP, ICON_SUFFIX, ICON_WORDS } from './icon-words.mjs';

const require = createRequire(import.meta.url);
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, 'and').replace(/[’'.“”"()!]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const GROUPS = { 0: '표정', 1: '사람', 3: '동물·자연', 4: '음식', 5: '여행·장소', 6: '활동', 7: '사물', 8: '기호', 9: '기호' };
// 유니코드 이름과 파일 이름이 다른 것들
const EXTRA = {
  blackbird: ['검은 새', 3], 'hugging-face': ['안아 주는 얼굴', 0], 'keycap-asterisk': ['별표 버튼', 8], 'keycap-hashtag': ['샵 버튼', 8], 'knocked-out-face': ['기절한 얼굴', 0], 'man-blonde-hair': ['금발 남자', 1], 'man-deaf': ['수어로 말하는 남자', 1], 'man-merpeople': ['남자 인어', 1], 'man-with-bunny-ears': ['토끼 귀를 한 남자', 1], 'man-wrestling': ['레슬링하는 남자', 1], 'person-blonde-hair': ['금발인 사람', 1], 'person-deaf': ['수어로 말하는 사람', 1], 'person-elf': ['엘프', 1], 'person-fairy': ['요정', 1], 'person-genie': ['램프의 요정', 1], 'person-mage': ['마법사', 1], 'person-merpeople': ['인어', 1], 'person-superhero': ['슈퍼히어로', 1], 'person-supervillain': ['악당', 1], 'person-vampire': ['뱀파이어', 1], 'person-with-bunny-ears': ['토끼 귀를 한 사람', 1], 'person-wrestling': ['레슬링하는 사람', 1], 'person-zombie': ['좀비', 1], 'phoenix-bird': ['불사조', 3], piata: ['피냐타 파티', 6], 'pouting-face': ['화난 빨간 얼굴', 0], 'red-triangle': ['빨간 삼각형', 8], 'woman-blonde-hair': ['금발 여자', 1], 'woman-deaf': ['수어로 말하는 여자', 1], 'woman-merpeople': ['여자 인어', 1], 'woman-with-bunny-ears': ['토끼 귀를 한 여자', 1], 'woman-wrestling': ['레슬링하는 여자', 1],
};

export function stickers() {
  const fe = require('@iconify-json/fluent-emoji-flat/icons.json'); const en = require('emojibase-data/en/data.json'); const ko = new Map(require('emojibase-data/ko/data.json').map((e) => [e.hexcode, e]));
  const bySlug = new Map(); for (const e of en) if (e.group !== undefined && !bySlug.has(slug(e.label))) bySlug.set(slug(e.label), e);
  const rows = [];
  for (const [id, icon] of Object.entries(fe.icons)) {
    if (/(^|-)(light|dark|medium)(-|$)/.test(id) || (icon.width || 32) !== (icon.height || 32)) continue;
    const e = bySlug.get(id); const k = e && ko.get(e.hexcode); const extra = EXTRA[id];
    if (!e && !extra) continue;
    const c = GROUPS[extra ? extra[1] : e.group];
    if (!c) continue;
    rows.push({ id, o: e?.order ?? 9e6, v: { b: icon.body.replace(/ clip-path="url\([^)]*\)"/g, '').replace(/<defs><clipPath.*?<\/clipPath><\/defs>/g, ''), n: extra?.[0] || k?.label || e.label, c, t: [...new Set([...(k?.tags || []), ...(e?.tags || []).slice(0, 5)])].join(' ') } });
  }
  rows.sort((a, b) => a.o - b.o);
  return { size: 32, cats: [...new Set(Object.values(GROUPS))], items: Object.fromEntries(rows.map((r) => [r.id, r.v])) };
}

export function icons() {
  const lu = require('@iconify-json/lucide/icons.json'); const word = new Map();
  for (const [cat, list] of Object.entries(ICON_WORDS)) for (const [w, k] of Object.entries(list)) if (!w.includes('_') && !word.has(w)) word.set(w, { k, cat });
  const pop = new Map(ICON_POPULAR.map((n, i) => [n, i])); const rows = [];
  for (const [id, icon] of Object.entries(lu.icons)) {
    if (ICON_SKIP.test(id) || icon.hidden || /-letter-|^letter-|-(rupee|ruble|pound|lira|franc|cent|sterling|yen)\b/.test(id)) continue;
    const parts = id.split('-').filter((p) => !/^\d+$/.test(p)); const main = parts.find((p) => word.has(p));
    if (!main && !pop.has(id)) continue;
    const head = word.get(main); const rest = parts.filter((p) => p !== main).map((p) => ICON_SUFFIX[p] || word.get(p)?.k.split(' ')[0]).filter(Boolean);
    rows.push({ id, o: pop.has(id) ? pop.get(id) : 1000 + rows.length, v: { b: icon.body, n: [head?.k.split(' ')[0] || id, ...rest].join(' '), c: head?.cat || '도형·기호', t: `${parts.map((p) => word.get(p)?.k || '').join(' ')} ${id.replace(/-/g, ' ')}`.trim(), ...(pop.has(id) && { p: 1 }) } });
  }
  rows.sort((a, b) => a.o - b.o);
  return { size: 24, cats: Object.keys(ICON_WORDS), items: Object.fromEntries(rows.map((r) => [r.id, r.v])) };
}
/** 화면 버튼에 쓰는 아이콘 본문. 없는 이름이면 빌드를 멈춘다 */
export function uiIcons(names) {
  const lu = require('@iconify-json/lucide/icons.json'); const out = {};
  for (const n of names) { const i = lu.icons[n] || lu.icons[lu.aliases?.[n]?.parent]; if (!i) throw new Error(`없는 아이콘 이름: ${n}`); out[n] = i.body; }
  return out;
}
export function writeLibrary(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const s = stickers(); const i = icons();
  fs.writeFileSync(path.join(dir, 'stickers.json'), JSON.stringify(s)); fs.writeFileSync(path.join(dir, 'icons.json'), JSON.stringify(i));
  return { stickers: Object.keys(s.items).length, icons: Object.keys(i.items).length };
}
if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const dir = process.argv[2] || 'dist/renderer/data'; console.log(writeLibrary(dir)); for (const f of fs.readdirSync(dir)) console.log(f, Math.round(fs.statSync(path.join(dir, f)).size / 1024), 'KB');
}
