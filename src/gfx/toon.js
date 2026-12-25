// 채색 재질: 석채 명암 + 무늬(판재, 귀갑, 비늘, 단청, 기와…) + 먹선 외곽
import * as THREE from '../../vendor/three.module.min.js';
import { U, G_COMMON, G_SHADOW } from './shared.js';
import { LAYER } from './engine.js';

const KEYS = ['uTime', 'uCam', 'uKeyDir', 'uKeyCol', 'uAmbUp', 'uAmbDn', 'uRimCol', 'uInkCol', 'uFogCol', 'uFogP', 'uSkyTop', 'uSkyMid', 'uSkyHor', 'uGlowDir', 'uGlowCol', 'uLP', 'uLC', 'uFlash', 'uNoiseT', 'uBrushT', 'uShadowT', 'uShadowM', 'uShadowOn', 'uPx', 'uWind', 'uClipY', 'uNear'];
const shared = () => { const o = {}; for (const k of KEYS) o[k] = U[k]; return o; };

const VERT = /* glsl */`
attribute vec3 aCol; attribute vec4 aMat; attribute vec3 aSm;
uniform float uTime; uniform vec3 uCam;
uniform vec4 uFx; uniform vec4 uTint; uniform vec3 uPx; uniform vec4 uWind; uniform float uSway;
varying vec3 vN,vW,vL,vC; varying vec2 vUv; varying vec4 vM,vFx,vTn;
#ifdef USE_INSTANCING
attribute vec4 iFx, iTint;
#endif
#ifdef SPINE
uniform sampler2D uSpine; uniform vec2 uSpN;
mat4 spineAt(float t){ float f=clamp(t,0.,1.)*(uSpN.x-1.); float i=floor(f); float k=f-i; float u0=(i+.5)/uSpN.x, u1=(min(i+1.,uSpN.x-1.)+.5)/uSpN.x;
  vec4 a=mix(texture2D(uSpine,vec2(u0,.125)),texture2D(uSpine,vec2(u1,.125)),k), b=mix(texture2D(uSpine,vec2(u0,.375)),texture2D(uSpine,vec2(u1,.375)),k), c=mix(texture2D(uSpine,vec2(u0,.625)),texture2D(uSpine,vec2(u1,.625)),k), d=mix(texture2D(uSpine,vec2(u0,.875)),texture2D(uSpine,vec2(u1,.875)),k);
  return mat4(vec4(normalize(a.xyz),0.)*a.w,vec4(normalize(b.xyz),0.)*a.w,vec4(normalize(c.xyz),0.),vec4(d.xyz,1.)); }
#endif
void main(){
  vec3 p=position, n=normal, sm=aSm; vM=aMat; vC=aCol; vUv=uv; vL=position;
  #ifdef USE_INSTANCING
  vFx=iFx; vTn=iTint;
  #else
  vFx=uFx; vTn=uTint;
  #endif
  if(aMat.z>0.){ float ph=uTime*5.2+vFx.z*37.; float w=sin(ph+p.z*1.15+p.y*.55)*.7+sin(ph*1.7+p.z*2.3-p.y*.9)*.3; p.x+=w*aMat.z*uSway; p.y+=cos(ph*.8+p.z*.9)*aMat.z*.22*uSway; n=normalize(n+vec3(0.,0.,-1.)*cos(ph+p.z*1.15+p.y*.55)*min(aMat.z,.5)*.8*sign(n.x)); }
  #ifdef SPINE
  // p.z = 몸통을 따른 위치(0..1)
  vL.z*=uSpN.y;
  mat4 sp=spineAt(p.z); vec4 w=sp*vec4(p.x,p.y,0.,1.); vec3 wn=normalize(mat3(sp)*n); vec3 ws=normalize(mat3(sp)*sm);
  #else
    #ifdef USE_INSTANCING
    mat4 m=modelMatrix*instanceMatrix;
    #else
    mat4 m=modelMatrix;
    #endif
    vec4 w=m*vec4(p,1.); vec3 wn=normalize(mat3(m)*n); vec3 ws=normalize(mat3(m)*sm);
  #endif
  #ifdef OUTLINE
    float d=distance(uCam,w.xyz); float jit=.72+.56*fract(sin(dot(floor(position*1.7),vec3(12.9,78.2,37.7)))*43758.5);
    float th=clamp(d*uPx.x,uPx.y*.5,uPx.z)*jit*step(vM.x,.75);
    w.xyz+=ws*th; w.xyz+=normalize(w.xyz-uCam)*th*.6;
  #endif
  vW=w.xyz; vN=wn; gl_Position=projectionMatrix*viewMatrix*w;
}`;

