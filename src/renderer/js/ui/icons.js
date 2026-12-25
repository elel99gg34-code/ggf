// 화면에 쓰는 아이콘. 대부분 Lucide 를 쓰고(빌드할 때 쓰인 것만 골라 넣는다) 없는 것만 직접 그렸다.
import lucide from 'virtual:ui-icons';

const line = (d) => `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="${d}"/>`;
const dots = (list, r = 1) => list.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor"/>`).join('');
const own = {
  'x-vtext': line('M4 6V4h9v2M8.5 4v9M7 13h3M19 5v14m-3-3 3 3 3-3M4 18h9'),
  'x-arctext': line('M3 19a9 9 0 0 1 18 0M9.5 13.5 12 4l2.5 9.500M10.3 10.500h3.4'),
  'x-number': `<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/>${line('M10.2 9 12.5 7.500v9')}`,
  'x-marker': line('m15 3 6 6-9.5 9.500H5.500v-6zM12 6l6 6M3 22h12'),
  'x-crayon': line('M8 21V9l4-6 4 6v12zM8 12h8M8 17h8'),
  'x-neon': line('M4 15c3-8 6 6 9-1s4-5 7-3M12 2v2M4.9 4.900l1.4 1.400M19.1 4.900l-1.4 1.400M12 20v2'),
  'x-dotted': dots([[3.5, 16], [7, 11.5], [11.5, 10], [15.5, 12.5], [19, 9], [20.8, 4.5]], 1.7),
  'x-mirror': `${line('M12 3v2M12 9v2M12 15v2M12 20v1M8.5 6C4 7 3 11 5 12s3 4 1.5 6')}${line('M15.5 6c4.5 1 5.5 5 3.5 6s-3 4-1.5 6')}`,
  'x-pattern': `<rect x="3" y="3" width="18" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="2"/>${dots([[8, 8], [16, 8], [12, 12], [8, 16], [16, 16]], 1.5)}`,
  'x-bgremove': `${line('M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M5.5 20a6.5 6.5 0 0 1 13 0')}${dots([[3, 4], [3, 8.5], [3, 13], [21, 4], [21, 8.5], [21, 13], [3, 20], [21, 20]], 1)}`,
  'x-mosaic': `<rect x="3" y="3" width="18" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path fill="currentColor" d="M3 9h6V3h6v6h6v6h-6v6H9v-6H3z" opacity=".55"/>`,
  'x-clone': line('M12 12.500V9.500a3 3 0 1 1 2 0M7 17v-2a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v2zM6 21h12M19 4v4M17 6h4'),
  'x-liquify': line('M3 8c3-3 5 2 8 0s4-4 10-1M3 14c2-1 4 3 8 1s6-3 10 0M3 20c3-2 6 1 9 0s6-1 9 0'),
  'x-perspective': `${line('M5 6 20 3v18L5 18zM5 12h15M12.5 4.500v15')}`,
  'x-back': line('M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3'),
  'x-fit': line('M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M8 9h8v6H8z'),
  'x-weight': line('M4 7h16M4 12h16') + '<path stroke="currentColor" stroke-width="5" d="M4 18h16"/>',
};
const NS = 'http://www.w3.org/2000/svg';
export function ic(name, size = 18) {
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('aria-hidden', 'true'); s.classList.add('ic');
  s.innerHTML = own[name] || lucide[name] || ''; if (!s.firstChild) console.error('없는 아이콘', name); return s;
}
/** ㄱ 과 ㄴ 을 재단선처럼 맞물린 로고 */
export function logo(size = 26) {
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 32 32'); s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<rect width="32" height="32" rx="8" fill="#ff5a3c"/><path d="M9 9.500h13.500V20M9.5 14v8.500H23" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="butt" stroke-linejoin="miter"/>'; return s;
}
