// 전역 유니폼과 GLSL 조각. 모든 재질이 같은 유니폼 객체를 참조한다.
import * as THREE from '../../vendor/three.module.min.js';

export const NL = 6;      // 동적 점광원 수
export const NW = 5;      // 파도 성분 수
export const NR = 5;      // 충격파 고리 수

const v2 = (x = 0, y = 0) => ({ value: new THREE.Vector2(x, y) });
const v3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) });
const v4 = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) });
const arr = (n, f) => ({ value: Array.from({ length: n }, f) });

export const U = {
  uTime: { value: 0 },
  uCam: v3(),
  uKeyDir: v3(0.3, 0.6, 0.5), uKeyCol: v3(1, 1, 1),
  uAmbUp: v3(0.4, 0.5, 0.6), uAmbDn: v3(0.2, 0.2, 0.3), uRimCol: v3(),
  uInkCol: v3(0.02, 0.018, 0.02),
  uFogCol: v3(), uFogP: v4(80, 420, 0.03, 0.3),
  uSkyTop: v3(), uSkyMid: v3(), uSkyHor: v3(),
  uGlowDir: v3(0, 0.1, 1), uGlowCol: v3(),
  uLP: arr(NL, () => new THREE.Vector4(0, -999, 0, 1)),
  uLC: arr(NL, () => new THREE.Vector3()),
  uFlash: { value: 0 },
  uNoiseT: { value: null }, uBrushT: { value: null }, uPanoT: { value: null },
  uWv: arr(NW, () => new THREE.Vector4()),
  uWp: { value: new Array(NW).fill(0) },
  uRing: arr(NR, () => new THREE.Vector4(0, 0, 0, 0)),
  uVortex: v4(0, 0, 1, 0),
  uFoamT: { value: null }, uDecalT: { value: null }, uMapC: v4(0, 0, 1 / 256, 0),
  uPx: v3(0.0016, 0.03, 0.4),
  uShadowT: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uShadowOn: { value: 0 },
  uMtA: v3(), uMtB: v3(), uMtC: v3(), uMtMist: v3(), uMtInk: v3(),
  uWind: v4(1, 0, 0.3, 0), uClipY: { value: -999 }, uNear: { value: new THREE.Vector2(0, 0) },
};

export const G_COMMON = /* glsl */`
#define NL ${NL}
uniform float uTime; uniform vec3 uCam;
uniform vec3 uKeyDir, uKeyCol, uAmbUp, uAmbDn, uRimCol, uInkCol;
uniform vec3 uFogCol; uniform vec4 uFogP;
uniform vec3 uSkyTop, uSkyMid, uSkyHor, uGlowDir, uGlowCol;
uniform vec4 uLP[NL]; uniform vec3 uLC[NL];
uniform float uFlash;
uniform sampler2D uNoiseT, uBrushT;
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
vec3 skyGrad(vec3 d){
  float h=max(d.y,0.);
  vec3 c=mix(uSkyHor,uSkyMid,smoothstep(0.,.20,h));
  c=mix(c,uSkyTop,smoothstep(.12,.72,h));
  float g=max(dot(d,uGlowDir),0.);
  c+=uGlowCol*(pow(g,5.)*.22+pow(g,40.)*.35);
  return c+uFlash*vec3(.55,.6,.8)*(.35+.65*(1.-h));
}
vec3 fogColor(vec3 d){
  float g=max(dot(normalize(vec3(d.x,0.02,d.z)),uGlowDir),0.);
  return uFogCol+uGlowCol*(pow(g,5.)*.22+pow(g,40.)*.25)+uFlash*vec3(.28,.3,.4);
}
float fogAmt(vec3 P){
  vec3 d=P-uCam; float L=length(d);
  float n=texture2D(uNoiseT,P.xz*.0016+uTime*vec2(.0011,.0007)).a-.5;
  float f=smoothstep(uFogP.x,uFogP.y,L*(1.+n*uFogP.w));
  f=f*f*(1.6-.6*f);
  f*=mix(1.,exp(-max(P.y,0.)*uFogP.z),.55);
  return clamp(f,0.,1.);
}
vec3 fogged(vec3 c, vec3 P){ return mix(c,fogColor(normalize(P-uCam)),fogAmt(P)); }
`;