const PATTERN = /* glsl */`
float ln(float x, float w){ float f=abs(fract(x-.5)-.5); float a=fwidth(x)*1.0+1e-5; return (1.-smoothstep(w,w+a*1.4,f))*(1.-smoothstep(.22,.6,a)); }
vec3 gold=vec3(.80,.52,.13);
vec4 hexG(vec2 p){ vec2 r=vec2(1.,1.7320508), h=r*.5; vec2 a=mod(p,r)-h, b=mod(p-h,r)-h; vec2 g=dot(a,a)<dot(b,b)?a:b; vec2 id=p-g; g=abs(g); return vec4(max(dot(g,normalize(r)),g.x),id,0.); }
vec3 pattern(vec3 c, float id, vec2 uv, vec3 L, vec3 N, inout float ink, inout float sp){
  int k=int(id+.5); float seed;
  if(k==1){ float v=uv.y/.52; float pl=floor(v); float u=uv.x*.30+h11(pl*7.1)*5.; float jt=ln(u,.012); seed=h11(pl*3.7+floor(u)*11.3);
    float gr=texture2D(uBrushT,vec2(uv.x*.09+seed*3.,v*.13+seed)).r; c*=.80+.36*seed; c*=.82+.36*gr; ink=max(ink,max(ln(v,.045),jt*.8)); }
  else if(k==2){ vec4 h=hexG(uv*.72); float e=h.x*2.; float s=h21(h.yz+3.1); c*=.78+.42*s; float bev=smoothstep(.55,.95,e); c*=mix(1.12,.72,bev); float a=fwidth(e)+.001; float fd=1.-smoothstep(.15,.5,a);
    ink=max(ink,smoothstep(.945-a,.945+a,e)*fd); float g=smoothstep(.80-a,.80,e)*smoothstep(.885+a,.885,e); c=mix(c,gold*1.25,g*fd*.85); float g2=smoothstep(.36-a,.36,e)*smoothstep(.42+a,.42,e); c=mix(c,gold,g2*fd*.55); }
  else if(k==3){ vec2 q=uv*vec2(1.,1.); float row=floor(q.x); vec2 f=vec2(fract(q.x),fract(q.y+mod(row,2.)*.5)-.5); float d=length(vec2(f.x*.95,f.y*1.12)); float a=fwidth(d)+.001; float fd=1.-smoothstep(.12,.45,a);
    float sh=smoothstep(.0,.8,f.x); c*=mix(1.,mix(1.22,.70,sh),fd); ink=max(ink,smoothstep(.60-a,.60+a,d)*fd*.85); c=mix(c,c*1.9+.02,smoothstep(.16,.0,abs(d-.50))*fd*.35); }
  else if(k==4){ float g=texture2D(uBrushT,uv*.16).r; c*=.84+.32*g; float s=texture2D(uBrushT,uv*.07+.3).g; c*=.88+.24*s; }
  else if(k==5){ float g=texture2D(uBrushT,L.xz*.12+L.y*.09).g; c*=.80+.42*g; sp=max(sp,.5); vec2 q=uv*vec2(1.,1.)/.62; ink=max(ink,max(ln(q.x*.5,.018),ln(q.y,.022))*.8); vec2 r=fract(q*vec2(1.,1.))-.5; float d=length(r); c=mix(c,c*1.5,smoothstep(.10,.06,d)*.7); }
  else if(k==6){ float u=uv.x/.9, v=fract(uv.y/.62); float cell=floor(u); float f=fract(u)-.5; int m=int(mod(cell,4.)); vec3 a=m==0?vec3(.55,.05,.03):m==1?vec3(.03,.20,.38):m==2?vec3(.62,.36,.06):vec3(.05,.30,.18);
    vec3 b=m==0?vec3(.8,.62,.35):m==1?vec3(.7,.78,.70):m==2?vec3(.50,.06,.04):vec3(.85,.80,.55); float r=length(vec2(f*1.1,(v-.5)*.9)); c=a; float aa=fwidth(r)+.001; c=mix(c,b,smoothstep(.36+aa,.36,r)); c=mix(c,a*.8,smoothstep(.26+aa,.26,r)); c=mix(c,gold*1.3,smoothstep(.13+aa,.13,r));
    ink=max(ink,max(ln(u,.03),smoothstep(.025+aa,.025,abs(r-.36))*.8)); c=mix(c,vec3(.86,.80,.62),smoothstep(.08,.05,min(v,1.-v))); }
  else if(k==7){ float u=uv.x/.42; float f=abs(fract(u)-.5)*2.; c*=mix(1.35,.55,smoothstep(.1,.9,f)); float w=uv.y/.55+(1.-f)*.28; ink=max(ink,max(ln(u+.5,.05)*.7,ln(w,.05))); c*=.88+.24*h21(vec2(floor(u+.5),floor(w))); }
  else if(k==8){ float w=texture2D(uBrushT,vec2(L.x*.05+L.z*.04,L.y*.13)).r; float g=texture2D(uBrushT,L.xz*.05+L.y*.03).g; c*=.66+.62*w; c*=.86+.3*g; float st=L.y*.55+(g-.5)*2.6+(w-.5)*.8; ink=max(ink,ln(st,.05)*smoothstep(.35,.6,w)*.75);
    float ms=smoothstep(.45,.75,N.y+(g-.5)*.7); c=mix(c,vec3(.10,.26,.15)*(.7+.6*w),ms*.85); }
  else if(k==9){ vec2 q=L.xz*.55; float a=atan(q.y,q.x); float w=texture2D(uBrushT,vec2(L.x*.20+L.z*.13,L.y*.32)).r; float g=texture2D(uBrushT,L.xz*.16+L.y*.1).g; c*=.60+.75*w; c=mix(c,c*1.7+vec3(.01,.03,.0),smoothstep(.2,.9,N.y)*.6); ink=max(ink,smoothstep(.60,.72,g+(w-.5)*.8)*.45*(1.-smoothstep(.3,1.,N.y))); }
  else if(k==10){ float g=texture2D(uBrushT,L.zy*.13+L.x*.05).g; c*=.78+.40*g; ink=max(ink,smoothstep(.72,.80,g)*.35); }
  else if(k==11){ c*=.7+.6*step(.5,fract(uv.y*3.+uv.x*2.)); }
  else if(k==12){ float g=texture2D(uBrushT,uv*.10).r; float s=texture2D(uBrushT,uv*.045+.3).g; c*=.80+.30*g; c*=.84+.32*s; float b=ln(uv.y/1.15,.035); ink=max(ink,b*.75); c*=1.-.16*smoothstep(.25,.0,abs(fract(uv.y/1.15-.5)-.5)); }
  else if(k==13){ float b=ln(uv.x,.07); ink=max(ink,b*.7); c*=.85+.3*texture2D(uBrushT,uv*.2).g; }
  return c;
}
`;

