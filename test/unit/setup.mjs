// 브라우저가 아닌 곳에서 엔진 모듈을 불러오기 위한 최소한의 흉내: 글자 폭은 한글 1em, 그 밖은 0.55em 으로 본다.
const ctx = () => new Proxy({ font: '10px x' }, {
  get(t, k) {
    if (k === 'measureText') return (s) => { const size = parseFloat(/(\d+(?:\.\d+)?)px/.exec(t.font)?.[1] || 10); const width = [...s].reduce((w, c) => w + (c.charCodeAt(0) > 0x2e80 ? 1 : 0.55) * size, 0); return { width, actualBoundingBoxAscent: size * 0.8, actualBoundingBoxDescent: size * 0.2, fontBoundingBoxAscent: size * 0.9, fontBoundingBoxDescent: size * 0.25 }; };
    if (k in t) return t[k];
    return () => ({ addColorStop() {}, setTransform() {} });
  },
  set(t, k, v) { t[k] = v; return true; },
});
const canvas = () => { let g; return { width: 1, height: 1, getContext: () => (g ||= ctx()), addEventListener() {}, setAttribute() {} }; };
globalThis.document ??= { createElement: canvas, fonts: { add() {}, load: async () => [] }, addEventListener() {} };
globalThis.window ??= globalThis; globalThis.Path2D ??= class { addPath() {} }; globalThis.DOMMatrix ??= class {}; globalThis.FontFace ??= class { load() { return Promise.resolve(this); } };
globalThis.localStorage ??= { getItem: () => null, setItem() {} }; globalThis.requestAnimationFrame ??= (f) => setTimeout(f, 0);
