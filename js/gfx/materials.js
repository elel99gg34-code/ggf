// Shader patches on top of MeshStandardMaterial:
//  - world surfaces: baked lightmap (irradiance + dominant direction), packed normal/roughness, box-projected reflections
//  - actors, guns: light-probe ambient, rim light, wear
import * as THREE from 'three';

export const G = {   // uniforms shared by every material of the current map
  uTime: { value: 0 }, uLmRange: { value: 1 }, uBoxMin: { value: new THREE.Vector3() }, uBoxMax: { value: new THREE.Vector3() }, uBoxPos: { value: new THREE.Vector3() }, uBoxOn: { value: 0 },
  uDir: { value: null }, uNoise: { value: null }, uCaustic: { value: 0 }, uCausticY: { value: 0 },
  uCaps: { value: Array.from({ length: 20 }, () => new THREE.Vector4(0, -99, 0, .1)) }, uCapN: { value: 0 },          // spheres that darken the ground around bodies
  uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uWet: { value: 0 },          // mirrored view for wet floors at y = 0
};
const noise = /* glsl */`
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.55+vn(p*2.3+7.)*.3+vn(p*5.1+3.)*.15;}`;
const boxProj = /* glsl */`
uniform vec3 uBoxMin,uBoxMax,uBoxPos;uniform float uBoxOn;varying vec3 vWPos;
vec3 boxProject(vec3 r){ if(uBoxOn<.5||any(lessThan(vWPos,uBoxMin-.3))||any(greaterThan(vWPos,uBoxMax+.3))) return r; vec3 a=(uBoxMax-vWPos)/r,b=(uBoxMin-vWPos)/r,m=max(a,b); float d=max(min(min(m.x,m.y),m.z),0.); vec3 q=vWPos+r*d-uBoxPos; return length(q)<1e-4?r:normalize(q); }`;
// reflections only: diffuse ambient always comes from the bake
const patchEnv = s => s.replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace('reflectVec = inverseTransformDirection( reflectVec, viewMatrix );', 'reflectVec = boxProject( inverseTransformDirection( reflectVec, viewMatrix ) );').replace('#ifdef USE_ENVMAP', boxProj + '\n#ifdef USE_ENVMAP'));
const vsWorld = s => s.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;').replace('#include <project_vertex>', '#include <project_vertex>\n{vec4 wp0=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwp0=instanceMatrix*wp0;\n#endif\nvWPos=(modelMatrix*wp0).xyz;}');