export const G_WAVES = /* glsl */`
#define NW ${NW}
#define NR ${NR}
uniform vec4 uWv[NW]; uniform float uWp[NW]; uniform vec4 uRing[NR]; uniform vec4 uVortex;
// 높이(x)와 기울기(yz). dist 로 짧은 파도를 감쇠시켜 원거리 에일리어싱을 막는다.
float gCrest;
vec3 waveHD(vec2 p, float dist){
  float h=0.; vec2 d=vec2(0.); gCrest=0.; float ga=.001;
  for(int i=0;i<NW;i++){
    vec4 w=uWv[i]; float ph=dot(w.xy,p)+uWp[i];
    float s=exp(sin(ph)-1.); float a=w.w*(1.-smoothstep(.35,1.1,dist*w.z));
    h+=a*(s-.4658); d+=a*s*cos(ph)*w.xy; float s2=s*s; s2*=s2; gCrest+=a*s2*s2; ga+=a;
  }
  gCrest/=ga;
  for(int i=0;i<NR;i++){
    vec4 r=uRing[i]; if(r.w!=0.){
      vec2 q=p-r.xy; float l=length(q)+.001; float x=(l-r.z)*.16; float g=r.w*exp(-x*x);
      h+=g; d+=q/l*(-2.*x*.16*g);
    }
  }
  if(uVortex.w!=0.){
    vec2 q=p-uVortex.xy; float l=length(q)+.001; float r=l/uVortex.z; float g=-uVortex.w/(1.+r*r*2.2);
    h+=g; d+=q/l*(uVortex.w*4.4*r/uVortex.z/((1.+r*r*2.2)*(1.+r*r*2.2)));
  }
  return vec3(h,d);
}
`;

export const G_MAPS = /* glsl */`
uniform sampler2D uFoamT, uDecalT; uniform vec4 uMapC;
vec2 mapUV(vec2 p){ return (p-uMapC.xy)*uMapC.z+.5; }
float mapFade(vec2 uv){ vec2 q=abs(uv-.5)*2.; return 1.-smoothstep(.86,.99,max(q.x,q.y)); }
`;

export const G_SHADOW = /* glsl */`
uniform sampler2DShadow uShadowT; uniform mat4 uShadowM; uniform float uShadowOn;
float shadowAt(vec3 P, vec3 N){
  if(uShadowOn<.5) return 1.;
  vec4 q=uShadowM*vec4(P+N*.12,1.); vec3 s=q.xyz*.5+.5;
  if(s.x<0.||s.x>1.||s.y<0.||s.y>1.||s.z>1.) return 1.;
  float z=s.z-.0012; vec2 t=vec2(1./1536.);
  float r=texture(uShadowT,vec3(s.xy,z))*2.;
  r+=texture(uShadowT,vec3(s.xy+t*vec2(1.3,.6),z)); r+=texture(uShadowT,vec3(s.xy+t*vec2(-.6,1.3),z));
  r+=texture(uShadowT,vec3(s.xy+t*vec2(-1.3,-.6),z)); r+=texture(uShadowT,vec3(s.xy+t*vec2(.6,-1.3),z));
  return r/6.;
}
`;

// ---- 색 보조
const _c = new THREE.Color();
export const lin = (hex, k = 1) => { _c.set(hex); return [_c.r * k, _c.g * k, _c.b * k]; };

// ---- 점광원 풀: 매 프레임 우선순위 높은 NL 개만 셰이더에 전달
const lights = [];
export const Lights = {
  // 한 프레임용 등불/불빛 등록
  add(x, y, z, radius, r, g, b, pri = 1) { lights.push({ x, y, z, radius, r, g, b, w: pri * radius * Math.max(r, g, b) }); },
  flush(cam) {
    for (const l of lights) { const d = Math.hypot(l.x - cam.x, l.z - cam.z); l.w /= 1 + d * 0.02; }
    lights.sort((a, b) => b.w - a.w);
    for (let i = 0; i < NL; i++) {
      const l = lights[i];
      if (l) { U.uLP.value[i].set(l.x, l.y, l.z, l.radius); U.uLC.value[i].set(l.r, l.g, l.b); }
      else { U.uLP.value[i].set(0, -999, 0, 1); U.uLC.value[i].set(0, 0, 0); }
    }
    lights.length = 0;
  },
};

// ---- 풀스크린 패스
const fsGeo = new THREE.BufferGeometry();
fsGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
fsGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
fsGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
export class Pass {
  constructor(frag, uniforms = {}, opts = {}) {
    this.mat = new THREE.ShaderMaterial({
      uniforms, depthTest: false, depthWrite: false, ...opts,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: 'varying vec2 vUv;\n' + frag,
    });
    this.u = uniforms;
    this.scene = new THREE.Scene();
    const m = new THREE.Mesh(fsGeo, this.mat); m.frustumCulled = false; this.scene.add(m);
  }
  render(r, target) { r.setRenderTarget(target); r.render(this.scene, fsCam); }
}
