// 이펙트: 만화풍 연기/불꽃/물보라(알파 테스트), 불티/빛(가산), 궤적, 숫자
import * as THREE from '../../vendor/three.module.min.js';
import { U, G_COMMON, Lights } from './shared.js';
import { rnd, TAU, clamp } from '../core/math.js';

const KEYS = ['uTime', 'uCam', 'uKeyDir', 'uKeyCol', 'uAmbUp', 'uAmbDn', 'uRimCol', 'uInkCol', 'uFogCol', 'uFogP', 'uSkyTop', 'uSkyMid', 'uSkyHor', 'uGlowDir', 'uGlowCol', 'uLP', 'uLC', 'uFlash', 'uNoiseT', 'uBrushT'];
const shared = () => { const o = {}; for (const k of KEYS) o[k] = U[k]; return o; };
const NOW = { value: 0 };

class Ring {
  // 원형 버퍼 인스턴스 묶음
  constructor(max, attrs, mat, geo) {
    this.max = max; this.i = 0; this.lo = -1; this.cnt = 0; const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; g.setAttribute('position', geo.attributes.position); this.at = {};
    for (const [n, s] of attrs) { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); this.at[n] = a; }
    g.instanceCount = max; this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.dirty = 0; this.used = 0;
  }
  next() { const k = this.i; this.i = (this.i + 1) % this.max; this.dirty++; this.used = Math.min(this.max, this.used + 1); return k; }
  flush() {
    this.mesh.geometry.instanceCount = this.used; this.mesh.visible = this.used > 0; if (!this.dirty) return; const d = Math.min(this.dirty, this.max); const s = (this.i - d + this.max) % this.max;
    for (const n in this.at) { const a = this.at[n], z = a.itemSize; a.clearUpdateRanges(); if (s + d <= this.max) a.addUpdateRange(s * z, d * z); else { a.addUpdateRange(s * z, (this.max - s) * z); a.addUpdateRange(0, (s + d - this.max) * z); } a.needsUpdate = true; } this.dirty = 0;
  }
}
const quad = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };

