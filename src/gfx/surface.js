// 수면 지도: 위에서 내려다본 정사영으로 물거품(잔상)과 표식(위험 구역, 불빛, 그림자)을 그린다.
import * as THREE from '../../vendor/three.module.min.js';
import { U, Pass } from './shared.js';

export const MAP_SIZE = 256; // m

const D = { GLOW: 0, DANGER: 1, LINE: 2, CONE: 3, SHADOW: 4, RING: 5, SWIRL: 6, ARC: 7, SHRINE: 8 };
export const DECAL = D;

function stampMesh(max, frag, blendA) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const c = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iA', a); g.setAttribute('iB', b); g.setAttribute('iC', c);
  g.instanceCount = 0;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uMapC: U.uMapC, uBrushT: U.uBrushT, uNoiseT: U.uNoiseT, uTime: U.uTime },
    vertexShader: /* glsl */`
      attribute vec4 iA,iB,iC; uniform vec4 uMapC; varying vec2 q; varying vec2 wp; varying vec4 vB,vC; varying vec2 vS;
      void main(){ q=position.xy; vB=iB; vC=iC; vS=iA.zw; float s=sin(iB.x),c=cos(iB.x);
        // 로컬 +y 가 진행 방향(sin,cos)
        vec2 l=position.xy*iA.zw; vec2 p=iA.xy+vec2(c,-s)*l.x+vec2(s,c)*l.y; wp=p;
        gl_Position=vec4((p-uMapC.xy)*uMapC.z*2.,0.,1.); }`,
    fragmentShader: frag,
    transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
  }));
  m.frustumCulled = false;
  const s = new THREE.Scene(); s.add(m);
  return { scene: s, geo: g, a, b, c, n: 0, max };
}

