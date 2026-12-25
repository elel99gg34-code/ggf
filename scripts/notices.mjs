// 함께 들어간 글꼴·그림·라이브러리의 저작권 고지문(THIRD-PARTY-NOTICES.txt)을 만든다
import fs from 'node:fs';
import path from 'node:path';

const LINE = '='.repeat(78); const block = (title, ...body) => `${LINE}\n${title}\n${LINE}\n\n${body.filter(Boolean).join('\n\n').trim()}\n`;

/** 실제로 묶인 파일 목록에서 패키지 폴더만 추린다 */
export const packagesIn = (metas) => [...new Set(metas.flatMap((m) => Object.keys(m.inputs)).map((f) => /^node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(f)?.[1]).filter(Boolean))].sort();

export function writeNotices(root, packages, out) {
  const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8').replace(/\r\n/g, '\n').trim(); const text = (name) => read('licenses', name); const info = (name) => JSON.parse(read('node_modules', name, 'package.json'));
  const license = (name) => { const dir = path.join(root, 'node_modules', name); const f = fs.readdirSync(dir).find((n) => /licen[sc]e/i.test(n)); if (!f) throw new Error(`${name}: 라이선스 파일이 없어요`); return read('node_modules', name, f); };
  const special = { 'emojibase-data': '스티커의 한글 이름', '@mediapipe/tasks-vision': '배경 제거' }; const libs = [...new Set([...packages, 'emojibase-data'])].filter((n) => !n.startsWith('@iconify-json/') && n !== '@mediapipe/tasks-vision');
  const fonts = read('src/renderer/fonts/FONT-NOTICES.txt').split(/\n(?=\S)/).map((b) => b.split('\n').map((l) => l.trim()).filter(Boolean)); const apache = fonts.filter((f) => f.some((l) => /apache/i.test(l))); const ofl = fonts.filter((f) => !apache.includes(f)); const list = (l) => l.map(([family, copyright]) => `- ${family}\n    ${copyright}`).join('\n');
  const parts = [
    `GGF 스튜디오에 함께 들어 있는 다른 사람의 저작물과 라이선스\n\n이 프로그램은 아래의 오픈소스 글꼴, 그림, 라이브러리를 사용합니다.\nElectron 과 Chromium 의 라이선스는 같은 폴더의 LICENSE.electron.txt 와 LICENSES.chromium.html 에 있습니다.\n`,
    block('글꼴 - SIL Open Font License 1.1', `- Pretendard\n    Copyright (c) 2021, Kil Hyung-jin (https://github.com/orioncactus/pretendard), with Reserved Font Name Pretendard.\n${list(ofl)}`, 'Noto Sans KR 은 용량을 줄이려고 쓰임이 드문 글자를 뺀 것이고, 나머지 글꼴은 파일 형식만 WOFF2 로 바꿨습니다.', text('OFL-1.1.txt')),
    block('글꼴 - Apache License 2.0', list(apache), '라이선스 전문은 이 파일의 맨 끝에 있습니다.'),
    block('스티커 - Microsoft Fluent Emoji (https://github.com/microsoft/fluentui-emoji)', text('fluent-emoji.txt')),
    block('아이콘 - Lucide (https://lucide.dev)', text('lucide.txt')),
    block(`배경 제거 - Google MediaPipe Tasks Vision ${info('@mediapipe/tasks-vision').version}, MagicTouch 모델`, 'Copyright The MediaPipe Authors. All Rights Reserved.\nApache License 2.0. 라이선스 전문은 이 파일의 맨 끝에 있습니다.'),
    ...libs.map((n) => { const p = info(n); return block(`${n} ${p.version} (${p.license})${special[n] ? ` - ${special[n]}` : ''}`, license(n)); }),
    block('Apache License 2.0 전문', text('Apache-2.0.txt')),
  ];
  fs.writeFileSync(out, `\ufeff${parts.join('\n')}`.replace(/\n/g, '\r\n')); return libs; // 메모장에서 한글과 줄바꿈이 깨지지 않게
}