const FRAG = G_COMMON + G_SHADOW + PATTERN + /* glsl */`
varying vec3 vN,vW,vL,vC; varying vec2 vUv; varying vec4 vM,vFx,vTn; uniform float uClipY; uniform vec3 uGhost; uniform vec2 uNear;
#ifdef MAP
uniform sampler2D uMap;
#endif
void main(){
  if(vW.y<uClipY) discard;
  // 카메라를 가리는 것은 점점이 비운다
  if(uNear.y>0.){ float nz=distance(vW,uCam); if(nz<uNear.y){ vec2 a=floor(gl_FragCoord.xy), h=floor(a*.5); float th=fract(h.x*.5+h.y*h.y*.75)*.25+fract(a.x*.5+a.y*a.y*.75)+.03; if(th>smoothstep(uNear.x,uNear.y,nz)) discard; } }
  // 두 동강: 톱니 모양 단면
  if(vFx.w!=0.){ float j=(texture2D(uNoiseT,vL.xy*.11).a-.5)*3.4+sin(vL.y*5.)*.25; if((vL.z+j)*vFx.w<0.) discard; }
  float gone=vFx.y; vec4 nt=texture2D(uNoiseT,vL.xy*.10+vL.zz*.07);
  float em=vM.x; vec3 ember=vec3(0.);
  if(gone>0.){ float k=nt.a*.75+nt.b*.25-gone*1.05; if(k<0.) discard; ember=uGhost*smoothstep(.10,.0,k)*3.; }
  #ifdef OUTLINE
    vec3 ic=uInkCol; float f=fogAmt(vW); gl_FragColor=vec4(mix(ic+ember,fogColor(normalize(vW-uCam)),f),1.);
  #else
  vec3 N=normalize(vN)*(gl_FrontFacing?1.:-1.); vec3 V=normalize(uCam-vW); float ink=0., sp=vM.y; vec3 base=pattern(vC,vM.w,vUv,vL,N,ink,sp); 
  #ifdef MAP
  { vec2 q=vUv; if(!gl_FrontFacing) q.x=1.-q.x; vec4 tx=texture2D(uMap,q); base*=tx.rgb*(gl_FrontFacing?1.:1.9); }
  #endif
  base*=vTn.rgb; if(!gl_FrontFacing) base*=.45;
  vec3 ap=abs(N); vec2 tu=ap.y>.6?vL.xz:(ap.x>ap.z?vL.zy:vL.xy); float br=texture2D(uBrushT,tu*.15+vFx.z).r-.5, wash=texture2D(uBrushT,tu*.06+.21).g-.5;
  base*=1.+wash*.30; float sh=shadowAt(vW,N);
  float nd=dot(N,uKeyDir)+br*.22; float l1=smoothstep(.00,.075,nd)*sh, l2=smoothstep(.52,.62,nd)*sh;
  vec3 c=base*mix(uAmbDn,uAmbUp,N.y*.5+.5); c+=base*uKeyCol*(l1*.72+l2*.28);
  vec3 H=normalize(uKeyDir+V); float s=pow(max(dot(N,H),0.),mix(10.,46.,sp)); c+=sp*uKeyCol*smoothstep(.30,.48,s+br*.22)*.50*sh*(.35+base);
  float rim=pow(1.-max(dot(N,V),0.),2.6); c+=uRimCol*smoothstep(.34,.60,rim+br*.22)*(.20+.80*max(N.y*.6+.4,0.))*(.30+.9*base);
  for(int i=0;i<NL;i++){ vec3 L=uLP[i].xyz-vW; float d=length(L); float a=max(0.,1.-d/uLP[i].w); if(a>0.){ a*=a; float nl=max(dot(N,L/d)*.7+.3,0.); c+=base*uLC[i]*a*(nl*.55+smoothstep(.45,.55,nl+br*.2)*.65); } }
  c=mix(c,uInkCol,clamp(ink,0.,1.)*.86);
  c=mix(c,vC*vTn.rgb*(1.+em*vTn.a*2.6),step(.05,em)*clamp(em*1.6,0.,1.));
  c+=uFlash*vec3(.5,.55,.75)*base*(.4+.6*max(N.y,0.));
  c=mix(c,vec3(2.6,2.3,1.9),clamp(vFx.x,0.,1.)*.88); c+=ember;
  // 물에 젖는 아랫선
  c*=mix(.62,1.,smoothstep(-.4,1.1,vW.y+br*.5));
  gl_FragColor=vec4(fogged(c,vW),1.);
  #endif
}`;