/** lightmapped world surface */
export function worldMaterial(def, tex, lm) {
  const o = { color: new THREE.Color(...(def.emit ? [.02, .02, .02] : def.color)), roughness: Math.min(1, def.rough), metalness: def.metal, vertexColors: false, lightMap: lm, lightMapIntensity: 1 };
  if (tex) { o.map = tex.c; o.normalMap = tex.n; o.roughnessMap = tex.n; o.roughness = 1; }
  if (def.emit) { o.emissive = new THREE.Color(...def.emit); }
  if (def.wet) o.defines = { GROUND: 1, PUD0: def.wet[0].toFixed(3), PUD1: def.wet[1].toFixed(3), WETDARK: (def.wet[2] ?? 1).toFixed(2) };
  const defines = o.defines; delete o.defines; const m = new THREE.MeshStandardMaterial(o); if (defines) Object.assign(m.defines, defines); m.normalScale.set(def.nrm ?? 1, def.nrm ?? 1); const rough = def.rough ?? 1;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, G); s.uniforms.uRough = { value: rough };
    s.vertexShader = vsWorld(s.vertexShader);
    s.fragmentShader = patchEnv(s.fragmentShader).replace('#include <common>', `#include <common>\nuniform float uTime,uLmRange,uCaustic,uCausticY,uRough,uReflOn,uWet;uniform sampler2D uDir,uRefl;uniform mat4 uReflM;uniform vec4 uCaps[20];uniform int uCapN;float gWet=0.;\n${noise}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n#ifdef USE_MAP\n{ vec2 q=abs(vWPos.y)*.17+vWPos.xz*.21; float k=fbm(q+vWPos.zx*.07); diffuseColor.rgb*=.80+.42*k;
#ifdef GROUND
 gWet=uWet*smoothstep(.03,.0,abs(vWPos.y))*smoothstep(PUD0,PUD1,fbm(vWPos.xz*.33+3.7)*.75+vn(vWPos.xz*1.9)*.25); diffuseColor.rgb*=1.-.55*gWet*WETDARK;
#endif
 }\n#endif`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=roughness;\n#ifdef USE_ROUGHNESSMAP\nvec3 texN=texture2D(roughnessMap,vRoughnessMapUv).rgb; float lodd=log2(max(length(fwidth(vRoughnessMapUv))*700.,1.)); roughnessFactor=clamp(texN.b*uRough+lodd*.075,.03,1.); roughnessFactor=mix(roughnessFactor,.045,gWet);\n#endif`)
      .replace('#include <emissivemap_fragment>', def.win ? `{ float a=vWPos.x+vWPos.z; float cv=vn(vec2(floor(a*.9),floor(vWPos.y*.34)))*6.28; float cu=.62+.38*sin(a*34.+3.*fbm(vec2(a*2.,vWPos.y*.6))); float op=smoothstep(.35,.55,vn(vec2(a*1.1+cv,vWPos.y*.2))); totalEmissiveRadiance*=mix(cu*.85,1.25-.55*vn(vec2(a*3.,vWPos.y*3.)),op)*(.55+.45*smoothstep(-.2,.8,fract(vWPos.y*.34))); }` : '#include <emissivemap_fragment>')
      .replace('#include <normal_fragment_maps>', `vec3 geoN=normal;\n#ifdef USE_NORMALMAP_TANGENTSPACE\nvec3 mapN=vec3(texN.xy*2.-1.,0.); mapN.xy*=normalScale*(1.-.93*gWet); mapN.z=sqrt(max(.05,1.-dot(mapN.xy,mapN.xy))); normal=normalize(tbn*mapN);\n#endif`)
      .replace('#include <lights_fragment_maps>', `
        vec3 lmE=texture2D(lightMap,vLightMapUv).rgb; lmE*=lmE*uLmRange; vec3 lmD=texture2D(uDir,vLightMapUv).rgb*2.-1.; float lmF=length(lmD);
        vec3 wN=inverseTransformDirection(normal,viewMatrix), wG=inverseTransformDirection(geoN,viewMatrix); vec3 dd=lmD/max(lmF,1e-3);
        float a0=.5+.5*dot(wG,dd), a1=.5+.5*dot(wN,dd); lmE*=mix(1.,clamp(a1/max(a0,.22),.25,2.2),smoothstep(.05,.6,lmF)*.95);
        float lmL=dot(lmE,vec3(.3,.59,.11));
        { float oc=1.; for(int i=0;i<20;i++){ if(i>=uCapN) break; vec3 d=uCaps[i].xyz-vWPos; float d2=dot(d,d); float r=uCaps[i].w; if(d2>9.) continue; float l=sqrt(d2); vec3 dn=d/l; float am=saturate(dot(wG,dn)*.8+.25)*min(1.,r*r/d2); vec3 L=dd; float pr=dot(d,L); float ds=length(d-L*pr); float sh=pr>0.?smoothstep(r*1.9+pr*.45,r*.2,ds)*smoothstep(3.,.4,pr)*lmF:0.; oc*=1.-min(.85,am*.95); oc*=1.-sh*.55; } lmE*=oc; lmL*=oc; }
        if(uCaustic>0.){ vec2 p=vWPos.xz+vWPos.y*vec2(.55,.35); float t=uTime*.55; vec2 w=vec2(fbm(p*1.3+t*.3),fbm(p*1.3-t*.27+9.))*1.6; float c=1.-abs(vn(p*2.2+w+t*.4)*2.-1.); float c2=1.-abs(vn(p*3.1-w-t*.33)*2.-1.); float k=pow(c*c2,5.)*2.4; float below=smoothstep(uCausticY+.05,uCausticY-.05,vWPos.y); float up=smoothstep(uCausticY,uCausticY+1.,vWPos.y)*exp(-max(0.,vWPos.y-uCausticY)*.26)*smoothstep(9.,2.,length(vWPos.xz*vec2(.8,1.))); lmE*=1.+k*(below*1.5+up*1.1)*uCaustic; }
        irradiance+=lmE*PI;
        #if defined(USE_ENVMAP)
        float so=clamp(pow(lmL*2.4,.55),.03,1.15); vec3 spec=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness)*so;
        #ifdef GROUND
        if(uReflOn>.5&&abs(vWPos.y)<.04){ vec4 q=uReflM*vec4(vWPos,1.); vec2 u=q.xy/q.w+(wN.xz-wG.xz)*.10; float lv=clamp(material.roughness*6.5-.25,0.,5.); vec3 rr=textureLod(uRefl,u,lv).rgb; spec=mix(rr,spec,smoothstep(.42,.75,material.roughness)); }
        #endif
        radiance+=spec;
        #endif
        // baked lights also leave a soft highlight
        { vec3 L=normalize((viewMatrix*vec4(dd,0.)).xyz); vec3 Hh=normalize(L+geometryViewDir); float r2=max(material.roughness,.16); float a2=r2*r2*r2*r2; float nh=saturate(dot(normal,Hh)); float dn=nh*nh*(a2-1.)+1.; reflectedLight.directSpecular+=lmE*material.specularColor*(a2/(PI*dn*dn))*saturate(dot(normal,L))*smoothstep(.35,.9,lmF)*.9; }`);
  };
  m.customProgramCacheKey = () => 'world' + (tex ? 1 : 0) + (def.emit ? 1 : 0) + (def.win ? 'w' : '') + (def.wet ? def.wet.join() : ''); return m;
}