const PVERT = /* glsl */`
attribute vec4 aP,aV,aS,aK; attribute vec3 aA,aB; uniform float uNow; uniform vec3 uCam; varying vec2 q; varying vec4 vI; varying vec3 cA,cB,vW; varying vec3 vR,vU2;
void main(){ float age=uNow-aP.w, k=age/aV.w; if(k<0.||k>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; }
  float dr=aK.y; vec3 v=aV.xyz; float e=dr>.001?(1.-exp(-dr*age))/dr:age; vec3 p=aP.xyz+v*e; p.y-=.5*aK.z*(dr>.001?e*age:age*age);
  float s=mix(aS.x,aS.y,1.-pow(1.-k,2.6)); vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vec2 c=position.xy; q=c; vec3 w;
  #ifdef STREAK
    vec3 vel=v*exp(-dr*age); vel.y-=aK.z*age; vec3 F=normalize(p-uCam); if(aK.x<.5){ vec3 d=normalize(vel+1e-4); vec3 sd=normalize(cross(d,F)); float L=clamp(length(vel)*.045,1.,7.); w=p+sd*c.x*s*(1.-k*.6)+d*c.y*s*L; } else { float a=aS.z+aS.w*age; vec2 r=vec2(c.x*cos(a)-c.y*sin(a),c.x*sin(a)+c.y*cos(a))*s; w=p+R*r.x+Up*r.y; }
  #else
    float a=aS.z+aS.w*age; vec2 r=vec2(c.x*cos(a)-c.y*sin(a),c.x*sin(a)+c.y*cos(a)); w=p+(R*r.x+Up*r.y)*s; vR=R; vU2=Up;
  #endif
  vI=vec4(k,aK.x,aK.w,aS.z); cA=aA; cB=aB; vW=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;

const PUFF = G_COMMON + /* glsl */`
varying vec2 q; varying vec4 vI; varying vec3 cA,cB,vW,vR,vU2;
void main(){ float r=length(q); if(r>1.) discard; float k=vI.x, sd=vI.z; int ty=int(vI.y+.5);
  float rx=vI.w; vec2 wq=vec2(q.x*cos(rx)-q.y*sin(rx),q.x*sin(rx)+q.y*cos(rx));
  vec4 n=texture2D(uNoiseT,q*.17+sd*vec2(3.1,1.7)+vec2(0.,-k*.10)); float n2=texture2D(uNoiseT,q*.36-sd*vec2(1.3,2.9)).a; float nz=n.a*.62+n2*.38;
  float sh=1.-r*.98-(nz-.48)*1.25; vec3 c; float thr, e;
  if(ty==0){ thr=mix(.02,.98,pow(k,1.7)); e=sh-thr; if(e<0.) discard; vec3 N=normalize(vR*wq.x+vU2*wq.y+cross(vR,vU2)*sqrt(max(.05,1.-r*r))+(nz-.5)*1.1); float l=dot(N,uKeyDir); float t=smoothstep(.02,.12,l+(n2-.5)*.5); c=mix(cB,cA,t)*(uAmbUp*1.25+uKeyCol*(.40+.75*t));
    for(int i=0;i<NL;i++){ vec3 L=uLP[i].xyz-vW; float d=length(L); float a=max(0.,1.-d/uLP[i].w); c+=cA*uLC[i]*a*a*(max(dot(N,L/d),0.)*.8+.2); }
    c=mix(uInkCol*.6+cB*.12,c,smoothstep(.0,.085,e)); }
  else if(ty==1){ thr=mix(.0,1.0,pow(k,1.35)); e=sh-thr; if(e<0.) discard; float t=k*1.15+(1.-sh)*.42+(nz-.5)*.55; vec3 h=cA; c=mix(vec3(3.6,3.0,1.9),h*2.6,smoothstep(.10,.34,t)); c=mix(c,h*vec3(1.1,.42,.30),smoothstep(.36,.58,t)); c=mix(c,cB*(uAmbUp+uKeyCol*.4),smoothstep(.58,.80,t)); float ed=smoothstep(.0,.07,e); c=mix(mix(c*.25,uInkCol,smoothstep(.4,.7,t)),c,ed); }
  else if(ty==2){ thr=mix(.12,1.0,pow(k,1.25)); e=sh-thr+(n.b-.4)*.25; if(e<0.) discard; float t=smoothstep(.05,.30,e+wq.y*.25); c=mix(cB,cA,t)*(uAmbUp*.75+uKeyCol*.75); c=mix(cB*(uAmbUp*.6+uKeyCol*.3),c,smoothstep(.0,.06,e)); }
  else { thr=mix(.0,1.0,pow(k,1.5)); e=sh-thr; if(e<0.) discard; c=mix(cA,cB,smoothstep(.0,.35,e)); }
  gl_FragColor=vec4(fogged(c+uFlash*.12,vW),1.); }`;

const GLOW = G_COMMON + /* glsl */`
varying vec2 q; varying vec4 vI; varying vec3 cA,cB,vW;
void main(){ float r=length(q), k=vI.x; int ty=int(vI.y+.5); float a;
  if(ty==0){ a=max(0.,1.-abs(q.x))*smoothstep(-1.,.2,q.y)*smoothstep(1.,.75,q.y); a*=a; a*=1.-k*k; }
  else if(ty==1){ if(r>1.) discard; a=pow(1.-r,2.2)*(1.-k)*(1.-k); }
  else if(ty==2){ if(r>1.) discard; float w=mix(.30,.03,k); a=smoothstep(w,0.,abs(r-(1.-w)))*(1.-k)*(.5+texture2D(uBrushT,vec2(atan(q.x,q.y)*.32,r*.4)).r); }
  else if(ty==3){ if(r>1.) discard; float an=atan(q.x,q.y); float s=pow(abs(cos(an*3.+vI.z*9.)),14.)*.8+pow(abs(cos(an*5.+vI.z*5.)),22.)*.6; a=(pow(1.-r,3.)*1.6+s*pow(1.-r,1.4))*(1.-k); }
  else { if(r>1.) discard; vec2 p=q; float w=texture2D(uNoiseT,vec2(p.x*.3+vI.z,p.y*.35-uTime*.9)).a; a=smoothstep(.55,.0,length(vec2(p.x*(1.1+p.y*.6)+(w-.5)*.6*(p.y+1.),p.y*.75+.15))-.12)*(1.-k); }
  gl_FragColor=vec4(mix(cB,cA,clamp(a*1.6,0.,1.))*a*(1.-fogAmt(vW)*.8),0.); }`;

// 매 프레임 채우는 빛 스프라이트
const SPR = G_COMMON + /* glsl */`
varying vec2 q; varying vec4 vC; varying vec3 vW; varying vec2 vT;
void main(){ float r=length(q); int ty=int(vT.x+.5); float a; vec3 c=vC.rgb;
  if(ty==0){ if(r>1.) discard; a=pow(1.-r,2.4); }
  else if(ty==1){ // 혼불
    vec2 p=q; p.y+=.35; float w=texture2D(uNoiseT,vec2(p.x*.16+vT.y,p.y*.20-uTime*.55+vT.y)).a-.48; p.x+=w*1.5*clamp(p.y+.5,0.,1.5); float d=length(vec2(p.x*(1.25+max(p.y,0.)*1.35),p.y*(p.y>0.?.62:1.25))); a=smoothstep(.62,.10,d); float core=smoothstep(.34,.05,length(vec2(p.x*1.3,(p.y+.12)*1.2))); c=mix(c,vec3(1.6),core*.75); a=a*1.1+pow(max(1.-r,0.),2.)*.35; }
  else if(ty==2){ if(r>1.) discard; a=smoothstep(.10,.0,abs(r-.86))*(.5+texture2D(uBrushT,vec2(atan(q.x,q.y)*.32+vT.y,.3)).r); }
  else if(ty==3){ vec2 p=abs(q); a=max(0.,1.-p.x*14.*(.2+p.y))*max(0.,1.-p.y)+max(0.,1.-p.y*14.*(.2+p.x))*max(0.,1.-p.x)+pow(max(1.-r,0.),3.); }
  else { if(r>1.) discard; float an=atan(q.x,q.y)/6.2831853; float s=texture2D(uNoiseT,vec2(an*2.+vT.y,r*.35-uTime*.35)).a; a=smoothstep(1.,.15,r+(s-.5)*.9)*.9; }
  gl_FragColor=vec4(c*a*vC.a*(1.-fogAmt(vW)*.75),0.); }`;

const SEG = G_COMMON + /* glsl */`
varying vec2 q; varying vec4 vC; varying vec3 vW; varying vec2 vK;
void main(){ float k=mix(vK.x,vK.y,q.y*.5+.5); if(k>=1.||k<0.) discard; float w=1.-abs(q.x); float a; vec3 c=vC.rgb;
  if(vC.a<.5){ a=pow(w,1.5)*(1.-k)*(1.-k); gl_FragColor=vec4(c*a*(1.-fogAmt(vW)*.7),0.); }
  else if(vC.a<1.5){ float b=texture2D(uBrushT,vec2(vW.x*.05+vW.z*.05+vW.y*.03,q.x*.35+.5)).r; a=smoothstep(k*1.1,k*1.1+.25,w*(.4+b)); gl_FragColor=vec4(fogged(c,vW)*a,a); }
  else { a=smoothstep(.0,.35,w)*(1.-k); gl_FragColor=vec4(mix(c,vec3(3.),smoothstep(.45,.9,w))*a,0.); } }`;

const pm = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide };

const GLY = '0123456789,!치명충파막음회피얻을각성뢰'; // 숫자 글꼴판
const WORDS = { crit: '치명!', ram: '충파!', block: '막음', wake: '각성!' };

export class Fx {
  constructor(scene, q = 2) {
    const m = q >= 2 ? 1 : q === 1 ? 0.65 : 0.4; this.mul = m; const geo = quad(); const A = [['aP', 4], ['aV', 4], ['aS', 4], ['aK', 4], ['aA', 3], ['aB', 3]];
    this.pf = new Ring(Math.floor(2600 * m), A, new THREE.ShaderMaterial({ uniforms: { ...shared(), uNow: NOW }, vertexShader: PVERT, fragmentShader: PUFF, side: THREE.DoubleSide }), geo);
    this.gl = new Ring(Math.floor(2600 * m), A, new THREE.ShaderMaterial({ uniforms: { ...shared(), uNow: NOW }, defines: { STREAK: 1 }, vertexShader: PVERT, fragmentShader: GLOW, ...pm }), geo);
    this.sg = new Ring(Math.floor(3600 * m), [['aP', 4], ['aV', 4], ['aS', 4], ['aA', 4]], new THREE.ShaderMaterial({ uniforms: { ...shared(), uNow: NOW }, fragmentShader: SEG, ...pm, vertexShader: /* glsl */`
      attribute vec4 aP,aV,aS,aA; uniform float uNow; uniform vec3 uCam; varying vec2 q; varying vec4 vC; varying vec3 vW; varying vec2 vK;
      void main(){ vK=vec2((uNow-aP.w)/aS.x,(uNow-aV.w)/aS.x); if(vK.y>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; } q=position.xy; vC=aA; vec3 d=aV.xyz-aP.xyz; vec3 p=mix(aP.xyz,aV.xyz,q.y*.5+.5); vec3 s=normalize(cross(d+vec3(0.,1e-4,0.),p-uCam)); float w=mix(aS.y,aS.z,clamp(q.y>0.?vK.y:vK.x,0.,1.)); p+=s*q.x*w; p+=normalize(d+1e-4)*q.y*w*.15; vW=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }` }), geo);
    this.sp = new Ring(900, [['aP', 4], ['aA', 4], ['aS', 2]], new THREE.ShaderMaterial({ uniforms: shared(), fragmentShader: SPR, ...pm, vertexShader: /* glsl */`
      attribute vec4 aP,aA; attribute vec2 aS; varying vec2 q; varying vec4 vC; varying vec3 vW; varying vec2 vT;
      void main(){ q=position.xy; vC=aA; vT=aS; vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vec3 w=aP.xyz+(R*q.x+Up*q.y)*aP.w; vW=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); gl_Position.z-=.0004*gl_Position.w; }` }), geo);
    this._numbers(geo); this.t = 0; this.spn = 0; this.hot = 0; // 번쩍임이 몰리면 서로 눅인다
    this.pf.mesh.renderOrder = 3; this.sg.mesh.renderOrder = 20; this.gl.mesh.renderOrder = 21; this.sp.mesh.renderOrder = 22; this.nm.mesh.renderOrder = 30;
    scene.add(this.pf.mesh, this.gl.mesh, this.sg.mesh, this.sp.mesh, this.nm.mesh);
  }
  _numbers(geo) {
    const S = 96, n = GLY.length, W = 1024, cols = Math.floor(W / S), H = Math.ceil(n / cols) * S; const cv = document.createElement('canvas'); cv.width = W; cv.height = Math.max(256, H); const x = cv.getContext('2d'); const tex = new THREE.CanvasTexture(cv); tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; this.gw = new Array(n).fill(0.5);
    const draw = () => { x.clearRect(0, 0, cv.width, cv.height); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `${S * 0.98}px dokdo, sans-serif`; x.lineJoin = 'round'; for (let i = 0; i < n; i++) { const cx = (i % cols + 0.5) * S, cy = (Math.floor(i / cols) + 0.5) * S; this.gw[i] = x.measureText(GLY[i]).width / S; x.lineWidth = S * 0.13; x.strokeStyle = '#f00'; x.strokeText(GLY[i], cx, cy); x.fillStyle = '#ff0'; x.fillText(GLY[i], cx, cy); } tex.needsUpdate = true; };
    draw(); if (document.fonts) document.fonts.load(`64px dokdo`, GLY).then(draw).catch(() => {});
    this.nm = new Ring(420, [['aP', 4], ['aS', 4], ['aA', 4]], new THREE.ShaderMaterial({ uniforms: { uNow: NOW, t: { value: tex }, uInkCol: U.uInkCol }, ...pm, depthTest: false,
      vertexShader: /* glsl */`attribute vec4 aP,aS,aA; uniform float uNow; varying vec2 vu; varying vec4 vC; varying float vk; void main(){ float k=(uNow-aP.w)/aA.w; if(k<0.||k>=1.){ gl_Position=vec4(2.,2.,2.,1.); return; } vk=k; float gi=aS.z; vec2 g=vec2(mod(gi,${cols}.),floor(gi/${cols}.)); vu=(g+vec2(position.x*.5+.5,.5-position.y*.5))*vec2(${(S / W).toFixed(6)},${(S / Math.max(256, H)).toFixed(6)}); vu.y=1.-vu.y;
        vec4 v=viewMatrix*vec4(aP.xyz,1.); float pop=k<.14?mix(.2,1.35,k/.14):mix(1.35,1.,min(1.,(k-.14)/.12)); float sz=aS.y*pop*(1.-smoothstep(.75,1.,k)*.35); float dz=clamp(-v.z*.021,.5,3.2); v.xy+=vec2(aS.x*sz+position.x*sz*.62,position.y*sz*.62+k*(2.4-k)*1.7+aS.w)*dz; vC=vec4(aA.rgb,1.); gl_Position=projectionMatrix*v; }`,
      fragmentShader: /* glsl */`uniform sampler2D t; uniform vec3 uInkCol; varying vec2 vu; varying vec4 vC; varying float vk; void main(){ vec4 c=texture2D(t,vu); float a=c.a*(1.-smoothstep(.72,1.,vk)); if(a<.01) discard; vec3 o=mix(uInkCol*.5,vC.rgb,c.g); gl_FragColor=vec4(o*a,a); }` }), geo);
  }
  num(x, y, z, v, style = 0) {
    const s = typeof v === 'string' ? WORDS[v] || v : String(Math.max(1, Math.round(v))); const C = [[2.2, 2.0, 1.55], [3.0, 1.35, 0.25], [2.4, 0.35, 0.22], [0.75, 2.2, 1.1], [1.0, 2.0, 2.8], [2.8, 2.0, 0.5]][style] || [2, 2, 2]; const size = [0.95, 1.5, 1.25, 1.05, 1.0, 1.7][style] || 1; let w = 0; const ids = []; for (const ch of s) { const i = GLY.indexOf(ch); if (i < 0) continue; const gw = this.gw[i] * 1.12; ids.push([i, w + gw / 2]); w += gw; }
    const jx = rnd(-0.6, 0.6), jy = rnd(0, 0.5); for (const [i, o] of ids) { const k = this.nm.next(), a = this.nm.at; a.aP.setXYZW(k, x + jx, y + jy, z, this.t); a.aS.setXYZW(k, (o - w / 2) * 1.24, size, i, 0); a.aA.setXYZW(k, C[0], C[1], C[2], style === 1 || style === 5 ? 1.05 : 0.8); }
  }
  // type 0 연기 1 불꽃 2 물보라 3 먹
  puff(type, x, y, z, vx, vy, vz, life, s0, s1, ca, cb, drag = 1.5, grav = 0, vr = 0) { const k = this.pf.next(), a = this.pf.at; a.aP.setXYZW(k, x, y, z, this.t); a.aV.setXYZW(k, vx, vy, vz, life); a.aS.setXYZW(k, s0, s1, rnd(TAU), vr || rnd(-0.8, 0.8)); a.aK.setXYZW(k, type, drag, grav, rnd()); a.aA.setXYZ(k, ca[0], ca[1], ca[2]); a.aB.setXYZ(k, cb[0], cb[1], cb[2]); }
  // type 0 불티(속도 방향) 1 번쩍 2 고리 3 별섬광 4 불꽃혀
  glow(type, x, y, z, vx, vy, vz, life, s0, s1, ca, cb = ca, drag = 0.8, grav = 0) { if (type === 1 || type === 3) { const q = 1 / (1 + Math.max(0, this.hot - 5) * 0.14); this.hot += s1 * 0.12; s0 *= 0.6 + 0.4 * q; s1 *= 0.6 + 0.4 * q; if (q < 1) ca = [ca[0] * q, ca[1] * q, ca[2] * q]; } const k = this.gl.next(), a = this.gl.at; a.aP.setXYZW(k, x, y, z, this.t); a.aV.setXYZW(k, vx, vy, vz, life); a.aS.setXYZW(k, s0, s1, rnd(TAU), 0); a.aK.setXYZW(k, type, drag, grav, rnd()); a.aA.setXYZ(k, ca[0], ca[1], ca[2]); a.aB.setXYZ(k, cb[0], cb[1], cb[2]); }
  // kind 0 빛 1 붓(흰 연기) 2 번개
  seg(ax, ay, az, ta, bx, by, bz, tb, life, w0, w1, r, g, b, kind = 0) { const k = this.sg.next(), a = this.sg.at; a.aP.setXYZW(k, ax, ay, az, ta); a.aV.setXYZW(k, bx, by, bz, tb); a.aS.setXYZW(k, life, w0, w1, 0); a.aA.setXYZW(k, r, g, b, kind); }
  // 이번 프레임에만 보이는 빛. type 0 부드러운 빛 1 혼불 2 고리 3 십자섬광 4 소용돌이
  sprite(type, x, y, z, s, r, g, b, k = 1, seed = 0) { if (this.spn >= this.sp.max) return; const i = this.spn++, a = this.sp.at; a.aP.setXYZW(i, x, y, z, s); a.aA.setXYZW(i, r, g, b, k); a.aS.setXY(i, type, seed); }
  update(dt) { this.t += dt; NOW.value = this.t; this.hot *= Math.exp(-dt * 7); }
  flush() {
    this.pf.flush(); this.gl.flush(); this.sg.flush(); this.nm.flush(); const s = this.sp; s.mesh.geometry.instanceCount = this.spn; s.mesh.visible = this.spn > 0;
    if (this.spn) for (const n in s.at) { const a = s.at[n]; a.clearUpdateRanges(); a.addUpdateRange(0, this.spn * a.itemSize); a.needsUpdate = true; } this.spn = 0;
  }
  n(k) { const v = k * this.mul; return Math.floor(v) + (rnd() < v % 1 ? 1 : 0); }

  // ---------------- 조합 이펙트
  explode(x, y, z, s = 1, hue = [1.0, 0.42, 0.08], smoke = [0.16, 0.13, 0.13]) {
    this.glow(1, x, y, z, 0, 0, 0, 0.22, s * 7, s * 10, [hue[0] * 2.4, hue[1] * 2.4, hue[2] * 2.4]); this.glow(3, x, y, z, 0, 0, 0, 0.16, s * 5, s * 8, [3, 2.6, 2]); this.glow(2, x, y, z, 0, 0, 0, 0.42, s * 1.5, s * 8.5, [hue[0] * 1.3, hue[1] * 1.3, hue[2] * 1.3]);
    for (let i = this.n(11 * Math.min(2, 0.6 + s * 0.5)); i > 0; i--) { const a = rnd(TAU), u = rnd(-0.15, 1), v = rnd(4, 15) * s ** 0.5; const c = Math.sqrt(1 - u * u); this.puff(1, x + Math.cos(a) * c * s * 0.7, y + u * s * 0.7, z + Math.sin(a) * c * s * 0.7, Math.cos(a) * c * v, u * v + 2, Math.sin(a) * c * v, rnd(0.45, 0.95) * (0.7 + s * 0.3), s * 0.9, s * rnd(2.0, 3.2), hue, smoke, 3.2, -2); }
    for (let i = this.n(14 * Math.min(2.2, s)); i > 0; i--) { const a = rnd(TAU), v = rnd(10, 34) * s ** 0.35; this.glow(0, x, y, z, Math.cos(a) * v, rnd(4, 24), Math.sin(a) * v, rnd(0.4, 1.0), 0.16 * s ** 0.4, 0.05, [hue[0] * 3, hue[1] * 3.4, hue[2] * 3], hue, 1.0, 22); }
  }
  splash(x, z, y = 0, s = 1, col = [0.95, 0.98, 1], sh = [0.45, 0.68, 0.78]) {
    for (let i = this.n(7 * Math.min(2.4, s + 0.3)); i > 0; i--) { const a = rnd(TAU), r = rnd(0.2, 1) * s; this.puff(2, x + Math.cos(a) * r, y, z + Math.sin(a) * r, Math.cos(a) * 2.2 * s, rnd(6, 13) * s ** 0.5, Math.sin(a) * 2.2 * s, rnd(0.55, 1.0), 0.5 * s, rnd(1.2, 2.0) * s, col, sh, 0.6, 22); }
    for (let i = this.n(6 * s); i > 0; i--) { const a = rnd(TAU), v = rnd(3, 9) * s ** 0.5; this.puff(2, x, y, z, Math.cos(a) * v, rnd(7, 15) * s ** 0.4, Math.sin(a) * v, rnd(0.6, 1.1), 0.24, 0.32, col, sh, 0.2, 26); }
  }
  bolt(ax, ay, az, bx, by, bz, col = [0.7, 0.9, 1.6], w = 0.7, jag = 5, life = 0.26) {
    const n = 11; let px = ax, py = ay, pz = az; for (let i = 1; i <= n; i++) { const t = i / n, j = i === n ? 0 : jag * (1 - t * 0.6); const x = ax + (bx - ax) * t + rnd(-j, j), y = ay + (by - ay) * t + rnd(-j, j) * 0.4, z = az + (bz - az) * t + rnd(-j, j); this.seg(px, py, pz, this.t, x, y, z, this.t, life * rnd(0.7, 1.2), w, w * 0.3, ...col, 2); if (rnd() < 0.3 && i < n) { let qx = x, qy = y, qz = z; for (let k = 0; k < 3; k++) { const rx = qx + rnd(-jag, jag) * 1.2, ry = qy - rnd(1, 5), rz = qz + rnd(-jag, jag) * 1.2; this.seg(qx, qy, qz, this.t, rx, ry, rz, this.t, life * 0.7, w * 0.45, 0.05, ...col, 2); qx = rx; qy = ry; qz = rz; } } px = x; py = y; pz = z; }
    this.glow(1, bx, by, bz, 0, 0, 0, 0.3, 6 * w + 3, 9 * w + 3, [col[0] * 2, col[1] * 2, col[2] * 2]);
  }
  muzzle(x, y, z, dx, dz, s = 1, hue = [1, 0.5, 0.12]) {
    this.glow(1, x, y, z, 0, 0, 0, 0.13, 3.4 * s, 4.6 * s, [hue[0] * 3, hue[1] * 3, hue[2] * 3]); this.glow(3, x + dx, y, z + dz, 0, 0, 0, 0.09, 2.6 * s, 3.4 * s, [3, 2.4, 1.6]);
    for (let i = this.n(3); i > 0; i--) { const v = rnd(8, 24); this.puff(1, x, y, z, dx * v + rnd(-2, 2), rnd(-0.5, 2), dz * v + rnd(-2, 2), rnd(0.25, 0.5), 0.35 * s, 1.0 * s, hue, [0.62, 0.60, 0.58], 5, -1); }
    for (let i = this.n(4); i > 0; i--) { const v = rnd(5, 17); this.puff(0, x, y, z, dx * v + rnd(-2, 2), rnd(0, 2.6), dz * v + rnd(-2, 2), rnd(0.8, 1.7), 0.5 * s, rnd(1.5, 2.5) * s, [0.92, 0.90, 0.86], [0.46, 0.47, 0.52], 3.4, -1.0); }
    for (let i = this.n(3); i > 0; i--) { const v = rnd(18, 40); this.glow(0, x, y, z, dx * v + rnd(-6, 6), rnd(0, 7), dz * v + rnd(-6, 6), rnd(0.15, 0.4), 0.10, 0.03, [3, 1.8, 0.6], hue, 2, 14); }
  }
}
