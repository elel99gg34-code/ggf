// 절차적 텍스처: 물결 노이즈, 붓결, 산수화 파노라마를 GPU로 한 번 그려 둔다.
import * as THREE from '../../vendor/three.module.min.js';
import { Pass, U } from './shared.js';

const TILE = /* glsl */`
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float tn(vec2 p, vec2 per){ vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  #define HT(o) h21(mod(i+o,per)+.37)
  return mix(mix(HT(vec2(0,0)),HT(vec2(1,0)),f.x),mix(HT(vec2(0,1)),HT(vec2(1,1)),f.x),f.y); }
float tfbm(vec2 p, vec2 per){ float a=.5,s=0.; for(int i=0;i<6;i++){ s+=a*tn(p,per); p*=2.; per*=2.; a*=.5; } return s; }
vec2 tvor(vec2 p, vec2 per, float j){ vec2 i=floor(p), f=fract(p); float a=9.,b=9.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 o=.5+(h22(mod(i+g,per)+.71)-.5)*j; vec2 r=g+o-f; float d=dot(r,r);
    if(d<a){b=a;a=d;}else if(d<b)b=d; } return sqrt(vec2(a,b)); }
`;

function bake(renderer, w, h, frag, uniforms = {}, opt = {}) {
  const rt = new THREE.WebGLRenderTarget(w, h, {
    type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false,
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping, wrapT: opt.clampT ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping,
  });
  rt.texture.anisotropy = opt.aniso || 4;
  const p = new Pass(frag, uniforms);
  p.render(renderer, rt); renderer.setRenderTarget(null); p.mat.dispose();
  return rt.texture;
}

export function bakeTextures(renderer) {
  // R,G: 물결 기울기  B: 거품 그물  A: fbm
  U.uNoiseT.value = bake(renderer, 512, 512, TILE + /* glsl */`
  float H(vec2 u){ return tfbm(u*vec2(5.,8.),vec2(5.,8.))*.65+tfbm(u*vec2(13.,17.)+3.,vec2(13.,17.))*.35; }
  void main(){ vec2 u=vUv; float e=1./512.;
    float a=H(u+vec2(e,0))-H(u-vec2(e,0)), b=H(u+vec2(0,e))-H(u-vec2(0,e));
    vec2 w=vec2(tfbm(u*6.,vec2(6.)),tfbm(u*6.+3.7,vec2(6.)))-.5;
    vec2 v1=tvor(u*9.+w*1.6,vec2(9.),.95), v2=tvor(u*21.+w*2.6,vec2(21.),.95);
    float web=1.-smoothstep(.0,.42,v1.y-v1.x); float web2=1.-smoothstep(.0,.45,v2.y-v2.x);
    float f=clamp(web*.72+web2*.42-.12+(tfbm(u*8.,vec2(8.))-.5)*.5,0.,1.);
    gl_FragColor=vec4(.5+a*9.,.5+b*9.,f,tfbm(u*4.+1.3,vec2(4.))); }`);
  // R: 가로 갈필결  G: 번짐 얼룩  B: 한지 섬유  A: 잔 노이즈
  U.uBrushT.value = bake(renderer, 512, 512, TILE + /* glsl */`
  void main(){ vec2 u=vUv; float wob=(tfbm(u*vec2(3.,3.),vec2(3.))-.5)*.05;
    float s=tfbm(vec2(u.x*3.,(u.y+wob)*46.),vec2(3.,46.))*.6+tfbm(vec2(u.x*7.,(u.y+wob)*120.),vec2(7.,120.))*.4;
    float m=tfbm(u*vec2(5.,9.)+2.,vec2(5.,9.)); s=clamp((s-.47)*2.6+.5+(m-.48)*.8,0.,1.);
    float bl=tfbm(u*5.,vec2(5.)); vec2 v=tvor(u*7.+bl*1.2,vec2(7.),1.); float g=clamp(bl*.75+smoothstep(.0,.12,v.y-v.x)*.25+(tfbm(u*31.,vec2(31.))-.5)*.35,0.,1.);
    float fib=0.; for(int i=0;i<5;i++){ float fi=float(i); vec2 q=u*vec2(14.+fi*3.,9.+fi*2.); vec2 id=floor(q); vec2 r=h22(mod(id,vec2(14.+fi*3.,9.+fi*2.))+fi*7.1);
      vec2 f=fract(q)-.5-(r-.5)*.4; float an=r.x*6.283; vec2 d=vec2(cos(an),sin(an)); float al=dot(f,d), pe=dot(f,vec2(-d.y,d.x))+al*al*(r.y-.5)*1.4;
      fib=max(fib,smoothstep(.035,.0,abs(pe))*smoothstep(.42,.2,abs(al))*(.35+.65*r.y)); }
    float gr=tfbm(vec2(u.x*150.,u.y*110.),vec2(150.,110.)), gs=tfbm(u*9.,vec2(9.)); gl_FragColor=vec4(s,g,clamp(.5+(gr-.48)*.55+(gs-.48)*.25+fib*.34,0.,1.),h21(gl_FragCoord.xy)); }`);
}

