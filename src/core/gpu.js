// 그래픽 장치 이름으로 처음 화질을 가늠한다. 0: 장치 없이 그린다  1: 내장이거나 오래됐다  2: 넉넉하다
export function tier(n) {
  if (/swiftshader|basic render|llvmpipe|softpipe|software/i.test(n)) return 0; if (/\barc\b.*\b[ab]\d{3}/i.test(n)) return 2;
  return /intel|radeon.*graphics|radeon(?!.*\brx\b).*\d{3}m\b|adreno|mali|powervr|vmware|virtualbox|parallels|geforce (mx|gt |9[1-4]0m|[6-8]\d0m)|gtx? ([4-8]\d0|9[56]0)/i.test(n) ? 1 : 2;
}
export function card() { try { const g = document.createElement('canvas').getContext('webgl2'), x = g.getExtension('WEBGL_debug_renderer_info'), n = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); return n; } catch { return ''; } }