const cache = new Map();
function material(kind, defs, extra) {
  const key = kind + JSON.stringify(defs); const uniq = extra && Object.keys(extra).length;
  if (!uniq && cache.has(key)) return cache.get(key);
  const D = { ...defs }; if (kind === 'outline') D.OUTLINE = 1;
  const m = new THREE.ShaderMaterial({
    defines: D, uniforms: { ...shared(), uFx: { value: new THREE.Vector4(0, 0, 0, 0) }, uTint: { value: new THREE.Vector4(1, 1, 1, 1) }, uSway: { value: 1 }, uGhost: { value: new THREE.Vector3(0.3, 1.4, 0.9) }, ...(extra || {}) },
    vertexShader: VERT,
    fragmentShader: kind === 'depth' ? 'varying vec3 vL; varying vec4 vFx; uniform sampler2D uNoiseT; void main(){ if(vFx.y>.0&&texture2D(uNoiseT,vL.xy*.10+vL.zz*.07).a*.75<vFx.y*1.05) discard; if(vFx.w!=0.&&vL.z*vFx.w<0.) discard; gl_FragColor=vec4(1.); }' : FRAG,
    side: kind === 'outline' ? THREE.BackSide : THREE.DoubleSide,
  });
  if (kind === 'depth') { m.colorWrite = false; m.side = THREE.DoubleSide; m.polygonOffset = true; m.polygonOffsetFactor = 1.5; m.polygonOffsetUnits = 2; }
  if (!uniq) cache.set(key, m); return m;
}