export class SurfaceMaps {
  constructor(renderer, res = 1024) {
    this.r = renderer;
    const mk = (n) => new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.res = res; this.fa = mk(res); this.fb = mk(res); this.dt = mk(res);
    this.cx = 0; this.cz = 0;
    this.copy = new Pass(/* glsl */`
      uniform sampler2D tP,uNoiseT; uniform vec2 uOff; uniform vec4 uK; uniform vec2 uC; uniform float uTx;
      void main(){ vec2 u=vUv+uOff; vec2 w=(vUv-.5)*${MAP_SIZE.toFixed(1)}+uC;
        vec2 fl=(texture2D(uNoiseT,w*.021+uK.w*.004).rg-.5)*uK.z; u+=fl;
        vec4 c=texture2D(tP,u)*.80; c+=(texture2D(tP,u+vec2(uTx,0.))+texture2D(tP,u-vec2(uTx,0.))+texture2D(tP,u+vec2(0.,uTx))+texture2D(tP,u-vec2(0.,uTx)))*.05;
        if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) c=vec4(0.);
        c.r=max(c.r*uK.x-.0006,0.); c.g=max(c.g*uK.y-.001,0.); c.b=max(c.b*uK.x-.0003,0.);
        gl_FragColor=min(c,vec4(2.)); }`,
      { tP: { value: null }, uOff: { value: new THREE.Vector2() }, uK: { value: new THREE.Vector4() }, uC: { value: new THREE.Vector2() }, uTx: { value: 1 / res }, uNoiseT: U.uNoiseT }, { blending: THREE.NoBlending });
    // 거품 도장: iB = (회전, 종류, 세기, 신선도) 0:번진 원 1:길쭉 2:고리
    this.fs = stampMesh(700, /* glsl */`
      uniform sampler2D uBrushT,uNoiseT; varying vec2 q,wp,vS; varying vec4 vB,vC;
      void main(){ float r=length(q); if(r>1.) discard; float n=texture2D(uNoiseT,wp*.09).b; float a;
        if(vB.y<1.5) a=pow(1.-r,1.2)*(.55+.9*n); else a=smoothstep(.0,.12,.16-abs(r-.8))*(.5+n);
        gl_FragColor=vec4(a*vB.z,a*vB.w,a*vC.x,0.); }`);
    // 표식: iB = (회전, 종류, 진행, 보조)  iC = rgb, a
    this.ds = stampMesh(260, /* glsl */`
      uniform sampler2D uBrushT,uNoiseT; uniform float uTime; varying vec2 q,wp,vS; varying vec4 vB,vC;
      void main(){ float r=length(q), k=vB.y, a=0.; vec4 o=vec4(0.); float px=1.3/max(vS.x,vS.y)*${(MAP_SIZE / 1024).toFixed(3)}*2.;
        vec2 pol=vec2(atan(q.x,q.y)/6.28318,r); float br=texture2D(uBrushT,vec2(pol.x*2.+vC.a*.13,r*.7)).r; float nz=texture2D(uNoiseT,wp*.05).a;
        if(k<.5){ if(r>1.) discard; a=1.-r; o=vec4(vC.rgb*a*a,0.); }
        else if(k<1.5){ if(r>1.) discard; float w=.9/vS.x; float ring=smoothstep(w*2.2,w*.6,abs(r-.94+w)); ring*=.55+.8*br;
          float fill=smoothstep(vB.z+.04,vB.z-.02,r+(br-.5)*.06); float pulse=.75+.25*sin(uTime*14.);
          a=ring*1.25+fill*(.42+.35*br)*pulse+.12; o=vec4(vC.rgb*a,.35*a); }
        else if(k<2.5){ vec2 e=abs(q); float w=.9/vS.x, w2=.9/vS.y; float bd=max(smoothstep(1.-w*2.4,1.-w,e.x),smoothstep(1.-w2*2.4,1.-w2,e.y));
          float b2=texture2D(uBrushT,vec2(q.y*vS.y*.02,q.x*.5+.5)).r; float fill=step(q.y*.5+.5,vB.z); float ch=smoothstep(.35,.5,abs(fract((q.y*vS.y-abs(q.x)*vS.x*1.)*.09-uTime*1.6)-.5));
          a=bd*(.5+.8*b2)+fill*(.35+.35*b2)+.10+ch*.14; o=vec4(vC.rgb*a,.3*a); }
        else if(k<3.5){ if(r>1.) discard; float an=abs(atan(q.x,q.y)); float ha=vB.w; if(an>ha) discard; float ed=max(smoothstep(.05,.02,(ha-an)*r),smoothstep(.95,.98,r));
          float fill=step(r,vB.z); a=ed*(.5+.8*br)+fill*(.35+.3*br)+.12; o=vec4(vC.rgb*a,.3*a); }
        else if(k<4.5){ float d=length(vec2(q.x,max(abs(q.y)-.55,0.)/.45)); a=smoothstep(1.,.35,d); o=vec4(0.,0.,0.,a*vC.a); }
        else if(k<5.5){ if(r>1.) discard; float w=vB.w/vS.x; a=smoothstep(w,w*.35,abs(r-.95+w))*(.45+.9*br); o=vec4(vC.rgb*a,0.); }
        else if(k<6.5){ if(r>1.) discard; float s=sin(atan(q.x,q.y)*3.+log(r+.03)*5.5+uTime*vB.z); a=smoothstep(.1,.9,s+nz-.4)*smoothstep(1.,.5,r)*smoothstep(.02,.2,r); o=vec4(vC.rgb*a,.5*(1.-r)*vC.a); }
        else if(k<7.5){ if(r>1.) discard; float an=abs(atan(q.x,q.y)); float ha=vB.w; if(an>ha) discard; float ed=smoothstep(.985,.995,r)+smoothstep(.022,.006,(ha-an)*r)*smoothstep(.2,.5,r); float fl=step(r,vB.z)*.10*smoothstep(.1,.9,r);
          a=(ed*.7*(.4+.8*br)+fl); o=vec4(vC.rgb*a,0.); }
        else { if(r>1.) discard; float t=uTime*.35; float an=atan(q.x,q.y); float w=.35/vS.x; float c1=smoothstep(w*2.,w*.4,abs(r-.95)), c2=smoothstep(w*1.6,w*.3,abs(r-.78)), c3=smoothstep(w*1.6,w*.3,abs(r-.40));
          float tick=smoothstep(.12,.05,abs(fract(an*24./6.28318+t)-.5))*step(.80,r)*step(r,.92); float tri=smoothstep(.10,.03,abs(fract(an*8./6.28318-t*.6)-.5)-(.78-r)*.42)*step(.42,r)*step(r,.77)*.5;
          float fill=step(fract(an/6.28318+.5),vB.z)*smoothstep(.95,.7,r)*.22; a=(c1+c2*.8+c3*.8+tick+tri)*(.5+.7*br)+fill; o=vec4(vC.rgb*a,.15); }
        gl_FragColor=o; }`);
    this.first = true;
  }
  // 거품: x,z 위치 / sx(좌우) sz(앞뒤) 반지름 / 회전 / 세기 / 신선한 흰 거품
  foam(x, z, sx, sz, rot, amt, fresh = 0, type = 0, ink = 0) {
    const s = this.fs; if (s.n >= s.max) return; const i = s.n++ * 4;
    s.a.array[i] = x; s.a.array[i + 1] = z; s.a.array[i + 2] = sx; s.a.array[i + 3] = sz;
    s.b.array[i] = rot; s.b.array[i + 1] = type; s.b.array[i + 2] = amt; s.b.array[i + 3] = fresh;
    s.c.array[i] = ink;
  }
  decal(type, x, z, sx, sz, rot, col, prog = 0, aux = 0, a = 0) {
    const s = this.ds; if (s.n >= s.max) return; const i = s.n++ * 4;
    s.a.array[i] = x; s.a.array[i + 1] = z; s.a.array[i + 2] = sx; s.a.array[i + 3] = sz;
    s.b.array[i] = rot; s.b.array[i + 1] = type; s.b.array[i + 2] = prog; s.b.array[i + 3] = aux;
    s.c.array[i] = col[0]; s.c.array[i + 1] = col[1]; s.c.array[i + 2] = col[2]; s.c.array[i + 3] = a;
  }
  _flush(s) {
    s.geo.instanceCount = s.n;
    for (const at of [s.a, s.b, s.c]) { at.clearUpdateRanges(); at.addUpdateRange(0, s.n * 4); at.needsUpdate = true; }
    s.n = 0;
  }
  clear() { this.first = true; }
  render(dt, px, pz) {
    const r = this.r, tx = MAP_SIZE / this.res;
    const cx = Math.round(px / tx) * tx, cz = Math.round(pz / tx) * tx;
    const u = this.copy.u;
    u.uOff.value.set((cx - this.cx) / MAP_SIZE, (cz - this.cz) / MAP_SIZE);
    u.uK.value.set(Math.exp(-dt / 5.5), Math.exp(-dt / 0.9), dt * 0.012, U.uTime.value);
    u.uC.value.set(cx, cz);
    this.cx = cx; this.cz = cz;
    U.uMapC.value.set(cx, cz, 1 / MAP_SIZE, 0);
    if (this.first) { r.setClearColor(0, 0); for (const t of [this.fa, this.fb]) { r.setRenderTarget(t); r.clear(); } this.first = false; }
    u.tP.value = this.fa.texture;
    this.copy.render(r, this.fb);
    const cam = this._cam || (this._cam = new THREE.Camera());
    if (this.fs.n) { this._flush(this.fs); r.setRenderTarget(this.fb); r.render(this.fs.scene, cam); }
    [this.fa, this.fb] = [this.fb, this.fa];
    U.uFoamT.value = this.fa.texture;
    r.setRenderTarget(this.dt); r.setClearColor(0, 0); r.clear();
    if (this.ds.n) { this._flush(this.ds); r.render(this.ds.scene, cam); }
    U.uDecalT.value = this.dt.texture;
    r.setRenderTarget(null);
  }
}
