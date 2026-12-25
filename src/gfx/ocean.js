// 바다: 카메라를 중심으로 한 극좌표 격자 + 채색 셰이더
import * as THREE from '../../vendor/three.module.min.js';
import { U, G_COMMON, G_WAVES, G_MAPS } from './shared.js';
import { PANO_E, PANO_WARP } from './textures.js';

function polarGrid(A, B) {
  // 앞쪽(+z)에 각도 분할을 몰아 준다
  const pos = [], idx = [];
  for (let j = 0; j <= B; j++) {
    const t = j / B; const r = 1.5 * Math.pow(1700 / 1.5, t);
    for (let i = 0; i <= A; i++) {
      const u = (i / A) * 2 - 1;
      const a = Math.PI * (0.42 * u + 0.58 * u * u * u);
      pos.push(Math.sin(a) * r, 0, Math.cos(a) * r);
    }
  }
  const w = A + 1;
  for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const k = j * w + i; idx.push(k, k + w, k + 1, k + 1, k + w, k + w + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}

export const G_SKYREFL = /* glsl */`
uniform sampler2D uPanoT; uniform vec3 uMtA,uMtB,uMtC,uMtMist,uMtInk;
float seam(float u,float v){ return fwidth(u)<=fwidth(v)+1e-5?u:v; }
vec2 panoUV(vec3 d){ float a=atan(d.x,d.z); float u=(a+${PANO_WARP.toFixed(2)}*sin(a))/6.2831853+.5; return vec2(seam(u,fract(u+.5)-.5),d.y/max(length(d.xz),.001)/${PANO_E.toFixed(2)}); }
vec4 mountains(vec4 t, vec3 fogC){
  vec3 c=mix(uMtA,uMtB,smoothstep(.12,.55,t.g)); c=mix(c,uMtC,smoothstep(.62,.95,t.g));
  c=mix(c,uMtInk,t.r*.85); c=mix(c,mix(uMtMist,fogC,smoothstep(.55,1.,t.b)),t.b); return vec4(c,t.a); }
`;

export class Ocean {
  constructor(q = 2) {
    const [A, B] = q >= 2 ? [230, 190] : q === 1 ? [170, 140] : [120, 100];
    this.u = {
      uDeep: { value: new THREE.Vector3() }, uShal: { value: new THREE.Vector3() }, uSss: { value: new THREE.Vector3() },
      uFoamC: { value: new THREE.Vector3(1, 1, 1) }, uLineC: { value: new THREE.Vector3() },
      uOc: { value: new THREE.Vector4(1, 1, 1, 1) },   // chop, 파고, 선 세기, 윤슬
      uOc2: { value: new THREE.Vector4(0.8, 0, 0, 0) }, uReflT: { value: null }, uReflOn: { value: 0 }, uReflM: { value: new THREE.Matrix4() },
    };
    const shared = {};
    for (const k of ['uTime', 'uCam', 'uKeyDir', 'uKeyCol', 'uAmbUp', 'uAmbDn', 'uRimCol', 'uInkCol', 'uFogCol', 'uFogP', 'uSkyTop', 'uSkyMid', 'uSkyHor', 'uGlowDir', 'uGlowCol', 'uLP', 'uLC', 'uFlash', 'uNoiseT', 'uBrushT', 'uPanoT', 'uWv', 'uWp', 'uRing', 'uVortex', 'uFoamT', 'uDecalT', 'uMapC', 'uMtA', 'uMtB', 'uMtC', 'uMtMist', 'uMtInk']) shared[k] = U[k];
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...shared, ...this.u },
      vertexShader: G_COMMON + G_WAVES + /* glsl */`
        varying vec3 vW; varying vec2 vP;
        void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xz; float d=distance(uCam.xz,w.xz);
          vec3 h=waveHD(w.xz,d); w.y+=h.x; vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: G_COMMON + G_WAVES + G_MAPS + G_SKYREFL + /* glsl */`
        varying vec3 vW; varying vec2 vP;
        uniform vec3 uDeep,uShal,uSss,uFoamC,uLineC; uniform vec4 uOc,uOc2;
        uniform sampler2D uReflT; uniform float uReflOn; uniform mat4 uReflM;
        void main(){
          vec3 toC=uCam-vW; float dist=length(toC); vec3 V=toC/dist;
          vec3 wv=waveHD(vP,dist); float hn=wv.x/uOc.y;                 // 정규화 높이
          float df=exp(-dist*.011);
          vec4 n1=texture2D(uNoiseT,vP*.021+uTime*vec2(.010,.006));
          vec4 n2=texture2D(uNoiseT,vP*.057-uTime*vec2(.011,.017));
          vec2 ds=((n1.rg-.5)*1.1+(n2.rg-.5)*.8)*uOc.x*mix(.10,1.,df);
          vec2 sl=wv.yz*mix(.45,1.,df)+ds; vec3 N=normalize(vec3(-sl.x,1.,-sl.y));
          vec4 fm=vec4(0.), dc=vec4(0.); vec2 mu=mapUV(vP+N.xz*.6); vec2 mq=abs(mu-.5);
          if(max(mq.x,mq.y)<.5){ float mf=mapFade(mu); fm=texture2D(uFoamT,mu)*mf; dc=texture2D(uDecalT,mu)*mf; }

          float br=texture2D(uBrushT,vP*vec2(.035,.035)+sl*.10).r-.5;
          float wash=texture2D(uBrushT,vP*.012+sl*.05).g-.5;
          // 물빛: 골은 깊고 마루는 비친다
          float up=smoothstep(-.42,.62,hn+wash*.35);
          vec3 body=mix(uDeep,uShal,up*.62+.10);
          float ndl=dot(N,uKeyDir);
          float t1=smoothstep(.40,.52,ndl+br*.16), t2=smoothstep(.72,.80,ndl+br*.14);
          body*=mix(.74,1.0,t1)+.20*t2;
          // 마루 투과광
          float back=pow(max(dot(normalize(vec3(-V.x,.0,-V.z)),normalize(vec3(uKeyDir.x,0.,uKeyDir.z))),0.),2.);
          float thin=smoothstep(.12,.85,hn+.30*(n1.a-.5));
          body+=uSss*thin*(.30+.95*back)*(.55+.45*t1);

          float nv=max(dot(N,V),0.); float fr=.025+.975*pow(1.-nv,4.6); fr=min(fr,uOc2.x);
          vec3 Rr=reflect(-V,N); Rr.y=abs(Rr.y)+.015; Rr=normalize(Rr);
          vec3 fc=fogColor(-V); vec3 refl=skyGrad(Rr);
          vec4 mt=mountains(texture2D(uPanoT,panoUV(Rr)),fc); if(Rr.y<.30) refl=mix(refl,mt.rgb,mt.a*.75);
          if(uReflOn>.5){ vec4 rp=uReflM*vec4(vW.x,vW.y*.25,vW.z,1.); vec2 ru=rp.xy/rp.w*.5+.5; ru+=N.xz*vec2(.10,.16)*mix(1.,.35,clamp(dist/160.,0.,1.));
            if(ru.x>.0&&ru.x<1.&&ru.y>0.&&ru.y<1.){ vec4 rc=texture2D(uReflT,ru); refl=mix(refl,rc.rgb,rc.a); fr=mix(fr,max(fr,.42),rc.a*.8); } }
          vec3 col=mix(body,refl,fr);

          // 먹선: 등고선처럼 물마루를 따라 흐르는 붓선
          float ph=(hn*1.9+wash*.9+n1.a*.6)*2.1; float fw=fwidth(ph)*1.1+.0001; float li=abs(fract(ph)-.5);
          float ln=smoothstep(.055+fw,.015,li)*smoothstep(.42,.62,texture2D(uBrushT,vP*.05+3.3).r+up*.25)*smoothstep(.95,.35,fw)*smoothstep(-.1,.45,hn);
          col=mix(col,uLineC,ln*uOc.z*exp(-dist*.006)*.8);

          // 물거품: 마루 거품 + 항적
          float web=mix(n2.b,n1.b,.45); float web2=texture2D(uNoiseT,vP*.11+sl*.2).b;
          float cn=texture2D(uNoiseT,vP*.0071+uTime*.0016).a; float cf=smoothstep(.40,.86,gCrest+(cn-.5)*1.15+(n1.a-.5)*.30+clamp(uOc.y-1.,0.,1.4)*.09)*smoothstep(.0,.30,hn);
          float fo=cf*.85+fm.r*1.05; float ft=1.-clamp(fo,0.,1.);
          float foam=smoothstep(ft*1.02,ft*1.02+.16,mix(web,web2,.4)*.92+.04)*step(.02,fo);
          foam=max(foam,smoothstep(.25,.75,fm.g+(web2-.5)*.6));
          foam*=mix(.35,1.,exp(-dist*.004));
          float fl=.60+.40*t1; vec3 fcol=uFoamC*(uAmbUp*.55+uKeyCol*.62*fl);
          col=mix(col,fcol,clamp(foam,0.,1.)*.94);
          float edge=smoothstep(.0,.5,foam)*smoothstep(1.,.5,foam); col=mix(col,uLineC,edge*.22*uOc.z);

          // 먹물(흑룡)
          col=mix(col,vec3(.012,.008,.014),clamp(fm.b,0.,1.)*.92*(1.-foam*.6));

          // 윤슬: 달/해 길을 따라 붓점처럼
          vec3 gd=normalize(uGlowDir+vec3(0.,.02,0.)); vec3 H=normalize(gd+V);
          float spd=max(dot(normalize(vec3(N.x*2.2,N.y,N.z*2.2)),H),0.);
          float az=max(dot(normalize(vec2(-V.x,-V.z)),normalize(gd.xz)),0.); float path=pow(az,26.)+pow(az,180.)*.9;
          float tw=texture2D(uNoiseT,vP*vec2(.043,.043)+vec2(uTime*.021,-uTime*.017)).b*texture2D(uNoiseT,vP*.029-uTime*.013).b;
          float gli=smoothstep(.33,.46,tw+spd*.12+hn*.05)*path; gli+=pow(spd,220.)*.8;
          col+=uGlowCol*gli*uOc.w*(1.-foam*.5);

          // 표식과 불빛
          col*=1.-clamp(dc.a,0.,.8);
          col+=dc.rgb*(.55+.9*max(nv,.25))*(1.+foam*.6);
          for(int i=0;i<NL;i++){ vec3 L=uLP[i].xyz-vW; float d=length(L); float a=max(0.,1.-d/uLP[i].w); if(a>0.){ a*=a; vec3 l=L/d; vec3 hh=normalize(l+V);
            float s=pow(max(dot(normalize(vec3(N.x*1.6,N.y,N.z*1.6)),hh),0.),34.); col+=uLC[i]*a*(body*1.6*max(dot(N,l),0.)+s*.55+foam*.30); } }
          col+=uFlash*vec3(.5,.55,.75)*(fr*.6+foam*.35);
          gl_FragColor=vec4(mix(col,fc,fogAmt(vW)),1.);
        }`,
    });
    this.mesh = new THREE.Mesh(polarGrid(A, B), this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  update(cam) {
    this.mesh.position.set(cam.position.x, 0, cam.position.z);
    const e = cam.matrixWorld.elements;
    this.mesh.rotation.y = Math.atan2(-e[8], -e[10]);
    this.mesh.updateMatrixWorld();
  }
}