/** baked, untextured set dressing: colour, roughness/metal/emission and light all live in vertices */
export function propMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, G); s.vertexShader = vsWorld(s.vertexShader).replace('#include <common>', '#include <common>\nattribute vec3 aMat;attribute vec3 aLit;varying vec3 vMat;varying vec3 vLit;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMat=aMat;vLit=aLit;');
    s.fragmentShader = patchEnv(s.fragmentShader).replace('#include <common>', `#include <common>\nuniform float uLmRange;varying vec3 vMat;varying vec3 vLit;\n${noise}`)
      .replace('#include <roughnessmap_fragment>', 'float gr=fbm(vWPos.xz*3.1+vWPos.y*2.7); float gr2=fbm(vWPos.zy*9.+vWPos.x*7.); diffuseColor.rgb*=.78+.42*gr; float roughnessFactor=clamp(vMat.x+(gr2-.5)*.25+(1.-gr)*.1,.05,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMat.y;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vMat.z*2.6;')
      .replace('#include <lights_fragment_maps>', `vec3 lmE=vLit*vLit*uLmRange; irradiance+=lmE*PI;\n#ifdef USE_ENVMAP\nradiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness)*clamp(pow(dot(lmE,vec3(.3,.59,.11))*2.4,.55),.04,1.15);\n#endif`);
  };
  m.customProgramCacheKey = () => 'prop'; return m;
}

const probeFrag = /* glsl */`
vec3 shN=inverseTransformDirection(normal,viewMatrix); vec3 shE=max(vec3(0.),uSH[0]+(uSH[1]*shN.x+uSH[2]*shN.y+uSH[3]*shN.z)*1.9); irradiance+=shE*PI*AO_TERM;
#ifdef USE_ENVMAP
float so=clamp(pow(dot(uSH[0],vec3(.3,.59,.11))*2.6,.55),.05,1.2); radiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness)*so*AO_TERM;
#endif`;
const mkSH = () => ({ value: [new THREE.Vector3(.4, .4, .4), new THREE.Vector3(), new THREE.Vector3(0, .1, 0), new THREE.Vector3()] });

