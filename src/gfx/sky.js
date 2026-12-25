// 하늘: 채색 그라데이션, 해/달/일식, 구름, 별, 산수화 능선
import * as THREE from '../../vendor/three.module.min.js';
import { U, G_COMMON } from './shared.js';
import { G_SKYREFL } from './ocean.js';

export class Sky {
  constructor() {
    this.u = {
      uSunD: { value: new THREE.Vector3(0, 0.2, 1) }, uSunP: { value: new THREE.Vector4(0.05, 0, 0, 1) }, uSunC: { value: new THREE.Vector3(1, 0.2, 0.1) },
      uMoonD: { value: new THREE.Vector3(0, 0.2, 1) }, uMoonP: { value: new THREE.Vector4(0.05, 0, 0, 0) }, uMoonC: { value: new THREE.Vector3(1, 1, 1) },
      uCl: { value: new THREE.Vector4(0.5, 1, 0, 0) }, uClA: { value: new THREE.Vector3() }, uClB: { value: new THREE.Vector3() },
      uStar: { value: 0 }, uAur: { value: new THREE.Vector4(0, 0, 0, 0) },
    };
    const shared = {};
    for (const k of ['uTime', 'uCam', 'uKeyDir', 'uKeyCol', 'uAmbUp', 'uAmbDn', 'uRimCol', 'uInkCol', 'uFogCol', 'uFogP', 'uSkyTop', 'uSkyMid', 'uSkyHor', 'uGlowDir', 'uGlowCol', 'uLP', 'uLC', 'uFlash', 'uNoiseT', 'uBrushT', 'uPanoT', 'uMtA', 'uMtB', 'uMtC', 'uMtMist', 'uMtInk']) shared[k] = U[k];
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...shared, ...this.u }, depthWrite: false, depthTest: true, side: THREE.BackSide,
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; gl_Position.z*=.999999; }',
      fragmentShader: G_COMMON + G_SKYREFL + /* glsl */`
        varying vec3 vD; uniform vec3 uSunD,uSunC,uMoonD,uMoonC,uClA,uClB; uniform vec4 uSunP,uMoonP,uCl,uAur; uniform float uStar;
        float cf(vec2 p){ return texture2D(uNoiseT,p).a*.56+texture2D(uNoiseT,p*vec2(3.,2.63)+.31).a*.28+texture2D(uNoiseT,p*vec2(6.,6.1)-.17).a*.16; }
        void main(){
          vec3 d=normalize(vD); float az=atan(d.x,d.z)/6.2831853; az=seam(az,fract(az)); vec3 fc=fogColor(d);
          vec3 c=skyGrad(d);
          vec4 bt=texture2D(uBrushT,vec2(az*9.,d.y*3.2)); float wa=texture2D(uNoiseT,vec2(az*3.,d.y*1.1)).a; c*=1.+(wa-.5)*.22+(bt.r-.5)*.035*smoothstep(0.,.3,d.y);
          // 별: 금니 점
          if(uStar>0.){ vec3 sd=abs(d); vec2 sp=vec2(az*170.,d.y*62.); vec2 si=floor(sp); vec2 r=h22(si); float s=smoothstep(.13,.02,length((fract(sp)-.2-r*.6)*vec2(1.,1.)))*step(.80,h21(si+.5));
            c+=uStar*s*vec3(1.,.86,.55)*(.35+.65*r.x)*(.7+.3*sin(uTime*(1.+r.y*3.)+r.x*40.))*smoothstep(.03,.25,d.y)*1.6; }
          float clr=1.; // 해와 달 둘레는 구름이 비켜 간다
          // 달
          if(uMoonP.y>0.){ float a=acos(clamp(dot(d,uMoonD),-1.,1.)); float R=uMoonP.x; vec3 T=normalize(cross(vec3(0,1,0),uMoonD)); vec3 B=cross(uMoonD,T); vec2 q=vec2(dot(d,T),dot(d,B))/R;
            float w=(texture2D(uBrushT,q*.17+.4).g-.5); float disc=smoothstep(R*1.015,R*.985,a+w*R*.02);
            float mare=smoothstep(.46,.66,texture2D(uBrushT,q*.11+.13).g+.12*q.x*q.y); vec3 mc=uMoonC*(1.02-.30*mare-.12*length(q)*length(q)+w*.12);
            clr*=1.-.88*uMoonP.y*uMoonP.z*smoothstep(R*1.75,R*1.02,a); float halo=exp(-max(a-R,0.)*11.)*.20+exp(-max(a-R,0.)*42.)*.22; float ring=smoothstep(.012,.0,abs(a-R*2.35))*.10*(.4+bt.r);
            c+=uMoonC*(halo+ring)*uMoonP.y*(1.-disc)*uMoonP.z; c=mix(c,mc*uMoonP.w,disc*uMoonP.y); }
          // 해(일식 포함)
          if(uSunP.y>0.){ float a=acos(clamp(dot(d,uSunD),-1.,1.)); float R=uSunP.x; vec3 T=normalize(cross(vec3(0,1,0),uSunD)); vec3 B=cross(uSunD,T); vec2 q=vec2(dot(d,T),dot(d,B))/R;
            float w=texture2D(uBrushT,q*.21).g-.5; float disc=smoothstep(R*1.012,R*.988,a+w*R*.02); float ec=uSunP.z;
            clr*=1.-.88*uSunP.y*smoothstep(R*1.6,R*1.02,a); float an=atan(q.y,q.x); float ray=texture2D(uNoiseT,vec2(an/6.28318*2.,uTime*.012)).a*.65+texture2D(uNoiseT,vec2(an/6.28318*7.,-uTime*.02+.4)).a*.35;
            float ex=max(a-R,0.)/R; float cor=exp(-ex*(5.2-ray*5.4))*(.35+1.5*ray*ray)+exp(-ex*22.)*2.4;
            vec3 sc=mix(uSunC*(1.+w*.12),uSunC*(1.-ec),ec); sc=mix(sc,vec3(.004,.002,.004),ec);
            float gr=smoothstep(.05,.02,abs(length(q)-.965))*.35*(1.-ec);
            vec3 halo=uSunC*(exp(-ex*2.1)*.16+exp(-ex*8.)*.18)*(1.-ec)+vec3(1.,.42,.12)*cor*ec*uSunP.w;
            c=mix(c+halo*uSunP.y,sc*mix(1.15,1.,ec)+gr*vec3(1.,.7,.2),disc*uSunP.y); }
          // 구름: 번짐 + 먹선 테두리
          if(uCl.x>0.){ float el=max(d.y,0.); vec2 q=vec2(az*2.+uTime*.0007*uCl.y,el*1.25+.05*sin(az*18.849556)); q.x=az*2.; vec2 q1=vec2(q.x+uTime*.0009*uCl.y,q.y*1.6); vec2 q2=vec2(q.x*2.+.37+uTime*.0021*uCl.y,q.y*3.1+.2);
            float th=.665-.26*uCl.x; float ban=smoothstep(.0,.05,el)*mix(1.,smoothstep(.9,.25,el),1.-uCl.z);
            float f1=cf(q1)+(bt.r-.5)*.02, f2=cf(q2)+(bt.r-.5)*.02; float l1=cf(q1+vec2(0.,.022))-f1, l2=cf(q2+vec2(0.,.03))-f2;
            float a1=smoothstep(th,th+.075,f1)*ban, a2=smoothstep(th+.03,th+.075,f2)*ban; a1*=clr; a2*=clr;
            vec3 k1=mix(uClB,uClA,smoothstep(-.018,.030,-l1)), k2=mix(uClB,uClA,smoothstep(-.02,.025,-l2)); float gg=pow(max(dot(d,uGlowDir),0.),8.);
            k1+=uGlowCol*gg*.25; k2+=uGlowCol*gg*.35; k1+=uFlash*vec3(.8,.85,1.1)*(1.-a1*.5); k2+=uFlash*vec3(.6,.65,.9);
            float e1=smoothstep(.022,.0,abs(f1-th-.030))*ban*clr; float e2=smoothstep(.014,.0,abs(f2-th-.045))*ban*clr;
            c=mix(c,k1,a1*.82); c=mix(c,mix(uClB,uMtInk,.45),e1*.20*uCl.w); c=mix(c,k2,a2*.75); c=mix(c,mix(uClB,uMtInk,.45),e2*.26*uCl.w); }
          // 능선
          vec4 mt=mountains(texture2D(uPanoT,panoUV(d)),fc); float mg=max(dot(d,uGlowDir),0.); mt.rgb+=uGlowCol*pow(mg,12.)*.10*mt.a+uFlash*.12;
          if(d.y<.30) c=mix(c,mt.rgb,mt.a);
          // 물안개
          float mist=exp(-max(d.y,0.)*26.)*(.55+.9*texture2D(uNoiseT,vec2(az*3.+uTime*.002,d.y*1.3)).a); c=mix(c,fc,clamp(mist,0.,1.));
          gl_FragColor=vec4(c,1.);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 10;
  }
}