// 단일 메시: 본체 + 외곽선 + 그림자. 개체마다 고유 유니폼을 쓴다.
export function toonMesh(geo, { outline = true, shadow = true, reflect = true, defs = {}, extra = {} } = {}) {
  const u = { uFx: { value: new THREE.Vector4(0, 0, Math.random(), 0) }, uTint: { value: new THREE.Vector4(1, 1, 1, 1) }, uSway: { value: 1 }, ...extra };
  const mk = (kind) => { const m = material(kind, defs, u); return new THREE.Mesh(geo, m); };
  const a = mk('main'); if (reflect) a.layers.enable(LAYER.REFLECT);
  if (outline) { const o = mk('outline'); o.layers.set(LAYER.OUTLINE); a.add(o); }
  if (shadow) { const s = mk('depth'); s.layers.set(LAYER.SHADOW); a.add(s); }
  a.u = u; a.traverse((x) => { x.frustumCulled = !defs.SPINE; });
  return a;
}

// 인스턴스 묶음
export class ToonInst {
  constructor(geo, max, { outline = true, shadow = true, reflect = true } = {}) {
    this.max = max; this.n = 0;
    const g = geo.clone(); this.fx = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); this.tn = new THREE.InstancedBufferAttribute(new Float32Array(max * 4).fill(1), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iFx', this.fx); g.setAttribute('iTint', this.tn);
    const main = new THREE.InstancedMesh(g, material('main', {}), max); main.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (reflect) main.layers.enable(LAYER.REFLECT);
    this.meshes = [main]; this.group = new THREE.Group(); this.group.add(main);
    const add = (kind, layer) => { const m = new THREE.InstancedMesh(g, material(kind, {}), 1); m.instanceMatrix = main.instanceMatrix; m.layers.set(layer); this.meshes.push(m); this.group.add(m); };
    if (outline) add('outline', LAYER.OUTLINE); if (shadow) add('depth', LAYER.SHADOW);
    for (const m of this.meshes) { m.frustumCulled = false; m.count = 0; m.matrixAutoUpdate = false; }
    this.mat = main.instanceMatrix;
  }
  begin() { this.n = 0; }
  add(m, flash = 0, gone = 0, seed = 0, clip = 0, r = 1, g = 1, b = 1, e = 1) {
    if (this.n >= this.max) return; const i = this.n++; m.toArray(this.mat.array, i * 16);
    const f = this.fx.array, t = this.tn.array, k = i * 4; f[k] = flash; f[k + 1] = gone; f[k + 2] = seed; f[k + 3] = clip; t[k] = r; t[k + 1] = g; t[k + 2] = b; t[k + 3] = e;
  }
  end() {
    for (const m of this.meshes) { m.count = this.n; m.visible = this.n > 0; }
    if (!this.n) return;
    for (const [a, s] of [[this.mat, 16], [this.fx, 4], [this.tn, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * s); a.needsUpdate = true; }
  }
}