/** skinned cast members (textured) */
export function actorMaterial(src, own) {
  const m = new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.normalMap, roughnessMap: src.roughnessMap, metalnessMap: src.metalnessMap, roughness: src.roughness, metalness: src.metalnessMap ? 1 : 0, alphaTest: src.alphaTest || 0, side: src.side, alphaToCoverage: (src.alphaTest || 0) > 0 });
  own.uSH ||= mkSH(); own.uRim ||= { value: new THREE.Color(0, 0, 0) }; own.uHit ||= { value: 0 }; own.uFade ||= { value: 0 };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, G, own); s.vertexShader = vsWorld(s.vertexShader);
    s.fragmentShader = patchEnv(s.fragmentShader).replace('#include <common>', `#include <common>\nuniform vec3 uSH[4];uniform vec3 uRim;uniform float uHit,uFade;\n${noise}`)
      .replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif(uFade>0.&&h21(floor(gl_FragCoord.xy))<uFade) discard;')
      .replace('#include <lights_fragment_maps>', probeFrag.replaceAll('AO_TERM', '1.'))
      .replace('#include <opaque_fragment>', `{ float f=pow(1.-saturate(dot(normal,geometryViewDir)),2.6); outgoingLight+=uRim*f; outgoingLight+=vec3(1.,.35,.25)*uHit*(.10+f*.9); }\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'actor' + (m.alphaTest > 0 ? 1 : 0); return m;
}

/** guns and thrown items: vertex colour + AO + wear, probe lit */
export function gunMaterial(own, o = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, transparent: !!o.glass, opacity: 1 }); own.uSH ||= mkSH(); own.uTint ||= { value: new THREE.Vector4(1, 1, 1, 0) }; own.uHeat ||= { value: 0 };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, G, own); s.vertexShader = vsWorld(s.vertexShader).replace('#include <common>', '#include <common>\nattribute vec3 aMat;attribute float aAO;varying vec3 vMat;varying float vAO;varying vec3 vOP;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMat=aMat;vAO=aAO;vOP=position*100.;');
    s.fragmentShader = patchEnv(s.fragmentShader).replace('#include <common>', `#include <common>\nuniform vec3 uSH[4];uniform vec4 uTint;uniform float uHeat;varying vec3 vMat;varying float vAO;varying vec3 vOP;\n${noise}`)
      .replace('#include <roughnessmap_fragment>', `
        float n1=fbm(vOP.zy*.55+vOP.x*.8), n2=fbm(vOP.zy*vec2(.9,7.)+vOP.x*3.), n3=vn(vOP.zy*9.+vOP.xy*7.);
        float isM=step(.5,vMat.y); float scr=smoothstep(.66,.74,n2)*isM; float wood=step(vMat.y,.1)*step(.10,diffuseColor.r)*step(diffuseColor.b*2.2,diffuseColor.r)*step(diffuseColor.r,.5);
        if(wood>.5){ float g=sin((vOP.y*1.7+fbm(vOP.zy*vec2(.10,1.1))*7.)*3.)*.5+.5; diffuseColor.rgb*=.52+.75*g*fbm(vOP.zy*vec2(.5,9.))+.18; }
        diffuseColor.rgb*=.80+.36*n1; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.7+.02,scr*.7);
        float roughnessFactor=clamp(vMat.x+(n1-.5)*.24+(n3-.5)*.10-scr*.10,.04,1.);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMat.y;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vMat.z*5.;')
      .replace('#include <normal_fragment_maps>', `{ vec3 q=vOP*(vMat.y>.5?14.:9.); float e=.35; float a=vn(q.zy+q.x),b=vn(q.zy+vec2(e,0.)+q.x),c=vn(q.zy+vec2(0.,e)+q.x); float k=vMat.x>.6?.16:.035; normal=normalize(normal+(viewMatrix*vec4(0.,(a-c)*k,(a-b)*k,0.)).xyz); }`)
      .replace('#include <lights_fragment_maps>', probeFrag.replaceAll('AO_TERM', '(.12+.88*vAO)'))
      .replace('#include <opaque_fragment>', `${o.lens ? 'diffuseColor.a=.16;' : ''}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'gun' + (o.lens ? 1 : 0); return m;
}

/** pools */
export function waterMaterial(kind) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...G, uEnv: { value: null }, uCol: { value: new THREE.Color(...(kind ? [.10, .30, .20] : [.10, .42, .44])) }, uAmb: { value: 1 } },
    vertexShader: 'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `uniform float uTime,uAmb;uniform vec3 uCol;uniform samplerCube uEnv;uniform vec3 uBoxMin,uBoxMax,uBoxPos;varying vec3 vW;${noise}
      float hh(vec2 p){float t=uTime;return vn(p*1.7+t*.35)*.5+vn(p*3.9-t*.5)*.28+vn(p*8.+vec2(t*.8,-t*.6))*.12;}
      void main(){ vec2 p=vW.xz; float e=.03; float a=hh(p),b=hh(p+vec2(e,0.)),c=hh(p+vec2(0.,e)); vec3 n=normalize(vec3((a-b)*1.1,1.*e*18.,(a-c)*1.1)); vec3 v=normalize(vW-cameraPosition); float f=.04+.96*pow(1.-max(0.,dot(-v,n)),5.); vec3 r=reflect(v,n); r.y=abs(r.y);
        vec3 k1=(uBoxMax-vW)/r,k2=(uBoxMin-vW)/r,m=max(k1,k2); float d=min(min(m.x,m.y),m.z); r=normalize(vW+r*d-uBoxPos); vec3 R=textureCube(uEnv,vec3(-r.x,r.yz)).rgb; gl_FragColor=vec4(mix(uCol*uAmb,R,clamp(f*1.15,0.,1.)),clamp(.42+f*.9,0.,.96)); }`,
  });
}
/** light shaft falling from a skylight */
export function shaftMaterial(col) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: G.uTime, uC: { value: new THREE.Color(...col) } }, vertexShader: 'varying vec2 vU;varying vec3 vW;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `uniform float uTime;uniform vec3 uC;varying vec2 vU;varying vec3 vW;${noise} void main(){ float s=smoothstep(0.,.25,vU.x)*smoothstep(1.,.75,vU.x); float d=fbm(vW.xz*1.1+vec2(uTime*.05,vW.y*.8-uTime*.03)); float near=smoothstep(.4,3.,distance(vW,cameraPosition)); gl_FragColor=vec4(uC*s*pow(1.-vU.y,1.3)*(.35+.9*d)*near,1.); }` });
}