// 일월오봉도 파노라마. u: 방위각(북쪽이 .5, 북쪽 해상도를 더 줌), v: 고도(tan) 0..PANO_E
// R: 먹선  G: 석채 배합(청↔록↔황)  B: 안개  A: 덮임
export const PANO_E = 0.30;
export const PANO_WARP = 0.6;
const PANO_FRAG = TILE + /* glsl */`
  const float ASP=${(Math.PI * 2 / PANO_E).toFixed(3)};
  uniform float uPxV;
  struct Pk{ float cx,H,W,sd; };
  float wrap(float x){ return x-floor(x+.5); }
  // 봉우리: 등고 s 가 1을 넘으면 바깥
  float peak(vec2 p, Pk k, out float side){
    float dx=wrap(p.x-k.cx)*ASP; side=dx;
    float r=tfbm(vec2(p.x*220.+k.sd,p.y*4.),vec2(220.,64.))-.48;
    float r2=tfbm(vec2(p.x*1100.+k.sd*3.,p.y*30.),vec2(1100.,64.))-.48;
    float t=abs(dx+r*.12*k.H)/k.W; float yy=p.y/k.H;
    float rnd=sqrt(t*t+.012)-.055;
    return yy+pow(max(rnd,0.),.80)*1.0+r*.20*smoothstep(1.05,.5,yy)+r2*.06;
  }
  vec4 over(vec4 b, vec4 a){ return vec4(mix(b.rgb,a.rgb,a.a),max(b.a,a.a)); }
  vec4 drawPeak(vec4 acc, vec2 p, Pk k, float mist, float soft){
    if(abs(wrap(p.x-k.cx))*ASP>k.W*1.9||p.y>k.H*1.25) return acc;
    float sd; float s=peak(p,k,sd); float px=uPxV/k.H*soft;
    float cov=1.-smoothstep(1.-px*1.5,1.+px*.5,s); if(cov<=0.) return acc;
    float in_=1.-s;
    float n=tfbm(vec2(p.x*420.+k.sd,p.y*16.),vec2(420.,64.));
    float br=tfbm(vec2(p.x*2400.,p.y*70.),vec2(2400.,128.));
    // 겹겹의 ∧ 준법선: 봉우리 쪽이 촘촘
    float q=pow(clamp(in_,0.,1.),.60)*8.5+(n-.5)*1.5; float id=floor(q); float f=.5-abs(fract(q)-.5);
    float w=.05+.13*n*n+.05*h21(vec2(id,k.sd)); float aa=px*7.;
    float line=smoothstep(w+.05+aa,w,f)*smoothstep(.34,.52,br+.10*sin(id*2.4));
    // 능선 주름
    float rad=sd/(k.W*max(1.02-p.y/k.H,.05)); float cr=.5-abs(fract(rad*2.6+(n-.5)*1.4+k.sd*.37)-.5);
    float rl=smoothstep(.10+aa,.02,cr)*smoothstep(.40,.60,br)*smoothstep(.06,.4,in_)*.75;
    float edge=smoothstep(.020+px*2.5,.004+px,in_)*(.75+.25*br);
    vec2 dg=vec2(p.x*ASP*70.,p.y*70.); vec2 di=floor(dg); vec2 dr=h22(di+k.sd);
    float moss=smoothstep(.34,.18,length((fract(dg)-.5-(dr-.5)*.5)*vec2(.8,1.)))*step(.74,h21(di*1.7+k.sd))*smoothstep(.03,.2,in_);
    float yy=clamp(p.y/k.H,0.,1.);
    float ink=clamp(max(max(max(line*.8,rl),edge),moss*.55),0.,1.);
    // 청록 채색: 준법선 안쪽은 밝고 선 근처는 짙게 바림
    float pig=clamp(1.-yy*1.02+(n-.5)*.55+(fract(q)-.5)*.32,0.,1.);
    float m=clamp(mist+(1.-smoothstep(.02,.60,yy))*(.62+.2*mist)+(tfbm(vec2(p.x*60.,p.y*5.),vec2(60.,64.))-.5)*.5*(1.-yy),0.,1.);
    return over(acc,vec4(ink,pig,m,cov));
  }
  vec4 layer(vec4 c, vec2 p, float N, float sd, float skip, vec2 Hr, vec2 Wr, float mist, float soft, float north){
    float ci=floor(p.x*N);
    for(int j=-3;j<=3;j++){ float id=mod(ci+float(j)+N,N); vec2 r=h22(vec2(id,sd)); float r3=h21(vec2(id*3.3,sd+5.));
      if(r3<skip) continue; Pk k; k.cx=(id+.5+(r.x-.5)*.9)/N;
      k.H=mix(Hr.x,Hr.y,r.y*r.y*.6+r3*.4); if(abs(wrap(k.cx-.5))<.075) k.H*=north; k.W=k.H*mix(Wr.x,Wr.y,r.x); k.sd=id*7.13+sd;
      c=drawPeak(c,p,k,mist,soft); }
    return c; }
  float unwarp(float u){ float a=u-.5; for(int i=0;i<6;i++){ float f=a+${PANO_WARP.toFixed(2)}*sin(6.28318*a)/6.28318-(u-.5); a-=f/(1.+${PANO_WARP.toFixed(2)}*cos(6.28318*a)); } return a+.5; }
  void main(){ vec2 p=vec2(unwarp(vUv.x),vUv.y); vec4 c=vec4(0.,.4,1.,0.);
    c=layer(c,p,96.,3.1,.12,vec2(.16,.52),vec2(.34,.62),.66,2.0,.9);
    c=layer(c,p,50.,8.7,.30,vec2(.14,.50),vec2(.50,.86),.40,1.3,.7);
    Pk a; float o=1./ASP;
    a.cx=.5-1.22*o; a.H=.46; a.W=.36; a.sd=17.; c=drawPeak(c,p,a,.20,1.1);
    a.cx=.5+1.20*o; a.H=.44; a.W=.38; a.sd=27.; c=drawPeak(c,p,a,.20,1.1);
    a.cx=.5-.80*o; a.H=.64; a.W=.42; a.sd=91.; c=drawPeak(c,p,a,.10,1.);
    a.cx=.5+.81*o; a.H=.66; a.W=.43; a.sd=71.; c=drawPeak(c,p,a,.10,1.);
    a.cx=.5; a.H=.95; a.W=.56; a.sd=11.; c=drawPeak(c,p,a,.02,1.);
    a.cx=.5-.41*o; a.H=.75; a.W=.42; a.sd=31.; c=drawPeak(c,p,a,.0,1.);
    a.cx=.5+.42*o; a.H=.78; a.W=.43; a.sd=51.; c=drawPeak(c,p,a,.0,1.);
    c=layer(c,p,34.,19.3,.42,vec2(.06,.24),vec2(.9,1.7),.10,1.,.42);
    gl_FragColor=c; }`;

export function bakePano(renderer, w = 8192, h = 512) {
  const max = renderer.capabilities.maxTextureSize; w = Math.min(w, max);
  const rt = new THREE.WebGLRenderTarget(w, h, {
    type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping,
  });
  rt.texture.anisotropy = 8;
  const p = new Pass(PANO_FRAG, { uPxV: { value: 1 / h } });
  const N = 16, sw = w / N; let i = 0;
  rt.scissorTest = true;
  // 약한 GPU에서 멈추지 않도록 띠 단위로 나눠 그린다
  return {
    texture: rt.texture,
    step() {
      rt.scissor.set(Math.floor(i * sw), 0, Math.ceil(sw), h); i++;
      if (i === N) rt.texture.generateMipmaps = true;
      p.render(renderer, rt); renderer.setRenderTarget(null);
      if (i === N) { p.mat.dispose(); U.uPanoT.value = rt.texture; }
      return i / N;
    },
  };
}
