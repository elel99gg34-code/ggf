// HDR pipeline: scene (MSAA, half float) -> bloom -> lens, grade, grain.
import * as THREE from 'three';
const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const q = (fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...o });
export class Post {
  constructor(r) {
    this.r = r; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.tri = new THREE.Mesh(new THREE.BufferGeometry()); this.tri.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.tri.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); this.tri.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.tri); this.bl = []; this.samples = 4; this.levels = 6;
    this.mDown = q(`uniform sampler2D t;uniform vec2 px;uniform float first;varying vec2 vUv;vec3 s(vec2 o){return min(texture2D(t,vUv+o*px).rgb,vec3(60.));}float kw(vec3 c){return first>.5?1./(1.+max(c.r,max(c.g,c.b))):1.;}
      void main(){ vec3 a=s(vec2(-1,-1)),b=s(vec2(1,-1)),c=s(vec2(-1,1)),d=s(vec2(1,1)),e=s(vec2(0)); vec3 f=s(vec2(-2,0)),g=s(vec2(2,0)),h=s(vec2(0,-2)),i=s(vec2(0,2)); float wa=kw(a)*.16,wb=kw(b)*.16,wc=kw(c)*.16,wd=kw(d)*.16,we=kw(e)*.12,wf=kw(f)*.06,wg=kw(g)*.06,wh=kw(h)*.06,wi=kw(i)*.06; vec3 o=(a*wa+b*wb+c*wc+d*wd+e*we+f*wf+g*wg+h*wh+i*wi)/(wa+wb+wc+wd+we+wf+wg+wh+wi); if(first>.5){ float l=max(o.r,max(o.g,o.b)); o*=smoothstep(.75,2.6,l); } gl_FragColor=vec4(o,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.mUp = q(`uniform sampler2D t;uniform vec2 px;uniform float k;varying vec2 vUv;void main(){ vec3 o=vec3(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ float w=(x==0?2.:1.)*(y==0?2.:1.)/16.; o+=texture2D(t,vUv+vec2(x,y)*px).rgb*w; } gl_FragColor=vec4(o*k,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.u = { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, time: { value: 0 }, expo: { value: 1 }, bloom: { value: .12 }, vig: { value: .35 }, ca: { value: .0012 }, hurt: { value: 0 }, flash: { value: 0 }, desat: { value: 0 }, blur: { value: 0 }, scope: { value: 0 }, asp: { value: 1 }, heal: { value: 0 }, sharp: { value: .28 }, shad: { value: new THREE.Color(0, 0, 0) }, high: { value: new THREE.Color(1, 1, 1) }, con: { value: 1.12 }, sat: { value: 1.14 }, fade: { value: 0 }, grain: { value: .035 }, sway: { value: new THREE.Vector2() } };
    this.mFin = q(`uniform sampler2D t,b;uniform vec2 px,sway;uniform float time,expo,bloom,vig,ca,hurt,flash,desat,blur,scope,asp,heal,sharp,con,sat,fade,grain;uniform vec3 shad,high;varying vec2 vUv;
      float h(vec2 p){p=fract(p*vec2(443.897,441.423));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
      vec3 agx(vec3 v){ const mat3 M=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104); v=M*v; v=clamp(log2(max(v,1e-10)),-12.47393,4.026069); v=(v+12.47393)/16.5; vec3 x2=v*v,x4=x2*x2; return 15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232; }
      vec3 agxE(vec3 v){ const mat3 M=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116); return M*v; }
      vec3 smp(vec2 u){ vec2 d=(u-.5)*ca*dot(u-.5,u-.5)*4.; vec3 c=vec3(texture2D(t,u+d).r,texture2D(t,u).g,texture2D(t,u-d).b); return c; }
      void main(){ vec2 u=vUv; float zr=1.; vec2 sp=(u-.5-sway)*vec2(asp,1.); float sl=length(sp); if(scope>0.){ float k=smoothstep(.30,.47,sl); u=mix(u,.5+sway+(u-.5-sway)*(1.-.10*k*k),scope); }
        vec3 c=smp(u); if(sharp>0.){ vec3 n=texture2D(t,u+vec2(px.x,0)).rgb+texture2D(t,u-vec2(px.x,0)).rgb+texture2D(t,u+vec2(0,px.y)).rgb+texture2D(t,u-vec2(0,px.y)).rgb; vec3 s=c+(c-n*.25)*sharp; c=clamp(s,c*.6,c*1.5+.02); }
        if(blur>0.){ vec3 a=vec3(0.); vec2 d=(u-.5)*blur; for(int i=1;i<=7;i++) a+=smp(u-d*float(i)/7.*.12); c=mix(c,a/7.,.85*min(1.,blur*3.)); }
        c+=texture2D(b,u).rgb*bloom; if(scope>0.){ float m=smoothstep(.452,.438,sl); c=mix(c,c*m*mix(1.,smoothstep(.46,.33,sl),.65),scope); }
        c*=expo; vec2 q=(vUv-.5); float vv=dot(q,q); c*=mix(1.,smoothstep(1.05,.12,vv*1.9),vig);
        c+=vec3(.02,.10,.05)*heal*smoothstep(.10,.55,vv*1.6); c=agx(c); 
        float l=dot(c,vec3(.2126,.7152,.0722)); c=pow(max(c,0.),vec3(con*1.12)); l=dot(c,vec3(.2126,.7152,.0722)); c=l+(c-l)*(sat*1.12)*(1.-desat); c+=shad*(1.-l)*(1.-l); c*=mix(vec3(1.),high,l);
        c=agxE(c); c=pow(max(c,0.),vec3(2.2)); 
        if(hurt>0.){ float e=smoothstep(.05,.62,vv*1.7+.05*sin(time*6.)*hurt); float g=dot(c,vec3(.33)); c=mix(c,vec3(g*.55+.05,g*.08,g*.05),e*hurt*.9); }
        c=mix(c,vec3(1.,.985,.95),flash); c*=1.-fade; c=pow(clamp(c,0.,1.),vec3(1./2.2)); c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy+floor(fract(time)*60.)*vec2(5.588,3.37),vec2(.06711056,.00583715))))*.5+fract(sin(dot(gl_FragCoord.xy+fract(time)*61.,vec2(12.9898,78.233)))*43758.5453)*.5-.5)*grain*(1.-.5*l); gl_FragColor=vec4(c,1.); }`, this.u);
  }
  size(w, h) {
    this.main?.dispose(); this.bl.forEach(t => t.dispose()); this.bl = []; const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, samples: this.samples, depthBuffer: true, stencilBuffer: false, generateMipmaps: false }; this.main = new THREE.WebGLRenderTarget(w, h, o); let a = w >> 1, b = h >> 1; for (let i = 0; i < this.levels && Math.min(a, b) > 6; i++) { this.bl.push(new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, depthBuffer: false })); a >>= 1; b >>= 1; } this.u.px.value.set(1 / w, 1 / h); this.u.asp.value = w / h;
  }
  pass(m, to) { this.tri.material = m; this.r.setRenderTarget(to); this.r.render(this.sc, this.cam); }
  finish(to = null) {
    const r = this.r, ac = r.autoClear; r.autoClear = false; let src = this.main;
    this.bl.forEach((t, i) => { this.mDown.uniforms.t.value = src.texture; this.mDown.uniforms.px.value.set(1 / src.width, 1 / src.height); this.mDown.uniforms.first.value = i ? 0 : 1; this.pass(this.mDown, t); src = t; });
    for (let i = this.bl.length - 1; i > 0; i--) { this.mUp.uniforms.t.value = this.bl[i].texture; this.mUp.uniforms.px.value.set(1 / this.bl[i].width, 1 / this.bl[i].height); this.mUp.uniforms.k.value = .85; this.pass(this.mUp, this.bl[i - 1]); }
    this.u.t.value = this.main.texture; this.u.b.value = this.bl[0]?.texture; this.pass(this.mFin, to); r.setRenderTarget(null); r.autoClear = ac;
  }
}
