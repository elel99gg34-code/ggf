// 렌더 엔진: 그림자 → 수면 지도 → 반사 → 본 장면(HDR, MSAA) → 블룸 → 한지 합성
import * as THREE from '../../vendor/three.module.min.js';
import { U, Pass, Lights } from './shared.js';
import { bakeTextures, bakePano } from './textures.js';
import { SurfaceMaps } from './surface.js';
import { Ocean } from './ocean.js';
import { Sky } from './sky.js';
import { Waves } from './waves.js';

// 레이어: 0 본체, 1 외곽선, 2 그림자, 3 반사에 보이는 것
export const LAYER = { MAIN: 0, OUTLINE: 1, SHADOW: 2, REFLECT: 3 };

export class Engine {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
    this.r.autoClear = false; this.r.info.autoReset = false;
    this.r.setPixelRatio(1);
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(55, 16 / 9, 1, 4000);
    this.q = opts.quality ?? 2;
    this.scale = 1;
    this.fx = { bloom: 0.75, exposure: 1, sat: 1.04, con: 1.0, vig: 0.42, paper: 0.10, hurt: 0, blur: 0, ink: 0, inkMode: 0, gray: 0, tintS: new THREE.Vector3(1, 1, 1), tintH: new THREE.Vector3(1, 1, 1), focus: new THREE.Vector2(0.5, 0.5), flash: 0 };
    bakeTextures(this.r);
    this.surf = new SurfaceMaps(this.r, this.q >= 1 ? 1024 : 512);
    this.ocean = new Ocean(this.q); this.scene.add(this.ocean.mesh);
    this.sky = new Sky(); this.scene.add(this.sky.mesh);
    this._shadow(); this._reflect(); this._post();
    this.focus = new THREE.Vector3();
  }
  _shadow() {
    const n = this.q >= 2 ? 1536 : 1024;
    const rt = new THREE.WebGLRenderTarget(n, n, { depthBuffer: true, generateMipmaps: false });
    rt.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType);
    rt.depthTexture.compareFunction = THREE.LessEqualCompare; rt.depthTexture.magFilter = THREE.LinearFilter; rt.depthTexture.minFilter = THREE.LinearFilter;
    this.shRT = rt; U.uShadowT.value = rt.depthTexture; this.r.setRenderTarget(rt); this.r.clear(true, true, false); this.r.setRenderTarget(null); // 그림자를 끈 화질에서도 비교 샘플러가 유효해야 한다
    this.shCam = new THREE.OrthographicCamera(-52, 52, 52, -52, 1, 260); this.shCam.layers.set(LAYER.SHADOW);
  }
  _reflect() {
    this.rfRT = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true });
    this.rfCam = new THREE.PerspectiveCamera(); this.rfCam.layers.set(LAYER.REFLECT);
    this.ocean.u.uReflT.value = this.rfRT.texture;
  }
  _post() {
    const hf = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.hf = hf; this.bl = [];
    this.pre = new Pass(/* glsl */`uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=vec3(0.); float w=0.;
      for(int i=0;i<4;i++){ vec2 o=vec2(float(i&1),float(i>>1))*2.-1.; vec3 s=min(texture2D(t,vUv+o*px).rgb,vec3(24.)); float k=1./(1.+max(s.r,max(s.g,s.b))); c+=s*k; w+=k; }
      c/=w; float m=max(c.r,max(c.g,c.b)); float s=max(m-.92,0.); gl_FragColor=vec4(c*(s/(s+.55))*1.0,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.dn = new Pass(/* glsl */`uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=texture2D(t,vUv).rgb*4.;
      c+=texture2D(t,vUv+px*vec2(1,1)).rgb+texture2D(t,vUv+px*vec2(-1,1)).rgb+texture2D(t,vUv+px*vec2(1,-1)).rgb+texture2D(t,vUv-px).rgb; gl_FragColor=vec4(c/8.,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.up = new Pass(/* glsl */`uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 c=(texture2D(t,vUv+px*vec2(1,1)).rgb+texture2D(t,vUv+px*vec2(-1,1)).rgb+texture2D(t,vUv+px*vec2(1,-1)).rgb+texture2D(t,vUv-px).rgb)*2.;
      c+=texture2D(t,vUv+px*vec2(2,0)).rgb+texture2D(t,vUv-px*vec2(2,0)).rgb+texture2D(t,vUv+px*vec2(0,2)).rgb+texture2D(t,vUv-px*vec2(0,2)).rgb; gl_FragColor=vec4(c/12.*k,1.); }`,
      { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation });
    this.cmpU = {
      t: { value: null }, b: { value: null }, uBrushT: U.uBrushT, uNoiseT: U.uNoiseT, uTime: U.uTime,
      a1: { value: new THREE.Vector4() }, a2: { value: new THREE.Vector4() }, a3: { value: new THREE.Vector4() }, a4: { value: new THREE.Vector4() },
      tS: { value: new THREE.Vector3(1, 1, 1) }, tH: { value: new THREE.Vector3(1, 1, 1) }, res: { value: new THREE.Vector2() }, foc: { value: new THREE.Vector2(0.5, 0.5) }, rain: { value: new THREE.Vector4() },
    };
    this.cmp = new Pass(/* glsl */`
      uniform sampler2D t,b,uBrushT,uNoiseT; uniform vec4 a1,a2,a3,a4,rain; uniform vec3 tS,tH; uniform vec2 res,foc; uniform float uTime;
      // a1: 노출 블룸 채도 대비 / a2: 비네트 한지 피격 방사블러 / a3: 먹번짐 모드 무채색 섬광
      float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){
        vec2 u=vUv; vec2 asp=vec2(res.x/res.y,1.); vec2 cc=u-.5; vec3 c;
        if(a2.w>.001){ vec2 dv=(foc-u)*a2.w; c=vec3(0.); float jt=h21(gl_FragCoord.xy+fract(uTime)*61.); for(int i=0;i<7;i++){ float k=(float(i)+jt)/7.; vec2 q=u+dv*k; c+=vec3(texture2D(t,q+dv*.10).r,texture2D(t,q).g,texture2D(t,q-dv*.10).b); } c/=7.; }
        else c=texture2D(t,u).rgb;
        c+=texture2D(b,u).rgb*a1.y;
        if(rain.x>0.){ float r=0.; for(int i=0;i<4;i++){ float fi=float(i), z=1.+fi*.75; float wob=(texture2D(uNoiseT,vec2(uTime*.05+fi*.3,.2)).a-.5)*.12; vec2 q=u*asp; q.x+=q.y*(.20+rain.y*2.+fi*.018+wob); q*=vec2(20.*z,1.35*z); float col=floor(q.x), rn=h21(vec2(col,fi*7.3)); q.y+=uTime*(5.2+rn*1.9+fi*.5)+rn*17.; float row=floor(q.y), rr=h21(vec2(col+row*3.1,row+fi*11.)); vec2 f=fract(q); float len=.30+.5*rr; float s=smoothstep(.055/z+.018,.0,abs(f.x-.5-(rr-.5)*.6))*smoothstep(0.,.12,f.y)*smoothstep(len,len*.25,f.y); r+=s*step(.50,rr)*(.95-fi*.17); } c+=r*rain.x*vec3(.60,.68,.80)*(.42+rain.z*2.2); }
        c*=a1.x; c+=a3.w*vec3(1.,.96,.9);
        // 부드러운 어깨: 저·중간 톤은 그대로 둔다
        vec3 hi=max(c-.68,0.); c=min(c,.68)+.32*(1.-exp(-hi/.32*.85));
        float l=dot(c,vec3(.2627,.678,.0593)); c=mix(vec3(l),c,a1.z*(1.-a3.z)); c*=mix(tS,tH,smoothstep(.05,.6,l)); c=max((c-.18)*a1.w+.18,0.);
        c=pow(c,vec3(1./2.2));
        // 한지 결
        vec2 pu=gl_FragCoord.xy/max(res.y,720.)*1.7; vec4 pp=texture2D(uBrushT,pu); float pl=dot(c,vec3(.33)); c*=1.+(pp.b-.5)*a2.y*1.7*(.4+pl);
        // 먹 테두리
        float vd=length(cc*vec2(.92,1.06)); float edge=vd+(texture2D(uBrushT,u*vec2(1.3,1.1)).g-.5)*.10; c*=1.-a2.x*smoothstep(.42,.86,edge);
        // 피격: 주사(朱砂) 번짐
        if(a2.z>.001){ float hm=smoothstep(.62-a2.z*.30,.92,edge+(texture2D(uNoiseT,u*asp*.35+.1).a-.5)*.42); c=mix(c,vec3(.62,.05,.03)*(.35+.65*pl),clamp(hm*a2.z*1.5,0.,.85)); }
        // 먹 번짐 전환
        if(a3.x>.0005){ vec2 q=(u-foc)*asp; float n=texture2D(uNoiseT,u*asp*.42+.2).a*.62+texture2D(uNoiseT,u*asp*1.5).a*.26+texture2D(uBrushT,u*asp*1.1).r*.12; float k=a3.x*1.32-.16; float dd=mix(length(q)*.62,1.-length(q)*.62,a3.y); float m=dd*.62+n*.62-.12; float cov=smoothstep(k+.012,k-.05,m); float rim=smoothstep(.10,.0,abs(m-k-.03)); vec3 ink=vec3(.055,.048,.052)*(.75+pp.b*.5);
          c=mix(c,c*.55,rim*.6*step(.001,1.-cov)); c=mix(c,ink,cov); }
        c+=(h21(gl_FragCoord.xy+fract(uTime)*97.)-.5)/255.;
        gl_FragColor=vec4(c,1.);
      }`, this.cmpU);
  }
  // 아무리 큰 화면이라도 이만큼까지만 그리고(화소), 나머지는 마지막에 늘린다
  resize(w, h, dpr) {
    this.vw = w; this.vh = h; this.dpr = dpr; const k = Math.min(1, Math.sqrt([1.1e6, 2.2e6, 3.8e6][this.q] / (w * h * dpr * dpr))), o = dpr * (this.q >= 2 ? 1 : k);
    const W = Math.max(2, Math.round(w * dpr * k * this.scale)), H = Math.max(2, Math.round(h * dpr * k * this.scale));
    this.W = W; this.H = H;
    this.r.setSize(Math.round(w * o), Math.round(h * o), false);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    if (this.main) this.main.dispose(); this.bl.forEach((t) => t.dispose()); this.bl = [];
    this.main = new THREE.WebGLRenderTarget(W, H, { ...this.hf, depthBuffer: true, samples: this.q >= 2 ? 4 : this.q === 1 ? 2 : 0 });
    let bw = W >> 1, bh = H >> 1; const lv = this.q >= 1 ? 6 : 5;
    for (let i = 0; i < lv && bw > 4 && bh > 4; i++) { this.bl.push(new THREE.WebGLRenderTarget(bw, bh, this.hf)); bw >>= 1; bh >>= 1; }
    this.rfRT.setSize(Math.max(64, W >> 1), Math.max(64, H >> 1));
  }
  setScale(s) { if (Math.abs(s - this.scale) > 0.01) { this.scale = s; this.resize(this.vw, this.vh, this.dpr); } }

  render(dt) {
    const r = this.r, cam = this.cam; r.info.reset();
    cam.updateMatrixWorld(); U.uCam.value.setFromMatrixPosition(cam.matrixWorld);
    U.uPx.value.x = 2.1 * Math.tan((cam.fov * Math.PI) / 360) / Math.max(420, Math.min(this.vh, this.vw * 1.1)) * (this.q ? 1 : 1.15);
    Lights.flush(cam.position);
    this.surf.render(dt, this.focus.x, this.focus.z);
    this.ocean.update(cam);
    // 그림자
    if (this.shadowOn !== false && this.q >= 1) {
      const k = U.uKeyDir.value, c = this.shCam, f = this.focus;
      const t = 104 / this.shRT.width;
      c.position.set(f.x + k.x * 130, k.y * 130, f.z + k.z * 130); c.lookAt(f.x, 0, f.z); c.updateMatrixWorld();
      // 텍셀 단위 스냅으로 떨림 방지
      const e = c.matrixWorld.elements; const dx = e[12] * e[0] + e[13] * e[1] + e[14] * e[2], dy = e[12] * e[4] + e[13] * e[5] + e[14] * e[6];
      const ox = Math.round(dx / t) * t - dx, oy = Math.round(dy / t) * t - dy;
      c.position.x += e[0] * ox + e[4] * oy; c.position.y += e[1] * ox + e[5] * oy; c.position.z += e[2] * ox + e[6] * oy; c.updateMatrixWorld();
      U.uShadowM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); U.uShadowOn.value = 0;
      r.setRenderTarget(this.shRT); r.clear(true, true, false); r.render(this.scene, c); U.uShadowOn.value = 1;
    } else U.uShadowOn.value = 0;
    // 반사
    const ou = this.ocean.u;
    if (this.q >= 2 && this.reflOn !== false) {
      const rc = this.rfCam; rc.projectionMatrix.copy(cam.projectionMatrix); rc.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
      // 수면 아래에서 올려다보는 거울 카메라: S·C·S 라서 행렬식이 양수로 유지된다
      const m = this._m || (this._m = new THREE.Matrix4().makeScale(1, -1, 1)); rc.matrixAutoUpdate = false; rc.matrixWorldAutoUpdate = false;
      rc.matrixWorld.multiplyMatrices(m, cam.matrixWorld).multiply(m); rc.matrixWorldInverse.copy(rc.matrixWorld).invert();
      ou.uReflM.value.multiplyMatrices(rc.projectionMatrix, rc.matrixWorldInverse);
      r.setRenderTarget(this.rfRT); r.setClearColor(0, 0); r.clear();
      U.uClipY.value = -0.4; r.render(this.scene, rc); U.uClipY.value = -999; ou.uReflOn.value = 1;
    } else ou.uReflOn.value = 0;
    // 본 장면
    r.setRenderTarget(this.main); r.setClearColor(0, 1); r.clear();
    cam.layers.enable(LAYER.OUTLINE); r.render(this.scene, cam);
    // 블룸
    let src = this.main; const B = this.bl;
    this.pre.u.t.value = src.texture; this.pre.u.px.value.set(0.75 / B[0].width * 0.5, 0.75 / B[0].height * 0.5); this.pre.render(r, B[0]);
    for (let i = 1; i < B.length; i++) { this.dn.u.t.value = B[i - 1].texture; this.dn.u.px.value.set(1 / B[i - 1].width, 1 / B[i - 1].height); this.dn.render(r, B[i]); }
    for (let i = B.length - 1; i > 0; i--) { this.up.u.t.value = B[i].texture; this.up.u.px.value.set(1 / B[i].width, 1 / B[i].height); this.up.u.k.value = 0.86; this.up.render(r, B[i - 1]); }
    // 합성
    const c = this.cmpU, f = this.fx; c.t.value = this.main.texture; c.b.value = B[0].texture;
    c.a1.value.set(f.exposure, f.bloom * 0.34, f.sat, f.con); c.a2.value.set(f.vig, f.paper, f.hurt, f.blur); c.a3.value.set(f.ink, f.inkMode, f.gray, f.flash);
    c.tS.value.copy(f.tintS); c.tH.value.copy(f.tintH); c.res.value.set(this.r.domElement.width, this.r.domElement.height); c.foc.value.copy(f.focus);
    this.cmp.render(r, null);
  }
}
export { bakePano };
