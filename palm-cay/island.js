'use strict';
/* ---------- sky, sun and time of day ---------- */
const TIMES = [
  {name:'Afternoon', sun:[-.81,.53,-.29], sunCol:[1.0,.846,.66], sunI:4.06,
   zenith:[.084,.205,.385], horizon:[.53,.653,.717], glow:[0.75,0.68,0.5],
   cloudLit:[1.18,1.13,1.06], cloudDark:[0.34,0.46,0.66], exposure:.965, env:.55, fog:[.427,.533,.564], night:0},
  {name:'Golden hour', sun:[0.80,0.24,0.55], sunCol:[1.0,0.62,0.30], sunI:2.9,
   zenith:[0.05,0.14,0.40], horizon:[0.95,0.55,0.29], glow:[1.5,0.72,0.26],
   cloudLit:[1.35,0.76,0.42], cloudDark:[0.24,0.23,0.38], exposure:1.0, env:0.8, fog:[0.78,0.50,0.34], night:0},
  {name:'Sunset', sun:[0.86,0.075,0.50], sunCol:[1.0,0.36,0.14], sunI:2.3,
   zenith:[0.035,0.05,0.21], horizon:[0.92,0.28,0.17], glow:[1.7,0.42,0.12],
   cloudLit:[1.25,0.36,0.26], cloudDark:[0.13,0.08,0.21], exposure:1.12, env:0.95, fog:[0.52,0.22,0.22], night:0},
  {name:'Moonlight', sun:[0.42,0.46,0.78], sunCol:[0.44,0.58,1.0], sunI:0.6,
   zenith:[0.0022,0.0055,0.022], horizon:[0.016,0.030,0.066], glow:[0.07,0.1,0.18],
   cloudLit:[0.085,0.11,0.19], cloudDark:[0.008,0.013,0.028], exposure:1.55, env:1.0, fog:[0.012,0.024,0.052], night:1}
, {name:'Dawn',sun:[-.82,.16,-.54],sunCol:[1.,.65,.38],sunI:2.82,
 zenith:[.036,.115,.31],horizon:[.98,.61,.41],glow:[1.83,.89,.48],cloudLit:[1.31,.86,.65],cloudDark:[.19,.21,.37],
 exposure:1.1,env:.87,fog:[.59,.53,.46],night:0}
];
let timeIndex = TEST && TEST.time!==undefined ? TEST.time : 0;

const skyUniforms = {
  uSunDir:U.uSunDir, uZenith:{value:new THREE.Color()}, uHorizon:{value:new THREE.Color()},
  uGlow:{value:new THREE.Color()}, uCloudLit:{value:new THREE.Color()}, uCloudDark:{value:new THREE.Color()},
  uNight:U.uNight, uNoise:U.uNoise, uCover:{value:0}, uStorm:{value:0}
};
const skyGenMat = new THREE.ShaderMaterial({
  uniforms:skyUniforms, side:THREE.BackSide, depthWrite:false,
  vertexShader:`varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader:`
  uniform vec3 uSunDir,uZenith,uHorizon,uGlow,uCloudLit,uCloudDark; uniform float uNight,uCover,uStorm; uniform sampler2D uNoise;
  varying vec3 vDir;
  float hash(vec3 p){ p=fract(p*0.3183099+vec3(.1,.2,.3)); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
    return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y), f.z); }
  float fbm(vec3 p){ float s=0., a=.5; for(int i=0;i<6;i++){ s+=a*n3(p); p=p*2.03+vec3(1.7,9.2,3.3); a*=.5; } return s; }
  float cumulus(vec3 d){
    float band = smoothstep(.004,.03,d.y)*(1.-smoothstep(.05,.27,d.y));
    float big = fbm(d*vec3(3.2,5.,3.2)+4.);
    float n = fbm(d*vec3(9.,14.,9.));
    return smoothstep(.56,.74, big*.62+n*.46 + band*.12 - d.y*.55)*step(0.001,band);
  }
  float layer(vec3 d){
    vec3 p = vec3(d.x, 0., d.z)/(d.y+.11)*1.35;
    float n = fbm(p + fbm(p*1.7)*.9);
    return smoothstep(mix(.50,.22,uCover),mix(.80,.60,uCover),n)*smoothstep(mix(.02,-.03,uCover),mix(.16,.04,uCover),d.y);
  }
  void main(){
    vec3 d = normalize(vDir);
    float h = max(d.y,0.), s = max(dot(d,uSunDir),0.);
    vec3 col = mix(uHorizon, uZenith, pow(h,.46));
    col += uGlow*(pow(s,7.)*.22 + pow(s,90.)*.5);
    col += uGlow*pow(s,2.)*pow(1.-h,7.)*.4;
    float cover = 0.;
    /* overcast: a solid ceiling behind the broken cloud */
    float lid=uCover*uCover*smoothstep(-.02,.05,d.y);
    if(lid>.01){
      vec3 p=vec3(d.x,0.,d.z)/(d.y+.17);
      float bands=fbm(p*1.15+vec3(3.1,0.,1.7)+fbm(p*.6)*1.4);
      col=mix(col, mix(uCloudDark, uCloudLit, smoothstep(.34,.72,bands)*(.9-.4*uStorm)), lid*.93);
      cover=lid*.93;
    }
    if(d.y>0.){
      float c = layer(d);
      vec3 ds = normalize(d + uSunDir*.07);
      float lit = clamp(.62 + (c - layer(ds))*1.8, 0., 1.);
      vec3 cc = mix(uCloudDark, uCloudLit, lit) + uGlow*pow(s,12.)*(1.-c)*.8;
      col = mix(col, cc*(1.-uStorm*.3*(1.-lit)), c*mix(.88,.8,uCover)); cover = max(cover,c*.8);
      float k = cumulus(d);
      if(k>0. && uCover<.95){
        vec3 dk = normalize(d + normalize(uSunDir+vec3(0.,.6,0.))*.035);
        float l2 = clamp(.45 + (k - cumulus(dk))*1.6 + d.y*2.2 + (fbm(d*38.)-.5)*.7, 0., 1.);
        vec3 kc = mix(uCloudDark*1.05, uCloudLit, l2) + uGlow*pow(s,10.)*.25;
        kc = mix(kc, uHorizon, .28*(1.-smoothstep(.0,.12,d.y)));
        col = mix(col, kc, k*.96*(1.-uCover)); cover = max(cover,k*(1.-uCover));
      }
    } else {
      col = mix(uHorizon, uHorizon*vec3(.24,.34,.35), smoothstep(0.,.35,-d.y));
    }
    if(uNight>.5){
      vec3 g = floor(d*260.);
      float st = step(.9965, hash(g))*hash(g+7.);
      float milk = pow(max(0.,1.-abs(dot(d,normalize(vec3(.3,.5,-.8))))),9.)*fbm(d*14.);
      col += (st*.9 + milk*.035)*vec3(.8,.87,1.)*(1.-cover)*smoothstep(0.,.1,d.y);
    }
    gl_FragColor = vec4(col, cover);
  }`
});
const skyGenScene = new THREE.Scene();
skyGenScene.add(new THREE.Mesh(new THREE.BoxGeometry(10,10,10), skyGenMat));
const skyCube = new THREE.WebGLCubeRenderTarget(TEST?512:1024, {type:THREE.HalfFloatType, generateMipmaps:true, minFilter:THREE.LinearMipmapLinearFilter});
const skyCubeCam = new THREE.CubeCamera(0.1, 100, skyCube);
U.uSkyCube = {value:skyCube.texture};

const skyDome = new THREE.Mesh(new THREE.SphereGeometry(1,32,16), new THREE.ShaderMaterial({
  uniforms:{uSkyCube:U.uSkyCube, uSunDir:U.uSunDir, uSunCol:U.uSunCol, uNight:U.uNight, uNoise:U.uNoise, uGloom:{value:0}, uFlash:{value:0}, uHaze:{value:0}, uHazeCol:{value:new THREE.Color(.40,.49,.45)}},
  side:THREE.BackSide, depthWrite:false, depthTest:true,
  vertexShader:`varying vec3 vDir; void main(){ vDir=position; vec4 p=viewMatrix*vec4(position*100.+cameraPosition,1.); gl_Position=projectionMatrix*p;gl_Position.z=gl_Position.w; }`,
  fragmentShader:`uniform samplerCube uSkyCube; uniform vec3 uSunDir,uSunCol; uniform float uNight,uGloom,uFlash,uHaze; uniform vec3 uHazeCol; uniform sampler2D uNoise; varying vec3 vDir;
  void main(){
    vec3 d=normalize(vDir); vec4 c=textureLod(uSkyCube,d,0.);
    float a=acos(clamp(dot(d,uSunDir),-1.,1.));
    float r=mix(.011,.017,uNight);
    float disk=1.-smoothstep(r*.86,r,a);
    vec3 dcol=uSunCol*26.;
    if(uNight>.5){
      vec3 t=normalize(cross(uSunDir,vec3(0,1,0))), b=cross(t,uSunDir);
      float m=texture(uNoise, vec2(dot(d,t),dot(d,b))*14.+.3).b;
      dcol=vec3(1.5,1.65,1.9)*(.45+.8*m);
    }
    c.rgb+=dcol*disk*(1.-c.a*.93)*(1.-uGloom)*(1.-uGloom);
    c.rgb+=vec3(.42,.50,.78)*uFlash*(.12+c.a*c.a*.8);
    c.rgb=mix(c.rgb, mix(uHazeCol, vec3(.56,.68,.73), smoothstep(0.,.5,d.y)), uHaze*(1.-.5*smoothstep(.2,.9,d.y)));
    gl_FragColor=vec4(c.rgb,1.);
  }`
}));
skyDome.frustumCulled=false; skyDome.renderOrder=100; skyDome.layers.set(1);
scene.add(skyDome);

const jungleAir = {k:0, last:0, fill:new THREE.HemisphereLight(new THREE.Color(.62,.74,.80), new THREE.Color(.13,.11,.065), 0), haze:new THREE.Color(.386,.473,.423), base:new THREE.Color()};
scene.add(jungleAir.fill);
const sun = new THREE.DirectionalLight(0xffffff, 2.5);
sun.castShadow = true;
sun.shadow.mapSize.set(Q().shadow, Q().shadow);
Object.assign(sun.shadow.camera, {left:-55, right:55, top:55, bottom:-55, near:1, far:320});
sun.shadow.camera.layers.enable(1);
sun.shadow.bias = -0.00011; sun.shadow.normalBias = 0.032; sun.shadow.radius = 2;
scene.add(sun, sun.target);
const closeSun=new THREE.DirectionalLight(0xffffff,1);
closeSun.castShadow=true; closeSun.shadow.mapSize.set(2048,2048);
Object.assign(closeSun.shadow.camera,{left:-19,right:19,top:19,bottom:-19,near:1,far:300});
closeSun.shadow.camera.layers.enable(1);closeSun.shadow.camera.updateProjectionMatrix();
closeSun.shadow.bias=-.000055;closeSun.shadow.normalBias=.015;
scene.add(closeSun,closeSun.target);
scene.fog = new THREE.FogExp2(0xffffff, 0.00085);

const pmrem = new THREE.PMREMGenerator(renderer);
let envTarget = null;
function applyTime(i){ timeIndex=i; applySky(); }
/* the sky for the current hour, greyed and darkened by the weather */
function applySky(){
  const t=TIMES[timeIndex], g=weather.gloom, dim=1-.52*weather.storm;
  const grey=(c,base,k)=>{ const l=lum3(base)*k*(g>0?dim:1), m=g*.88; return [lerp(c[0],l*.92,m), lerp(c[1],l*.98,m), lerp(c[2],l*1.07,m)]; };
  U.uSunDir.value.set(...t.sun).normalize();
  U.uNight.value = t.night;
  const zen=grey(t.zenith,t.horizon,.56), hor=grey(t.horizon,t.horizon,.86);
  skyUniforms.uZenith.value.setRGB(...zen);
  skyUniforms.uHorizon.value.setRGB(...hor);
  skyUniforms.uGlow.value.setRGB(...t.glow).multiplyScalar(1-g);
  skyUniforms.uCloudLit.value.setRGB(...grey(t.cloudLit,t.cloudLit,.68));
  skyUniforms.uCloudDark.value.setRGB(...grey(t.cloudDark,t.cloudDark,.82));
  skyUniforms.uCover.value = weather.cloud;
  skyUniforms.uStorm.value = weather.storm;
  skyDome.material.uniforms.uGloom.value = g;
  skyDome.material.uniforms.uFlash.value = 0;
  skyCubeCam.update(renderer, skyGenScene);
  if(envTarget) envTarget.dispose();
  envTarget = pmrem.fromCubemap(skyCube.texture);
  scene.environment = envTarget.texture;
  sun.color.setRGB(...t.sunCol).lerp(new THREE.Color(.75,.8,.9), g);
  scene.fog.color.setRGB(...grey(t.fog,t.horizon,.8)); jungleAir.base.copy(scene.fog.color);
  U.uAmbient.value.setRGB((zen[0]+hor[0])*0.5, (zen[1]+hor[1])*0.5, (zen[2]+hor[2])*0.5);
  jungleAir.haze.copy(scene.fog.color).multiply(new THREE.Color(.56,.61,.65));
  skyDome.material.uniforms.uHazeCol.value.copy(jungleAir.haze);
  wxLight();
}
const sunIntensity = ()=> TIMES[timeIndex].sunI;
/* keep IBL strength in step with the sky */
function envStrength(){ return TIMES[timeIndex].env; }
const shadowAxes=[V3(),V3()];
function updateSun(focus){
  // Fit the projection at startup as well as after a quality change.
  const half=qualityIndex===0?35:qualityIndex===1?46:58, sc=sun.shadow.camera;
  if(!sc.userData.fitted || sc.right!==half){
    sc.left=sc.bottom=-half; sc.right=sc.top=half; sc.updateProjectionMatrix(); sc.userData.fitted=true;
  }
  const texel=2*half/sun.shadow.mapSize.x, L=U.uSunDir.value;
  const right=shadowAxes[0].crossVectors(UP,L).normalize(), up=shadowAxes[1].crossVectors(L,right);
  const target=sun.target.position.set(focus.x,groundH(focus.x,focus.z),focus.z);
  for(const axis of shadowAxes){
    const p=target.dot(axis); target.addScaledVector(axis,Math.round(p/texel)*texel-p);
  }
  sun.position.copy(U.uSunDir.value).multiplyScalar(160).add(sun.target.position);
  U.uFarNear.value=options.shadows?half:3;
  if(closeSun.visible){
    closeSun.color.copy(sun.color);closeSun.intensity=sun.intensity;
    const ct=closeSun.target.position.set(focus.x,groundH(focus.x,focus.z),focus.z);
    const dx=38/2048;for(const axis of shadowAxes){const v=ct.dot(axis);ct.addScaledVector(axis,Math.round(v/dx)*dx-v);}
    closeSun.position.copy(L).multiplyScalar(148).add(ct);
  }
}
/* ---------- weather: one value from Clear (0) to Storm (1) ---------- */
const WX_NAMES = ['Clear','Breezy','Overcast','Rain','Storm'];
/* values at each of the five named stops; anything between is blended */
const WX_TABLE = {
  cloud:[0, .16, .82, .93, 1],              // extra cloud cover
  gloom:[0, .04, .56, .76, 1],              // how much the sun is hidden
  wind: [.55, 1.25, 1.15, 1.75, 3.1],       // sway of everything that grows
  sea:  [.72, 1.06, 1.15, 1.6, 2.6],       // wave height
  chop: [.95, 1.08, 1.1, 1.22, 1.4],      // wave sharpness
  caps: [0, .05, .06, .18, .46],           // extra whitecaps
  surge:[1, 1.08, 1.1, 1.3, 1.75],          // how far the swash runs
  rain: [0, 0, 0, .62, 1],
  storm:[0, 0, 0, 0, 1],
  fog:  [.00135, .0015, .0019, .0040, .0060]
};
const saved = parseFloat(store.get('weather'));
const weather = {target: Number.isFinite(saved) ? clamp(saved,0,1) : 0, value:0, wet:0, flash:0};
weather.value = weather.target;
Object.assign(U, {uRain:{value:0}, uWet:{value:0}, uGloom:{value:0}, uSurge:{value:1}, uFlash:{value:0}, uFoamBias:{value:0}});

function wxAt(v){
  const f=clamp(v,0,1)*4, i=Math.min(3,f|0), t=smooth(0,1,f-i);
  for(const k in WX_TABLE) weather[k]=lerp(WX_TABLE[k][i], WX_TABLE[k][i+1], t);
}
wxAt(weather.value);
weather.wet = weather.rain>.05 ? 1 : 0;
const wxName = v => WX_NAMES[Math.round(clamp(v,0,1)*4)];

const lum3 = c => .2126*c[0]+.7152*c[1]+.0722*c[2];
const windDir = new THREE.Vector2(.67,.74);
let skyState='', skyWait=0, bolt=0, boltClock=4, strike=null;

/* jump straight to a setting (start-up and tests) */
function wxSnap(v){
  weather.target=weather.value=clamp(v,0,1); wxAt(weather.value);
  weather.wet=weather.rain>.05?1:0; skyState=''; wxUpdate(0);
}

function wxUpdate(dt){
  const gap=weather.target-weather.value;
  if(gap) weather.value += Math.abs(gap)<.002 ? gap : clamp(gap, -dt*.55, dt*.55);
  wxAt(weather.value);
  /* ground takes a few seconds to soak and longer to dry */
  const want=weather.rain>.05?1:0;
  weather.wet=clamp(weather.wet + (want>weather.wet ? dt/5 : -dt/25), 0, 1);

  const t=U.uTime.value;
  const gust=1 + (Math.sin(t*.71)*Math.sin(t*1.93+1.3))*(.08+.3*weather.storm);
  U.uWind.value.copy(windDir).multiplyScalar(weather.wind*gust);
  U.uWindT.value+=dt*U.uWind.value.length();
  U.uRain.value=weather.rain; U.uWet.value=weather.wet; U.uGloom.value=weather.gloom;
  U.uSurge.value=weather.surge; U.uFoamBias.value=weather.caps;
  ocean.setSea(weather.sea, CHOP*weather.chop, weather.caps);
  rainFX.update();

  /* the sky is costly to redraw, so only when it has moved, and not every frame */
  const state=weather.cloud.toFixed(2)+weather.gloom.toFixed(2)+weather.storm.toFixed(2);
  skyWait-=dt;
  if(state!==skyState && (dt===0 || skyWait<=0 || weather.value===weather.target)){ skyState=state; skyWait=.3; applySky(); }
  wxLight();

  /* lightning */
  weather.flash=0;
  if(weather.storm>.35){
    boltClock-=dt;
    if(boltClock<0){ boltClock=(3+Math.random()*7)/weather.storm; wxStrike(); }
  }
  if(strike){
    strike.age+=dt;
    const a=strike.age, p=(at,k)=>a<at?0:k*Math.exp(-(a-at)*16);
    weather.flash=Math.min(1,p(0,1)+p(.11,.55)+p(.22,.8));
    boltMesh.visible=a<.3 && weather.flash>.2;
    if(a>.8){ strike=null; boltMesh.visible=false; }
  }
  U.uFlash.value=weather.flash*(1-.55*U.uNight.value);
  flashLight.intensity=weather.flash*(2.0-1.45*U.uNight.value);
}

/* among the trees the air turns thick and green-grey and the shade fills with soft light, as in the study */
function airUpdate(cam){
  const g=groundH(cam.x,cam.z), low=1-smooth(14,45,cam.y-g);
  let f=0; for(const [dx,dz] of [[0,0],[14,0],[-14,0],[0,14],[0,-14]]) f+=forestAt(cam.x+dx,cam.z+dz,coastD(cam.x+dx,cam.z+dz));
  const want=smooth(.1,.7,f/5)*low, now=performance.now(), a=jungleAir.last?clamp((now-jungleAir.last)/900,0,1):1;
  jungleAir.last=now; jungleAir.k+=(want-jungleAir.k)*(Math.abs(want-jungleAir.k)>.6?1:a);
  const k=jungleAir.k*(1-U.uNight.value)*(1-weather.gloom);
  scene.fog.density=lerp(weather.fog,.0055,k);
  scene.fog.color.copy(jungleAir.base).lerp(jungleAir.haze,k);
  jungleAir.fill.intensity=.29*k;
  skyDome.material.uniforms.uHaze.value=k*.21;
}

/* the parts of the light that follow the weather */
function wxLight(){
  const t=TIMES[timeIndex], g=weather.gloom;
  sun.intensity=t.sunI*(1-.88*g);
  const l=lum3(t.sunCol);
  U.uSunCol.value.setRGB(lerp(t.sunCol[0],l,g*.8), lerp(t.sunCol[1],l,g*.8), lerp(t.sunCol[2],l,g*.8)).multiplyScalar(1-.8*g);
  scene.fog.density=weather.fog;
}

/* a jagged bolt somewhere out over the sea, with its thunder to follow */
const flashLight = new THREE.HemisphereLight(0xc4d6ff, 0x3a3c4a, 0);
scene.add(flashLight);
const boltMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({color:new THREE.Color(9,10,14), side:THREE.DoubleSide, fog:false}));
boltMesh.visible=false; boltMesh.frustumCulled=false; fxScene.add(boltMesh);
function wxStrike(){
  const ahead=camera.getWorldDirection(V3()), a=Math.atan2(ahead.z,ahead.x)+(Math.random()-.5)*1.7, d=420+Math.random()*520;
  const base=V3(camera.position.x+Math.cos(a)*d, 0, camera.position.z+Math.sin(a)*d), side=V3(-Math.sin(a),0,Math.cos(a));
  const pos=[];
  const branch=(from,to,wid,n,wander)=>{
    let prev=from.clone();
    for(let i=1;i<=n;i++){
      const p=from.clone().lerp(to,i/n); if(i<n){ p.addScaledVector(side,(Math.random()-.5)*wander); p.y+=(Math.random()-.5)*wander*.4; }
      const w0=wid*(1-.6*(i-1)/n), w1=wid*(1-.6*i/n);
      const q=[prev.clone().addScaledVector(side,-w0), prev.clone().addScaledVector(side,w0), p.clone().addScaledVector(side,w1), p.clone().addScaledVector(side,-w1)];
      for(const k of [0,1,2,0,2,3]) pos.push(q[k].x,q[k].y,q[k].z);
      if(n>8 && i>2 && i<n-2 && Math.random()<.22) branch(p, p.clone().addScaledVector(side,(Math.random()-.5)*150).add(V3(0,-50-Math.random()*60,0)), wid*.4, 6, 22);
      prev=p;
    }
  };
  branch(base.clone().add(V3(0,290,0)).addScaledVector(side,(Math.random()-.5)*70), base, 1.7, 18, 34);
  boltMesh.geometry.dispose(); boltMesh.geometry=new THREE.BufferGeometry();
  boltMesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
  strike={age:0};
  audio.thunder(Math.min(2.6,d/340), 1-(d-420)/900);
}
/* ---------- FFT ocean (Tessendorf, three cascades) ---------- */
const CASCADE_LEN = [181, 43, 9.7];
const CASCADE_CUT = [0, TAU/43*5, TAU/9.7*5, 1e9];
const CHOP = 1.15;

const passScene = new THREE.Scene();
const passCam = new THREE.OrthographicCamera(-1,1,1,-1,0,1);
const passGeo = new THREE.BufferGeometry();
passGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0],3));
const passMesh = new THREE.Mesh(passGeo, null); passMesh.frustumCulled=false; passScene.add(passMesh);
function runPass(mat, target){ passMesh.material=mat; renderer.setRenderTarget(target); renderer.render(passScene, passCam); }

const PASS_VS = `in vec3 position; void main(){ gl_Position=vec4(position.xy,0.,1.); }`;
const PASS_HEAD = `precision highp float; precision highp int; precision highp sampler2D;\n`;
const passMat = (fs, uniforms)=> new THREE.RawShaderMaterial({glslVersion:THREE.GLSL3, vertexShader:PASS_VS,
  fragmentShader:PASS_HEAD+fs, uniforms, depthTest:false, depthWrite:false});

const specMat = passMat(`
uniform sampler2D uH0; uniform float uN, uL, uTime;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
vec2 cm(vec2 a, vec2 b){ return vec2(a.x*b.x-a.y*b.y, a.x*b.y+a.y*b.x); }
vec2 pack(vec2 a, vec2 b){ return vec2(a.x-b.y, a.y+b.x); }
void main(){
  ivec2 id=ivec2(gl_FragCoord.xy);
  vec2 n=vec2(id);
  vec2 kn=vec2(n.x<uN*.5?n.x:n.x-uN, n.y<uN*.5?n.y:n.y-uN);
  vec2 k=kn*6.28318530718/uL; float kl=length(k);
  vec4 h0=texelFetch(uH0,id,0);
  float w=sqrt(9.81*kl)*uTime, c=cos(w), s=sin(w);
  vec2 h=cm(h0.xy,vec2(c,s))+cm(h0.zw,vec2(c,-s));
  vec2 ih=vec2(-h.y,h.x);
  float ik=kl>1e-5?1./kl:0.;
  vec2 dx=ih*k.x*ik, dz=ih*k.y*ik;
  vec2 sx=ih*k.x, sz=ih*k.y;
  vec2 jxx=-h*k.x*k.x*ik, jzz=-h*k.y*k.y*ik, jxz=-h*k.x*k.y*ik;
  o0=vec4(pack(dx,dz), pack(h,jxz));
  o1=vec4(pack(sx,sz), pack(jxx,jzz));
}`, {uH0:{value:null}, uN:{value:256}, uL:{value:1}, uTime:U.uTime});

const fftMat = passMat(`
uniform sampler2D uA, uB; uniform int uN, uSub, uVert;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){
  ivec2 id=ivec2(gl_FragCoord.xy);
  int idx = uVert==1 ? id.y : id.x;
  int half_ = uSub/2;
  int even = (idx/uSub)*half_ + (idx % half_);
  ivec2 pe = uVert==1 ? ivec2(id.x, even) : ivec2(even, id.y);
  ivec2 po = uVert==1 ? ivec2(id.x, even+uN/2) : ivec2(even+uN/2, id.y);
  float a = 6.28318530718*float(idx % uSub)/float(uSub);
  vec2 t=vec2(cos(a),sin(a));
  vec4 e0=texelFetch(uA,pe,0), q0=texelFetch(uA,po,0);
  vec4 e1=texelFetch(uB,pe,0), q1=texelFetch(uB,po,0);
  o0 = e0 + vec4(t.x*q0.x-t.y*q0.y, t.x*q0.y+t.y*q0.x, t.x*q0.z-t.y*q0.w, t.x*q0.w+t.y*q0.z);
  o1 = e1 + vec4(t.x*q1.x-t.y*q1.y, t.x*q1.y+t.y*q1.x, t.x*q1.z-t.y*q1.w, t.x*q1.w+t.y*q1.z);
}`, {uA:{value:null}, uB:{value:null}, uN:{value:256}, uSub:{value:2}, uVert:{value:0}});

// Two Stockham stages per raster pass. Adjacent butterflies share the
// first rotation because their input indices are separated by N/2.
const pairedFFT=passMat(`
uniform sampler2D uA, uB; uniform int uN,uSub,uVert;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
vec4 rotPair(vec4 q,vec2 t){
 return vec4(t.x*q.x-t.y*q.y,t.x*q.y+t.y*q.x,t.x*q.z-t.y*q.w,t.x*q.w+t.y*q.z);
}
vec4 combine(highp sampler2D src,ivec2 p,ivec2 stride,vec2 t,vec2 w){
 vec4 a=texelFetch(src,p,0)+rotPair(texelFetch(src,p+2*stride,0),t);
 vec4 b=texelFetch(src,p+stride,0)+rotPair(texelFetch(src,p+3*stride,0),t);
 return a+rotPair(b,w);
}
void main(){
 ivec2 id=ivec2(gl_FragCoord.xy);
 int idx=uVert==1?id.y:id.x;
 int h=uSub/2;
 int even=(idx/uSub)*h+idx%h;
 int base=(even/h)*(h/2)+even%(h/2);
 ivec2 p=uVert==1?ivec2(id.x,base):ivec2(base,id.y);
 ivec2 stride=uVert==1?ivec2(0,uN/4):ivec2(uN/4,0);
 float a=6.28318530718*float(even%h)/float(h);
 float b=6.28318530718*float(idx%uSub)/float(uSub);
 vec2 t=vec2(cos(a),sin(a)),w=vec2(cos(b),sin(b));
 o0=combine(uA,p,stride,t,w);o1=combine(uB,p,stride,t,w);
}`,fftMat.uniforms);

const dispMat = passMat(`
uniform sampler2D uA, uB, uPrev; uniform float uChop, uDt, uAmp, uCaps;
out vec4 o;
void main(){
  ivec2 id=ivec2(gl_FragCoord.xy);
  vec4 a=texelFetch(uA,id,0), b=texelFetch(uB,id,0);
  float jxx=1.+uAmp*uChop*b.z, jzz=1.+uAmp*uChop*b.w, jxz=uAmp*uChop*a.w;
  float J=jxx*jzz-jxz*jxz;
  float prev=texelFetch(uPrev,id,0).a;
  float foam=max(prev*exp(-uDt*.42), clamp((.66+uCaps-J)*2.1,0.,1.));
  o=vec4(uAmp*uChop*a.x, uAmp*a.z, uAmp*uChop*a.y, foam);
}`, {uA:{value:null}, uB:{value:null}, uPrev:{value:null}, uChop:{value:CHOP}, uDt:{value:0.016}, uAmp:{value:1}, uCaps:{value:0}});

const derivMat = passMat(`
uniform sampler2D uB; uniform float uChop, uAmp; out vec4 o;
void main(){ vec4 b=texelFetch(uB,ivec2(gl_FragCoord.xy),0); o=vec4(uAmp*b.x, uAmp*b.y, uAmp*uChop*b.z, uAmp*uChop*b.w); }`,
{uB:{value:null}, uChop:{value:CHOP}, uAmp:{value:1}});

function gamma(z){
  if(z<0.5) return Math.PI/(Math.sin(Math.PI*z)*gamma(1-z));
  z-=1; const g=[0.99999999999980993,676.5203681218851,-1259.1392167224028,771.32342877765313,-176.61502916214059,12.507343278686905,-0.13857109526572012,9.9843695780195716e-6,1.5056327351493116e-7];
  let x=g[0]; for(let i=1;i<9;i++) x+=g[i]/(z+i);
  const t=z+7.5; return Math.sqrt(2*Math.PI)*Math.pow(t,z+0.5)*Math.exp(-t)*x;
}
const WIND_ANG = Math.atan2(-0.8,-0.35);   // waves roll in toward the bay
function spectrum(kx,kz){
  const k=Math.hypot(kx,kz), g=9.81, U10=6.6, F=90000;
  const wp=22*Math.pow(g*g/(U10*F),1/3), alpha=0.076*Math.pow(U10*U10/(F*g),0.22);
  const w=Math.sqrt(g*k), sig=w<=wp?0.07:0.09;
  const r=Math.exp(-((w-wp)**2)/(2*sig*sig*wp*wp));
  let S=alpha*g*g/w**5*Math.exp(-1.25*(wp/w)**4)*Math.pow(3.3,r);
  const s=clamp(w<=wp?7*Math.pow(w/wp,4):9.8*Math.pow(w/wp,-2.3),0.8,12);
  const th=Math.atan2(kz,kx)-WIND_ANG;
  const D=gamma(s+1)/(2*Math.sqrt(Math.PI)*gamma(s+0.5))*Math.pow(Math.abs(Math.cos(th/2)),2*s);
  S*=D*(g/(2*w))/k;
  S*=Math.exp(-k*k*0.012*0.012);
  if(k>3) S*=1.35;
  return S;
}

class OceanSim{
  setSea(amp, chop, caps){
    this.amp=amp;
    dispMat.uniforms.uAmp.value=derivMat.uniforms.uAmp.value=amp;
    dispMat.uniforms.uChop.value=derivMat.uniforms.uChop.value=chop;
    dispMat.uniforms.uCaps.value=caps;
  }
  constructor(){ this.amp=1; this.N=0; this.targets=[]; this.flip=0; this.probe=[]; this.disp=[null,null,null]; this.deriv=[null,null,null]; }
  setSize(N){
    if(N===this.N) return;
    this.N=N; this.targets.forEach(t=>t.dispose()); this.targets=[];
    const rand=rng(2024);
    const gauss=()=>{ const u=Math.max(1e-9,rand()), v=rand(); const m=Math.sqrt(-2*Math.log(u)); return [m*Math.cos(TAU*v), m*Math.sin(TAU*v)]; };
    const probe=[];
    this.cas=CASCADE_LEN.map((L,c)=>{
      const h=new Float32Array(N*N*2), dk=TAU/L;
      /* draw on the 256 lattice so both sizes share the same large waves */
      for(let m=-128;m<128;m++) for(let n=-128;n<128;n++){
        const g=gauss();
        if(n<=-N/2||n>=N/2||m<=-N/2||m>=N/2||(n===0&&m===0)) continue;
        const kx=n*dk, kz=m*dk, k=Math.hypot(kx,kz);
        if(k<CASCADE_CUT[c]||k>=CASCADE_CUT[c+1]) continue;
        const a=Math.sqrt(spectrum(-kx,-kz))*dk*0.5, i=(((m+N)%N)*N+((n+N)%N))*2;
        h[i]=g[0]*a; h[i+1]=g[1]*a;
      }
      const data=new Float32Array(N*N*4);
      for(let m=0;m<N;m++) for(let n=0;n<N;n++){
        const i=m*N+n, j=((N-m)%N)*N+((N-n)%N);
        data[i*4]=h[i*2]; data[i*4+1]=h[i*2+1]; data[i*4+2]=h[j*2]; data[i*4+3]=-h[j*2+1];
        const kn=n<N/2?n:n-N, km=m<N/2?m:m-N;
        if(c<2 && (km>0||(km===0&&kn>0))){
          const amp=Math.hypot(h[i*2],h[i*2+1])+Math.hypot(h[j*2],h[j*2+1]);
          if(amp>0.002) probe.push({amp,kx:kn*dk,kz:km*dk,w:Math.sqrt(9.81*Math.hypot(kn*dk,km*dk)),a:data[i*4],b:data[i*4+1],c:data[i*4+2],d:data[i*4+3]});
        }
      }
      const h0=new THREE.DataTexture(data,N,N,THREE.RGBAFormat,THREE.FloatType); h0.needsUpdate=true;
      const mk=(type)=>{ const t=new THREE.WebGLMultipleRenderTargets(N,N,2,{depthBuffer:false});
        t.texture.forEach(x=>{ x.type=type; x.minFilter=x.magFilter=THREE.NearestFilter; x.generateMipmaps=false; });
        this.targets.push(t); return t; };
      const out=()=>{ const t=new THREE.WebGLRenderTarget(N,N,{type:THREE.HalfFloatType, depthBuffer:false,
          wrapS:THREE.RepeatWrapping, wrapT:THREE.RepeatWrapping, minFilter:THREE.LinearMipmapLinearFilter, magFilter:THREE.LinearFilter});
        t.texture.generateMipmaps=true; t.texture.anisotropy=ANISO; this.targets.push(t); return t; };
      const type=HAS_FLOAT?THREE.FloatType:THREE.HalfFloatType;
      return {L, h0, ping:mk(type), pong:mk(type), disp:[out(),out()], deriv:out()};
    });
    probe.sort((a,b)=>b.amp-a.amp); this.probe=probe.slice(0,150);
    this.targets.forEach(t=>{ renderer.setRenderTarget(t); renderer.setClearColor(0x000000,0); renderer.clear(); });
  }
  update(dt,hidden=false){
    const N=this.N, stages=Math.log2(N);
    // Stagger three wave bands so that a quick frame never submits three FFTs together.
    // The ocean mesh still runs its visibility query. Pause the 19-pass band
    // updates only after repeated occlusion, then refresh all bands on exposure.
    const valid=this.cas.every(c=>c.valid);
    this.occludedFor=hidden&&valid?(this.occludedFor||0)+dt:0;
    if(this.occludedFor>.16){
      for(const c of this.cas)c.elapsed=Math.min(.12,(c.elapsed||0)+dt);
      return;
    }
    const stagger=(hidden||options.fast)&&valid;
    this.band=((this.band||0)+1)%3;
    this.cas.forEach((c,ci)=>{
      c.elapsed=(c.elapsed||0)+dt;
      if(stagger&&ci!==this.band)return;
      c.valid=true;c.flip=(c.flip||0)^1;
      specMat.uniforms.uH0.value=c.h0; specMat.uniforms.uN.value=N; specMat.uniforms.uL.value=c.L;
      runPass(specMat,c.ping);
      let src=c.ping, dst=c.pong;
      fftMat.uniforms.uN.value=N;
      for(let v=0;v<2;v++) for(let s=1;s<=stages;s++){
        // Retain the final single stage for odd log2 sizes and the original
        // half-float sequence on devices without float render targets.
        const pair=HAS_FLOAT&&s<stages&&this.paired!==false;
        if(pair)s++;
        fftMat.uniforms.uA.value=src.texture[0]; fftMat.uniforms.uB.value=src.texture[1];
        fftMat.uniforms.uSub.value=1<<s; fftMat.uniforms.uVert.value=v;
        runPass(pair?pairedFFT:fftMat,dst); const t=src; src=dst; dst=t;
      }
      dispMat.uniforms.uA.value=src.texture[0]; dispMat.uniforms.uB.value=src.texture[1];
      dispMat.uniforms.uPrev.value=c.disp[c.flip^1].texture; dispMat.uniforms.uDt.value=c.elapsed;c.elapsed=0;
      runPass(dispMat,c.disp[c.flip]);
      derivMat.uniforms.uB.value=src.texture[1];
      runPass(derivMat,c.deriv);
      this.disp[ci]=c.disp[c.flip].texture; this.deriv[ci]=c.deriv.texture;
    });
    renderer.setRenderTarget(null);
  }
  /* CPU copy of the biggest waves, for buoyancy */
  height(x,z,t){
    let y=0;
    for(const p of this.probe){
      const cw=Math.cos(p.w*t), sw=Math.sin(p.w*t);
      const hr=p.a*cw-p.b*sw + p.c*cw+p.d*sw;
      const hi=p.a*sw+p.b*cw - p.c*sw+p.d*cw;
      const ph=p.kx*x+p.kz*z;
      y+=2*(hr*Math.cos(ph)-hi*Math.sin(ph));
    }
    return y*this.amp;
  }
}
const ocean = new OceanSim();

/* ---------- foam texture: cell walls at three scales plus noise ---------- */
const foamTex = (()=>{
  const S=512, data=new Uint8Array(S*S*4);
  const web=(u,v,cells,seed,k)=>{ const w=worley(u,v,cells,seed); return clamp(1-(w[1]-w[0])*k,0,1)*0.82+clamp(w[0],0,1)*0.18; };
  for(let j=0;j<S;j++) for(let i=0;i<S;i++){
    const u=i/S, v=j/S;
    const wu=(u+(fbm(u*7,v*7,3,7)-0.5)*0.085+1)%1, wv=(v+(fbm(u*7+3,v*7+5,3,7)-0.5)*0.085+1)%1;
    const k=(j*S+i)*4;
    data[k]=web(wu,wv,8,61,1.35)*255;
    data[k+1]=web(wu,wv,46,73,1.7)*255;
    data[k+2]=web((wu+0.37)%1,(wv+0.11)%1,19,87,1.5)*255;
    data[k+3]=clamp((fbm(u*5,v*5,5,5)-0.5)*2.1+0.5,0,1)*255;
  }
  return dataTex(data,S,false);
})();

/* ---------- caustics traced from the finest wave cascade ---------- */
const CAUSTIC_L = CASCADE_LEN[2];
const caustics = (()=>{
  let rt=null, mesh=null, gridN=0, res=0, tick=0;
  const mat=new THREE.RawShaderMaterial({glslVersion:THREE.GLSL3, depthTest:false, depthWrite:false, side:THREE.DoubleSide,
    blending:THREE.AdditiveBlending, transparent:true,
    uniforms:{uDeriv:{value:null}, uL:{value:CAUSTIC_L}, uN:{value:256}, uSunDir:U.uSunDir, uDepth:{value:3.6}},
    vertexShader:`precision highp float; precision highp sampler2D;
    in vec3 position; uniform sampler2D uDeriv; uniform float uL,uN,uDepth; uniform vec3 uSunDir;
    out vec2 vOld, vNew;
    void main(){
      vec2 uv=position.xy;
      vec4 s=textureLod(uDeriv, uv+.5/uN, max(log2(uN/192.),0.));
      vec2 slope=s.xy/max(vec2(.35),1.+s.zw);
      vec3 L=normalize(vec3(uSunDir.x*.55, max(uSunDir.y,.45), uSunDir.z*.55));
      vec3 r=refract(-L, normalize(vec3(-slope.x,1.,-slope.y)), .75);
      vec3 r0=refract(-L, vec3(0.,1.,0.), .75);
      vec2 p=uv*uL + (r.xz/-r.y - r0.xz/-r0.y)*uDepth;
      vOld=uv*uL; vNew=p;
      gl_Position=vec4(p/uL*2.-1.,0.,1.);
    }`,
    fragmentShader:`precision highp float; in vec2 vOld, vNew; out vec4 o;
    void main(){
      vec2 ax=dFdx(vOld), ay=dFdy(vOld), bx=dFdx(vNew), by=dFdy(vNew);
      float a=abs(ax.x*ay.y-ax.y*ay.x), b=abs(bx.x*by.y-bx.y*by.x);
      o=vec4(vec3(min(a/max(b,1e-9), 9.)),1.);
    }`
  });
  const cScene=new THREE.Scene();
  function build(n){
    const pos=new Float32Array((n+1)*(n+1)*3), idx=[];
    for(let j=0;j<=n;j++) for(let i=0;i<=n;i++){ const k=(j*(n+1)+i)*3; pos[k]=-.08+i/n*1.16; pos[k+1]=-.08+j/n*1.16; }
    for(let j=0;j<n;j++) for(let i=0;i<n;i++){ const a=j*(n+1)+i; idx.push(a,a+1,a+n+1, a+1,a+n+2,a+n+1); }
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(pos,3)); g.setIndex(idx);
    if(mesh){ cScene.remove(mesh); mesh.geometry.dispose(); }
    mesh=new THREE.Mesh(g,mat); mesh.frustumCulled=false; cScene.add(mesh);
  }
  return {
    setup(r,n){
      if(n!==gridN){ gridN=n; build(n); }
      if(r!==res){ res=r; if(rt) rt.dispose();
        rt=new THREE.WebGLRenderTarget(r,r,{type:THREE.HalfFloatType, depthBuffer:false, wrapS:THREE.RepeatWrapping, wrapT:THREE.RepeatWrapping,
          minFilter:THREE.LinearMipmapLinearFilter, magFilter:THREE.LinearFilter});
        rt.texture.generateMipmaps=true; rt.texture.anisotropy=ANISO; U.uCaustic.value=rt.texture; }
    },
    update(){
      if(qualityIndex===0 && (tick++&1)) return;
      mat.uniforms.uDeriv.value=ocean.deriv[2]; mat.uniforms.uN.value=ocean.N;
      renderer.setRenderTarget(rt); renderer.setClearColor(0x000000,1); renderer.clear();
      renderer.render(cScene,passCam); renderer.setRenderTarget(null);
    },
    get target(){ return rt; }
  };
})();
/* light multiplier on anything under water; averages close to one */
const CAUSTIC_GLSL = NOISE_GLSL + `
uniform sampler2D uCaustic;
vec3 caustic(vec2 p, float depth){
  float lod=clamp(depth*.28+.45,0.,3.6);
  p+=vwarp(p*.085)*3.2+vwarp(p*.029+3.)*9.;
  vec2 a=p/${CAUSTIC_L.toFixed(2)}, b=mat2(.8,-.6,.6,.8)*p/${(CAUSTIC_L*1.71).toFixed(2)}+.37;
  vec2 d=vec2(.00028,.00018)*(1.+depth*.15);
  float bb=texture(uCaustic,b,lod).r;
  vec3 c=vec3(texture(uCaustic,a+d,lod).r, texture(uCaustic,a,lod).r, texture(uCaustic,a-d,lod).r);
  c=c*.62+vec3(bb)*.38;
  float k=smoothstep(.0,.3,depth)*(1.-smoothstep(4.,13.,depth));
  return mix(vec3(1.), .6+pow(max(c,0.),vec3(1.3))*.4, k);
}
`;

/* ---------- ripples spreading from anything that touches the water ---------- */
const RIP_SIZE = 24;
const ripples = (()=>{
  let targets=[], res=0, flip=0, acc=0, queue=[];
  const center=new THREE.Vector2();
  const mat=passMat(`
uniform sampler2D uPrev, uHeightTex; uniform vec2 uShift, uCenter, uHOrigin; uniform float uRes, uSize;
uniform vec4 uStamp[8];
out vec4 o;
void main(){
  vec2 uv=gl_FragCoord.xy/uRes, p=uv+uShift, t=vec2(1./uRes);
  vec2 w=uCenter+(uv-.5)*uSize;
  vec2 c=texture(uPrev,p).rg;
  float sum=texture(uPrev,p+vec2(t.x,0)).r+texture(uPrev,p-vec2(t.x,0)).r+texture(uPrev,p+vec2(0,t.y)).r+texture(uPrev,p-vec2(0,t.y)).r;
  float k=min(.445, pow(uRes/uSize*2.38/60.,2.));
  // Dampen velocity, not the surface elevation. The impulse travels outward.
  float h=c.r+(c.r-c.g)*.966+k*(sum-4.*c.r)-c.r*.0016;
  for(int i=0;i<8;i++){ vec4 s=uStamp[i]; if(s.w==0.) continue; float d=distance(w,s.xy)/s.z; h-=s.w*exp(-d*d*2.2); }
  h*=smoothstep(0.,.04,min(min(uv.x,uv.y),1.-max(uv.x,uv.y)));
  vec2 huv=(w-uHOrigin+.5)/${HN.toFixed(1)};
  vec3 terrain=texture(uHeightTex,huv).rgb;
  bool brook=abs(w.x-542.)<179. && abs(w.y+480.)<336. && terrain.b>.41;
  if(terrain.r>.16&&!brook)h*=.64;
  o=vec4(clamp(h,-.12,.12), c.r, 0., 1.);
}`, {uPrev:{value:null}, uHeightTex:U.uHeightTex, uHOrigin:U.uHOrigin, uShift:{value:new THREE.Vector2()}, uCenter:{value:center}, uRes:{value:256}, uSize:{value:RIP_SIZE},
     uStamp:{value:Array.from({length:8},()=>new THREE.Vector4())}});
  return {
    center,
    get target(){ return targets[flip]; },
    setup(r){
      if(r===res) return; res=r; targets.forEach(t=>t.dispose());
      targets=[0,1].map(()=> new THREE.WebGLRenderTarget(r,r,{type:HAS_FLOAT?THREE.FloatType:THREE.HalfFloatType, depthBuffer:false}));
      if(HAS_FLOAT && !renderer.extensions.get('OES_texture_float_linear')) targets.forEach(t=>t.texture.type=THREE.HalfFloatType);
      targets.forEach(t=>{ renderer.setRenderTarget(t); renderer.setClearColor(0,0); renderer.clear(); });
      renderer.setRenderTarget(null);
    },
    stamp(x,z,radius,strength,delay){ if(queue.length<48) queue.push([x,z,radius,strength,delay||0]); },
    update(x,z,dt){
      acc+=Math.min(dt,.05);
      let steps=Math.min(3, Math.floor(acc*60)); if(!steps) return; acc-=steps/60;
      const tx=RIP_SIZE/res, cx=Math.round(x/tx)*tx, cz=Math.round(z/tx)*tx;
      let sx=(cx-center.x)/RIP_SIZE, sz=(cz-center.y)/RIP_SIZE; center.set(cx,cz);
      mat.uniforms.uRes.value=res;
      const due=[], later=[];
      for(const q of queue){ if(q[4]<=0 && due.length<8) due.push(q); else { q[4]-=steps/60; later.push(q); } }
      for(let s=0;s<steps;s++){
        mat.uniforms.uShift.value.set(s?0:sx, s?0:sz);
        mat.uniforms.uStamp.value.forEach((v,i)=>{ const q=!s&&due[i]; q?v.set(q[0],q[1],q[2],q[3]):v.set(0,0,1,0); });
        mat.uniforms.uPrev.value=targets[flip].texture; flip^=1; runPass(mat,targets[flip]);
      }
      queue=later;
      renderer.setRenderTarget(null);
      waterUniforms.uRipple.value=targets[flip].texture; waterUniforms.uRipRes.value=res;
    }
  };
})();

/* ---------- wake foam that follows the player ---------- */
const WAKE_SIZE = 140, WAKE_RES = 512;
const wakeTargets = [0,1].map(()=> new THREE.WebGLRenderTarget(WAKE_RES,WAKE_RES,{type:THREE.HalfFloatType, depthBuffer:false}));
const wakeMat = passMat(`
uniform sampler2D uPrev; uniform vec2 uShift, uCenter; uniform float uFade, uSize, uRes;
uniform vec4 uSeg[2]; uniform vec2 uStamp[2];
out vec4 o;
float seg(vec2 p, vec2 a, vec2 b){ vec2 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-4),0.,1.); return length(pa-ba*h); }
void main(){
  vec2 uv=gl_FragCoord.xy/uRes, t=vec2(1.2/uRes);
  vec2 p=uv+uShift;
  float v=texture(uPrev,p).r*.64 + .09*(texture(uPrev,p+vec2(t.x,0)).r+texture(uPrev,p-vec2(t.x,0)).r+texture(uPrev,p+vec2(0,t.y)).r+texture(uPrev,p-vec2(0,t.y)).r);
  v=max(v*uFade-.0006,0.);
  vec2 w=uCenter+(uv-.5)*uSize;
  for(int i=0;i<2;i++){
    if(uStamp[i].y<=0.) continue;
    float d=seg(w,uSeg[i].xy,uSeg[i].zw);
    v=max(v, uStamp[i].y*(1.-smoothstep(uStamp[i].x*.2,uStamp[i].x,d)));
  }
  o=vec4(v,0,0,1);
}`, {uPrev:{value:null}, uShift:{value:new THREE.Vector2()}, uCenter:{value:new THREE.Vector2()}, uFade:{value:1}, uSize:{value:WAKE_SIZE}, uRes:{value:WAKE_RES},
     uSeg:{value:[new THREE.Vector4(), new THREE.Vector4()]}, uStamp:{value:[new THREE.Vector2(), new THREE.Vector2()]}});
const wake = { flip:0, center:new THREE.Vector2(), stamps:0,
  stamp(ax,az,bx,bz,radius,strength){
    if(this.stamps>1) return;
    wakeMat.uniforms.uSeg.value[this.stamps].set(ax,az,bx,bz);
    wakeMat.uniforms.uStamp.value[this.stamps].set(radius,strength); this.stamps++;
  },
  update(x,z,dt){
    const tx=WAKE_SIZE/WAKE_RES, cx=Math.round(x/tx)*tx, cz=Math.round(z/tx)*tx;
    wakeMat.uniforms.uShift.value.set((cx-this.center.x)/WAKE_SIZE, (cz-this.center.y)/WAKE_SIZE);
    this.center.set(cx,cz); wakeMat.uniforms.uCenter.value.copy(this.center);
    wakeMat.uniforms.uFade.value=Math.exp(-dt*0.27);
    for(let i=this.stamps;i<2;i++) wakeMat.uniforms.uStamp.value[i].set(0,0);
    wakeMat.uniforms.uPrev.value=wakeTargets[this.flip].texture;
    this.flip^=1; runPass(wakeMat, wakeTargets[this.flip]); this.stamps=0;
    waterUniforms.uWake.value=wakeTargets[this.flip].texture;
  }
};

/* ---------- shore motion shared by water and sand ---------- */
const SHORE_GLSL = `
uniform sampler2D uHeightTex, uNoise; uniform float uTime, uSurge; uniform vec2 uHOrigin;
vec2 terrainInfo(vec2 p){
  vec2 uv=(p-uHOrigin+.5)/${HN.toFixed(1)};
  if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) return vec2(${SEABED.toFixed(1)},-200.);
  // Dissolve the moving height lookup into open sea before its square edge.
  vec2 fromEye=abs(uv-.5);
  float reach=length(fromEye);
  return mix(textureLod(uHeightTex,uv,0.).rg,vec2(-22.,-200.),smoothstep(.344,.492,reach));
}
float swCycle(vec2 p, float d){ return fract((uTime*1.05+.37*sin(uTime*.47+p.y*.071)+.22*sin(p.x*.32+p.y*.24-uTime*.72) - d*.36 - textureLod(uNoise,p*.0045,1.).b*9.)/6.28318); }
float swShape(float c){ return smoothstep(0.,.3,c)*(1.-smoothstep(.3,1.,c)); }
float swashLevel(vec2 p){
  float lobes=textureLod(uNoise,p*.031,0.).b-.5;
  return .0 + (.204+lobes*.106+.031*sin(uTime*.37+p.x*.096))*swShape(swCycle(p,0.))*uSurge;
}
`;
const SURFACE_GLSL = `
uniform sampler2D uDisp0,uDisp1,uDisp2; uniform vec3 uLen; uniform float uN;
uniform sampler2D uRipple; uniform vec2 uRipCenter; uniform float uRipRes;
vec3 casW(float depth){ return vec3(smoothstep(.4,5.5,depth), smoothstep(.15,2.2,depth), .18+.82*smoothstep(0.,.8,depth)); }
vec2 ripUV(vec2 p){ return (p-uRipCenter)/${RIP_SIZE.toFixed(1)}+.5; }
float ripFade(vec2 u){ return smoothstep(0.,.1,min(min(u.x,u.y),1.-max(u.x,u.y))); }
`;

/* ---------- water surface ---------- */
function waterGeometry(SEG=256){
  const  radii=[0]; let r=0;
  while(r<9000){ r+=Math.max(0.11, r*(r<420?0.027:0.07)); radii.push(r); }
  const R=radii.length, pos=new Float32Array(R*SEG*3), sp=new Float32Array(R*SEG), idx=[];
  for(let i=0;i<R;i++) for(let j=0;j<SEG;j++){
    const a=j/SEG*TAU, k=i*SEG+j;
    pos[k*3]=Math.cos(a)*radii[i]; pos[k*3+2]=Math.sin(a)*radii[i];
    sp[k]=Math.max(radii[i]-(radii[i-1]||0), radii[i]*TAU/SEG);
  }
  for(let i=0;i<R-1;i++) for(let j=0;j<SEG;j++){
    const a=i*SEG+j, b=i*SEG+(j+1)%SEG, c=a+SEG, d=b+SEG;
    idx.push(a,b,c, b,d,c);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos,3));
  g.setAttribute('spacing', new THREE.BufferAttribute(sp,1));
  g.setIndex(idx); return g;
}
// Pack two recent impacts and a moving bow. Positions are world-space XZ.
// Short capillary wave fronts on top of the coarser simulated gravity waves.
// All five slots are reused. No extra draw or render target per splash.
const contacts={uFootPulse:{value:Array.from({length:5},()=>new THREE.Vector4(0,0,-30,0))},uRecent:{value:-30}};
let pulseIndex=0;
function footPressure(x,z,power){
  contacts.uFootPulse.value[pulseIndex].set(x,z,U.uTime.value,power);
  pulseIndex=(pulseIndex+1)%5;contacts.uRecent.value=U.uTime.value;
}
const CONTACT_GLSL=`
uniform vec4 uFootPulse[5];
uniform float uRecent;
vec3 contactAt(vec2 point,float clock,vec2 current){
  vec3 sum=vec3(0.);
  if(clock-uRecent>1.43)return sum;
  for(int i=0;i<5;i++){
    vec4 pulse=uFootPulse[i];
    float age=clock-pulse.z;
    if(age<0.||age>1.43)continue;
    vec2 delta=point-pulse.xy-current*age;
    float d=length(delta);
    float x=d-(.12+age*2.22);
    float w=.095+.136*age;
    if(abs(x)>w*2.6)continue;
    float decay=(1.-smoothstep(.21,1.43,age))*pulse.w;
    float packet=exp(-x*x/(w*w))*decay;
    sum.xy+=delta/max(d,.055)*(.24*packet*sin(x*30.));
    sum.z+=packet*(1.-smoothstep(.05,.68,age));
  }
  return sum;
}
`;
const waterUniforms = {...contacts,
  uStrike:{value:[new THREE.Vector4(0,0,10,0),new THREE.Vector4(0,0,10,0)]},
  uAxis:{value:[new THREE.Vector2(0,1),new THREE.Vector2(0,1)]},
  uSwimmer:{value:new THREE.Vector4()},uImmersion:{value:0},
  uDisp0:{value:null}, uDisp1:{value:null}, uDisp2:{value:null},
  uDeriv0:{value:null}, uDeriv1:{value:null}, uDeriv2:{value:null},
  uLen:{value:V3(...CASCADE_LEN)}, uN:{value:256}, uCenter:{value:new THREE.Vector2()},
  uHeightTex:U.uHeightTex, uHOrigin:U.uHOrigin, uNoise:U.uNoise, uTime:U.uTime, uSunDir:U.uSunDir, uSunCol:U.uSunCol,
  uAmbient:U.uAmbient, uNight:U.uNight, uSurge:U.uSurge, uRain:U.uRain, uGloom:U.uGloom, uFlash:U.uFlash, uFoamBias:U.uFoamBias, uSkyCube:U.uSkyCube, uCaustic:U.uCaustic,
  uSceneColor:{value:null}, uSceneDepth:{value:null}, uReflTex:{value:null}, uReflMatrix:{value:new THREE.Matrix4()},
  uHasRefl:{value:1},uSSR:{value:0},uScreenProjection:{value:new THREE.Matrix4()}, uRes:{value:new THREE.Vector2(1,1)}, uNear:{value:camera.near}, uFar:{value:camera.far},
  uUnder:{value:0}, uFogColor:{value:new THREE.Color()}, uSunI:{value:2.5},
  uWake:{value:null}, uWakeCenter:{value:wake.center}, uFoam:{value:foamTex},
  uRipple:{value:null}, uRipCenter:{value:ripples.center}, uRipRes:{value:256},
  uSki:{value:new THREE.Vector4()}, uSkiV:{value:0}
};
const waterMat = new THREE.ShaderMaterial({
  uniforms:waterUniforms, side:THREE.DoubleSide,
  vertexShader: SHORE_GLSL + SURFACE_GLSL + `
  uniform vec4 uStrike[2],uSwimmer;
  uniform vec2 uAxis[2];
  uniform float uImmersion;
  attribute float spacing; uniform vec2 uCenter;
  varying vec3 vWash; varying vec3 vWorld; varying vec2 vP; varying vec4 vInfo; varying vec2 vShore;
  vec3 cascade(sampler2D t, vec2 p, float L, float sp){
    float lod=log2(max(sp*uN/L*1.3,1.));
    return textureLod(t, p/L+.5/uN, lod).xyz;
  }
  void main(){
    vec2 p=position.xz+uCenter;
    vec2 ti=terrainInfo(p); float depth=-ti.x, d=ti.y;
    vec3 w=casW(depth);
    vec3 disp = cascade(uDisp0,p,uLen.x,spacing)*w.x + cascade(uDisp1,p,uLen.y,spacing)*w.y + cascade(uDisp2,p,uLen.z,spacing)*w.z;
    disp *= 1.-smoothstep(900.,2600.,length(position.xz));
    float near=smoothstep(-7.,-1.,d);
    float off=-d;
    float c=swCycle(p,d);
    float win=smoothstep(1.,6.,off)*(1.-smoothstep(11.,24.,off));
    float crest=smoothstep(.02,.3,c)*(1.-smoothstep(.3,.55,c));
    float breaker=crest*crest*win*(.39+.087*sin(uTime*.58+p.y*.27)+.075*sin(p.x*.73-p.y*.34));
    float lvl=swashLevel(p);
    disp.y = mix(disp.y + breaker, lvl + disp.y*.22, near);
    vec2 ru=ripUV(p);
    if(spacing<.6) disp.y+=textureLod(uRipple,ru,0.).r*ripFade(ru)*.6;
    vShore=vec2(terrainInfo(p+vec2(1.5,0.)).y-terrainInfo(p-vec2(1.5,0.)).y, terrainInfo(p+vec2(0.,1.5)).y-terrainInfo(p-vec2(0.,1.5)).y);
    vShore/=max(length(vShore),1e-3);
    vInfo=vec4(depth, d, breaker, swShape(swCycle(p,0.)));
    disp.xz+=vShore*(breaker*(.58+.24*sin(c*6.283)));
    vec3 world=vec3(p.x+disp.x, disp.y, p.y+disp.z);
    vWash=vec3(0.);
    // Use the displaced ocean grid for breaker height, slope and whitewater.
    if(depth>.6 && spacing<1.6){
      for(int i=0;i<2;i++){
        vec4 eventData=uStrike[i];
        if(eventData.z>=3.8)continue;
        vec2 q=world.xz-eventData.xy;
        if(dot(q,q)>400.)continue;
        vec2 axis=uAxis[i];
        float age=eventData.z;
        q-=axis*(.58*age+.46*dot(q,axis));
        float r=max(.01,length(q)),d0=r-.65-age*(3.8-.35*age);
        float amp=eventData.w*(1.-smoothstep(.06,3.8,age))*smoothstep(0.,.13,age);
        float crest=exp(-d0*d0*1.75)*amp;
        float trough=exp(-pow(abs(d0+1.25),2.)*1.38)*amp;
        world.y+=.34*crest-.13*trough;
        vWash.xy+=(q-axis*(.46*dot(q,axis)))/r*(-1.19*d0*crest+.36*(d0+1.25)*trough);
        vWash.z+=crest*.63+amp*.68*(1.-smoothstep(-.7,.72,d0))*exp(min(d0,0.)*.25);
      }
      if(uImmersion>.001){
        vec2 delta=world.xz-uSwimmer.xy,normalDir=vec2(uSwimmer.w,-uSwimmer.z);
        float aft=4.6-dot(delta,uSwimmer.zw);
        if(aft>0. && aft<22.){
          float lateral=dot(delta,normalDir),width=.47+.071*aft;
          float k=(abs(lateral)-.65-.215*aft)/width;
          float energy=uImmersion*smoothstep(0.,2.,aft)*(1.-smoothstep(5.,22.,aft));
          float bow=exp(-k*k)*energy;
          world.y+=.23*bow;
          vWash.xy-=normalDir*sign(lateral)*.46*k*bow/width;
          vWash.z+=.8*bow+.38*energy*smoothstep(4.,9.,aft)*exp(-abs(lateral)*.49);
        }
      }
    }
    vWorld=world; vP=p;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`,
  fragmentShader: SHORE_GLSL + SURFACE_GLSL + CAUSTIC_GLSL + CONTACT_GLSL + `
  uniform sampler2D uDeriv0,uDeriv1,uDeriv2,uSceneColor,uSceneDepth,uReflTex,uWake,uFoam;
  uniform samplerCube uSkyCube; uniform mat4 uReflMatrix;
  uniform vec3 uSunDir,uSunCol,uAmbient,uFogColor; uniform vec2 uRes,uWakeCenter;
  uniform mat4 uScreenProjection; uniform float uSSR,uNear,uFar,uNight,uUnder,uHasRefl,uSunI,uSkiV; uniform vec4 uSki;
  uniform float uRain,uGloom,uFlash,uFoamBias;
  /* expanding rings from raindrops, as surface slope */
  vec2 rainSlope(vec2 p){
    vec2 g=vec2(0.);
    for(int k=0;k<3;k++){
      vec2 q=p*(2.3+float(k)*1.1)+float(k)*vec2(7.3,3.1), id=floor(q), f=fract(q)-.5;
      float h=fract(sin(dot(id,vec2(127.1,311.7)))*43758.5453), age=fract(uTime*(1.3+h*.5)+h*7.);
      vec2 d=f-(vec2(fract(h*13.7),fract(h*29.3))*.5-.25); float r=length(d), w=r-age*.42;
      g+=d/max(r,1e-3)*sin(w*42.)*exp(-w*w*260.)*(1.-age);
    }
    return g;
  }
  varying vec3 vWash; varying vec3 vWorld; varying vec2 vP; varying vec4 vInfo; varying vec2 vShore;
  float linZ(float d){ return uNear*uFar/(uFar-d*(uFar-uNear)); }
  float sceneZ(vec2 uv){ return linZ(textureLod(uSceneDepth,uv,0.).r); }
  float join(float a, float b){ return 1.-(1.-a)*(1.-b); }
  void main(){
    vec3 toCam=cameraPosition-vWorld; float dist=length(toCam); vec3 V=toCam/dist;
    vec3 w=casW(vInfo.x);
    float away=smoothstep(25.,200.,dist);
    vec2 bend=(vwarp(vP*.019)*15.+vwarp(vP*.061+41.)*4.)*away;
    vec4 s0=texture(uDeriv0, (vP+bend)/uLen.x+.5/uN), s1=texture(uDeriv1, (vP+bend)/uLen.y+.5/uN), s2=texture(uDeriv2, (vP+bend*.4)/uLen.z+.5/uN);
    float gustW=mix(1., .25+1.5*vnoise(vP*.014+vec2(uTime*.03,0.)), away);
    s1*=gustW; s2*=2.-gustW;
    float far2=1.-smoothstep(60.,420.,dist);
    vec4 s=s0*w.x + s1*w.y + s2*w.z*(.25+.75*far2);
    /* a finer layer of ripples close to the eye */
    vec4 s3=texture(uDeriv2, vP.yx/(uLen.z*.37)+.31);
    s.xy += s3.xy*.55*(1.-smoothstep(8.,45.,dist));
    vec2 slope=s.xy/max(vec2(.35),1.+s.zw);
    slope*=1.-.6*smoothstep(500.,3000.,dist);

    /* ripples from swimmers and hulls */
    vec2 ru=ripUV(vP); float rf=ripFade(ru), ripH=0.;
    if(rf>0.){
      ripH=texture(uRipple,ru).r*rf;
      float t=1./uRipRes, step2=2.*${RIP_SIZE.toFixed(1)}/uRipRes;
      vec2 g=vec2(texture(uRipple,ru+vec2(t,0.)).r-texture(uRipple,ru-vec2(t,0.)).r, texture(uRipple,ru+vec2(0.,t)).r-texture(uRipple,ru-vec2(0.,t)).r)/step2;
      slope*=1.-clamp(abs(ripH)*22.,0.,.55)*rf;
      slope+=g*rf*2.8;
      if(dist<7.)slope+=contactAt(vP,uTime,vec2(.018,.024)).xy;
    }

    /* churned water behind the jet ski and waders */
    float wk=0.;
    vec2 wuv=(vP-uWakeCenter)/${WAKE_SIZE.toFixed(1)}+.5;
    vec4 churn=texture(uNoise, vP*.19+vec2(uTime*.02,-uTime*.015));
    if(wuv.x>0.&&wuv.y>0.&&wuv.x<1.&&wuv.y<1.) wk=textureLod(uWake,wuv+(churn.ba-.5)*.0085,0.).r;
    if(wk>.01) slope+=(texture(uNoise,vP*.83+vec2(uTime*.11,uTime*.07)).ba-.5)*wk*.55;

    slope+=vWash.xy+min(1.,vWash.z)*(churn.ba-.5)*.43;
    /* the V of the jet ski's wake */
    float arm=0.;
    if(uSkiV>.01){
      vec2 rel=vP-uSki.xy;
      float back=-dot(rel,uSki.zw), sd=dot(rel,vec2(-uSki.w,uSki.z)), side=abs(sd);
      if(back>0. && back<48.){
        float wdt=.55+back*.11;
        float q=(side-.55-back*.33+(churn.b-.5)*2.2+(churn.a-.5)*.7)/wdt;
        float fade=uSkiV*smoothstep(0.,3.5,back)*(1.-smoothstep(6.,48.,back));
        arm=exp(-q*q*1.4)*fade*smoothstep(.22,.74,texture(uNoise,vP*.11-vec2(uTime*.05,0.)).b+(churn.a-.5)*.5);
        float tilt=(-2.*q*exp(-q*q)*.12 + sin(back*2.3-side*3.)*.03*exp(-side*.45))*fade;
        slope+=vec2(-uSki.w,uSki.z)*sign(sd)*tilt;
      }
    }
    if(uRain>.01) slope+=rainSlope(vP)*uRain*.55*(1.-smoothstep(9.,34.,dist));
    if(vInfo.z>.002){
       slope+=vShore*vInfo.z*(.93-1.83*smoothstep(.21,.39,swCycle(vP,vInfo.y)));
    }
    vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
    vec2 uv=gl_FragCoord.xy/uRes;
    float surfZ=1./gl_FragCoord.w;
    vec3 L=uSunDir;

    float lightAmt=uSunI*max(L.y,.08);
    vec3 skyAmb=uAmbient*1.1+vec3(.003);

    if(uUnder>.5){
      /* seen from below: a bright window straight up, mirror outside it */
      vec3 n=-N, I=-V;
      float cosI=clamp(dot(-I,n),0.,1.);
      vec3 k=1.-vec3(1.772,1.777,1.792)*(1.-cosI*cosI);
      vec3 T=refract(I,n,1.333);
      vec3 win=vec3(0.);
      if(k.g>0.){
        vec3 sky=textureLod(uSkyCube, normalize(vec3(T.x,abs(T.y)+.001,T.z)), 0.).rgb;
        vec2 ouv=clamp(uv+N.xz*.09,.001,.999);
        win = sceneZ(ouv)<uFar*.5 ? textureLod(uSceneColor,ouv,0.).rgb : sky;
        win += uSunCol*(pow(max(dot(T,L),0.),900.)*30. + pow(max(dot(T,L),0.),60.)*.7);
      }
      vec3 R=reflect(I,n); R.y=min(R.y,-.04); R=normalize(R);
      float floorY=terrainInfo(vP).x, t=(vWorld.y-floorY)/-R.y;
      floorY=terrainInfo(vP+R.xz*t).x; t=clamp((vWorld.y-floorY)/-R.y,0.,60.);
      vec2 hit=vP+R.xz*t;
      vec3 deep=vec3(.003,.066,.096)*(lightAmt*.8+skyAmb*.6);
      vec3 bed=vec3(.24,.27,.19)*(.75+.5*textureLod(uNoise,hit*.11,0.).b)*caustic(hit,-floorY)*lightAmt*.42*exp(-vec3(.21,.045,.032)*(-floorY+t));
      vec3 mirror=mix(deep,bed,exp(-t*.12));
      vec3 open=smoothstep(vec3(0.),vec3(.22),k);
      float fr=.02+.98*pow(1.-sqrt(max(k.g,0.)),5.);
      vec3 c=mix(mirror, win*.94*(1.-fr)+mirror*fr, open);
      float under=textureLod(uWake,wuv,0.).r*step(0.,wuv.x)*step(wuv.x,1.);
      c=mix(c, vec3(.5,.62,.66)*(lightAmt*.4+skyAmb), clamp(under*.7,0.,.8)*smoothstep(.2,.8,texture(uFoam,vP*.3).r));
      gl_FragColor=vec4(c,1.); return;
    }

    /* ---- what is below the surface ---- */
    float zBase=sceneZ(uv);
    float thick0=max(zBase-surfZ,0.);
    // Project the slope into the camera plane and bound displacement by depth.
    vec2 screenBend=(mat3(viewMatrix)*vec3(-N.x,0.,-N.z)).xy;
    vec2 off=screenBend*vec2(uRes.y/uRes.x,1.)*min(.105,.37*thick0/max(1.,surfZ));
    vec2 ruv=clamp(uv+off,.001,.999);
    float zr=sceneZ(ruv);
    if(zr<surfZ){ ruv=uv; zr=zBase; }
    vec3 refr=textureLod(uSceneColor,ruv,0.).rgb;
    vec3 floorP=cameraPosition+(vWorld-cameraPosition)*(zr/surfZ);
    float path=length(floorP-vWorld);
    float vert=max(vWorld.y-floorP.y,0.);
    vec3 basePt=cameraPosition+(vWorld-cameraPosition)*(zBase/surfZ);
    float thinV=max(vWorld.y-basePt.y,0.);
    vec3 T=exp(-vec3(.385,.097,.069)*(path*.64+vert*.76));
    vec3 shallow=mix(vec3(.011,.193,.164), vec3(.030,.17,.15), uGloom), deepC=mix(vec3(.002,.037,.070), vec3(.006,.024,.032), uGloom);
    vec3 scat=mix(shallow,deepC,smoothstep(1.1,10.5,vert*(1.+.44*(churn.r-.5))));
    scat*=lightAmt*.46+skyAmb*.34;
    vec3 body=refr*T + scat*(1.-T);

    /* light pushing through the wave crests */
    float crestH=clamp(vWorld.y*1.5+.15,0.,1.);
    float sss=pow(max(dot(-V,normalize(vec3(L.x,0.,L.z))),0.),3.)*crestH + crestH*.12;
    body+=vec3(.013,.178,.149)*sss*lightAmt*.34*smoothstep(1.,6.,vert);
    /* air mixed into the wake turns it pale turquoise */
    body=mix(body,vec3(.058,.121,.067)*lightAmt,.67*smoothstep(36.,86.,vInfo.y));float aer=smoothstep(.02,.6,wk);
    body=mix(body, vec3(.07,.46,.43)*(lightAmt*.42+skyAmb*.3), aer*.62);

    /* ---- reflection ---- */
    vec3 R=reflect(-V,N); R.y=abs(R.y)+.012; R=normalize(R);
    float lod=clamp(.3+dist*.0035,0.,3.);
    vec3 refl=textureLod(uSkyCube,R,lod).rgb;
    if(uHasRefl>.5){
      vec4 rp=uReflMatrix*vec4(vWorld.x,0.,vWorld.z,1.);
      vec2 puv=rp.xy/rp.w + N.xz*vec2(.028,.085)/(1.+dist*.018);
      vec4 pr=textureLod(uReflTex,clamp(puv,.001,.999),0.);
      refl=mix(refl, pr.rgb/max(pr.a,.001), pr.a);
    }
    if(uSSR>.5&&dist<65.){
     for(int i=1;i<=16;i++){
       float t=float(i);
       vec4 p=uScreenProjection*vec4(vWorld+R*(.12*t+.11*t*t),1.);
       vec2 tc=p.xy/max(p.w,.001)*.5+.5;
       float edge=max(abs(tc.x-.5),abs(tc.y-.5));
       if(p.w<.3||edge>.498)break;
       float gap=p.w-sceneZ(tc);
       if(gap>0. && gap<.18+.18*t){
         refl=mix(refl,textureLod(uSceneColor,tc,0.).rgb,(1.-smoothstep(.38,.49,edge))*.66*(1.-smoothstep(40.,65.,dist)));break;
       }
     }
    }
    float NoV=max(dot(N,V),0.);
    float F=.02+.98*pow(1.-NoV,5.);
    F=min(F,.74);
    vec3 col=mix(body,refl,F*smoothstep(.0,.05,thinV));

    /* ---- sun: broad highlight plus small sharp glints ---- */
    vec3 H=normalize(V+L);
    float rough=clamp(.07+dist*.0007,.07,.32);
    float a2=rough*rough; a2*=a2;
    float nh=max(dot(N,H),0.);
    float den=nh*nh*(a2-1.)+1.;
    float Dg=a2/(3.14159*den*den);
    float Fs=.02+.98*pow(1.-max(dot(V,H),0.),5.);
    float spec=Dg*Fs/(4.*max(NoV,.12));
    float open=smoothstep(.12,1.4,vert);
    col+=uSunCol*uSunI*min(spec,mix(1.,5.5,open))*step(0.,L.y);
    vec4 g1=texture(uDeriv2, vP/(uLen.z*.19)+vec2(uTime*.013,uTime*.009));
    vec4 g2=texture(uDeriv2, vP.yx/(uLen.z*.29)-vec2(uTime*.011,-uTime*.007));
    vec3 Ng=normalize(N+vec3(-(g1.x+g2.x),0.,-(g1.y+g2.y))*.46);
    float footprint=clamp(length(fwidth(Ng))*.8,0.,1.);
    float glint=pow(max(dot(Ng,H),0.),1100./(1.+10.*footprint))/(1.+10.*footprint)*smoothstep(.86,.985,nh);
    col+=uSunCol*uSunI*glint*4.5*open*(1.-smoothstep(120.,520.,dist))*step(0.,L.y)*(1.-.6*uNight);

    /* ---- foam ---- */
    float dC=terrainInfo(vP).y;
    float offS=-dC;
    float wob=texture(uNoise,vP*.043).b-.5, wob2=texture(uNoise,vP*.17+.4).b-.5;
    float c=swCycle(vP, dC + wob*3.2 + wob2*1.1);
    float win=smoothstep(.6,2.2,offS)*(1.-smoothstep(7.,12.,offS));
    float crestLine=smoothstep(.2,.29,c)*(1.-smoothstep(.31,.44,c));
    float trail=smoothstep(.3,.36,c)*(1.-smoothstep(.36,.95,c));
    float breakers=win*join(crestLine*.93, trail*.46)*(1.+uFoamBias*.8);
    /* leading edge of the swash and the lace it drags behind */
    float c0=swCycle(vP,0.);
    float rising=1.-smoothstep(.28,.6,c0);
    float bead=(1.-smoothstep(.006,.034+.03*(wob2+.5),thinV))*(.62+.34*rising);
    float sheet=(1.-smoothstep(.03,.19+.14*(wob+.5),thinV))*(.3+.3*rising)*smoothstep(-9.,-1.,dC);
    float caps=texture(uDisp0, vP/uLen.x+.5/uN).a*w.x*.95 + texture(uDisp1, vP/uLen.y+.5/uN).a*w.y*.4;
    caps=smoothstep(.06,.75,caps)*.85*(1.-smoothstep(250.,900.,dist))*smoothstep(.3,.75,churn.a+.2);
    float wakeCov=smoothstep(.015,1.05,wk)*.8*clamp(.35+1.3*texture(uNoise,vP*.23+uTime*.02).b,0.,1.);
    // Freshwater flowing through the swash breaks the continuous foam line.
    vec2 outlet=vP-vec2(686.,-152.);
    float streamPlume=(1.-smoothstep(1.6,4.3,abs(outlet.x-.25*outlet.y+.56*wob)))*
      smoothstep(-13.,-5.,outlet.y)*(1.-smoothstep(1.,14.,outlet.y));
    breakers*=1.-.83*streamPlume;
    sheet*=1.-.88*streamPlume;
    bead*=1.-.8*streamPlume;
    float cov=join(join(breakers, sheet), join(caps, join(wakeCov, arm*.42)));
    /* wind rows of spume torn off the crests in a gale */
    if(uFoamBias>.08){
      float streak=smoothstep(.56,.80,texture(uNoise,vec2(dot(vP,vec2(.8,.6))*.011, dot(vP,vec2(-.6,.8))*.085)+vec2(uTime*.012,0.)).b);
      cov=join(cov, streak*smoothstep(.08,.25,uFoamBias)*.4*smoothstep(1.,4.,vInfo.x));
    }

    vec2 fp=vP - vShore*(swShape(c0)*1.5+.52*sin(6.283*c))*smoothstep(-14.,-1.,dC) + N.xz*.36;
    fp+=.16*churn.rg+streamPlume*vec2(.06,.21)*sin(uTime*2.6+outlet.y*.28);
    float l1=texture(uFoam,fp*.17+vec2(uTime*.006,uTime*.004)).r;
    float l2=texture(uFoam,fp.yx*.37-vec2(uTime*.009,uTime*.007)).b;
    float lace=l1*.62+l2*.38;
    // Open up the prop wash into ribbons instead of a solid white stripe.
    cov*=1.-.46*wk*(1.-smoothstep(.27,.72,l2+.34*(churn.a-.5)));
    float residue=smoothstep(.2,.52,c)*(1.-smoothstep(.52,.97,c))*win;
    cov=join(cov,residue*.47*smoothstep(.24,.68,l2));
    // Break up the swash into discontinuous tongues and patchy backwash.
    float edge=(1.-smoothstep(9.,19.,abs(dC)));
    float breakup=clamp(.49+1.18*wob+.83*wob2+.49*(churn.b-.5),0.,1.);
    cov*=1.-edge*(1.-breakup)*.49;
    float plume=clamp(vWash.z*(.66+.81*churn.b+.51*(l2-.5)),0.,1.);
    cov=join(cov,plume);
    float th=1.-cov;
    float foam=smoothstep(th-.05, th+.26, lace)*smoothstep(.02,.16,cov);
    foam*=.66+.46*texture(uFoam,fp*.9).g;
    foam=max(foam, bead*smoothstep(.12,.55,texture(uFoam,fp*.55).b+bead*.2)*.92);
    float headSurf=(1.-smoothstep(260.,350.,length(vP-vec2(1510.,1140.))))*(1.-smoothstep(7.,15.,abs(dC)));
    float wash=smoothstep(.22,.76,.53*l1+.27*l2+.20*(wob2+.5));
    foam*=1.-headSurf*(.69-.44*wash);
    foam*=1.-edge*(.39-.36*breakup);
    foam=max(foam,plume*(.32+.58*lace));
    foam=clamp(foam,0.,.87);
    vec3 foamCol=vec3(.66,.70,.71)*(uSunCol*lightAmt*(.36+.2*max(dot(N,L),0.)) + skyAmb*.72);
    foamCol*=.86+.2*lace;
    col=mix(col,foamCol,foam);
    col+=vec3(.0,.075,.11)*uNight*(1.-uGloom)*foam*(.55+.45*sin(uTime*2.+vP.x*.7+vP.y*.9));

    col*=1.+clamp(ripH*4.,-.14,.22);
    col+=vec3(.20,.25,.40)*uFlash*(.08+F*.6+foam*.5);

    /* thin glassy film where the water ends */
    float film=smoothstep(.002,.012,thinV)*(1.-smoothstep(.014,.05,thinV));
    col+=refl*film*.1*(1.-foam);
    col=mix(textureLod(uSceneColor,uv,0.).rgb*.86, col, smoothstep(0.,.022,thinV));

    /* ---- haze toward the horizon ---- */
    float fg=1.-exp(-pow(dist*mix(.00075,.0042,uRain),2.));
    vec3 hz=textureLod(uSkyCube,normalize(vec3(-V.x,.012,-V.z)),3.).rgb;
    col=mix(col, mix(uFogColor,hz,smoothstep(150.,900.,dist)), fg);
    gl_FragColor=vec4(col,1.);
  }`
});
const seaGrid=waterGeometry(),smallSeaGrid=waterGeometry(112);
const water = new THREE.Mesh(seaGrid, waterMat);
water.frustumCulled = false;
fxScene.add(water);

/* height of the water as drawn, for physics */
function waterHeight(x,z){
  // Use the same surface as the rendered spring. The stream margin extends
  // slightly into the dry bank so crossing the waterline stays continuous.
  if(z< -156&&runMargin(x,z)<.82)return runLevel(z+800);
  const depth=-groundH(x,z), a=smooth(0.4,5.5,depth), d=coastD(x,z);
  const open=ocean.height(x,z,U.uTime.value)*a;
  return lerp(open,.07,smooth(-7,-1,d));
}
/* ---------- sand that keeps impressions until the waves take them ---------- */
const DEF_SIZE = 24;
const deform = (()=>{
  let targets=[], res=0, flip=0, queue=[], fresh=true;
  const center=new THREE.Vector2();
  const mat=passMat(SHORE_GLSL + `
uniform sampler2D uPrev; uniform vec2 uShift, uCenter; uniform float uRes, uSize, uDt;
uniform vec4 uA[10], uB[10];
out vec4 o;
float ell(vec2 p, vec2 c, vec2 r){ return length((p-c)/r); }
void main(){
  vec2 uv=gl_FragCoord.xy/uRes, pv=uv+uShift;
  float v = (pv.x<0.||pv.y<0.||pv.x>1.||pv.y>1.) ? 0. : texture(uPrev,pv).r;
  vec2 w=uCenter+(uv-.5)*uSize;
  float h=terrainInfo(w).x;
  float washed=1.-smoothstep(swashLevel(w)-.006, swashLevel(w)+.014, h);
  v*=exp(-uDt*(1./75. + washed*3.2));
  for(int i=0;i<10;i++){
    vec4 a=uA[i], b=uB[i]; if(b.y==0.) continue;
    vec2 d=w-a.xy; if(dot(d,d)>.36) continue;
    float mask, rim;
    if(a.w<.5){
      vec2 p=vec2(dot(d,vec2(cos(a.z),-sin(a.z))), dot(d,vec2(-sin(a.z),-cos(a.z))))/b.x;
      p.x*=b.z;
      float ball=ell(p,vec2(0.,.045),vec2(.056,.07)), heel=ell(p,vec2(-.004,-.088),vec2(.044,.052)), arch=ell(p,vec2(.018,-.02),vec2(.03,.075));
      float body=min(min(ball,heel),arch);
      mask=1.-smoothstep(.72,1.18,body);
      mask*=.82+.18*smoothstep(1.3,.2,heel);
      for(int t=0;t<5;t++){ float ft=float(t);
        float toe=ell(p, vec2(-.036+ft*.019, .136-ft*ft*.0022-ft*.004), vec2(.0125-ft*.0012,.0165-ft*.0018));
        mask=max(mask,(1.-smoothstep(.7,1.35,toe))*.8); }
      rim=exp(-pow((body-1.42)*3.2,2.));
    }else{
      float e=length(d)/b.x;
      mask=1.-smoothstep(.35,1.15,e); rim=exp(-pow((e-1.3)*3.4,2.));
    }
    if(mask>.02) v=min(v, mix(v, -b.y, mask));
    else if(v>-.002) v=max(v, rim*b.y*.3*(.6+.8*textureLod(uNoise,w*2.3,0.).a));
  }
  o=vec4(v,0.,0.,1.);
}`, {uPrev:{value:null}, uHeightTex:U.uHeightTex, uHOrigin:U.uHOrigin, uSurge:U.uSurge, uNoise:U.uNoise, uTime:U.uTime, uShift:{value:new THREE.Vector2()}, uCenter:{value:center},
     uRes:{value:1024}, uSize:{value:DEF_SIZE}, uDt:{value:0},
     uA:{value:Array.from({length:10},()=>new THREE.Vector4())}, uB:{value:Array.from({length:10},()=>new THREE.Vector4())}});
  return {
    center,
    setup(r){
      if(r===res) return; res=r; targets.forEach(t=>t.dispose()); fresh=true;
      targets=[0,1].map(()=> new THREE.WebGLRenderTarget(r,r,{type:THREE.HalfFloatType, depthBuffer:false}));
      targets.forEach(t=>{ renderer.setRenderTarget(t); renderer.setClearColor(0,0); renderer.clear(); });
      renderer.setRenderTarget(null);
      terrainU.uDefTexel.value=1/r;
    },
    foot(x,z,yaw,side,depth,scale){ if(options.tracks&&queue.length<30) queue.push([x,z,yaw,0, scale||1, depth, side]); },
    dent(x,z,radius,depth){ if(options.tracks&&queue.length<30) queue.push([x,z,0,1, radius, depth, 1]); },
    update(x,z,dt){
      if(!dt) return;
      const tx=DEF_SIZE/res, cx=Math.round(x/tx)*tx, cz=Math.round(z/tx)*tx;
      mat.uniforms.uShift.value.set(fresh?2:(cx-center.x)/DEF_SIZE, fresh?2:(cz-center.y)/DEF_SIZE);
      center.set(cx,cz); fresh=false;
      mat.uniforms.uRes.value=res; mat.uniforms.uDt.value=dt;
      for(let i=0;i<10;i++){
        const q=queue[i];
        if(q){ mat.uniforms.uA.value[i].set(q[0],q[1],q[2],q[3]); mat.uniforms.uB.value[i].set(q[4],q[5],q[6],0); }
        else mat.uniforms.uB.value[i].set(1,0,1,0);
      }
      queue=queue.slice(10);
      mat.uniforms.uPrev.value=targets[flip].texture; flip^=1; runPass(mat,targets[flip]);
      terrainU.uDef.value=targets[flip].texture;
      renderer.setRenderTarget(null);
    }
  };
})();
/* ---------- sand, soil and rock ---------- */
function normalsFrom(H,S,k){
  const out=new Float32Array(S*S*2);
  for(let j=0;j<S;j++) for(let i=0;i<S;i++){
    const at=(a,b)=>H[((b+S)%S)*S+((a+S)%S)];
    const nx=(at(i-1,j)-at(i+1,j))*k, ny=(at(i,j-1)-at(i,j+1))*k, l=Math.hypot(nx,ny,1);
    out[(j*S+i)*2]=nx/l; out[(j*S+i)*2+1]=ny/l;
  }
  return out;
}
/* rg: wind ripples, ba: trampled lumps */
const sandTex = (()=>{
  const S=512, R=new Float32Array(S*S), L=new Float32Array(S*S), r=rng(91);
  for(let j=0;j<S;j++) for(let i=0;i<S;i++){
    const u=i/S, v=j/S;
    const warp=(fbm(u*4,v*4,4,4)-0.5)*3.0 + (fbm(u*11,v*11,3,11)-0.5)*0.9;
    const p=((v*12+u*2+warp)%1+1)%1;
    const ripple=p<0.68 ? Math.sin(p/0.68*Math.PI/2) : Math.cos((p-0.68)/0.32*Math.PI/2);
    R[j*S+i]=ripple*(0.35+1.2*fbm(u*6+2,v*6+7,3,6))*2.8 + fbm(u*48,v*48,3,48)*1.6;
    L[j*S+i]=(fbm(u*22,v*22,4,22)-0.5)*7;
  }
  /* shallow hollows with a thrown-up edge, like old scuffs */
  for(let k=0;k<620;k++){
    const cx=r()*S, cy=r()*S, rx=5+Math.pow(r(),2)*20, ry=rx*(1+r()*.9), a=r()*TAU, c=Math.cos(a), s=Math.sin(a), amp=1.5+rx*.17;
    const R2=Math.ceil(ry*1.5);
    for(let y=-R2;y<=R2;y++) for(let x=-R2;x<=R2;x++){
      const px=(x*c+y*s)/rx, py=(-x*s+y*c)/ry, d=Math.sqrt(px*px+py*py); if(d>1.5) continue;
      const i=((Math.round(cx)+x)%S+S)%S, j=((Math.round(cy)+y)%S+S)%S;
      L[j*S+i]+= d<1 ? -amp*Math.pow(1-d*d,1.5)*.8 : amp*.22*Math.sin((d-1)*TAU);
    }
  }
  const nr=normalsFrom(R,S,0.7), nl=normalsFrom(L,S,0.55), data=new Uint8Array(S*S*4);
  for(let i=0;i<S*S;i++){ data[i*4]=(nr[i*2]*.5+.5)*255; data[i*4+1]=(nr[i*2+1]*.5+.5)*255; data[i*4+2]=(nl[i*2]*.5+.5)*255; data[i*4+3]=(nl[i*2+1]*.5+.5)*255; }
  return dataTex(data,S,false);
})();
/* individual grains: rg normal, b tone, a height */
const grainTex = (()=>{
  const S=512, H=new Float32Array(S*S), T=new Float32Array(S*S);
  const layer=(cells,seed,keep,hAmp,toneAmp)=>{
    for(let j=0;j<S;j++) for(let i=0;i<S;i++){
      const x=i/S*cells, y=j/S*cells, xi=Math.floor(x), yi=Math.floor(y);
      let best=9, id=0;
      for(let b=-1;b<=1;b++) for(let a=-1;a<=1;a++){
        const cx=xi+a, cy=yi+b, wx=(cx+cells)%cells, wy=(cy+cells)%cells;
        const dx=cx+hash3(wx,wy,seed)-x, dy=cy+hash3(wx,wy,seed+1)-y, d=Math.hypot(dx,dy);
        if(d<best){ best=d; id=hash3(wx,wy,seed+2); }
      }
      if(id>keep) continue;
      const dome=Math.max(0,1-Math.pow(best/.74,2));
      const h=Math.sqrt(dome)*hAmp*(.55+.9*((id*37.1)%1));
      const k=j*S+i;
      if(h>H[k]){
        H[k]=h;
        const v=(id*91.7)%1;
        T[k]= v>.955 ? .46 : v<.06 ? -.36 : (v-.5)*toneAmp;
        T[k]-= (1-dome)*.14;
      }
    }
  };
  layer(150,5,1,1.4,.3); layer(84,17,.62,2.3,.34); layer(30,29,.11,4.6,.4);
  const n=normalsFrom(H,S,0.62), data=new Uint8Array(S*S*4);
  for(let i=0;i<S*S;i++){ data[i*4]=(n[i*2]*.5+.5)*255; data[i*4+1]=(n[i*2+1]*.5+.5)*255; data[i*4+2]=clamp(T[i]+.5,0,1)*255; data[i*4+3]=clamp(H[i]/4.6,0,1)*255; }
  return dataTex(data,S,false);
})();

const litMats = [];
const lit = m => { litMats.push(m); return m; };
const blackTex = (()=>{ const t=new THREE.DataTexture(new Uint8Array([0,0,0,0]),1,1,THREE.RGBAFormat); t.needsUpdate=true; return t; })();
const terrainU = {
  uDef:{value:blackTex}, uDefCenter:{value:deform.center}, uDefTexel:{value:1/1024}, uAO:{value:blackTex}, uAOHalf:{value:150},
  uReflTex:{value:blackTex}, uReflMatrix:waterUniforms.uReflMatrix, uWetRefl:{value:0}, uCan:{value:new THREE.Vector2(900,1400)}, uCanAmt:{value:1}
};

/* the jungle floor: soil, fallen leaves and twigs, painted once and wrapped */
const litterTex = canvasTex(1024,1024,(c,w,h)=>{
  const r=rng(91);
  c.fillStyle='#3b2c1b'; c.fillRect(0,0,w,h);
  for(let i=0;i<9000;i++){ const v=r(); c.fillStyle=v<.45?'rgba(20,14,8,.6)':(v<.8?'rgba(108,82,50,.5)':'rgba(158,132,92,.45)');
    c.beginPath(); c.ellipse(r()*w,r()*h,1+r()*5,1+r()*3.5,r()*3,0,TAU); c.fill(); }
  const wrap=(x,y,fn)=>{ for(const ox of x<90?[0,w]:(x>w-90?[0,-w]:[0])) for(const oy of y<90?[0,h]:(y>h-90?[0,-h]:[0])) fn(x+ox,y+oy); };
  const twig=(n,wid,col)=>{ for(let i=0;i<n;i++){ const x=r()*w, y=r()*h, a=r()*TAU, l=30+r()*90, k=r()-.5;
    wrap(x,y,(px,py)=>{ c.strokeStyle=col; c.lineWidth=wid; c.beginPath(); c.moveTo(px,py); c.quadraticCurveTo(px+Math.cos(a+k)*l*.5,py+Math.sin(a+k)*l*.5,px+Math.cos(a)*l,py+Math.sin(a)*l); c.stroke(); }); } };
  twig(90,5,'rgba(38,24,12,.9)');
  for(let i=0;i<1500;i++){
    const x=r()*w, y=r()*h, a=r()*TAU, len=26+r()*44, wid=len*(.22+r()*.14), v=r(), late=i/1500;
    const hsl= v<.55?[24+r()*14,28+r()*18,16+r()*13] : v<.68?[38+r()*10,36+r()*16,27+r()*13] : v<.96?[68+r()*34,34+r()*18,15+r()*12] : [16+r()*10,42,22+r()*9];
    const s=rng(i+7);
    wrap(x,y,(px,py)=>{ c.fillStyle='rgba(8,5,2,.34)'; c.beginPath(); c.ellipse(px+Math.cos(a)*len*.55+4,py+Math.sin(a)*len*.55+5,len*.46,wid*.8,a,0,TAU); c.fill();
      paintLeaf(c,px,py,a,len,wid,hsl[0],hsl[1],hsl[2]*(.72+late*.34),rng(i+7)); });
  }
  twig(150,2.4,'rgba(70,48,26,.9)'); twig(60,1.6,'rgba(150,120,80,.8)');
});

const terrainMat = lit(new THREE.MeshStandardMaterial({color:0xffffff, roughness:0.95, metalness:0}));
terrainMat.onBeforeCompile = sh=>{
  sh.uniforms.uStoneAir=U.uAmbient;
  Object.assign(sh.uniforms,rootField.uniforms, surfaces,visual,{uLitter:{value:litterTex}, uRainW:U.uRain, uWetW:U.uWet, uSurge:U.uSurge, uHeightTex:U.uHeightTex, uHOrigin:U.uHOrigin, uNoise:U.uNoise, uTime:U.uTime, uSandTex:{value:sandTex}, uGrain:{value:grainTex}, uFoam:{value:foamTex},
    uSunDir:U.uSunDir, uSunCol:U.uSunCol, uNight:U.uNight, uCaustic:U.uCaustic, uSkyCube:U.uSkyCube}, terrainU);
  sh.vertexShader = 'attribute vec3 aInfo; uniform vec2 uCan; uniform float uCanAmt; varying vec3 vInfo; varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n vInfo=aInfo; transformed.y+=aInfo.z*uCanAmt*smoothstep(uCan.x,uCan.y,distance(cameraPosition.xz,position.xz));').replace('#include <project_vertex>',
    '#include <project_vertex>\n vWP=(modelMatrix*vec4(transformed,1.)).xyz; vWN=normalize(mat3(modelMatrix)*objectNormal);');
  sh.fragmentShader = scanShader+`uniform vec3 uStoneAir; varying vec3 vWP; varying vec3 vWN; varying vec3 vInfo; uniform vec2 uCan; uniform float uCanAmt;
    uniform sampler2D uSandTex,uGrain,uFoam,uDef,uAO,uReflTex; uniform samplerCube uSkyCube; uniform mat4 uReflMatrix;
    uniform vec3 uSunDir,uSunCol; uniform float uNight,uDefTexel,uAOHalf,uWetRefl,uRainW,uWetW; uniform vec2 uDefCenter;
    uniform sampler2D uRoots; uniform vec2 uRootPos; uniform float uRootPower;uniform float uFine;uniform sampler2D uLitter;
    ` + SHORE_GLSL + CAUSTIC_GLSL + GRASS_GLSL + sh.fragmentShader
    .replace('#include <map_fragment>', `
      vec2 xz=vWP.xz; float h=vWP.y;
      /* bend the lookups so the noise tile never shows as a grid */
      vec2 wob=vwarp(xz*.027)*1.3+vwarp(xz*.101+13.)*.35;
      vec4 n1=texture(uNoise,xz*.0093+wob*.22), n3=texture(uNoise,xz*.43+wob*1.7);
      vec4 n2=vec4(vfbm(xz*.21+wob*2.), vfbm(xz*.17+31.), vfbm(xz*.26+wob*2.+57.), vfbm(xz*.31+83.));
      float slope=1.-vWN.y;
      vec3 Vd=normalize(cameraPosition-vWP);
      float viewD=length(cameraPosition-vWP);
      /* the small noise tile is only for close by; further off it would show as a grid */
      n3=mix(n3, vec4(.5), smoothstep(10.,32.,viewD));
      float nearG=1.-smoothstep(4.,14.,viewD), midG=1.-smoothstep(12.,42.,viewD);

      /* impressions: parallax, slope and a short shadow ray toward the sun */
      float D=0., sunSh=0.; vec2 dGrad=vec2(0.);
      vec2 duv=(xz-uDefCenter)/${DEF_SIZE.toFixed(1)}+.5;
      if(min(duv.x,duv.y)>.01 && max(duv.x,duv.y)<.99 && h>-.6){
        D=textureLod(uDef,duv,0.).r;
        duv+=Vd.xz/max(Vd.y,.35)*D/${DEF_SIZE.toFixed(1)};
        D=textureLod(uDef,duv,0.).r;
        float e=uDefTexel*1.2;
        dGrad=vec2(textureLod(uDef,duv+vec2(e,0.),0.).r-textureLod(uDef,duv-vec2(e,0.),0.).r,
                   textureLod(uDef,duv+vec2(0.,e),0.).r-textureLod(uDef,duv-vec2(0.,e),0.).r)/(2.*e*${DEF_SIZE.toFixed(1)});
        float sl=max(length(uSunDir.xz),1e-3); vec2 sd=uSunDir.xz/sl; float rise=uSunDir.y/sl;
        for(int i=1;i<=5;i++){ float t=float(i)*.021; float hq=textureLod(uDef,duv+sd*t/${DEF_SIZE.toFixed(1)},0.).r; sunSh=max(sunSh, smoothstep(.0008,.007, hq-(D+rise*t*.5))); }
      }

      vec4 gA=texture(uGrain,xz*1.9), gB=texture(uGrain,mat2(.8,.6,-.6,.8)*xz*.61+.37);
      vec4 r1=texture(uSandTex,xz*.31+(n2.ba-.5)*.11+wob*.45);
      mat2 rot=mat2(.93,-.37,.37,.93);
      vec4 r2=texture(uSandTex,rot*xz*.247+vec2(.31,.57)-wob*.35);
      float pick=smoothstep(.4,.6,n1.b+(n2.b-.5)*.35);
      vec2 ripN=mix(r1.rg*2.-1., transpose(rot)*(r2.rg*2.-1.), pick);
      vec2 lumpN=mix(texture(uSandTex,xz*.43+.17).ba, texture(uSandTex,xz.yx*.37+.61).ba, pick)*2.-1.;

      vec3 sand=mix(vec3(.45,.285,.135), vec3(.66,.49,.28), smoothstep(.2,.85,n1.b));
      sand=mix(sand, vec3(.70,.50,.36), smoothstep(.62,.86,n2.b)*.45);
      sand*=.9+.2*n2.a;
      sand*=1.+(n3.a-.5)*.24;
      float tone=(gA.b-.5)*nearG + (gB.b-.5)*.75*midG;
      sand*=1.+tone*1.15;
      sand=mix(sand, vec3(.88,.82,.70), smoothstep(.86,.95,gA.b)*nearG*.8);
      /* dark mineral streaks and shell grit where the tide drops things */
      float strand=exp(-pow((h-.5-(n2.a-.5)*.3)*6.5,2.));
      sand=mix(sand, sand*vec3(.55,.5,.46), smoothstep(.52,.82,vfbm(xz*vec2(.55,.95)+vwarp(xz*.21)*2.))*(1.-smoothstep(.2,.75,h))*.6);
      sand=mix(sand, vec3(.78,.66,.50), strand*smoothstep(.55,.85,texture(uFoam,xz*.9).g)*.75);
      sand=mix(sand, vec3(.13,.09,.05), strand*smoothstep(.62,.84,vnoise(xz*7.3))*.7);
      sand*=1.+ripN.y*.16*midG;

      #ifdef ABOVE_SURF
        const float inl=1.;
      #else
        float inl=smoothstep(1.85,2.75, h+(n2.b-.5)*1.7+(n3.b-.5)*.8);
      #endif
      vec3 soil=vec3(0.);
      vec3 fieldCover=vec3(0.);
      if(inl>.001){
        /* two turns of the litter texture swapped by patches, so no tile shows */
        vec2 lp=xz/3.7+wob*.6;
        vec3 la=texture(uLitter,lp+(n2.ba-.5)*.06).rgb, lb=texture(uLitter,mat2(.36,-.93,.93,.36)*lp*.71+.43).rgb;
        soil=mix(la,lb,smoothstep(.44,.56,vfbm(xz*.42+19.)+(n3.b-.5)*.2))*(.72+.56*n2.a);
        float woods=smoothstep(.04,.45,vInfo.y);
        float moss=smoothstep(.50,.70,n2.b+(n3.a-.5)*.45);
        soil=mix(soil, vec3(.022,.060,.006)*(.45+1.2*n3.a), moss*(.85-.45*woods));
        soil=mix(soil, vec3(.105,.064,.030)*(.6+.8*n3.a), smoothstep(.64,.84,n1.a)*.55);
        float yard=clamp(-vInfo.y,0.,1.);
        /* green where the grass is lush, straw where it is giving out, the same boundaries as the blades */
        float lush=grassLush(xz, vInfo.x, max(vInfo.y,0.));
        float gc=smoothstep(0.,.35,lush)*(1.-yard), alive=1.-clamp((1.-smoothstep(.2,.85,lush))*(.1+1.15*smoothstep(.32,.68,vnoise(xz*.33+9.))),0.,1.);
        vec3 straw=vec3(.090,.074,.033)*(.8+.4*n3.a);
        gc*=1.-woods*(.36+.57*(1.-smoothstep(.29,.74,vnoise(xz*1.65)+.28*(n2.g-.5))));
        alive=max(alive,woods*.83);
        soil=mix(soil, mix(straw, mix(vec3(.022,.061,.022), vec3(.051,.11,.031), smoothstep(.25,.75,n3.b*.6+vnoise(xz*.7)*.4)), alive), gc*mix(.55,1.,smoothstep(0.,.6,lush)));
        /* beyond the modelled blades: a meadow whose grain keeps to a few pixels however far it is */
        float fw=max(sqrt(length(dFdx(xz))*length(dFdy(xz))),.01);
        float oct=log2(fw*1.24/.05), s0=.05*exp2(floor(oct));
        vec2 turf=mat2(.87,.49,-.49,.87)*xz+.16*vwarp(xz*1.7);
        float grain=mix(vnoise(turf/(s0*2.)),vnoise(turf/(s0*4.)),smoothstep(0.,1.,fract(oct)));
        float tuft=vnoise(xz*.55), patchy_=vfbm(xz*.045+7.), broad=vfbm(xz*.011);
        vec3 meadow=mix(vec3(.024,.065,.024), vec3(.060,.12,.032), mix(smoothstep(.28,.74,grain*.7+tuft*.3), .52, smoothstep(90.,450.,viewD)*.7));
        meadow=mix(meadow, meadow*vec3(1.22,1.1,.95), smoothstep(.56,.8,patchy_)*.45);
        meadow*=(.82+.36*broad)*.87;
        meadow=mix(straw, meadow, max(alive,woods*.78));
        // World-space meadow flecks blend continuously between adjacent filtered scales.
        float fleck=smoothstep(.23,.77,.71*grain+.29*tuft);
        fieldCover=mix(vec3(.019,.045,.011),vec3(.107,.146,.047),fleck);
        fieldCover*=mix(vec3(.77,.92,.89),vec3(1.25,1.09,.94),smoothstep(.28,.76,patchy_))*(.86+.28*broad);
        fieldCover=mix(fieldCover,straw,(1.-alive)*.59);
        float farSlope=smoothstep(.054,.32,slope)*smoothstep(20.,65.,viewD);
        soil=mix(soil, meadow, smoothstep(18.,70.,viewD)*.94*max(gc, .25*(1.-woods)));
        vec3 hillside=mix(vec3(.046,.053,.026),vec3(.021,.047,.012),smoothstep(.26,.7,patchy_+.2*(broad-.45)));
        soil=mix(soil,hillside*(.54+.58*grain+.37*tuft),farSlope*.82);
        /* a quiet brown mat under the trees, so the ferns and trunks stand out */
        soil=mix(soil, mix(vec3(dot(soil,vec3(.3,.55,.15))), soil, .82)*.83, woods*(1.-gc));
      }
      vec3 bw=abs(vWN); bw*=bw; bw/=bw.x+bw.y+bw.z;
      vec4 rk=texture(uNoise,vWP.zy*.17)*bw.x+texture(uNoise,xz*.17)*bw.y+texture(uNoise,vWP.xy*.17)*bw.z;
      vec4 rf=texture(uNoise,vWP.zy*.71)*bw.x+texture(uNoise,xz*.71)*bw.y+texture(uNoise,vWP.xy*.71)*bw.z;
      vec3 rock=mix(vec3(.085,.075,.062), vec3(.30,.25,.19), rk.a)*(.6+.8*rf.b)*(1.-rk.r*.3);
      float distant=smoothstep(21.,68.,viewD);
      float rocky=smoothstep(.27,.46,slope+(mix(rf.b,n2.b,distant)-.5)*.2);
      float cape=1.-smoothstep(275.,354.,length(xz-vec2(1510.,1140.)));
      // Stone stays exposed on benches. Grass returns gradually at the rim.
      float scarp=cape*(1.-smoothstep(16.,33.,vInfo.x+9.*(n2.b-.5)))*
           smoothstep(3.,9.,h)*max(1.-smoothstep(9.,17.,vInfo.x),smoothstep(.018,.19,slope+.06*(n2.r-.5)));
      rocky=max(rocky,scarp);
      rock=mix(rock,vec3(.119,.104,.082)*(.52+.68*n2.a+.31*n1.g),distant*.85);
      if(rocky>.01){
        float along=dot(xz,vec2(.73,-.64));
        float bedY=h+.121*along+2.6*vnoise(xz*.046)+.46*vnoise(xz*.21);
        vec2 bedUV=vec2(along+.22*h,bedY);
        float bank=vnoise(bedUV*vec2(.043,.142));
        float grit=vnoise(bedUV*vec2(.26,.53)+bank*3.);
        float seam=1.-smoothstep(0.,.13,abs(grit-.48));
        float streak=vnoise(vec2(along*.49+.12*grit,h*.055));
        rock=mix(vec3(.047,.042,.037),vec3(.31,.263,.198),smoothstep(.06,.93,.48*bank+.31*grit+.21*streak))*(1.-.12*seam);
        vec2 ledge=vec2(xz.x+.63*xz.y,h+.027*along)+.66*vec2(bank,grit);
        if(uScan>.01){
          vec3 layer=albedoAt(ledge*vec2(.067,.108),8.);
          vec3 chips=albedoAt(mat2(.89,.45,-.45,.89)*ledge*.193+bank,8.);
          rock=rock*.47+(.63*layer+.37*chips)*vec3(.32,.34,.35)*(.43+.72*bank);
        }
        rock*=.61+.75*vnoise(ledge*vec2(1.26,2.8)+grit);
      }
      float deepF=smoothstep(.4,6.,-h);
      float weed=0.;
      if(h<-1.){ weed=vfbm(xz*.052+vwarp(xz*.13)*1.6)+(n3.a-.5)*.16+(vnoise(xz*.9)-.5)*.1;
        weed=smoothstep(.54,.72,weed)*smoothstep(1.2,3.,-h); }
      vec3 bed=mix(sand*vec3(.98,1.,.95), vec3(.10,.13,.07)*(.7+.6*n3.a), weed);
      vec3 alb=mix(sand,bed,deepF);
      alb=mix(alb,soil,inl);
      /* raked sand and packed earth around the houses */
      alb=mix(alb, mix(vec3(.21,.15,.085), vec3(.36,.29,.19), smoothstep(.35,.65,n2.b))*(.78+.44*n3.a), clamp(-vInfo.y,0.,1.)*inl);
      float headland=cape*(1.-smoothstep(2.,6.,h));
      rocky=max(rocky,headland);
      alb=mix(alb,rock*mix(1.,.45,headland),rocky*smoothstep(-2.,.4,h));
      vec2 microSlope=vec2(0.);vec3 wallSlope=vec3(0.);
      float headWall=(1.-smoothstep(260.,368.,length(xz-vec2(1510.,1140.))))*rocky;
      float scanWeight=uScan*(1.-smoothstep(26.+headWall*65.,105.+headWall*92.,viewD));
      if(scanWeight>.001){
        vec2 plane=vec2(xz.x,-xz.y)+.19*wob;
        mat2 rot=mat2(.6,.8,-.8,.6);
        vec2 a=plane*.35,b=rot*plane*.242+9.7;
        float patchMix=smoothstep(.30,.68,n2.a+.17*(n2.g-.5));
        vec3 quartz=mix(albedoAt(a,0.),albedoAt(b,0.),patchMix)*vec3(2.46,2.54,2.66);
        vec2 sandSlope=mix(slopeAt(a,0.),slopeAt(b,0.)*rot,patchMix);
        float leafMix=smoothstep(.22,.68,n2.r*.48+.54*vInfo.y+.16*(n3.a-.5));
        float turf=(1.-smoothstep(.08,.58,vInfo.y))*smoothstep(.22,.71,n2.g+.27*(n2.a-.5));
        vec2 litterUV=rot*plane*.44;
        vec3 ground=mix(albedoAt(b*1.42,4.)*.81,albedoAt(litterUV,2.)*.85,leafMix);
        vec2 groundSlope=mix(slopeAt(b*1.42,4.)*rot,slopeAt(litterUV,2.)*rot,leafMix);
        ground=mix(ground,albedoAt(a,6.)*vec3(.29,.58,.28),turf);
        groundSlope=mix(groundSlope,slopeAt(a,6.),turf);
        vec3 material=mix(quartz,ground,inl)*(.82+.32*n2.b);
        microSlope=mix(sandSlope,groundSlope,inl)*vec2(1.,-1.);
        if(rocky>.01){
          vec3 stoneColor;
          vec3 fault=vWP;
          fault.y+=1.35*sin(dot(vWP.xz,vec2(.114,.052)))+.22*sin(vWP.z*.47)+.15*n2.b;
          fault.y+=headWall*(1.63*(n2.r-.5)+1.72*(rk.b-.5));
          fault.xz+=.44*sin(vWP.zx*.24+vWP.y*.13)+headWall*vec2(n2.g,n2.r)*1.25;
          triplanarStone(fault*(1.-.67*headWall),normalize(vWN),n2.b,stoneColor,wallSlope);
          stoneColor*=mix(1.,.79+.33*n2.b+.08*sin(fault.y*1.7+n2.b),rocky)*mix(vec3(1.),mix(vec3(.48,.56,.54),vec3(1.04,.99,.91),smoothstep(1.,7.,vWP.y+n2.r*2.)),headWall);
          material=mix(material,stoneColor,rocky);
          wallSlope*=scanWeight*rocky*(1.-headWall*.48);microSlope*=1.-rocky;
        }
        alb=mix(alb,material,scanWeight*mix(.68,.84,inl)*(1.-deepF));
      }

      if(headWall>.001){
        // Mineral seams share world coordinates with the fallen rocks.
        float bed=h+.118*xz.x-.074*xz.y+3.2*n1.b+.85*(n2.r-.5)+.21*(rf.a-.5)+.51*sin(dot(xz,vec2(.23,.15)));
        vec2 stoneUV=vec2(dot(xz,vec2(.71,-.69)),h);
        float fractureN=vfbm(stoneUV*.32+rk.ba*.35);
        float layer=vnoise(vec2(bed*.39+fractureN*1.3,dot(xz,vec2(.18,-.14))));
        float stripe=abs(vnoise(vec2(bed*.44,dot(xz,vec2(.16,-.19))))-.42);
        float seam=(1.-smoothstep(.012,.081,stripe))*(1.-smoothstep(.17,.83,fwidth(bed)));
        float staining=smoothstep(.29,.73,.48*n1.b+.35*rk.b+.17*layer);
        vec3 mineral=mix(vec3(.118,.116,.109),vec3(.34,.265,.19),staining);
        mineral*=(.54+.92*fractureN)*(.74+.48*rf.b)*(1.-.27*seam);
        alb=mix(alb,mineral,headWall*.84*smoothstep(.06,3.,h));
      }
      float dune=grassLush(xz,vInfo.x,max(0.,vInfo.y));
      float living=smoothstep(.12,.62,dune)*(1.-rocky)*inl*(1.-smoothstep(.10,.53,vInfo.y));
      vec3 grassBed=mix(vec3(.025,.060,.016),vec3(.072,.105,.028),smoothstep(.23,.73,n2.a*.44+n1.g*.56));
      grassBed=mix(grassBed*(.73+.48*n2.b),fieldCover,smoothstep(12.,64.,viewD));
      alb=mix(alb,grassBed,living*(.44+.49*smoothstep(6.,46.,viewD)));
      float packedEarth=(1.-inl)*smoothstep(1.4,2.,h)*smoothstep(.005,.37,dune+(n3.g-.5)*.12);
      alb=mix(alb,alb*vec3(.38,.44,.22),packedEarth*.88);
      if(vInfo.y<0. && abs(xz.x-542.)<179. && abs(xz.y+480.)<336.){
        float grain=texture2D(uNoise,xz*.62).a;
        vec3 shingle=mix(vec3(.061,.045,.032),vec3(.157,.124,.082),smoothstep(.31,.76,grain*.6+n3.a*.4));
        alb=mix(alb,mix(shingle,alb,.52)*(.63+.53*n2.r),smoothstep(.06,.8,-vInfo.y+.26*(n3.r-.5)));
      }
      /* past the last modelled tree the forest is painted onto the raised ground */
      float cn=vInfo.y*uCanAmt*smoothstep(uCan.x,uCan.y,length(cameraPosition.xz-xz));
      if(cn>.01){
        float c1=vfbm(xz*.14+wob), c2=vfbm(xz*.39+wob*3.+11.), c3=vfbm(xz*.006);
        vec3 cc=mix(vec3(.008,.017,.006), vec3(.032,.052,.018), smoothstep(.36,.66,c2*.65+c1*.35))*(.65+.7*c3);
        alb=mix(alb,cc,smoothstep(0.,.55,cn));
      }

      /* wet band: water level now, high mark of the last wave, film still draining */
      float lvl=swashLevel(xz);
      float c0=swCycle(xz,0.);
      float peak=(.21+(textureLod(uNoise,xz*.031,0.).b-.5)*.09)*uSurge;
      float jit=(n3.a-.5)*.018+(n2.a-.5)*.012;
      #ifdef ABOVE_SURF
        const float under=0.;
      #else
        float under=1.-smoothstep(lvl-.012,lvl+.012,h);
      #endif
      float reached=(1.-smoothstep(peak-.012,peak+.01,h+jit))*(1.-inl);
      float drain=smoothstep(.3,1.,c0);
      float film=max(under, reached*(c0>.29?1.-drain*.55:.45));
      float damp=(1.-smoothstep(.25,.45,h+(n2.a-.5)*.14+(n3.a-.5)*.05))*(1.-inl);
      /* rain: dark soaked ground, with puddles collecting in the hollows */
      float soak=uWetW*(1.-under);
      float puddle=soak*smoothstep(.60,.71,texture(uNoise,xz*.093+.37).b+(n3.b-.5)*.08)*smoothstep(.965,.995,vWN.y)*smoothstep(.3,.5,h)*(1.-inl*.75);
      damp=max(damp, soak*(1.-inl));
      float wet=max(damp,film);
      alb*=mix(vec3(1.), vec3(.50,.44,.36), wet*(1.-deepF));
      alb*=1.-.1*film*(1.-deepF);
      /* bubbles and the lace line each wave leaves behind */
      float back=reached*(1.-under)*step(.29,c0);
      float bubbles=smoothstep(.66,.86,texture(uFoam,xz*.43+vec2(.2,.6)).g)*(1.-smoothstep(.34,.8,c0))*back;
      float lip=exp(-pow((h+jit-peak+.008)/.006,2.))*smoothstep(.4,.72,texture(uFoam,xz*.8).b)*(1.-smoothstep(.45,1.,c0))*step(.29,c0)*(1.-inl);
      float residue=clamp(bubbles*.55+lip*.85,0.,.9);
      alb=mix(alb, vec3(.72,.73,.70), residue);

      alb*=1.+clamp(D*7.,-.24,.12)*(1.-inl);
      vec4 aoT=texture(uAO, (xz+uAOHalf)/(2.*uAOHalf));
      alb*=1.-soak*.22-puddle*.25;
      float mud=uFine*smoothstep(12.,23.,vInfo.x)*smoothstep(.15,.7,1.-abs(h-.35)*.32+uWetW*.8)*smoothstep(.02,.68,vWN.y);
      float tracks=clamp(-D*21.,0.,1.);
      alb=mix(alb,vec3(.080,.048,.024)*(.52+n2.b),mud*(.61+.3*n3.a));
      alb*=1.-tracks*(.24+.38*mud)*inl;
      puddle=max(puddle,mud*(.28+.72*uWetW)*smoothstep(.52,.76,n1.g+tracks*.52));
      if(xz.x>1150.&&xz.x<1850.&&xz.y>855.&&xz.y<1460.&&rocky>.01){
        float fracture=clamp(.35+.43*rk.b+.22*(rf.a-.5),0.,1.);
        float shadeR=mix(.42,1.,smoothstep(.4,4.,h));
        vec3 crag=alb*vec3(.53,.66,.74)*(.56+.72*fracture)*shadeR;
        alb=mix(alb,crag,rocky);
      }
      float dzTrail=xz.y+1350.;
      float footpath=abs(xz.x-(2080.+23.*sin(dzTrail*.032)+dzTrail*.23));
      float trail=(1.-smoothstep(.65,2.3,footpath))*smoothstep(-10.,8.,dzTrail)*(1.-smoothstep(240.,260.,dzTrail));
      footpath=abs(xz.x-(1456.+17.*sin(xz.y*.043)+.16*(xz.y-1300.)));
      trail+= (1.-smoothstep(.65,2.3,footpath))*smoothstep(1168.,1186.,xz.y)*(1.-smoothstep(1320.,1330.,xz.y));
      alb=mix(alb,alb*vec3(1.21,.79,.52)+vec3(.041,.023,.012),trail*.85);
      diffuseColor.rgb=alb;
    `)
    .replace('#include <roughnessmap_fragment>', `
      float gloss=max(film*(1.-under*.6), damp*.16)*(1.-inl)*(1.-rocky)*smoothstep(-.06,.0,h)*(1.-residue);
      gloss=max(gloss, max(puddle*.78, soak*.12*(1.-inl)));
      float roughnessFactor=mix(.97, .62, wet*(1.-under));
      roughnessFactor=mix(roughnessFactor,.16,gloss);
      roughnessFactor=mix(roughnessFactor,.95,max(under*smoothstep(0.,.3,-h), inl));
      roughnessFactor=mix(mix(roughnessFactor,.5,soak*inl), .07, puddle);
    `)
    .replace('#include <normal_fragment_maps>', `
      float dry=(1.-wet)*(1.-inl)*(1.-rocky);
      float patchy=smoothstep(.36,.66,n1.a+(n2.b-.5)*.4);
      float ripAmp=mix(.18,1.,patchy)*(1.-wet*.72)*(1.-inl)*(1.-rocky)+under*.45*(1.-inl);
      ripAmp*=1.-smoothstep(.003,.014,-D);
      vec2 bump=ripN*ripAmp*.78*(1.-smoothstep(30.,110.,viewD));
      bump+=lumpN*(.72*dry*(1.-patchy*.55))*(1.-smoothstep(16.,60.,viewD));
      bump+=(gA.rg*2.-1.)*1.05*nearG*(1.-film*.85)*(1.-inl*.6);
      bump+=(mat2(.8,-.6,.6,.8)*(gB.rg*2.-1.))*.5*midG*(1.-film*.8);
      bump+=(n3.ba-.5)*(inl*1.2+rocky*1.2);
      bump+=(n2.ba-.5)*(.3*dry+rocky*.5);
      bump+=(rf.ba-.5)*rocky*1.6;
      bump=mix(bump,bump*.18+microSlope*mix(.86,1.32,inl),scanWeight);
      bump-=dGrad*1.15*(1.-inl+.85*inl*mud);
      if(cn>.01) bump+=(texture(uNoise,xz*.083+.4).ba-.5)*cn*1.7;
      /* on turf the small bumps repeat and catch the light in rows once they are far */
      bump*=1.-inl*(1.-rocky)*smoothstep(9.,38.,viewD);
      bump*=1.-puddle*.96;bump*=1.-rocky*(.52+.48*smoothstep(13.,54.,viewD));
      if(uRainW>.01 && puddle>.05){
        vec2 q=xz*4.2, id=floor(q), f=fract(q)-.5; float hh=fract(sin(dot(id,vec2(127.1,311.7)))*43758.5453), age=fract(uTime*(1.4+hh*.5)+hh*7.);
        float rr=length(f), ww=rr-age*.42; bump+=f/max(rr,1e-3)*sin(ww*42.)*exp(-ww*ww*260.)*(1.-age)*uRainW*puddle*.7;
      }
      vec3 wn=normalize(vWN+vec3(bump.x,0.,bump.y)+wallSlope);
      normal=normalize((viewMatrix*vec4(wn,0.)).xyz);
    `)
    .replace('#include <emissivemap_fragment>', `
      {
        /* a few grains catching the sun */
        vec3 gn=normalize(vec3((gA.r-.5)*3.6,1.,(gA.g-.5)*3.6));
        float g=pow(max(dot(reflect(-Vd,gn),uSunDir),0.),70.)*step(.84,gA.b);
        totalEmissiveRadiance+=uSunCol*g*dry*nearG*1.3*(1.-uNight*.8);
      }
    `)
    .replace('#include <aomap_fragment>', `
      {
        vec2 localUV=(xz-uRootPos)/64.;
        float plantAO=texture(uRoots,localUV).r*uRootPower*(1.-smoothstep(.36,.48,max(abs(localUV.x-.5),abs(localUV.y-.5))));
        float occ=max(plantAO,aoT.r), cover=max(aoT.g, vInfo.y*.8*(1.-smoothstep(uCan.x,uCan.y,viewD)));
        float dapple=1.;
        if(cover>.01){
          vec2 sway=vec2(sin(uTime*.9+xz.y*.2),cos(uTime*.7+xz.x*.2))*.16;
          float leaf=vfbm((xz+sway)*.62)*.6+vnoise((xz-sway*1.6)*1.9)*.4;
          dapple=mix(1., .16+1.05*smoothstep(.47,.64,leaf), cover);
        }
        float contact=1.-.56*smoothstep(.54,1.,plantAO);
        reflectedLight.indirectDiffuse*=contact;
        reflectedLight.directDiffuse*=contact*(1.-occ*.5)*(1.-sunSh*.72)*dapple;
        reflectedLight.directSpecular*=(1.-sunSh)*dapple*(1.-inl+.68*puddle*inl);
        /* soil and grass have no sheen: without this the ground turns white looking toward the sun */
        reflectedLight.indirectSpecular*=1.-inl;
                reflectedLight.indirectDiffuse*=(1.-occ*.71)*mix(vec3(1.),vec3(.50,.63,.55),cover);
        // Cool reflected skylight on sea-facing scarps, attenuated in cracks.
        float skyWall=smoothstep(.015,.39,slope)*headWall*(1.-occ*.57)*(.65+.5*rf.b);
        reflectedLight.indirectDiffuse+=skyWall*diffuseColor.rgb*uStoneAir*
          (vec3(.91,.91,.9)+(1.-smoothstep(1.,24.,h))*vec3(.31,.55,.58));
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*uSunCol*vec3(.045,.087,.026)*cover*(1.-occ)*(1.-uNight*.85);
      }
      if(under>0.) reflectedLight.directDiffuse*=mix(vec3(1.), caustic(xz,-h), under);
    `)
    .replace('#include <output_fragment>', `#include <output_fragment>
      if(gloss>.01 && uWetRefl>.5){
        vec2 wob=(ripN*.05+(n3.ba-.5)*.03)*(1.-puddle);
        vec3 R=reflect(-Vd, normalize(vec3(wob.x,1.,wob.y))); R.y=abs(R.y);
        vec3 mirror=textureLod(uSkyCube,R,1.+(1.-film)*2.5).rgb;
        vec4 rp=uReflMatrix*vec4(vWP.x,0.,vWP.z,1.);
        vec4 pr=textureLod(uReflTex,clamp(rp.xy/rp.w+wob*vec2(.12,.22),.001,.999),0.);
        mirror=mix(mirror, pr.rgb/max(pr.a,.001), pr.a*(1.-smoothstep(.45,.9,h)));
        mirror*=1.-.28*puddle;
        float F=.02+.98*pow(1.-max(Vd.y,0.),4.);
        gl_FragColor.rgb=mix(gl_FragColor.rgb, mirror, gloss*clamp(F*1.35+.05,0.,.72));
      }
    `);
};

/* ---------- terrain that refines around the camera: a quadtree of 33×33 tiles, 1 m cells up close ---------- */
// Whole-tile variant lets the compiler discard the sand, foam and refraction
// work. Even the lowered stitching edges must clear the transition.
const inlandMat=lit(terrainMat.clone());
inlandMat.defines={...terrainMat.defines,ABOVE_SURF:1};
inlandMat.onBeforeCompile=terrainMat.onBeforeCompile;
farShaded(inlandMat);
const terrain = (()=>{
  const group=new THREE.Group(); scene.add(group);

  const overlaps=(x,z,s)=>{
    if(x<420&&x+s>-420&&z<420&&z+s>-420) return true;
    return ISLES.some(i=>{ const dx=Math.max(x-i.x,0,i.x-(x+s)), dz=Math.max(z-i.z,0,i.z-(z+s)); return dx*dx+dz*dz<(i.R+320)*(i.R+320); });
  };
  const node=(x,z,s)=>({x,z,s,mesh:null,built:false,kids:null,land:overlaps(x,z,s)});
  const root=node(-4096,-5200,8192);
  function layout(N){
  const idx=[];
  for(let j=0;j<N;j++) for(let i=0;i<N;i++){ const a=j*(N+1)+i; idx.push(a,a+N+1,a+1, a+N+1,a+N+2,a+1); }
  const V=(N+1)*(N+1), edges=[i=>i, i=>N*(N+1)+i, i=>i*(N+1), i=>i*(N+1)+N];
  edges.forEach((at,e)=>{ for(let i=0;i<N;i++){ const a=at(i), b=at(i+1), c=V+e*(N+1)+i, d=c+1; idx.push(a,c,b, b,c,d, a,b,c, b,d,c); } });
  const IDX=new Uint16Array(idx);
  return {N,IDX,V,edges};
  }
  const coarse=layout(32), detailed=layout(64);
  function build(n){
    const {N,IDX,V,edges}=n.fine?detailed:coarse;
    n.built=true;
    if(!n.land) return;
    const st=n.s/N, M=N+3, H=new Float32Array(M*M), D=new Float32Array(M*M);
    let lo=99, hi=-99;
    for(let j=0;j<M;j++) for(let i=0;i<M;i++){
      const x=n.x+(i-1)*st, z=n.z+(j-1)*st, sample=st<=2?gridSample(x,z):-1;
      const d=sample<0?coastDistRaw(x,z):gridD[sample], h=sample<0?heightRaw(x,z,d,lastIsle):gridH[sample];
      D[j*M+i]=d; H[j*M+i]=h; if(h<lo) lo=h; if(h>hi) hi=h;
    }
    const T=V+4*(N+1), pos=new Float32Array(T*3), nrm=new Float32Array(T*3), info=new Float32Array(T*3);
    for(let j=0;j<=N;j++) for(let i=0;i<=N;i++){
      const k=(j+1)*M+i+1, v=(j*(N+1)+i)*3, x=n.x+i*st, z=n.z+j*st, d=D[k], h=H[k];
      pos[v]=x; pos[v+1]=h; pos[v+2]=z;
      const nx=H[k-1]-H[k+1], ny=2*st, nz=H[k-M]-H[k+M], l=Math.hypot(nx,ny,nz);
      nrm[v]=nx/l; nrm[v+1]=ny/l; nrm[v+2]=nz/l;
      const f=forestAt(x,z,d);
      const yd=d>0?Math.max(yardAt(x,z),1-smooth(.1,1.63,runMargin(x,z))):0;
      info[v]=clamp(d,-300,300); info[v+1]=yd>.02?-yd:f; info[v+2]=h>1.8 ? f*(6.5+3.5*hash3(Math.round(x),Math.round(z),7)) : 0;
    }
    const drop=st*1.2+.8;
    edges.forEach((at,e)=>{ for(let i=0;i<=N;i++){ const a=at(i)*3, b=(V+e*(N+1)+i)*3;
      for(let c=0;c<3;c++){ pos[b+c]=pos[a+c]; nrm[b+c]=nrm[a+c]; info[b+c]=info[a+c]; } pos[b+1]-=drop; info[b+2]=Math.max(0,info[b+2]-drop); } });
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(pos,3)); g.setAttribute('normal',new THREE.BufferAttribute(nrm,3));
    g.setAttribute('aInfo',new THREE.BufferAttribute(info,3)); g.setIndex(new THREE.BufferAttribute(IDX.slice(),1));
    g.boundingSphere=new THREE.Sphere(V3(n.x+n.s/2,(lo+hi)/2,n.z+n.s/2), n.s*.72+(hi-lo)/2+12);
    const m=new THREE.Mesh(g,lo-drop>5?inlandMat:terrainMat); m.renderOrder=6+Math.log2(n.s);m.receiveShadow=true; m.castShadow=n.s<=64; m.visible=false; m.userData.worldBounds=new THREE.Box3(V3(n.x-1,lo-drop-1,n.z-1),V3(n.x+n.s+1,hi+13,n.z+n.s+1));
    m.matrixAutoUpdate=false;group.add(m); n.mesh=m;
  }
  const FINE=185;
  let budget=0;
  const show=(n,v)=>{ if(n.mesh) n.mesh.visible=v; };
  const hide=n=>{ show(n,false); if(n.kids) n.kids.forEach(hide); };
  const free=n=>{ if(!n.kids) return; for(const k of n.kids){ free(k); if(k.mesh){ group.remove(k.mesh); k.mesh.geometry.dispose(); k.mesh=null; } } n.kids=null; };
  function walk(n,cx,cz,K){
    const dx=Math.max(n.x-cx,0,cx-(n.x+n.s)), dz=Math.max(n.z-cz,0,cz-(n.z+n.s)), dist=Math.hypot(dx,dz);
    /* out to where plants are drawn the ground keeps its full 1 m detail: a coarser mesh stands a few
       inches proud of the true surface and hides their feet until you come close */
    const reach=Math.max(n.s*K, FINE);
    if(n.land && n.s>32 && dist<reach){
      // One continuous 1 m grid replaces four sibling tiles and their interior skirts.
      if(n.s===64){
        if(!n.kids)n.kids=[Object.assign(node(n.x,n.z,64),{fine:true})];
        const f=n.kids[0];
        if(!f.built&&budget>0){build(f);budget-=4}
        show(n,!f.built);show(f,f.built);return;
      }
      if(!n.kids){ const h=n.s/2; n.kids=[node(n.x,n.z,h),node(n.x+h,n.z,h),node(n.x,n.z+h,h),node(n.x+h,n.z+h,h)]; }
      let ready=true;
      for(const k of n.kids) if(!k.built){ if(budget>0){ build(k); if(k.mesh) budget--; } else ready=false; }
      if(ready){ show(n,false); for(const k of n.kids) walk(k,cx,cz,K); return; }
      n.kids.forEach(hide);
    }else if(n.kids){ if(dist>reach*1.7) free(n); else n.kids.forEach(hide); }
    show(n,true);
  }
  build(root);
  const bed=new THREE.Mesh(new THREE.PlaneGeometry(30000,30000).rotateX(-Math.PI/2), terrainMat);
  bed.renderOrder=90;bed.position.y=SEABED-0.15; bed.layers.set(1); scene.add(bed);
  return { group, update(cx,cz,K,max){ budget=max; walk(root,cx,cz,K); bed.position.x=cx; bed.position.z=cz; } };
})();

farShaded(terrainMat);
/* ---------- plants and rocks ---------- */
const colliders = [];   // {x,z,r}
const boxes = [];       // {x,z,ax,az,hx,hz,top}: solid walls, (ax,az) is the box's own x axis
const START = (()=>{ const x=-30; let z=0; while(coastD(x,z)>8.5 && z<150) z+=0.25; return {x,z, yaw:-2.02}; })();
const PIER = {x:10, z0:0, z1:0, w:2.5, y:1.05};
{ let z=0; while(coastD(PIER.x,z)>4 && z<150) z+=0.25; PIER.z0=z; PIER.z1=z+27; }
const HUT = {x:-41, z:START.z-9};
const GLADES = [[-18,-22],[34,-34],[62,6]];   // where coins sit inland
/* places kept free of big plants */
const clear = (x,z,pad)=> !yardBlocks(x,z,pad) && footprints.every(f=>Math.hypot(x-f.x,z-f.z)>f.r+pad) && GLADES.every(g=>Math.hypot(x-g[0],z-g[1])>3+pad) && Math.hypot(x-START.x,z-START.z)>4+pad && Math.hypot(x-HUT.x,z-HUT.z)>6+pad
  && !(Math.abs(x-PIER.x)<3+pad && z>PIER.z0-5) && Math.hypot(x-(START.x+9),z-(START.z-1))>3+pad;

const lodU = {uRange:{value:1700},uLodCam:{value:V3()}, uR0:{value:50}, uR1:{value:140}};
const edgeU = {value:60};   // how far the undergrowth is drawn
const windU = {uEdge:edgeU, uLodCam:lodU.uLodCam, uR0:lodU.uR0, uR1:lodU.uR1, uTime:U.uTime, uWindT:U.uWindT, uWind:U.uWind, uSunCol:U.uSunCol, uSunDir:U.uSunDir, uNight:U.uNight, uA2C:U.uA2C};
/* mode: 'trunk' bends with height, 'frond' rides the trunk top and flutters, 'leaf' sways on its own.
   uWind's length is the strength of the breeze, so the weather drives everything here. */
function windPatch(mat, mode, o={}){
  mat.onBeforeCompile = sh=>{
    Object.assign(sh.uniforms, visual,windU, {uLandGI:U.uHeightTex,uLandOrigin:U.uHOrigin,uDiffuseSky:U.uAmbient});
    sh.fragmentShader='uniform float uJitter;\n'+sh.fragmentShader;
    const own = mode==='trunk'||mode==='frond';
    const body = {
      tree:`wp.xz+=wd*palmSway(base,W)*aWind*1.15;
        float ph=floor(aFlut), fl=fract(aFlut)*(.5+aWind)*(1.-smoothstep(9.,28.,distance(wp.xz,cameraPosition.xz)))*.55;
        vec2 rel=wp.xz-base.xz; wp.y+=dot(rel,rel)*.0026*(.35+W)*sin((uTime*1.35+uWindT*.35)+atan(rel.y,rel.x+.0001)*3.+base.x);
        if(fl>.0001){float tw=sin(uTime*2.2+ph*2.4+base.z)*fl*(.25+W);
        wp.xyz+=vec3(.05,.11,-.05)*tw*step(.5,ph);
        wp.y+=fl*W*(sin((uTime*1.6+uWindT*.4)+base.x+wp.x*1.7)*.05+sin(uTime*3.1+wp.x*2.9+wp.z*2.3)*.016*W);
        wp.xz+=wd*fl*W*(sin(uTime*1.7+base.z+wp.z*.9)*.06+.04*W)+vec2(sin(uTime*2.4+wp.y*4.),cos(uTime*2.1+wp.x*3.))*fl*.01*W*W;}`,
      trunk:`wp.xz+=wd*palmSway(base,W)*aWind*aWind;`,
      frond:`wp.xz+=wd*palmSway(base,W); float fl=aWind*aWind;
        wp.y+=fl*W*(sin((uTime*2.3+uWindT*.5)+base.x+instanceMatrix[0].x*7.)*.14+sin(uTime*6.1+wp.x*2.3+wp.z*1.9)*.035*W);
        wp.xz+=wd*fl*W*(sin(uTime*1.7+base.z+instanceMatrix[2].z*5.)*.16+.12*W)+vec2(sin(uTime*5.+wp.y*4.),cos(uTime*4.3+wp.x*3.))*fl*.025*W*W;`,
      leaf:`float g=sin((uTime*1.2+uWindT*.3)+base.x*.09+base.z*.07)*.5+.5;
        wp.xz+=wd*aWind*W*(g*.22*W+sin(uTime*2.4+wp.x*.8+wp.z*.6)*.06);
        wp.y+=aWind*W*W*sin((uTime*3.+uWindT*.6)+wp.x*3.1+wp.z*2.7)*.03;`
    }[mode];
    sh.vertexShader = `uniform vec3 uContact;attribute float aWind; uniform float uTime,uWindT; uniform vec2 uWind;
      ${own?'attribute vec3 aBase;':''}${mode==='tree'?'attribute float aFlut;':''}
      float palmSway(vec3 b, float W){ return (sin(uTime*.9+b.x*.11)*.16+sin((uTime*1.7+uWindT*.4)+b.z*.23)*.07)*W+.1*W*W; }
      vec4 windWorld(vec3 t){
        vec4 wp=vec4(t,1.);
        #ifdef USE_INSTANCING
          wp=instanceMatrix*wp;
          vec3 base=${own?'aBase':'instanceMatrix[3].xyz'};
        #else
          vec3 base=vec3(0.);
        #endif
        wp=modelMatrix*wp;
        #ifdef USE_INSTANCING
        float W=length(uWind); vec2 wd=uWind/max(W,1e-4);
        ${body}
        vec2 separate=wp.xz-uContact.xz;
        float brush=1.-smoothstep(.12,1.28,length(separate));
        wp.xz+=separate*brush*min(aWind*2.,1.)*(1.-smoothstep(.7,2.8,abs(wp.y-uContact.y)))*1.8;
        #endif
        return wp;
      }\n` + sh.vertexShader
      .replace('#include <project_vertex>', `vec4 wpos=windWorld(transformed); vec4 mvPosition=viewMatrix*wpos; gl_Position=projectionMatrix*mvPosition;`)
      .replace('#include <worldpos_vertex>', `
        #if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined( USE_SHADOWMAP )
          vec4 worldPosition=wpos;
        #endif`);
    /* keep cut-out leaves from thinning away in the distance */
    if(o.mip) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { vec2 tc=vUv*${o.mip.toFixed(1)}; vec2 ax=dFdx(tc), ay=dFdy(tc);
          diffuseColor.a*=1.+max(0.,.5*log2(max(dot(ax,ax),dot(ay,ay))))*.32; }`);
    if(o.edge && !o.depth){
      sh.vertexShader='attribute float aUnderLevel; varying vec2 vUnderBand; uniform float uEdge; varying float vEdge;\n'+sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vEdge=1.; vUnderBand=vec2(0.,1.);
        #ifdef USE_INSTANCING
          float dU=distance(instanceMatrix[3].xz,cameraPosition.xz);
          float rU=min(15.,uEdge*.32);
          float nearMix=1.-smoothstep(rU*.76,rU*1.24,dU);
          if(aUnderLevel>.5) vUnderBand=aUnderLevel<1.5?vec2(0.,nearMix):vec2(nearMix,1.);
          float maxU=aUnderLevel<.5?uEdge*.5:uEdge;
          vEdge=1.-smoothstep(maxU*.67,maxU*.93,dU);
          if(vUnderBand.x>=vUnderBand.y){gl_Position=vec4(2.,2.,2.,1.);return;}
          if(length(vec2(instanceMatrix[0].x,instanceMatrix[0].z))<.001) vEdge=0.;
        #endif`);
      sh.fragmentShader='varying vec2 vUnderBand; varying float vEdge;\n'+sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float screenRank=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.00583715,.06711056))));
        if(screenRank>=vEdge || screenRank<vUnderBand.x || screenRank>=vUnderBand.y) discard;`);
    }
    if(o.depth) return;
    if(mode!=='leaf'){
      sh.vertexShader='attribute vec2 aRoot; attribute float aLod; uniform vec3 uLodCam; uniform float uR0,uR1; varying vec2 vLod;\n'+sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vLod=vec2(0.,2.);
        #ifdef USE_INSTANCING
          if(aLod>.5){
            float dI=distance(aRoot,uLodCam.xz);
            vec4 clipRoot=projectionMatrix*viewMatrix*vec4(aRoot.x,instanceMatrix[3].y+8.,aRoot.y,1.);
            if(abs(clipRoot.x)>clipRoot.w+44.*projectionMatrix[0].x+14.){gl_Position=vec4(2.,2.,2.,1.);return;}
            float stagger=1.;
            #ifdef USE_INSTANCING_COLOR
              stagger=.95+.10*clamp((instanceColor.r-.73)/.31,0.,.99);
            #endif
            vec4 edges=vec4(uR0*.72,uR0*1.34,uR1*.66,uR1)*stagger;
            vec4 f=smoothstep(.84*edges,1.16*edges,vec4(dI));
            // Adjacent meshes partition one noise pattern. The impostor takes the lowest interval.
            vLod = aLod<1.5 ? vec2(0.,1.-f.x)
                 : aLod<2.5 ? vec2(1.-f.x,1.-f.y)
                 : aLod<3.5 ? vec2(1.-f.y,1.-f.z)
                 : vec2(max(1.-f.z,f.w),1.);
            if(vLod.y<=vLod.x){gl_Position=vec4(2.,2.,2.,1.);return;}
          }
        #endif`);
      sh.fragmentShader='varying vec2 vLod;\n'+sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        { float hl=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.00583715,.06711056)))); if(hl<vLod.x || hl>=vLod.y) discard; }`);
    }
    /* leaves against the lens dissolve instead of filling the screen */
    if(o.mip && !mat.alphaToCoverage) sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        { float cd=length(vViewPosition); if(cd<1.7 && (cd-.45)/1.25<fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))) discard; }`);
    /* a soft rim on every cut-out: partly covered pixels blend through multisampling */
    if(mat.alphaToCoverage) sh.fragmentShader = 'uniform float uA2C; float cutA;\n' + sh.fragmentShader.replace('#include <alphatest_fragment>',
        `cutA=clamp((diffuseColor.a-.5)/max(fwidth(diffuseColor.a),.02)+.5,0.,1.);
         float nearFade=smoothstep(.32,1.02,length(vViewPosition));
         if(uA2C>.5) cutA*=nearFade;
         else if(nearFade<fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))) discard;
         if(cutA<mix(.5,.02,uA2C)) discard;`).replace('#include <output_fragment>', '#include <output_fragment>\n gl_FragColor.a=mix(1.,cutA,uA2C);');
    if(o.under) sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        if(!gl_FrontFacing) diffuseColor.rgb*=vec3(.94,1.03,1.07);`);
    // Sample the moving terrain field so reflected light stays anchored to the island.
    sh.fragmentShader = 'uniform float uFine;uniform sampler2D uLandGI; uniform vec2 uLandOrigin; uniform vec3 uDiffuseSky; uniform vec3 uSunCol,uSunDir; uniform float uNight;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${o.trans?`
          #ifdef USE_MAP
            if(uFine>.5 && length(vViewPosition)<9.){
              float vein=pow(max(0.,cos((vUv.y-abs(vUv.x-.5)*.38)*115.)),14.);
              diffuseColor.rgb*=1.+(.065*vein+.10*exp(-abs(vUv.x-.5)*74.))*(1.-smoothstep(3.,9.,length(vViewPosition)));
            }
          #endif
          float leafY=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
          float chlorophyll=smoothstep(.015,.38,(diffuseColor.g-diffuseColor.r)/max(leafY,.003));
          vec3 local=cameraPosition-vViewPosition*mat3(viewMatrix);
          float age=.5+.5*sin(local.y*1.73+local.x*.91+sin(local.z*2.1));
          vec3 cool=vec3(.755,1.018,.87),sunlit=vec3(1.13,1.,.726);
          diffuseColor.rgb*=mix(vec3(1.),mix(cool,sunlit,age),chlorophyll*.64);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(leafY)*vec3(.78,1.014,.72),.31*chlorophyll);
        `:''}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        {
          vec2 guv=((cameraPosition-vViewPosition*mat3(viewMatrix)).xz-uLandOrigin+.5)/${HN}.;
          vec4 land=texture2D(uLandGI,guv);
          float localGI=1.-smoothstep(.41,.49,max(abs(guv.x-.5),abs(guv.y-.5)));
          float lift=max(0.,(cameraPosition-vViewPosition*mat3(viewMatrix)).y-land.x);
          float forestGI=smoothstep(.06,.83,land.w);
          float shelter=forestGI*(1.-smoothstep(2.,14.,lift))*localGI;
          float groundView=.5-.5*dot(normal,viewMatrix[1].xyz);
          float beach=smoothstep(-1.,2.,land.y)*(1.-forestGI);
          vec3 groundLight=mix(vec3(.12,.45,.47),vec3(1.,.81,.55),beach);
          groundLight=mix(groundLight,vec3(.43,.48,.25),forestGI);
          vec3 flux=groundLight*uSunCol*max(uSunDir.y,0.)*(1.-uNight*.87);
          reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(.69,.77,.78),shelter);
          reflectedLight.indirectDiffuse+=diffuseColor.rgb*flux*localGI*(.105+.55*groundView)/(1.+lift*.16);
          reflectedLight.indirectDiffuse*=mix(.53,1.,smoothstep(.0,1.2,lift))*localGI+1.-localGI;
          // Diffuse sky entering the back of a leaf and scattering inside the crown.
          vec3 skyFlux=mix(uDiffuseSky,vec3(dot(uDiffuseSky,vec3(.22,.68,.10))),.55);
          reflectedLight.indirectDiffuse+=diffuseColor.rgb*skyFlux*(1.-.52*shelter)*${o.trans?'.46':o.bark?'.70':'.34'};
          ${o.trans?`
            // Thin leaf transmission uses the directional light after shadow filtering.
            #if NUM_DIR_LIGHTS > 0
              float mu=dot(normal,directLight.direction);
              float forwardScatter=pow(max(0.,dot(-normalize(vViewPosition),directLight.direction)),4.);
              float transmit=.044+.49*max(0.,-mu)+forwardScatter*(.61+.33*abs(mu));
              vec3 transmitted=diffuseColor.rgb*vec3(1.19,1.04,.72)*leafSun;
              reflectedLight.directDiffuse+=transmitted*transmit*${(o.trans*.88).toFixed(3)};
              reflectedLight.indirectDiffuse*=vec3(1.08,1.07,1.055);
            #endif
          `:''}
        }
        ${o.matte&&!o.trans ? 'reflectedLight.directSpecular*=0.; reflectedLight.indirectSpecular*=0.;' : o.trans ? 'reflectedLight.directSpecular*=gl_FrontFacing?.053:.023; reflectedLight.indirectSpecular*=gl_FrontFacing?.081:.047;' : 'reflectedLight.directSpecular*=.35; reflectedLight.indirectSpecular*=.3;'}`);
    if(o.scannedStem||o.stem||o.bark){
      // Only base vertices sample the resident height field. Let roots descend
      // into a downhill bank without tilting the trunk or moving the crown.
      sh.vertexShader='uniform sampler2D uLandGI; uniform vec2 uLandOrigin;\n'+sh.vertexShader.replace('wp=modelMatrix*wp;',`wp=modelMatrix*wp;
        #ifdef USE_INSTANCING
        if(t.y<.86&&aLod<3.5){
          vec2 coord=(wp.xz-uLandOrigin+.5)/${HN}.;
          if(all(greaterThan(coord,vec2(0.)))&&all(lessThan(coord,vec2(1.)))){
            float soil=textureLod(uLandGI,coord,0.).r;
            wp.y+=clamp(soil-base.y,-1.8,.7)*(1.-smoothstep(-.22,.86,t.y));
          }
        }
        #endif`);
      sh.fragmentShader=sh.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
        vec3 trunkNormal=normalize(vNormal*mat3(viewMatrix));
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*uDiffuseSky*(.17+.14*max(trunkNormal.y,0.));
      `);
    }
    if(o.stem){
      sh.vertexShader=sh.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      #ifdef USE_INSTANCING
        vUv+=fract(instanceMatrix[3].xz*mat2(.369,.107,-.297,.611));
      #endif`);
    }
    if(o.scannedStem){
      sh.vertexShader=sh.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      #ifdef USE_INSTANCING
        vec2 phase=fract(instanceMatrix[3].xz*mat2(.477,.321,-.259,.671));
        vUv+=phase;
        vUv.y+=(phase.x-.5)*uv.y*.18;
      #endif`);
      sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 grainP=cameraPosition-vViewPosition*mat3(viewMatrix);
      float stain=texture2D(uLandGI,((grainP.xz-uLandOrigin+.5)/${HN}.)).x;
      float foot=1.-smoothstep(.05,1.62,grainP.y-stain);
      diffuseColor.rgb*=mix(vec3(1.),vec3(.61,.70,.53),foot*.58);
      `)
    }
    if(o.bark) sh.fragmentShader=NOISE_GLSL+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 bw=cameraPosition-vViewPosition*mat3(viewMatrix);
      vec3 bn=normalize(vNormal*mat3(viewMatrix));
      float fissure=mix(vnoise(bw.xy*vec2(24.,1.9)),vnoise(bw.zy*vec2(24.,1.9)),abs(bn.x));
      float patches=vfbm(bw.xz*2.6+bw.y*vec2(.46,.21));
      float mossPatch=smoothstep(.51,.75,patches+.09*bn.y+.12*bn.z);
      diffuseColor.rgb*=mix(.74,1.19,smoothstep(.21,.73,fissure));
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.73,.96,.59),mossPatch);
    `);
    /* authored leaf normals stay as they are on both faces */
    if(o.keep) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal = normal * faceDirection;',''));
    if(o.sphereNormals) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal=normalize(vNormal);');
  };
  mat.customProgramCacheKey = ()=> 'wind-'+mode+JSON.stringify(o)+(mat.alphaToCoverage?'c':'');
  return mat;
}
function foliage(mode, params, o={}){
  const soft = !!params.alphaTest;
  const mat = windPatch(lit(new THREE.MeshStandardMaterial(Object.assign({vertexColors:true, roughness:0.72, metalness:0}, params, soft?{alphaToCoverage:true}:{}))), mode, o);
  const depth = windPatch(new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking, map:params.map||null, alphaTest:params.alphaTest||0, side:THREE.DoubleSide}), mode, {depth:true, mip:o.mip});
  return {mat, depth};
}

/* split instances into map cells so off-screen plants are skipped */
function scatter(geo, m, items, o={}){
  const cell=o.cell||60, groups=new Map(), meshes=[];
  for(const it of items){
    const e=it.matrix.elements, key=Math.floor(e[12]/cell)+','+Math.floor(e[14]/cell);
    if(!groups.has(key)) groups.set(key,[]); groups.get(key).push(it);
  }
  for(const list of groups.values()){
    const g=new THREE.BufferGeometry();
    for(const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    g.setIndex(geo.index);
    const box=new THREE.Box3(), p=V3();
    list.forEach(it=>box.expandByPoint(p.setFromMatrixPosition(it.matrix)));
    g.boundingSphere=box.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius+=o.reach||6;
    if(list[0].base){
      const a=new Float32Array(list.length*3); list.forEach((it,i)=>{ a[i*3]=it.base.x; a[i*3+1]=it.base.y; a[i*3+2]=it.base.z; });
      g.setAttribute('aBase', new THREE.InstancedBufferAttribute(a,3));
    }
    const mesh=new THREE.InstancedMesh(g, m.mat||m, list.length);
    // The geometry carries the world-space bounds of the entire batch.
    mesh.frustumCulled=true;
    if(o.far&&!o.at) culled.push({mesh, far:o.far});
    list.forEach((it,i)=>{ mesh.setMatrixAt(i,it.matrix); if(it.color) mesh.setColorAt(i,it.color); });
    if(m.depth) mesh.customDepthMaterial=m.depth;
    mesh.castShadow=o.cast!==false; mesh.receiveShadow=o.receive!==false;
    if(o.layer) mesh.layers.set(o.layer);
    mesh.userData.full=list.length;
    scene.add(mesh); meshes.push(mesh);
  }
  return meshes;
}
/* detailed geometry nearby, a cheaper one further off and in the water's mirror */
const lods = [];
function scatterLOD(hi, lo, m, items, o){
  if(!items.length) return;
  const a=scatter(hi,m,items,o), b=scatter(lo,m,items,o);
  a.forEach((h,i)=>{ b[i].visible=false; lods.push({hi:h, lo:b[i], at:o.at, far:o.far||Infinity, active:true, near:true}); });
}
function updateLOD(cam, range){
  for(const l of lods){ const s=l.hi.geometry.boundingSphere; const d=cam.distanceTo(s.center)-s.radius; l.active=d<l.far*range; l.near=d<l.at*range; l.hi.visible=l.active&&l.near; l.lo.visible=l.active&&!l.near; }
}
function mirrorLOD(on){ for(const l of lods){ l.hi.visible=l.active&&!on&&l.near; l.lo.visible=l.active&&(on||!l.near); } }

/* ---------------- textures painted in code ---------------- */
/* canvas art to a mip-mapped cut-out; transparent texels take the leaf colour so edges stay clean */
function alphaTex(w,h,draw){
  const c=document.createElement('canvas'); c.width=w; c.height=h;
  const x=c.getContext('2d'); draw(x,w,h);
  const d=new Uint8Array(x.getImageData(0,0,w,h).data.buffer);
  let R=0,G=0,B=0,n=0;
  for(let i=0;i<d.length;i+=4) if(d[i+3]>200){ R+=d[i]; G+=d[i+1]; B+=d[i+2]; n++; }
  n=n||1;
  for(let i=0;i<d.length;i+=4) if(d[i+3]<10){ d[i]=R/n; d[i+1]=G/n; d[i+2]=B/n; d[i+3]=0; }
  const t=new THREE.DataTexture(d,w,h,THREE.RGBAFormat);
  t.encoding=THREE.sRGBEncoding; t.magFilter=THREE.LinearFilter; t.minFilter=THREE.LinearMipmapLinearFilter;
  t.generateMipmaps=true; t.anisotropy=ANISO; t.needsUpdate=true; return t;
}
function paintLeaf(c,x,y,a,len,wid,h,s,l,r){
  c.save(); c.translate(x,y); c.rotate(a);
  c.strokeStyle=`hsl(${h-12},${s}%,${l+8}%)`; c.lineWidth=Math.max(1,wid*.1); c.beginPath(); c.moveTo(0,0); c.lineTo(len*.16,0); c.stroke();
  c.beginPath(); c.moveTo(len*.12,0);
  c.bezierCurveTo(len*.28,-wid*1.1, len*.7,-wid*.9, len,0);
  c.bezierCurveTo(len*.7,wid*.9, len*.28,wid*1.1, len*.12,0);
  const g=c.createLinearGradient(0,-wid,0,wid);
  g.addColorStop(0,`hsl(${h},${s}%,${l+9}%)`); g.addColorStop(.47,`hsl(${h},${s}%,${l+2}%)`); g.addColorStop(.53,`hsl(${h+4},${s}%,${l-6}%)`); g.addColorStop(1,`hsl(${h},${s}%,${l-1}%)`);
  c.fillStyle=g; c.fill();
  c.strokeStyle=`hsla(${h-18},${s}%,${l+24}%,.85)`; c.lineWidth=Math.max(.8,wid*.075);
  c.beginPath(); c.moveTo(len*.12,0); c.quadraticCurveTo(len*.55,(r()-.5)*wid*.2,len*.93,0); c.stroke();
  if(wid>10){
    c.lineWidth=Math.max(.6,wid*.03); c.globalAlpha=.5;
    for(let i=0;i<5;i++){ const u=len*(.2+i*.13), reach=wid*.66*Math.sin(Math.PI*(.25+i*.13));
      for(const sd of [-1,1]){ c.beginPath(); c.moveTo(u,0); c.quadraticCurveTo(u+len*.08,sd*reach*.55,u+len*.15,sd*reach); c.stroke(); } }
    c.globalAlpha=1;
  }
  if(r()<.07){ c.fillStyle=`hsla(34,60%,26%,.85)`; c.beginPath(); c.ellipse(len*(.4+r()*.45),(r()-.5)*wid,wid*.18,wid*.13,r()*3,0,TAU); c.fill(); }
  c.restore();
}
/* a spray of twigs and leaves seen face on */
function sprayTex(seed, o){
  return alphaTex(1024,1024,(c)=>{
    const r=rng(seed), tw=[];
    for(let i=0;i<o.twigs;i++){
      const a=i/o.twigs*TAU+r()*.6, d=250+r()*170;
      const t={a, x:512+Math.cos(a)*d, y:512+Math.sin(a)*d, mx:512+Math.cos(a+.45)*d*.5, my:512+Math.sin(a+.45)*d*.5};
      tw.push(t);
      c.strokeStyle='#4b3b22'; c.lineWidth=5+r()*4; c.beginPath(); c.moveTo(512,512); c.quadraticCurveTo(t.mx,t.my,t.x,t.y); c.stroke();
    }
    const at=(t,q)=>[(1-q)*(1-q)*512+2*q*(1-q)*t.mx+q*q*t.x, (1-q)*(1-q)*512+2*q*(1-q)*t.my+q*q*t.y];
    for(let j=0;j<o.per;j++){
      const q=.14+.86*j/(o.per-1||1);
      for(const t of tw){
        const [x,y]=at(t,q), [x2,y2]=at(t,Math.min(1,q+.03));
        const dir=Math.atan2(y2-y,x2-x)||t.a, side=(j&1)?1:-1;
        const a=dir+(j===o.per-1?0:side*(.6+r()*.7))+(r()-.5)*.4;
        const h=o.hue+r()*20-10, s=o.sat+r()*14-7, l=o.light+j/o.per*8+r()*10-5+(r()<.06?12:0);
        paintLeaf(c,x,y,a,o.len*(.72+r()*.5),o.wid*(.75+r()*.45),h,s,l,r);
        if(o.pairs) paintLeaf(c,x,y,dir-side*(.8+r()*.4),o.len*(.7+r()*.4),o.wid*(.7+r()*.4),h,s,l-3,r);
      }
    }
    if(o.flowers) for(let i=0;i<o.flowers;i++){
      const a=r()*TAU, d=Math.sqrt(r())*330, x=512+Math.cos(a)*d, y=512+Math.sin(a)*d, s=16+r()*14, h=6+r()*20;
      for(let k=0;k<5;k++){ const b=k/5*TAU+r()*.4; c.fillStyle=`hsl(${h+r()*8},${85+r()*10}%,${44+r()*16}%)`;
        c.beginPath(); c.ellipse(x+Math.cos(b)*s*.7,y+Math.sin(b)*s*.7,s*.72,s*.42,b,0,TAU); c.fill(); }
      c.fillStyle='#ffd25a'; c.beginPath(); c.arc(x,y,s*.22,0,TAU); c.fill();
    }
  });
}
const SPRAYS = [
  sprayTex(11,{twigs:15, per:17, len:88,  wid:24, hue:96,  sat:48, light:22}),            // small leaves
  sprayTex(29,{twigs:12, per:10, len:150, wid:47, hue:108, sat:44, light:21}),            // mid leaves
  sprayTex(47,{twigs:9,  per:6,  len:225, wid:82, hue:100, sat:50, light:23}),            // broad leaves
  sprayTex(63,{twigs:17, per:13, len:54,  wid:13, hue:88,  sat:55, light:27, pairs:1}),   // fine leaflets
  sprayTex(71,{twigs:15, per:10, len:54,  wid:13, hue:92,  sat:50, light:24, pairs:1, flowers:95})
];

/* one blade of a palm leaflet: pale so the vertex colour sets the green, with a feathered outline */
const leafletTex = alphaTex(128,512,(c,w,h)=>{
  const r=rng(3);
  c.filter='blur(2px)';
  c.beginPath(); c.moveTo(w*.14,0);
  for(let i=0;i<=30;i++){ const v=i/30; c.lineTo(w*(.93+Math.sin(v*37)*.025-Math.max(0,v-.8)*1.9), v*h); }
  for(let i=30;i>=0;i--){ const v=i/30; c.lineTo(w*(.07+Math.sin(v*29+1)*.025+Math.max(0,v-.8)*1.9), v*h); }
  c.fillStyle='rgb(222,230,200)'; c.fill(); c.filter='none';
  c.save(); c.globalCompositeOperation='source-atop';
  for(let x=4;x<w;x+=7){ c.strokeStyle=`rgba(${120+r()*40},${140+r()*30},90,${.18+r()*.3})`; c.lineWidth=1+r()*1.6; c.beginPath(); c.moveTo(x+r()*3,0); c.lineTo(x+r()*3-1.5,h); c.stroke(); }
  for(let i=0;i<500;i++){ c.fillStyle=r()<.5?'rgba(255,255,225,.22)':'rgba(90,110,50,.2)'; c.fillRect(r()*w,r()*h,1+r()*3,3+r()*12); }
  c.fillStyle='rgba(255,246,185,.95)'; c.beginPath(); c.moveTo(w/2-7,0); c.lineTo(w/2+7,0); c.lineTo(w/2+1,h); c.lineTo(w/2-1,h); c.fill();
  const g=c.createLinearGradient(0,h*.72,0,h); g.addColorStop(0,'rgba(190,140,60,0)'); g.addColorStop(1,'rgba(150,100,50,.85)'); c.fillStyle=g; c.fillRect(0,h*.72,w,h*.28);
  for(let i=0;i<9;i++){ c.fillStyle=`rgba(${120+r()*50},${80+r()*30},35,${.35+r()*.4})`; c.beginPath(); c.ellipse(r()*w,h*.25+r()*h*.7,3+r()*10,6+r()*24,0,0,TAU); c.fill(); }
  c.restore();
  c.globalCompositeOperation='destination-out';
  for(let i=0;i<14;i++){ const y=h*(.3+r()*.68), s=r()<.5?0:w, d=16+r()*24; c.beginPath(); c.moveTo(s,y-4-r()*8); c.lineTo(s+(s?-d:d),y+6); c.lineTo(s,y+3+r()*8); c.fill(); }
});
/* a whole paddle leaf, for the undergrowth */
const paddleTex = alphaTex(512,1024,(c,w,h)=>{
  const r=rng(9), half=v=>w*.485*Math.pow(Math.sin(Math.PI*clamp(v*.93+.05,0,1)),.7);
  c.beginPath(); c.moveTo(w/2,0);
  for(let i=0;i<=40;i++){ const v=i/40; c.lineTo(w/2+half(v)*(1+Math.sin(v*31)*.018), v*h); }
  for(let i=40;i>=0;i--){ const v=i/40; c.lineTo(w/2-half(v)*(1+Math.sin(v*27+2)*.018), v*h); }
  const g=c.createLinearGradient(0,0,w,0); g.addColorStop(0,'hsl(96,34%,17%)'); g.addColorStop(.49,'hsl(92,36%,21%)'); g.addColorStop(.51,'hsl(100,36%,14%)'); g.addColorStop(1,'hsl(98,32%,18%)');
  c.fillStyle=g; c.fill(); c.save(); c.clip();
  for(let i=0;i<900;i++){ c.fillStyle=`hsla(${80+r()*40},60%,${15+r()*30}%,.16)`; c.beginPath(); c.arc(r()*w,r()*h,3+r()*22,0,TAU); c.fill(); }
  for(let v=.02;v<.93;v+=.052){ for(const s of [-1,1]){ c.strokeStyle='hsla(78,30%,36%,.7)'; c.lineWidth=4.5-v*2; c.beginPath(); c.moveTo(w/2,v*h);
        c.quadraticCurveTo(w/2+s*w*.22,v*h+h*.035, w/2+s*w*.52,v*h+h*.13); c.stroke();
        c.strokeStyle='hsla(100,50%,14%,.5)'; c.lineWidth=2; c.beginPath(); c.moveTo(w/2,v*h+9); c.quadraticCurveTo(w/2+s*w*.22,v*h+h*.035+11, w/2+s*w*.52,v*h+h*.13+11); c.stroke(); } }
  c.fillStyle='hsl(76,50%,52%)'; c.beginPath(); c.moveTo(w/2-10,0); c.lineTo(w/2+10,0); c.lineTo(w/2+1,h*.96); c.lineTo(w/2-1,h*.96); c.fill();
  c.restore();
  c.globalCompositeOperation='destination-out';
  for(let i=0;i<9;i++){ const v=.2+r()*.7, s=i&1?1:-1, x=w/2+s*half(v), d=half(v)*(.25+r()*.55);
    c.beginPath(); c.moveTo(x+s*6,v*h-4-r()*7); c.lineTo(x-s*d,v*h-d*.45); c.lineTo(x+s*6,v*h+4+r()*9); c.fill(); }
});

/* palm trunk: leaf scars and split fibres */
const barkTex = canvasTex(256,512,(c,w,h)=>{
  const r=rng(5); c.fillStyle='#93826a'; c.fillRect(0,0,w,h);
  for(let i=0;i<5200;i++){ const x=r()*w, y=r()*h, l=5+r()*30, v=55+r()*135|0;
    c.strokeStyle=`rgba(${v+12},${v},${v-18},${.2+r()*.38})`; c.lineWidth=.6+r()*1.7; c.beginPath(); c.moveTo(x,y); c.lineTo(x+r()*4-2,y+l); c.stroke(); }
  for(let y=0;y<h;y+=32){
    for(let x=0;x<w;x+=5){ const o=Math.sin(x*.05+y)*4+r()*5;
      c.fillStyle='rgba(34,25,16,.8)'; c.fillRect(x,y+o,6,2+r()*4);
      c.fillStyle='rgba(214,200,172,.5)'; c.fillRect(x,y+o-4,6,3); }
  }
  for(let i=0;i<46;i++){ c.fillStyle=r()<.55?`rgba(190,196,170,${.22+r()*.35})`:`rgba(70,82,42,${.2+r()*.3})`; c.beginPath(); c.ellipse(r()*w,r()*h,3+r()*16,3+r()*12,r()*3,0,TAU); c.fill(); }
});
/* broadleaf trunk: deep vertical furrows, lichen and moss */
const furrowTex = canvasTex(512,1024,(c,w,h)=>{
  const r=rng(15); c.fillStyle='#75644f'; c.fillRect(0,0,w,h);
  const stroke=(x,y,l,wd,col)=>{ c.strokeStyle=col; c.lineWidth=wd; for(const ox of [-w,0,w]){ c.beginPath(); c.moveTo(x+ox,y); c.bezierCurveTo(x+ox+14*Math.sin(y),y+l*.33,x+ox-14*Math.sin(x),y+l*.66,x+ox+Math.sin(x+y)*8,y+l); c.stroke(); } };
  for(let i=0;i<900;i++) stroke(r()*w, r()*h-100, 40+r()*180, 3+r()*9, `rgba(${150+r()*45|0},${134+r()*40|0},${108+r()*34|0},${.3+r()*.5})`);
  for(let i=0;i<520;i++) stroke(r()*w, r()*h-100, 30+r()*190, 1.5+r()*6, `rgba(24,17,10,${.45+r()*.5})`);
  for(let i=0;i<3500;i++){ c.fillStyle=r()<.5?'rgba(20,15,8,.45)':'rgba(215,200,170,.3)'; c.fillRect(r()*w,r()*h,1+r()*4,1+r()*3); }
  for(let i=0;i<160;i++){ const moss=r()<.45; c.fillStyle=moss?`rgba(72,96,30,${.18+r()*.4})`:`rgba(176,184,160,${.16+r()*.36})`;
    const x=r()*w, y=r()*h; for(let k=0;k<14;k++){ c.beginPath(); c.arc(x+(r()-.5)*44,y+(r()-.5)*44,2+r()*9,0,TAU); c.fill(); } }
});

/* ---------------- geometry helpers ---------------- */
/* a continuous tapering limb through a list of points */
function tube(G, pts, rad, sides, col, wind, rep){
  let prev=null, len=0;
  for(let i=0;i<pts.length;i++){
    const p=pts[i], tan=pts[Math.min(i+1,pts.length-1)].clone().sub(pts[Math.max(i-1,0)]).normalize();
    const q=new THREE.Quaternion().setFromUnitVectors(UP,tan);
    if(i) len+=p.distanceTo(pts[i-1]);
    const ring=[];
    for(let k=0;k<=sides;k++){
      const a=k/sides*TAU, n=V3(Math.cos(a),0,Math.sin(a)).applyQuaternion(q), R=typeof rad==='function'?rad(i,a):rad[i];
      ring.push(G.v(p.clone().addScaledVector(n,R), n, k/sides*(rep||1), len*.42, col, wind(p)));
    }
    if(prev) for(let k=0;k<sides;k++) G.quad(prev[k],ring[k],ring[k+1],prev[k+1]);
    prev=ring;
  }
}
/* a creased square of leaves */
function card(G, p, face, spin, size, nrm, col, wind){
  const q=new THREE.Quaternion().setFromUnitVectors(V3(0,0,1),face).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0,0,1),spin));
  const ax=V3(size/2,0,0).applyQuaternion(q), ay=V3(0,size/2,0).applyQuaternion(q), crease=V3(0,0,-size*.16).applyQuaternion(q);
  const col3=[-1,0,1].map(s=>{
    const c=p.clone().addScaledVector(ax,s); if(!s) c.sub(crease);
    const n=nrm.clone().addScaledVector(ax,s*.55/size).normalize();
    return [G.v(c.clone().sub(ay),n,(s+1)/2,0,col,wind), G.v(c.clone().add(ay),n,(s+1)/2,1,col,wind)];
  });
  G.quad(col3[0][0],col3[1][0],col3[1][1],col3[0][1]); G.quad(col3[1][0],col3[2][0],col3[2][1],col3[1][1]);
}
const jitter=(r,k)=>V3((r()-.5)*k,(r()-.5)*k,(r()-.5)*k);

/* ---------------- coconut palms ---------------- */
function frondGeo(seed, dry, pairs, segs, fold){
  const r=rng(seed), G=new Geo(), L=4.3;
  const rachis=t=>V3(L*t*(1-.1*t), L*(.30*t-.46*t*t), Math.sin(t*2.2+seed)*.14*t);
  const stem=lin(dry?0x8a6a35:0x67722c);
  const N=12; let prev=null;
  for(let i=0;i<=N;i++){
    const t=i/N, p=rachis(t), rad=lerp(.06,.006,t), ring=[];
    for(let k=0;k<3;k++){ const a=k/3*TAU+Math.PI/2, n=V3(0,Math.sin(a),Math.cos(a)); ring.push(G.v(p.clone().addScaledVector(n,rad),n,.5,.3,stem,t)); }
    if(prev) for(let k=0;k<3;k++) G.quad(prev[k],prev[(k+1)%3],ring[(k+1)%3],ring[k]);
    prev=ring;
  }
  const down=V3(0,-1,0);
  for(let j=0;j<pairs;j++) for(const side of [-1,1]){
    const t=.09+.9*(j+r()*.5)/pairs, base=rachis(t), tan=rachis(Math.min(1,t+.02)).sub(rachis(t-.02)).normalize();
    const len=L*.214*Math.pow(Math.sin(Math.PI*clamp(t*.82+.14,0,1)),.55)*(.82+r()*.36)*(t>.93?.7:1);
    const perp=new THREE.Vector3().crossVectors(tan,UP).normalize().multiplyScalar(side);
    const dir=perp.clone().multiplyScalar(.86).addScaledVector(tan,.45+t*.55).addScaledVector(down,.12+r()*.2+(dry?.35:0)).normalize();
    const droop=.26+r()*.52+(dry?.5:0);
    const wid=new THREE.Vector3().crossVectors(dir,UP).normalize(); if(wid.dot(tan)<0) wid.negate();
    const w0=.063*(.78+r()*.49)*Math.pow(52/pairs,.81)*(dry?.45:1);
    const shade=.82+r()*.36, torn=r()<.07;
    let row=null;
    for(let s=0;s<=segs;s++){
      const q=s/segs*(torn?.62:1), p=base.clone().addScaledVector(dir,len*q).addScaledVector(down,q*q*len*droop);
      const width=w0*(s===0?.35:Math.sin(Math.PI*clamp(q*.82+.1,0,1)))*(s===segs?.25:1);
      const tan2=dir.clone().addScaledVector(down,2*q*droop).normalize();
      const n=new THREE.Vector3().crossVectors(wid,tan2).normalize(); if(n.y<0) n.negate();
      const c=dry ? lin(0x634735).lerp(lin(0x967554),q) : lin(0x394e27).lerp(lin(0x92a758), q*.39+t*.38);
      if(!dry && q>.75 && r()<.14) c.lerp(lin(0x948238),.55);
      c.multiplyScalar(shade);
      const vw=clamp(t*.65+q*.45,0,1);
      const nl=n.clone(), nr=n.clone(); if(fold){ nl.addScaledVector(wid,-.33).normalize(); nr.addScaledVector(wid,.33).normalize(); }
      const cur=[G.v(p.clone().addScaledVector(wid,width), nl,0,q,c,vw)];
      if(fold) cur.push(G.v(p.clone().addScaledVector(n,-width*.6), n,.5,q,c,vw));
      cur.push(G.v(p.clone().addScaledVector(wid,-width), nr,1,q,c,vw));
      if(row) for(let k=0;k+1<cur.length;k++) G.quad(row[k],row[k+1],cur[k+1],cur[k]);
      row=cur;
    }
  }
  return G.build();
}
const palmSpots = [];   // palms near the home cove, filled by the forest
const footprints = [];  // {x,z,r}: ground that houses and docks have taken
const decks = [];       // {x,z,c,s,len,hw,y}: walkable planking

/* ---- rocks ---- */
const rockMat = lit(new THREE.MeshStandardMaterial({vertexColors:true, roughness:.9}));
rockMat.onBeforeCompile = sh=>{
  Object.assign(sh.uniforms,surfaces);
  sh.uniforms.uNoise=U.uNoise;sh.uniforms.uStoneAir=U.uAmbient;
  sh.vertexShader='varying vec3 vRP; varying vec3 vRN;\n'+sh.vertexShader.replace('#include <project_vertex>',
    `#include <project_vertex>
     vec4 rp=vec4(transformed,1.); vec3 rn=objectNormal;
     #ifdef USE_INSTANCING
       rp=instanceMatrix*rp;
       mat3 rockBasis=mat3(instanceMatrix);
       rn=rockBasis*(rn/vec3(dot(rockBasis[0],rockBasis[0]),dot(rockBasis[1],rockBasis[1]),dot(rockBasis[2],rockBasis[2])));
     #endif
     vRP=(modelMatrix*rp).xyz; vRN=normalize(mat3(modelMatrix)*rn);`);
  sh.fragmentShader=scanShader+'uniform vec3 uStoneAir;uniform sampler2D uNoise; varying vec3 vRP; varying vec3 vRN;\n'+sh.fragmentShader
    .replace('#include <map_fragment>',`
      vec3 bw=abs(vRN); bw/=bw.x+bw.y+bw.z;
      vec4 tx=texture(uNoise,vRP.zy*.21)*bw.x+texture(uNoise,vRP.xz*.21)*bw.y+texture(uNoise,vRP.xy*.21)*bw.z;
      vec4 tf=texture(uNoise,vRP.zy*.93)*bw.x+texture(uNoise,vRP.xz*.93)*bw.y+texture(uNoise,vRP.xy*.93)*bw.z;
      diffuseColor.rgb*=(.55+.9*tx.b)*(.7+.6*tf.a)*(1.-tx.r*.35);
      float moss=smoothstep(.55,.85,vRN.y+(tf.b-.5)*.8)*smoothstep(1.3,2.4,vRP.y);
      diffuseColor.rgb=mix(diffuseColor.rgb, vec3(.05,.10,.015)*(.6+tf.a), moss);
      vec3 stoneSlope=vec3(0.);
      if(uScan>.5){
        vec3 baseStone;
        triplanarStone(vRP,normalize(vRN),moss,baseStone,stoneSlope);
        diffuseColor.rgb=mix(diffuseColor.rgb,baseStone,.86);
      }
      if(vRP.x>1150.&&vRP.x<1850.&&vRP.z>855.&&vRP.z<1460.){
        // Bedding planes follow a common dip through the separate fragments.
        float datum=vRP.y+.123*vRP.x-.081*vRP.z+.48*(tx.g-.5)+.12*(tf.b-.5);
        float part=abs(fract(datum*.42+.14*tx.a)-.5);
        float veil=1.-smoothstep(.015,.085+fwidth(datum),part);
        float ridge=1.-smoothstep(.12,.4,fwidth(datum));
        vec3 tint=mix(vec3(.48,.54,.59),vec3(.81,.79,.69),smoothstep(.25,.78,tx.b+.21*sin(datum*.59)));
        diffuseColor.rgb*=tint*(1.-.24*veil*ridge);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.034,.060,.014)*(.61+tf.a),moss*.59);
      }
      float wetR=1.-smoothstep(.15,.6,vRP.y+(tf.b-.5)*.3);
      // Porous limestone stays lighter than basalt even in the splash zone.
      float springRock=(1.-smoothstep(158.,175.,abs(vRP.x-542.)))*(1.-smoothstep(320.,340.,abs(vRP.z+480.)));
      float beachStone=springRock*.92+(1.-smoothstep(1.,8.,abs(vRP.y)))*(1.-smoothstep(270.,390.,length(vRP.xz))+
         1.-smoothstep(260.,370.,length(vRP.xz-vec2(1510.,1140.))));
      vec3 calcite=mix(vec3(.235,.186,.132),vec3(.52,.476,.374),.25+.53*tx.b+.21*tf.a);
      diffuseColor.rgb=mix(diffuseColor.rgb,calcite,beachStone*(.44+.22*smoothstep(8.,65.,length(vViewPosition))));
      if(springRock>.01){
        float damp=smoothstep(.25,.79,tx.g+tf.b*.21);
        float band=.5+.5*sin(vRP.y*15.+vRP.x*3.8+vRP.z*2.+tf.b);
        diffuseColor.rgb*=mix(vec3(.82,.78,.72),vec3(1.12,1.08,.97),tx.b+.19*band);
        diffuseColor.rgb+=vec3(.042,.039,.034)*(.64+.47*tf.a)*smoothstep(-.23,.75,vRN.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.052,.079,.024)*(.5+tf.b),.43*damp*moss);
      }
      diffuseColor.rgb*=1.-(.55-.26*beachStone)*wetR*step(-.4,vRP.y);
    `)
    .replace('#include <aomap_fragment>',`#include <aomap_fragment>
      float shoreR=1.-smoothstep(260.,368.,length(vRP.xz-vec2(1510.,1140.)));
      float skylightR=.32+.48*(1.-abs(vRN.y))+.16*vRN.y;
      float waterR=1.-smoothstep(1.,19.,vRP.y);
      reflectedLight.indirectDiffuse+=max(shoreR,.72*beachStone)*diffuseColor.rgb*uStoneAir*skylightR*
        (vec3(1.04,1.01,1.)+waterR*vec3(.26,.42,.48))*(.53+.62*tf.a);
    `)
    .replace('#include <normal_fragment_maps>', 'normal=normalize(normal+mat3(viewMatrix)*stoneSlope);')
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(roughness,.25,(1.-smoothstep(.15,.6,vRP.y))*step(-.3,vRP.y));');
};
function rockGeo(seed,sw,sh){
  const g=new THREE.SphereGeometry(1,sw,sh), P=g.attributes.position, p=V3(), col=[];
  for(let i=0;i<P.count;i++){
    p.fromBufferAttribute(P,i);
    const n=p.clone();
    const big=noise3(n.x*1.3+seed,n.y*1.3,n.z*1.3), mid=noise3(n.x*3.1,n.y*3.1+seed,n.z*3.1), sm=noise3(n.x*9,n.y*9,n.z*9+seed);
    const ridge=1-Math.abs(noise3(n.x*2.2,n.y*4.5+seed,n.z*2.2)*2-1);
    const s=.55+big*.75+(mid-.5)*.34+(sm-.5)*.09+ridge*.12;
    p.multiplyScalar(s); p.y*=.72; P.setXYZ(i,p.x,p.y,p.z);
    const c=lin(0x8d8276).lerp(lin(0xb3a48c),mid).multiplyScalar(.75+ridge*.35); col.push(c.r,c.g,c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col,3));
  g.computeVertexNormals(); return g;
}
const rockGeos=[1,8,15].map(s=>rockGeo(s,24,18)), rockLo=[1,8,15].map(s=>rockGeo(s,12,9)), rockSm=[1,8,15].map(s=>rockGeo(s,9,7));
{
  const r=rng(19), items=[[],[],[]], small=[[],[],[]];
  const add=(x,z,s,solid)=>{
    const d=coastD(x,z); if(d>22||d<-34) return;   // boulders belong on the shore
    s=Math.min(.58,s*.68);
    const y=groundH(x,z)+s*.034;
    (s<.6?small:items)[r()*3|0].push({matrix:M4(V3(x,y,z), new THREE.Euler((r()-.5)*.4,r()*TAU,(r()-.5)*.4),V3(s,.39*s,.84*s))});
    if(solid&&s>.7) colliders.push({x,z,r:s*.8, top:y+s*.6});
    if(s>.22) aoSpots.push({x,z,r:s*1.4,a:Math.min(.92,.5+s*.3),core:.5});
  };
  const cluster=(a,d,n,spread,big)=>{
    const rad=coastRadius(a)-d, cx=Math.cos(a)*rad, cz=Math.sin(a)*rad;
    for(let i=0;i<n;i++){ const x=cx+(r()-.5)*spread, z=cz+(r()-.5)*spread; const s=i<3?big*(.7+r()*.6):.2+r()*.8; if(clear(x,z,s)) add(x,z,s,true); }
  };
  cluster(.95,0,30,18,3.2); cluster(2.55,-1,26,15,2.6); cluster(-.3,-2,34,20,3.6); cluster(-1.9,0,28,17,2.8);
  cluster(-2.8,1,16,12,2.0); cluster(1.22,-6,9,9,1.8); cluster(.15,-18,8,7,2.4);
  // No boulders on the sand spit. Preserve the pebble scatter sequence.
  for(let i=0;i<12;i++)r();
  for(let i=0;i<420;i++){ const a=r()*TAU, d=r()*46-30, rad=coastRadius(a)-d; const x=Math.cos(a)*rad, z=Math.sin(a)*rad; if(clear(x,z,.5)) add(x,z,.05+Math.pow(r(),3)*.42,false); }
  items.forEach((it,v)=>scatterLOD(rockGeos[v], rockLo[v], rockMat, it, {reach:6, at:30}));
  small.forEach((it,v)=>scatter(rockSm[v], rockMat, it, {reach:2, cast:false, cell:28, far:75}));
}

/* shells and pebbles on the sand */
{
  const r=rng(61), shell=new THREE.SphereGeometry(1,10,5,0,TAU,0,Math.PI/2), P=shell.attributes.position;
  for(let i=0;i<P.count;i++){ const a=Math.atan2(P.getZ(i),P.getX(i)); const k=1+Math.sin(a*11)*.09; P.setXYZ(i,P.getX(i)*k,P.getY(i)*.38,P.getZ(i)*k*.8); }
  shell.computeVertexNormals();
  const items=[];
  for(let i=0;i<900;i++){
    let x,z; if(i<380){ x=START.x+(r()-.35)*44; z=START.z+(r()-.5)*16; } else { const a=r()*TAU, rad=coastRadius(a)-1-r()*9; x=Math.cos(a)*rad; z=Math.sin(a)*rad; }
    const d=coastD(x,z); if(d<.5||d>16) continue;
    items.push({matrix:M4(V3(x,groundH(x,z)+.004,z), new THREE.Euler((r()-.5)*.4,r()*TAU,(r()-.5)*.4), .018+Math.pow(r(),3)*.075), color:lin([0xf3e3d0,0xe8b9a0,0xcfc3b4,0xf7f1e6,0x8c7a6a][r()*5|0])});
  }
  scatter(shell, lit(new THREE.MeshStandardMaterial({roughness:.45, side:THREE.DoubleSide})), items, {layer:1, cast:false, reach:1, cell:24, far:36});
}

// Short fans of broken stone at the foot of the cliff. Keep the larger
// blocks embedded in the bank and leave open stretches of water between fans.
{
 const r=rng(2494),slabs=[[],[],[]],s=ISLES[0];
 for(let j=0;j<123;j++){
   const a=(j+.92*r())*TAU/123,co=Math.cos(a),si=Math.sin(a);
   let l=75,h=365;
   for(let k=0;k<12;k++){const m=(l+h)*.5;if(coastDistRaw(s.x+m*co,s.z+m*si)>0)l=m;else h=m}
   const x=s.x+l*co,z=s.z+l*si;
   if((z>1130&&Math.abs(x-talonTrail(z))<16)||fbm(x*.019,z*.022,3)<.51)continue;
   const spread=1.8+3.2*r(),count=3+Math.floor(r()*4);
   for(let k=0;k<count;k++){
     const scale=k===0?spread*.28:spread*(.04+.16*r()**2);
     const side=(r()-.5)*spread*(k===0?.6:3.8),off=k===0?-.5:(r()-.25)*spread*1.82;
     const px=x+co*off-si*side,pz=z+si*off+co*side;
     const y=groundH(px,pz);
     if(y>12||y< -scale*.66)continue;
     const shape=V3(scale*(.77+r()*.51),scale*(.34+r()*.33),scale*(.53+r()*.32));
     const tilt=new THREE.Euler((r()-.5)*.87,-a+1.57+(r()-.5)*1.3,(r()-.5)*.85,"YXZ");
     slabs[Math.floor(3*r())].push({matrix:M4(V3(px,Math.max(-.12*scale,y-.18*scale),pz),tilt,shape)});
   }
 }
 slabs.forEach((batch,i)=>scatterLOD(rockLo[i],rockSm[i],rockMat,batch,{cell:128,reach:16,far:760,at:88}));
}
/* ---------------- prehistoric jungle: conifers, broad old trees, tree ferns, cycads, ground ferns ----------------
   All matte: painted leaf textures with their own relief, no shine, light only comes through from behind. */
const JUNGLE = (()=>{
  const canvas=(w,h)=>{ const c=document.createElement('canvas'); c.width=w; c.height=h; return c; };
  const h3=(x,y,z)=>{ let h=(Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(z,1440662683))|0; h=Math.imul(h^(h>>>13),1274126177); return ((h^(h>>>16))>>>0)/4294967296; };
  const noise=(x,y,z)=>{ const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),s=t=>t*t*(3-2*t),u=s(x-i),v=s(y-j),w=s(z-k),L=(a,b,t)=>a+(b-a)*t;
    return L(L(L(h3(i,j,k),h3(i+1,j,k),u),L(h3(i,j+1,k),h3(i+1,j+1,k),u),v),L(L(h3(i,j,k+1),h3(i+1,j,k+1),u),L(h3(i,j+1,k+1),h3(i+1,j+1,k+1),u),v),w); };
  const col=(r,g,b)=>new THREE.Color(r,g,b);

  /* paint a colour picture and a height picture together */
  const painter=(W,H)=>{ const c=canvas(W,H),x=c.getContext('2d'),hc=canvas(W,H),y=hc.getContext('2d');
    y.fillStyle='#000'; y.fillRect(0,0,W,H); x.lineCap=y.lineCap='round';
    const stroke=(ax,ay,bx,by,w,cl,ht)=>{ x.strokeStyle=cl; x.lineWidth=w; x.beginPath(); x.moveTo(ax,ay); x.lineTo(bx,by); x.stroke();
      y.strokeStyle=`rgb(${ht},${ht},${ht})`; y.lineWidth=w*.75; y.beginPath(); y.moveTo(ax,ay); y.lineTo(bx,by); y.stroke(); };
    return {c,x,hc,y,stroke}; };
  function normalTex(height,str){ const w=height.width,h=height.height,s=height.getContext('2d').getImageData(0,0,w,h).data,o=canvas(w,h),x=o.getContext('2d'),d=x.createImageData(w,h);
    const g=(i,j)=>s[(((j+h)%h)*w+((i+w)%w))*4]/255;
    for(let j=0;j<h;j++) for(let i=0;i<w;i++){ const nx=(g(i-1,j)-g(i+1,j))*str, ny=(g(i,j+1)-g(i,j-1))*str, l=Math.hypot(nx,ny,1), k=(j*w+i)*4;
      d.data[k]=(nx/l*.5+.5)*255; d.data[k+1]=(ny/l*.5+.5)*255; d.data[k+2]=(1/l*.5+.5)*255; d.data[k+3]=255; }
    x.putImageData(d,0,0); const t=new THREE.CanvasTexture(o); t.flipY=false; t.anisotropy=ANISO; return t; }
  /* see-through pixels carry leaf colour so edges never fringe pale */
  function cutTex(p,rgb,str){ const w=p.c.width,h=p.c.height, d=p.x.getImageData(0,0,w,h), t=new Uint8Array(d.data.buffer);
    for(let i=0;i<t.length;i+=4) if(t[i+3]<8){ t[i]=rgb[0]; t[i+1]=rgb[1]; t[i+2]=rgb[2]; t[i+3]=0; }
    const tex=new THREE.DataTexture(t,w,h,THREE.RGBAFormat); tex.encoding=THREE.sRGBEncoding; tex.generateMipmaps=true;
    tex.minFilter=THREE.LinearMipmapLinearFilter; tex.magFilter=THREE.LinearFilter; tex.anisotropy=ANISO; tex.needsUpdate=true;
    return {map:tex, normal:normalTex(p.hc,str)}; }

  /* conifer spray at true scale: the card is about a metre long, so needles are two centimetres, set on twigs
     that fork from twigs. Canvas row 0 is the stem end. */
  function needleSpray(){
    const W=1024,H=2048,p=painter(W,H),r=rng(3);
    const needles=(ax,ay,bx,by,len,light)=>{ const dx=bx-ax,dy=by-ay,L=Math.hypot(dx,dy),dir=Math.atan2(dy,dx),n=L/2.6|0;
      for(let i=0;i<n;i++){ const t=(i+r())/n, px=ax+dx*t, py=ay+dy*t, a=dir+(i%2?1:-1)*(.6+r()*.6), l=len*(1-t*.3)*(.75+r()*.5);
        const g=40+r()*38+light+t*16; p.stroke(px,py,px+Math.cos(a)*l,py+Math.sin(a)*l, 3+r()*1.2, `rgb(${g*.60|0},${g|0},${g*.58|0})`, 90+r()*165|0); } };
    for(let i=0;i<19;i++){ const t=.03+i/19*.86, sy=H*t, side=i%2?1:-1, l=W*.47*(1-t*.55)*(.8+r()*.35), a=Math.PI/2-side*(.8+r()*.3);
      const bx=W/2+Math.cos(a)*l, by=sy+Math.sin(a)*l;
      p.stroke(W/2,sy,bx,by,6,'#3d3020',90);
      for(let k=0;k<6;k++){ const u=.12+k*.14, qx=W/2+(bx-W/2)*u, qy=sy+(by-sy)*u, b=a+(k%2?1:-1)*(.7+r()*.3), m=l*.36*(1-u*.6);
        const ex=qx+Math.cos(b)*m, ey=qy+Math.sin(b)*m; p.stroke(qx,qy,ex,ey,3,'#47381f',100); needles(qx,qy,ex,ey,30,4); }
      needles(W/2,sy,bx,by,36,0); }
    p.stroke(W/2,0,W/2,H*.93,13,'#453423',120); needles(W/2,H*.06,W/2,H*.96,44,10);
    return cutTex(p,[34,52,34],3.2);
  }
  /* a fern frond (wide toothed leaflets) or a cycad leaf (stiff narrow blades) */
  function frondPaint(stiff){
    const W=512,H=2048,p=painter(W,H),{x,y}=p,r=rng(stiff?29:11), N=stiff?88:36;
    /* one small pointed leaflet from (0,0) along +x */
    const leaflet=(px,py,a,l,w,fill,ht)=>{ for(const [ctx,f] of [[x,fill],[y,ht]]){ ctx.save(); ctx.translate(px,py); ctx.rotate(a); ctx.fillStyle=f; ctx.beginPath(); ctx.moveTo(0,0);
        ctx.quadraticCurveTo(l*.35,-w,l,0); ctx.quadraticCurveTo(l*.35,w,0,0); ctx.fill(); ctx.restore(); } };
    for(let i=0;i<N;i++) for(const s of [-1,1]){ const t=(i+.3+(s>0?.4:0))/N, py=H*t*.955, l=W*.485*Math.sin(Math.PI*(.11+t*.87))*(.86+r()*.22), g=(stiff?48:60)+r()*30;
      const ang=(stiff?.56:.34)+r()*.13, dir=s>0?ang:Math.PI-ang, col_=k=>`rgb(${g*(stiff?.66:.62)*k|0},${g*k|0},${g*(stiff?.5:.38)*k|0})`;
      if(stiff){ leaflet(W/2,py,dir,l,7+r()*3.1,col_(1),'#999'); x.strokeStyle=col_(1.35); x.lineWidth=1.2; x.beginPath(); x.moveTo(W/2,py); x.lineTo(W/2+Math.cos(dir)*l*.9,py+Math.sin(dir)*l*.9); x.stroke(); continue; }
      /* a pinna: its own little stem with rows of pinnules */
      const M=Math.max(4,l/13|0);
      for(let k=0;k<M;k++){ const u=(k+.5)/M, qx=W/2+Math.cos(dir)*l*u, qy=py+Math.sin(dir)*l*u, len=(30*(1-u*.7)+7)*(.85+r()*.3);
        for(const q of [-1,1]) leaflet(qx,qy,dir+q*(.95+r()*.2),len,len*.34,col_(.82+r()*.4),`rgb(${110+r()*120|0},${110+r()*120|0},${110+r()*120|0})`); }
      leaflet(W/2+Math.cos(dir)*l*.93,py+Math.sin(dir)*l*.93,dir,l*.1+10,6,col_(1),'#999');
      x.strokeStyle='rgba(112,122,56,.8)'; x.lineWidth=2.4; x.beginPath(); x.moveTo(W/2,py); x.lineTo(W/2+Math.cos(dir)*l*.95,py+Math.sin(dir)*l*.95); x.stroke(); }
    x.strokeStyle=stiff?'#46521f':'#404a1e'; x.lineWidth=9; x.beginPath(); x.moveTo(W/2,0); x.lineTo(W/2,H*.97); x.stroke();
    return cutTex(p,[46,68,30],2.2);
  }
  /* a bough end of broad leaves */
  function leafSpray(){
    const S=1024,p=painter(S,S),{x,y}=p,r=rng(17);
    const leaf=(px,py,a,l,k)=>{ const w=l*(.3+r()*.08), g=44+k*44+r()*26, yel=r()<.04;
      for(const [ctx,fill] of [[x,`rgb(${g*(yel?1.15:.62)|0},${g*(yel?1.05:1)|0},${g*.40|0})`],[y,`rgb(${90+k*130|0},${90+k*130|0},${90+k*130|0})`]]){
        ctx.save(); ctx.translate(px,py); ctx.rotate(a); ctx.fillStyle=fill; ctx.beginPath(); ctx.moveTo(0,0); ctx.quadraticCurveTo(l*.42,-w*1.3,l,0); ctx.quadraticCurveTo(l*.42,w*1.3,0,0); ctx.fill(); ctx.restore(); }
      x.strokeStyle='rgba(150,165,84,.55)'; x.lineWidth=1.4; x.beginPath(); x.moveTo(px,py); x.lineTo(px+Math.cos(a)*l*.86,py+Math.sin(a)*l*.86); x.stroke(); };
    const N=120;
    for(let i=0;i<N;i++){ const k=i/N; let ex,ey; do{ ex=r()*S; ey=r()*S; }while(Math.hypot((ex-S/2)/(S*.43),(ey-S*.52)/(S*.43))>1);
      const bx=S/2+(ex-S/2)*.35+(r()-.5)*90, by=ey*.55+(r()-.5)*90, a=Math.atan2(ey-by,ex-bx), L=Math.hypot(ex-bx,ey-by);
      p.stroke(bx,by,ex,ey,2.6,'#43361f',80);
      const n=Math.max(4,L/22|0);
      for(let j=0;j<n;j++){ const u=(j+.6)/n, q=j%2?1:-1; leaf(bx+(ex-bx)*u,by+(ey-by)*u,a+q*(.7+r()*.6),40+r()*24,k); }
      leaf(ex,ey,a,44+r()*20,k); }
    for(let i=0;i<7;i++){ const a=r()*Math.PI; p.stroke(S/2,0,S/2+Math.cos(a)*S*.28,S*.14+Math.sin(a)*S*.5,6,'#3a2e1e',70); }
    return cutTex(p,[42,62,30],2.6);
  }

  /* a shoot the length of a hand: one stem, a few side shoots, needles two centimetres long */
  function needleSprig(){
    const W=384,H=512,p=painter(W,H),r=rng(41);
    const run=(ax,ay,bx,by,len)=>{ const dx=bx-ax,dy=by-ay,L=Math.hypot(dx,dy),dir=Math.atan2(dy,dx),n=L/3.4|0;
      for(let i=0;i<n;i++){ const t=(i+r())/n, px=ax+dx*t, py=ay+dy*t, a=dir+(i%2?1:-1)*(.55+r()*.7), l=len*(1-t*.3)*(.7+r()*.55), g=44+r()*46+t*22;
        p.stroke(px,py,px+Math.cos(a)*l,py+Math.sin(a)*l, 3.6+r()*1.4, `rgb(${g*.60|0},${g|0},${g*.55|0})`, 90+r()*165|0); } p.stroke(ax,ay,bx,by,3.5,'#54432a',120); };
    for(let i=0;i<7;i++){ const t=.08+i*.105, side=i%2?1:-1, a=Math.PI/2-side*(.65+r()*.35), l=W*.44*(1-t*.5)*(.75+r()*.4);
      run(W/2,H*t,W/2+Math.cos(a)*l,H*t+Math.sin(a)*l,34); }
    run(W/2,0,W/2,H*.93,40);
    return cutTex(p,[36,56,36],2.6);
  }
  /* a twig end with a dozen separate leaves */
  function leafSprig(){
    const W=512,H=512,p=painter(W,H),{x,y}=p,r=rng(53);
    // Several small lateral twigs per spray. Bake pigment, curled margins and ribs once.
    function blade(px,py,a,l,age){
      const w=l*(.184+r()*.101),curl=(r()-.5)*w*.77,tip=(r()-.5)*w;
      const g=77+27*age+r()*25,red=g*(.59+.21*r()),blue=g*(.34+.17*r());
      for(const ctx of [x,y]){
        const normal=ctx===y;
        ctx.save();ctx.translate(px,py);ctx.rotate(a);
        const tone=q=>normal?'rgb('+[q*149,q*149,q*149].join(',')+')':'rgb('+[q*red,q*g,q*blue].join(',')+')';
        const grad=ctx.createLinearGradient(0,-w,0,w);
        for(const [v,q] of [[0,.61],[.39,.99],[.5,1.16],[.54,.85],[1,.7]])grad.addColorStop(v,tone(q));
        ctx.fillStyle=grad;ctx.beginPath();ctx.moveTo(0,0);
        ctx.bezierCurveTo(l*.28,-w*1.22,l*.59,curl-w*1.27,l,tip);
        ctx.bezierCurveTo(l*.57,curl+w*1.27,l*.22,w,0,0);ctx.fill();
        ctx.strokeStyle=tone(1.28);ctx.lineWidth=1.1;ctx.beginPath();ctx.moveTo(0,0);
        ctx.quadraticCurveTo(l*.5,curl*.42,l*.91,tip*.84);ctx.stroke();
        ctx.strokeStyle=tone(1.055);ctx.lineWidth=.58;
        for(let k=1;k<6;k++)for(const side of [-1,1]){
          const u=.102*k,dy=Math.sin((u+.14)*Math.PI)*w*.68;
          ctx.beginPath();ctx.moveTo(l*u,curl*u*.47);
          ctx.quadraticCurveTo(l*(u+.12),curl*u*.47+side*dy*.37,l*(u+.18),side*dy+curl*.38);ctx.stroke()
        }
        ctx.restore();
      }
    }
    p.stroke(256,0,245,450,5,'#58432b',88);
    for(let j=0;j<7;j++){
      const sign=j%2?1:-1,h=29+51*j+r()*22,ox=256-h*.024;
      const dx=sign*(102+r()*59)*(1-.035*j),dy=41+r()*57;
      p.stroke(ox,h,ox+dx,h+dy,3.4,'#625239',86);
      const angle=Math.atan2(dy,dx);
      for(let k=0;k<4;k++){
        const u=.09+k*.206+r()*.13;
        const v=angle+(k%2?-1:1)*(.54+r()*.81);
        blade(ox+dx*u,h+dy*u,v,68+r()*33,.022*j+u*.69);
      }
      blade(ox+dx*.93,h+dy*.93,angle+(r()-.5)*.52,61+r()*28,.85);
    }
    blade(245,392,1.43,108,.91);
    blade(248,350,2.17,106,.72);
    return cutTex(p,[52,76,36],1.35);
  }
  /* one side leaflet of a fern frond, cut into small lobes */
  function pinnaPaint(){
    const W=256,H=1024,p=painter(W,H),{x,y}=p,r=rng(61);
    const lobe=(px,py,a,l,w,g)=>{ for(const [ctx,fill] of [[x,`rgb(${g*.62|0},${g|0},${g*.38|0})`],[y,`rgb(${110+r()*120|0},${110+r()*120|0},${110+r()*120|0})`]]){
        ctx.save(); ctx.translate(px,py); ctx.rotate(a); ctx.fillStyle=fill; ctx.beginPath(); ctx.moveTo(0,0); ctx.quadraticCurveTo(l*.35,-w,l,0); ctx.quadraticCurveTo(l*.35,w,0,0); ctx.fill(); ctx.restore(); } };
    for(let i=0;i<23;i++) for(const q of [-1,1]){ const t=(i+.3+(q>0?.45:0))/23.5, l=112*Math.pow(1-t,.58)*(.87+r()*.20);
      lobe(W/2,H*t*.95,Math.PI/2-q*(1.1+r()*.25),l,l*.39,48+r()*32+12*t); }
    lobe(W/2,H*.9,Math.PI/2,H*.10,17,80);
    p.stroke(W/2,0,W/2,H*.96,10,'#627138',150);
    return cutTex(p,[46,68,30],2);
  }

  const tex={needle:needleSpray(), fern:frondPaint(false), cycad:frondPaint(true), leaf:leafSpray(), sprigN:needleSprig(), sprigL:leafSprig(), pinna:pinnaPaint()};
  const leafMat=(t,c)=>Object.assign(foliage('tree',{map:t.map, normalMap:t.normal, normalScale:new THREE.Vector2(.82,.82), alphaTest:.38, side:THREE.DoubleSide, roughness:1, color:c},
    {trans:.45, matte:1, keep:1, mip:t===tex.sprigL?256:1024}), {sphere:true});
  const floorMat=(t,c)=>foliage('leaf',{map:t.map, normalMap:t.normal, normalScale:new THREE.Vector2(1.2,1.2), alphaTest:.38, side:THREE.DoubleSide, roughness:1, color:c},{trans:.4, matte:1, keep:1, mip:1024, edge:1});
  const mats={needle:leafMat(tex.needle,col(1.18,1.2,1.12)), fern:leafMat(tex.fern,col(.98,1.04,.9)), cycad:leafMat(tex.cycad,col(.9,.96,.82)), leaf:leafMat(tex.leaf,col(.92,.96,.84)),
    sprigG:leafMat(tex.sprigL,col(1.17,1.04,.91)), floorSprig:floorMat(tex.sprigL,col(1.02,1.08,.86)), floorSprigG:floorMat(tex.sprigL,col(1.4,1.22,.7)), floorSprigN:floorMat(tex.sprigN,col(1.3,1.36,1.22)),
    sprigN:leafMat(tex.sprigN,col(1.34,1.38,1.24)), sprigL:leafMat(tex.sprigL,col(.98,1.03,1.09)), pinna:leafMat(tex.pinna,col(1,1.06,.9)),
    goldFar:leafMat(tex.leaf,col(1.35,1.15,.55)), floorPinna:floorMat(tex.pinna,col(1.60,1.54,1.23)), floorFern:floorMat(tex.fern,col(1.45,1.55,1.3)), floorCycad:floorMat(tex.cycad,col(1.37,1.48,1.08)), bush:floorMat(tex.leaf,col(1.05,1.12,.95))};

  /* a tapering round limb along a path */
  function tube(G,pts,radius,sides,uRep,colour,wind,flare){
    const rows=[]; let len=0; const side=V3(1,0,0);
    // On a trunk, keep the buttresses in the same continuous skin as the bole.
    const bole=flare&&pts[pts.length-1].y>7;
    const original=pts.length-1;
    const rings=[];
    if(bole&&sides>=9){
      for(let i=0;i<original;i++){
        rings.push(i);
        if(pts[i].y<1.6&&pts[i+1].y-pts[i].y>.27)rings.push(i+.5);
      }
      rings.push(original);
      const src=pts;
      pts=rings.map(t=>src[Math.floor(t)].clone().lerp(src[Math.ceil(t)],t%1));
      if(sides>=12)sides+=4;
    }
    pts.forEach((p,k)=>{ if(k) len+=p.distanceTo(pts[k-1]);
      const d=pts[Math.min(k+1,pts.length-1)].clone().sub(pts[Math.max(k-1,0)]).normalize();
      side.sub(d.clone().multiplyScalar(side.dot(d))).normalize(); const up=d.clone().cross(side); const row=[];
      for(let s=0;s<=sides;s++){ const a=s/sides*TAU, o=side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up,Math.sin(a));
        let rr=radius(rings.length?rings[k]/original:k/(pts.length-1)); if(flare) rr*=flare(a,p);
        if(flare)rr*=1+.047*Math.sin(3*a+p.y*.94)+.023*Math.cos(7*a-p.y*.57);
        if(bole){
          const ridge=Math.pow(Math.max(0,Math.cos(4*a+.71*Math.sin(a*3)+.9*p.y)),3);
          rr*=1+Math.exp(-Math.max(0,p.y)*3.5)*(.13+.47*ridge);
        }
        const q=p.clone().addScaledVector(o,rr);
        if(flare&&k===0)q.y=-Math.max(.32,rr*.46);
        const v=len*(wind.preserve?.72:uRep>1?.74:.67);
        const u=s/sides*uRep;
        row.push(G.v(q,o,u+(flare?.034*Math.sin(a*3+p.y*.94):0),v,colour(q,o),wind(q),0)); }
      rows.push(row); });
    if(flare){
      // Match shading to the fluted silhouette, averaging across the UV seam.
      const point=(k,i)=>V3().fromArray(G.p,rows[k][(i+sides)%sides]*3);
      for(let k=0;k<rows.length;k++)for(let i=0;i<=sides;i++){
        const along=point(Math.min(k+1,rows.length-1),i).sub(point(Math.max(0,k-1),i));
        const cross=point(k,i+1).sub(point(k,i-1)).cross(along).normalize();
        const at=rows[k][i]*3;
        V3().fromArray(G.n,at).lerp(cross,.77).normalize().toArray(G.n,at);
      }
    }
    // Round only the root collar; stitch the extra half-steps back to the
    // untouched upper trunk. Keep the seam duplicated for the repeating UVs.
    const extra=[];
    if(bole&&sides>=20){
      const get=(k,i)=>V3().fromArray(G.p,rows[k][(i+sides)%sides]*3);
      for(let k=0;k<rows.length&&pts[k].y<.88;k++){
        const half=[];
        for(let i=0;i<sides;i++){
          const a=rows[k][i],b=rows[k][i+1],p=get(k,i),q=get(k,i+1);
          const mid=p.clone().lerp(q,.5).multiplyScalar(1.125).addScaledVector(get(k,i-1),-.0625).addScaledVector(get(k,i+2),-.0625);
          const normal=V3().fromArray(G.n,a*3).add(V3().fromArray(G.n,b*3)).normalize();
          half.push(G.v(mid,normal,(G.uv[2*a]+G.uv[2*b])*.5,G.uv[2*a+1],colour(mid,normal),wind(mid),0));
        }
        extra.push(half);
      }
    }
    for(let k=0;k<rows.length-1;k++)for(let i=0;i<sides;i++){
      const a=rows[k][i],b=rows[k][i+1],c=rows[k+1][i+1],d=rows[k+1][i];
      if(!extra[k]){G.quad(a,b,c,d);continue}
      const e=extra[k][i];
      if(extra[k+1]){
        const f=extra[k+1][i];G.quad(a,e,f,d);G.quad(e,b,c,f)
      }else{G.tri(a,e,d);G.tri(e,c,d);G.tri(e,b,c)}
    }
  }
  const moss=(seed,tone)=>(q)=>{ const m=clamp((noise(q.x*1.7+seed,q.y*.8,q.z*1.7)-.48)*2.6+(1.8-q.y)*.29,0,1)*Math.max(0,1-q.y/9), ao=(.73+.27*clamp(q.y/2.2,0,1))*(tone||1);
    return col((1-m*.43)*ao,(1-m*.24)*ao,(1-m*.53)*ao); };

  /* a bent leaf card from `at` toward `dir`: nx by ny quads */
  function card(G,at,dir,len,w,o){
    const d=dir.clone().normalize(); let side=d.clone().cross(UP); if(side.lengthSq()<1e-4) side.set(1,0,0); side.normalize().applyAxisAngle(d,o.twist||0);
    const up=side.clone().cross(d).normalize(), ny=o.ny||2, rows=[], c=o.c;
    for(let k=0;k<=ny;k++){ const t=k/ny, row=[];
      for(let s=-1;s<=1;s++){ const arc=Math.sin(Math.PI*t);
        const turn=(o.twist||0)*(.87*t-.44);
        const p=at.clone().addScaledVector(d,len*t).addScaledVector(side,s*w*.5*Math.cos(turn)+arc*len*turn*.31)
          .addScaledVector(up,w*(s*.5*Math.sin(turn)-Math.abs(s)*(o.cup===undefined?.16:o.cup))+.071*len*arc)
          .add(V3(0,-t*t*len*(o.droop||0),0));
        const out=V3(p.x,0,p.z).normalize(), n=up.clone().multiplyScalar(.75).addScaledVector(out,.35).addScaledVector(side,s*.3).add(V3(0,.3,0)).normalize();
        const sh=o.base===undefined?1:lerp(o.base,1,t)*(1+.12*arc+.08*s*turn);
        row.push(G.v(p,n,.5+s*.5,t,col(c.r*sh,c.g*sh,c.b*sh),o.wind(p),o.flut*t)); }
      rows.push(row); }
    for(let k=0;k<ny;k++) for(let s=0;s<2;s++) G.quad(rows[k][s],rows[k][s+1],rows[k+1][s+1],rows[k+1][s]);
  }
  const windOf=H=>p=>Math.pow(clamp(p.y/H,0,1),2)*.55;
  /* a small folded shoot at its own angle; the whole part of aFlut is its own place in the wind's rhythm */
  function sprig(G,at,dir,len,w,roll,c,wind,flut,phase,hub,flat=false){
    const d=dir.clone().normalize(); let side=d.clone().cross(UP); if(side.lengthSq()<1e-4) side.set(1,0,0); side.normalize().applyAxisAngle(d,roll);
    const up=side.clone().cross(d).normalize(); if(up.y<0) up.negate();
    const rows=[];
    for(let k=0;k<2;k++){ const row=[];
      for(let q=-1;q<=1;q++){ if(flat&&q===0)continue;
        const p=at.clone().addScaledVector(d,len*k).addScaledVector(side,q*w*(k?.47:.51)).addScaledVector(up,Math.abs(q)*w*(flat?.06:.18)-k*len*(.16+.075*Math.sin(phase)));
        const out=V3(p.x-hub.x,(p.y-hub.y)*.5,p.z-hub.z).normalize(), n=up.clone().multiplyScalar(.6).addScaledVector(out,.45).add(V3(0,.3,0)).normalize();
        const sh=(k?1.12:.73)*(1+.085*q*Math.cos(phase)); row.push(G.v(p,n,.5+q*.5,k,col(c.r*sh,c.g*sh,c.b*sh),wind(p),phase+(k?flut:flut*.15))); }
      rows.push(row); }
    for(let q=0;q<(flat?1:2);q++) G.quad(rows[0][q],rows[0][q+1],rows[1][q+1],rows[1][q]);
  }
  /* a frond built leaflet by leaflet along an arching stem, each at a slightly different angle */
  function pinnate(G,stem,at,dir,len,o,r){
    const d=dir.clone().normalize(), flat=d.clone().cross(UP); if(flat.lengthSq()<1e-4) flat.set(1,0,0); flat.normalize().applyAxisAngle(d,o.twist||0);
    const pos=t=>at.clone().addScaledVector(d,len*t).add(V3(0,-t*t*len*(o.droop||0),0));
    const M=o.pairs, c=o.c, ph=1+(r()*30|0), fat=o.fat||1;
    for(let i=0;i<M;i++){
      const t=.1+.88*i/M, p=pos(t), fw=pos(t+.04).sub(pos(t-.04)).normalize(), up=flat.clone().cross(fw).normalize(); if(up.y<0) up.negate();
      const l=len*o.wid*.6*Math.sin(Math.PI*(.14+t*.84))*(.82+r()*.3), sh=(.72+.35*t)*(.85+r()*.3);
      for(const q of [-1,1]){
        const v=flat.clone().multiplyScalar(q).addScaledVector(fw,.45+r()*.35).add(V3(0,.12-r()*.45,0)).normalize();
        const across=v.clone().cross(up).normalize().applyAxisAngle(v,(r()-.5)*.7), n=across.clone().cross(v).normalize(); if(n.y<0) n.negate();
        const row=[];
        const segments=M>=12?3:1;
        for(let j=0;j<=segments;j++){
          const k=j/segments;
          for(const e of [-1,1]){
            const x=p.clone().addScaledVector(v,l*k).addScaledVector(across,e*l*.195*fat).addScaledVector(up,l*(.11*Math.sin(Math.PI*k)-k*k*.21));
            const norm=n.clone().addScaledVector(v,k*.41-.16).addScaledVector(across,e*.26).add(V3(0,.26,0)).normalize();
            row.push(G.v(x,norm,.5+e*.5,k,col(c.r*sh*(.7+.36*k),c.g*sh*(.8+.28*k),c.b*sh),o.wind(x),ph+.03+t*.05));
          }
          if(j)G.quad(row[2*j-2],row[2*j-1],row[2*j+1],row[2*j]);
        }
      }
    }
    if(!stem){
      let prev;for(let i=0;i<=M;i++){
        const t=i/M,p=pos(t),row=[];
        for(const e of [-1,1]){
          const a=p.clone().addScaledVector(flat,len*.0055*e*(1-.88*t));
          row.push(G.v(a,UP,.5+e*.006,.1+.7*t,col(.82,.82,.67),o.wind(a),ph));
        }
        if(prev)G.quad(prev[0],prev[1],row[1],row[0]);prev=row;
      }
    }
    if(stem){ const pts=[0,.35,.7,1].map(pos); tube(stem,pts,u=>len*.009*(1-u*.75),3,1,()=>col(.5,.56,.3),o.wind); }
  }

  function conifer(o,far){ return coniferStudy(o,far); }
  /* the conifer from the study, limb for limb and spray for spray */
  function coniferStudy(o,far){
    let shoots=0;
    const H=o.H, seed=o.seed, r=rng(seed), wood=new Geo(), leaf=new Geo(), wind=windOf(H), k=Math.min(1,H/21);
    const lean=V3((r()-.5)*.9,0,(r()-.5)*.9);
    wind.preserve=true;
    const trunkAt=t=>V3(lean.x*t*t+Math.sin(t*5+seed)*.12*t, H*t-.25, lean.z*t*t+Math.cos(t*4+seed)*.12*t);
    const pts=[],rings=[42,22,12,8][far]; for(let i=0;i<=rings;i++) pts.push(trunkAt(Math.pow(i/rings,1.35)));
    tube(wood,pts,u=>1.16*o.rad*Math.pow(1-Math.pow(u,1.35),.85)+.025,[28,18,12,8][far],o.rad>.5?3:2,moss(seed),wind,
      (a,p)=>{ const b=Math.exp(-Math.max(0,p.y)*1.1); return 1+b*(.34+.84*Math.pow(Math.max(0,Math.sin(a*5+seed+.64*Math.sin(a*2)+.18*p.y)),2))+(noise(Math.cos(a)*3,p.y*2.3,seed+Math.sin(a)*3)-.5)*.16; });
    const hubX=lean.x*.4, hubZ=lean.z*.4;
    const shoot=(at,dir,len,shade,phase)=>{ const tone=(.82+r()*.36)*shade, y=r()<.07, roll=(r()-.5)*2.6;
      if(far && shoots++%[1,2,4,8][far]) return; if(far) len*=[1,1.34,1.76,2.34][far];
      sprig(leaf,at,dir,len,len*.66,roll,col(tone*(y?1.36:.81+.19*shade),tone*(y?1.09:1),tone*(1.08-.2*shade)),wind,.11,phase,V3(hubX,at.y-.6,hubZ),far>=1||(at.y>7.5&&len<.39)); };
    /* a twig leaving the bough, with shoots set round it */
    const twig=(at,dir,len,shade)=>{ const d=dir.clone().normalize(), ph=1+(r()*40|0), end=at.clone().addScaledVector(d,len).add(V3(0,-len*.12,0));
      if(!far) tube(wood,[at,at.clone().lerp(end,.72)],u=>.011*(1-u*.7),3,1,()=>col(.5,.43,.34),wind);
      const n=Math.max(2,Math.round(len*6.5));
      for(let i=0;i<n;i++){ const u=(i+.3)/n, q=at.clone().lerp(end,u), sd=d.clone().cross(UP).normalize().applyAxisAngle(d,(r()-.5)*2.4);
        shoot(q,d.clone().multiplyScalar(.75).addScaledVector(sd,(i%2?1:-1)*(.6+r()*.35)),.27+r()*.14,shade,ph+i%3); }
      shoot(end,d,.3+r()*.12,shade*1.08,ph); };
    for(let i=0;i<o.limbs;i++){
      const f=Math.pow(i/o.limbs,.92), t=o.from+(.97-o.from)*f+(r()-.5)*.025, a=i*2.39996+(r()-.5)*.7, base=trunkAt(t);
      const reach=(.9+5.4*Math.pow(1-f,.75))*(.55+r()*.6)*(f<.06?.55:1)*k;
      const out=V3(Math.cos(a),0,Math.sin(a)), lift=-.245+f*.75+(r()-.5)*.3;
      const path=[]; for(let j=0;j<=8;j++){ const u=j/8; path.push(base.clone().addScaledVector(out,reach*u).add(V3(0,reach*(lift*u-.31*u*u+.29*u*u*u*u),0))); }
      tube(wood,far>1?[path[0],path[4],path[8]]:far===1?[path[0],path[2],path[4],path[6],path[8]]:path,u=>(.035+.13*(1-f)*k)*(1-u*.88),!far&&reach<2.6?5:6-far,1,()=>col(.55,.5,.45),wind);
      const n=Math.max(4,Math.round(reach*3.7));
      for(let j=0;j<n;j++){
        const u=.16+.82*(j/(n-1)), m=Math.min(7,u*8|0), p=path[m].clone().lerp(path[m+1],u*8-m);
        const fw=path[m+1].clone().sub(path[m]).normalize(), sd=fw.clone().cross(UP).normalize();
        const shade=(.42+.6*Math.pow(u,1.3))*(.74+.28*f), L=(.34+r()*.5)*(1-.3*f)*(1-.35*u*u);
        for(const q of [-1,1]){ const roll=(r()-.5)*1.9, s2=sd.clone().applyAxisAngle(fw,roll);
          twig(p,fw.clone().multiplyScalar(.6).addScaledVector(s2,q*(.65+r()*.35)).add(V3(0,-.08-r()*.15,0)),L,shade); }
        if(r()<.45) twig(p,fw.clone().multiplyScalar(.45).add(V3(r()-.5,(r()<.7?-.7:.55),r()-.5)),L*.7,shade*.75);
      }
      twig(path[8],path[8].clone().sub(path[7]),.4,.95);
    }
    for(let j=0;j<60;j++){ const t=.92+j/60*.08, a=j*2.4; shoot(trunkAt(t),V3(Math.cos(a),.2+r()*.6,Math.sin(a)),.55*(1-j/90),.95,1+j%9); }
    for(let i=0;i<7;i++){ const t=.1+r()*.17, a=r()*TAU, b=trunkAt(t), v=V3(Math.cos(a),0,Math.sin(a)), l=(.5+r()*1.1)*k;
      tube(wood,[b, b.clone().addScaledVector(v,l*.6).add(V3(0,-.05,0)), b.clone().addScaledVector(v,l).add(V3(0,-.25,0))],u=>.07*(1-u*.7),5,1,()=>col(.6,.55,.48),wind); }
    return [wood,leaf,JUNGLE.mats.sprigN];
  }
  /* a broad old tree: buttressed trunk, crooked limbs, masses of leaves at the ends */
  // A continuous trunk, climbing scaffold branches and lateral forks.
  // Separate seeds keep endpoints and foliage anchors identical at every LOD.
  function oldTree(o,far){
    const H=o.H,S=H/13,r=rng(o.seed),wood=new Geo(),leaf=new Geo(),wind=windOf(H);
    const angle=o.gold?1.89:.41,stem=t=>V3(S*(.37*Math.sin(4*t)+.35*t)*Math.cos(angle)+.27*S*Math.sin(8*t),H*.88*t-.26,S*(.65*Math.sin(3*t+angle)-.65*Math.sin(angle)+.26*t*t));
    function branch(pts,rad,tier){
      const path=far>=2&&pts.length>3?[pts[0],pts[2],pts[pts.length-1]]:pts.slice();
      // The collar widens where a primary limb emerges from the trunk.
      const collar=tier===0&&far<2;
      if(collar)path.splice(1,0,path[0].clone().lerp(path[1],.56));
      tube(wood,path,t=>{
        const u=collar?(t<=1/6?t*.672:t<2/6?.112+.088*(6*t-1):(6*t-1)/5):t;
        return rad*(1-.91*u)**.8*(collar?1+.54*(1-smooth(0,.34,t)):1)
      },[ [8,6,5,4],[5,4,3,3],[3,3,3,3] ][tier][far],1,moss(o.seed,.88),wind);
    }
    const n=[19,14,10,7][far];
    tube(wood,Array.from({length:n+1},(_,k)=>stem(k/n)),t=>S*(.49*(1-t)**.77+.047),[16,12,9,7][far],o.gold?2:3,moss(o.seed),wind,
     (a,p)=>1+.075*Math.sin(5*a+p.y*.6)+Math.exp(-Math.max(0,p.y)*1.15)*(.38+.88*Math.max(0,Math.cos(5*a+.55*Math.sin(2*a)+.17*p.y))**2));
    const crowns=[];
    for(let k=0;k<14;k++){
      const t=k/13,h=.265+.706*t,a=k*2.39996+angle+.54*r(),dx=V3(Math.cos(a),0,Math.sin(a)),dz=V3(-dx.z,0,dx.x);
      const L=S*(3.56+1.67*r())*(1-.62*t*t)*(o.gold?1.08:1),rise=S*(1.24+r()*1.45+1.32*Math.sin(t*Math.PI))*(1-.45*t);
      const origin=stem(h),turn=(r()-.5)*L*.6,pts=[];
      for(let j=0;j<=5;j++){
        const u=j/5;
        pts.push(origin.clone().addScaledVector(dx,L*(u*.69+u*u*.31)).addScaledVector(dz,turn*u*u+.15*S*Math.sin(6*u)).addScaledVector(UP,rise*(u+.115*Math.sin(5.4*u)+.11*u*u)));
      }
      branch(pts,S*(.218-.13*t),0);
      crowns.push([pts[5],dx,1.25+.48*r()]);
      for(let j=0;j<3;j++){
        const side=(j+k)%2?1:-1,start=pts[2+j],dir=dx.clone().multiplyScalar(.32+r()*.46).addScaledVector(dz,side*(.65+r()*.38)).normalize();
        const span=S*(1.01+r()*.93)*(1-.27*t),v=S*(.44+r()*1.05);
        const end=start.clone().addScaledVector(dir,span).addScaledVector(UP,v);
        const elbow=start.clone().lerp(end,.51).addScaledVector(dx,.19*S).addScaledVector(UP,-.11*S);
        branch([start,elbow,end],S*(.083-.011*j)*(1-.29*t),1);
        crowns.push([end,dir,.99+.51*r()]);
      }
    }
    crowns.push([stem(1),UP,1.32]);
    const f=rng(o.seed+90);
    for(const [hub,axis,span] of crowns){
      const R=span*S, count=6+(span*2|0);
      for(let k=0;k<count;k++){
        const a=k*2.4+f()*.56,dir=V3(Math.cos(a),f()*1.37-.41,Math.sin(a)).addScaledVector(axis,.39).normalize();
        const end=hub.clone().addScaledVector(dir,R*(.58+f()*.52)),knee=hub.clone().lerp(end,.58).addScaledVector(UP,.16*S);
        if(!far)branch([hub,knee,end],.029*S,2);
        else if(far===1&&k%2===0)branch([hub,end],.027*S,2);
        const ph=1+Math.floor(37*f()),warm=f(),len=(.44+.16*f())*Math.sqrt(S);
        for(let j=0;j<8;j++){
          const u=.09+.9*j/7,anchor=u<.58?hub.clone().lerp(knee,u/.58):knee.clone().lerp(end,(u-.58)/.42);
          const theta=a+(j%2?1:-1)*(.57+1.2*f()),roll=(f()-.5)*1.84;
          const v=V3(Math.cos(theta),f()*.93-.41+.38*dir.y,Math.sin(theta)).addScaledVector(dir,.38).normalize();
          const exposure=smooth(.22,.98,anchor.y/H);
          const shade=(.64+.37*exposure+.17*dir.y)*(.71+.42*u)*(.8+.32*f());
          const L=len*(.89+.32*f())*[1,1.28,1.65,2.18][far];
          if((j+k)%[1,2,4,8][far])continue;
          sprig(leaf,anchor,v,L,L*.82,roll,col((.78+.36*warm)*shade,shade,(1.15-.34*warm)*shade),wind,.095,ph+j%3,hub,far>0);
        }
      }
    }
    return [wood,leaf,o.gold?JUNGLE.mats.sprigG:JUNGLE.mats.sprigL];
  }

  /* a crown of long fronds: tree ferns and cycads */
  function crown(leaf,top,o,r,wind,far,stem){
    const n=o.n;
    for(let i=0;i<n;i++){
      const a=i*2.39996+r()*.4, f=(i+.5)/n, lift=o.lift[0]+(o.lift[1]-o.lift[0])*f+(r()-.5)*.2, L=o.L*(.8+r()*.35);
      const d=V3(Math.cos(a),lift,Math.sin(a)), sh=(.55+.5*f)*(.85+r()*.3);
      const at=top.clone().add(V3(Math.cos(a)*.12,0,Math.sin(a)*.12)), po={c:col(sh,sh,sh*.92),droop:o.droop*(1.15-f*.5),twist:(r()-.5)*1.3,wind};
      if(stem) pinnate(leaf,far?null:stem,at,d,L,Object.assign(po,{pairs:[24,18,13,9][far],fat:[1,1.27,1.67,2.3][far],wid:o.wid}),rng(900+i));
      else card(leaf,at,d,L,L*o.wid,Object.assign(po,{flut:.22,ny:6-far,cup:.14}));
    }
  }
  function treeFern(o,far){
    const H=o.H, r=rng(o.seed), wood=new Geo(), leaf=new Geo(), wind=windOf(H);
    const bx=(r()-.5)*.9, bz=(r()-.5)*.9, at=t=>V3(bx*t*t, H*t-.2, bz*t*t);
    const pts=[]; for(let k=0;k<=([10,8,5,3][far]);k++) pts.push(at(k/([10,8,5,3][far])));
    tube(wood,pts,u=>.2*(1-u*.3)+.05*Math.exp(-u*9),12-2*far,1,q=>{ const k=1.4+.82*noise(q.x*9,q.y*7,q.z*9); return col(k*1.07,k,k*.86); },wind,(a,p)=>1+.049*Math.sin(p.y*11+a*3)+.31*Math.exp(-Math.max(0,p.y)*2));
    if(far<=1){
      // Scars overlap in a spiral below the fern crown. No additional draw calls.
      for(let j=0;j<108;j++){
        const t=.17+j*.00745,a=j*2.3999632+o.seed;
        const rad=.2*(1-t*.3)+.05*Math.exp(-t*9);
        const point=(da,dy,out,f)=>{
          const p=at(t+dy/H),n=V3(Math.cos(a+da),.23,Math.sin(a+da)).normalize();
          p.addScaledVector(n,rad+out);
          return wood.v(p,n,.5+da*.42,p.y*.61,col(f*1.24,f*1.07,f*.89),wind(p),0);
        };
        const base=point(0,-.12,-.026,.75),l=point(-.33,-.018,.006,1.38),q=point(.33,-.018,.006,1.28);
        const crown=point(0,.022,.031+.033*t*t,2.13),back=point(0,.075,-.023,.69);
        wood.quad(base,l,crown,q);wood.quad(q,crown,l,back);
      }
    }
    crown(leaf,at(1),{n:19,L:2.87,wid:.29,lift:[-.05,1.15],droop:.62},r,wind,far,wood);
    /* a skirt of dead brown fronds */
    for(let i=0;i<8;i++){ const a=i*2.1+r(); card(leaf,at(.96),V3(Math.cos(a)*.45,-1,Math.sin(a)*.45),1.4+r(),.5,{c:col(1.25,.78,.45),droop:.05,wind,flut:.1,ny:2}); }
    return [wood,leaf];
  }
  function cycad(o,far){
    const H=o.H, r=rng(o.seed), wood=new Geo(), leaf=new Geo(), wind=windOf(H*1.6);
    const pts=[]; for(let k=0;k<=(9-2*far);k++) pts.push(V3(0,H*k/(9-2*far)-.15,0));
    tube(wood,pts,u=>.34*(1-u*u*.35),[14,11,8,6][far],3,q=>{ const k=.55+.5*noise(q.x*8,q.y*9,q.z*8); return col(k*.95,k*.8,k*.6); },wind,(a,p)=>1+.2*Math.abs(Math.sin(a*7+p.y*13)*Math.sin(p.y*19)));
    if(far<2){
      // The bases of shed leaves form offset whorls up the short stem.
      for(let i=0;i<104;i++){
        const a=i*2.39996,h=.012+i*.0118,t=(h+.15)/H;
        const radius=.34*(1-t*t*.35);
        const vertex=(off,y,extent,light)=>{
          const q=a+off,n=V3(Math.cos(q),.23,Math.sin(q)).normalize();
          const p=V3(Math.cos(q)*extent,y+h,Math.sin(q)*extent);
          return wood.v(p,n,.5+off,h*.38+y,col(1.08*light,.93*light,.75*light),wind(p),0);
        };
        const b=vertex(0,-.144,radius-.022,.6),l=vertex(-.295,0,radius+.018,.83),r=vertex(.295,0,radius+.018,.86);
        const tip=vertex(0,.045,radius+.043+.017*Math.sin(a*7),1.43),back=vertex(0,.1,radius-.045,.63);
        wood.quad(b,l,tip,r);wood.quad(r,tip,l,back);
      }
    }
    crown(leaf,V3(0,H-.2,0),{n:30,L:1.93,wid:.225,lift:[.05,1.9],droop:.42},r,wind,far);
    return [wood,leaf];
  }

  /* a shrub: many stems from the ground, each ending in separate shoots */
  function bush(o){
    const G=new Geo(), r=rng(o.seed), wind=p=>clamp(p.y/o.H,0,1)*.14, hub=V3(0,o.H*.25,0);
    for(let i=0;i<o.stems;i++){
      const a=i*2.39996+r()*.7, q=Math.sqrt((i+.5)/o.stems), tip=V3(Math.cos(a)*q*o.R, o.H*(1.05-q*q*.6)*(.7+r()*.5), Math.sin(a)*q*o.R);
      const mid=tip.clone().multiplyScalar(.5).add(V3(0,o.H*.2,0));
      tube(G,[V3(0,-.05,0),mid,tip],u=>.02*(1-u*.7),3,1,()=>col(.45,.4,.3),wind);
      for(let j=0;j<o.per;j++){ const u=.25+.75*(j+.5)/o.per, p=u<.5?V3(0,0,0).lerp(mid,u*2):mid.clone().lerp(tip,u*2-1);
        const d=V3(r()*2-1,r()*1.3-.35,r()*2-1).normalize().addScaledVector(tip.clone().normalize(),.4), sh=(.5+.6*u)*(.8+r()*.4), L0=o.len*(.75+r()*.5), roll=(r()-.5)*2.4;
        if(o.thin && (i*o.per+j)%o.thin) continue; const L=L0*(o.thin?Math.sqrt(o.thin)*.95:1);
        sprig(G,p,d,L,L*o.wide,roll,col(sh,sh,sh*.92),wind,0,0,hub); }
    }
    return G.build();
  }

  /* ground plants: a rosette of arching fronds */
  function clump(o){
    const G=new Geo(), r=rng(o.seed);
    for(let i=0;i<o.n;i++){ const a=i*2.39996+r()*.6, L=o.L[0]+r()*o.L[1], lift=o.lift[0]+(.32*r()+.68*(1-i/o.n))*o.lift[1], sh=.75+r()*.4;
      const at=V3(Math.cos(a)*.06,.03,Math.sin(a)*.06), d=V3(Math.cos(a),lift,Math.sin(a)), wind=p=>clamp(Math.hypot(p.x,p.z),0,1)*.16, droop=o.droop*(.7+r()*.5);
      const twist=(r()-.5)*1.65;
      if(o.pairs) pinnate(G,null,at,d,L,{pairs:o.pairs,fat:o.fat,wid:o.wid,c:col(sh,sh,sh),droop,twist,wind},rng(o.seed*97+i));
      else card(G,at,d,L,L*o.wid,{c:col(sh,sh,sh),base:.4,droop,twist:twist*.78,wind,flut:0,ny:o.ny===4?7:o.ny,cup:.14}); }
    return G.build();
  }
  return {conifer,oldTree,treeFern,cycad,clump,bush,mats};
})();
/* ---------- the forest: nine tree variants, four mesh levels and multi-angle impostors, streamed around the camera ----------
   Broadleaf and pine generation follows EZ-Tree's branching algorithm and presets (MIT, (c) 2024 Daniel Greenheck). */
const assetReady = [];
function imageTex(uri){
  const S=512, data=new Uint8Array(S*S*4);
  const t=new THREE.DataTexture(data,S,S,THREE.RGBAFormat);
  t.encoding=THREE.sRGBEncoding; t.magFilter=THREE.LinearFilter; t.minFilter=THREE.LinearMipmapLinearFilter;
  t.generateMipmaps=true; t.anisotropy=ANISO; t.needsUpdate=true;
  assetReady.push(new Promise(done=>{
    const im=new Image();
    im.onload=()=>{
      const c=document.createElement('canvas'); c.width=c.height=S;
      const x=c.getContext('2d'); x.drawImage(im,0,0,S,S);
      const d=x.getImageData(0,0,S,S).data; let R=0,G=0,B=0,n=0;
      for(let i=0;i<d.length;i+=4) if(d[i+3]>200){ R+=d[i]; G+=d[i+1]; B+=d[i+2]; n++; }
      n=n||1;
      for(let i=0;i<d.length;i+=4){ if(d[i+3]<10){ d[i]=R/n; d[i+1]=G/n; d[i+2]=B/n; d[i+3]=0; } }
      data.set(d); t.needsUpdate=true; done();
    };
    im.onerror=done; im.src=uri;
  }));
  return t;
}
function barkImg(uri){
  const t=new THREE.Texture(); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.encoding=THREE.sRGBEncoding; t.anisotropy=ANISO;
  assetReady.push(new Promise(done=>{ const im=new Image(); im.onload=()=>{ t.image=im; t.needsUpdate=true; done(); }; im.onerror=done; im.src=uri; }));
  return t;
}
/* a clump of small leaves: the photographed sprigs, shrunk and laid over one another in three depths */
function clumpTex(uri, o){
  const S=512, data=new Uint8Array(S*S*4);
  const t=new THREE.DataTexture(data,S,S,THREE.RGBAFormat);
  t.encoding=THREE.sRGBEncoding; t.magFilter=THREE.LinearFilter; t.minFilter=THREE.LinearMipmapLinearFilter;
  t.generateMipmaps=true; t.anisotropy=ANISO; t.needsUpdate=true;
  assetReady.push(new Promise(done=>{
    const im=new Image();
    im.onload=()=>{
      const r=rng(o.seed), mk=()=>{ const c=document.createElement('canvas'); c.width=c.height=S; return c; };
      const out=mk(), x=out.getContext('2d'), layer=mk(), l=layer.getContext('2d');
      o.layers.forEach(([n,size,reach,dark],li)=>{
        l.globalCompositeOperation='source-over'; l.clearRect(0,0,S,S);
        for(let i=0;i<n;i++){
          const a=i/n*TAU+li*1.3+r()*.6, off=r()*reach, q=size*(.82+r()*.34);
          l.save(); l.translate(S/2+Math.cos(a)*off, S/2+Math.sin(a)*off); l.rotate(a+Math.PI/2+(r()-.5)*.8);
          if(r()<.5) l.scale(-1,1);
          l.drawImage(im,-q/2,-q*.86,q,q); l.restore();
        }
        l.globalCompositeOperation='source-atop'; l.fillStyle=`rgba(6,18,10,${dark})`; l.fillRect(0,0,S,S);
        x.drawImage(layer,0,0);
      });
      const d=x.getImageData(0,0,S,S).data; let R=0,G=0,B=0,n=0;
      for(let i=0;i<d.length;i+=4){
        const L=d[i]*.3+d[i+1]*.59+d[i+2]*.11;
        for(let k=0;k<3;k++) d[i+k]=(L+(d[i+k]-L)*o.sat)*o.tint[k];
        if(d[i+3]>200){ R+=d[i]; G+=d[i+1]; B+=d[i+2]; n++; }
      }
      n=n||1;
      for(let i=0;i<d.length;i+=4) if(d[i+3]<10){ d[i]=R/n; d[i+1]=G/n; d[i+2]=B/n; d[i+3]=0; }
      data.set(d); t.needsUpdate=true; done();
    };
    im.onerror=done; im.src=uri;
  }));
  return t;
}
const CLUMP=[[9,262,46,.50],[8,240,34,.24],[7,214,24,0]];
const leafClump = [
  clumpTex(ASSET.oak,   {seed:3, layers:CLUMP, sat:.74, tint:[.70,.74,.66]}),
  clumpTex(ASSET.ash,   {seed:8, layers:CLUMP, sat:.72, tint:[.78,.76,.62]}),
  clumpTex(ASSET.aspen, {seed:5, layers:CLUMP, sat:.66, tint:[.84,.84,.76]}),
  clumpTex(ASSET.pine,  {seed:9, layers:[[10,270,40,.46],[8,250,30,.2],[6,226,20,0]], sat:.66, tint:[.60,.70,.70]})
];
const barkPhoto = [barkImg(ASSET.bark), barkImg(ASSET.bark2)];

/* a whole frond painted flat, for the middle distance */
const frondCardTex = alphaTex(512,256,(c,w,h)=>{
  const r=rng(44);
  c.lineCap='round';
  for(let i=0;i<70;i++) for(const s of [-1,1]){
    const t=.05+.93*(i+r()*.6)/70, x=t*w, len=h*.49*Math.pow(Math.sin(Math.PI*clamp(t*.82+.14,0,1)),.55)*(.85+r()*.3);
    const g=82+t*45+r()*18, red=40+t*55+r()*14;
    c.strokeStyle=`rgb(${red*.66|0},${(g+28)*.68|0},${40+r()*14|0})`; c.lineWidth=3.8+r()*2.4;
    c.beginPath(); c.moveTo(x,h/2); c.quadraticCurveTo(x+len*.35,h/2+s*len*.55, x+len*.62,h/2+s*len); c.stroke();
  }
  c.strokeStyle='#66702c'; c.lineWidth=7; c.beginPath(); c.moveTo(0,h/2); c.lineTo(w*.97,h/2); c.stroke();
});

const barkMats = barkPhoto.map(map=>foliage('tree',{map, roughness:.97, color:new THREE.Color(.42,.40,.37)}));
const palmBarkMat = foliage('tree',{map:palmSurface,normalMap:palmRelief,normalScale:new THREE.Vector2(1.05,1.05),roughness:.86,color:new THREE.Color(.75,.743,.70)},{stem:true,matte:1});
const sprayMats = leafClump.map(map=>Object.assign(foliage('tree',{map, alphaTest:.4, side:THREE.DoubleSide, roughness:.95, color:new THREE.Color(.78,.74,.78)},{trans:.16, sphereNormals:1, mip:512, under:0}), {sphere:true}));
const leafletMat = foliage('tree',{map:leafletTex, alphaTest:.35, side:THREE.DoubleSide, roughness:.85, color:new THREE.Color(.97,.91,.86)},{trans:.3, under:1, mip:256});
const frondCardMat = foliage('tree',{map:frondCardTex, alphaTest:.4, side:THREE.DoubleSide, roughness:.88, color:new THREE.Color(.97,.91,.86)},{trans:.3, under:1, mip:384});

/* copy a geometry into a builder, keeping its colours */
function addGeo(G, src, m, tint, wind, flut){
  const P=src.attributes.position, N=src.attributes.normal, T=src.attributes.uv, C=src.attributes.color, W=src.attributes.aWind;
  const nm=new THREE.Matrix3().getNormalMatrix(m), p=V3(), n=V3(), col=new THREE.Color(), base=G.count;
  for(let k=0;k<P.count;k++){
    p.fromBufferAttribute(P,k).applyMatrix4(m); n.fromBufferAttribute(N,k).applyMatrix3(nm).normalize();
    col.setRGB(C.getX(k),C.getY(k),C.getZ(k)).multiply(tint);
    const own=W?W.getX(k):0;
    G.v(p,n,T?T.getX(k):0,T?T.getY(k):0,col,wind(p),flut(own));
  }
  const I=src.index; for(let k=0;k<I.count;k++) G.i.push(base+I.getX(k));
}

/* ---------------- broadleaf trees and pines ---------------- */
const PRESETS = {
  oak:{levels:3, angle:[0,54,58,32], ch:[6,4,3], force:-.01, gnarl:[0,-.1,-.15,.09], len:[37.24,11.08,12.39,7.16], rad:[1.41,.9,.69,1.19],
    sec:[8,6,3,1], seg:[8,5,3,3], start:[0,.49,.06,.12], taper:[.73,.42,.69,.75], twist:[-.23,.42,0,0], leaf:{count:11,start:.16,angle:42,size:3.1,vary:.7}},
  ash:{levels:3, angle:[0,48,75,60], ch:[7,4,3], force:-.02, gnarl:[.03,.2,.16,.09], len:[43.47,27.14,9.51,4.6], rad:[2,.63,.76,.7],
    sec:[9,6,3,2], seg:[9,5,3,3], start:[0,.23,.33,0], taper:[.7,.7,.7,.7], twist:[.09,-.07,0,0], leaf:{count:8,start:0,angle:55,size:3.6,vary:.7}},
  aspen:{levels:2, angle:[0,75,32], ch:[10,3], force:.0148, gnarl:[.05,.12,.12], len:[50,6.07,11.19], rad:[.72,.41,.7],
    sec:[10,6,4], seg:[7,4,3], start:[0,.59,.35], taper:[.37,.13,.7], twist:[0,0,0], leaf:{count:11,start:.12,angle:30,size:3.5,vary:.7}},
  pine:{levels:1, evergreen:true, angle:[0,108], ch:[46], force:-.003, gnarl:[.05,.08], len:[50,21], rad:[1.05,.36],
    sec:[10,5], seg:[8,3], start:[0,.52], taper:[.7,.7], twist:[0,0], leaf:{count:15,start:.09,angle:39,size:3.6,vary:.2}}
};
function ezSkeleton(P, seed){
  const r=rng(seed), branches=[], leaves=[], Y=V3(0,1,0), X=V3(1,0,0);
  const rand=(a,b)=>a+(b-a)*r(), e=new THREE.Euler(), up=new THREE.Quaternion();
  const qa=new THREE.Quaternion(), qy=new THREE.Quaternion();
  const at=(secs,t)=>{
    const n=secs.length-1, i=Math.min(n,Math.floor(t*n)), a=secs[i], b=secs[Math.min(n,i+1)], al=clamp(t*n-i,0,1);
    return {o:a.o.clone().lerp(b.o,al), r:lerp(a.r,b.r,al), q:b.q.clone().slerp(a.q,al)};
  };
  const turned=(q,radial,angle)=> q.clone().multiply(qy.setFromAxisAngle(Y,radial).multiply(qa.setFromAxisAngle(X,angle/180*Math.PI)));
  const leaf=(o,q)=>leaves.push({o:o.clone(), q:q.clone(), s:P.leaf.size*(1+rand(-P.leaf.vary,P.leaf.vary))});
  const queue=[{o:V3(), q:new THREE.Quaternion(), len:P.len[0], rad:P.rad[0], lv:0, sec:P.sec[0], seg:P.seg[0]}];
  while(queue.length){
    const b=queue.shift();
    const q=b.q.clone(), o=b.o.clone(), step=b.len/b.sec/(P.evergreen?1:Math.max(1,P.levels-1)), secs=[];
    for(let i=0;i<=b.sec;i++){
      let R=b.rad;
      if(i===b.sec && b.lv===P.levels) R=.001;
      else R*=1-(P.evergreen?1:P.taper[b.lv])*(i/b.sec);
      secs.push({o:o.clone(), q:q.clone(), r:R});
      o.add(V3(0,step,0).applyQuaternion(q));
      const g=Math.max(1,1/Math.sqrt(Math.max(R,.05)))*P.gnarl[b.lv];
      e.setFromQuaternion(q); e.x+=rand(-g,g); e.z+=rand(-g,g); q.setFromEuler(e);
      if(P.twist[b.lv]) q.multiply(qa.setFromAxisAngle(Y,P.twist[b.lv]));
      q.rotateTowards(up, P.force/Math.max(R,.08));
    }
    branches.push({secs, lv:b.lv, seg:b.seg});
    const last=secs[secs.length-1];
    if(!P.evergreen){
      if(b.lv<P.levels) queue.push({o:last.o, q:last.q, len:P.len[b.lv+1], rad:last.r, lv:b.lv+1, sec:b.sec, seg:b.seg});
      else leaf(last.o,last.q);
    }
    if(b.lv===P.levels){
      const off=r();
      for(let i=0;i<P.leaf.count;i++){ const s=at(secs, rand(P.leaf.start,1)); leaf(s.o, turned(s.q, TAU*(off+i/P.leaf.count), P.leaf.angle)); }
    }else{
      const n=P.ch[b.lv], lv=b.lv+1, off=r();
      for(let i=0;i<n;i++){
        const t=rand(P.start[lv],1), s=at(secs,t);
        queue.push({o:s.o, q:turned(s.q, TAU*(off+i/n), P.angle[lv]), len:P.len[lv]*(P.evergreen?1-t*.82:1), rad:P.rad[lv]*s.r, lv, sec:P.sec[lv], seg:P.seg[lv]});
      }
    }
  }
  return {branches, leaves};
}
/* lod: {maxLv, every, grow, single} */
function ezGeo(sk, H, lod){
  let top=0; const crown=V3(), tmp=V3();
  for(const l of sk.leaves){ tmp.set(0,l.s*.5,0).applyQuaternion(l.q).add(l.o); crown.add(tmp); top=Math.max(top,tmp.y); }
  crown.multiplyScalar(1/sk.leaves.length);
  for(const b of sk.branches) for(const s of b.secs) top=Math.max(top,s.o.y);
  const k=H/top, wood=new Geo(), leaf=new Geo(), white=new THREE.Color(1,1,1), wind=y=>clamp(Math.pow(Math.max(0,y)/H,2),0,1)*.8;
  for(const b of sk.branches){
    if(lod && b.lv>lod.maxLv) continue;
    const sides=lod?(b.lv?3:6):b.seg, secs=lod? b.secs.filter((s,i)=>i%2===0||i===b.secs.length-1) : b.secs;
    let prev=null, len=0;
    secs.forEach((s,i)=>{
      if(i) len+=s.o.distanceTo(secs[i-1].o)*k;
      const ring=[], rad=s.r*k*(b.lv===0&&i===0?1.54:1),foot=b.lv===0?Math.exp(-len*.95):0;
      for(let j=0;j<=sides;j++){
        const a=j/sides*TAU, n=V3(Math.cos(a),0,Math.sin(a)).applyQuaternion(s.q), p=n.clone().multiplyScalar(rad*(1.+foot*(.19*Math.sin(a*3+.6)+.12*Math.cos(a*5))+.046*Math.sin(3*a+len*1.4))).add(tmp.copy(s.o).multiplyScalar(k));
        if(foot===1)p.y-=.23;
        const patina=new THREE.Color(1,1,1).lerp(new THREE.Color(.46,.63,.32),foot*(.68+.28*Math.cos(a*2)));
        ring.push(wood.v(p,n,j/sides*(b.lv?1:2),len*(b.lv?.7:.42),patina,wind(p.y),b.lv>1?.25:0));
      }
      if(prev) for(let j=0;j<sides;j++) wood.quad(prev[j],ring[j],ring[j+1],prev[j+1]);
      prev=ring;
    });
  }
  const half=V3(); for(const l of sk.leaves) half.max(tmp.copy(l.o).sub(crown).set(Math.abs(l.o.x-crown.x),Math.abs(l.o.y-crown.y),Math.abs(l.o.z-crown.z)));
  const r=rng(5), col=new THREE.Color();
  const every=lod?lod.every:1;
  for(let i=0;i<sk.leaves.length;i+=every){
    const l=sk.leaves[i], gap=noise3(l.o.x*.16+9.,l.o.y*.16,l.o.z*.16), clump=noise3(l.o.x*.09,l.o.y*.09+5.,l.o.z*.09);
    const W=l.s*(lod?lod.grow:1.32)*(.82+clump*.4), tone=(.84+r()*.32)*(.5+clump), dry=r()<.012;
    if(gap<.34) continue;
    /* two upright cards and one lying flat, so the crown is just as full seen from above */
    const up0=[[-W/2,W,0,0,0,1],[-W/2,0,0,0,1,.25],[W/2,0,0,1,1,.25],[W/2,W,0,1,0,1]];
    const up1=[[0,W,-W/2,0,0,1],[0,0,-W/2,0,1,.25],[0,0,W/2,1,1,.25],[0,W,W/2,1,0,1]];
    const tilt=(r()-.5)*W*.5;
    const flat=[[-W/2,W*.55+tilt,-W/2,0,0,1],[-W/2,W*.55,W/2,0,1,.6],[W/2,W*.55-tilt,W/2,1,1,.6],[W/2,W*.55,-W/2,1,0,1]];
    for(const quad of (lod?[up0,flat]:[up0,up1,flat])){
      const ids=quad.map(([x,y,z,u,v,f])=>{
        const droop=(.08+.20*gap)*Math.abs(x+z);
        const p=V3(x+z*.14,y,z+x*(clump-.5)*.58).applyQuaternion(l.q).add(l.o);
        p.y-=droop;
        const out=V3((p.x-crown.x)/(half.x||1), (p.y-crown.y)/(half.y||1), (p.z-crown.z)/(half.z||1));
        const d=Math.min(1,out.length()), shade=clamp((.22+.66*d*d+out.y*.26)*tone, .15, 1.1);
        const age=clamp(.64*clump+.3*gap+.19*out.y,0,1);
        col.setRGB(shade*(.77+.45*age),shade*(.91+.10*age),shade*(1.13-.39*age)); if(dry) col.setRGB(shade*1.2,shade*1.02,shade*.6);
        const nrm=out.normalize().multiplyScalar(.88).add(V3((u-.5)*.38,.35+.29*(1-v),(v-.5)*.25)).normalize();
        p.multiplyScalar(k);
        return leaf.v(p,nrm,u,v,col,wind(p.y),f);
      });
      leaf.quad(ids[0],ids[1],ids[2],ids[3]);
    }
  }
  return {wood:wood.build(), leaf:leaf.build()};
}

/* ---------------- coconut palms ---------------- */
function palmGeo(o, seed,level=0){
  const r=rng(seed), H=o.H, white=new THREE.Color(1,1,1);
  const at=t=>V3(o.lean*Math.pow(t,1.7), H*t, Math.sin(t*3+seed)*.12);
  const wind=p=>clamp(Math.pow(Math.max(0,p.y)/H,2),0,1.1);
  const stem=(SEG,sides,detail)=>{
    const G=new Geo(); let prev=null;
    for(let i=0;i<=SEG;i++){
      const young=H<5;
      const t=i/SEG, p=at(t), tan=at(Math.min(1,t+.02)).sub(at(Math.max(0,t-.02))).normalize();
      if(!i)p.y=-.5;
      const q=new THREE.Quaternion().setFromUnitVectors(UP,tan), saw=.5+.5*Math.cos(t*H*32+.64*Math.sin(t*H*4));
      const bulb=Math.exp(-Math.pow((t-.955)/.035,2));
      const rad=(o.r-o.r*.38*t+o.r*.9*Math.exp(-t*H*2.55))*(1+(1-saw)*.051)+bulb*.1, ring=[];
      for(let k=0;k<=sides;k++){
        const a=k/sides*TAU, n=V3(Math.cos(a),0,Math.sin(a)).applyQuaternion(q);
        const flare=Math.exp(-t*H*3.6),rootRidge=.5+.5*Math.sin(6*a+Math.sin(3*a)+seed);
        const stemN=n.clone();stemN.y+=flare*(.22+.36*rootRidge);stemN.normalize();
        if(young){
          // Slanted leaf scars and a swollen fibrous foot. Scars follow the trunk as it bends.
          const u=k/sides,h=t*H,scar=.5+.5*Math.cos(TAU*h*3.4+1.12*Math.sin(a+.97*h)+.36*Math.cos(3*a-h)+.57*Math.sin(4*h));
          const foot=Math.exp(-h*2.05),crown=smooth(.77,.92,t);
          const width=o.r*(1-.39*t+.8*foot)*(1+.062*Math.sin(6*a+.62*h)*foot+.023*Math.cos(3*a+h)+.086*scar)+.082*bulb;
          const tint=new THREE.Color(2.03,2.01,1.94).multiplyScalar((.65+.66*scar)*(.84+.16*smooth(.02,.26,t)));
          tint.lerp(new THREE.Color(.33,.325,.132),.53*crown);
          const uvHeight=h*.52+.031*Math.sin(2*a+h*.46)+.009*Math.cos(5*a+h);
          const point=p.clone().addScaledVector(n,width*(1+.22*flare*rootRidge));point.y+=.022*Math.sin(a+h*2.)+.009*Math.sin(3*a+h);
          ring.push(G.v(point,stemN,u,uvHeight,tint,wind(p),0));continue;
        }
        const col=lin(0xf5f0e8).multiplyScalar((.83+.17*saw)*(.53+.47*smooth(.01,.18,t))); if(t>.9) col.lerp(lin(0x8d7b32),Math.min(1,(t-.9)*14));
        const fold=Math.exp(-t*H*2.65)*.086*Math.cos(7*a+3*t);
        const pt=p.clone().addScaledVector(n,rad*(1+.28*flare*rootRidge+fold+.024*Math.sin(3*a+5*t)));
        const arc=.026*Math.sin(2*a+3*t)+.009*Math.cos(5*a-t);
        ring.push(G.v(pt,stemN,k/sides+(H>9?.11:.67),H*t*(H>9?.43:.56)+arc+(H>9?.14:.73),col,wind(p),0));
      }
      if(prev) for(let k=0;k<sides;k++) G.quad(prev[k],ring[k],ring[k+1],prev[k+1]);
      prev=ring;
    }
    // Short, irregular adventitious roots beneath the lowest leaf scars.
    // Joined to the existing trunk batch and confined to close range.
    if(detail&&level===0){
      const rand=rng(seed+711),count=H<5?71:51;
      for(let j=0;j<count;j++){
        const a=TAU*(j+.64*rand())/count,turn=(rand()-.5)*.24;
        const length=1.91+.52*rand(),rise=.09+rand()*.21,thick=.009+.012*rand();
        const v=(t,side)=>{
          const angle=a+t*turn+side*thick/(o.r*1.65),n=V3(Math.cos(angle),.36,Math.sin(angle)).normalize();
          const p=at(0),rad=o.r*(1.34+(length-1.34)*Math.sin(t*1.57))+(1-Math.abs(side))*thick;
          p.x+=Math.cos(angle)*rad;p.z+=Math.sin(angle)*rad;p.y=rise-t*(rise+.29);
          const c=new THREE.Color(1.49,1.24,.89).multiplyScalar((1-t*.54)*(1-.13*Math.abs(side)));
          return G.v(p,n,a/TAU+side*.008,p.y*.49,c,0,0);
        };
        const top=v(0,0),l=v(.41,-1),m=v(.41,0),r=v(.41,1),b=v(1,0);
        G.tri(l,top,m);G.tri(m,top,r);G.tri(l,m,b);G.tri(m,r,b);
      }
    }
    if(H<5&&detail&&level<2){
      // Small remnants of sheaths following the lean, with recessed upper edges.
      for(let j=0;j<59;j++){
        const t=.28+.009*j,a=2.39996*j+seed;
        const foot=Math.exp(-t*H*2.8),rad=o.r*(1-.39*t+.8*foot);
        const v=(da,dy,b,f)=>{
          const n=V3(Math.cos(a+da),.19,Math.sin(a+da)).normalize();
          const p=at(t+dy/H).addScaledVector(n,rad+b);
          return G.v(p,n,.5+da*.46,p.y*.52,new THREE.Color(f*1.16,f,f*.8),wind(p),0);
        };
        const A=v(0,-.157,-.014,1.25),B=v(-.48,-.018,.012,1.66),C=v(0,.036,.037+.02*Math.cos(a*2),2.6),D=v(.48,-.018,.012,1.48),E=v(0,.067,-.036,.57);
        G.quad(A,B,C,D);G.quad(D,C,B,E);
      }
    }
    if(H<9&&detail&&level<2){
      // Overlapping old leaf bases, cut short under the live crown.
      for(let j=0;j<(level?22:39);j++){
        const a=seed+j*2.39996,t=.963-j*.0067,base=o.r*(1-.39*t)+.078*Math.exp(-Math.pow((t-.955)/.035,2));
        const vert=(da,h,b,c)=>{
          const p=at(t+h/H),n=V3(Math.cos(a+da),-.18,Math.sin(a+da)).normalize();
          return G.v(p.clone().addScaledVector(n,b+base),n,.5+da*.48,t*H+h, new THREE.Color(1.5,1.21,.83).multiplyScalar(c),wind(p),0);
        };
        const tip=.081+.045*Math.sin(j*16);
        const bottom=vert(0,-.24,-.012,.44),L=vert(-.69,-.033,.021,.87),R=vert(.69,-.033,.021,.83),T=vert(0,.051,tip,1.45),back=vert(0,.087,-.021,.48);
        G.quad(bottom,L,T,R);G.quad(R,T,L,back);
      }
    }
    return G;
  };
  const hiT=H<5?stem([41,16,8][level],[11,10,7][level],true):stem(Math.round(H/[.2,.34,.63][level]),16-level*4,true), loT=stem(9,7,false), hiF=new Geo(), loF=new Geo();
  const pairs=[48,29,17][level], segments=[3,2,2][level];
  const full=[frondGeo(seed+1,false,pairs,segments,level===0),frondGeo(seed+2,false,pairs-3,segments,level===0),frondGeo(seed+3,true,Math.ceil(pairs*.61),segments,false)];
  const flat=dead=>{
    const G=new Geo(), L=4.3, N=6; let prev=null;
    for(let i=0;i<=N;i++){
      const t=i/N, p=V3(L*t*(1-.1*t), L*(.30*t-.46*t*t), 0), w=.92*Math.pow(Math.sin(Math.PI*clamp(t*.82+.13,0,1)),.55);
      const tan=V3(1-.2*t, .30-.92*t, 0).normalize(), n=V3(-tan.y,tan.x,0);
      const c=dead? new THREE.Color(1.7,.9,.55) : white;
      const row=[-1,0,1].map(s=>G.v(p.clone().add(V3(0,-Math.abs(s)*w*.34,s*w)), n.clone().add(V3(0,0,s*.5)).normalize(), t, .5+s*.5, c, t));
      if(prev) for(let k=0;k<2;k++) G.quad(prev[k],prev[k+1],row[k+1],row[k]);
      prev=row;
    }
    return G.build();
  };
  const lo=[flat(false),flat(true)];
  const top=at(1), n=o.fronds, nm=new THREE.Matrix4(), tint=new THREE.Color();
  for(let i=0;i<n;i++){
    const tier=i/n, yaw=i*2.39996+r()*.4, dead=tier>.86&&r()<(seed===14?.12:.27);
    const pitch=dead?-1.05:lerp(1.3,-.55,tier)+(r()-.5)*.25, s=o.L/4.3*(tier<.15?.72:.82+r()*.23);
    nm.compose(top.clone().add(V3(0,(1-tier)*.3-(dead?.25:0),0)), new THREE.Quaternion().setFromEuler(new THREE.Euler((r()-.5)*.35,yaw,pitch,'YZX')), V3(s,s,s));
    const v=.77+.24*(1-tier)+r()*.12;
    tint.setRGB(v*(.90+.13*tier),v*(1.-.11*tier),v*(.91-.15*tier));
    addGeo(hiF, full[dead?2:(i&1)], nm, tint, wind, own=>.15+own);
    addGeo(loF, lo[dead?1:0], nm, tint, wind, own=>.15+own);
  }
  /* a cluster of nuts under the crown */
  const nut=new THREE.SphereGeometry(1,8,6);
  for(let i=0;i<5;i++){ const a=i*2.4+r(), low=i>2?1:0;
    hiT.add(nut, M4(top.clone().add(V3(Math.cos(a)*.22,-.26-low*.19,Math.sin(a)*.22)), null, V3(.12,.14,.12)), lin(0xb0a040), p=>wind(p)); }
  o.anchor=top;
  return {hi:[{geo:hiT.build(), mat:palmBarkMat},{geo:hiF.build(), mat:leafletMat}], lo:[{geo:loT.build(), mat:palmBarkMat},{geo:loF.build(), mat:frondCardMat}]};
}

/* ---------------- species ---------------- */
const SPEC = [
  {palm:{H:10.5, lean:1.9, fronds:22, L:4.0, r:.19}, r:.22},
  {palm:{H:7.4,  lean:3.1, fronds:20, L:4.2, r:.21}, r:.24},
  {palm:{H:4.3,  lean:.9,  fronds:17, L:3.5, r:.22}, r:.25},
  {make:'oldTree',  H:13,  seed:41, r:.7},
  {make:'conifer',  H:21,  seed:2,  rad:.62, limbs:128, from:.27, r:.62},
  {make:'treeFern', H:5.4, seed:7,  r:.24},
  {make:'cycad',    H:1.5, seed:13, r:.4},
  {make:'conifer',  H:11,  seed:9,  rad:.3,  limbs:80, from:.2,  r:.28},
  {make:'oldTree',  H:9,   seed:77, r:.45, gold:true}
];
const jungleBark = foliage('tree',{map:barkPhoto[1], bumpMap:barkPhoto[1], bumpScale:.044, roughness:1, color:new THREE.Color(.56,.485,.405)},{matte:1,bark:true});
/* the study's bark: its relief is made from the bark photograph once that has loaded */
const studyRelief = (()=>{
  const S=512, c=document.createElement('canvas'); c.width=c.height=S;
  const t=new THREE.CanvasTexture(c); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=ANISO;
  assetReady.push(new Promise(done=>{ const im=new Image(); im.onerror=done; im.onload=()=>{
    const x=c.getContext('2d'); x.filter='grayscale(1) contrast(1.4)'; x.drawImage(im,0,0,S,S); x.filter='none';
    const h=x.getImageData(0,0,S,S).data, d=x.createImageData(S,S), g=(i,j)=>h[(((j+S)%S)*S+((i+S)%S))*4]/255;
    for(let j=0;j<S;j++) for(let i=0;i<S;i++){ const nx=(g(i-1,j)-g(i+1,j))*4, ny=(g(i,j+1)-g(i,j-1))*4, l=Math.hypot(nx,ny,1), k=(j*S+i)*4;
      d.data[k]=(nx/l*.5+.5)*255; d.data[k+1]=(ny/l*.5+.5)*255; d.data[k+2]=(1/l*.5+.5)*255; d.data[k+3]=255; }
    x.putImageData(d,0,0); t.needsUpdate=true; done(); }; im.src=ASSET.bark; }));
  return t;
})();
const studyBark = foliage('tree',{map:barkPhoto[0], normalMap:studyRelief, normalScale:new THREE.Vector2(1.22,1.22), roughness:1, color:new THREE.Color(.69,.54,.43)},{matte:1,bark:true});
// Repeatable, matched color and tangent normals. No additional material pass.
function stemScan(pair,tint,relief){
 const maps=pair.map((uri,i)=>{
   const tex=new THREE.CompressedTexture();
   assetReady.push(gpuTextures.loadAsync(uri).then(t=>{
     tex.copy(t);
     tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=Math.min(4,ANISO);
     tex.encoding=i?THREE.LinearEncoding:THREE.sRGBEncoding;
     tex.repeat.y=-1;tex.offset.y=1;tex.needsUpdate=true;
   }));
   return tex
 });
 return foliage('tree',{map:maps[0],normalMap:maps[1],normalScale:new THREE.Vector2(relief,relief),roughness:.96,color:new THREE.Color(...tint)},{matte:1,scannedStem:true})
}
const ridgeWood=stemScan(BARK_PBR.bark_brown_02,[.81,.78,.73],1.18);
const paleWood=stemScan(BARK_PBR.bark_bluegum,[.76,.71,.64],.84);
const fiberWood=stemScan(BARK_PBR.palm_bark,[.97,.89,.82],.87);
const NSP = SPEC.length;
SPEC.forEach((s,i)=>{
  if(s.palm){
    const g=palmGeo(s.palm,3+i*11);
    s.hi=g.hi; s.mid=palmGeo(s.palm,3+i*11,1).hi; s.far=palmGeo(s.palm,3+i*11,2).hi; s.lo=g.lo;
    if(i===2)for(const level of [s.hi,s.mid,s.far,s.lo])level[0].mat=fiberWood;
  }
  else{
    const lm={oldTree:'leaf', conifer:'needle', treeFern:'fern', cycad:'cycad'}[s.make];
    [s.hi,s.mid,s.far,s.lo]=[0,1,2,3].map(far=>{ const [wood,leaf,near]=JUNGLE[s.make](s,far);
      return [{geo:wood.build(), mat:s.make==='conifer'?studyBark:s.make==='oldTree'?(s.gold?paleWood:ridgeWood):s.make==='treeFern'?fiberWood:jungleBark},{geo:leaf.build(), mat:near||(s.make==='treeFern'?JUNGLE.mats.pinna:JUNGLE.mats[lm])}]; });
  }
  [s.hi,s.mid,s.far,s.lo].forEach((parts,l)=>parts.forEach(p=>{ p.geo.setAttribute('aLod', new THREE.BufferAttribute(new Float32Array(p.geo.attributes.position.count).fill(l+1),1)); }));
  const box=new THREE.Box3(); s.hi.forEach(p=>{ p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); });
  s.W=2*Math.max(-box.min.x,box.max.x,-box.min.z,box.max.z); s.top=box.max.y;
  s.tris=[s.hi,s.mid,s.far,s.lo].map(l=>l.reduce((n,p)=>n+p.geo.index.count/3,0));
});

/* ---------------- impostors: each species photographed from 32 directions, colour and normals,
   so a far tree shows the right side of itself, stays round from above and follows the sun ---------------- */
const IAZ=8, IEL=4, ITILE=192, ICOLS=16, IPHI=[.05,.42,.87,1.36];
const IROWS=Math.ceil(NSP*IAZ*IEL/ICOLS);
SPEC.forEach(s=>{
  s.cy=s.top/2; let R2=0;
  for(const p of s.hi){ const P=p.geo.attributes.position; for(let i=0;i<P.count;i++){ const x=P.getX(i), y=P.getY(i)-s.cy, z=P.getZ(i); R2=Math.max(R2,x*x+y*y+z*z); } }
  s.R=Math.sqrt(R2)*1.02;
});
const atlas=()=>{ const t=new THREE.WebGLRenderTarget(ICOLS*ITILE, IROWS*ITILE, {minFilter:THREE.LinearMipmapLinearFilter, magFilter:THREE.LinearFilter, depthBuffer:false});
  t.texture.generateMipmaps=true; t.texture.anisotropy=Math.min(4,ANISO); return t; };
const atlasC=atlas(), atlasN=atlas();
let baked=false;
function bakeImpostors(){
  const tmp=new THREE.WebGLRenderTarget(ITILE*2, ITILE*2, {minFilter:THREE.LinearFilter, magFilter:THREE.LinearFilter});
  const sc=new THREE.Scene(), cam=new THREE.OrthographicCamera(-1,1,1,-1,1,400);
  const copy=new THREE.ShaderMaterial({uniforms:{src:{value:tmp.texture}}, depthTest:false, depthWrite:false,
    vertexShader:'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader:'uniform sampler2D src; varying vec2 vUv; void main(){ gl_FragColor=texture2D(src,vUv); }'});
  const blit=new THREE.Scene(); blit.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2), copy));
  const bakeMat=p=>new THREE.ShaderMaterial({vertexColors:true, side:THREE.DoubleSide,
    uniforms:{map:{value:p.mat.mat.map}, uCut:{value:p.mat.mat.alphaTest*1.1}, uTint:{value:p.mat.mat.color}, uMode:{value:0}, uFlip:{value:p.mat.sphere?0:1}},
    vertexShader:'varying vec2 vUv; varying vec3 vC,vN; void main(){ vUv=uv; vC=color; vN=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader:`uniform sampler2D map; uniform vec3 uTint; uniform float uCut,uMode,uFlip; varying vec2 vUv; varying vec3 vC,vN;
      void main(){ vec4 t=texture2D(map,vUv);
        vec2 tc=vUv*512.; vec2 ax=dFdx(tc), ay=dFdy(tc);
        if(uCut>0. && t.a*(1.+max(0.,.5*log2(max(dot(ax,ax),dot(ay,ay))))*.08)<uCut) discard;
        if(uMode<.5) gl_FragColor=vec4(sqrt(clamp(t.rgb*vC*uTint,0.,1.)),1.);
        else{ vec3 n=normalize(vN); if(uFlip>.5 && !gl_FrontFacing) n=-n; gl_FragColor=vec4(n*.5+.5,1.); } }`});
  const keep=renderer.getClearColor(new THREE.Color()), ka=renderer.getClearAlpha();
  renderer.setClearColor(0x000000,0);
  const atl=[atlasC,atlasN];
  for(const t of atl){ t.scissorTest=false; t.texture.generateMipmaps=true; renderer.setRenderTarget(t); renderer.clear(); t.texture.generateMipmaps=false; t.scissorTest=true; }
  SPEC.forEach((s,i)=>{
    const meshes=s.hi.map(p=>{ const m=new THREE.Mesh(p.geo, bakeMat(p)); m.frustumCulled=false; sc.add(m); return m; });
    cam.left=cam.bottom=-s.R; cam.right=cam.top=s.R; cam.updateProjectionMatrix();
    const C=V3(0,s.cy,0);
    for(let e=0;e<IEL;e++) for(let a=0;a<IAZ;a++){
      const th=a/IAZ*TAU, ph=IPHI[e];
      cam.position.set(Math.sin(th)*Math.cos(ph), Math.sin(ph), Math.cos(th)*Math.cos(ph)).multiplyScalar(150).add(C); cam.lookAt(C);
      const k=i*IAZ*IEL+e*IAZ+a, x=(k%ICOLS)*ITILE, y=Math.floor(k/ICOLS)*ITILE;
      atl.forEach((t,mode)=>{
        for(const m of meshes) m.material.uniforms.uMode.value=mode;
        renderer.setRenderTarget(tmp); renderer.clear(); renderer.render(sc,cam);
        t.viewport.set(x,y,ITILE,ITILE); t.scissor.set(x,y,ITILE,ITILE); renderer.setRenderTarget(t); renderer.render(blit,cam);
      });
    }
    meshes.forEach(m=>{ sc.remove(m); m.material.dispose(); });
  });
  /* one last empty pass builds the smaller sizes of each atlas */
  const auto=renderer.autoClear; renderer.autoClear=false;
  for(const t of atl){ t.viewport.set(0,0,ICOLS*ITILE,IROWS*ITILE); t.scissorTest=false; t.texture.generateMipmaps=true; renderer.setRenderTarget(t); renderer.render(new THREE.Scene(),cam); }
  renderer.autoClear=auto;
  renderer.setRenderTarget(null); renderer.setClearColor(keep,ka); tmp.dispose(); copy.dispose(); baked=true;
}
const impU = {uAtlasC:{value:atlasC.texture}, uAtlasN:{value:atlasN.texture}, uImp:{value:SPEC.map(s=>new THREE.Vector2(s.R,s.cy))}, uLodCam:lodU.uLodCam, uR1:lodU.uR1,uRange:lodU.uRange,
  uTime:U.uTime, uWind:U.uWind, uSunCol:U.uSunCol, uSunDir:U.uSunDir, uNight:U.uNight, uGloom:U.uGloom};
function impostorMat(grow){
  const m=lit(new THREE.MeshStandardMaterial({roughness:.95, metalness:0}));
  m.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,visual,impU);
    sh.vertexShader=`attribute vec4 iPos; attribute float iSp,iYaw; uniform vec2 uImp[${NSP}]; uniform vec3 uLodCam; uniform float uR1,uTime,uRange; uniform vec2 uWind;
      varying vec2 vQuad; varying vec4 vPick; varying vec2 vYaw; varying float vKeep;\n`+sh.vertexShader
      .replace('#include <begin_vertex>', `
        int sp=int(iSp); float tall=.8+.42*fract(fract(iSp)*7.13); float R=uImp[sp].x*iPos.w*${grow.toFixed(2)};
        vec3 C=iPos.xyz+vec3(0.,uImp[sp].y*iPos.w*${grow.toFixed(2)},0.);
        vec3 V=normalize(cameraPosition-C);
        vec3 rgt=normalize(vec3(V.z,0.,-V.x)+vec3(1e-5,0.,0.)), upv=cross(V,rgt);
        C.y=iPos.y+(C.y-iPos.y)*tall;
        vec3 transformed=C+(rgt*position.x+upv*position.y*mix(tall,1.,clamp(V.y*V.y,0.,1.)))*2.*R;
        float h=position.y+.5;
        transformed.xz+=uWind*(.11*h*h*(1.+sin(uTime*1.3+iPos.x*.1+iPos.z*.07)));
        float dI=distance(iPos.xz,uLodCam.xz); float edge=uR1*(.95+.10*fract(iSp));
        vKeep=smoothstep(edge*.84,edge*1.16,dI)*(1.-smoothstep(.78*uRange,.98*uRange,dI));
        if(vKeep<.0001) transformed=vec3(0.,-4000.,0.);
        float cs=cos(iYaw), sn=sin(iYaw);
        vec3 L=vec3(V.x*cs-V.z*sn, V.y, V.x*sn+V.z*cs);
        float ph=asin(clamp(L.y,0.,1.));
        float el= ph<.42 ? clamp((ph-.05)/.37,0.,1.) : (ph<.87 ? 1.+(ph-.42)/.45 : 2.+clamp((ph-.87)/.49,0.,1.));
        vQuad=position.xy+.5; vPick=vec4(mod(atan(L.x,L.z)*1.2732395+8.,8.), el, float(sp), fract(iSp)); vYaw=vec2(cs,sn);`);
    sh.fragmentShader=`uniform float uJitter;uniform sampler2D uAtlasC,uAtlasN; uniform vec3 uSunCol; uniform float uNight; varying vec2 vQuad; varying vec4 vPick; varying vec2 vYaw; varying float vKeep;\nvec4 impC,impN;\n`+sh.fragmentShader
      .replace('#include <map_fragment>', `
        if(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.00583715,.06711056))))>=vKeep) discard;
        {
          float a0=floor(vPick.x), fa=smoothstep(.03,.97,vPick.x-a0);
          float e=floor(vPick.y), elMix=smoothstep(.04,.96,fract(vPick.y));
          float base=floor(vPick.z+.5)*32.+e*8., k0=base+mod(a0,8.), k1=base+mod(a0+1.,8.);
          vec2 cellS=vec2(1./${ICOLS}., 1./${IROWS}.), q=clamp(vQuad,.008,.992);
          vec2 gx=dFdx(vQuad)*cellS, gy=dFdy(vQuad)*cellS;
          vec2 u0=(vec2(mod(k0,16.), floor((k0+.5)/16.))+q)*cellS, u1=(vec2(mod(k1,16.), floor((k1+.5)/16.))+q)*cellS;
          impC=mix(textureGrad(uAtlasC,u0,gx,gy), textureGrad(uAtlasC,u1,gx,gy), fa);
          impN=mix(textureGrad(uAtlasN,u0,gx,gy), textureGrad(uAtlasN,u1,gx,gy), fa);
          if(elMix>.001 && e<3.){
            float k2=k0+8., k3=k1+8.;
            vec2 u2=(vec2(mod(k2,16.),floor(k2/16.))+q)*cellS, u3=(vec2(mod(k3,16.),floor(k3/16.))+q)*cellS;
            impC=mix(impC,mix(textureGrad(uAtlasC,u2,gx,gy),textureGrad(uAtlasC,u3,gx,gy),fa),elMix);
            impN=mix(impN,mix(textureGrad(uAtlasN,u2,gx,gy),textureGrad(uAtlasN,u3,gx,gy),fa),elMix);
          }
          vec2 tx=dFdx(vQuad*${ITILE}.), ty=dFdy(vQuad*${ITILE}.);
          float mip=max(0.,.5*log2(max(.001,max(dot(tx,tx),dot(ty,ty)))));
          float coverage=impC.a*(1.+.14*min(5.,mip));
          if(coverage<.38)discard;
          vec3 c=impC.rgb/max(impC.a,.04);
          float high=smoothstep(.09,.89,vQuad.y);
          float depth=mix(.75,1.,smoothstep(.24,.99,impC.a));
          float shelter=mix(.74,1.06,high)*mix(1.,depth,.55);
          diffuseColor.rgb=c*c*mix(vec3(.73,.9,1.10), vec3(1.04,1.04,.78), vPick.w)*shelter;
        }`)
      .replace('#include <normal_fragment_maps>', `
        { vec3 n=impN.rgb/max(impN.a,.04)*2.-1.;
          vec3 canopy=vec3(vYaw.x*n.x+vYaw.y*n.z,n.y,-vYaw.y*n.x+vYaw.x*n.z);
          float radial=clamp(vQuad.x-.5,-.47,.47);
          normal=normalize(mat3(viewMatrix)*canopy+vec3(radial*.62,.10+.43*(vQuad.y-.5),.062)); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*uSunCol*.011*(1.-uNight*.75);')
      .replace('#include <aomap_fragment>', 'reflectedLight.directSpecular*=0.; reflectedLight.indirectSpecular*=.1;');
  };
  m.customProgramCacheKey=()=>'impostor'+grow;
  return m;
}
const impNear=impostorMat(1), impFar=impNear;   // one size at every distance, so nothing swells as you approach
const quad=(()=>{ const g=new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-.5,-.5,0, .5,-.5,0, .5,.5,0, -.5,.5,0],3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0,0,1, 0,0,1, 0,0,1, 0,0,1],3));
  g.setIndex([0,1,2, 0,2,3]); return g; })();
/* ---------------- where everything grows ---------------- */
const TCELL=64, TGRID=11, cellKey=(i,j)=>(i+2048)*4096+(j+2048);
const treeCells=new Map();
/* the palms composed around the start beach */
const FIXED = (()=>{
  const list=[[-37,-4,1,1.02],[-26,-9,0,1.05],[-19,-5,1,.92],[-33,-13,2,1.1],[-14,-13,0,1.06],[-5,-9,2,1.0],[-46,-6,1,1.05],[2,-14,0,.95],[22,-6,1,.98],[30,-12,0,1.05],[36,-4,2,1.1],[-52,-14,2,.95]]
    .map(([x,dz,sp,s])=>({x,z:START.z+dz,sp,s})).filter(p=>coastD(p.x,p.z)>3);
  list.push({x:ISLET.x-2,z:ISLET.z-1,sp:1,s:.85},{x:ISLET.x+3,z:ISLET.z+2,sp:2,s:.9});
  return list;
})();
/* lean the palms out toward the water */
function seaYaw(x,z){ const gx=coastDistRaw(x+4,z)-coastDistRaw(x-4,z), gz=coastDistRaw(x,z+4)-coastDistRaw(x,z-4); return Math.atan2(gz,-gx); }
function treeCell(i,j){
  const key=cellKey(i,j); let c=treeCells.get(key); if(c) return c;
  const r=rng((Math.imul(i,73856093)^Math.imul(j,19349663))|0), list=[];
  const x0=i*TCELL, z0=j*TCELL, mid=coastD(x0+TCELL/2,z0+TCELL/2);
  if(mid>-60){
    for(let gy=0;gy<TGRID;gy++) for(let gx=0;gx<TGRID;gx++){
      const x=x0+(gx+.08+r()*.84)*TCELL/TGRID, z=z0+(gy+.08+r()*.84)*TCELL/TGRID;
      const u=r(), v=r(), w=r(), rank=r(), sz=r(), yr=r(), tint=r();
      if(z>=-1360&&z<-1080&&Math.abs(x-pineTrail(z))<3.5)continue;
      if(z>1160&&z<1400&&Math.abs(x-talonTrail(z))<4.4)continue;
      const d=coastD(x,z); if(d<6) continue;
      if(x>1150&&x<1850&&z>850&&z<1470&&d<16)continue;
      const h=groundH(x,z); if(h<.55) continue;
      let sp;
      /* 0-2 palms, 3 broad old tree, 4 tall conifer, 5 tree fern, 6 cycad, 7 young conifer, 8 golden broadleaf */
      const high=Math.hypot(x-2080,z+1350);
      if(high<394&&d>24){
        const exposure=smooth(31,55,h), grove=fbm(x*.014+16,z*.014-4,3);
        const cover=(.025+.28*smooth(.32,.64,grove))*(1-.76*exposure)*smooth(6,32,high);
        if(u>cover)continue;
        sp=w<.43+.38*exposure?7:w<.91||h>27?4:3;
      }else if(x>1140&&x<1860&&z>840&&z<1460){
        if(d<24||u>.19*smooth(.28,.7,fbm(x*.018,z*.018,3)))continue;
        sp=w<.38?7:w<.75?3:w<.9?8:6;
      }
      else if(Math.hypot(x-172,z+650)<36)continue;
      else if(d<20){ if(u>.2) continue; sp=w<.34?0:(w<.62?1:(w<.82?2:(w<.94?6:5))); }
      else{
        const f=forestAt(x,z,d); if(runMargin(x,z)<2.8||u>.012+.40*f) continue;
        if(d<44) sp = w<.12?0:(w<.2?1:(w<.32?7:(w<.52?5:(w<.62?6:(w<.82?3:8)))));
        else if(fbm(x*.006+3,z*.006+9,2)>.55) sp = w<.36?4:(w<.54?7:(w<.7?5:(w<.76?6:(w<.9?3:8))));
        else sp = w<.16?4:(w<.26?7:(w<.52?3:(w<.7?8:(w<.84?5:(w<.91?6:(w<.96?0:2))))));
      }
      if(Math.abs(groundH(x-1.5,z)-groundH(x+1.5,z))>2 || Math.abs(groundH(x,z-1.5)-groundH(x,z+1.5))>2) continue;
      if(!clear(x,z,sp<3?1.5:2.8) || (z>0 && Math.abs(x+18)<34 && d<15)) continue;
      if(FIXED.some(p=>Math.abs(p.x-x)<3.5&&Math.abs(p.z-z)<3.5)) continue;
      list.push([x,h-.14,z, .74+sz*.5, sp<2&&d<30? seaYaw(x,z)+(yr-.5)*1.3 : yr*TAU, sp, rank, tint]);
    }
  }
  for(const p of FIXED) if(Math.floor(p.x/TCELL)===i && Math.floor(p.z/TCELL)===j)
    list.push([p.x, groundH(p.x,p.z)-.14, p.z, p.s, seaYaw(p.x,p.z)+(r()-.5)*.6, p.sp, 0, .5+.43*Math.sin(p.x*4.73+p.z*1.51)]);
  list.sort((a,b)=>a[6]-b[6]);
  c=new Float32Array(list.length*8); list.forEach((t,k)=>c.set(t,k*8));
  treeCells.set(key,c); return c;
}

const DETAIL = [
  {r0:24, r1:85,  r2:750,  under:45},
  {r0:31, r1:107, r2:1150, under:75},
  {r0:39, r1:137, r2:1700, under:105}
];

// Capacity is a reservation. Only the occupied range changed in this gather.
function uploadLive(m,n){
 m.count=n; m.visible=n>0;
 if(!n)return;
 for(const attr of [m.instanceMatrix,m.instanceColor,m.geometry.attributes.aRoot]){
   if(!attr)continue;
   attr.updateRange.offset=0;attr.updateRange.count=n*attr.itemSize;attr.needsUpdate=true;
 }
}
const forest = (()=>{
  const CAP=[250,420,720,1550];
  const make=(parts,cap,lod)=>parts.map(p=>{
    const m=new THREE.InstancedMesh(p.geo, p.mat.mat, cap);
    m.renderOrder=lod;
    // Keep colour instances independent of the light's orthographic footprint.
    m.castShadow=false;
    if(lod===3){
      const shadow=new THREE.InstancedMesh(p.geo,p.mat.mat,cap);
      shadow.castShadow=true;shadow.frustumCulled=false;shadow.visible=false;
      shadow.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      shadow.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(3*cap).fill(1),3);
      shadow.onBeforeRender=function(){this.count=0};
      shadow.onAfterRender=function(){this.count=this.userData.total};
      m.userData.caster=shadow;
      scene.add(shadow);
    }
    // Stable alpha-tested caster. The visible foliage sways independently.
    // Keep all shadow transforms in the renderer's native depth pass.
    p.geo.setAttribute('aRoot',new THREE.InstancedBufferAttribute(new Float32Array(cap*2),2)); m.receiveShadow=true; m.frustumCulled=false; m.count=0;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(cap*3).fill(1),3);
    scene.add(m); return m;
  });
  const near=SPEC.map(s=>[s.hi,s.mid,s.far,s.lo].map((parts,l)=>make(parts,CAP[l],l)));
  // Trees and grass share the same shadow falloff through the forest edge.
  for(const mat of new Set(near.flat(2).map(m=>m.material))) farShaded(mat);
  const tiles=new Map(), SIDE=6, TS=TCELL*SIDE;
  let lastSun=V3(),lastHeight=Infinity,lastPitch=0;let density=.7, range=1, detail=DETAIL[2], lastX=1e9, lastZ=1e9, lastYaw=9, dirty=true;
  const count=[];

  const bySpecies=SPEC.map(()=>[]);
  const eyeDir=V3(),eyeFrustum=new THREE.Frustum(),eyeVP=new THREE.Matrix4();
  const bounds=new THREE.Sphere(),lightSide=V3(),lightUp=V3(),relative=V3();
  const cuts=new Float32Array(4);
  // Local cylinder bounds, measured from every vertex including leaned crowns.
  const treeBounds=near.map((levels,sp)=>levels.map(parts=>{
    let low=Infinity,high=-Infinity,r=0;
    for(let part=0;part<parts.length;part++){
      const p=parts[part].geometry.attributes.position;
      const anchor=sp<3&&part===1?SPEC[sp].palm.anchor:null;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        low=Math.min(low,y);
        if(anchor){
          high=Math.max(high,anchor.y+1.12*Math.abs(y-anchor.y));
          r=Math.max(r,Math.hypot(anchor.x,anchor.z)+1.09*Math.hypot(x-anchor.x,z-anchor.z));
        }else{
          high=Math.max(high,y);r=Math.max(r,Math.hypot(x,z));
        }
      }
    }
    return {low,high,r};
  }));
  const lateral=new Float32Array(6);
  let lastAspect=0,precise=false;
  function canSeeTree(spec,l,x,y,z,size,sy,d){
    const b=treeBounds[spec][l],planes=eyeFrustum.planes;
    // Allow for wind, contact, root displacement, camera jitter and travel.
    const padding=2.45+.026*d;
    const radius=b.r*size+padding,top=y+b.high*sy+padding+1.25,bottom=y+b.low*sy-padding-1.8;
    for(let i=0;i<6;i++){
      const p=planes[i],n=p.normal;
      if(n.x*x+n.z*z+n.y*(n.y>0?top:bottom)+p.constant+radius*lateral[i]<0)return false;
    }
    return true;
  }
  function gather(cam, fx, fz, down){
    lastAspect=camera.aspect;
    const pitch=Math.asin(Math.min(1,Math.abs(lastPitch)+.096));
    const tanV=Math.tan(camera.fov*Math.PI/360);
    const half=Math.min(Math.PI,Math.atan2(tanV*camera.aspect,Math.cos(pitch)-Math.sin(pitch)*tanV)+.12);
    const cosH=Math.cos(half),sinH=Math.sin(half);
    for(const list of bySpecies)list.length=0;
    const R0=detail.r0,R1=detail.r1,cx=cam.x,cz=cam.z;
    cuts[0]=R0*.72;cuts[1]=R0*1.34;cuts[2]=R1*.66;cuts[3]=R1;
    camera.updateMatrixWorld();
    eyeFrustum.setFromProjectionMatrix(eyeVP.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    if(precise)for(let i=0;i<6;i++){
      const n=eyeFrustum.planes[i].normal;
      lateral[i]=Math.sqrt(n.x*n.x+n.z*n.z);
    }
    const L=U.uSunDir.value, baseY=groundH(cx,cz), span=[35,46,58][qualityIndex];
    lightSide.crossVectors(UP,L).normalize();lightUp.crossVectors(L,lightSide);
    const allowClip=!options.mirror && !options.cascade;

    const outer=R1*1.23+6;
    for(let s=0;s<NSP;s++) count[s]=[0,0,0,0];
    for(let j=Math.floor((cz-outer)/TCELL); j<=Math.floor((cz+outer)/TCELL); j++)
    for(let i=Math.floor((cx-outer)/TCELL); i<=Math.floor((cx+outer)/TCELL); i++){
      const c=treeCell(i,j);
      for(let k=0;k<c.length;k+=8){
        if(c[k+6]>=density) break;
        const x=c[k], z=c[k+2], dx=x-cx, dz=z-cz, d2=dx*dx+dz*dz;
        if(d2>=outer*outer) continue;
        if(!down && d2>10000 && dx*fx+dz*fz < -.54*Math.sqrt(d2)) continue;
        const sp=c[k+5]|0, dist=Math.sqrt(d2);
        const stagger=.95+.10*Math.min(.99,c[k+7]);
        // Horizontal envelope includes reflected views, wind and motion since the previous gather.
        const margin=SPEC[sp].R*c[k+3]*1.26+4.5;
        // Expand bounds by wind, hysteresis and turn distance until the next gather.
        const size=c[k+3],centerY=c[k+1]+SPEC[sp].cy*size;
        bounds.center.set(x,centerY,z);bounds.radius=margin+dist*.18+3;
        const outside=(allowClip&&!eyeFrustum.intersectsSphere(bounds))||!down&&Math.abs(dx*fz-dz*fx)*cosH-(dx*fx+dz*fz)*sinH>margin;
        const hidden=outside||dist<cuts[2]*stagger*.84-4;
        if(options.shadows&&dist<cuts[3]*stagger*1.16+4){
          relative.set(dx,centerY-baseY,dz);
          const extent=span+margin+9;
          if(!allowClip||(Math.abs(relative.dot(lightSide))<extent&&Math.abs(relative.dot(lightUp))<extent))bySpecies[sp].push(c,k);
        }
        if(outside)continue;
        for(let lod=0;lod<4;lod++){
        if(dist>cuts[lod]*stagger*1.16+4 || (lod>0 && lod!==3 && dist<cuts[lod-1]*stagger*.84-4)) continue;
        // Only the outer mesh casts. Keep all potential casters even behind the eye.
        if(lod!==3&&!down&&dx*fx+dz*fz < -9.-dist*.23)continue;
        if(lod===3&&hidden)continue;
        if(precise){
          if(dist>cuts[lod]*stagger*1.16+.65 || (lod>0&&dist<cuts[lod-1]*stagger*.84-.65))continue;
          const tall=size*(.8+.42*((Math.min(.99,c[k+7])*7.13)%1));
          if(!canSeeTree(sp,lod,x,c[k+1],z,size,tall,dist))continue;
        }
        const n=count[sp][lod]; if(n>=CAP[lod]) continue;
        count[sp][lod]=n+1;
        const s=c[k+3], a=c[k+4], co=Math.cos(a)*s, si=Math.sin(a)*s, t=c[k+7], sy=s*(.8+.42*((Math.min(.99,t)*7.13)%1));
        for(const m of near[sp][lod]){
          m.geometry.attributes.aRoot.setXY(n,x,z);
          const e=m.instanceMatrix.array, o=n*16;
          e[o]=co; e[o+1]=0; e[o+2]=-si; e[o+3]=0; e[o+4]=0; e[o+5]=sy; e[o+6]=0; e[o+7]=0;
          e[o+8]=si; e[o+9]=0; e[o+10]=co; e[o+11]=0; e[o+12]=x; e[o+13]=c[k+1]; e[o+14]=z; e[o+15]=1;
          if(sp<3 && m===near[sp][lod][1]){
            const anchor=SPEC[sp].palm.anchor;
            const spin=a+6.283185*t, width=s*(.97+.11*Math.sin(t*24.5));
            const c2=Math.cos(spin)*width, s2=Math.sin(spin)*width;
            const rise=sy*(.9+.21*Math.cos(t*32.3));
            e[o]=c2; e[o+2]=-s2; e[o+5]=rise; e[o+8]=s2; e[o+10]=c2;
            e[o+12]+=(co-c2)*anchor.x+(si-s2)*anchor.z;
            e[o+13]+=(sy-rise)*anchor.y;
            e[o+14]+=(s2-si)*anchor.x+(co-c2)*anchor.z;
          }
          const q=m.instanceColor.array; q[n*3]=.73+t*.31; q[n*3+1]=.90+t*.14; q[n*3+2]=1.10-t*.32;
        }
        }
      }
    }
    near.forEach((lods,s)=>lods.forEach((parts,l)=>{
      const front=count[s][l];
      if(l===3){
        const extras=bySpecies[s];
        let castCount=0;
        for(let i=0;i<extras.length&&castCount<CAP[l];i+=2){
          const c=extras[i],k=extras[i+1],n=castCount++;
          const scale=c[k+3],a=c[k+4],co=Math.cos(a)*scale,si=Math.sin(a)*scale,t=c[k+7],sy=scale*(.8+.42*((Math.min(.99,t)*7.13)%1));
          for(const m of parts){
            const e=m.userData.caster.instanceMatrix.array,o=16*n;
            e[o]=co;e[o+2]=-si;e[o+5]=sy;e[o+8]=si;e[o+10]=co;
            e[o+12]=c[k];e[o+13]=c[k+1];e[o+14]=c[k+2];e[o+15]=1;
          if(s<3 && m===parts[1]){
            const anchor=SPEC[s].palm.anchor;
            const spin=a+6.283185*t, width=scale*(.97+.11*Math.sin(t*24.5));
            const c2=Math.cos(spin)*width, s2=Math.sin(spin)*width;
            const rise=sy*(.9+.21*Math.cos(t*32.3));
            e[o]=c2; e[o+2]=-s2; e[o+5]=rise; e[o+8]=s2; e[o+10]=c2;
            e[o+12]+=(co-c2)*anchor.x+(si-s2)*anchor.z;
            e[o+13]+=(sy-rise)*anchor.y;
            e[o+14]+=(s2-si)*anchor.x+(co-c2)*anchor.z;
          }

          }
        }
        for(const m of parts){
          const sm=m.userData.caster;
          sm.count=sm.userData.total=castCount;
          if(castCount){
           sm.instanceMatrix.updateRange.offset=0;sm.instanceMatrix.updateRange.count=16*castCount;
           sm.instanceMatrix.needsUpdate=true;
          }
        }
      }
      for(const m of parts){
        m.userData.front=front;m.userData.total=count[s][l];
        uploadLive(m,count[s][l]);
      }
    }));
    lodU.uR0.value=R0; lodU.uR1.value=R1;
  }

  function buildTile(i,j){
    const all=[];
    for(let b=0;b<SIDE;b++) for(let a=0;a<SIDE;a++){ const c=treeCell(i*SIDE+a, j*SIDE+b); for(let k=0;k<c.length;k+=8) all.push([c,k]); }
    const t={mesh:null, ranks:null, x:(i+.5)*TS, z:(j+.5)*TS};
    if(all.length){
      all.sort((p,q)=>p[0][p[1]+6]-q[0][q[1]+6]);
      const n=all.length, pos=new Float32Array(n*4), sp=new Float32Array(n), yaw=new Float32Array(n), ranks=new Float32Array(n);
      let lo=99, hi=-99;
      all.forEach(([c,k],m)=>{ pos.set([c[k],c[k+1],c[k+2],c[k+3]],m*4); sp[m]=c[k+5]+Math.min(.99,c[k+7]); yaw[m]=c[k+4]; ranks[m]=c[k+6]; lo=Math.min(lo,c[k+1]); hi=Math.max(hi,c[k+1]); });
      const g=new THREE.InstancedBufferGeometry();
      g.setAttribute('position',quad.attributes.position); g.setAttribute('normal',quad.attributes.normal); g.setIndex(quad.index);
      g.setAttribute('iPos',new THREE.InstancedBufferAttribute(pos,4)); g.setAttribute('iSp',new THREE.InstancedBufferAttribute(sp,1)); g.setAttribute('iYaw',new THREE.InstancedBufferAttribute(yaw,1));
      g.boundingSphere=new THREE.Sphere(V3(t.x,(lo+hi)/2+6,t.z), TS*.72+(hi-lo)/2+22);
      t.mesh=new THREE.Mesh(g,impNear);t.mesh.renderOrder=30; t.ranks=ranks; scene.add(t.mesh);
    }
    tiles.set(cellKey(i,j),t);
  }
  /* every tree's shadow, drawn once on a map of the ground around the camera */
  // One instanced stamp per shadow, blended in the same order as the grove tiles.
  const SPAN=1080,PX=1536;
  const shadeRT=new THREE.WebGLRenderTarget(PX,PX,{depthBuffer:false,stencilBuffer:false,
    format:THREE.RedFormat,minFilter:THREE.LinearMipmapLinearFilter,generateMipmaps:true});
  const shadeTex=shadeRT.texture;shadeTex.anisotropy=4;U.uFarSun.value=shadeTex;
  const stampScene=new THREE.Scene(),stampCam=new THREE.Camera();
  const stampMat=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,transparent:true,
    uniforms:{sunAxis:{value:new THREE.Vector2()}},
    vertexShader:`attribute vec4 ellipse;
      uniform vec2 sunAxis;varying vec2 pt;
      void main(){
        pt=position.xy;
        vec2 d=pt*ellipse.zw;
        vec2 xy=ellipse.xy+sunAxis*d.x+vec2(-sunAxis.y,sunAxis.x)*d.y;
        gl_Position=vec4(xy*(2./1536.)-1.,0.,1.);
      }`,
    fragmentShader:`varying vec2 pt;
      void main(){
        float r=length(pt);
        float a=min(.86-.14*r/.6,.72*(1.-r)/.4);
        gl_FragColor=vec4(1.,1.,1.,max(a,0.));
      }`});
  const quadStamp=new THREE.PlaneGeometry(2,2);
  function makeStamp(count){
    const g=new THREE.InstancedBufferGeometry();
    g.setAttribute('position',quadStamp.attributes.position);g.setIndex(quadStamp.index);
    g.setAttribute('ellipse',new THREE.InstancedBufferAttribute(new Float32Array(4*count),4).setUsage(THREE.DynamicDrawUsage));
    return g;
  }
  const stamps=new THREE.Mesh(makeStamp(16384),stampMat);stamps.frustumCulled=false;stampScene.add(stamps);
  const shadeClear=new THREE.Color();
  function flushShade(count,dx,dz){
    const g=stamps.geometry,attr=g.attributes.ellipse;
    g.instanceCount=count;attr.updateRange.count=count*4;attr.needsUpdate=count>0;
    stampMat.uniforms.sunAxis.value.set(dx,dz);
    const old=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),update=renderer.shadowMap.needsUpdate;
    renderer.getClearColor(shadeClear);
    try{
      renderer.shadowMap.needsUpdate=false;
      renderer.setRenderTarget(shadeRT);renderer.setClearColor(0,1);renderer.clear();
      renderer.render(stampScene,stampCam);
    }finally{
      renderer.setRenderTarget(old);renderer.setClearColor(shadeClear,alpha);renderer.shadowMap.needsUpdate=update;
    }
  }
  let sx=1e9, sz=1e9, sKey='', sWait=0;
  function paintShade(cam){
    if(!options.shadows){U.uFarSun.value=blackTex;sKey='';return}
    U.uFarSun.value=shadeTex;
    U.uFarNear.value=options.shadows?sun.shadow.camera.right:3;
    const L=U.uSunDir.value, key=[density.toFixed(2), L.x.toFixed(2), L.y.toFixed(2), baked].join();
    if(sWait>0) sWait--;
    const moved=Math.hypot(cam.x-sx,cam.z-sz)>176;
    if(!moved && key===sKey)return;
    sx=cam.x; sz=cam.z; sKey=key; sWait=4;
    const k=PX/SPAN, x0=Math.round(sx*k)/k-SPAN/2,z0=Math.round(sz*k)/k-SPAN/2;
    let count=0,attr=stamps.geometry.attributes.ellipse;
    const h=Math.hypot(L.x,L.z)||1e-4, dx=-L.x/h, dz=-L.z/h, run=Math.min(2.6, h/Math.max(L.y,.05));
    for(const t of tiles.values()){
      if(!t.mesh || Math.abs(t.x-sx)>SPAN/2+TS || Math.abs(t.z-sz)>SPAN/2+TS) continue;
      const P=t.mesh.geometry.attributes.iPos.array, S=t.mesh.geometry.attributes.iSp.array, n=upTo(t.ranks,density);
      for(let m=0;m<n;m++){
        const sp=SPEC[Math.floor(S[m])], size=P[m*4+3], R=sp.R*size, shift=sp.cy*size*run;
        const a=(R+shift*.5)*k, b=R*.95*k;
        const px=(P[m*4]+dx*shift*.55-x0)*k, pz=(P[m*4+2]+dz*shift*.55-z0)*k;
        if(px<-a||pz<-a||px>PX+a||pz>PX+a) continue;
        if(count===attr.count){
          const old=stamps.geometry;stamps.geometry=makeStamp(count*2);
          const next=stamps.geometry.attributes.ellipse;next.array.set(attr.array);attr=next;old.dispose();
        }
        attr.setXYZW(count++,px,pz,a,b);
      }
    }
    U.uFarRect.value.set(x0,z0,1/SPAN); flushShade(count,dx,dz);
  }
  const upTo=(ranks,v)=>{ let a=0,b=ranks.length; while(a<b){ const m=(a+b)>>1; if(ranks[m]<v) a=m+1; else b=m; } return a; };
  function updateTiles(cam, budget){
    const R2=Math.max(680,detail.r2*range), cx=cam.x, cz=cam.z, want=[]; lodU.uRange.value=R2;
    for(let j=Math.floor((cz-R2)/TS); j<=Math.floor((cz+R2)/TS); j++)
    for(let i=Math.floor((cx-R2)/TS); i<=Math.floor((cx+R2)/TS); i++){
      const d=Math.hypot((i+.5)*TS-cx,(j+.5)*TS-cz); if(d<R2+TS*.7 && !tiles.has(cellKey(i,j))) want.push([d,i,j]);
    }
    want.sort((a,b)=>a[0]-b[0]);
    for(let k=0;k<want.length&&(k<budget||want[k][0]<360);k++) buildTile(want[k][1],want[k][2]);
    for(const t of tiles.values()){
      if(!t.mesh) continue;
      const d=Math.hypot(t.x-cx,t.z-cz);
      t.mesh.visible=baked && d<R2+TS*.7;
      if(!t.mesh.visible) continue;
      const far=d>620;
      t.mesh.material=far?impFar:impNear;
      t.mesh.geometry.instanceCount=upTo(t.ranks, density);
    }
    paintShade(cam);
  }

  return {
    near,...(TEST?{shadeRT,stamps}:{}),
    shadowPass(active){
      for(const levels of near)for(const m of levels[3]){
        const sm=m.userData.caster;sm.visible=active&&sm.count>0;
      }
    },
    get density(){ return density; },
    setDensity(v){ density=clamp(v,0,1); dirty=true; },
    setQuality(q){ detail=options.fast?{r0:13,r1:49,r2:710,under:32}:DETAIL[options.distance?q:Math.min(1,q)]; range=options.distance?1:.68; dirty=true; },
    update(cam, hurry){
      const d=camera.getWorldDirection(eyeDir), l=Math.hypot(d.x,d.z)||1, yaw=Math.atan2(d.x,d.z);
      const tight=drone.on&&!options.fast&&!options.mirror&&!options.cascade&&(!TEST||TEST.wideTrees!==true);
      const changed=tight!==precise;
      precise=tight;
      if(changed||tight&&(Math.abs(cam.y-lastHeight)>.45||Math.hypot(cam.x-lastX,cam.z-lastZ)>.45||
        Math.abs(angDiff(yaw,lastYaw))>.009||Math.abs(lastPitch-d.y)>.008||Math.abs(d.y)>.94)||
        dirty || hurry || Math.abs(cam.y-lastHeight)>2.5 || lastSun.distanceToSquared(U.uSunDir.value)>.00001 || lastAspect!==camera.aspect || Math.hypot(cam.x-lastX,cam.z-lastZ)>2.5 || Math.abs(angDiff(yaw,lastYaw))>.105||Math.abs(lastPitch-d.y)>.094){
        lastHeight=cam.y;lastSun.copy(U.uSunDir.value);lastPitch=d.y;gather(cam,d.x/l,d.z/l,Math.abs(d.y)>.56); lastX=cam.x; lastZ=cam.z; lastYaw=yaw; dirty=false;
      }
      lodU.uLodCam.value.set(cam.x,0,cam.z);
      updateTiles(cam, hurry?1e9:2);
    },
    collide(p, radius){
      let hit=false;
      for(let j=Math.floor((p.z-1.2)/TCELL); j<=Math.floor((p.z+1.2)/TCELL); j++)
      for(let i=Math.floor((p.x-1.2)/TCELL); i<=Math.floor((p.x+1.2)/TCELL); i++){
        const c=treeCell(i,j);
        for(let k=0;k<c.length;k+=8){
          if(c[k+6]>=density) break;
          const dx=p.x-c[k], dz=p.z-c[k+2], m=SPEC[c[k+5]|0].r*c[k+3]+radius;
          if(dx>m||dx<-m||dz>m||dz<-m) continue;
          const d=Math.hypot(dx,dz);
          if(d<m && d>1e-4){ p.x=c[k]+dx/d*m; p.z=c[k+2]+dz/d*m; hit=true; }
        }
      }
      return hit;
    }
  };
})();
/* palms near the start beach: they drop nuts and dead leaves, and shade the sand under them */
for(let j=-2;j<=1;j++) for(let i=-2;i<=1;i++){ const c=treeCell(i,j);
  for(let k=0;k<c.length;k+=8) if(c[k+5]<3 && c[k+6]<.7 && Math.hypot(c[k],c[k+2])<130){ palmSpots.push({x:c[k],z:c[k+2],s:c[k+3]}); aoSpots.push({x:c[k],z:c[k+2],r:.8*c[k+3],a:.85}); } }

/* ---------------- undergrowth, only near the camera ---------------- */
// The GLTF source files contain several variants laid out for inspection.
// Use their local coordinates so that the roots rest at their planting point.
// Decode the high-detail plant maps on demand. Geometry stays deterministic.
const plantTextures=[];
let plantLoad;
function preparePlants(){
 if(!options.groves)return Promise.resolve();
 if(!plantLoad)plantLoad=Promise.all(plantTextures.map(start=>start()));
 return plantLoad;
}
function fieldModel(name,scale,wind,ids){
 const source=fieldAssets[name],gltf=source.data;
 const bin=Uint8Array.from(atob(source.bin),c=>c.charCodeAt(0)).buffer;
 function read(i){
   const a=gltf.accessors[i],v=gltf.bufferViews[a.bufferView];
   const array={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
   const dim={VEC3:3,VEC2:2,SCALAR:1}[a.type];
   return new THREE.BufferAttribute(new array(bin,(v.byteOffset||0)+(a.byteOffset||0),a.count*dim),dim);
 }
 function texture(uri,srgb){
  const t=new THREE.Texture();t.flipY=false;t.wrapS=t.wrapT=THREE.RepeatWrapping;
  if(srgb)t.encoding=THREE.sRGBEncoding;
  plantTextures.push(()=>decodeScan(uri).then(image=>{t.image=image;t.needsUpdate=true}));return t
 }
 const params={map:texture(source.diff,true),normalMap:texture(source.normal),normalScale:new THREE.Vector2(.77,-.77),roughness:.81,side:THREE.DoubleSide};
 if(source.mask){params.alphaMap=texture(source.mask);params.alphaTest=.39}
 const m=foliage('leaf',params,{edge:true,trans:wind?.38:0,matte:1});
 farShaded(m.mat);
 return ids.map(id=>{
   const prim=gltf.meshes[id].primitives[0],attr=prim.attributes;
   const g=new THREE.BufferGeometry();g.setIndex(read(prim.indices));
   g.setAttribute('position',read(attr.POSITION));g.setAttribute('uv',read(attr.TEXCOORD_0));g.setAttribute('normal',read(attr.NORMAL));
   g.scale(scale,scale,scale);g.computeBoundingBox();
   const p=g.attributes.position,col=[],sway=[];
   for(let i=0;i<p.count;i++){
     const f=clamp(p.getY(i)/g.boundingBox.max.y,0,1);
     const light=.57+.64*Math.sqrt(f);
     col.push(light,light,light*.95);sway.push(wind*f*f);
   }
   g.setAttribute('aWind',new THREE.Float32BufferAttribute(sway,1));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
   return {hi:g,mat:m,reach:.52,cap:wind?530:36};
 });
}
const fieldKinds=[...fieldModel('fern_02',1.68,.17,[0,1,2,3]),...fieldModel('grass_medium_01',1.73,.28,[0,12]),...fieldModel('tree_stump_01',1.72,0,[0])];


const undergrowth = (()=>{
  const bushGeo=(n,rx,ry,size,seed)=>{
    const q=rng(seed), G=new Geo();
    for(let i=0;i<n;i++){
      const d=V3(q()*2-1,q()*1.3-.3,q()*2-1).normalize(), k=.4+.6*Math.sqrt(q());
      const p=V3(d.x*rx*k, ry+d.y*ry*k, d.z*rx*k), nrm=V3(d.x,d.y*.8+.6,d.z).normalize();
      const col=new THREE.Color(1,1,1).multiplyScalar(clamp(.42+.5*k+d.y*.22,.3,1.1));
      card(G,p,nrm.clone().add(jitter(q,1.4)).normalize(),q()*TAU,size*(.7+q()*.6),nrm,col,.05+q()*.22+d.y*.1);
    }
    return G.build();
  };
  const herb=(()=>{ const q=rng(3), G=new Geo();
    for(let i=0;i<12;i++){ const a=q()*TAU, d=Math.sqrt(q())*.42, p=V3(Math.cos(a)*d, .03+q()*.1, Math.sin(a)*d), face=V3((q()-.5)*.7,1,(q()-.5)*.7).normalize();
      card(G,p,face,q()*TAU,.2+q()*.2,face,new THREE.Color(1,1,1).multiplyScalar(.55+q()*.5),q()*.1); }
    return G.build(); })();
  const fol=(map,extra,o)=>foliage('leaf',Object.assign({map, alphaTest:.45, side:THREE.DoubleSide, roughness:.8},extra||{}),Object.assign({trans:.3, matte:1, sphereNormals:1, mip:512},o||{}));
  const bushMat=[JUNGLE.mats.bush, JUNGLE.mats.bush, JUNGLE.mats.bush];   // the same small leaves as the trees
  /* each kind: near geometry, far geometry, material, reach (fraction of the undergrowth distance), capacity */
  const KINDS=[
    {hi:JUNGLE.bush({seed:21,stems:22,per:6,R:.85,H:1.05,len:.27,wide:.95}), lo:JUNGLE.bush({seed:21,stems:22,per:6,R:.85,H:1.05,len:.27,wide:.95,thin:3}), mat:JUNGLE.mats.floorSprig, reach:1, cap:700},
    {hi:JUNGLE.bush({seed:22,stems:18,per:5,R:1,H:.65,len:.25,wide:.95}), lo:JUNGLE.bush({seed:22,stems:18,per:5,R:1,H:.65,len:.25,wide:.95,thin:3}), mat:JUNGLE.mats.floorSprigG, reach:1, cap:700},
    {hi:JUNGLE.bush({seed:23,stems:16,per:7,R:.65,H:1.5,len:.3,wide:.65}), lo:JUNGLE.bush({seed:23,stems:16,per:7,R:.65,H:1.5,len:.3,wide:.65,thin:3}), mat:JUNGLE.mats.floorSprigN, reach:1, cap:500},
    {hi:JUNGLE.clump({seed:4, n:10, L:[.8,.78], lift:[.58,1.56], wid:.33, droop:.37, pairs:15}), hiMat:JUNGLE.mats.floorPinna, lo:JUNGLE.clump({seed:4, n:10, L:[.8,.78], lift:[.58,1.56], wid:.33, droop:.37, pairs:7, fat:2.1}), mat:JUNGLE.mats.floorPinna, reach:1, cap:4200},
    {hi:JUNGLE.clump({seed:6, n:18, L:[.8,.5], lift:[.3,1.7], wid:.26, droop:.4, ny:4}), lo:JUNGLE.clump({seed:6, n:18, L:[.8,.5], lift:[.3,1.7], wid:.26, droop:.4, ny:2}), mat:JUNGLE.mats.floorCycad, reach:1, cap:700},
    {hi:herb, mat:bushMat[1], reach:.5, cap:900},...fieldKinds
  ];
  for(const k of KINDS){
    k.meshes=[k.hi,k.lo].map((geo,l)=>{ if(!geo) return null;
      const mt=(l===0&&k.hiMat)||k.mat, m=new THREE.InstancedMesh(geo,mt.mat,k.cap); geo.setAttribute('aUnderLevel',new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(k.lo?l+1:0),1));
      geo.computeBoundingSphere();
      m.userData.radius=geo.boundingSphere.radius+geo.boundingSphere.center.length();
      m.userData.sphere=geo.boundingSphere;
      m.userData.extras=[];
      m.castShadow=l===1||k===KINDS[12];
      if(m.castShadow){
        m.onBeforeRender=function(){this.count=this.userData.front||0};
        m.onAfterRender=function(){this.count=this.userData.total||0};
      } m.receiveShadow=true; m.frustumCulled=false; m.count=0; m.layers.set(1);
      m.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(k.cap*3).fill(1),3); scene.add(m); return m; });
  }
  for(const n of ['floorSprig','floorSprigG','floorSprigN','floorPinna','floorCycad']) farShaded(JUNGLE.mats[n].mat);
  const CELL=24, G=14, cells=new Map(), M=new THREE.Matrix4(), q=new THREE.Quaternion(), E=new THREE.Euler();
  function cell(i,j){
    const key=cellKey(i,j); let c=cells.get(key); if(c) return c;
    const r=rng((Math.imul(i,83492791)^Math.imul(j,2654435761|0))|0); c=[];
    if(coastD(i*CELL+12,j*CELL+12)>-20) for(let gy=0;gy<G;gy++) for(let gx=0;gx<G;gx++){
      const x=(i+(gx+r())/G)*CELL, z=(j+(gy+r())/G)*CELL, u=r(), w=r(), s=r(), yaw=r()*TAU, rank=r(), t=r();
      const d=coastD(x,z);
      if(Math.abs(x-148)<17&&Math.abs(z-104)<15&&d>3.8&&u<.44*smooth(3.8,9,d)){
        c.push({kind:w>.48?10:11,x,y:groundH(x,z)-.04,z,s:.69+.81*s,yaw,rank,t});continue;
      }
      if(d<11.5) continue;
      if(d<23 && u<.43*smooth(11.5,16,d)&&clear(x,z,.4)&&groundH(x,z)>1.48){
        c.push({kind:w>.48?10:11,x,y:groundH(x,z)-.018,z,s:.91+s*1.42,yaw,rank,t});
        continue;
      }
      if(d<16.5)continue;
      const f=forestAt(x,z,d); const border=smooth(.03,.32,f)*(1.-smooth(.45,.85,f));
      const grove=smooth(.33,.62,fbm(x*.092+3,z*.092-9,2));
      const margin=runMargin(x,z); if(margin<.46)continue; const riparian=margin<9;
      if(u>(riparian?.59:.016)+.49*f+.34*border*grove+.125*grove*(1.-f)) continue;
      if(!clear(x,z,.6) || Math.hypot(x-HUT.x,z-HUT.z)<5) continue;
      let kind = d<19?5 : f<.34 ? (w<.32?3:w<.59?4:5)
        : (w<.03?0:w<.06?1:w<.09?2:w<.66?3:w<.89?4:5);
      if((kind===3&&t<.72)||(kind===4&&w>.77&&f>.39))kind=6+(s*4|0);
      if(riparian)kind=w<.4?1:6+(s*4|0);
      if(kind===5&&f>.4&&s<.043)kind=12;
      if(groundH(x,z)<.24)continue;
      c.push({kind, x, y:groundH(x,z)-(kind>2?.03:.12), z, s:kind>=6?.78+t*.64:(kind===5?.6:kind===3?.73:.62)+s*(kind===3?1.23:.94), yaw, rank, t});
    }
    for(const plant of c){plant.co=plant.s*Math.cos(plant.yaw);plant.si=plant.s*Math.sin(plant.yaw)}
    cells.set(key,c); if(cells.size>900) cells.delete(cells.keys().next().value);
    return c;
  }
  let lx=1e9, lz=1e9, lastD=-1, lastQ=-1;const underLook=V3(),previousLook=V3(), clip=new THREE.Frustum(),vpClip=new THREE.Matrix4();
  function plant(m,at,p){
    const e=m.instanceMatrix.array,o=at*16,s=p.s,co=p.co,si=p.si;
    e[o]=co;e[o+2]=-si;e[o+5]=s;e[o+8]=si;e[o+10]=co;
    e[o+12]=p.x;e[o+13]=p.y;e[o+14]=p.z;e[o+15]=1;
    const c=m.instanceColor.array,fresh=p.kind>=6?1.29:p.kind===4?1.19:1.;
    c[at*3]=(.66+p.t*.24)*fresh;c[at*3+1]=(.69+p.t*.13)*fresh;c[at*3+2]=(.69-p.t*.09)*fresh;
  }
  return {
    update(cam, density, quality, hurry){
      rootField.uniforms.uRootPower.value=+options.groves;
      if(!options.groves){for(const k of KINDS)for(const m of k.meshes)if(m)m.visible=false;lastD=-1;return;}

      const flight=drone.on&&!options.mirror;
      if(!flight&&!hurry && Math.hypot(cam.x-lx,cam.z-lz)<1. && density===lastD && quality===lastQ&&camera.getWorldDirection(underLook).dot(previousLook)>.993)return;
      camera.getWorldDirection(previousLook);
      clip.setFromProjectionMatrix(vpClip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      rootField.paint(cam,density,cell);lx=cam.x; lz=cam.z; lastD=density; lastQ=quality;
      const R=DETAIL[options.distance?quality:Math.min(quality,1)].under;
      const facing=camera.getWorldDirection(underLook), flat=Math.hypot(facing.x,facing.z); edgeU.value=R; const n=KINDS.map(()=>[0,0]), limit=.25+density*.75;
      for(let j=Math.floor((cam.z-R)/CELL); j<=Math.floor((cam.z+R)/CELL); j++)
      for(let i=Math.floor((cam.x-R)/CELL); i<=Math.floor((cam.x+R)/CELL); i++)
        for(const p of cell(i,j)){
          if(p.rank>limit||((p.kind===10||p.kind===11)&&(!options.grass||grass.rings[0].mesh.visible===false)))continue;
          const k=KINDS[p.kind],dx=p.x-cam.x,dz=p.z-cam.z,d2=dx*dx+dz*dz,limitR=R*k.reach;
          if(d2>limitR*limitR)continue;
          const d=Math.sqrt(d2);
          const rear=facing.y>-.51&&flat>.65&&d>4&&(p.x-cam.x)*facing.x+(p.z-cam.z)*facing.z < -d*.34;
          if(rear&&!k.lo&&p.kind!==12)continue;
          for(let l=0;l<k.meshes.length;l++){
          if(!k.meshes[l] || (rear&&l===0&&p.kind!==12) || (l===0 && k.lo && d>Math.min(15,R*.32)*1.24+5)) continue;
          if(l===1&&!options.shadows&&d<Math.min(15,R*.32)*.76-5)continue;
          const m=k.meshes[l], at=n[p.kind][l]; if(at>=k.cap) continue;
          const dy=p.y-cam.y;
          // Fast flight refreshes this list every frame. Use the rotated mesh
          // bounds plus padding for wind and temporal sample offsets.
          const b=m.userData.sphere,c=b.center;
          const bx=flight?p.x+c.x*p.co+c.z*p.si:p.x;
          const by=flight?p.y+c.y*p.s:p.y;
          const bz=flight?p.z-c.x*p.si+c.z*p.co:p.z;
          const slack=flight?b.radius*p.s+1.1:2.4+.135*Math.sqrt(d*d+dy*dy)+m.userData.radius*p.s;
          const band=Math.min(15,R*.32);
          let outside=l===1&&d<band*.76-(flight?.12:1.1);
          if(flight&&p.kind<5){
            // Mirror the floor material's zero-alpha cutoffs, retaining
            // every potentially shadow-casting instance in the suffix.
            outside=outside||d>R*.93+.12||(l===0&&d>band*1.24+.12);
          }
          for(let u=0;u<6&&!outside;u++){
            const plane=clip.planes[u],v=plane.normal;
            outside=(v.x*bx+v.y*by+v.z*bz+plane.constant)<-slack;
          }
          if(outside){
            if(m.castShadow&&options.shadows)m.userData.extras.push(p);
            continue;
          }
          n[p.kind][l]=at+1;plant(m,at,p);
          }
        }
      KINDS.forEach((k,a)=>k.meshes.forEach((m,l)=>{ if(!m)return;
        const data=m.userData;
        let at=data.front=n[a][l];
        for(const p of data.extras){if(at>=k.cap)break;plant(m,at++,p)}
        data.extras.length=0;data.total=at;
        uploadLive(m,at); }));
    }
  };
})();

/* ---------- grass ----------
   Every blade has one fixed spot in the world, one height and one colour. Blades are sorted into levels; each
   level is drawn by one mesh out to its own reach, so walking closer only ever adds blades between the ones
   already standing. Further out the survivors are drawn wider. */
// Short-lived flattened ground cover. Stamps use world coordinates, independent
// of the player, so another moving body can share the field.
const grassTrails=(()=>{
  const n=128, span=24, data=new Uint8Array(n*n*4);
  const tex=new THREE.DataTexture(data,n,n,THREE.RGBAFormat);
  tex.minFilter=tex.magFilter=THREE.LinearFilter; tex.needsUpdate=true;
  const origin=new THREE.Vector2(), marks=[], scratch=new Float32Array(n*n);
  let lastX=1e6,lastZ=1e6,last=-10;
  const markPool=Array.from({length:180},()=>({x:0,z:0,r:0,power:0,time:0}));
  let nextMark=0;
  function press(x,z,radius=.68,force=1){
    const mark=markPool[nextMark];nextMark=(nextMark+1)%markPool.length;
    mark.x=x;mark.z=z;mark.r=clamp(radius,.12,6);mark.power=clamp(force,0,1);mark.time=U.uTime.value;
    marks.push(mark);
    if(marks.length>180) marks.shift();
  }
  function update(p,active){
    const t=U.uTime.value;
    if(active && (Math.hypot(p.x-lastX,p.z-lastZ)>.19 || t-last>.3)){
      press(p.x,p.z); lastX=p.x; lastZ=p.z; last=t;
    }
    if(!marks.length) return;
    while(marks.length && t-marks[0].time>14.8) marks.shift();
    const k=n/span;
    origin.set((Math.round(camera.position.x*k)-n/2)/k,(Math.round(camera.position.z*k)-n/2)/k);
    data.fill(0); scratch.fill(0);
    for(const m of marks){
      const cx=(m.x-origin.x)*k-.5, cz=(m.z-origin.y)*k-.5, r=m.r*k;
      const fade=m.power*(1-smooth(.12,14.8,t-m.time));
      for(let j=Math.max(0,Math.ceil(cz-r));j<=Math.min(n-1,cz+r);j++)
      for(let i=Math.max(0,Math.ceil(cx-r));i<=Math.min(n-1,cx+r);i++){
        const x=i-cx,z=j-cz,d=Math.sqrt(x*x+z*z), f=fade*(1-smooth(.06,1,d/r)), idx=j*n+i;
        if(f<=scratch[idx]) continue;
        scratch[idx]=f;
        const inv=1/Math.max(d,.7);
        data[4*idx]=Math.round((.5+.5*x*inv)*f*255);
        data[4*idx+1]=Math.round((.5+.5*z*inv)*f*255);
        data[4*idx+2]=Math.round(f*255);
      }
    }
    tex.needsUpdate=true;
  }
  return {press,update,tex,origin,span};
})();
const grass = (()=>{
  const uniforms = {uHeightTex:U.uHeightTex, uHOrigin:U.uHOrigin, uNoise:U.uNoise, uTime:U.uTime, uWindT:U.uWindT, uWind:U.uWind, uSunCol:U.uSunCol, uSunDir:U.uSunDir, uNight:U.uNight,
    uTrail:{value:grassTrails.tex},uTrailOrigin:{value:grassTrails.origin},uShadeMap:terrainU.uAO,uMoist:U.uWet,uGrassSky:U.uAmbient,uPlayer:{value:V3(0,-100,0)}, uFill:{value:1}, uRoost:{value:new THREE.Vector2(-9999,-9999)},uHut:{value:new THREE.Vector2(HUT.x,HUT.z)}};

  // Nested runs of rooted blades. No crossed planes or horizontal tuft cards.
  const LEVELS=6,REACH=[10,20,38,72,125,175];

  function packDisk(level,n,step){
    if(level.n===n&&level.step===step)return;
    level.n=n;level.step=step;
    // Each entry stores the minimum horizontal camera cone that could contain this blade.
    // The margin covers grid rounding, root jitter, lateral offsets, lean and the blade width.
    const R=Math.min(192,n/2+3),margin=3.25/step+2.35;
    const buckets=Array.from({length:91},()=>[]), diagonal=Array.from({length:91},()=>[]);
    if(!level.diag)level.diag=new THREE.InstancedBufferAttribute(new Int16Array(234000),2);
    for(let z=-R;z<=R;z++)for(let x=-R;x<=R;x++){
      const rr=x*x+z*z;if(rr>R*R)continue;
      const d=Math.sqrt(rr);
      const theta=d<=margin?0:Math.max(0,Math.acos(-z/d)-Math.asin(margin/d));
      buckets[Math.floor(theta*(90/Math.PI))].push(x,z);
      const alt=d<=margin?0:Math.max(0,Math.acos(Math.max(-1,Math.min(1,-(x+z)*Math.SQRT1_2/d)))-Math.asin(margin/d));
      diagonal[Math.min(90,Math.floor(alt*90/Math.PI))].push(x,z);
    }
    const end=level.end=new Uint32Array(91);
    let count=0;
    for(let j=0;j<=90;j++){
      level.cells.array.set(buckets[j],count*2);
      count+=buckets[j].length>>1;end[j]=count
    }
    level.diagEnd=new Uint32Array(91);
    for(let j=0,offset=0;j<=90;j++){
      level.diag.array.set(diagonal[j],offset*2);
      offset+=diagonal[j].length>>1;level.diagEnd[j]=offset;
    }
    level.diag.needsUpdate=true;
    level.cells.needsUpdate=true;
    level.g.instanceCount=level.all=count;
  }
  // Cull complete blade disks only when their entire height envelope is outside
  // a camera plane. Pad for height filtering, wind, blade width and centre reuse.
  const grassClip=new THREE.Frustum(),grassVP=new THREE.Matrix4();
  const ringTops=new Float32Array(4);
  let windowRevision=-1,lastCX=1e8,lastCZ=1e8;
  function fitRings(cam){
    const p=cam.position;
    grassClip.setFromProjectionMatrix(grassVP.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
    if(windowRevision===hwin.version&&Math.abs(p.x-lastCX)<3&&Math.abs(p.z-lastCZ)<3)return;
    lastCX=p.x;lastCZ=p.z;windowRevision=hwin.version;
    const x=Math.round(p.x)-hwin.ox,z=Math.round(p.z)-hwin.oz;
    for(let l=0;l<4;l++){
      const r=REACH[l]+7;
      if(x-r<0||z-r<0||x+r>=HN||z+r>=HN){ringTops[l]=1e5;continue}
      let top=0;
      for(let j=z-r;j<=z+r;j++){
        const end=j*HN+x+r;
        for(let i=end-2*r;i<=end;i++)if(hwin.h[i]>top)top=hwin.h[i];
      }
      ringTops[l]=top+(l===2?6:4);
    }
  }
  function ringVisible(p,l){
    const r=REACH[l]+4;
    for(const plane of grassClip.planes){
      const n=plane.normal;
      if(n.x*p.x+n.z*p.z+n.y*(n.y>=0?ringTops[l]:-4)+plane.constant+
         r*Math.sqrt(n.x*n.x+n.z*n.z)<0)return false;
    }
    return true;
  }
  function frame(cam){
    const airborne=cam.position.y>12&&!options.mirror;
    if(airborne)fitRings(cam);
    const w=cam.matrixWorld.elements,ax=w[8],az=w[10],x=Math.abs(ax)>Math.abs(az);
    uniforms.uGrid.value.set(x?0:Math.sign(az)||1,x?Math.sign(ax):0);
    // Project the four corners of the frustum onto the ground. Include the
    // entire disk when either pole is visible or the camera is rolled.
    const proj=cam.projectionMatrix.elements;
    const off=Math.atan2(Math.min(Math.abs(ax),Math.abs(az)),Math.max(Math.abs(ax),Math.abs(az)));
    const diagonal=off>Math.PI/8;
    if(diagonal)uniforms.uGrid.value.set(ax*az>0?Math.sign(ax):0,ax*az<0?Math.sign(ax):0);
    const forward=Math.hypot(ax,az)-Math.abs(w[9])*(1+Math.abs(proj[9]))/proj[5];
    const arc=forward<=0||Math.abs(w[1])>.00001?Math.PI:
      (diagonal?Math.PI*.25-off:off)+Math.atan2((1+Math.abs(proj[8]))/proj[0],forward)+.012;
    const stop=Math.min(90,Math.ceil(arc*90/Math.PI));
    // The 21 m falloff is entirely inside the original 44 m wrapping grid.
    // Rotate the index traversal only. Hashing still uses the exact world cell.
    if(litter.visible){
      const layer=litter.userData.disk;
      layer.g.setAttribute('rootOffset',diagonal?layer.diag:layer.cells);
      layer.g.instanceCount=airborne&&!ringVisible(cam.position,2)?0:(diagonal?layer.diagEnd:layer.end)[stop];
    }
    for(const layer of levels){
      if(airborne&&layer.l<4&&!ringVisible(cam.position,layer.l)){layer.g.instanceCount=0;continue}
      layer.g.setAttribute('rootOffset',diagonal?layer.diag:layer.cells);
      layer.g.instanceCount=(diagonal?layer.diagEnd:layer.end)[stop];
    }
  }
  uniforms.uGrid={value:new THREE.Vector2(1,0)};
  function level(l){
    /* the finest level is one curved blade per point; every other point is a spray of three, for the same three
       triangles, so the field stays thick where the finest blades have dropped out. z numbers the blade. */
    const pos=[], idx=[];
    if(l===0){
      pos.push(-1,0,0,1,0,0,-1,.54,0,1,.54,0,0,1,0);
      idx.push(0,1,3,0,3,2,2,3,4);
    }else for(let k=0;k<3;k++){
      pos.push(-1,0,k,1,0,k,0,1,k);
      idx.push(k*3,k*3+1,k*3+2)
    }
    const g=new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((v,i)=>i%3===1?1:0),3));
    g.setIndex(idx);
    const cells=new THREE.InstancedBufferAttribute(new Int16Array(2*117000),2);
    g.setAttribute("rootOffset",cells);
    const own={uS:{value:1}, uN:{value:2},uGrassBand:{value:l},uGrassReach:{value:REACH[l]},uGrassSalt:{value:l*7919+13}};
    const mat=lit(new THREE.MeshStandardMaterial({roughness:.91, metalness:0, side:THREE.DoubleSide}));
    mat.onBeforeCompile=sh=>{
      Object.assign(sh.uniforms, visual,uniforms, own);
      sh.vertexShader=`
        uniform float uS,uGrassReach; uniform int uN,uGrassBand,uGrassSalt;
        uint gHash(uint x){ x^=x>>16; x*=0x7feb352du; x^=x>>15; x*=0x846ca68bu; x^=x>>16; return x; }
        float gRnd(uint h){ return float(h>>8)*(1./16777216.); }
        uniform sampler2D uHeightTex,uNoise; uniform vec2 uHOrigin; uniform float uTime,uWindT,uFill; uniform vec2 uWind,uHut,uRoost; uniform vec3 uPlayer;uniform float uTracksActive; uniform sampler2D uTrail,uShadeMap; uniform vec2 uTrailOrigin; uniform float uMoist;
        varying vec3 vBlade; varying vec3 vHabitat; varying float vQ; varying float vSide;
        uniform vec2 uGrid; attribute vec2 rootOffset; vec3 bladeP;
        ` + GRASS_GLSL + sh.vertexShader
        .replace('#include <beginnormal_vertex>', `
          vec3 objectNormal=vec3(0.,1.,0.);
          {
            ivec2 at=ivec2(floor(cameraPosition.xz/uS+.5)+mat2(uGrid.x,-uGrid.y,uGrid.y,uGrid.x)*rootOffset);
            bool coarser=false;
            uint h0=gHash(uint(at.x)*0x9e3779b9u ^ gHash(uint(at.y)+uint(uGrassSalt)));
            uint h1=gHash(h0+1u), h2=gHash(h0+2u), h3=gHash(h0+3u), h4=gHash(h0+4u), h5=gHash(h0+5u);
            vec4 aRnd=vec4(gRnd(h0), gRnd(h1), gRnd(h2)*6.2831853, gRnd(h3));
            vec2 wp=(vec2(at)+(vec2(gRnd(h4),gRnd(h5))-.5)*1.31)*uS;
            /* the two finest levels gather into tufts: each blade is drawn toward its tuft's middle and leans away from it */
            if(length(wp-cameraPosition.xz)>uGrassReach+.37){gl_Position=vec4(2.,2.,2.,1.);return;}
            vec2 fan=vec2(0.); float dome=1.;
            ${l<2?`{ vec2 g=mat2(.8,.6,-.6,.8)*wp/.3, gi=floor(g);
              uint c0=gHash(uint(int(gi.x))*0x9e3779b9u ^ gHash(uint(int(gi.y))+77u));
              vec2 mid=(gi+.5+(vec2(gRnd(c0),gRnd(gHash(c0+1u)))-.5)*.7)*.3, off=g*.3-mid;
              wp=mat2(.8,-.6,.6,.8)*(mid+off*.72); fan=mat2(.8,-.6,.6,.8)*off/.134; dome=1.18-.45*min(1.,length(fan));
              fan*=.83; }`:''}
            vec2 huv=(wp-uHOrigin+.5)/${HN.toFixed(1)};
            vec4 info4=textureLod(uHeightTex,huv,0.); vec3 info=info4.rgb;
            vec4 clipGrass=projectionMatrix*viewMatrix*vec4(wp.x,info.r+.6,wp.y,1.);
            if(coarser || any(greaterThan(abs(clipGrass.xy),vec2(clipGrass.w)+2.5*vec2(projectionMatrix[0].x,projectionMatrix[1].y)+1.5))){gl_Position=vec4(2.,2.,2.,1.);return;}
            if(info4.r<1.42||info4.g<8.||length(wp-cameraPosition.xz)>uGrassReach){
              gl_Position=vec4(2.,2.,2.,1.);return;
            }
            // Discard a whole clump before evaluating wind or shade. Keep a
            // four metre guard for sloping ground, swaying tips and seed heads.
            vec4 rootClip=projectionMatrix*viewMatrix*vec4(wp.x,info4.r,wp.y,1.);
            vec2 guard=4.*(vec2(projectionMatrix[0].x,projectionMatrix[1].y)+1.01);
            if(any(greaterThan(abs(rootClip.xy),vec2(rootClip.w)+guard))){
              gl_Position=vec4(2.,2.,2.,1.);return;
            }
            float q=position.y,side=position.x,k3=position.z;
            float dist=length(wp-cameraPosition.xz);
            // Overlap varies by clump. At a fixed position it stays constant as time advances.
            float stagger=.925+.075*gRnd(gHash(h0+19u));
            float reachD=uGrassReach*stagger;
            float fade=1.-smoothstep(reachD*.70,reachD*.992,dist);
            // Horizontal coverage stays continuous over valleys. Limit the outer fringe to valid height samples.
            vec2 edge=abs(huv-.5);
            fade*=1.-smoothstep(.468,.492,max(edge.x,edge.y));
            float eyeD=length(vec2(dist,cameraPosition.y-info.r));

            if(fade<.008){gl_Position=vec4(2.,2.,2.,1.);return;}
            /* under the trees the ground belongs to ferns and fallen leaves */
            float woods=smoothstep(.04,.45,info4.a);
            vec4 pasture=textureLod(uNoise,wp*.011+vec2(.19,.31),0.);
            float soilMoist=smoothstep(.27,.75,pasture.g*.68+woods*.24+uMoist*.19);
            vec2 shadeUV=wp/300.+.5;
            vec2 shade=textureLod(uShadeMap,shadeUV,1.).rg*(1.-smoothstep(.47,.5,max(abs(shadeUV.x-.5),abs(shadeUV.y-.5))));
            float shelter=max(woods*.74,shade.g);
            vHabitat=vec3(shelter,shade.r,soilMoist);
            /* dry tufts where the sand gives way */
            float dry=1.-smoothstep(15.5,21.,info.g);
            float colony=dry>.001?vfbm(wp*.56+13.)+.18*(vnoise(wp*2.)-.5):1.;
            float fringe=dry>.001?smoothstep(11.,17.,info.g+5.*(vfbm(wp*.31)-.5))*dry*smoothstep(.53,.68,colony)*.82:0.;
            float lush=info.g>39.&&info4.a<.015?1.:grassLush(wp,info.g,info4.a), wilt=clamp((1.-smoothstep(.2,.85,lush))*(.1+1.15*smoothstep(.32,.68,vnoise(wp*.33+9.))),0.,1.);
            wilt*=1.-.92*woods;
            wilt*=1.-.6*soilMoist;
            float clover=dry<=.001?1.:smoothstep(.31,.59,colony+.16*(vnoise(wp*3.2)-.5));
            float dens=max(smoothstep(.015,.35,lush)*mix(1.,clover,dry),fringe);
            dens*=1.-.81*shade.r;
            if(woods>0.)dens*=1.-woods*(.15+.42*smoothstep(.32,.63,vnoise(wp*.64+51.)));
            dens*=smoothstep(3.6,5.2,length(wp-uHut))*(1.-smoothstep(.15,.6,info.b));
            float hx=textureLod(uHeightTex,huv+vec2(${(1.5/HN).toFixed(6)},0.),0.).r, hz=textureLod(uHeightTex,huv+vec2(0.,${(1.5/HN).toFixed(6)}),0.).r;
            dens*=(1.-smoothstep(.98,1.7,max(abs(hx-info.r),abs(hz-info.r))))*smoothstep(1.5,2.0,info.r);

            /* a level thins away where it ends; it never changes height */

            if(aRnd.x>dens*1.6){gl_Position=vec4(2.,2.,2.,1.);return;}
            float patchN=textureLod(uNoise,wp*.047+.2,0.).b, fine=textureLod(uNoise,wp*.31,0.).a;
            float H=(.22+aRnd.y*.165+aRnd.x*.08)*(.85+patchN*.3);
            H*=mix(.67,1.,smoothstep(0.,.4,dens))*mix(.49,1.,smoothstep(.05,.8,lush))*mix(1.,.92,dry);
            /* it grows in clumps with low ground between, never as a mown lawn */
            vec2 fieldP=mat2(.81,.586,-.586,.81)*wp+.27*vwarp(wp*.62);float clump=smoothstep(.34,.72,vnoise(fieldP*1.15)*.65+vnoise(fieldP*.37+17.)*.35);
            float tuft=smoothstep(.22,.72,vnoise(fieldP*2.2)*.38+clump*.62);
            H*=.69+.59*tuft;
            H*=1.-woods*.35*(1.-tuft);
            dens*=1.-woods*.62*(1.-tuft);
            /* stands of tall grass, deep enough to crouch in */
            float stand=info.g<=19.?0.:smoothstep(.34,.64,vnoise(wp*.045+91.)+(vnoise(wp*.6)-.5)*.14)*smoothstep(19.,32.,info.g)*(1.-smoothstep(.14,.5,info4.a));
            float open=smoothstep(18.,32.,info.g)*(1.-smoothstep(.12,.54,info4.a));
            float swale=smoothstep(.28,.7,vnoise(wp*.091+31.)+.14*(clump-.5));
            H*=mix(1.,2.18+1.09*swale,open);
            H*=1.+stand*stand*(.48+.88*aRnd.y*aRnd.y);
            // Compress blades under the woven base, preserving roots and coverage.
            vec2 toNest=wp-uRoost;
            H*=mix(.012,1.,smoothstep(1.3,3.5,dot(toNest,toNest)));
            H*=dome*(1.-.18*woods)*(.88+.21*soilMoist)*(1.-.28*shade.r);
            H=min(H,1.43+.38*aRnd.w);
            if(wp.x>1300.){
             float trailDist=100.;
             if(wp.y>1170.&&wp.y<1326.)trailDist=abs(wp.x-(1456.+17.*sin(wp.y*.043)+.16*(wp.y-1300.)));
             if(wp.y> -1350.&&wp.y< -1105.)trailDist=abs(wp.x-2080.-23.*sin((wp.y+1350.)*.032)-(wp.y+1350.)*.23);
             H*=smoothstep(.62,1.88,trailDist);
            }

            bool seedHead=${l<2?'(uGrassBand==1)':'false'} && k3>1.5 && aRnd.w<=.056*open*(.32+.68*swale);
            if(seedHead){
              if(q>.01&&q<.99)q=.849;
              H*=1.36;
            }else if(k3>.5){ H*=.72+.4*fract(aRnd.w*7.+k3*.37); }
            if(coarser || H<.035 || aRnd.x>dens*1.6 || fade<.005){
              gl_Position=vec4(2.,2.,2.,1.);return;
            } else {
              /* blades cross one another every which way */
              float r2=fract(aRnd.x*7.31+aRnd.y*3.17);
              float field=vnoise(wp*.38+9.);
              float ang=aRnd.z+(r2-.5)*2.6+k3*2.2;
              vec2 lean=vec2(cos(ang),sin(ang))*(.24+aRnd.x*.47+aRnd.w*.18)+fan*.82;
              /* long soft waves rolling downwind, gusts over them, and each blade's own shiver */
              float W=length(uWind); vec2 wd=uWind/max(W,1e-4); float soft=max(W,.45);
              float gust=textureLod(uNoise,(wp-wd*(uTime*2.2+uWindT*1.6))*.043,0.).b;
              // A wind front spans many tufts. Fine ripples follow it, anchored in world space.
              float phase=dot(wp,wd)*.39-(uTime*1.38+uWindT*.83)+vnoise(wp*.053)*5.7;
              float wave=.78*sin(phase)+.22*sin(phase*2.13+field*3.);
              float push=soft*(.08+smoothstep(.34,.72,gust)*.5+wave*.24)+sin((uTime*2.6+uWindT*1.6)+aRnd.x*31.+dot(wp,wd)*1.7)*.028*soft;
              vec2 breeze=normalize(wd+vec2(-wd.y,wd.x)*(field-.5)*1.85+vec2(1e-5));
              lean+=breeze*(push+.49*open+.17*clump+.16*field)*(1.-.51*shelter);
              lean*=seedHead?.57:1.+uMoist*.09;
              // Only nearby layers need footprints and interaction sampling.
              ${l>=4?`float tread=0.;`:`
              vec2 away=wp-uPlayer.xz; float pd=length(away);
              float tread=(1.-smoothstep(.25,.9,pd))*step(abs(uPlayer.y-info.r),1.4);
              vec2 trailUV=(wp-uTrailOrigin)/${grassTrails.span.toFixed(1)};
              vec3 trail=textureLod(uTrail,trailUV,0.).rgb*uTracksActive;
              trail*=1.-smoothstep(.45,.50,max(abs(trailUV.x-.5),abs(trailUV.y-.5)));
              vec2 part=trail.xy*2.-trail.z;
              lean+=away/max(pd,.05)*tread*1.10+part*1.25;
              tread=max(tread,.94*trail.z);
              H*=1.-.39*tread;`}
              lean*=1.-stand*.22;
              float bend=clamp(length(lean),0.,1.9);
              vec2 ld=lean/max(length(lean),1e-4);
              float reach=sin(min(bend*.84,1.4)), up=cos(min(bend*.72,1.4));
              vec3 root=vec3(wp.x, info.r-.03, wp.y);
              if(k3>.5){
                vec2 shift=vec2(cos(aRnd.z+k3*2.1),sin(aRnd.z+k3*2.1))*min(.34*uS,.34);
                root.xz+=shift;
                root.y+=dot(shift,vec2(hx,hz)-info.rr)/1.5;
              }
              vec3 p1=vec3(ld.x*.125*H, H*(.67+.10*open), ld.y*.125*H);
              vec3 p2=vec3(ld.x*reach*H, H*max(.13,up*.96-tread*.21), ld.y*reach*H);
              float arch=(aRnd.y-.4)*.32+dry*.15;
              p1.y+=H*arch*.4;
              p2.y-=H*arch*(.48+.52*bend);
              p2.xz+=H*vec2(-ld.y,ld.x)*(aRnd.w-.5)*.22;
              vec3 c=root+p1*2.*q*(1.-q)+p2*q*q;
              vec3 tg=normalize(p1*2.*(1.-2.*q)+p2*2.*q+vec3(0.,1e-4,0.));
              float face=ang+1.5708+(r2-.5)*1.4+q*(aRnd.w-.5)*2.26;
              vec3 sd=vec3(cos(face),0.,sin(face));
              /* never quite edge on */
              vec3 toCam=normalize(cameraPosition-c);
              vec3 flat_=normalize(cross(vec3(0.,1.,0.),toCam)+1e-4);
              // Continuously approach a screen-facing ribbon without flipping at grazing angles.
              float facing=dot(sd,flat_);
              vec3 ribbon=sd+flat_*facing*(1.1+2.4*smoothstep(1.,9.,dist));
              float upright=smoothstep(.02,.28,length(toCam.xz));
              sd=normalize(mix(sd,ribbon,upright));
              float broadening=clamp(dist*.31,1.,29.);
              float wid=(1.+open*.45+stand*.53)*uFill*fade*(.0069+aRnd.x*.0053)*broadening;
              wid=min(wid,fade*H*mix(.25,.49,smoothstep(17.,85.,dist)));
              if(seedHead)wid=fade*.009;
              bladeP=c+sd*side*wid*${l<2?'(uGrassBand==0?(1.-pow(q,2.4)*.96)*(.45+.55*smoothstep(0.,.35,q)):(1.-q*.93))':'(1.-q*.93)'};
              if(seedHead) bladeP=c+sd*side*wid;
              vSide=side;
              vec3 n=normalize(cross(sd,tg));
              if(n.y<0.) n=-n;
              /* rounded across its width, lit a little like the ground it covers */
              objectNormal=normalize(mix(n+sd*side*.62, vec3(0.,1.,0.), .52+smoothstep(3.,18.,eyeD)*.36));
              float hue=vnoise(wp*.045+7.), broad=pasture.r;
              vec3 deep=mix(vec3(.024,.057,.012),vec3(.016,.040,.014),max(soilMoist,shelter));
              float cultivar=smoothstep(.25,.76,hue+(aRnd.y-.5)*.27+(clump-.5)*.18);
              vec3 tip=mix(vec3(.045,.107,.03),vec3(.156,.193,.063),cultivar);
              tip=mix(tip,vec3(.065,.129,.047),max(soilMoist*.67,shelter*.69));
              float straw=smoothstep(.61,.86,vnoise(wp*.135+5.))*(1.-shelter)*(.21+.35*step(.6,r2));
              float cure=clamp(max(max(wilt*.85,dry*.85),straw),0.,1.);
              tip=mix(tip,vec3(.218,.176,.072),cure);
              deep=mix(deep,vec3(.108,.078,.041),cure*.84);
              float bladeLight=.68+.32*clump+.13*clamp(fine,0.,1.);
              float glint=smoothstep(.28,.78,field+.018*wave)*(.56+.44*clump);
              tip*=mix(vec3(.72,.84,.82),vec3(1.17,1.07,.95),glint);
              // When a blade approaches a pixel, integrate some of its sunlit tip into the dark base.
              float subpixel=smoothstep(9.,82.,eyeD);
              vBlade=mix(deep,tip,mix(smoothstep(.03,1.,q),.51,subpixel*.69))*bladeLight*(.79+.35*broad)*(.87+.25*aRnd.w);
              vBlade*=1.-.18*uMoist;vBlade*=.99+.24*aRnd.x;vBlade*=mix(vec3(1.),vec3(1.11,1.035,.81),.55*smoothstep(.62,1.,q));
              // Sunlit ribbons form along gust fronts while the hollows remain dark.
              float roll=smoothstep(-.42,.55,wave*.56+field-.5+clump*.25);
              vBlade*=mix(.87,1.105,roll);vBlade*=vec3(.997,1.008,.955);
              if(seedHead) vBlade*=.85;
              if(seedHead) vBlade=mix(vBlade,vec3(.29,.211,.102),smoothstep(.78,.87,q));
            }
            vQ=mix(q,.54,smoothstep(9.,82.,eyeD)*.79);
          }
        `)
        .replace('#include <begin_vertex>', 'vec3 transformed=bladeP;');
      sh.fragmentShader=`varying vec3 vBlade; varying vec3 vHabitat; varying float vQ; varying float vSide;uniform float uJitter;uniform float uDew; uniform vec3 uSunCol,uSunDir,uGrassSky; uniform float uMoist; uniform float uNight;\n`+sh.fragmentShader
        .replace('#include <color_fragment>', `
         diffuseColor.rgb=vBlade;
           float rib=(1.-smoothstep(.02,.22,abs(vSide)))*(1.-smoothstep(.12,.7,fwidth(vSide)));
           diffuseColor.rgb*=.91+.14*abs(vSide)+.23*rib;
           diffuseColor.rgb*=mix(vec3(.66,.72,.57),vec3(1.09,1.03,.95),smoothstep(.01,.67,vQ));`)
        .replace('#include <lights_fragment_maps>',l>=2?'':'#include <lights_fragment_maps>')
        .replace('#include <normal_fragment_maps>', 'normal=normalize(vNormal);')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.85,roughness,vQ);')
        .replace('#include <aomap_fragment>', `
          {
            float crown=vHabitat.x, contact=vHabitat.y;
            float lift=smoothstep(.03,.88,vQ);
            float access=(.37+.63*lift)*(1.-.56*contact);
            reflectedLight.indirectDiffuse*=access*mix(vec3(1.),vec3(.50,.69,.59),crown);
            reflectedLight.directDiffuse*=mix(.43,.97,lift)*(1.-.48*contact)*(1.-.23*crown);
            reflectedLight.indirectDiffuse+=vBlade*uGrassSky*access*vec3(.34,.37,.29);
            #if NUM_DIR_LIGHTS > 0
              float back=pow(max(0.,dot(-normalize(vViewPosition),directLight.direction)),3.);
              float thin=max(0.,-dot(normal,directLight.direction));
              reflectedLight.directDiffuse+=leafSun*vBlade*vec3(1.,1.08,.58)*(.045+.24*back+.17*thin)*lift*(1.-.5*crown);
            #endif
            ${l>=2?`reflectedLight.indirectSpecular=vec3(0.);
            reflectedLight.directSpecular=vec3(0.);
            reflectedLight.indirectDiffuse+=vBlade*uGrassSky*.12*access;`:`reflectedLight.indirectSpecular*=.042*lift;
            reflectedLight.directSpecular*=(.028+.16*uMoist+.22*uDew)*lift;
            #if NUM_DIR_LIGHTS > 0
             vec3 glintDir=normalize(directLight.direction+normalize(vViewPosition));
             float drop=pow(max(0.,dot(glintDir,normal)),94.)*smoothstep(.63,.98,vQ);
             reflectedLight.directSpecular+=leafSun*.075*drop*uDew;
            #endif
            `}
          }`);
    };
    const detailed=mat.onBeforeCompile;
    mat.onBeforeCompile=sh=>{
      detailed(sh);
      if(!mat.defines.QUICK_FIELD)return;
      // Keep blade motion, contact shade and root colour. Omit per-pixel PBR on subpixel blades.
      sh.fragmentShader=`
        varying vec3 vBlade,vHabitat,vViewPosition,vNormal;
        varying float vQ,vSide;
        uniform vec3 uSunCol,uSunDir,uGrassSky;
        uniform float uNight;
        #include <fog_pars_fragment>
        void main(){
          float lift=smoothstep(.025,.82,vQ);
          float ambient=(.41+.59*lift)*(1.-.52*vHabitat.y);
          vec3 N=normalize(vNormal);
          vec3 L=mat3(viewMatrix)*uSunDir;
          float edge=.90+.12*abs(vSide);
          float facing=max(dot(N,L),0.);
          float glow=max(-dot(normalize(vViewPosition),L),0.);
          vec3 sky=(.22+uGrassSky*.61)*ambient;
          vec3 sun=uSunCol*(.29+.69*facing+.21*glow*glow)*(.51+.49*lift);
          vec3 lighting=(sky+sun)*(1.-.59*vHabitat.x)*(1.-.73*uNight);
          gl_FragColor=vec4(vBlade*edge*lighting*mix(vec3(.68,.76,.58),vec3(1.09,1.04,.96),lift),1.);
          #include <fog_fragment>
        }`;
    };
    mat.customProgramCacheKey=()=>'grass'+(l>>1);
    const mesh=new THREE.Mesh(g,mat);
    farShaded(mesh.material); mesh.frustumCulled=false; mesh.receiveShadow=true; mesh.castShadow=false; mesh.layers.set(1);
    scene.add(mesh);
    return {mesh,g,own,l,cells};
  }
  const levels=[]; for(let l=0;l<LEVELS;l++) levels.push(level(l));
  /* loose leaves lying in the grass under the trees: they lift and rock in the wind, and a few are still coming down */
  const litter=(()=>{
    const pos=[0,0,0, -.55,.1,.32, .55,.1,.32, -.45,.08,.68, .45,.08,.68, 0,0,1], g=new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((v,i)=>i%3===1?1:0),3));
    g.setIndex([0,2,1, 1,2,4, 1,4,3, 3,4,5]);
    const own={uS:{value:.2}, uN:{value:220}};
    const mat=lit(new THREE.MeshStandardMaterial({roughness:.8, metalness:0, side:THREE.DoubleSide}));
    mat.onBeforeCompile=sh=>{
      Object.assign(sh.uniforms, visual,uniforms, own);
      sh.vertexShader=`
        uniform float uS; uniform int uN;
        uint gHash(uint x){ x^=x>>16; x*=0x7feb352du; x^=x>>15; x*=0x846ca68bu; x^=x>>16; return x; }
        float gRnd(uint h){ return float(h>>8)*(1./16777216.); }
        uniform sampler2D uHeightTex,uNoise; uniform vec2 uHOrigin; uniform float uTime,uWindT; uniform vec2 uWind;
        varying vec3 vLeaf; varying vec2 vRib; vec3 leafP; uniform vec2 uGrid; attribute vec2 rootOffset;
        ` + sh.vertexShader
        .replace('#include <beginnormal_vertex>', `
          vec3 objectNormal=vec3(0.,1.,0.);
          {
            ivec2 at=ivec2(floor(cameraPosition.xz/uS+.5)+mat2(uGrid.x,-uGrid.y,uGrid.y,uGrid.x)*rootOffset);
            uint h0=gHash(uint(at.x)*0x9e3779b9u ^ gHash(uint(at.y)+911u));
            float a=gRnd(h0), b=gRnd(gHash(h0+1u)), c=gRnd(gHash(h0+2u)), d=gRnd(gHash(h0+3u)), e=gRnd(gHash(h0+4u));
            vec2 wp=(vec2(at)+vec2(a,b)-.5)*uS;
            vec4 info=textureLod(uHeightTex,(wp-uHOrigin+.5)/${HN.toFixed(1)},0.);
            float dist=length(wp-cameraPosition.xz), fade=1.-smoothstep(14.,21.,dist);
            float keep=smoothstep(.04,.32,info.a)*.68*smoothstep(.3,.75,textureLod(uNoise,wp*.011,0.).r+.12);
            leafP=vec3(0.,-50.,0.); vLeaf=vec3(0.);
            if(c<keep && fade>.01 && info.r>1.6){
              float W=length(uWind); vec2 wd=uWind/max(W,1e-4);
              bool falling=e>.985;
              float size=(.055+d*.045)*fade, ang=a*40.;
              float flut=sin(uTime*2.3+b*40.+dot(wp,wd)*.9)*(.35+W*.5);
              float tilt=(d-.5)*.7+max(flut-.35,0.)*.9, curl=.5+b;
              vec3 root=vec3(wp.x, info.r+.025+e*.046, wp.y);
              if(falling){
                float t=fract(uTime*(.05+d*.03)+b);
                root.y=info.r+.05+(1.-t)*5.5;
                root.xz+=vec2(sin(uTime*1.3+a*30.), cos(uTime*1.1+b*30.))*.35+wd*(1.-t)*1.4;
                ang+=uTime*(1.+d*2.); tilt=sin(uTime*2.7+a*20.)*1.1;
              } else root.y+=max(flut-.45,0.)*.07;
              vec2 f=vec2(cos(ang),sin(ang));
              vec3 ax=vec3(f.x*cos(tilt), sin(tilt), f.y*cos(tilt)), sd=vec3(-f.y,0.,f.x), up=normalize(cross(sd,ax)); if(up.y<0.) up=-up;
              leafP=root+ax*(position.z-.5)*size*1.6+sd*position.x*size*.66+up*position.y*size*curl;
              objectNormal=normalize(up+sd*position.x*.5);
              vec3 col_=mix(vec3(.100,.165,.030), vec3(.230,.275,.060), b);
              col_=mix(col_, vec3(.300,.215,.065), step(.55,d)*.8);
              col_=mix(col_, vec3(.150,.078,.032), step(.8,d));
              vLeaf=col_*(.45+.3*a)*(1.-.25*(1.-position.z)); vRib=vec2(position.x,position.z);
            }
          }`)
        .replace('#include <begin_vertex>', 'vec3 transformed=leafP;');
      sh.fragmentShader='varying vec3 vLeaf; varying vec2 vRib;\n'+sh.fragmentShader
        .replace('#include <color_fragment>', 'diffuseColor.rgb=vLeaf*(1.+.35*(1.-smoothstep(0.,.07,abs(vRib.x)))-.18*step(.5,fract(vRib.y*5.-abs(vRib.x)*4.)));')

        .replace('#include <normal_fragment_maps>', 'normal=normalize(vNormal);')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular*=0.; reflectedLight.directSpecular*=.15;');
    };
    mat.customProgramCacheKey=()=>'litter';
    farShaded(mat);
    const disk={g,cells:new THREE.InstancedBufferAttribute(new Int16Array(96000),2)};
    packDisk(disk,210,.2);
    g.setAttribute('rootOffset',disk.cells);
    const mesh=new THREE.Mesh(g,mat);
    mesh.userData.disk=disk;
    mesh.frustumCulled=false; mesh.receiveShadow=true; mesh.layers.set(1); scene.add(mesh);
    return mesh;
  })();
  let q=1, amount=.75;
  /* quality and the Grass slider set how close together the blades stand */
  const apply=()=>{ const d=Math.max(.02,q*amount), s0=.048*Math.sqrt(.75/d);
    for(const r of levels){ const step=[.068,.134,.258,.494,.90,1.46][r.l]*Math.pow(s0/.048,r.l>=4?.52:.76), n=Math.ceil(REACH[r.l]/step)*2; r.own.uS.value=step; r.own.uN.value=n; packDisk(r,n,step); r.mesh.visible=amount>0&&q>0; } };
  apply();
  return {
    uniforms, frame, rings:levels,
    setQuality(f){ q=f; litter.visible=f>.45&&options.groves; uniforms.uFill.value=Math.pow(1/Math.max(f,.2),.29); apply(); },
    setAmount(a){ amount=clamp(a,0,1); apply(); }
  };
})();
/* ---------- what the sea leaves on a beach ---------- */
{
  const r=rng(73), col=new THREE.Color();
  /* slide a point across the beach until it sits `target` metres inland */
  const settle=(x,z,target)=>{
    for(let k=0;k<4;k++){
      const gx=(coastD(x+1,z)-coastD(x-1,z))/2, gz=(coastD(x,z+1)-coastD(x,z-1))/2, g=gx*gx+gz*gz||1, e=target-coastD(x,z);
      x+=gx*e/g*.8; z+=gz*e/g*.8;
    }
    return [x,z];
  };
  const beach=(near)=>{
    if(near) return [START.x+(r()-.35)*46, START.z+(r()-.5)*18];
    const a=r()*TAU, rad=coastRadius(a)-1-r()*13; return [Math.cos(a)*rad, Math.sin(a)*rad];
  };
  const strand=(near,jitter)=>{ const [x,z]=beach(near); return settle(x,z,5.6+(r()-.5)*(jitter||2)); };
  const on=(x,z)=>{ const d=coastD(x,z); return d>-3 && d<16 && Math.hypot(x-HUT.x,z-HUT.z)>2.5; };
  const flat=(x,z,lift,yaw,tiltX,scale)=>{
    const q=new THREE.Quaternion().setFromUnitVectors(UP,groundNormal(x,z,V3())).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX||0,yaw,0,'YXZ')));
    return new THREE.Matrix4().compose(V3(x,groundH(x,z)+lift,z), q, typeof scale==='number'?V3(scale,scale,scale):scale);
  };

  /* pebbles */
  const pebbleGeo=(seed)=>{
    const g=new THREE.IcosahedronGeometry(1,1), P=g.attributes.position, p=V3(), c=[];
    for(let i=0;i<P.count;i++){ p.fromBufferAttribute(P,i); const k=.75+noise3(p.x*1.7+seed,p.y*1.7,p.z*1.7)*.55; P.setXYZ(i,p.x*k,p.y*k*.55,p.z*k*.85); }
    g.computeVertexNormals(); return g;
  };
  const stone=lit(new THREE.MeshStandardMaterial({roughness:.55}));
  const tones=[0x8d8378,0xb9ab97,0x5c544c,0xd8cdb8,0x9a6f55,0x6f6a66,0xe9e2d4];
  [pebbleGeo(1),pebbleGeo(7)].forEach(geo=>{
    const items=[];
    for(let i=0;i<2300;i++){
      const [x,z]= i<900 ? strand(i<520,2.6) : beach(i<1600);
      if(!on(x,z)) continue;
      const s=.006+Math.pow(r(),3.2)*.052;
      items.push({matrix:flat(x,z,s*.16,r()*TAU,(r()-.5)*.5,s), color:lin(tones[r()*tones.length|0]).multiplyScalar(.8+r()*.4)});
    }
    scatter(geo, stone, items, {layer:1, cast:false, reach:1, cell:20, far:30});
  });

  /* spiral shells */
  const cone=(()=>{
    const g=new THREE.CylinderGeometry(.04,.5,1.5,12,14,true), P=g.attributes.position, p=V3(), c=[];
    for(let i=0;i<P.count;i++){
      p.fromBufferAttribute(P,i); const t=(p.y+.75)/1.5, a=Math.atan2(p.z,p.x), whorl=(t*6+a/TAU)%1;
      const k=(.72+.34*Math.sin(Math.PI*whorl))*(t<.08?.6:1); P.setXYZ(i,p.x*k,p.y,p.z*k);
      col.setRGB(1,1,1).multiplyScalar(.72+.4*Math.sin(Math.PI*whorl)); if(Math.sin(a*7+t*9)>.55) col.multiplyScalar(.72); c.push(col.r,col.g,col.b);
    }
    g.setAttribute('color',new THREE.Float32BufferAttribute(c,3)); g.computeVertexNormals(); g.rotateZ(Math.PI/2); return g;
  })();
  const shellM=lit(new THREE.MeshStandardMaterial({roughness:.34, side:THREE.DoubleSide, vertexColors:true}));
  const cones=[];
  for(let i=0;i<420;i++){ const [x,z]= i<250 ? strand(i<150,3) : beach(true); if(!on(x,z)) continue;
    const s=.018+Math.pow(r(),2)*.05; cones.push({matrix:flat(x,z,s*.3,r()*TAU,0,s), color:lin([0xf6e6d2,0xe6ab90,0xd9c39b,0xc9a0a8,0xffffff][r()*5|0])}); }
  scatter(cone, shellM, cones, {layer:1, cast:false, reach:1, cell:24, far:36});

  /* starfish */
  const star=(()=>{
    const N=50, RINGS=5, pos=[], c=[], idx=[];
    for(let i=0;i<=RINGS;i++) for(let j=0;j<N;j++){
      const t=i/RINGS, a=j/N*TAU, arm=Math.pow(Math.abs(Math.cos(a*2.5)),4), rad=t*(.3+.7*arm);
      const y=Math.pow(1-t,.7)*.17*(.6+.4*arm)+.012;
      pos.push(Math.cos(a)*rad, y+(noise3(Math.cos(a)*rad*11,Math.sin(a)*rad*11,3)-.5)*.05*(1-t), Math.sin(a)*rad);
      const k=.75+.55*noise3(Math.cos(a)*rad*17,Math.sin(a)*rad*17,7); c.push(k,k,k);
    }
    for(let i=0;i<RINGS;i++) for(let j=0;j<N;j++){ const a=i*N+j, b=i*N+(j+1)%N; idx.push(a,b,a+N, b,b+N,a+N); }
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); g.setAttribute('color',new THREE.Float32BufferAttribute(c,3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  })();
  const stars=[];
  const addStar=(x,z)=>{ const s=.045+r()*.05; stars.push({matrix:flat(x,z,.004,r()*TAU,0,s), color:lin([0xc25a24,0xa8432c,0xc97c34,0x8f4a30][r()*4|0])}); };
  [[START.x+2.6,START.z+1.2],[START.x+11,START.z+2.4],[START.x-7,START.z-.4]].forEach(p=>addStar(...p));
  for(let i=0;i<80;i++){ const [x,z]=beach(i<16); const [sx,sz]=settle(x,z,-2+r()*8); addStar(sx,sz); }
  scatter(star, lit(new THREE.MeshStandardMaterial({roughness:.6, vertexColors:true, side:THREE.DoubleSide})), stars, {layer:1, cast:false, reach:1, cell:30, far:55});

  /* strands of weed along the tide line */
  const weed=(()=>{
    const G=new Geo(), W=new THREE.Color(1,1,1);
    for(let b=0;b<5;b++){
      let x=(r()-.5)*.3, z=(r()-.5)*.3, a=r()*TAU, row=null;
      for(let s=0;s<=10;s++){
        const w=.022*Math.sin(Math.PI*(s+.6)/11.4), n=V3((r()-.5)*.6,1,(r()-.5)*.6).normalize(), y=.006+r()*.012;
        const p=G.v(V3(x-Math.sin(a)*w,y,z+Math.cos(a)*w),n,0,0,W,0), q=G.v(V3(x+Math.sin(a)*w,y+.004,z-Math.cos(a)*w),n,0,0,W,0);
        if(row) G.quad(row[0],p,q,row[1]); row=[p,q];
        a+=(r()-.5)*1.1; x+=Math.cos(a)*.055; z+=Math.sin(a)*.055;
      }
    }
    return G.build();
  })();
  const weeds=[];
  for(let i=0;i<300;i++){ const [x,z]=strand(i<90,1.8); if(!on(x,z)) continue;
    weeds.push({matrix:flat(x,z,0,r()*TAU,0,.3+r()*.45), color:lin([0x6b6a2a,0x8a6a2a,0x56602a,0x9a8440][r()*4|0])}); }
  scatter(weed, lit(new THREE.MeshStandardMaterial({roughness:.4, side:THREE.DoubleSide})), weeds, {layer:1, cast:false, reach:1, cell:30, far:45});

  /* driftwood */
  const drift=(seed)=>{
    const G=new Geo(), W=new THREE.Color(1,1,1), q=rng(seed);
    let p=V3(-.9,.06,0), dir=V3(1,0,(q()-.5)*.6).normalize();
    for(let i=0;i<5;i++){
      const n=p.clone().addScaledVector(dir,.36); n.y=.06+(q()-.5)*.05;
      limb(G,p,n,.085-i*.01,.075-i*.01,9,W,0,2);
      if(q()<.5) limb(G,n,n.clone().add(V3((q()-.5)*.35,q()*.22,(q()-.5)*.5)),.04,.012,6,W,0,1);
      p=n; dir.add(V3((q()-.5)*.55,0,(q()-.5)*.55)).normalize();
    }
    return G.build();
  };
  const logM=lit(new THREE.MeshStandardMaterial({map:barkTex, roughness:.85}));
  [drift(5),drift(9)].forEach((geo,v)=>{
    const items=[];
    for(let i=0;i<22;i++){ const [x,z]=strand(i<5,2.5); if(!on(x,z)||!clear(x,z,0)) continue;
      const s=.45+r()*.8, yaw=r()*TAU; items.push({matrix:flat(x,z,-.01,yaw,0,s), color:lin([0xd9cdbb,0xb7a58e,0xeadfcc][r()*3|0]).multiplyScalar(1.3)});
      aoSpots.push({x,z,r:s*1.15,rz:s*.3,yaw,a:.75,core:.6}); }
    scatter(geo, logM, items, {reach:2, far:90});
  });

  /* fallen coconuts and palm leaves */
  const nutM=lit(new THREE.MeshStandardMaterial({color:lin(0x5a3d1e), roughness:.85, map:barkTex}));
  const nuts=[], leaves=[];
  for(const p of palmSpots){
    if(r()<.55){ const a=r()*TAU, d=.5+r()*1.6, x=p.x+Math.cos(a)*d, z=p.z+Math.sin(a)*d;
      for(let k=0;k<1+(r()*2|0);k++){ const nx=x+r()*.35, nz=z+r()*.35; nuts.push({matrix:flat(nx,nz,.09,r()*TAU,r()*.6,V3(.12,.11,.15))}); aoSpots.push({x:nx,z:nz,r:.24,a:.8}); } }
    if(r()<.4){ const a=r()*TAU, x=p.x+Math.cos(a)*1.2, z=p.z+Math.sin(a)*1.2;
      leaves.push({matrix:flat(x,z,.02,r()*TAU,0,V3(.45+r()*.25,.14,.45+r()*.25)), color:new THREE.Color(.55,.42,.3)}); }
  }
  scatter(new THREE.SphereGeometry(1,10,8), nutM, nuts, {reach:2, far:60});
  scatter(frondGeo(21,true,28,2), lit(new THREE.MeshStandardMaterial({vertexColors:true, roughness:.9, side:THREE.DoubleSide})), leaves, {reach:4, cast:false, far:60});
}
const town=new THREE.Group();scene.add(town);
const markModern=()=>({roots:scene.children.length,rocks:colliders.length,shade:aoSpots.length});
function gatherModern(mark){
  for(const node of scene.children.slice(mark.roots))town.add(node);
  for(const c of colliders.slice(mark.rocks))c.built=true;
  for(const c of aoSpots.slice(mark.shade))c.built=true;
}
const waterfront=markModern();
/* ---------- pier, hut and beach things ---------- */
const std = (hex, o={})=> lit(new THREE.MeshStandardMaterial(Object.assign({color:lin(hex), roughness:.8}, o)));
function mesh(geo, mat, x,y,z, parent){
  const m=new THREE.Mesh(geo,mat); m.position.set(x||0,y||0,z||0); m.castShadow=true; m.receiveShadow=true;
  (parent||scene).add(m); return m;
}
const woodTex = canvasTex(256,256,(c,w,h)=>{
  const r=rng(8); c.fillStyle='#96714a'; c.fillRect(0,0,w,h);
  for(let i=0;i<900;i++){ const y=r()*h, x=r()*w, v=r(); c.strokeStyle=v<.5?`rgba(60,38,20,${.15+r()*.35})`:`rgba(215,180,130,${.1+r()*.25})`;
    c.lineWidth=.7+r()*2; c.beginPath(); c.moveTo(x,y); c.bezierCurveTo(x+30,y+r()*4-2,x+60,y+r()*4-2,x+40+r()*80,y); c.stroke(); }
  for(let i=0;i<7;i++){ c.fillStyle='rgba(45,28,14,.7)'; c.beginPath(); c.ellipse(r()*w,r()*h,3+r()*5,2+r()*3,0,0,TAU); c.fill(); }
});
const wood = std(0xffffff,{map:woodTex, roughness:.85});
const darkWood = std(0x9a8068,{map:barkTex, roughness:.95});

{ /* pier */
  const r=rng(3), n=Math.floor((PIER.z1-PIER.z0)/0.36);
  const planks=new THREE.InstancedMesh(new THREE.BoxGeometry(PIER.w,0.09,0.32), wood, n);
  const c=new THREE.Color();
  for(let i=0;i<n;i++){
    planks.setMatrixAt(i, M4(V3(PIER.x+(r()-.5)*.08, PIER.y-.045+(r()-.5)*.015, PIER.z0+i*.36), new THREE.Euler(0,(r()-.5)*.03,(r()-.5)*.01)));
    planks.setColorAt(i, c.setScalar(.7+r()*.5));
  }
  planks.castShadow=planks.receiveShadow=true; planks.frustumCulled=false; scene.add(planks);
  for(let z=PIER.z0+.4; z<=PIER.z1; z+=3.2) for(const s of [-1,1]){
    const x=PIER.x+s*(PIER.w/2+.02), g=groundH(x,z), top=PIER.y+(((z-PIER.z0)/3.2|0)%2?.55:.08);
    mesh(new THREE.CylinderGeometry(.11,.13,top-g+.5,10), darkWood, x,(top+g-.5)/2,z);
    colliders.push({x,z,r:.13, top});
    if(g>-.3) aoSpots.push({x,z,r:.34,a:.7});
  }
  for(const s of [-1,1]) mesh(new THREE.BoxGeometry(.1,.16,PIER.z1-PIER.z0), darkWood, PIER.x+s*(PIER.w/2-.18), PIER.y-.17, (PIER.z0+PIER.z1)/2);
}
{ /* thatched hut */
  const thatch=canvasTex(512,256,(c,w,h)=>{
    const r=rng(44);
    for(let i=0;i<2600;i++){ const x=r()*w, y=r()*h*.86-20, l=30+r()*70, v=r();
      c.strokeStyle=`hsl(${34+v*12},${42+r()*20}%,${24+r()*38}%)`; c.lineWidth=1.4+r()*2.6;
      c.beginPath(); c.moveTo(x,y); c.lineTo(x+r()*14-7,Math.min(h,y+l)); c.stroke(); }
  });
  thatch.wrapT=THREE.ClampToEdgeWrapping; thatch.repeat.set(3,1);
  const tm=std(0xffffff,{map:thatch, alphaTest:.5, side:THREE.DoubleSide, roughness:1});
  const gy=groundH(HUT.x,HUT.z), g=new THREE.Group(); g.position.set(HUT.x,gy,HUT.z); scene.add(g);
  for(const [x,z] of [[-2,-1.7],[2,-1.7],[-2,1.7],[2,1.7]]){
    mesh(new THREE.CylinderGeometry(.11,.14,3.3,9), darkWood, x,1.5,z,g); colliders.push({x:HUT.x+x,z:HUT.z+z,r:.18});
  }
  [[3.5,1.1,2.95],[2.55,1.05,3.55],[1.55,1.0,4.1]].forEach(([rad,h,y],i)=>{
    mesh(new THREE.CylinderGeometry(i===2?.06:rad*.45, rad, h, 28,1,true), tm, 0,y,0,g).rotation.y=i*.7;
  });
  for(const z of [-1.7,1.7]) mesh(new THREE.BoxGeometry(4.3,.12,.12), wood, 0,2.55,z,g);
  for(const x of [-2,2]) mesh(new THREE.BoxGeometry(.12,.12,3.6), wood, x,2.55,0,g);
  mesh(new THREE.BoxGeometry(2.4,.09,.7), wood, 0,1.02,-1.45,g);
  aoSpots.push({x:HUT.x,z:HUT.z,r:3.6,a:.5,core:.6}, {x:HUT.x,z:HUT.z-1.45,r:1.5,rz:.6,a:.55});
  for(const x of [-1,1]) mesh(new THREE.BoxGeometry(.1,1.0,.1), darkWood, x,.5,-1.45,g);
  [0xff7452,0x3fe0cf,0xffcf4d].forEach((c,i)=> mesh(new THREE.CylinderGeometry(.07,.055,.2,10), std(c,{roughness:.3}), -.6+i*.5,1.17,-1.45,g));
}
{ /* loungers and umbrella */
  const cloth=std(0xf2ede2,{roughness:.95});
  const stripe=canvasTex(256,32,(c,w,h)=>{ for(let i=0;i<12;i++){ c.fillStyle=i%2?'#f6f1e4':'#e8553a'; c.fillRect(i*w/12,0,w/12+1,h); } });
  const cx=START.x+4.2, cz=START.z-3.4;
  for(const k of [0,1]){
    const x=cx+k*2.3, z=cz+k*.3, g=new THREE.Group(); g.position.set(x,groundH(x,z),z); g.rotation.y=-.15+k*.1; scene.add(g);
    mesh(new THREE.BoxGeometry(.72,.07,1.45), wood, 0,.34,.2,g);
    mesh(new THREE.BoxGeometry(.66,.09,1.35), cloth, 0,.41,.22,g);
    const back=mesh(new THREE.BoxGeometry(.66,.09,.75), cloth, 0,.62,-.72,g); back.rotation.x=.62;
    for(const lx of [-.3,.3]) for(const lz of [-.6,.8]) mesh(new THREE.BoxGeometry(.07,.36,.07), darkWood, lx,.17,lz,g);
    colliders.push({x,z,r:.6, top:groundH(x,z)+.5});
    aoSpots.push({x,z,r:.62,rz:1.25,a:.8,yaw:g.rotation.y,core:.55});
  }
  const ux=cx+1.15, uz=cz-.3, uy=groundH(ux,uz);
  aoSpots.push({x:ux,z:uz,r:1.9,a:.28}, {x:ux,z:uz,r:.22,a:.8});
  mesh(new THREE.CylinderGeometry(.035,.035,2.4,8), std(0xdddddd,{metalness:.6,roughness:.35}), ux,uy+1.15,uz);
  mesh(new THREE.ConeGeometry(1.55,.55,24,1,true), std(0xffffff,{map:stripe, side:THREE.DoubleSide, roughness:.7}), ux,uy+2.28,uz);
}
{ /* surfboards in the sand */
  [[START.x-3.6,START.z-3.2,0x1fb8b0,.12],[START.x-4.5,START.z-3.5,0xffc23d,-.1]].forEach(([x,z,col,tilt],i)=>{
    const y=groundH(x,z), g=new THREE.Group(); g.position.set(x,y+.85,z); g.rotation.set(-.08,.4+i*.3,tilt); scene.add(g);
    mesh(new THREE.SphereGeometry(1,24,32), std(col,{roughness:.22}), 0,0,0,g).scale.set(.29,1.12,.045);
    mesh(new THREE.BoxGeometry(.045,2.1,.098), std(0xfaf6ea,{roughness:.3}), 0,0,0,g);
    colliders.push({x,z,r:.3});
    aoSpots.push({x,z,r:.5,a:.75});
  });
}

/* glow sprite */
const glowTex = canvasTex(128,128,(c)=>{
  const g=c.createRadialGradient(64,64,0,64,64,64); g.addColorStop(0,'rgba(255,255,255,1)'); g.addColorStop(.25,'rgba(255,255,255,.45)'); g.addColorStop(1,'rgba(255,255,255,0)');
  c.fillStyle=g; c.fillRect(0,0,128,128);
},{repeat:false});
function glow(color, size, intensity){
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex, color:lin(color).multiplyScalar(intensity||1), blending:THREE.AdditiveBlending, depthWrite:false, transparent:true, fog:false}));
  s.scale.setScalar(size); s.layers.set(1); return s;
}

/* campfire */
const fire = (()=>{
  const x=START.x+9, z=START.z-1-3.2, y=groundH(x,z);
  for(let i=0;i<6;i++){ const a=i/6*TAU; const l=mesh(new THREE.CylinderGeometry(.06,.08,.8,7), darkWood, x+Math.cos(a)*.17,y+.18,z+Math.sin(a)*.17); l.lookAt(x,y+1.2,z); l.rotateX(Math.PI/2); }
  for(let i=0;i<10;i++){ const a=i/10*TAU; const st=mesh(rockSm[i%3], rockMat, x+Math.cos(a)*.55,y+.035,z+Math.sin(a)*.55); st.rotation.set(0,a*2.3,0); st.scale.set(.15+(i%3)*.018,.1,.13+(i%2)*.02); }
  const flames=[0,1,2,3].map(i=>{ const s=glow(i<2?0xff6a14:0xffb640, .8, 2.2); scene.add(s); return s; });
  const light=new THREE.PointLight(lin(0xffa45a), 0, 14, 2); light.position.set(x,y+.8,z); scene.add(light);
  colliders.push({x,z,r:.6, top:y+.5});
  aoSpots.push({x,z,r:.95,a:.65,core:.55});
  return { update(t){
    const n=U.uNight.value;
    flames.forEach((f,i)=>{ const k=(t*1.7+i*.29)%1; f.position.set(x+Math.sin(t*9+i*2)*.07, y+.25+k*(.35+i*.1), z+Math.cos(t*7+i*3)*.07); f.scale.setScalar((.75-k*.5)*(n?1.25:.62)); });
    light.intensity=(n?1.5:.2)*(1+Math.sin(t*13)*.1+Math.sin(t*23.7)*.08);
  }};
})();

/* ---------- jet ski ---------- */
function loft(stations, colorAt){
  const G=new Geo(), rows=[];
  stations.forEach((s,i)=>{
    const [z,w,keel,chine,gun,deck]=s;
    const pts=[[0,keel],[w*.78,chine],[w,gun],[w*.9,gun+.06],[w*.55,deck],[0,deck+.035]];
    const loop=pts.concat(pts.slice(1,-1).reverse().map(p=>[-p[0],p[1]]));
    rows.push(loop.map((p,k)=>{
      const idx=k<6?k:10-k;
      return G.v(V3(p[0],p[1],z), V3(p[0],p[1]-.25,0).normalize(), 0,0, colorAt(idx,i), 0);
    }));
  });
  const n=10;
  for(let i=0;i<rows.length-1;i++) for(let k=0;k<n;k++) G.quad(rows[i][k], rows[i][(k+1)%n], rows[i+1][(k+1)%n], rows[i+1][k]);
  for(let k=1;k<n-1;k++){ G.tri(rows[0][0],rows[0][k+1],rows[0][k]); const e=rows[rows.length-1]; G.tri(e[0],e[k],e[k+1]); }
  const g=G.build().toNonIndexed(); g.computeVertexNormals(); return g;
}
const ski = new THREE.Group(), skiBody = new THREE.Group(), rider = new THREE.Group(), skiBars = new THREE.Group();
ski.add(skiBody); scene.add(ski);
{
  const white=lin(0xf4f6f5), red=lin(0xff5a36), navy=lin(0x10303c);
  const hull=loft([
    [1.45,.52,-.12,-.03,.2,.3],[1.05,.6,-.2,-.07,.23,.33],[.3,.62,-.23,-.08,.25,.34],[-.4,.6,-.22,-.07,.28,.36],
    [-1.0,.48,-.18,-.02,.32,.4],[-1.45,.27,-.06,.08,.34,.43],[-1.72,.02,.18,.22,.35,.4]
  ], (k,i)=> k<=1?navy : k===2?white : k===3?red : white);
  const hm=lit(new THREE.MeshStandardMaterial({vertexColors:true, roughness:.18, metalness:.15, side:THREE.DoubleSide}));
  mesh(hull,hm,0,0,0,skiBody);
  const black=std(0x16191b,{roughness:.55}), redM=std(0xff5a36,{roughness:.2, metalness:.2}), chrome=std(0xbfc6c8,{metalness:.9,roughness:.25});
  const seat=mesh(new THREE.CapsuleGeometry(.17,.85,6,14), black, 0,.47,.42,skiBody); seat.rotation.x=Math.PI/2; seat.scale.set(1,1,.82);
  const cowl=mesh(new THREE.SphereGeometry(1,24,16), redM, 0,.36,-.72,skiBody); cowl.scale.set(.36,.26,.72);
  for(const s of [-1,1]) mesh(new THREE.BoxGeometry(.2,.05,1.55), black, s*.38,.34,.42,skiBody);
  skiBars.position.set(0,.66,-.42); skiBody.add(skiBars);
  const column=mesh(new THREE.CylinderGeometry(.07,.1,.34,10), black, 0,-.04,-.04,skiBars); column.rotation.x=.45;
  const bar=mesh(new THREE.CylinderGeometry(.022,.022,.72,10), chrome, 0,.14,.04,skiBars); bar.rotation.z=Math.PI/2;
  for(const s of [-1,1]){ const grip=mesh(new THREE.CylinderGeometry(.033,.033,.17,10), black, s*.31,.14,.04,skiBars); grip.rotation.z=Math.PI/2; }
  mesh(new THREE.BoxGeometry(.2,.06,.14), black, 0,.15,-.02,skiBars);

  /* rider */
  const skin=std(0xb57a55,{roughness:.65}), vest=std(0xffb21f,{roughness:.6}), shorts=std(0x163a55,{roughness:.8}), hair=std(0x241710,{roughness:.9});
  const part=(a,b,r,mat)=>{ const d=b.clone().sub(a), l=d.length(); const m=mesh(new THREE.CapsuleGeometry(r,l,5,12), mat,0,0,0,rider);
    m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(UP,d.normalize()); return m; };
  const hip=V3(0,.72,.38), chest=V3(0,1.16,.16), neck=V3(0,1.3,.1);
  part(hip,chest,.165,vest).scale.set(1.15,1,.85);
  part(V3(0,.7,.4),V3(0,.82,.34),.17,shorts);
  part(chest,neck,.06,skin);
  mesh(new THREE.SphereGeometry(.13,18,14), skin, 0,1.45,.07,rider);
  mesh(new THREE.SphereGeometry(.14,18,14,0,TAU,0,1.75), hair, 0,1.47,.09,rider).rotation.x=.45;
  for(const s of [-1,1]){
    const knee=V3(s*.31,.62,-.04), foot=V3(s*.37,.38,.2);
    part(V3(s*.12,.72,.38),knee,.09,shorts); part(knee,foot,.065,skin); part(foot,foot.clone().add(V3(0,0,-.17)),.055,skin);
    const sh=V3(s*.23,1.19,.13), elbow=V3(s*.36,.98,-.1), hand=V3(s*.3,.81,-.37);
    part(sh,elbow,.062,skin); part(elbow,hand,.048,skin);
  }
  rider.visible=false; skiBody.add(rider);
}

// Reef anchors used by the coral and schooling fish.
const reefs=[[1.95,26],[1.02,24],[.42,34]].map(([a,d])=>{const r=coastRadius(a)+d;return {x:Math.cos(a)*r,z:Math.sin(a)*r}});
const buoys = [];
{
  const red=std(0xe63a24,{roughness:.35}), white=std(0xf5f5f0,{roughness:.35});
  [[-62,232],[-105,150],[70,190],[20,135]].forEach(([x,z],i)=>{
    const g=new THREE.Group(); scene.add(g);
    mesh(new THREE.CylinderGeometry(.42,.55,.6,18), red, 0,.15,0,g); mesh(new THREE.CylinderGeometry(.33,.42,.3,18), white, 0,.6,0,g);
    mesh(new THREE.ConeGeometry(.33,.55,18), red, 0,1.02,0,g);
    if(i===0) g.scale.setScalar(.8);
    buoys.push({g,x,z});
  });
}

gatherModern(waterfront);
/* ---------- reef life ---------- */
function underwaterPatch(mat, key, vtx, frag){
  mat.onBeforeCompile = sh=>{
    sh.uniforms.uNoise=U.uNoise; sh.uniforms.uTime=U.uTime; sh.uniforms.uCaustic=U.uCaustic;
    sh.vertexShader='varying vec3 vUW; varying vec3 vLocal; uniform float uTime;\n'+sh.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vLocal=position;\n'+(vtx||''))
      .replace('#include <project_vertex>',`#include <project_vertex>
        vec4 uw=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          uw=instanceMatrix*uw;
        #endif
        vUW=(modelMatrix*uw).xyz;`);
    sh.fragmentShader='varying vec3 vUW; varying vec3 vLocal; uniform float uTime; uniform sampler2D uNoise;\n'+CAUSTIC_GLSL+sh.fragmentShader
      .replace('#include <map_fragment>','#include <map_fragment>\n'+(frag||''))
      .replace('#include <aomap_fragment>','if(vUW.y<0.) reflectedLight.directDiffuse*=caustic(vUW.xz,-vUW.y);');
  };
  mat.customProgramCacheKey=()=>key;
  return mat;
}
const reefSpots = [];
{
  const r=rng(141), W=new THREE.Color(1,1,1);
  /* staghorn coral in two weights: rounded up close, light further off */
  const branchGeo=(sides,tip)=>{ const G=new Geo(), r=rng(77);
    const grow=(a,dir,len,rad,depth)=>{ const b=a.clone().addScaledVector(dir,len); limb(G,a.clone().addScaledVector(dir,-rad*.6),b,rad,rad*.74,sides,W,0);
      if(depth>0){ const n=2+(r()<.45?1:0); for(let i=0;i<n;i++){ const d=dir.clone().add(V3((r()-.5)*1.6,r()*.5,(r()-.5)*1.6)).normalize(); grow(b,d,len*(.7+r()*.2),rad*.73,depth-1); } }
      else G.add(tip(rad*.76), M4(b), W, 0); };
    for(let i=0;i<4;i++) grow(V3((r()-.5)*.25,0,(r()-.5)*.25), V3((r()-.5),1,(r()-.5)).normalize(), .26, .06, 3);
    return G.build(); };
  const branch=branchGeo(8, rad=>new THREE.SphereGeometry(rad,7,5)), branchFar=branchGeo(4, rad=>new THREE.OctahedronGeometry(rad,0));
  const brain=(()=>{ const g=new THREE.SphereGeometry(.55,22,16), P=g.attributes.position, p=V3();
    for(let i=0;i<P.count;i++){ p.fromBufferAttribute(P,i); const n=noise3(p.x*6,p.y*6,p.z*6), k=1-Math.pow(1-Math.abs(n*2-1),3)*.11; p.multiplyScalar(k); P.setXYZ(i,p.x,p.y*.75+.1,p.z); }
    g.computeVertexNormals(); return g; })();
  /* table coral: a lobed, knobbly plate with a thin rim */
  const table=(()=>{ const G=new Geo(); limb(G,V3(0,0,0),V3(0,.45,0),.16,.1,10,W,0);
    const lobe=a=>1+.14*Math.sin(a*5)+.07*Math.sin(a*11+2)+.04*Math.sin(a*23);
    const plate=(top)=>{ const g=new THREE.RingGeometry(.001,.82,48,7).rotateX(top?-Math.PI/2:Math.PI/2), P=g.attributes.position, p=V3();
      for(let i=0;i<P.count;i++){ p.fromBufferAttribute(P,i); const a=Math.atan2(p.z,p.x), t=Math.hypot(p.x,p.z)/.82, k=lobe(a);
        const y=.05*Math.sin(a*7)*t*t + .09*t*t + (top ? .03+(noise3(p.x*9,1.7,p.z*9)-.5)*.11*(1-t*t*t) : -.02-.11*(1-t)*(1-t));
        P.setXYZ(i,p.x*k,y+(top?-.012:.012)*Math.pow(t,6),p.z*k); }
      g.computeVertexNormals(); return g; };
    G.add(plate(true), M4(V3(0,.48,0)), W, 0); G.add(plate(false), M4(V3(0,.48,0)), W, 0); return G.build(); })();
  const fan=(()=>{ const G=new Geo();
    const grow=(a,ang,len,rad,d)=>{ const b=a.clone().add(V3(Math.sin(ang)*len,Math.cos(ang)*len,(r()-.5)*.05)); limb(G,a,b,rad,rad*.7,4,W,0);
      if(d>0){ grow(b,ang-.28-r()*.3,len*.82,rad*.72,d-1); grow(b,ang+.28+r()*.3,len*.82,rad*.72,d-1); if(r()<.4) grow(b,ang,len*.7,rad*.6,d-1); } };
    grow(V3(0,0,0),0,.26,.04,5); return G.build(); })();
  const tubes=(()=>{ const G=new Geo(); for(let i=0;i<9;i++){ const x=(r()-.5)*.5, z=(r()-.5)*.5, h=.25+r()*.6, b=V3(x+(r()-.5)*.15,h,z+(r()-.5)*.15);
      limb(G,V3(x,0,z),b,.06,.09,6,W,0); G.add(new THREE.TorusGeometry(.085,.022,4,8), M4(b,new THREE.Euler(Math.PI/2,0,0)), W,0); } return G.build(); })();
  const kinds=[branch,brain,table,fan,tubes], items=kinds.map(()=>[]);
  const hues=[0xff5b7f,0xff8a2b,0xb04dd6,0xffd23a,0x2fbfa8,0xe8334f,0xf2a9c4,0x5a8ae0,0x9bd14a];
  const groups=[];
  reefs.forEach(c=>groups.push([c.x,c.z,42,8]));
  for(let i=0;i<14;i++) groups.push([PIER.x-28+r()*56, PIER.z1-12+r()*22, 16, 5]);
  for(let i=0;i<70;i++){ const a=r()*TAU, rad=coastRadius(a)+16+r()*30; groups.push([Math.cos(a)*rad, Math.sin(a)*rad, 10+r()*8, 4+r()*4]); }
  for(const [cx,cz,n,spread] of groups) for(let i=0;i<n;i++){
    const x=cx+(r()-.5)*spread*2, z=cz+(r()-.5)*spread*2, depth=-groundH(x,z);
    if(depth<1.3||depth>9) continue;
    const k=r()*5|0, s=Math.min(.5+r()*.9, depth*.55);
    items[k].push({matrix:M4(V3(x,-depth-.06,z), new THREE.Euler(0,r()*TAU,0), s), color:lin(hues[(k*2+(r()*4|0))%hues.length]).lerp(lin(0x8a6a48),.42).multiplyScalar(.8+r()*.3)});
    if(r()<.012) reefSpots.push([x,z]);
  }
  const cm=underwaterPatch(lit(new THREE.MeshStandardMaterial({roughness:.7, side:THREE.DoubleSide, emissive:0x000000})), 'coral', '',
    'diffuseColor.rgb*=.75+.55*texture(uNoise,vLocal.xz*1.7+vLocal.y).b;');
  kinds.forEach((g,i)=>i?scatter(g, cm, items[i], {reach:2, cast:false, layer:1, cell:45, far:110}):scatterLOD(g, branchFar, cm, items[i], {reach:2, cast:false, layer:1, cell:20, far:110, at:14}));

  /* sea grass */
  const G=new Geo();
  for(let b=0;b<9;b++){
    const x=(r()-.5)*.5, z=(r()-.5)*.5, h=.35+r()*.55; let row=null;
    for(let s=0;s<=4;s++){ const q=s/4, p=V3(x+Math.sin(q*2+b)*.05,h*q,z), w=.025*(1-q*.8), c=lin(0x2e4a12).lerp(lin(0x7a9a2c),q);
      const a=G.v(p.clone().add(V3(w,0,0)),V3(0,.6,.8),0,0,c,q), e=G.v(p.clone().add(V3(-w,0,0)),V3(0,.6,.8),0,0,c,q);
      if(row) G.quad(row[0],row[1],e,a); row=[a,e]; }
  }
  const weeds=[]; let tries=0;
  while(weeds.length<1500 && tries++<40000){
    const x=(r()-.5)*330, z=(r()-.5)*330, d=coastD(x,z), depth=-groundH(x,z);
    if(d>-6||d<-55||depth>9||fbm(x*.07,z*.07,3)<.55) continue;
    weeds.push({matrix:M4(V3(x,-depth-.04,z), new THREE.Euler(0,r()*TAU,0), Math.min(.7+r()*.9,depth*.7))});
  }
  scatter(G.build(), foliage('leaf',{side:THREE.DoubleSide},{trans:.3}), weeds, {cast:false, layer:1, reach:2, cell:45, far:70});
}

const fish = (()=>{
  const r=rng(202), G=new Geo(), W=new THREE.Color(1,1,1);
  const body=new THREE.SphereGeometry(.5,12,9), P=body.attributes.position, p=V3();
  for(let i=0;i<P.count;i++){ p.fromBufferAttribute(P,i); const t=p.x+.5; P.setXYZ(i,p.x*.62, p.y*.34*(.35+.65*Math.sin(Math.PI*clamp(t*.9+.05,0,1))), p.z*.15); }
  body.computeVertexNormals(); G.add(body,M4(),W,0);
  const tri=(a,b,c)=>{ const n=V3(0,0,1); const i=[a,b,c].map(v=>G.v(V3(...v),n,0,0,W,0)); G.tri(...i); };
  tri([-.27,0,0],[-.46,.15,0],[-.46,-.15,0]); tri([.08,.14,0],[-.14,.25,0],[-.14,.1,0]); tri([0,-.12,0],[-.14,-.2,0],[-.12,-.08,0]);
  G.add(new THREE.SphereGeometry(.022,8,6), M4(V3(.21,.035,.062)), new THREE.Color(.02,.02,.02),0);
  G.add(new THREE.SphereGeometry(.022,8,6), M4(V3(.21,.035,-.062)), new THREE.Color(.02,.02,.02),0);
  const mat=underwaterPatch(lit(new THREE.MeshStandardMaterial({roughness:.35, metalness:.25, side:THREE.DoubleSide, vertexColors:true})), 'fish',
    `#ifdef USE_INSTANCING
       transformed.z+=sin(uTime*11.+transformed.x*7.+instanceMatrix[3].x*3.+instanceMatrix[3].z)*.09*clamp(.25-transformed.x,0.,1.);
     #endif`,
    'diffuseColor.rgb*=mix(1.,.18,smoothstep(.3,.6,sin(vLocal.x*26.))*step(-.25,vLocal.x)*step(vLocal.x,.15)); diffuseColor.rgb*=.8+.5*smoothstep(.1,-.1,vLocal.y);');
  const schools=[], N=300, mesh_=new THREE.InstancedMesh(G.build(), mat, N);
  const centres=reefs.map(c=>[c.x,c.z]).concat([[PIER.x+4,PIER.z1-2],[PIER.x-9,PIER.z1+6]], reefSpots.slice(0,9));
  const cols=[0xffd21f,0x1fa8ff,0xff6a1a,0xdfe8ef,0x39e0b0,0xff3f6e];
  centres.forEach(([x,z],i)=>schools.push({x,z,rad:2+r()*4,spd:(.25+r()*.3)*(r()<.5?-1:1),ph:r()*TAU,col:lin(cols[i%cols.length]),size:.28+r()*.3}));
  const members=[];
  for(let i=0;i<N;i++){ const s=schools[i%schools.length]; members.push({s,a:(r()-.5)*1.7,rr:(r()-.5)*1.8,dy:(r()-.5)*.9,w:r()*TAU,sc:s.size*(.75+r()*.5)}); mesh_.setColorAt(i,s.col); }
  mesh_.frustumCulled=false; mesh_.layers.set(1); scene.add(mesh_);
  const m=new THREE.Matrix4(), q=new THREE.Quaternion(), pos=V3(), sc=V3(), ahead=V3();
  const clip=new THREE.Frustum(),vpFish=new THREE.Matrix4();
  // Schools are analytic in time. Offscreen members resume at their exact phase.
  for(const s of schools){
    s.box=new THREE.Box3(V3(s.x-12,-32,s.z-12),V3(s.x+12,2,s.z+12));
  }
  mesh_.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh_.instanceColor.setUsage(THREE.DynamicDrawUsage);
  function at(f,tt,out){
    const s=f.s,a=s.ph+tt*s.spd+f.a*.6,rr=s.rad+f.rr+Math.sin(tt*.7+f.w)*.5;
    out.set(s.x+Math.cos(a)*rr,0,s.z+Math.sin(a)*rr*.75+Math.sin(a*2)*.8);
  }
  return {update(t){
    camera.updateMatrixWorld();
    clip.setFromProjectionMatrix(vpFish.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const s of schools)s.inView=options.mirror||clip.intersectsBox(s.box);
    let count=0;
    for(const f of members){
      if(!f.s.inView)continue;
      at(f,t,pos);at(f,t+.1,ahead);
      if(options.wildlife){
        const dx=pos.x-camera.position.x,dz=pos.z-camera.position.z;
        const d=Math.hypot(dx,dz),f=2.2*(1-smooth(.2,5,d))*smooth(-3,0,-camera.position.y);
        if(f>.001){pos.x+=dx*f/Math.max(.12,d);pos.z+=dz*f/Math.max(.12,d);ahead.x+=dx*f/Math.max(.12,d)*1.14;ahead.z+=dz*f/Math.max(.12,d)*1.14;}
      }
      const g=groundH(pos.x,pos.z);
      pos.y=Math.min(-.35, g+.8+f.dy*.6+Math.sin(t*1.3+f.w)*.12);
      q.setFromAxisAngle(UP, Math.atan2(-(ahead.z-pos.z), ahead.x-pos.x));
      if(g>-.7)continue;
      m.compose(pos,q,sc.setScalar(f.sc));
      mesh_.setColorAt(count,f.s.col);mesh_.setMatrixAt(count++,m);
    }
    mesh_.visible=count>0;mesh_.count=count;
    if(!count)return;
    mesh_.instanceMatrix.updateRange.count=count*16;
    mesh_.instanceColor.updateRange.count=count*3;
    mesh_.instanceMatrix.needsUpdate=mesh_.instanceColor.needsUpdate=true;
  }};
})();

const turtle = (()=>{
  const g=new THREE.Group(); scene.add(g);
  const shellGeo=new THREE.SphereGeometry(1,32,20), P=shellGeo.attributes.position, col=[];
  for(let i=0;i<P.count;i++){ const x=P.getX(i)*3.4, z=P.getZ(i)*3.4; const w=worley(((x+8)/16)%1,((z+8)/16)%1,7,5); const c=(w[1]-w[0]<.12)?lin(0x2a2413):lin(0x6a5a26).lerp(lin(0x8a6a2a),noise3(x,z,1)); col.push(c.r,c.g,c.b); }
  shellGeo.setAttribute('color', new THREE.Float32BufferAttribute(col,3));
  mesh(shellGeo, underwaterPatch(lit(new THREE.MeshStandardMaterial({vertexColors:true, roughness:.45})),'shell'), 0,0,0,g).scale.set(.5,.2,.64);
  const skin=underwaterPatch(std(0x8a8f52,{roughness:.6}),'tskin','', 'diffuseColor.rgb*=.55+.9*texture(uNoise,vLocal.xz*2.).g;');
  mesh(new THREE.SphereGeometry(1,18,12), skin, 0,.03,-.74,g).scale.set(.15,.13,.22);
  const flips=[[-1,-.34,.52],[1,-.34,.52],[-1,.46,.3],[1,.46,.3]].map(([s,z,l])=>{
    const piv=new THREE.Group(); piv.position.set(s*.36,-.04,z); g.add(piv);
    const f=mesh(new THREE.SphereGeometry(1,16,10), skin, s*l*.75,0,l*.28,piv); f.scale.set(l,.04,l*.36); f.rotation.y=-s*.5; return {piv,s,front:z<0};
  });
  g.traverse(o=>{ o.layers.set(1); o.castShadow=false; });
  return { update(t){
    const a=t*.055, x=PIER.x-6+Math.cos(a)*17, z=PIER.z1+2+Math.sin(a)*9;
    g.position.set(x, Math.min(-1.0, groundH(x,z)+1.5+Math.sin(t*.4)*.4), z);
    g.rotation.y=Math.atan2(Math.sin(a)*17, -Math.cos(a)*9);
    flips.forEach(f=>{ f.piv.rotation.z=f.s*Math.sin(t*1.9+(f.front?0:1.5))*(f.front?.55:.25); });
  }};
})();

// Bake rigid local offsets once, then stream one pose per animal. The
// detached prototypes never enter the scene graph or the shadow pass.
function wildlifeBatch(parts,capacity,layer){
  const pos=[],norm=[],uv=[],index=[];
  for(const part of parts){
    part.updateMatrix();
    const tmp=part.geometry.clone().applyMatrix4(part.matrix);
    const offset=pos.length/3;
    pos.push(...tmp.attributes.position.array);
    norm.push(...tmp.attributes.normal.array);
    uv.push(...tmp.attributes.uv.array);
    if(tmp.index)for(const i of tmp.index.array)index.push(offset+i);
    else for(let i=0;i<tmp.attributes.position.count;i++)index.push(offset+i);
    tmp.dispose();
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new THREE.Float32BufferAttribute(norm,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(index);
  const batch=new THREE.InstancedMesh(geo,parts[0].material,capacity);
  batch.layers.set(layer);batch.receiveShadow=true;batch.castShadow=false;
  batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  batch.count=0;batch.frustumCulled=true;scene.add(batch);
  // r149 uses geometry bounds for instanced meshes. These matrices are
  // world-space, including the individual wing pivots, so use world bounds.
  const box=new THREE.Box3(),p=V3();
  geo.boundingSphere=new THREE.Sphere();
  const radius=pos.reduce((r,_,i)=>i%3?r:Math.max(r,Math.hypot(pos[i],pos[i+1],pos[i+2])),0);
  return {
    pose(i,m){
      if(!i)box.makeEmpty();
      box.expandByPoint(p.setFromMatrixPosition(m));
      batch.setMatrixAt(i,m);
      if(i===capacity-1){
        box.getBoundingSphere(geo.boundingSphere);geo.boundingSphere.radius+=radius;
        batch.count=capacity;batch.instanceMatrix.needsUpdate=true;
      }
    }
  };
}
const gulls = (()=>{
  const r=rng(303), list=[];
  const white=std(0xf4f4ef,{roughness:.7}), grey=std(0x7d8590,{roughness:.7, side:THREE.DoubleSide}), beak=std(0xf2a516);
  const wing=s=>{ const sh=new THREE.Shape(); sh.moveTo(0,-.1); sh.quadraticCurveTo(s*.4,-.19,s*.95,.06); sh.quadraticCurveTo(s*.45,.07,0,.13);
    return new THREE.ShapeGeometry(sh,8).rotateX(Math.PI/2); };
  const template=new THREE.Group();
  const breast=mesh(new THREE.SphereGeometry(1,12,10),white,0,0,0,template);
  breast.scale.set(.11,.11,.3);
  const head=mesh(new THREE.SphereGeometry(.075,10,8),white,0,.06,-.28,template);
  const bill=mesh(new THREE.ConeGeometry(.025,.11,8),beak,0,.05,-.39,template);bill.rotation.x=-Math.PI/2;
  const bodyDraw=wildlifeBatch([breast,head],9,0),billDraw=wildlifeBatch([bill],9,0);
  const leftDraw=wildlifeBatch([mesh(wing(-1),grey,-.06,0,0,template)],9,0);
  const rightDraw=wildlifeBatch([mesh(wing(1),grey,.06,0,0,template)],9,0);
  for(let i=0;i<9;i++){
    const g=new THREE.Group(),wl=new THREE.Group(),wr=new THREE.Group();g.add(wl,wr);
    list.push({g,wl,wr, rad:18+r()*75, spd:(.09+r()*.09)*(r()<.5?-1:1), h:9+r()*20, ph:r()*TAU, cx:-25+r()*50, cz:20+r()*60});
  }
  return { update(t){
    for(let i=0;i<list.length;i++){
      const b=list[i],a=b.ph+t*b.spd;
      b.g.position.set(b.cx+Math.cos(a)*b.rad, b.h+Math.sin(t*.5+b.ph)*1.8, b.cz+Math.sin(a)*b.rad);
      b.g.rotation.set(0, Math.atan2(Math.sin(a)*Math.sign(b.spd), -Math.cos(a)*Math.sign(b.spd)), -.22*Math.sign(b.spd),'YXZ');
      const flap=Math.sin(t*7+b.ph*5)*.55*smooth(0,.5,Math.sin(t*.6+b.ph*3));
      b.wl.rotation.z=-flap-.06; b.wr.rotation.z=flap+.06;
      b.g.updateMatrixWorld(true);
      bodyDraw.pose(i,b.g.matrixWorld);billDraw.pose(i,b.g.matrixWorld);
      leftDraw.pose(i,b.wl.matrixWorld);rightDraw.pose(i,b.wr.matrixWorld);
    }
  }};
})();

const crabs = (()=>{
  const r=rng(404), list=[];
  const shell=std(0xd9542b,{roughness:.45}), dark=std(0x1c1210);
  const proto=new THREE.Group();
  mesh(new THREE.SphereGeometry(1,14,10), shell, 0,.06,0,proto).scale.set(.11,.052,.085);
  for(const s of [-1,1]){
    for(let k=0;k<3;k++){ const z=-.04+k*.045;
      const u=mesh(new THREE.CylinderGeometry(.01,.012,.1,5), shell, s*.13,.07,z,proto); u.rotation.z=s*1.15;
      const d=mesh(new THREE.CylinderGeometry(.004,.01,.09,5), shell, s*.19,.042,z,proto); d.rotation.z=-s*.45; }
    mesh(new THREE.SphereGeometry(1,8,6), shell, s*.09,.07,-.11,proto).scale.set(.033,.025,.045);
    mesh(new THREE.SphereGeometry(.012,6,5), dark, s*.028,.12,-.07,proto);
  }
  const shellDraw=wildlifeBatch(proto.children.filter(p=>p.material===shell),16,1);
  const eyesDraw=wildlifeBatch(proto.children.filter(p=>p.material===dark),16,1);
  for(let i=0;i<16;i++){
    const g=new THREE.Group();
    let x,z,k=0; do{ x=START.x+(r()-.3)*60; z=START.z+(r()-.5)*24; }while((coastD(x,z)<1.5||coastD(x,z)>11)&&k++<60);
    list.push({g,x,z,dir:r()*TAU,timer:r()*3,spd:0});
  }
  return { update(t,dt,px,pz){
    for(let i=0;i<list.length;i++){
      const c=list[i],dx=c.x-px, dz=c.z-pz, d=Math.hypot(dx,dz);
      c.timer-=dt;
      if(d<3.2){ c.dir=Math.atan2(dz,dx); c.spd=2.2; c.timer=.5; }
      else if(c.timer<0){ c.timer=.6+Math.random()*3; c.spd=Math.random()<.55?0:.35; c.dir=Math.random()*TAU; }
      const nx=c.x+Math.cos(c.dir)*c.spd*dt, nz=c.z+Math.sin(c.dir)*c.spd*dt, cd=coastD(nx,nz);
      if(cd>.6&&cd<14){ c.x=nx; c.z=nz; } else c.dir+=Math.PI*.7;
      if(c.spd && d<7 && (c.track=(c.track||0)+dt*c.spd)>.07){ c.track=0; for(const s of [-1,1]) deform.dent(c.x-Math.sin(c.dir)*.13*s, c.z+Math.cos(c.dir)*.13*s, .03, .006); }
      c.g.position.set(c.x, groundH(c.x,c.z)+(c.spd?Math.abs(Math.sin(t*26+c.x*9))*.012:0), c.z);
      c.g.rotation.y=-c.dir;c.g.updateMatrix();
      shellDraw.pose(i,c.g.matrix);eyesDraw.pose(i,c.g.matrix);
    }
  }};
})();

/* ---------- spray, mist, sand grains, sparks and bubbles ---------- */
const spray = (()=>{
  const N=7000, pos=new Float32Array(N*3), data=new Float32Array(N*3), vel=new Float32Array(N*3), life=new Float32Array(N), max=new Float32Array(N), size=new Float32Array(N), grav=new Float32Array(N), kind=new Float32Array(N);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('info', new THREE.BufferAttribute(data,3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('vel', new THREE.BufferAttribute(vel,3).setUsage(THREE.DynamicDrawUsage));
  const mat=new THREE.ShaderMaterial({transparent:true, depthWrite:false,
    uniforms:{uScale:{value:600}, uSunCol:U.uSunCol, uAmbient:U.uAmbient, uNight:U.uNight, uNoise:U.uNoise},
    vertexShader:`attribute vec3 info, vel; uniform float uScale; varying float vA, vT, vStretch; varying vec2 vDir, vSeed;
      void main(){
        vec4 mv=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv;
        vT=info.z; vStretch=1.; vDir=vec2(0.,1.);
        vSeed=fract(vec2(float(gl_VertexID)*.1731, float(gl_VertexID)*.0937));
        /* fast drops smear along their path */
        if(info.z<.5){
          vec4 ahead=projectionMatrix*viewMatrix*vec4(position+vel*.028,1.);
          vec2 d=ahead.xy/ahead.w-gl_Position.xy/gl_Position.w;
          d.x*=projectionMatrix[1][1]/projectionMatrix[0][0];
          float px=length(d)*uScale*.55, size=info.x*uScale/max(-mv.z,.3);
          vStretch=clamp(1.+px/max(size,1.),1.,4.5); vDir=normalize(d+vec2(0.,1e-5));
        }
        gl_PointSize=min(info.x*uScale*vStretch/max(-mv.z,.3), info.z>.5&&info.z<1.5?220.:60.);
        vA=info.y*smoothstep(.35,1.4,-mv.z);
      }`,
    fragmentShader:`uniform vec3 uSunCol, uAmbient; uniform float uNight; uniform sampler2D uNoise; varying float vA, vT, vStretch; varying vec2 vDir, vSeed;
      void main(){
        vec2 q=gl_PointCoord*2.-1.; q.y=-q.y; float d=length(q); if(d>1.) discard;
        vec3 water=uSunCol*.5*(1.-uNight*.5)+uAmbient*.7+.02;
        vec3 c=water; float a;
        if(vT<.5){
          vec2 along=vec2(dot(q,vDir), dot(q,vec2(-vDir.y,vDir.x))*vStretch);
          float e=length(along); a=(1.-smoothstep(.15,1.,e))*vA*.6/sqrt(vStretch);
          c=water*.95+uSunCol*(1.-smoothstep(0.,.5,e))*.25;
        }
        else if(vT<1.5){
          float wisp=texture(uNoise, gl_PointCoord*.42+vSeed).b*.65+texture(uNoise, gl_PointCoord*1.3+vSeed.yx).a*.35;
          a=exp(-d*d*3.)*vA*.3*smoothstep(.28,.72,wisp)*(1.-d*d);
        }
        else if(vT<2.5){ a=(1.-smoothstep(.6,1.,d))*vA; c=vec3(.5,.34,.17)*(uSunCol*.9+uAmbient*.6); }
        else if(vT<3.5){ a=(1.-smoothstep(.0,1.,d))*vA; c=vec3(5.,3.2,.8); }
        else { a=(1.-smoothstep(.85,1.,d))*(smoothstep(.45,.9,d)+.12)*vA*.55; c=vec3(.35,.62,.68)*(uAmbient+uSunCol*.4); }
        if(uNight>.5 && vT<1.5) c+=vec3(.0,.12,.2);
        if(a<.005) discard;
        gl_FragColor=vec4(c,a);
      }`});
  const points=new THREE.Points(g,mat); points.frustumCulled=false; points.renderOrder=5; fxScene.add(points);
  let next=0,limit=0;points.visible=false;
  return { mat,
    emit(x,y,z,vx,vy,vz,s,l,gr,t){
      const i=next; next=(next+1)%N;limit=Math.max(limit,i+1);
      pos[i*3]=x; pos[i*3+1]=y; pos[i*3+2]=z; vel[i*3]=vx; vel[i*3+1]=vy; vel[i*3+2]=vz; life[i]=max[i]=l; size[i]=s; grav[i]=gr===undefined?9:gr; kind[i]=t||0;
    },
    update(dt){
      if(!limit){points.visible=false;next=0;return}
      let lastLive=0;
      for(let i=0;i<limit;i++){
        if(life[i]<=0){ data[i*3+1]=0; data[i*3]=0; continue; }
        const t=kind[i];
        life[i]-=dt; vel[i*3+1]-=grav[i]*dt;
        const drag=t===1?Math.exp(-dt*2.2):1; vel[i*3]*=drag; vel[i*3+2]*=drag; if(t===1) vel[i*3+1]*=drag;
        pos[i*3]+=vel[i*3]*dt; pos[i*3+1]+=vel[i*3+1]*dt; pos[i*3+2]+=vel[i*3+2]*dt;
        if(t===4 && pos[i*3+1]>-.05) life[i]=0;
        if(t===2){ const h=groundH(pos[i*3],pos[i*3+2]); if(pos[i*3+1]<h){ pos[i*3+1]=h+.004; vel[i*3]=vel[i*3+1]=vel[i*3+2]=0; grav[i]=0; } }
        const k=Math.max(0,life[i]/max[i]);if(k>0)lastLive=i+1;
        data[i*3]=t===1?size[i]*(2.6-k*1.8):size[i]*(t===0?.65+k*.5:1);
        data[i*3+1]=Math.min(1,k*2.4); data[i*3+2]=t;
      }
      limit=lastLive;points.visible=limit>0;g.setDrawRange(0,limit);
      if(limit){
        g.attributes.position.updateRange.count=g.attributes.info.updateRange.count=g.attributes.vel.updateRange.count=3*limit;
        g.attributes.position.needsUpdate=true;g.attributes.info.needsUpdate=true;g.attributes.vel.needsUpdate=true;
      }
    }};
})();
/* ---------- falling rain and the rings it leaves on land ---------- */
const rainFX = (()=>{
  const u={uTime:U.uTime, uWind:U.uWind, uRain:U.uRain, uFlash:U.uFlash, uHeightTex:U.uHeightTex, uHOrigin:U.uHOrigin, uCol:{value:new THREE.Color()}};
  const quad=(count,seed)=>{
    const g=new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1,0,0, 1,0,0, 1,1,0, -1,1,0],3));
    g.setIndex([0,1,2, 0,2,3]);
    const r=rng(seed), s=new Float32Array(count*4); for(let i=0;i<s.length;i++) s[i]=r();
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s,4));
    g.instanceCount=0; return g;
  };
  const MAX=14000, SPLASH=2200;
  const mk=(g,vs,fs)=>{
    const m=new THREE.Mesh(g, new THREE.ShaderMaterial({uniforms:u, vertexShader:vs, fragmentShader:fs, transparent:true, depthWrite:false, side:THREE.DoubleSide}));
    m.frustumCulled=false; m.visible=false; m.renderOrder=5; fxScene.add(m); return m;
  };
  const streaks=mk(quad(MAX,5), `
    attribute vec4 aSeed; uniform float uTime; uniform vec2 uWind; varying float vA; varying vec2 vQ;
    void main(){
      vec3 box=vec3(34.,20.,34.);
      vec3 vel=vec3(uWind.x*2.6, -13.-aSeed.w*3., uWind.y*2.6);
      vec3 p=aSeed.xyz*box+vel*uTime;
      vec3 w=mod(p-cameraPosition+box*.5, box)-box*.5+cameraPosition;
      vec3 dir=normalize(vel), side=normalize(cross(dir, cameraPosition-w));
      float len=.34+aSeed.w*.34, d=length(w-cameraPosition);
      vec3 q=w - dir*len*position.y + side*position.x*(.0035+d*.00045);
      vA=smoothstep(.5,1.6,d)*(1.-smoothstep(12.,17.,d))*step(-.05,w.y);
      vQ=position.xy;
      gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
    }`, `
    uniform float uRain, uFlash; uniform vec3 uCol; varying float vA; varying vec2 vQ;
    void main(){
      float a=vA*(1.-abs(vQ.x))*sin(3.14159*vQ.y)*.55*uRain;
      gl_FragColor=vec4(uCol+vec3(.5,.55,.7)*uFlash, a);
    }`);
  const splashes=mk(quad(SPLASH,11), `
    attribute vec4 aSeed; uniform float uTime; uniform sampler2D uHeightTex; uniform vec2 uHOrigin; varying float vAge, vA; varying vec2 vQ;
    float h1(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      float T=.32+aSeed.z*.22, k=uTime/T+aSeed.w*7.;
      float cyc=floor(k); vAge=fract(k);
      float ang=h1(vec2(aSeed.x, cyc*.017))*6.2832, rad=pow(h1(vec2(cyc*.031, aSeed.y)),.75)*17.;
      vec2 xz=cameraPosition.xz+vec2(cos(ang),sin(ang))*rad;
      vec2 uv=(xz-uHOrigin+.5)/${HN.toFixed(1)};
      float g=textureLod(uHeightTex,uv,0.).r;
      vec2 c=vec2(position.x, position.y*2.-1.);
      float size=.022+vAge*.055*(.6+aSeed.z);
      vec3 w=vec3(xz.x+c.x*size, g+.022, xz.y+c.y*size);
      vA=step(.06,g)*(1.-smoothstep(10.,17.,rad));
      vQ=c;
      gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
      if(vA<=0.) gl_Position=vec4(2.,2.,2.,1.);
    }`, `
    uniform float uRain, uFlash; uniform vec3 uCol; varying float vAge, vA; varying vec2 vQ;
    void main(){
      float r=length(vQ);
      float ring=smoothstep(.22,.0,abs(r-.72))+ (1.-smoothstep(0.,.3,r))*(1.-smoothstep(0.,.25,vAge))*1.4;
      gl_FragColor=vec4(uCol*1.25+vec3(.5,.55,.7)*uFlash, ring*(1.-vAge)*vA*.34*uRain);
    }`);
  return {
    update(){
      const on=U.uRain.value>.01 && !player.under;
      streaks.visible=splashes.visible=on;
      if(!on) return;
      const q=[.3,.6,1][qualityIndex];
      streaks.geometry.instanceCount=Math.floor(MAX*q*U.uRain.value);
      splashes.geometry.instanceCount=Math.floor(SPLASH*q*U.uRain.value);
      u.uCol.value.copy(scene.fog.color).multiplyScalar(1.5).addScalar(.02);
    }
  };
})();

/* ---------- specks drifting in the water, so diving has depth and motion ---------- */
const motes = (()=>{
  const N=2600, r=rng(91), pos=new Float32Array(N*3);
  for(let i=0;i<N*3;i++) pos[i]=r()*14;
  const g=new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos,3));
  const m=new THREE.ShaderMaterial({uniforms:{uTime:U.uTime, uScale:{value:900}},
    vertexShader:`uniform float uTime,uScale; varying float vA;
      void main(){
        vec3 drift=vec3(sin(uTime*.21+position.y)*.35+uTime*.045, sin(uTime*.33+position.x*2.)*.2-uTime*.018, cos(uTime*.17+position.z)*.35);
        vec3 w=mod(position+drift-cameraPosition+7.,14.)-7.+cameraPosition;
        vec4 mv=viewMatrix*vec4(w,1.);
        float d=length(mv.xyz);
        vA=w.y<-.08 ? (1.-smoothstep(3.5,7.,d))*smoothstep(.25,.9,d) : 0.;
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(uScale*(.011+.016*fract(position.x*7.31))/d, 1.5, 7.);
      }`,
    fragmentShader:`varying float vA;
      void main(){ vec2 q=gl_PointCoord-.5; float k=vA*(1.-smoothstep(.18,.5,length(q)));
        if(k<fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)*.55+.04) discard;
        gl_FragColor=vec4(.55,.82,.78,1.); }`});
  const p=new THREE.Points(g,m); p.frustumCulled=false; p.layers.set(1); p.visible=false; scene.add(p);
  return { update(under){ p.visible=under; m.uniforms.uScale.value=innerHeight*(window.devicePixelRatio||1); } };
})();
const villageMark=markModern();

/* ---------- villages, docks, boats and the lighthouse ---------- */
const villages = (()=>{
  const r=rng(4242);
  const pick=a=>a[r()*a.length|0];
  const noTurn=new THREE.Euler();

  /* clapboard siding and standing-seam tin, painted pale so vertex colours tint them */
  const sidingTex=canvasTex(256,256,(c,w,h)=>{
    c.fillStyle='#f2efe8'; c.fillRect(0,0,w,h);
    for(let i=0;i<8;i++){ const y=i*32, g=c.createLinearGradient(0,y,0,y+32);
      g.addColorStop(0,'rgba(40,30,20,.34)'); g.addColorStop(.14,'rgba(255,255,255,.34)'); g.addColorStop(.6,'rgba(255,255,255,0)'); g.addColorStop(1,'rgba(40,30,20,.10)');
      c.fillStyle=g; c.fillRect(0,y,w,32); }
    const q=rng(2); for(let i=0;i<1400;i++){ c.fillStyle=q()<.5?'rgba(70,55,40,.10)':'rgba(255,255,255,.18)'; c.fillRect(q()*w,q()*h,1+q()*7,1); }
  });
  const tinTex=canvasTex(256,256,(c,w,h)=>{
    c.fillStyle='#e4e4e4'; c.fillRect(0,0,w,h);
    for(let i=0;i<8;i++){ const x=i*32, g=c.createLinearGradient(x,0,x+32,0);
      g.addColorStop(0,'rgba(255,255,255,.9)'); g.addColorStop(.12,'rgba(0,0,0,.34)'); g.addColorStop(.3,'rgba(255,255,255,.12)'); g.addColorStop(1,'rgba(0,0,0,.08)');
      c.fillStyle=g; c.fillRect(x,0,32,h); }
    const q=rng(3); for(let i=0;i<700;i++){ c.fillStyle=`rgba(${q()<.3?'120,70,35':'60,60,60'},${.05+q()*.12})`; c.fillRect(q()*w,q()*h,1+q()*3,2+q()*16); }
  });

  const vc=o=>lit(new THREE.MeshStandardMaterial(Object.assign({vertexColors:true, roughness:.7}, o)));
  const MAT={
    wall:vc({map:sidingTex, roughness:.82}),
    roof:vc({map:tinTex, roughness:.42, metalness:.3, side:THREE.DoubleSide}),
    trim:vc({roughness:.62, side:THREE.DoubleSide}),
    wood:vc({map:woodTex, roughness:.85}),
    glass:lit(new THREE.MeshStandardMaterial({color:lin(0x16242e), roughness:.07, metalness:.75})),
    lamp:lit(new THREE.MeshStandardMaterial({color:lin(0x26313a), roughness:.12, metalness:.6, emissive:lin(0xffb257), emissiveIntensity:0}))
  };
  const boatMat=vc({roughness:.26, metalness:.05, side:THREE.DoubleSide});

  /* ---- small geometry helpers ---- */
  const T=(x,y,z,rx,ry,rz)=>new THREE.Matrix4().compose(V3(x,y,z), new THREE.Quaternion().setFromEuler(rx||ry||rz?new THREE.Euler(rx||0,ry||0,rz||0,'YXZ'):noTurn), V3(1,1,1));
  const under=(P,x,y,z,rx,ry,rz)=>P.clone().multiply(T(x,y,z,rx,ry,rz));
  const C=hex=>lin(hex);
  /* a box with texture coordinates in metres, so boards keep their size */
  function box(G,P,w,h,d,x,y,z,col,rx,ry,rz){
    const g=new THREE.BoxGeometry(w,h,d), p=g.attributes.position, n=g.attributes.normal, uv=g.attributes.uv;
    for(let i=0;i<p.count;i++){
      const nx=Math.abs(n.getX(i)), ny=Math.abs(n.getY(i));
      const u=nx>.5?p.getZ(i)+z:p.getX(i)+x, v=ny>.5?p.getZ(i)+z:p.getY(i)+y;
      uv.setXY(i,u*.5,v*.5);
    }
    G.add(g, under(P,x,y,z,rx,ry,rz), col, 0);
  }
  function cyl(G,P,r0,r1,h,seg,x,y,z,col,rx,ry,rz){ G.add(new THREE.CylinderGeometry(r1,r0,h,seg), under(P,x,y,z,rx,ry,rz), col, 0); }
  /* flat polygon (fan), used for roofs, sails and gable ends */
  function poly(G,P,pts,col,uvs){
    const w=pts.map(p=>p.clone().applyMatrix4(P));
    const n=new THREE.Vector3().subVectors(w[1],w[0]).cross(new THREE.Vector3().subVectors(w[2],w[0])).normalize();
    const base=w.map((p,i)=>G.v(p,n,uvs?uvs[i][0]:0,uvs?uvs[i][1]:0,col,0));
    for(let i=1;i<base.length-1;i++) G.tri(base[0],base[i],base[i+1]);
  }
  function roofFace(G,P,pts){ /* uv: along the eave, up the slope */
    const ex=new THREE.Vector3().subVectors(pts[1],pts[0]).normalize();
    const uvs=pts.map(p=>{ const d=p.clone().sub(pts[0]), a=d.dot(ex); return [a*.55, d.addScaledVector(ex,-a).length()*.55]; });
    poly(G,P,pts,roofCol,uvs);
  }
  let roofCol=C(0xffffff);

  const SIDING=[0xf4a9a0,0x78d0c6,0xffdc7a,0xb4e6a8,0x93c4f4,0xff8d72,0xcab0e6,0xf7f3ea,0xf7f3ea,0x5fb8d8,0xf5b8d0];
  const ROOFS=[0xf2f4f4,0xf2f4f4,0xbe4535,0x2e8079,0x8d9599,0x3566a0,0xc9702f];
  const TRIM=C(0xf6f4ee), DARKWOOD=C(0x8a6a4a), PALEWOOD=C(0xc3a883), PLANK=C(0xb59772);

  const homes=[];   // {x,z,yaw} for the maps
  const lamps=[];

  /* ---- a cottage: clapboard walls, tin roof, porch facing the water, all on stilts ---- */
  function house(G,x,z,yaw,w,d){
    const hw=2.6+r()*.5, porch=1.9+r()*.3;
    const ax=Math.cos(yaw), az=-Math.sin(yaw), bx=Math.sin(yaw), bz=Math.cos(yaw);   // its own x and z axes
    const at=(u,v)=>[x+ax*u+bx*v, z+az*u+bz*v];
    let hi=-99, lo=99;
    for(const u of [-w/2,0,w/2]) for(const v of [-d/2,d/2,d/2+porch]){ const g=groundH(...at(u,v)); hi=Math.max(hi,g); lo=Math.min(lo,g); }
    const floor=hi+.4+r()*.3;
    const P=T(x,floor,z,0,yaw,0);
    const wallCol=C(pick(SIDING)), accent=C(pick([0x1f6f8b,0xd9534f,0x2e7d5b,0xf6f4ee,0x2b4c7e,0xe08a2e]));
    roofCol=C(pick(ROOFS));

    box(G.wall,P, w,hw,d, 0,hw/2,0, wallCol);
    for(const sx of [-1,1]) for(const sz of [-1,1]) box(G.trim,P, .16,hw,.16, sx*w/2,hw/2,sz*d/2, TRIM);
    box(G.wood,P, w+.24,.18,d+porch+.2, 0,-.09,porch/2, PLANK);
    /* stilts down to the ground */
    for(const u of [-w/2+.15,0,w/2-.15]) for(const v of [-d/2+.15,d/2-.1,d/2+porch-.05]){
      const g=groundH(...at(u,v)), len=floor-g+.25;
      box(G.wood,P, .2,len,.2, u,-len/2,v, DARKWOOD);
    }

    /* roof */
    const over=.45, W2=w/2+over, D2=d/2+over, rise=d*(.27+r()*.14), y0=hw-.04, y1=hw+rise;
    const hip=r()<.55, ridge=hip?Math.max(.4,w/2-d/2):W2;
    const A=V3(-W2,y0,D2), B=V3(W2,y0,D2), Cc=V3(W2,y0,-D2), D=V3(-W2,y0,-D2), E=V3(-ridge,y1,0), F=V3(ridge,y1,0);
    roofFace(G.roof,P,[A,B,F,E]); roofFace(G.roof,P,[Cc,D,E,F]);
    if(hip){ roofFace(G.roof,P,[B,Cc,F]); roofFace(G.roof,P,[D,A,E]); }
    else for(const s of [-1,1]){
      const top=hw+rise*(1-over/D2);
      poly(G.wall,P,[V3(s*w/2,hw,s*d/2),V3(s*w/2,hw,-s*d/2),V3(s*w/2,top,0)], wallCol, [[0,0],[d*.5,0],[d*.25,(top-hw)*.5]]);
      for(const sz of [-1,1]) box(G.trim,P, .09,.1,Math.hypot(D2,rise), s*W2,(y0+y1)/2,sz*D2/2, TRIM, sz*Math.atan2(rise,D2),0,0);
    }
    box(G.trim,P, ridge*2+.1,.1,.16, 0,y1+.02,0, roofCol);
    for(const s of [-1,1]) box(G.trim,P, W2*2,.14,.07, 0,y0-.03,s*D2, TRIM);
    if(r()<.3) box(G.trim,P, .5,1.0,.5, -w*.28,y1-.1,-d*.12, C(0xb8785a));

    /* porch: its own lean-to roof, posts, rail and steps */
    const zf=d/2+porch;
    roofFace(G.roof,P,[V3(-w/2-.2,hw-.62,zf+.3),V3(w/2+.2,hw-.62,zf+.3),V3(w/2+.2,hw-.08,d/2),V3(-w/2-.2,hw-.08,d/2)]);
    const posts=[-w/2+.1,-.85,.85,w/2-.1];
    for(const u of posts) box(G.trim,P, .13,hw-.6,.13, u,(hw-.6)/2,zf-.08, TRIM);
    box(G.trim,P, w,.1,.14, 0,hw-.63,zf-.08, TRIM);
    for(const [u0,u1] of [[posts[0],posts[1]],[posts[2],posts[3]]]){
      const m=(u0+u1)/2, len=u1-u0;
      box(G.trim,P, len,.07,.09, m,.95,zf-.08, TRIM);
      for(let u=u0+.22;u<u1-.1;u+=.24) box(G.trim,P, .045,.9,.045, u,.48,zf-.08, TRIM);
    }
    for(const s of [-1,1]){ box(G.trim,P, .09,.07,porch, s*(w/2-.1),.95,d/2+porch/2, TRIM);
      for(let v=d/2+.25;v<zf-.15;v+=.24) box(G.trim,P, .045,.9,.045, s*(w/2-.1),.48,v, TRIM); }
    const drop=Math.max(.35, floor-groundH(...at(0,zf+.8)));
    const steps=Math.max(2,Math.ceil(drop/.24));
    for(let i=1;i<=steps;i++) box(G.wood,P, 1.5,.08,.34, 0,-drop*i/(steps+.4),zf+.05+i*.29, PLANK);
    const run=steps*.29+.2, fall=drop*steps/(steps+.4);
    for(const s of [-1,1]) box(G.wood,P, .08,.16,Math.hypot(run,fall), s*.79,-fall/2-.03,zf+run/2, DARKWOOD, Math.atan2(fall,run),0,0);

    /* door and windows with shutters */
    box(G.trim,P, 1.12,2.22,.06, 0,1.11,d/2+.02, TRIM);
    box(G.trim,P, .9,2.05,.08, 0,1.03,d/2+.05, accent);
    box(G.trim,P, .06,.06,.04, .3,1.02,d/2+.11, C(0xc9a227));
    const shut=r()<.82, lit1=()=>r()<.62?G.lamp:G.glass;
    const win=(px,pz,turn,shutters)=>{
      const Q=under(P,px,1.55,pz,0,turn,0);
      box(G.trim,Q, 1.0,1.2,.06, 0,0,.01, TRIM);
      box(lit1(),Q, .84,1.04,.07, 0,0,.025, C(0xffffff));
      box(G.trim,Q, .045,1.04,.03, 0,0,.07, TRIM); box(G.trim,Q, .84,.045,.03, 0,0,.07, TRIM);
      box(G.trim,Q, 1.1,.08,.14, 0,-.64,.05, TRIM);
      if(shutters) for(const s of [-1,1]){
        box(G.trim,Q, .4,1.16,.05, s*.72,0,.04, accent);
        for(let k=-4;k<=4;k++) box(G.trim,Q, .32,.035,.02, s*.72,k*.115,.075, accent.clone().multiplyScalar(.62));
      }
    };
    for(const s of [-1,1]){
      win(s*w*.31, d/2, 0, shut);
      win(s*w*.24, -d/2, Math.PI, false);
      win(s*w/2, 0, s*Math.PI/2, shut&&d>4.9);
    }
    if(r()<.6){ /* a chair or two on the porch */
      for(const s of [-1,1]){ if(r()<.3) continue; const Q=under(P,s*w*.3,0,d/2+porch*.45,0,-s*.4,0), cc=C(pick([0xf6f4ee,0x2b8ca8,0xd9534f]));
        box(G.trim,Q,.55,.06,.55, 0,.42,0, cc); box(G.trim,Q,.55,.6,.06, 0,.72,-.27, cc,-.18,0,0);
        for(const i of [-1,1]) for(const j of [-1,1]) box(G.trim,Q,.06,.42,.06, i*.23,.21,j*.23, cc); }
    }

    boxes.push({x,z,ax,az,hx:w/2+.08,hz:d/2+.08,top:floor+hw});
    /* walkable porch and two landings on the way up */
    const [px,pz]=at(-w/2,d/2+porch/2);
    decks.push({x:px,z:pz,c:ax,s:az,len:w,hw:porch/2+.12,y:floor});
    const [s1x,s1z]=at(0,zf);
    decks.push({x:s1x,z:s1z,c:bx,s:bz,len:.75,hw:.8,y:floor-drop*.38});
    decks.push({x:s1x+bx*.75,z:s1z+bz*.75,c:bx,s:bz,len:.8,hw:.8,y:floor-drop*.72});
    addYard(x,z,Math.max(w,d+porch)/2+4);
    homes.push({x,z,yaw,w,d,porch,floor});
  }

  /* ---- a plank dock on piles, with a lamp, crates and barrels at the end ---- */
  function dock(G,x0,z0,dx,dz,len,tee,roofed){
    const y=.74, yaw=Math.atan2(dx,dz), P=T(x0,0,z0,0,yaw,0);        // local z runs out to sea
    const at=(u,v)=>[x0+dz*u+dx*v, z0-dx*u+dz*v];
    for(let v=0;v<len;v+=.27) box(G.wood,P, 2.2+r()*.14,.07,.23, (r()-.5)*.06,y-.035,v+.12, PLANK.clone().multiplyScalar(.78+r()*.4), 0,(r()-.5)*.02,0);
    for(const s of [-1,1]) box(G.wood,P, .12,.2,len, s*.92,y-.17,len/2, DARKWOOD);
    for(let v=.4;v<=len;v+=3) for(const s of [-1,1]){
      const g=Math.min(groundH(...at(s*1.12,v)),y-.3), h=y+.42-g+.5;
      cyl(G.wood,P, .13,.115,h,9, s*1.12,y+.42-h/2,v, DARKWOOD);
      cyl(G.trim,P, .135,.135,.1,9, s*1.12,y+.2,v, C(0xd8cda8));
    }
    decks.push({x:x0,z:z0,c:dx,s:dz,len,hw:1.12,y});
    let end=len;
    if(tee){
      for(let v=len;v<len+3;v+=.27) box(G.wood,P, 6,.07,.23, 0,y-.035,v+.12, PLANK.clone().multiplyScalar(.78+r()*.4));
      for(const u of [-2.9,0,2.9]) for(const v of [len+.15,len+2.9]){ const g=Math.min(groundH(...at(u,v)),y-.3), h=y+.5-g+.5; cyl(G.wood,P, .14,.12,h,9, u,y+.5-h/2,v, DARKWOOD); }
      const [tx,tz]=at(-3,len+1.5); decks.push({x:tx,z:tz,c:dz,s:-dx,len:6,hw:1.55,y});
      end=len+3;
    }
    /* cargo */
    for(let i=0;i<3;i++){ const u=(i-1)*.5+1.4*(tee?1:.45), v=end-1-r()*.8;
      if(r()<.5){ box(G.wood,P,.55,.55,.55, u,y+.28,v, PALEWOOD,0,r(),0); }
      else{ cyl(G.wood,P,.26,.26,.68,12, u,y+.34,v, C(0x9a6b42)); for(const h of [.14,.54]) cyl(G.trim,P,.272,.272,.05,12, u,y+h,v, C(0x3c3a38)); } }
    /* lamp post */
    const lu=tee?-2.6:-.95, lv=end-.35;
    cyl(G.trim,P,.06,.05,2.5,8, lu,y+1.25,lv, C(0x2e3a40));
    box(G.lamp,P,.24,.3,.24, lu,y+2.62,lv, C(0xffffff)); box(G.trim,P,.34,.06,.34, lu,y+2.8,lv, C(0x2e3a40));
    lamps.push(at(lu,lv));
    if(roofed&&tee){
      for(const u of [-1.9,1.9]) for(const v of [len+.35,len+2.65]) box(G.trim,P,.12,2.3,.12, u,y+1.15,v, TRIM);
      roofCol=C(pick([0xbe4535,0x2e8079,0xf2f4f4]));
      const a=V3(-2.3,y+2.3,len+3.05), b=V3(2.3,y+2.3,len+3.05), c=V3(2.3,y+2.3,len-.05), d=V3(-2.3,y+2.3,len-.05), top=V3(0,y+3.2,len+1.5);
      roofFace(G.roof,P,[a,b,top]); roofFace(G.roof,P,[b,c,top]); roofFace(G.roof,P,[c,d,top]); roofFace(G.roof,P,[d,a,top]);
    }
  }

  /* ---- beach umbrella with two loungers ---- */
  function beachSet(G,x,z,yaw){
    const y=groundH(x,z), P=T(x,y,z,0,yaw,0), col=C(pick([0xe8473f,0x1c8fb3,0xf2b035,0x2f9c6a]));
    cyl(G.trim,P,.03,.03,2.3,7, 0,1.1,0, C(0xcfd6d8));
    const n=10, R=1.35;
    for(let i=0;i<n;i++){
      const a=i/n*TAU, b=(i+1)/n*TAU, c=i%2?TRIM:col;
      poly(G.trim,P,[V3(0,2.35,0),V3(Math.cos(b)*R,1.92,Math.sin(b)*R),V3(Math.cos(a)*R,1.92,Math.sin(a)*R)], c);
    }
    for(const s of [-1,1]){ const Q=under(P,s*.95,0,.25,0,s*.12,0);
      box(G.trim,Q,.66,.07,1.25, 0,.34,.15, TRIM); box(G.trim,Q,.66,.07,.72, 0,.6,-.72, TRIM,.72,0,0);
      box(G.trim,Q,.6,.05,1.2, 0,.39,.15, col);
      for(const i of [-1,1]) for(const j of [-.45,.7]) box(G.trim,Q,.06,.34,.06, i*.28,.17,j, PALEWOOD); }
  }

  /* ---- boats: a lofted hull, then whatever sits on it ---- */
  function hull(G,L,B,D,paint,bottom,stripe,deckCol){
    const N=18, rows=[];
    for(let i=0;i<=N;i++){
      const t=i/N, x=-L/2+L*t;
      const half=B/2*(t<.45 ? .8+.2*Math.sin(t/.45*Math.PI/2) : Math.sqrt(Math.max(0,1-Math.pow((t-.45)/.55,2.1))));
      const sheer=D*(.46+.34*Math.pow(t,3)+.07*Math.pow(1-t,3));
      const keel=-D*.5*(t>.82?1-(t-.82)/.18*.85:1);
      rows.push({x,half,sheer,keel});
    }
    const prof=[[s=>0,s=>s.keel,bottom],[s=>s.half*.66,s=>s.keel*.62,bottom],[s=>s.half*.92,s=>-.02,bottom],[s=>s.half*.925,s=>.06,stripe],
      [s=>s.half*.93,s=>.07,paint],[s=>s.half*.99,s=>s.sheer*.7,paint],[s=>s.half,s=>s.sheer,paint],[s=>s.half*1.015,s=>s.sheer+.07,TRIM]];
    const n=V3(0,1,0);
    for(const side of [-1,1]){
      const grid=prof.map(([zf,yf,col])=>rows.map(s=>G.v(V3(s.x,yf(s),side*zf(s)),n,0,0,col,0)));
      for(let j=0;j+1<prof.length;j++) for(let i=0;i<N;i++){
        const a=grid[j][i], b=grid[j][i+1], c=grid[j+1][i+1], d=grid[j+1][i];
        if(side>0) G.quad(a,b,c,d); else G.quad(a,d,c,b);
      }
    }
    const I=new THREE.Matrix4(), s0=rows[0];
    poly(G,I,prof.map(([zf,yf])=>V3(s0.x,yf(s0),zf(s0))).concat(prof.slice(1).reverse().map(([zf,yf])=>V3(s0.x,yf(s0),-zf(s0)))), paint);
    /* deck or cockpit floor */
    for(let i=0;i<N;i++){
      const a=rows[i], b=rows[i+1], ya=deckCol.open?.17:a.sheer-.05, yb=deckCol.open?.17:b.sheer-.05, k=deckCol.open?.9:.99;
      poly(G,I,[V3(a.x,ya,a.half*k),V3(b.x,yb,b.half*k),V3(b.x,yb,-b.half*k),V3(a.x,ya,-a.half*k)], deckCol.col);
    }
    return rows;
  }
  const paints=[0xf4f6f6,0xf4f6f6,0x1f6fa8,0xd4453c,0x22a39a,0xf1c33c,0x27435c];
  const I=new THREE.Matrix4();
  function boatGeo(type){
    const G=new Geo(), white=C(0xf4f6f6), paint=C(pick(paints)), bottom=C(pick([0x7a2620,0x1d3346,0x24504a])), wood=C(0xa9794a), steel=C(0xc9d1d4), dark=C(0x14222c);
    if(type==='row'){
      hull(G,3.6,1.45,.78,paint,bottom,white,{col:wood,open:true});
      for(const x of [-.9,.15,1.0]) box(G,I,.28,.06,x>.9?.9:1.25, x,.3,0, wood);
      for(const s of [-1,1]){ box(G,I,2.3,.045,.055, -.1,.46,s*.34, PALEWOOD,0,s*.09,0); box(G,I,.5,.03,.16, 1.3,.46,s*.22, PALEWOOD,0,s*.09,0); }
    }else if(type==='skiff'){
      hull(G,5.6,2.1,.95,paint,bottom,white,{col:white,open:true});
      for(const x of [-2.0,.9]) box(G,I,.45,.12,1.7, x,.4,0, white);
      box(G,I,.55,.75,.7, -.45,.52,0, white); box(G,I,.05,.34,.62, -.16,1.04,0, dark,0,0,.3);
      box(G,I,.42,.5,.34, -3.0,.62,0, C(0x23292e)); box(G,I,.14,.8,.12, -2.92,.05,0, C(0x2c3338));
      const canvas=C(pick([0x1c6f9c,0xf4f6f6,0xd4453c,0x2b3b4a]));
      for(const x of [-1.0,.35]) for(const s of [-1,1]) cyl(G,I,.025,.025,1.5,6, x,1.2,s*.72, steel);
      box(G,I,1.75,.07,1.65, -.32,1.97,0, canvas);
    }else if(type==='cruiser'){
      hull(G,10.5,3.4,1.7,white,bottom,paint,{col:C(0xd9d4c8),open:false});
      box(G,I,4.6,1.15,2.55, -.7,1.3,0, white); box(G,I,4.62,.42,2.57, -.7,1.55,0, dark);
      box(G,I,1.3,.9,2.3, 1.85,1.12,0, white,0,0,-.5); box(G,I,.9,.04,2.0, 2.02,1.47,0, dark,0,0,-.62);
      box(G,I,3.0,.14,2.7, -1.25,1.95,0, white); box(G,I,2.2,.55,2.0, -1.3,2.29,0, white); box(G,I,.06,.45,1.8, -.15,2.72,0, dark,0,0,.45);
      for(const s of [-1,1]){ for(let x=1.4;x<4.6;x+=.8) cyl(G,I,.022,.022,.75,6, x,1.5,s*(1.5*Math.sqrt(Math.max(.04,1-Math.pow((x-.5)/4.8,2)))), steel);
        box(G,I,3.2,.035,.035, 2.9,1.88,s*1.02, steel,0,s*.29,0); }
      cyl(G,I,.03,.03,1.6,6, -2.2,3.0,0, steel);
    }else{ /* sail */
      const set=type==='sail';
      hull(G,9,2.7,1.45,paint,bottom,white,{col:C(0xcdb48a),open:false});
      box(G,I,3.4,.55,1.6, -.5,.93,0, white); box(G,I,2.4,.16,1.62, -.5,.99,0, dark);
      cyl(G,I,.085,.05,11,9, .8,6.1,0, steel);
      cyl(G,I,.06,.06,4.2,8, -1.3,2.05,0, steel,0,0,Math.PI/2);
      const stay=(a,b)=>{ const d=b.clone().sub(a), len=d.length(); const g=new THREE.CylinderGeometry(.012,.012,len,4); G.add(g, M4(a.clone().add(b).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(UP,d.normalize())), dark, 0); };
      stay(V3(.8,11.4,0),V3(4.45,1.1,0)); stay(V3(.8,11.4,0),V3(-4.45,.9,0)); for(const s of [-1,1]) stay(V3(.8,10,0),V3(.5,.75,s*1.3));
      if(set){
        /* a mainsail and a jib with a bit of belly in them */
        const sail=(A,Bp,Cp,belly)=>{ const n=V3(0,0,1), M=7, rows=[];
          for(let i=0;i<=M;i++){ const t=i/M, l=A.clone().lerp(Cp,t), rr=Bp.clone().lerp(Cp,t), row=[];
            for(let j=0;j<=M;j++){ const u=j/M, p=l.clone().lerp(rr,u); p.z+=belly*Math.sin(Math.PI*u)*Math.sin(Math.PI*Math.min(1,t*.85+.1));
              row.push(G.v(p,n,0,0,(i===3||i===5)?C(0xdad6ca):C(0xf7f5ee),0)); }
            if(i) for(let j=0;j<M;j++) G.quad(rows[j],rows[j+1],row[j+1],row[j]);
            rows.splice(0,rows.length,...row); } };
        sail(V3(.72,2.15,0),V3(-3.35,2.15,0),V3(.74,11.3,0),.5);
        sail(V3(4.3,1.25,0),V3(1.0,1.5,.2),V3(.95,10.2,0),.55);
      }else{
        cyl(G,I,.17,.17,3.7,9, -1.35,2.24,0, C(0xe9e4d6),0,0,Math.PI/2);
        cyl(G,I,.07,.05,8.6,7, 2.6,6.1,0, C(0x2b5f86),0,0,.37);
      }
    }
    const g=G.build(); g.computeVertexNormals(); return g;
  }
  const SIZE={row:[3.6,1.45], skiff:[5.6,2.1], cruiser:[10.5,3.4], sail:[9,2.7], moored:[9,2.7]};
  const protos={};
  const boats=[];
  function boat(type,x,z,yaw){
    const list=protos[type]||(protos[type]=[]);
    if(list.length<3) list.push(boatGeo(type));
    const m=new THREE.Mesh(list[r()*list.length|0], boatMat);
    m.castShadow=m.receiveShadow=true; m.rotation.order='YXZ'; m.position.set(x,0,z); m.rotation.y=yaw; scene.add(m);
    const [L,B]=SIZE[type], fx=Math.cos(yaw), fz=-Math.sin(yaw);
    boats.push({m,x,z,yaw,L,fx,fz,ph:r()*TAU});
    for(let u=-L/2+B*.55; u<=L/2-B*.4; u+=B*.8) colliders.push({x:x+fx*u, z:z+fz*u, r:B*.45, top:.9});
  }
  const boatFits=(x,z,gap)=>-groundH(x,z)>1.3 && boats.every(b=>Math.hypot(b.x-x,b.z-z)>(gap||8));

  /* ---- where the coast is, and which way is inland ---- */
  function coastPoint(isle,ang){
    for(let s=isle.R*1.45+80; s>0; s-=3){ const x=isle.x+Math.cos(ang)*s, z=isle.z+Math.sin(ang)*s; if(coastD(x,z)>2) return [x,z]; }
    return null;
  }
  function inlandDir(x,z){ const e=9, gx=coastD(x+e,z)-coastD(x-e,z), gz=coastD(x,z+e)-coastD(x,z-e), l=Math.hypot(gx,gz)||1; return [gx/l,gz/l]; }
  function alongCoast(start,sign,count,step){
    const out=[]; let [x,z]=start;
    for(let i=0;i<count;i++){
      const [ix,iz]=inlandDir(x,z); x+=-iz*sign*step; z+=ix*sign*step;
      for(let k=0;k<3;k++){ const [nx,nz]=inlandDir(x,z), e=3-coastD(x,z); x+=nx*e*.8; z+=nz*e*.8; }
      out.push([x,z]);
    }
    return out;
  }
  const flatEnough=(x,z,rad)=>{ let lo=99, hi=-99; for(const u of [-rad,0,rad]) for(const v of [-rad,0,rad]){ const g=groundH(x+u,z+v); lo=Math.min(lo,g); hi=Math.max(hi,g); } return lo>.6 && hi-lo<1.25; };
  const path=(x0,z0,x1,z1)=>{ const n=Math.ceil(Math.hypot(x1-x0,z1-z0)/1.8); for(let i=0;i<=n;i++) addYard(lerp(x0,x1,i/n)+(r()-.5)*.5, lerp(z0,z1,i/n)+(r()-.5)*.5, 2.1); };

  const groups=[];
  const newGeos=()=>({wall:new Geo(), roof:new Geo(), trim:new Geo(), wood:new Geo(), glass:new Geo(), lamp:new Geo()});
  function finish(G,cx,cz){
    for(const k in G){ if(!G[k].count) continue;
      const m=new THREE.Mesh(G[k].build(), MAT[k]); m.castShadow=k!=='glass'&&k!=='lamp'; m.receiveShadow=true; scene.add(m); groups.push(m);
      m.geometry.computeBoundingSphere(); }
  }

  /* ---- build each village along the shore that looks back toward home ---- */
  for(const isle of ISLES){
    if(!isle.houses) continue;
    const toHome=Math.atan2(-isle.z,-isle.x);
    let start=null, best=-1e9;
    for(let k=-3;k<=3;k++){ const p=coastPoint(isle,toHome+k*.3); if(!p) continue;
      const inl=groundH(p[0]+inlandDir(...p)[0]*25, p[1]+inlandDir(...p)[1]*25);
      const score=-Math.abs(k)*.35-Math.abs(inl-2.2); if(score>best){ best=score; start=p; } }
    if(!start) continue;
    const G=newGeos();
    const n=isle.houses, stations=[start].concat(alongCoast(start,1,Math.ceil(n*.85),13), alongCoast(start,-1,Math.ceil(n*.85),13));
    stations.sort((a,b)=>Math.hypot(a[0]-start[0],a[1]-start[1])-Math.hypot(b[0]-start[0],b[1]-start[1]));
    const mine=[];
    for(const depth of [21,38,55]){
      for(const [sx,sz] of stations){
        if(mine.length>=n) break;
        const [ix,iz]=inlandDir(sx,sz), d=depth+r()*6-coastD(sx,sz), x=sx+ix*d, z=sz+iz*d;
        if(coastD(x,z)<15 || !flatEnough(x,z,4.2) || mine.some(h=>Math.hypot(h[0]-x,h[1]-z)<11.5)) continue;
        const yaw=Math.atan2(-ix,-iz)+(r()-.5)*.35;
        house(G,x,z,yaw, 5.8+r()*2.6, 4.5+r()*1.3);
        mine.push([x,z]);
        const f=homes[homes.length-1];
        path(x+Math.sin(yaw)*(f.d/2+f.porch+1.6), z+Math.cos(yaw)*(f.d/2+f.porch+1.6), sx+ix*(depth>30?14:9), sz+iz*(depth>30?14:9));
      }
    }
    /* the lane behind the beach */
    const row=[start].concat(stations).filter(s=>mine.some(h=>Math.hypot(h[0]-s[0],h[1]-s[1])<34));
    for(let i=0;i<row.length;i++) for(let j=i+1;j<row.length;j++){
      const a=row[i], b=row[j]; if(Math.hypot(a[0]-b[0],a[1]-b[1])>15.5) continue;
      const da=inlandDir(...a), db=inlandDir(...b); path(a[0]+da[0]*10,a[1]+da[1]*10, b[0]+db[0]*10,b[1]+db[1]*10);
    }
    /* docks and the boats tied to them */
    const nDocks=n>=12?3:(n>=7?2:1), used=[];
    for(const [sx,sz] of stations){
      if(used.length>=nDocks) break;
      if(used.some(u=>Math.hypot(u[0]-sx,u[1]-sz)<30)) continue;
      const [ix,iz]=inlandDir(sx,sz), dx=-ix, dz=-iz, x0=sx+ix*3, z0=sz+iz*3;
      let len=12; while(len<34 && -groundH(x0+dx*len,z0+dz*len)<1.9) len+=1.5;
      if(-groundH(x0+dx*len,z0+dz*len)<1.2) continue;
      const tee=used.length===0||r()<.4;
      dock(G,x0,z0,dx,dz,len,tee,used.length===0&&n>=7);
      used.push([sx,sz]); path(x0,z0,x0+ix*10,z0+iz*10);
      const alongYaw=Math.atan2(-dz,dx);   // boat bow (+x) pointing out to sea
      for(const side of [-1,1]){
        if(r()<.2) continue;
        const type=r()<.6?'skiff':'row', v=len-(tee?4.5:2.5)-r()*3, off=side*(type==='skiff'?2.45:2.1);
        const bx=x0+dx*v+dz*off, bz=z0+dz*v-dx*off;
        if(-groundH(bx,bz)>.75) boat(type,bx,bz,alongYaw+(r()-.5)*.12+(r()<.4?Math.PI:0));
      }
    }
    /* boats at anchor off the village */
    const want=Math.max(2,Math.round(n/4)+1);
    for(let i=0,k=0;i<60&&k<want;i++){
      const [sx,sz]=pick(stations), [ix,iz]=inlandDir(sx,sz), out=38+r()*55, x=sx-ix*out+(r()-.5)*24, z=sz-iz*out+(r()-.5)*24;
      if(!boatFits(x,z,14)) continue;
      boat(k===0&&n>=12?'cruiser':pick(['moored','moored','sail','skiff','cruiser']), x,z, r()*.7+1.1); k++;
    }
    /* umbrellas on the sand */
    let sets=0;
    for(const [sx,sz] of stations){
      if(sets>=Math.ceil(n/3)) break;
      const [ix,iz]=inlandDir(sx,sz), d=9+r()*2-coastD(sx,sz), x=sx+ix*d, z=sz+iz*d;
      if(used.some(u=>Math.hypot(u[0]-sx,u[1]-sz)<8) || groundH(x,z)<.45 || r()<.35) continue;
      beachSet(G,x,z,Math.atan2(-ix,-iz)); addYard(x,z,2.8); sets++;
    }
    finish(G);
  }

  /* boats near home, where they can be seen from the first beach */
  [['moored',52,142,2.4],['sail',-128,205,.7],['cruiser',118,188,1.9],['skiff',PIER.x-3.1,PIER.z1-6,-Math.PI/2],['row',PIER.x-2.8,PIER.z1-11,-1.62],['moored',-96,128,2.0]]
    .forEach(([t,x,z,yaw])=>{ if(-groundH(x,z)>(t==='row'?.6:1.0)) boat(t,x,z,yaw); });

  /* ---- the lighthouse on Lantern Rock ---- */
  let beam=null, lamp=null, lightAt=null;
  {
    const isle=ISLES.find(i=>i.lighthouse);
    let x=isle.x, z=isle.z, hi=-99;
    for(let i=0;i<300;i++){ const a=r()*TAU, d=r()*isle.rz*.7, px=isle.x+Math.cos(a)*d, pz=isle.z+Math.sin(a)*d, g=groundH(px,pz); if(g>hi&&coastD(px,pz)>20){ hi=g; x=px; z=pz; } }
    const G=newGeos(), y=groundH(x,z), P=T(x,y,z);
    cyl(G.trim,P,3.6,3.4,1.8,20, 0,.2,0, C(0x9a9285));
    const red=C(0xc7392f), white=C(0xf4f2ea), H=3.1;
    for(let i=0;i<6;i++){ const r0=2.75-i*.17, r1=2.75-(i+1)*.17; cyl(G.wall,P,r0,r1,H,24, 0,1.1+H*i+H/2,0, i%2?red:white); }
    const top=1.1+H*6;
    cyl(G.trim,P,2.5,2.5,.3,24, 0,top+.15,0, C(0x2e3a40));
    for(let i=0;i<18;i++){ const a=i/18*TAU; box(G.trim,P,.07,1.0,.07, Math.cos(a)*2.3,top+.8,Math.sin(a)*2.3, C(0x2e3a40)); }
    G.trim.add(new THREE.TorusGeometry(2.3,.06,6,36), under(P,0,top+1.3,0,Math.PI/2), C(0x2e3a40),0);
    cyl(G.lamp,P,1.35,1.35,2.0,16, 0,top+1.3,0, C(0xffffff));
    for(let i=0;i<8;i++){ const a=i/8*TAU; box(G.trim,P,.1,2.0,.1, Math.cos(a)*1.36,top+1.3,Math.sin(a)*1.36, C(0x2e3a40)); }
    cyl(G.trim,P,1.75,.12,1.3,20, 0,top+2.95,0, red); G.trim.add(new THREE.SphereGeometry(.22,10,8), under(P,0,top+3.75,0), red,0);
    box(G.trim,P,1.2,2.2,.3, 0,2.2,2.66, C(0x2b4c7e));
    for(let i=1;i<6;i+=2) box(G.glass,P,.5,.8,.25, 0,1.1+H*i+1.4,2.72-i*.17-.1, C(0xffffff));
    boxes.push({x,z,ax:1,az:0,hx:2.9,hz:2.9,top:y+30});
    addYard(x,z,9);
    if(flatEnough(x+11,z+3,3.6)) house(G,x+11,z+3,Math.atan2(-isle.x,-isle.z),6.4,4.6);
    finish(G);
    lightAt=V3(x,y+top+1.3,z);
    /* the sweeping beam, only after dark */
    const mat=new THREE.ShaderMaterial({transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide, uniforms:{uA:{value:0}},
      vertexShader:'varying float vT; varying vec3 vN; varying vec3 vV; void main(){ vT=uv.y; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-mv.xyz; gl_Position=projectionMatrix*mv; }',
      fragmentShader:'uniform float uA; varying float vT; varying vec3 vN; varying vec3 vV; void main(){ float soft=pow(abs(dot(normalize(vN),normalize(vV))),2.5); gl_FragColor=vec4(vec3(1.,.86,.55)*uA*soft*pow(vT,1.6),1.); }'});
    const cone=new THREE.CylinderGeometry(1.0,7.5,130,20,1,true).translate(0,-65,0).rotateZ(Math.PI/2);
    beam=new THREE.Group(); beam.position.copy(lightAt);
    for(const s of [0,Math.PI]){ const m=new THREE.Mesh(cone,mat); m.rotation.y=s; m.layers.set(1); beam.add(m); }
    beam.visible=false; scene.add(beam);
    lamp=glow(0xffd28a, 9, 1.4); lamp.position.copy(lightAt); scene.add(lamp);
  }

  return {
    homes, boats, lightAt,
    launch(){
      const G=new Geo(),white=C(0xeae4ce), hullRed=C(0xad3723),orange=C(0xff7829),dark=C(0x12222a),stripe=C(0x25343e),alloy=C(0xa8b7bc),glass=C(0x173545),rubber=C(0x171a1d);
      const rows=hull(G,10.5,3.4,1.7,hullRed,dark,white,{col:C(0x766a57),open:false});
      // Rails follow the sheer of the hull, with continuous dark rub rails.
      function tube(x,y,z,X,Y,Z,r,c){
        const v=V3(X-x,Y-y,Z-z);
        G.add(new THREE.CylinderGeometry(r,r,v.length(),7),new THREE.Matrix4().compose(V3((x+X)/2,(y+Y)/2,(z+Z)/2),new THREE.Quaternion().setFromUnitVectors(UP,v.normalize()),V3(1,1,1)),c,0);
      }
      for(const sign of [-1,1]){
        for(let i=0;i<18;i++){
          const a=rows[i],b=rows[i+1],z=sign*a.half,Z=sign*b.half;
          tube(a.x,a.sheer,z,b.x,b.sheer,Z,.065,rubber);
          // Port and starboard boarding gates are clear of the cabin and aft lockers.
          if(i>=2&&i<=4)continue;
          tube(a.x,a.sheer+.61,z,b.x,b.sheer+.61,Z,.022,alloy);
          tube(a.x,a.sheer+.32,z,b.x,b.sheer+.32,Z,.014,alloy);
          if(!(i%2))tube(a.x,a.sheer,z,a.x,a.sheer+.61,z,.024,alloy);
        }
        for(const x of [-4.22,-1.8,.82,2.52]){
          const y=x>2?1.08:.91;
          cyl(G,I,.116,.1,.66,10,x,y-.29,sign*1.69,rubber,.11*sign);
          cyl(G,I,.119,.117,.045,10,x,y-.17,sign*1.69,white,.11*sign);
        }
        for(let j=0;j<3;j++){
          const x=-1.73+j*1.21;
          box(G,I,1.08,.61,.042,x,2.08,sign*1.183,glass);
          box(G,I,1.02,.045,.044,x,2.29,sign*1.186,alloy);
        }
        box(G,I,4.12,.135,.044,-.43,1.43,sign*1.19,orange);
        G.add(new THREE.TorusGeometry(.29,.079,8,28),T(-2.13,1.48,sign*1.27),orange,0);
        for(const x of [-.29,.29])box(G,I,.115,.075,.165,-2.13+x,1.48,sign*1.27,white);
        box(G,I,.58,.73,.76,-5.35,.58,sign*.69,stripe,0,0,.08);
        box(G,I,.61,.12,.75,-5.39,.82,sign*.69,dark);
        box(G,I,.02,.058,.57,-5.67,.61,sign*.69,alloy);
        box(G,I,.29,.92,.35,-5.32,-.08,sign*.69,rubber);
        box(G,I,.14,.16,.12,1.23,2.71,sign*1.24,C(sign>0?0x16af83:0xe4301b));
      }
      box(G,I,4.05,1.68,2.35,-.43,1.62,0,white);
      box(G,I,4.38,.12,2.6,-.42,2.49,0,stripe);
      box(G,I,4.44,.11,2.64,-.42,2.58,0,orange);
      for(const side of [-1,1]){
        box(G,I,.04,.64,1.04,1.6,2.06,side*.554,glass);
        box(G,I,.04,.64,.55,-2.46,2.04,side*.81,glass);
        box(G,I,.46,.35,1.3,-3.96,1.015,side*.73,orange);
        box(G,I,.49,.055,1.32,-3.96,1.2,side*.73,white);
        for(const dz of [-.45,.45])box(G,I,.51,.39,.05,-3.96,1.035,side*.73+dz,rubber);
        tube(-1.67,2.62,.69*side,-1.67,3.64,0,.043,white);
        cyl(G,I,.016,.009,1.58,6,-1.7,3.41,side*.98,alloy,0,0,.12);
      }
      box(G,I,.06,1.44,.83,-2.48,1.61,0,stripe);
      box(G,I,.035,.6,.64,-2.52,2,0,glass);
      box(G,I,.31,.09,2.41,-1.66,3.36,0,alloy);
      cyl(G,I,.22,.22,.13,14,-1.66,3.78,0,white);
      cyl(G,I,.11,.11,.22,12,-1.66,3.99,0,orange);
      box(G,I,1.65,.09,1.8,.32,2.69,0,dark);
      for(let j=0;j<5;j++)box(G,I,1.64,.015,.024,.32,2.741,j*.39-.78,alloy);
      const geo=G.build();geo.computeVertexNormals();
      const m=new THREE.Mesh(geo,boatMat);
      m.castShadow=m.receiveShadow=true;
      return m;
    },
    tender(){
      const g=boatGeo('row'),m=new THREE.Mesh(g,boatMat);
      m.castShadow=m.receiveShadow=true;
      return m;
    },

    update(t,cam){
      const dark=clamp(Math.max(U.uNight.value, (weather.gloom-.55)*1.6),0,1);
      MAT.lamp.emissiveIntensity=dark*2.4;
      lamp.position.copy(cam).sub(lightAt).normalize().multiplyScalar(3).add(lightAt);
      beam.visible=dark>.05; beam.rotation.y=t*.55; beam.children[0].material.uniforms.uA.value=.16*dark;
      lamp.material.opacity=dark; lamp.visible=dark>.05;
      for(const b of boats){
        const dx=b.x-cam.x, dz=b.z-cam.z; if(dx*dx+dz*dz>360000) continue;
        const h=b.L*.34, bow=waterHeight(b.x+b.fx*h,b.z+b.fz*h), stern=waterHeight(b.x-b.fx*h,b.z-b.fz*h);
        b.m.position.y=(bow+stern)/2;
        b.m.rotation.z=Math.atan2(bow-stern,h*2)*.8+Math.sin(t*.9+b.ph)*.012;
        b.m.rotation.x=Math.sin(t*1.15+b.ph)*.035*(1+weather.gloom*1.6)*(b.L<6?1.4:1);
      }
    }
  };
})();

gatherModern(villageMark);
/* ---------- procedural sound ---------- */
const audio = {
  ctx:null, on:store.get('sound')!=='off',
  init(){
    if(this.ctx) { this.ctx.resume(); return; }
    const AC=window.AudioContext||window.webkitAudioContext; if(!AC) return;
    const c=this.ctx=new AC();
    this.master=c.createGain(); this.master.gain.value=this.on?.8:0;
    this.lp=c.createBiquadFilter(); this.lp.type='lowpass'; this.lp.frequency.value=18000;
    this.lp.connect(this.master); this.master.connect(c.destination);
    const len=c.sampleRate*3, buf=c.createBuffer(1,len,c.sampleRate), d=buf.getChannelData(0);
    let last=0; for(let i=0;i<len;i++){ const w=Math.random()*2-1; last=(last+.04*w)/1.04; d[i]=w*.45+last*2.2; }
    this.noise=buf;
    const loop=(type,f,q)=>{ const s=c.createBufferSource(); s.buffer=buf; s.loop=true; const fl=c.createBiquadFilter(); fl.type=type; fl.frequency.value=f; fl.Q.value=q||.7;
      const g=c.createGain(); g.gain.value=0; s.connect(fl); fl.connect(g); g.connect(this.lp); s.start(0,Math.random()*2); return {g,fl}; };
    this.surf=loop('lowpass',520); this.hiss=loop('highpass',2600); this.wind=loop('bandpass',420,.6);
    this.engineNoise=loop('bandpass',700,1.2);
    this.rain=loop('highpass',900,.5); this.rainLow=loop('bandpass',650,.45);
    const o=c.createOscillator(), o2=c.createOscillator(), ef=c.createBiquadFilter(), eg=c.createGain();
    o.type='sawtooth'; o2.type='square'; ef.type='lowpass'; ef.frequency.value=500; eg.gain.value=0;
    o.connect(ef); o2.connect(ef); ef.connect(eg); eg.connect(this.lp); o.start(); o2.start();
    this.engine={o,o2,f:ef,g:eg};
    this.nextCall=3;
  },
  toggle(){ this.on=!this.on; store.set('sound',this.on?'on':'off'); if(this.ctx) this.master.gain.value=this.on?.8:0; },
  burst(freq,dur,vol,type,q){
    const c=this.ctx; if(!c) return;
    const s=c.createBufferSource(); s.buffer=this.noise; const f=c.createBiquadFilter(); f.type=type||'lowpass'; f.frequency.value=freq; f.Q.value=q||.8;
    const g=c.createGain(), t=c.currentTime; g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol,t+.012); g.gain.exponentialRampToValueAtTime(.001,t+dur);
    s.connect(f); f.connect(g); g.connect(this.lp); s.start(t,Math.random()*2); s.stop(t+dur+.05);
  },
  tone(f0,f1,dur,vol,delay,type){
    const c=this.ctx; if(!c) return;
    const o=c.createOscillator(), g=c.createGain(), t=c.currentTime+(delay||0); o.type=type||'sine';
    o.frequency.setValueAtTime(f0,t); o.frequency.exponentialRampToValueAtTime(f1,t+dur);
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol,t+.015); g.gain.exponentialRampToValueAtTime(.001,t+dur);
    o.connect(g); g.connect(this.lp); o.start(t); o.stop(t+dur+.05);
  },
  /* a crack close by, a long roll further off */
  thunder(delay, close){
    const c=this.ctx; if(!c) return;
    const t=c.currentTime+delay, v=clamp(close,.25,1);
    const roll=(at,dur,vol,f0,f1,type)=>{
      const s=c.createBufferSource(); s.buffer=this.noise; s.loop=true; const f=c.createBiquadFilter(); f.type=type||'lowpass';
      f.frequency.setValueAtTime(f0,at); f.frequency.exponentialRampToValueAtTime(f1,at+dur);
      const g=c.createGain(); g.gain.setValueAtTime(0,at); g.gain.linearRampToValueAtTime(vol,at+.03);
      for(let i=1;i<6;i++) g.gain.linearRampToValueAtTime(vol*(.3+Math.random()*.7)*(1-i/7), at+dur*i/7);
      g.gain.linearRampToValueAtTime(0,at+dur);
      s.connect(f); f.connect(g); g.connect(this.lp); s.start(at,Math.random()*2); s.stop(at+dur+.05);
    };
    if(v>.55) roll(t,.5,.5*v,3200,700,'bandpass');
    roll(t+.06,3.8,1.15*v,240,55);
  },
  splash(v){ this.burst(1400,.55,.55*v); this.burst(3500,.35,.25*v,'highpass'); },
  step(wet){ wet ? this.burst(1800,.22,.16,'bandpass') : this.burst(900,.13,.13,'lowpass'); },
  update(dt,s){
    const c=this.ctx; if(!c) return;
    const t=c.currentTime, set=(p,v)=>p.setTargetAtTime(v,t,.12);
    const near=clamp(1-Math.abs(s.coast)/55,0,1);
    const run=swShapeJS(((s.time*1.05)/TAU)%1);
    const rain=weather.rain, gale=weather.wind;
    set(this.rain.g.gain, s.under?0:rain*.16);
    set(this.rainLow.g.gain, rain*(s.under?.1:.3));
    set(this.surf.g.gain, (.08+near*(.14+run*.24))*(.75+weather.sea*.3));
    set(this.hiss.g.gain, near*run*.05);
    set(this.wind.g.gain, (.012+gale*.034+gale*gale*.012)*(1+.35*Math.sin(s.time*.37)*Math.sin(s.time*1.13))+s.speed*.006);
    set(this.wind.fl.frequency, 340+gale*110+Math.sin(s.time*.9)*70*gale);
    set(this.lp.frequency, s.under?480:18000);
    const sp=Math.abs(s.speed);
    set(this.engine.g.gain, s.ski?.05+sp*.0032:0);
    set(this.engine.o.frequency, 52+sp*7.5); set(this.engine.o2.frequency, 26+sp*3.8);
    set(this.engine.f.frequency, 300+sp*60);
    set(this.engineNoise.g.gain, s.ski?.02+sp*.009:0);
    this.nextCall-=dt;
    if(this.nextCall<0 && options.ambience){
      if(rain>.25 || weather.storm>.1) this.nextCall=3;
      else if(s.night){ for(let i=0;i<5;i++) this.tone(4200,4100,.05,.022,i*.075); this.nextCall=.7+Math.random()*1.2; }
      else if(!s.under){ const n=1+(Math.random()*3|0), v=.025+Math.random()*.035;
        for(let i=0;i<n;i++){ this.tone(1500,2300,.11,v,i*.3,'triangle'); this.tone(2300,1350,.2,v,i*.3+.11,'triangle'); }
        this.nextCall=5+Math.random()*9; }
      else { this.tone(300,900,.12,.05); this.nextCall=1+Math.random()*2; }
    }
  }
};
function swShapeJS(c){ return smooth(0,.3,c)*(1-smooth(.3,1,c)); }

/* ---------- messages ---------- */
let toastTimer=0;
function toast(msg, secs){ const e=$('toast'); e.textContent=msg; e.style.fontSize=msg.length>26?'clamp(17px,2.6vw,24px)':''; e.style.opacity=1; toastTimer=secs||2.6; }

/* ---------- player and jet ski ---------- */
const player = { pos:V3(START.x, groundH(START.x,START.z), START.z), vy:0, yaw:START.yaw, pitch:-.07, mode:'foot',
  swimming:false, under:false, breath:1, bob:0, stepAcc:0, speed:0, third:true };
const jet = { x:PIER.x+2.7, z:PIER.z1-3.5, yaw:Math.PI, speed:0, y:0, vy:0, pitch:0, roll:0, air:false, airTime:0, lastTarget:0, prevStern:null };
const game = { started:false, found:0, time:0, done:false };
const input = { mx:0, my:0, up:false, down:false, run:false };
const keys = new Set();
const look = { offYaw:0, offPitch:0, idle:9 };

const onPier = (x,z)=> !(expedition||options.primeval) && Math.abs(x-PIER.x)<=PIER.w/2+.05 && z>=PIER.z0-.2 && z<=PIER.z1+.2;
/* planking of the village docks: an oriented strip from (x,z) along (c,s) */
const deckAt = (x,z)=>{ if((expedition||options.primeval))return null; for(const d of decks){ const dx=x-d.x, dz=z-d.z; if(dx>60||dx<-60||dz>60||dz<-60) continue; const u=dx*d.c+dz*d.s, v=dz*d.c-dx*d.s; if(u>=-.3&&u<=d.len+.2&&v<=d.hw+.05&&v>=-d.hw-.05) return d.y; } return null; };
const floorAt = (x,z,feet)=>{ const g=groundH(x,z); if(onPier(x,z) && feet>PIER.y-.8) return Math.max(PIER.y,g); const y=deckAt(x,z); return y!==null && feet>y-.8 ? Math.max(y,g) : g; };
function collide(p, radius, feet){
  if(!(expedition||options.primeval))for(const b of boxes){
    const dx=p.x-b.x, dz=p.z-b.z, m=b.hx+b.hz+radius;
    if(dx>m||dx<-m||dz>m||dz<-m||feet>b.top-.35) continue;
    const u=dx*b.ax+dz*b.az, v=dz*b.ax-dx*b.az, pu=b.hx+radius-Math.abs(u), pv=b.hz+radius-Math.abs(v);
    if(pu<=0||pv<=0) continue;
    if(pu<pv){ const s=u<0?-pu:pu; p.x+=b.ax*s; p.z+=b.az*s; } else { const s=v<0?-pv:pv; p.x-=b.az*s; p.z+=b.ax*s; }
    return true;
  }
  for(const c of colliders){if((expedition||options.primeval)&&c.built)continue;
    const dx=p.x-c.x, dz=p.z-c.z, m=c.r+radius;
    if(Math.abs(dx)>m||Math.abs(dz)>m) continue;
    if(c.top!==undefined && feet>c.top-.35) continue;
    const d=Math.hypot(dx,dz);
    if(d<m && d>1e-4){ p.x=c.x+dx/d*m; p.z=c.z+dz/d*m; return true; }
  }
  return forest.collide(p,radius);
}
function splashAt(x,y,z,power){
  for(let i=0;i<240*power;i++){
    const a=Math.random()*TAU, r=Math.random()*1.9*power;
    spray.emit(x+Math.cos(a)*.3, y, z+Math.sin(a)*.3, Math.cos(a)*r, 1+Math.random()*3.6*power, Math.sin(a)*r, .012+Math.random()*.032, .45+Math.random()*.75);
  }
  for(let i=0;i<14*power;i++){ const a=Math.random()*TAU; spray.emit(x+Math.cos(a)*.3, y+.1, z+Math.sin(a)*.3, Math.cos(a)*1.4*power, .5+Math.random()*1.4, Math.sin(a)*1.4*power, .3+Math.random()*.3, .5+Math.random()*.5, 1.5, 1); }
  wake.stamp(x,z,x+.01,z, 1.1+power, .85);
  for(let i=0;i<5;i++) ripples.stamp(x,z,.24+power*.12, (i%2?-1:1)*.085*power*(1-i*.16), i*.11);
  audio.splash(Math.min(1,power));
}
function grains(x,y,z,n,spread,up,vx,vz){
  for(let i=0;i<n;i++){ const R=()=>Math.random()-.5;
    spray.emit(x+R()*.18, y+.02, z+R()*.18, vx+R()*spread, Math.random()*up, vz+R()*spread, .006+Math.random()*.012, .9+Math.random()*.8, 9, 2); }
}
function footfall(x,z,yaw,run,wet){
  player.side=-(player.side||1);
  const fx=x+Math.cos(yaw)*.11*player.side, fz=z-Math.sin(yaw)*.11*player.side;
  deform.foot(fx,fz,yaw,player.side, run?.04:.03, run?1.04:1);
  const g=groundH(fx,fz);
  if(run && !wet && g>.34) grains(fx,g,fz,14,1.1,1.5, Math.sin(yaw)*.8, Math.cos(yaw)*.8);
}
function land(x,z,yaw,wet){
  for(const s of [-1,1]) deform.foot(x+Math.cos(yaw)*.14*s, z-Math.sin(yaw)*.14*s, yaw, s, .052, 1.08);
  deform.dent(x,z,.34,.014);
  if(!wet) grains(x,groundH(x,z),z,44,2.4,1.9,0,0);
}

function canRide(){ return !(expedition||options.primeval) && Math.hypot(player.pos.x-jet.x, player.pos.z-jet.z)<3.6 && player.pos.y<2; }
function toggleRide(){ if((expedition||options.primeval))return;
  if(player.mode==='foot'){
    if(!canRide()) return;
    player.mode='ski'; player.swimming=player.under=false; look.offYaw=look.offPitch=0; look.idle=9;
    jet.speed=0; jet.prevStern=null; rider.visible=true;
    toast('W to throttle, Shift to boost, E to get off', 3.5);
  }else{
    if(Math.abs(jet.speed)>7){ toast('Slow down first', 1.6); return; }
    player.mode='foot'; rider.visible=false; player.yaw=jet.yaw; player.pitch=-.06;
    /* step off onto the pier if it is alongside, else into the water */
    if(Math.abs(jet.x-PIER.x)<5 && jet.z>PIER.z0 && jet.z<PIER.z1+2){
      player.pos.set(PIER.x, PIER.y, clamp(jet.z, PIER.z0+.5, PIER.z1-.5));
    }else{
      player.pos.set(jet.x-Math.cos(jet.yaw)*1.3, 0, jet.z+Math.sin(jet.yaw)*1.3);
      const g=groundH(player.pos.x,player.pos.z);
      player.pos.y=Math.max(g, waterHeight(player.pos.x,player.pos.z)-1.44);
    }
    player.vy=0; jet.speed*=.3;
  }
}

// Alternating pressure impulses leave a wake in world space. Trigger by
// stride length instead of render rate so fast refresh displays stay stable.
function displaceWater(x,z,ws,fx,fz,impact){
  player.wetSide=-(player.wetSide||1);
  const offset=.145*player.wetSide;
  const px=x+fx*.18-fz*offset,pz=z+fz*.18+fx*offset;
  footPressure(px,pz,impact);
  ripples.stamp(px,pz,.19,.044*impact);
  ripples.stamp(px+fx*.15,pz+fz*.15,.245,-.032*impact,.068);
  ripples.stamp(px+fx*.3,pz+fz*.3,.225,.013*impact,.14);
  if(options.spray){
    for(let i=0;i<14*impact;i++){
      const angle=Math.random()*TAU,s=.3+Math.random()*1.28;
      const dx=Math.cos(angle),dz=Math.sin(angle);
      spray.emit(px+.11*dx,ws+.025,pz+.11*dz,fx*.94+s*dx,(.58+Math.random()*1.46)*impact,
        fz*.94+s*dz,.009+.018*Math.random(),.22+Math.random()*.22);
    }
  }
}
function updateFoot(dt){
  const p=player.pos, t=U.uTime.value;
  const sy=Math.sin(player.yaw), cy=Math.cos(player.yaw);
  let fx=-sy*input.my + cy*input.mx, fz=-cy*input.my - sy*input.mx;
  const l=Math.hypot(fx,fz); if(l>1){ fx/=l; fz/=l; }
  const ws=waterHeight(p.x,p.z), floor=floorAt(p.x,p.z,p.y);
  const deep=ws-floor>1.35;
  const wasSwim=player.swimming;
  player.swimming = deep && p.y < ws-.95;
  if(player.swimming && !wasSwim && player.vy<-3) splashAt(p.x,ws,p.z,1);

  let nx=p.x, nz=p.z;
  if(player.swimming){
    const sp=input.run?3.8:2.4;
    const under=p.y+1.66<ws-.18;
    const cp=under?Math.cos(player.pitch):1;
    nx+=fx*sp*cp*dt; nz+=fz*sp*cp*dt;
    let vy;
    const floatY=ws-1.43;
    const diveLook = input.my>0 && player.pitch<(under?-.12:-.55);
    if(input.down) vy=-2.3;
    else if(input.up) vy=2.4;
    else if(diveLook || (under && input.my!==0)) vy=Math.sin(player.pitch)*sp*input.my;
    else if(under) vy=.28;
    else vy=(floatY-p.y)*5;
    if(player.breath<=0) vy=2.4;
    player.vy=lerp(player.vy,vy,1-Math.exp(-dt*7));
    p.y+=player.vy*dt;
    if(p.y>floatY){ p.y=lerp(p.y,floatY,1-Math.exp(-dt*10)); if(player.vy>0) player.vy*=.5; }
    p.y=Math.max(p.y, groundH(nx,nz)-1.2);
    if(l>.1 && !under){
      player.stepAcc+=dt;
      if(player.stepAcc>.55){ player.stepAcc=0; audio.burst(1500,.3,.12,'bandpass'); }
      wake.stamp(p.x,p.z,nx,nz,.55,.3);
      ripples.stamp(nx-Math.sin(player.yaw)*.3, nz-Math.cos(player.yaw)*.3, .2, .022*Math.sin(t*9));
    }
    if(under && Math.random()<dt*5) spray.emit(p.x-sy*.45+(Math.random()-.5)*.25, p.y+1.42, p.z-cy*.45+(Math.random()-.5)*.25, 0, .6, 0, .012+Math.random()*.025, 2.5, -.5, 4);
  }else{
    const wade=clamp((ws-floor)/1.2,0,1);
    const sp=(input.run?7.2:3.7)*(1-.45*wade);
    nx+=fx*sp*dt; nz+=fz*sp*dt;
    const nf=floorAt(nx,nz,p.y);
    const grounded=p.y<=floor+.06 && player.vy<=0;
    if(grounded && input.up){ player.vy=4.7; }
    if(grounded && player.vy<=0){
      if(nf>p.y-.45) { p.y = nf>p.y ? Math.min(nf, p.y+dt*6) : nf; player.vy=0; }
      else player.vy=-.01;
    }
    if(p.y>nf+.001 || player.vy>0){
      player.vy-=13.5*dt; p.y+=player.vy*dt;
      if(p.y<=nf && player.vy<=0){ if(player.vy<-3){ audio.step(nf<ws); if(!onPier(nx,nz) && nf<2.3) land(nx,nz,player.yaw,nf<ws-.02); } p.y=nf; player.vy=0; }
      if(deep && p.y<ws-.95){ splashAt(p.x,ws,p.z,clamp(-player.vy/5,.3,1.2)); player.vy*=.35; }
    } else if(p.y<nf) p.y=Math.min(nf,p.y+dt*6);
    const moved=Math.hypot(nx-p.x,nz-p.z);
    if(grounded && moved>1e-4){
      player.stepAcc+=moved; player.bob+=moved*3.4;
      if(player.stepAcc>(input.run?1.25:.74)){
        player.stepAcc=0;
        const inWater=ws-nf>.02&&p.y<ws+.045;
        audio.step(inWater);
        if(!onPier(nx,nz) && nf<2.3 && nf>-.25) footfall(nx,nz,Math.atan2(-fx,-fz),input.run,inWater);
        if(inWater)displaceWater(nx,nz,ws,fx,fz,(input.run?1.12:.84)*smooth(.01,.14,ws-nf));
      }
      if(ws-nf>.08&&p.y<ws)wake.stamp(p.x,p.z,nx,nz,.34,.42);
      if(ws-nf>.015&&p.y<ws){
        player.wadeTravel=(player.wadeTravel||0)+moved;
        if(player.wadeTravel>.19){
          player.wadeTravel%=.19;
          ripples.stamp(nx+.21*fx,nz+.21*fz,.19,.014);
          ripples.stamp(nx,nz,.23,-.011,.055);
        }
      }
    }
  }
  const immersed=p.y<ws-.035&&ws-floorAt(nx,nz,p.y)>.035;
  if(immersed&&!player.inShallows&&!player.swimming&&(player.vy<-.92||player.speed>.2)){
    const force=clamp(-player.vy*.22,.58,1.28);
    displaceWater(nx,nz,ws,fx,fz,force);audio.splash(.37*force);
  }
  player.inShallows=immersed;
  /* standing or treading water still stirs it */
  if(immersed){
    player.stir=(player.stir||0)+dt;
    const moving=Math.hypot(nx-p.x,nz-p.z)>1e-3;
    if(player.stir>(moving?.19:1.65)){ player.stir=0; ripples.stamp(nx,nz,.2, moving?.028:.016); ripples.stamp(nx,nz,.22, moving?-.018:-.011, .14); }
  }
  player.speed=Math.hypot(nx-p.x,nz-p.z)/Math.max(dt,1e-4);
  /* coming to rest plants both feet */
  if(player.speed>.5) player.planted=false;
  else if(!player.planted && !player.swimming && !onPier(nx,nz) && p.y<2.3){
    player.planted=true;
    for(const s of [-1,1]) deform.foot(nx+Math.cos(player.yaw)*.12*s, nz-Math.sin(player.yaw)*.12*s, player.yaw, s, .026);
  }
  p.x=nx; p.z=nz;
  collide(p,.32,p.y);
  if(player.swimming && Math.hypot(p.x-150,p.z-154)>140 && coastD(p.x,p.z)<-150 && coastD(p.x,p.z)<coastD(p.x-fx*.4,p.z-fz*.4)){ p.x-=fx*3*dt; p.z-=fz*3*dt; toast('The current is too strong out here. Take the jet ski.',1.5); }

  const bob=player.swimming?Math.sin(t*2.1)*.015:Math.sin(player.bob)*(input.run?.055:.032)*clamp(player.speed/3,0,1);
  camera.position.set(p.x, p.y+1.66+bob, p.z);
  camera.rotation.set(player.pitch, player.yaw, 0);
  player.under = camera.position.y < waterHeight(camera.position.x,camera.position.z)-.03;
  if(!player.under && !player.swimming) camera.position.y=Math.max(camera.position.y, groundH(p.x,p.z)+.4);
}

function updateSki(dt, drive){ if((expedition||options.primeval)){waterUniforms.uSki.value.set(1e5,1e5,0,1);return;}
  const t=U.uTime.value;
  const throttle=drive?(input.my>0?input.my:input.my*.35):0, steer=drive?input.mx:0;
  const maxV=input.run?26:17;
  jet.speed+=(throttle*maxV-jet.speed)*(1-Math.exp(-dt*(throttle?.7:.45)));
  const grip=clamp(Math.abs(jet.speed)/5,.28,1)*(jet.air?.25:1);
  jet.yaw-=steer*dt*1.55*grip*(jet.speed<-.3?-1:1);
  const fx=-Math.sin(jet.yaw), fz=-Math.cos(jet.yaw), rx=Math.cos(jet.yaw), rz=-Math.sin(jet.yaw);
  const nx=jet.x+fx*jet.speed*dt, nz=jet.z+fz*jet.speed*dt;
  const dir=jet.speed>=0?1:-1;
  const ahead={x:nx+fx*1.4*dir, z:nz+fz*1.4*dir};
  const blockedPier=Math.abs(ahead.x-PIER.x)<PIER.w/2+.25 && ahead.z>PIER.z0 && ahead.z<PIER.z1+.3;
  if(-groundH(ahead.x,ahead.z)<.42 || blockedPier || deckAt(ahead.x,ahead.z)!==null || collide({x:ahead.x,z:ahead.z},.3,0)){
    if(Math.abs(jet.speed)>6) audio.burst(300,.3,.5);
    jet.speed*=-.25;
  }else{ jet.x=nx; jet.z=nz; }
  if(jet.x<-3300||jet.x>3300||jet.z>2200||jet.z<-4000){ jet.x=clamp(jet.x,-3300,3300); jet.z=clamp(jet.z,-4000,2200); jet.yaw=Math.atan2(jet.x,jet.z+900); toast('Turning back toward the islands',1.5); }

  const bow=waterHeight(jet.x+fx*1.4,jet.z+fz*1.4), stern=waterHeight(jet.x-fx*1.3,jet.z-fz*1.3);
  const left=waterHeight(jet.x-rx*.6,jet.z-rz*.6), right=waterHeight(jet.x+rx*.6,jet.z+rz*.6);
  const chop=Math.sin(jet.x*.85+t*2.2)*Math.sin(jet.z*.7-t*1.7)*.11*clamp(-groundH(jet.x,jet.z)/6,0,1);
  const target=(bow+stern+left+right)/4+chop-.02;
  const rise=clamp((target-jet.lastTarget)/Math.max(dt,1e-4),-4,5); jet.lastTarget=target;
  jet.vy-=9.8*dt; jet.y+=jet.vy*dt;
  if(jet.y<=target+.02){
    if(jet.airTime>.28 && jet.vy<-1.5) splashAt(jet.x,target,jet.z,clamp(-jet.vy/4,.3,1));
    jet.y=lerp(Math.max(jet.y,target-.12), target, 1-Math.exp(-dt*14));
    jet.vy=Math.max(0,rise*clamp(Math.abs(jet.speed)/13,0,1.15))*.6;
    jet.air=false; jet.airTime=0;
  }else{ jet.airTime+=dt; jet.air=jet.airTime>.12; }
  const k=1-Math.exp(-dt*7);
  jet.pitch=lerp(jet.pitch, jet.air? clamp(jet.vy*.06,-.2,.25) : Math.atan2(bow-stern,2.7)+.085*clamp(jet.speed/17,0,1), k);
  jet.roll=lerp(jet.roll, Math.atan2(right-left,1.2)*.45 - steer*clamp(jet.speed/15,0,1)*.38, k);
  ski.position.set(jet.x,jet.y,jet.z);
  ski.rotation.set(jet.pitch, jet.yaw, jet.roll, 'YXZ');
  skiBars.rotation.y=-steer*.45;

  const sx=jet.x-fx*1.55, sz=jet.z-fz*1.55, sp=Math.abs(jet.speed);
  if(sp>1.5 && jet.airTime<.3){
    const prev=jet.prevStern||[sx,sz];
    wake.stamp(prev[0],prev[1],sx,sz, .8+sp*.04, clamp(sp/12,0,1)*.9);
    const R=()=>Math.random()-.5;
    /* a fan of fine drops, with mist hanging behind it */
    const n=Math.floor(sp*dt*75+Math.random());
    for(let k=0;k<n;k++){
      const o=Math.random();
      spray.emit(sx+R()*.34+fx*o*.3, jet.y+.14+R()*.12, sz+R()*.34+fz*o*.3, -fx*sp*(.06+Math.random()*.12)+R()*1.5, .5+Math.random()*(.8+sp*.21), -fz*sp*(.06+Math.random()*.12)+R()*1.5, .008+Math.random()*.02, .35+Math.random()*.6);
      if(sp>7 && k%2===0){ const s=(k>>1)&1?1:-1, q=Math.random(), v=.6+Math.random()*2.4;
        spray.emit(jet.x+fx*(.9-q)+rx*s*.55, jet.y+.06, jet.z+fz*(.9-q)+rz*s*.55, rx*s*v+fx*sp*.46, .2+Math.random()*1.5, rz*s*v+fz*sp*.46, .007+Math.random()*.018, .22+Math.random()*.3); }
    }
    const m=Math.floor(clamp((sp-4)/12,0,1)*dt*48+Math.random());
    for(let k=0;k<m;k++) spray.emit(sx+R()*.7, jet.y+.15+Math.random()*.35, sz+R()*.7, fx*sp*(.12+Math.random()*.16)+R()*1.2, .3+Math.random()*1.1, fz*sp*(.12+Math.random()*.16)+R()*1.2, .28+Math.random()*.4, .8+Math.random()*.9, .4, 1);
  }
  if(-groundH(jet.x,jet.z)<12){
    const pulse=sp<2?Math.sin(t*5):1;
    ripples.stamp(jet.x+fx*1.1, jet.z+fz*1.1, .3, (.006+sp*.0024)*pulse);
    ripples.stamp(jet.x-fx*1.3, jet.z-fz*1.3, .36, (.004+sp*.0019)*pulse);
  }
  jet.prevStern=[sx,sz];
  waterUniforms.uSki.value.set(jet.x,jet.z,fx*dir,fz*dir);
  waterUniforms.uSkiV.value=jet.airTime<.3?smooth(3,15,sp):0;
}

function chaseCamera(dt){
  look.idle+=dt;
  if(look.idle>1.8){ const k=Math.exp(-dt*2.5); look.offYaw*=k; look.offPitch*=k; }
  if(!player.third){
    ski.updateMatrixWorld(true);
    camera.position.set(0,1.47,.04).applyMatrix4(skiBody.matrixWorld);
    camera.rotation.set(-.13+jet.pitch*.6+look.offPitch, jet.yaw+look.offYaw, jet.roll*.5);
    rider.visible=false;
  }else{
    rider.visible=true;
    const yaw=jet.yaw+look.offYaw, el=clamp(.27-look.offPitch,.04,1.2), dist=6.2+Math.abs(jet.speed)*.07;
    const want=V3(jet.x+Math.sin(yaw)*Math.cos(el)*dist, jet.y+.9+Math.sin(el)*dist, jet.z+Math.cos(yaw)*Math.cos(el)*dist);
    want.y=Math.max(want.y, waterHeight(want.x,want.z)+.55, groundH(want.x,want.z)+.6);
    if(camera.position.distanceTo(want)>25) camera.position.copy(want);
    else camera.position.lerp(want, 1-Math.exp(-dt*9));
    camera.lookAt(jet.x-Math.sin(yaw)*3, jet.y+1.0, jet.z-Math.cos(yaw)*3);
  }
  player.pos.set(jet.x, jet.y, jet.z);
  player.under=camera.position.y<waterHeight(camera.position.x,camera.position.z)-.03;
}

const fmt = s=> `${s/60|0}:${String(s%60|0).padStart(2,'0')}`;

function updatePlayer(dt){
  if(player.mode==='foot'){ updateFoot(dt); updateSki(dt,false); }
  else{ updateSki(dt,true); chaseCamera(dt); }
  player.breath=clamp(player.breath + (player.under ? -dt/28 : dt/3), 0, 1);
}

/* ---------- input ---------- */
function readKeys(){
  if(touch.active) return;
  const k=c=>keys.has(c)?1:0;
  input.my=Math.max(k('KeyW'),k('ArrowUp'))-Math.max(k('KeyS'),k('ArrowDown'));
  input.mx=Math.max(k('KeyD'),k('ArrowRight'))-Math.max(k('KeyA'),k('ArrowLeft'));
  input.up=keys.has('Space'); input.down=keys.has('KeyC')||keys.has('KeyQ')||keys.has('ControlLeft');
  input.run=keys.has('ShiftLeft')||keys.has('ShiftRight');
}
function turn(dx,dy,k){if(settingsOpen)return;
  if(crossing.mode==='frame')k*=Math.min(1,Math.tan(camera.fov*Math.PI/360)/Math.tan(34*Math.PI/180));
  if(player.mode==='ski'){ look.offYaw-=dx*k; look.offPitch=clamp(look.offPitch-dy*k,-.8,.6); look.idle=0; }
  else{ player.yaw-=dx*k; player.pitch=clamp(player.pitch-dy*k,-1.45,1.45); }
}
const canvas=$('gl');
let drag=null;
const touch={active:false, stickId:null, ox:0, oy:0};
function lockMouse(){if(settingsOpen)return; try{ const r=canvas.requestPointerLock&&canvas.requestPointerLock(); if(r&&r.catch) r.catch(()=>{}); }catch(e){} }
canvas.addEventListener('pointerdown',e=>{
  if(!game.started||settingsOpen) return;
  canvas.focus();
  if(e.pointerType==='mouse' && document.pointerLockElement!==canvas) lockMouse();
  else if(expedition&&e.pointerType==='mouse'&&e.button===0)run.thrust();
  drag={id:e.pointerId,x:e.clientX,y:e.clientY};
});
addEventListener('pointerup',e=>{ if(drag&&e.pointerId===drag.id) drag=null; });
addEventListener('pointercancel',e=>{ if(drag&&e.pointerId===drag.id) drag=null; });
addEventListener('pointermove',e=>{
  if(!game.started||settingsOpen) return;
  if(document.pointerLockElement===canvas){ turn(e.movementX, e.movementY, .0022); return; }
  if(drag&&e.pointerId===drag.id){ turn(e.clientX-drag.x, e.clientY-drag.y, e.pointerType==='mouse'?.004:.006); drag.x=e.clientX; drag.y=e.clientY; }
});
addEventListener('keydown',e=>{
  if(!game.started||settingsOpen) return;
  if(e.target.tagName==='BUTTON' && (e.code==='Space'||e.code==='Enter')) e.target.blur();
  if(e.code==='Space'||e.code.startsWith('Arrow')) e.preventDefault();
  touch.active=false;
  keys.add(e.code);
  if(e.repeat) return;
  if(e.code==='KeyE') expedition?run.use():toggleRide();
  if(e.code==='KeyR'&&expedition)run.thrust();
  if(expedition&&!e.repeat&&/^Digit[123]$/.test(e.code))run.craft(+e.code.slice(-1));
  if(e.code==='KeyT'&&!expedition) cycleTime();
  if(e.code==='KeyV'&&!expedition) player.third=!player.third;
  if(e.code==='KeyM'){ audio.toggle(); soundLabel(); }
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>keys.clear());

/* touch controls */
{
  const stick=$('stick'), knob=$('knob');
  const move=e=>{
    const r=stick.getBoundingClientRect();
    let dx=(e.clientX-r.left-r.width/2)/46, dy=(e.clientY-r.top-r.height/2)/46;
    const l=Math.hypot(dx,dy); if(l>1){ dx/=l; dy/=l; }
    knob.style.transform=`translate(${dx*34}px,${dy*34}px)`;
    input.mx=dx; input.my=-dy; input.run=l>1.45;
  };
  stick.style.pointerEvents='auto'; stick.style.touchAction='none';
  stick.addEventListener('pointerdown',e=>{ e.preventDefault(); touch.active=true; touch.stickId=e.pointerId; stick.setPointerCapture(e.pointerId); move(e); });
  stick.addEventListener('pointermove',e=>{ if(e.pointerId===touch.stickId) move(e); });
  const end=e=>{ if(e.pointerId!==touch.stickId) return; touch.stickId=null; input.mx=input.my=0; input.run=false; knob.style.transform=''; };
  stick.addEventListener('pointerup',end); stick.addEventListener('pointercancel',end);
  const hold=(id,prop)=>{ const b=$(id);
    b.addEventListener('pointerdown',e=>{ e.preventDefault(); touch.active=true; input[prop]=true; b.setPointerCapture(e.pointerId); });
    const up=()=>{ input[prop]=false; }; b.addEventListener('pointerup',up); b.addEventListener('pointercancel',up); };
  hold('tUp','up'); hold('tDown','down');
  $('tAct').addEventListener('click',()=>toggleRide());
}
{
  const random=rng(487), logs=[], stones=[[],[],[]], shape=new Geo();
  const branch=[V3(0,0,0),V3(.32,.045,.06),V3(1,.065,0),V3(1.66,.03,-.035),V3(2.1,0,.01)];
  tube(shape,branch,(i,a)=>(.15-.017*i)*(1+.08*Math.sin(a*7+i)),12,new THREE.Color(.60,.56,.42),()=>0,1);
  tube(shape,[branch[2],V3(1.28,.21,-.18),V3(1.38,.28,-.24)],[.067,.047,.027],7,new THREE.Color(.6,.55,.42),()=>0,1);
  const broken=shape.build(), bark=lit(new THREE.MeshStandardMaterial({map:barkPhoto[0],vertexColors:true,roughness:.94,side:THREE.DoubleSide}));
  const ends=[], endGeo=new THREE.CircleGeometry(1,12);
  const endMat=lit(new THREE.MeshStandardMaterial({color:lin(0x7b5631),roughness:1,side:THREE.DoubleSide}));
  for(let i=0;i<2250;i++){
    const x=random()*244-122,z=random()*236-126,d=coastD(x,z);
    if(d<24 || !clear(x,z,.9) || forestAt(x,z,d)<.28) continue;
    const a=TAU*random(), u=Math.cos(a),v=Math.sin(a), y=groundH(x,z);
    if(random()<.24){
      const scale=.38+random()*.7, len=2.1*scale;
      const dx=u*len,dz=v*len, dy=groundH(x+dx,z+dz)-y;
      if(Math.abs(dy)>.64 || Math.abs(groundH(x+dx*.5,z+dz*.5)-y-dy*.5)>.085) continue;
      const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,-a,Math.atan2(dy,len),'YXZ'));
      const base=V3(x,y+scale*.072,z);
      logs.push({matrix:M4(base,q,scale)});
      for(const j of [0,4]){
        const face=V3(1,0,0).applyQuaternion(q);
        const center=branch[j].clone().multiplyScalar(scale).applyQuaternion(q).add(base);
        ends.push({matrix:M4(center,new THREE.Quaternion().setFromUnitVectors(V3(0,0,1),face),scale*(.15-.017*j))});
      }
      aoSpots.push({x:x+dx*.5,z:z+dz*.5,r:len*.83,rz:.47*scale,a:.82,core:.56,yaw:a});
    }else{
      const count=2+(random()*4|0), size=.13+.39*random();
      for(let j=0;j<count;j++){
        const px=x+(random()-.5)*1.45,pz=z+(random()-.5)*1.45,r=size*(j===0?1:.2+.46*random());
        stones[i%3].push({matrix:M4(V3(px,groundH(px,pz)-r*.15,pz),new THREE.Euler(.22*random(),a,.15),V3(r,r*.83,r*.87)),
          color:new THREE.Color(.31,.38+random()*.2,.30)});
        if(j===0) aoSpots.push({x:px,z:pz,r:r*1.84,a:.9,core:.37});
      }
    }
  }
  scatter(broken,bark,logs,{layer:1,cell:42,reach:4,far:98});
  scatter(endGeo,endMat,ends,{layer:1,cell:42,reach:4,far:98,cast:false});
  stones.forEach((group,i)=>scatter(rockSm[i],rockMat,group,{layer:1,cell:42,reach:2,far:85,cast:false}));
}
// Broad, low-frequency occlusion beneath crowns, plus contact at the root flare.
for(let j=-2;j<=2;j++) for(let i=-2;i<=2;i++){
  const c=treeCell(i,j);
  for(let k=0;k<c.length;k+=8){
    if(c[k+6]>=.7) break;
    const x=c[k], z=c[k+2], sp=SPEC[c[k+5]], s=c[k+3];
    if(Math.max(Math.abs(x),Math.abs(z))>147) continue;
    const lean=(sp.palm?sp.palm.lean:0)*s;
    aoSpots.push({x:x+Math.cos(c[k+4])*lean,z:z-Math.sin(c[k+4])*lean,
      r:(sp.palm?sp.palm.L*1.32:Math.min(6,sp.H*.43))*s,canopy:true,a:sp.palm?.34:.41,core:.20});
    if(!sp.palm) aoSpots.push({x,z,r:sp.r*s*2.65,a:.77,core:.39});
  }
}
function rebuildContact(){
  const S=2048, HALF=150, c=document.createElement('canvas'); c.width=c.height=S;
  const x=c.getContext('2d'); x.fillStyle='#000'; x.fillRect(0,0,S,S); x.globalCompositeOperation='lighter';
  const px=v=>(v+HALF)/(2*HALF)*S, k=S/(2*HALF);
  for(const s of aoSpots){ if((expedition||options.primeval)&&s.built)continue;
    const rx=s.r*k, rz=(s.rz||s.r)*k; if(rx<.5) continue;
    const col=s.canopy?`0,${255*s.a|0},0`:`${255*s.a|0},0,0`;
    x.save(); x.translate(px(s.x),px(s.z)); if(s.yaw) x.rotate(-s.yaw); x.scale(rx,rz);
    const g=x.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,`rgba(${col},1)`); g.addColorStop(s.core||.25,`rgba(${col},${s.canopy?.9:.8})`); g.addColorStop(1,`rgba(${col},0)`);
    x.fillStyle=g; x.beginPath(); x.arc(0,0,1,0,TAU); x.fill(); x.restore();
  }
  const t=new THREE.CanvasTexture(c);
  t.flipY=false; t.generateMipmaps=true; t.minFilter=THREE.LinearMipmapLinearFilter; t.anisotropy=4;
  if(terrainU.uAO.value!==blackTex)terrainU.uAO.value.dispose(); terrainU.uAO.value=t; terrainU.uAOHalf.value=HALF;
}

rebuildContact();
/* ---------- render pipeline ---------- */
const RT = {};
function disposeTargets(){ for(const k in RT){ const t=RT[k]; (Array.isArray(t)?t:[t]).forEach(x=>{ if(x.depthTexture) x.depthTexture.dispose(); x.dispose(); }); delete RT[k]; } }
let viewW=0, viewH=0;
function resize(){
  const q=Q(), w=Math.max(2,innerWidth), h=Math.max(2,innerHeight);
  const pr=options.fast?(options.native?1:.51*renderScale):Math.min(devicePixelRatio||1, QUALITY[qualityIndex].pr)*renderScale;
  const outputRatio=options.fast?1:pr;
  if(renderer.getPixelRatio()!==outputRatio)renderer.setPixelRatio(outputRatio);
  if(renderer.domElement.width!==Math.floor(w*outputRatio)||renderer.domElement.height!==Math.floor(h*outputRatio))renderer.setSize(w,h,false);
  viewW=Math.floor(w*pr); viewH=Math.floor(h*pr);
  camera.aspect=w/h; camera.updateProjectionMatrix();
  disposeTargets();
  const hdr=(W,H,o)=> new THREE.WebGLRenderTarget(W,H,Object.assign({type:THREE.HalfFloatType},o));
  const depth=(W,H)=>{ const d=new THREE.DepthTexture(W,H,THREE.UnsignedIntType); d.minFilter=d.magFilter=THREE.NearestFilter; return d; };
  RT.scene=hdr(viewW,viewH,{samples:q.msaa, depthTexture:depth(viewW,viewH)});
  if(q.ao) RT.gi=hdr(Math.ceil(viewW/2),Math.ceil(viewH/2),{depthBuffer:false});
  RT.final=hdr(viewW,viewH,{depthTexture:depth(viewW,viewH)});
  if(q.refl) RT.refl=hdr(Math.floor(viewW*q.refl), Math.floor(viewH*q.refl));
  resetHistory();if(options.taa)RT.history=[0,1].map(()=>hdr(viewW,viewH,{depthBuffer:false}));
  RT.bloom=options.bloom?[2,4,8,16].map(d=>hdr(Math.max(1,viewW/d|0), Math.max(1,viewH/d|0), {depthBuffer:false})):[];
  RT.ldr=new THREE.WebGLRenderTarget(viewW,viewH,{depthBuffer:false});
  waterUniforms.uRes.value.set(viewW,viewH);
}

// Half-resolution diffuse gather. World-space sky and terrain lighting remain
// available at the edges of the screen and when the gather is disabled.
const giSource={uColor:{value:null},uDepth:{value:null},
    uClip:{value:new THREE.Vector2(camera.near,camera.far)},uScale:{value:new THREE.Vector2()}};
const giCommon=`
uniform sampler2D uColor,uDepth;
uniform vec2 uClip,uScale;
float linearZ(float z){return uClip.x*uClip.y/(uClip.y-z*(uClip.y-uClip.x));}
`;
const giMat=passMat(giCommon+`
out vec4 o;
vec3 pointAt(vec2 uv){
  return vec3((uv*2.-1.)*uScale,-1.)*linearZ(textureLod(uDepth,uv,0.).r);
}
void main(){
  vec2 size=vec2(textureSize(uDepth,0)), px=1./size;
  vec2 uv=(floor(gl_FragCoord.xy)*2.+.5)*px;
  vec3 P=pointAt(uv);
  float z=-P.z;
  o=vec4(0.,0.,0.,z);
  if(z>55.) return;
  vec2 dx=vec2(px.x,0.),dy=vec2(0.,px.y);
  vec3 R=pointAt(uv+dx)-P,L=P-pointAt(uv-dx);
  vec3 U=pointAt(uv+dy)-P,D=P-pointAt(uv-dy);
  vec3 N=cross(abs(R.z)<abs(L.z)?R:L,abs(U.z)<abs(D.z)?U:D);
  if(dot(N,N)<1.e-14) return;
  N=normalize(N);
  float radius=min(1.7,.42+z*.078);
  float span=min(84.,radius*size.y/(2.*uScale.y*z));
  float a=6.283185*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec2 dir=vec2(cos(a),sin(a));
  float blocked=0.;
  vec3 transfer=vec3(0.);
  for(int i=0;i<20;i++){
    float t=(float(i)+.5)*.05;
    vec2 q=uv+round(dir*(1.6+span*t*t))*px;
    dir=mat2(-.737369,.67549,-.67549,-.737369)*dir;
    if(any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.)))) continue;
    vec3 d=pointAt(q)-P;
    float r2=dot(d,d);
    float w=max(0.,(dot(N,d)-.005)*inversesqrt(r2+.0001)-.07);
    w*=max(0.,1.-r2/(radius*radius));
    vec3 source=max(vec3(0.),textureLod(uColor,q,0.).rgb);
    transfer+=w*source/(1.+max(source.r,max(source.g,source.b))*.72);
    blocked+=w;
  }
  float fade=1.-smoothstep(22.,55.,z);
  // Store a relative change so a bright neighbor cannot paint a dark silhouette.
  o.rgb=fade*clamp((transfer*1.55-vec3(blocked)*1.42)/20.,vec3(-.55),vec3(.24));
}`,giSource);
const copyMat=passMat(giCommon+`
uniform sampler2D uGI;
uniform bool uGather;
out vec4 o;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  o=texelFetch(uColor,p,0);
  gl_FragDepth=texelFetch(uDepth,p,0).r;
  float z=linearZ(gl_FragDepth);
  if(uGather && z<55.){
    vec3 sum=vec3(0.); float weight=.2;
    ivec2 lim=textureSize(uGI,0)-1;
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      ivec2 b=clamp((p+ivec2(1))/2+ivec2(x,y),ivec2(0),lim);
      vec4 tap=texelFetch(uGI,b,0);
      vec2 off=vec2(b*2-p);
      float dz=(tap.a-z)/(.045+.014*z);
      float w=exp2(-.24*dot(off,off)-dz*dz);
      sum+=tap.rgb*w;
      weight+=w;
    }
    o.rgb*=1.+sum/weight;
  }
}`,Object.assign({uGI:{value:null},uGather:{value:false}},giSource));
copyMat.depthTest=true; copyMat.depthWrite=true; copyMat.depthFunc=THREE.AlwaysDepth;

const downMat = passMat(`
uniform sampler2D uSrc; uniform vec2 uTexel, uRes; uniform float uThresh; out vec4 o;
void main(){
  vec2 uv=gl_FragCoord.xy/uRes; vec3 c=vec3(0);
  for(int i=0;i<4;i++){
    vec2 d=vec2(float(i&1),float(i>>1))*2.-1.;
    vec3 s=min(texture(uSrc,uv+d*uTexel).rgb, vec3(30.));
    if(uThresh>0.){ float b=max(s.r,max(s.g,s.b)); s*=max(b-uThresh,0.)/max(b,1e-4); }
    c+=s;
  }
  o=vec4(c*.25,1.);
}`, {uSrc:{value:null}, uTexel:{value:new THREE.Vector2()}, uRes:{value:new THREE.Vector2()}, uThresh:{value:0}});
const upMat = passMat(`
uniform sampler2D uSrc; uniform vec2 uTexel, uRes; out vec4 o;
void main(){
  vec2 uv=gl_FragCoord.xy/uRes; vec3 c=vec3(0);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) c+=texture(uSrc,uv+vec2(x,y)*uTexel).rgb*float((2-abs(x))*(2-abs(y)));
  o=vec4(c/16.,1.);
}`, {uSrc:{value:null}, uTexel:{value:new THREE.Vector2()}, uRes:{value:new THREE.Vector2()}});
upMat.blending=THREE.AdditiveBlending; upMat.transparent=true;

const compMat = passMat(`
uniform sampler2D uColor, uBloom, uDepth, uNoise; uniform vec2 uRes, uSunUV; uniform float uUnder, uExposure, uNear, uFar, uTime, uSunVis, uBreath, uWoods;
uniform vec3 uSunCol, uDeep, uSunView; uniform vec2 uPr; uniform mat4 uInvVP,uSM;uniform float uVol,uDawn,uGrade;uniform vec2 uOrigin;uniform vec3 uEyePos;uniform sampler2D uLand,uSunDepth;uniform float uShade; out vec4 o;
float depthAt(vec2 p){ return uNear*uFar/(uFar-textureLod(uDepth,p,0.).r*(uFar-uNear)); }
/* what a ray tracer would find close by: darkness where surfaces crowd in, and short shadows toward the sun */
float shade(vec2 uv){
  if(texture(uDepth,uv).r>=.99999) return 1.;
  float d=depthAt(uv); if(d>60.) return 1.;
  float fade=1.-smoothstep(30.,60.,d), jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float occ=0.;
  for(int i=0;i<6;i++){
    float a=(float(i)+jit)*.5236, rad=(i<3?.16:.5)*(.7+.6*jit);
    vec2 off=vec2(cos(a*(i<3?2.:1.)),sin(a*(i<3?2.:1.)))*rad*uPr*.5/d;
    float d1=depthAt(uv+off), d2=depthAt(uv-off), dd=d-(d1+d2)*.5;
    occ+=clamp(dd/(rad*.7),0.,1.)*step(abs(d-min(d1,d2)),rad*3.);
  }
  occ=clamp(occ/6.*2.4,0.,1.);
  vec3 P=vec3((uv*2.-1.)/uPr*d, -d);
  float sh=0.;
  for(int i=1;i<=10;i++){
    float t=(float(i)-1.+jit)/10.; vec3 s=P+uSunView*(.04+t*t*1.1+t*.2);
    if(s.z>-uNear) break;
    vec2 p=s.xy*uPr/(-s.z)*.5+.5;
    if(p.x<0.||p.x>1.||p.y<0.||p.y>1.) break;
    float gap=-s.z-depthAt(p);
    if(gap>.035+d*.002 && gap<.3){ sh=1.-t*.6; break; }
  }
  return 1.-fade*uShade*(occ*.16+sh*.22*(1.-occ*.4));
}
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){
  vec2 uv=gl_FragCoord.xy/uRes;
  if(uUnder>.5) uv+=vec2(sin(uv.y*24.+uTime*2.1), cos(uv.x*19.+uTime*1.7))*.0022;
  vec3 c=texture(uColor,uv).rgb;
  if(uUnder>.5){
    float d=uNear*uFar/(uFar-texture(uDepth,uv).r*(uFar-uNear));
    c*=exp(-vec3(.085,.017,.012)*min(d,45.));
    c=mix(c, uDeep, 1.-exp(-d*.052));
    vec2 p=uv-vec2(.5,1.35); float a=atan(p.x,-p.y);
    float ray=texture(uNoise,vec2(a*.5+uTime*.009,.3)).b*texture(uNoise,vec2(a*1.05-uTime*.014,.7)).b;
    c+=uDeep*smoothstep(.12,.7,ray)*smoothstep(-.1,1.,uv.y)*smoothstep(1.,14.,d)*.85;
  }
  if(uUnder<.5 && uShade>.01) c*=shade(uv);
  c+=texture(uBloom,uv).rgb*.078;
  if(uUnder<.5 && uSunVis>0.){
    vec2 q=(uv-uSunUV)*vec2(uRes.x/uRes.y,1.);
    float sky=step(.99999,texture(uDepth,clamp(uSunUV,.001,.999)).r);
    c+=uSunCol*(exp(-length(q)*5.)*.11 + exp(-abs(q.y)*90.)*exp(-abs(q.x)*3.2)*.04)*uSunVis*sky;
  }
  if(uVol>.0 && uWoods>.08 && uUnder<.5 && uSunVis>.02 && uShade>.0){
    // Sample gaps in the canopy in the direction of the sun.
    vec2 ray=uSunUV-uv;
    float sum=0., j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    for(int i=0;i<16;i++){
      float f=(float(i)+j)*.047;
      vec2 uvR=uv+ray*f;
      sum+=step(.99997,textureLod(uDepth,uvR,0.).r)*(1.-f);
    }
    c+=uSunCol*sum*.010*uSunVis*uWoods*smoothstep(1.,15.,depthAt(uv))*exp(-length(ray)*2.);
  }
  // Preserve detail on dark undersides without blowing out the sky.
  float shadeY=dot(max(c,vec3(0.)),vec3(.2126,.7152,.0722));
  c+=sqrt(max(c,vec3(0.)))*(.018+.077*uWoods)*(1.-smoothstep(.025,.36,shadeY))*(1.-uUnder);
  if(uVol>.0 && uUnder<.5){
    vec4 h=uInvVP*vec4(uv*2.-1.,texture(uDepth,uv).r*2.-1.,1.);
    vec3 ray=h.xyz/h.w-uEyePos;
    float span=min(64.,length(ray)),fog=0.,beam=0.;
    vec3 stepV=normalize(ray)*span/9.;
    float j=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    for(int i=0;i<9;i++){
       vec3 pos=uEyePos+stepV*(float(i)+j);
       vec4 ground=texture(uLand,(pos.xz-uOrigin+.5)/385.);
       float air=exp(-max(0.,pos.y-ground.x)*.32)*(.18+uDawn*.59+ground.a*.37);
       vec3 sp=(uSM*vec4(pos,1.)).xyz;
       if(uVol>1.5&&all(lessThan(abs(sp-.5),vec3(.499)))){
        float z=dot(texture(uSunDepth,sp.xy),vec4(1./16777216.,1./65536.,1./256.,1.)*(255./256.));
        beam+=step(sp.z-.0004,z)*(.21+air)*(.3+.7*uSunVis);
       }
       fog+=air;
    }
    vec3 veil=mix(vec3(.38,.50,.55),vec3(.86,.69,.47),uDawn*.62);
    float aerial=.076*(1.-exp(-span*.024))*(.21+.79*uWoods);
    c=mix(c,veil,min(.23,fog*span*.00031)+aerial);
    c+=beam*span*.00015*uSunCol;
  }
  if(uGrade>.5){
    float foliage=smoothstep(.012,.14,c.g-max(c.r,c.b))*(1.-smoothstep(.46,1.4,shadeY));
    c=mix(c,vec3(dot(c,vec3(.26,.62,.12))),foliage*.168);
    c*=mix(vec3(.94,.998,1.083),vec3(1.048,1.02,.957),smoothstep(.045,.67,shadeY));
    c*=.96+.08*smoothstep(.03,.63,shadeY);
    c=mix(c,vec3(dot(c,vec3(.2126,.7152,.0722))),.16*smoothstep(1.,3.,shadeY));
  }

  c=aces(max(c,vec3(0.))*uExposure*(.75+.025*uWoods));
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=clamp(mix(vec3(l),c,.94),0.,1.);
  vec2 v=gl_FragCoord.xy/uRes-.5;
  c*=1.-.105*pow(dot(v,v)*2.,1.6);
  c*=mix(1.,.35, uBreath*smoothstep(.12,.7,length(v)));
  c=mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-.055, step(.0031308,c));
  c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
  o=vec4(c,1.);
}`, {uColor:{value:null}, uBloom:{value:null}, uDepth:{value:null}, uNoise:U.uNoise, uRes:{value:new THREE.Vector2()}, uSunUV:{value:new THREE.Vector2()},
     uUnder:{value:0}, uExposure:{value:1}, uNear:{value:camera.near}, uFar:{value:camera.far}, uTime:U.uTime, uSunVis:{value:0}, uBreath:{value:0},
     uWoods:{value:0},uSunCol:U.uSunCol, uDeep:{value:new THREE.Color()}, uSunView:{value:V3()}, uPr:{value:new THREE.Vector2(1,1)}, uShade:{value:1}});

// Resolve only once at display resolution. Texture offsets remain in source pixels.
const resolveFast=passMat(`
uniform vec2 outputSize,texel;
uniform sampler2D src;
out vec4 o;
void main(){
 vec2 uv=gl_FragCoord.xy/outputSize;
 vec3 center=texture(src,uv).rgb;
 vec3 n=texture(src,uv+vec2(0.,texel.y)).rgb;
 vec3 s=texture(src,uv-vec2(0.,texel.y)).rgb;
 vec3 e=texture(src,uv+vec2(texel.x,0.)).rgb;
 vec3 w=texture(src,uv-vec2(texel.x,0.)).rgb;
 vec3 avg=(n+s+e+w)*.25;
 float contrast=length(n-s)+length(e-w);
 float grass=smoothstep(.02,.12,center.g-center.b);
 o=vec4(clamp(center+clamp(center-avg,-.065,.065)*mix(.37,-.16,max(grass*.8,smoothstep(.32,1.,contrast))),0.,1.),1.);
}`,{outputSize:{value:new THREE.Vector2()},texel:{value:new THREE.Vector2()},src:{value:null}});
const fxaaMat = passMat(`
uniform sampler2D uSrc; uniform vec2 uRes; uniform float uSharp,uSweep; out vec4 o;
float lu(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
void main(){
  vec2 px=1./uRes, uv=gl_FragCoord.xy*px;
  vec3 m=texture(uSrc,uv).rgb;
  float a=lu(texture(uSrc,uv+vec2(-1,-1)*px).rgb), b=lu(texture(uSrc,uv+vec2(1,-1)*px).rgb),
        c=lu(texture(uSrc,uv+vec2(-1,1)*px).rgb), d=lu(texture(uSrc,uv+vec2(1,1)*px).rgb), e=lu(m);
  float lo=min(e,min(min(a,b),min(c,d))), hi=max(e,max(max(a,b),max(c,d)));
    float green=smoothstep(.008,.077,m.g-m.b)*smoothstep(-.045,.033,m.g-m.r);
    float fine=1.-smoothstep(.045,.22,abs(a-d)+abs(b-c));
  if(hi-lo<max(.07,hi*.18)){
    vec3 avg=(texture(uSrc,uv+vec2(px.x,0)).rgb+texture(uSrc,uv-vec2(px.x,0)).rgb+texture(uSrc,uv+vec2(0,px.y)).rgb+texture(uSrc,uv-vec2(0,px.y)).rgb)*.25;
    float k=mix(uSharp,-.64*uSweep,green);
      o=vec4(clamp(m+clamp(m-avg,-.085,.085)*k,0.,1.),1.); return; }
  vec2 dir=vec2(-((a+b)-(c+d)), (a+c)-(b+d));
  float red=max((a+b+c+d)*.03125,1./128.);
  dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+red),-8.,8.)*px;
  vec3 A=.5*(texture(uSrc,uv+dir*(-1./6.)).rgb+texture(uSrc,uv+dir*(1./6.)).rgb);
  vec3 B=A*.5+.25*(texture(uSrc,uv-dir*.5).rgb+texture(uSrc,uv+dir*.5).rgb);
  float lb=lu(B);
  vec3 result=(lb<lo||lb>hi)?A:B;
    if(uSweep*green>.05){
      vec3 pair=texture(uSrc,uv+px*vec2(.52,.38)).rgb+texture(uSrc,uv-px*vec2(.52,.38)).rgb;
      result=mix(result,.5*pair,uSweep*green*(.22+.56*fine));
    }
    o=vec4(result,1.);
}`, {uSrc:{value:null}, uRes:{value:new THREE.Vector2()}, uSharp:{value:.32},uSweep:{value:0}});

const mirrorCam = new THREE.PerspectiveCamera();
mirrorCam.layers.set(0);
function renderReflection(){
  const cp=camera.position;
  const dir=camera.getWorldDirection(V3()), up=V3(0,1,0).applyQuaternion(camera.quaternion);
  dir.y*=-1; up.y*=-1;
  mirrorCam.position.set(cp.x,-cp.y,cp.z);
  mirrorCam.up.copy(up);
  mirrorCam.lookAt(dir.add(mirrorCam.position));
  mirrorCam.updateMatrixWorld();
  mirrorCam.far=camera.far;
  const P=mirrorCam.projectionMatrix.copy(camera.projectionMatrix);
  waterUniforms.uReflMatrix.value.set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1).multiply(P).multiply(mirrorCam.matrixWorldInverse);
  /* slant the near plane so nothing under the surface is mirrored */
  const plane=new THREE.Plane(V3(0,1,0), .04).applyMatrix4(mirrorCam.matrixWorldInverse);
  const c=new THREE.Vector4(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant), e=P.elements;
  const q=new THREE.Vector4((Math.sign(c.x)+e[8])/e[0], (Math.sign(c.y)+e[9])/e[5], -1, (1+e[10])/e[14]);
  c.multiplyScalar(2/c.dot(q));
  e[2]=c.x; e[6]=c.y; e[10]=c.z+1; e[14]=c.w;
  mirrorCam.projectionMatrixInverse.copy(P).invert();
  renderer.setRenderTarget(RT.refl);
  renderer.setClearColor(0x000000,0); renderer.clear();
  renderer.render(scene,mirrorCam);
}

const sunNDC = V3();
// A deferred visibility test uses the actual water draw after opaque depth.
const seaVisibility=(()=>{
 const gl=renderer.getContext(), target=gl.ANY_SAMPLES_PASSED_CONSERVATIVE;
 let pending=null, active=false, dry=false, next=0;
 const eye=V3(),look=new THREE.Quaternion();
 water.onBeforeRender=()=>{
   if(pending||(!dry&&U.uTime.value<next))return;
   pending=gl.createQuery();if(!pending)return;
   eye.copy(camera.position);look.copy(camera.quaternion);
   gl.beginQuery(target,pending);active=true;
 };
 water.onAfterRender=()=>{if(active){gl.endQuery(target);active=false}};
 return ()=>{
   if(pending&&!active&&gl.getQueryParameter(pending,gl.QUERY_RESULT_AVAILABLE)){
     dry=!gl.getQueryParameter(pending,gl.QUERY_RESULT);next=U.uTime.value+.18;
     gl.deleteQuery(pending);pending=null;
   }
   if(player.under||camera.position.y<3||eye.distanceToSquared(camera.position)>36||Math.abs(look.dot(camera.quaternion))<.998)dry=false;
   return dry;
 };
})();
let seaHidden=false;
const shadowEye=V3(0,1e5,0),shadowDir=V3(),mirrorEye=V3(0,1e5,0),mirrorRot=new THREE.Quaternion();
let lastShadow=-1,lastMirror=-1,mirrorRT,shadowTier;
// Cull using actual per-pass camera matrices. The main eye and the shadow
// cameras must never share visibility decisions.
const issueDraw=renderer.renderBufferDirect,viewClip=new THREE.Frustum(),clipVP=new THREE.Matrix4();
let clipCam=null,clipFrame=-1;
renderer.renderBufferDirect=function(cam,world,geometry,material,obj,part){
 const data=obj.userData;
 if(cam===camera&&data.visibility?.shadowOnly)return;
 if(data.worldBounds){
   const frame=this.info.render.frame;
   if(cam!==clipCam||clipFrame!==frame){
     viewClip.setFromProjectionMatrix(clipVP.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
     clipCam=cam;clipFrame=frame;
   }
   if(!viewClip.intersectsBox(data.worldBounds))return;
 }
 return issueDraw.call(this,cam,world,geometry,material,obj,part);
};
function render(){
  clipCam=null;
  // In the deterministic renderer the frame id must advance for dynamic
  // geometry buffers as well as the built-in instance matrices.
  if(TEST) renderer.info.reset();
  const under=player.under, t=TIMES[timeIndex];
  const g=weather.gloom, envI=t.env*(1+.34*g*(1-t.night));
  for(const m of litMats){
    m.envMapIntensity=envI;
    /* everything out in the open takes a wet shine */
    if(m.userData.r0===undefined) m.userData.r0=m.roughness;
    m.roughness=m.userData.r0*(1-.42*weather.wet);
  }
  skyDome.material.uniforms.uFlash.value=weather.flash*(1-.55*U.uNight.value);
  airUpdate(camera.position);
  const stamp=U.uTime.value;
  const refreshShadow=stamp-lastShadow>=(options.daylight?1/24:1/30)||stamp<lastShadow||shadowEye.distanceToSquared(camera.position)>16||
    shadowDir.distanceToSquared(U.uSunDir.value)>.000005||qualityIndex!==shadowTier||!sun.shadow.map;
  if(refreshShadow){
    updateSun(camera.position);lastShadow=stamp;shadowEye.copy(camera.position);
    shadowDir.copy(U.uSunDir.value);shadowTier=qualityIndex;
  }else if(closeSun.visible){closeSun.color.copy(sun.color);closeSun.intensity=sun.intensity}
  // Subpixel offsets settle at rest. Use the unjittered camera to measure motion.
  const moved=lastViewEye.distanceToSquared(camera.position)>.0000008||1-Math.abs(camera.quaternion.dot(lastViewQ))>1.e-8;
  const travel=lastViewEye.distanceTo(camera.position);
  const pan=Math.sqrt(Math.max(0,1-Math.abs(camera.quaternion.dot(lastViewQ))));
  const quick=smooth(.035,1.24,travel+pan*40);
  fxaaMat.uniforms.uSweep.value=moved?.36+.64*quick:0;
  jitterSpan=options.taa&&moved?.63-.36*quick:jitterSpan*.36;
  if(jitterSpan<.018)jitterSpan=0;
  lastViewEye.copy(camera.position);lastViewQ.copy(camera.quaternion);
  visual.uJitter.value=options.taa?serial*jitterSpan:0;
  const proj=camera.projectionMatrix.elements;
  if(options.taa){
    serial=(serial+1)%8;
    proj[8]=([.5,.25,.75,.125,.625,.375,.875,.0625][serial]-.45)*jitterSpan/viewW;
    proj[9]=([.33,.67,.11,.44,.78,.22,.56,.89][serial]-.5)*jitterSpan/viewH;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  camera.updateMatrixWorld();grass.frame(camera);
  vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);invVP.copy(vp).invert();
  waterUniforms.uScreenProjection.value.copy(vp);waterUniforms.uSSR.value=+options.ssr;
  skyDome.visible=true;
  if(!seaHidden&&(!options.fast||waterTick===0))caustics.update();
  const cp=camera.position;
  const dryLand=Math.hypot(cp.x-172,cp.z+650)<86||Math.hypot(cp.x-2080,cp.z+1350)<94;
  const refl=!!RT.refl&&!seaHidden&&!under&&cp.y<60&&!dryLand;
  /* mirror first, so wet sand can show it in the main pass */
  terrainU.uReflTex.value=blackTex; terrainU.uWetRefl.value=0;
  if(refl&&(mirrorRT!==RT.refl||stamp-lastMirror>=1/24||stamp<lastMirror||mirrorEye.distanceToSquared(cp)>12||Math.abs(mirrorRot.dot(camera.quaternion))<.99998||refreshShadow&&lastMirror===stamp)){
    mirrorRT=RT.refl;mirrorEye.copy(cp);mirrorRot.copy(camera.quaternion);lastMirror=stamp; U.uA2C.value=0; mirrorLOD(true); renderReflection(); mirrorLOD(false); }
  U.uA2C.value=Q().msaa?1:0;
  renderer.shadowMap.needsUpdate=refreshShadow;
  terrainU.uReflTex.value=refl?RT.refl.texture:blackTex; terrainU.uWetRefl.value=under?0:1;
  renderer.setRenderTarget(RT.scene);
  renderer.setClearColor(0x000000,1); renderer.clear();
  forest.shadowPass(refreshShadow&&options.shadows);
  renderer.render(scene,camera);
  forest.shadowPass(false);
  waterUniforms.uHasRefl.value=refl?1:0;
  waterUniforms.uReflTex.value=RT.refl?RT.refl.texture:null;
  waterUniforms.uSceneColor.value=RT.scene.texture;
  waterUniforms.uSceneDepth.value=RT.scene.depthTexture;
  waterUniforms.uUnder.value=under?1:0;
  waterUniforms.uSunI.value=t.sunI*(1-.88*g);
  waterUniforms.uFogColor.value.copy(scene.fog.color);
  waterUniforms.uCenter.value.set(camera.position.x, camera.position.z);

  giSource.uDepth.value=RT.scene.depthTexture;
  giSource.uColor.value=RT.scene.texture;
  giSource.uScale.value.set(1/camera.projectionMatrix.elements[0],1/camera.projectionMatrix.elements[5]);
  if(RT.gi) runPass(giMat,RT.gi);
  copyMat.uniforms.uGather.value=!!RT.gi;
  copyMat.uniforms.uGI.value=RT.gi?RT.gi.texture:blackTex;
  renderer.setRenderTarget(RT.final);
  renderer.setClearColor(0x000000,1); renderer.clear();
  copyMat.uniforms.uColor.value=RT.scene.texture; copyMat.uniforms.uDepth.value=RT.scene.depthTexture;
  renderer.autoClear=false;
  runPass(copyMat,RT.final);
  spray.mat.uniforms.uScale.value=viewH*.9;
  renderer.setRenderTarget(RT.final);
  renderer.render(fxScene,camera);
  renderer.autoClear=true;

  if(options.bloom){
  let src=RT.final;
  RT.bloom.forEach((b,i)=>{
    downMat.uniforms.uSrc.value=src.texture; downMat.uniforms.uTexel.value.set(.5/src.width,.5/src.height);
    downMat.uniforms.uRes.value.set(b.width,b.height); downMat.uniforms.uThresh.value=i?0:(t.night?.55:1.35);
    runPass(downMat,b); src=b;
  });
  renderer.autoClear=false;
  for(let i=RT.bloom.length-2;i>=0;i--){
    const s=RT.bloom[i+1], d=RT.bloom[i];
    upMat.uniforms.uSrc.value=s.texture; upMat.uniforms.uTexel.value.set(1/s.width,1/s.height); upMat.uniforms.uRes.value.set(d.width,d.height);
    runPass(upMat,d);
  }
  renderer.autoClear=true;

  }
  const u=compMat.uniforms;
  u.uLand.value=U.uHeightTex.value;
  u.uVol.value=options.mist&&!under&&!t.night?(options.shadows&&sun.shadow.map?2:1):0;
  u.uDawn.value=1-smooth(.08,.44,U.uSunDir.value.y);
  u.uSunDepth.value=sun.shadow.map?.texture||blackTex;u.uGrade.value=+options.adapt;
  u.uColor.value=RT.final.texture; u.uDepth.value=RT.final.depthTexture; u.uBloom.value=options.bloom?RT.bloom[0].texture:blackTex;
  u.uRes.value.set(viewW,viewH); u.uUnder.value=under?1:0; u.uExposure.value=t.exposure*(1+.14*g-.08*weather.storm+.85*weather.flash);
  u.uBreath.value=clamp((.3-player.breath)/.3,0,1);
  u.uDeep.value.setRGB(.006,.135,.17).multiplyScalar((t.night?.09:Math.max(.25,U.uSunDir.value.y*1.6))*(1-.62*g));
  sunNDC.copy(U.uSunDir.value).multiplyScalar(1000).add(camera.position).project(camera);
  const facing=camera.getWorldDirection(V3()).dot(U.uSunDir.value);
  u.uSunUV.value.set(sunNDC.x*.5+.5, sunNDC.y*.5+.5);
  u.uSunVis.value=facing>0 ? smooth(1.5,.8,Math.max(Math.abs(sunNDC.x),Math.abs(sunNDC.y)))*(t.night?.3:1)*(1-g)*(1-g) : 0;
  u.uSunView.value.copy(U.uSunDir.value).transformDirection(camera.matrixWorldInverse);
  u.uPr.value.set(camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5]);
  u.uWoods.value=jungleAir.k*(1.-g)*(1.-t.night);
  u.uShade.value=options.daylight?0:(qualityIndex===0?0:t.night?.36:.88)*(1-.65*g);
  const now=performance.now(),goal=u.uExposure.value*(1+.22*jungleAir.k);
  eye=lastEye?THREE.MathUtils.lerp(eye,goal,1-Math.exp(-Math.min(.1,(now-lastEye)*.001)*1.35)):goal;lastEye=now;
  if(options.adapt)u.uExposure.value=eye;
  if(options.fast&&options.native&&!options.taa){
    runPass(compMat,null);return;
  }
  runPass(compMat,RT.ldr);
  fxaaMat.uniforms.uSrc.value=RT.ldr.texture; fxaaMat.uniforms.uRes.value.set(viewW,viewH);
  if(options.taa){
    const a=temporal.uniforms;
    a.currentFrame.value=RT.ldr.texture;a.previousFrame.value=RT.history[historyIndex].texture;
    a.zBuffer.value=RT.final.depthTexture;a.res.value.set(viewW,viewH);a.valid.value=+historyValid;
    historyIndex=1-historyIndex;runPass(temporal,RT.history[historyIndex]);
    fxaaMat.uniforms.uSrc.value=RT.history[historyIndex].texture;
    pv.copy(vp);historyValid=true;camera.updateProjectionMatrix();
  }
  if(options.fast){
    const u=resolveFast.uniforms;
    renderer.getDrawingBufferSize(u.outputSize.value);
    u.texel.value.set(1/viewW,1/viewH);
    u.src.value=fxaaMat.uniforms.uSrc.value;
    runPass(resolveFast,null);
  }else runPass(fxaaMat,null);
}

const lastViewEye=V3(),lastViewQ=new THREE.Quaternion();let jitterSpan=0;
let historyIndex=0, historyValid=false, serial=0, eye=1, lastEye=0;
function resetHistory(){historyValid=false;lastEye=0}
const vp=new THREE.Matrix4(),invVP=new THREE.Matrix4(),pv=new THREE.Matrix4();
const temporal=passMat(`
uniform sampler2D currentFrame,previousFrame,zBuffer;
uniform mat4 invVP,pv;uniform vec2 res;uniform float valid;
out vec4 o;
void main(){
 vec2 uv=gl_FragCoord.xy/res;
 vec4 h=invVP*vec4(uv*2.-1.,texture(zBuffer,uv).r*2.-1.,1.);
 vec4 last=pv*(h/h.w);vec2 tc=last.xy/max(last.w,.001)*.5+.5;
 vec3 c=texture(currentFrame,uv).rgb,lo=c,hi=c;
 if(valid>.5 && last.w>0. && all(lessThan(abs(tc-.5),vec2(.499)))){
   vec4 old=texture(previousFrame,tc);
   if(abs(old.a-last.w)<.055*last.w+.04){
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
     vec3 s=texture(currentFrame,uv+vec2(i,j)/res).rgb;
     lo=min(lo,s);hi=max(hi,s);
    }
    float travel=smoothstep(.002,.036,length(tc-uv));
    float leaf=smoothstep(.008,.077,c.g-c.b)*smoothstep(-.045,.033,c.g-c.r);
    c=mix(c,clamp(old.rgb,lo,hi),.76+.085*leaf-(.55-.29*leaf)*travel);
   }
 }
 o=vec4(c,min(12000.,1./h.w));
}`,{currentFrame:{value:null},previousFrame:{value:null},zBuffer:{value:null},invVP:{value:invVP},pv:{value:pv},res:{value:new THREE.Vector2()},valid:{value:0}});
Object.assign(compMat.uniforms,{uVol:{value:0},uEyePos:{value:camera.position},uInvVP:{value:invVP},uSM:{value:sun.shadow.matrix},uSunDepth:{value:null},uLand:{value:null},uOrigin:U.uHOrigin,uDawn:{value:0},uGrade:{value:0}});


const nature=(()=>{
 const r=rng(482), animals=[],rock=new THREE.DodecahedronGeometry(1,1),sphere=new THREE.SphereGeometry(1,8,6);
 const organic=lit(new THREE.MeshStandardMaterial({roughness:.87,vertexColors:true,side:THREE.DoubleSide}));
 farShaded(organic);
 const group=(parent=scene)=>{const g=new THREE.Group();parent.add(g);return g};
 function ball(g,x,y,z,a,b,c,color,geo=sphere){g.add(geo,M4(V3(x,y,z),null,V3(a,b,c)),lin(color),0)}
 // Independent skeletons share the original geometry, maps and materials.
 let rigs;
 const ready=Promise.all(rigSources.map(async (encoded,type)=>{
   const bytes=await loadIslandFile(encoded,async uri=>{
     const request=await fetch(uri);
     if(!request.ok)throw Error('Animal download failed '+request.status);
     const raw=await request.arrayBuffer();
     if(raw.byteLength<12||new DataView(raw).getUint32(8,true)!==raw.byteLength)throw Error('Incomplete animal model');
     return raw;
   });
   const gltf=await new RigLib.GLTFLoader().setKTX2Loader(gpuTextures).setMeshoptDecoder(IslandCodec.MeshoptDecoder).parseAsync(bytes,'');
   gltf.scene.traverse(o=>{
     if(!o.isMesh)return;
     o.frustumCulled=false;o.receiveShadow=true;o.castShadow=true;
     const meshID=gltf.parser.associations.get(o)?.meshes;
     const indices=animalLOD[type][meshID];
     if(indices){
       const base=o.geometry;
       base.lods=[base,...indices.map(([count,str])=>{
         const g=new THREE.BufferGeometry();
         for(const [key,attr] of Object.entries(base.attributes))g.setAttribute(key,attr);
         const index=base.attributes.position.count<65535?new Uint16Array(count):new Uint32Array(count);
         IslandCodec.MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer),count,index.BYTES_PER_ELEMENT,Uint8Array.from(atob(str),c=>c.charCodeAt(0)));
         g.setIndex(new THREE.BufferAttribute(index,1));
         g.boundingSphere=base.boundingSphere;
         return g;
       })];
     }
     const m=o.material;
     if(/cornea/i.test(m.name)){
       o.material=new THREE.MeshStandardMaterial({roughness:.21,metalness:0,name:'LivingCornea'});
       o.castShadow=false;
     }else if(/eye_baked|_eye$/i.test(m.name)){
       m.color.setRGB(.19,.135,.084);m.metalness=0;m.roughness=.32;
     }else if(type===1&&/tongue/i.test(m.name)){
       // The mouth interior receives less sky light than the outer hide.
       m.color.setRGB(.36,.265,.24);m.metalness=0;m.roughness=.59;
     }else if(!/tongue|teeth|membrane/i.test(m.name)){
       const tint=[.68,.31,.33,.64][type];
       m.color.setRGB(tint,tint*.96,tint*.91);
       m.metalness=0;m.roughness=.86;m.roughnessMap=null;m.metalnessMap=null;
       if(m.normalScale)m.normalScale.multiplyScalar(.91);
       m.onBeforeCompile=sh=>{
         sh.vertexShader='varying vec3 hidePoint;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nhidePoint=position;');
         sh.fragmentShader='varying vec3 hidePoint;\n'+sh.fragmentShader.replace('#include <aomap_fragment>',`
           #include <aomap_fragment>
           vec3 worldN=inverseTransformDirection(normal,viewMatrix);
           float ventral=smoothstep(-.75,.55,worldN.y);
           vec3 grain=hidePoint*13.;
           float fleck=sin(grain.x+sin(grain.z))*sin(grain.y+grain.z*.87);
           reflectedLight.indirectDiffuse*=mix(vec3(.41,.44,.34),vec3(.94,1.,1.08),ventral);
           reflectedLight.directDiffuse*=vec3(1.08,1.,.86)*(1.+.062*fleck);
           float rim=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
           reflectedLight.indirectDiffuse+=diffuseColor.rgb*(vec3(.085,.102,.118)+rim*vec3(.13,.15,.156))*mix(.52,1.,ventral);
           reflectedLight.indirectSpecular*=.59;
         `);
       };
     }
   });
   return gltf;
 })).then(list=>{rigs=list;configure()});
 function attachRig(g,type,i){
   const src=rigs[type],body=RigLib.clone(src.scene),mount=group(g);
   if(type===1)body.traverse(o=>{
     if(!o.isMesh||o.material.name!=='LivingCornea')return;
     const mat=o.material=o.material.clone();
     // The rig looks along local +Y. Both eyes share the animal's blink clock.
     mat.onBeforeCompile=sh=>{
       Object.assign(sh.uniforms,{eyeClock:U.uTime,eyeOffset:{value:1.794*i},eyeNight:U.uNight,eyeSky:U.uAmbient});
       sh.vertexShader='varying vec3 eyeP,eyeRay;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
         eyeP=position/.00806;
         eyeRay=normalize(-modelViewMatrix[3].xyz)*mat3(modelViewMatrix);
       `);
       sh.fragmentShader='varying vec3 eyeP,eyeRay;uniform float eyeClock,eyeOffset,eyeNight;uniform vec3 eyeSky;\n'+sh.fragmentShader
         .replace('#include <map_fragment>',`
           vec3 ray=normalize(eyeRay);
           vec2 uv=eyeP.xz-.13*ray.xz*smoothstep(.48,1.,eyeP.y);
           float r=length(uv),a=atan(uv.y,uv.x+.00001);
           float feather=1.-smoothstep(.016,.054,fwidth(r));
           float fibril=sin(a*37.+sin(13.*a)+11.*r)*sin(a*19.-7.*r);
           float stream=sin(15.*a+sin(a*6.)+5.*r);
           float width=max(.013,fwidth(r));
           float pupil=.276+.087*eyeNight;
           float iris=smoothstep(pupil-width,pupil+width,r)*(1.-smoothstep(.575,.70,r))*smoothstep(.38,.65,eyeP.y);
           vec3 pigment=mix(vec3(.192,.072,.021),vec3(.056,.023,.009),smoothstep(.32,.61,r));
           pigment*=(.86+feather*(.21*fibril+.15*stream))*(1.-.53*smoothstep(.16,.61,abs(uv.y)));
           float rim=exp(-45.*abs(r-pupil-.043));
           diffuseColor.rgb=mix(vec3(.003,.0024,.0018),pigment*(1.+rim*.49),iris);
           float phase=mod(eyeClock+eyeOffset,5.79);
           float sweep=smoothstep(.00,.079,phase)*(1.-smoothstep(.115,.247,phase));
           float lid=1.-smoothstep(.0,.095,.98+uv.y-sweep*2.);
           diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.037,.034,.023),lid*.93);
         `).replace('#include <aomap_fragment>',`#include <aomap_fragment>
           vec3 viewN=normalize(vViewPosition);
           vec3 reflected=inverseTransformDirection(reflect(-viewN,normal),viewMatrix);
           float windowLight=smoothstep(.03,.46,reflected.y);
           float fresnel=.027+.21*pow(1.-clamp(dot(viewN,normal),0.,1.),4.);
           float canopy=.75+.25*sin(reflected.z*14.+sin(reflected.x*12.));
           float glint=pow(max(0.,dot(reflected,normalize(vec3(.25,.95,.23)))),74.);
           reflectedLight.indirectSpecular*=.16;
           reflectedLight.directSpecular*=.33;
           reflectedLight.indirectSpecular+=eyeSky*(windowLight*canopy*fresnel*1.28+.39*glint)*(1.-.76*lid);
           reflectedLight.indirectDiffuse+=diffuseColor.rgb*eyeSky*.21;
         `);
     };
   });
   mount.add(body);mount.scale.setScalar([1.25,9.7,5.25,1][type]);
   mount.position.y=type===0?.055:0;
   const mixer=new THREE.AnimationMixer(body);
   const clips=src.animations.map(c=>mixer.clipAction(c));
   const parts=[];
   body.traverse(o=>{
     if(!o.isMesh)return;
     o.userData.visibility=g.userData;
     if(o.geometry.lods)parts.push([o,o.geometry.lods]);
   });
   // Add browsing motion to the neck without changing the planted feet.
   const neck=[];
   if(type===0)body.traverse(o=>{
     if(o.isBone&&/^Bone00[3-9]_/.test(o.name))neck.push([o,o.quaternion.clone()]);
   });
   let action=null,elapsed=0,level=0,browse=0;
   const radius=[26,17,10,13][type];
   g.updateMatrixWorld=function(force){if(this.visible)THREE.Group.prototype.updateMatrixWorld.call(this,force)};

   // Resolve joints once. Additive offsets are applied after imported actions
   // and removed before the next mixer sample, even for unkeyed bones.
   const bones=[];
   function joint(re){
     let o=null;
     body.traverse(n=>{if(n.isBone&&re.test(n.name))o=n});
     if(o)bones.push([o,o.quaternion.clone()]);
     return o;
   }
   const skull=joint([/^Bone\.?011_/,/^DEF-head_/,/^Skull_/,/^skull_/][type]);
   const jaw=joint([/^Bone\.?013_/,/^DEF-jaw_/,/^Mandible_/,/^jaw_/][type]);
   const eyeL=type===1?joint(/^DEF-eye\.?L_/):type===2?joint(/^Eye\.?L_/):null;
   const eyeR=type===1?joint(/^DEF-eye\.?R_/):type===2?joint(/^Eye\.?R_/):null;
   const axis=V3(0,1,0),inv=new THREE.Quaternion(),rot=new THREE.Quaternion();
   function offset(o,yaw,pitch){
     if(!o)return;
     o.parent.getWorldQuaternion(inv).invert();
     axis.set(0,1,0).applyQuaternion(inv);
     o.quaternion.premultiply(rot.setFromAxisAngle(axis,yaw));
     axis.set(Math.cos(g.rotation.y),0,-Math.sin(g.rotation.y)).applyQuaternion(inv);
     o.quaternion.premultiply(rot.setFromAxisAngle(axis,pitch));
   }
   let look=0,nod=0,gape=0,saccade=0,glance=0;
   const throat=type===1?joint(/^DEF-neck/):null;
   const animate=(dt,distance,speed,clip,feeding=false,a)=>{

     const d=distance/(radius*g.scale.x*(options.fast?.82:1));
     // Preserve the full facial mesh inside the close viewing distance.
     const target=d>(level>=4?3.32:3.85)?4:d>(level>=3?1.62:1.9)?3:
       d>(level>=2?.80:.94)?2:d>(level>=1?.43:.52)?1:0;
     if(level!==target){
       level=target;
       for(const [o,geos] of parts)o.geometry=geos[level];
     }
     elapsed+=dt;
     // Never quantize an on-screen pose to a lower frame rate than its translation.
     if(action&&!g.visible&&elapsed<.12)return;
     const next=clips[clip]||clips[0];
     if(action!==next){
       const strike=type===1&&clip===3;
       const fade=strike?.19:type===3?.72:.39;
       next.reset().setEffectiveWeight(1).play();
       next.time=strike?0:(i*.317%1)*next.getClip().duration;
       if(strike){next.setLoop(THREE.LoopOnce,1);next.clampWhenFinished=true}
       if(action){
         if(type===1&&(clip===1||clip===2)&&(action===clips[1]||action===clips[2]))
           next.time=(action.time/action.getClip().duration%1)*next.getClip().duration;
         action.fadeOut(fade);next.fadeIn(fade);
       }
       action=next;
     }
     if(neck.length)for(const [bone,q] of neck)bone.quaternion.copy(q);
     for(const [bone,q] of bones)bone.quaternion.copy(q);
     action.timeScale=speed;
     mixer.update(elapsed);
     for(const [bone,q] of bones)q.copy(bone.quaternion);
     if(neck.length){
       browse=lerp(browse,feeding?1:0,1-Math.exp(-elapsed*1.55));
       const tilt=browse*(.116+.009*Math.sin(3*mixer.time))+.005*Math.sin(mixer.time*1.34);
       for(const [bone,q] of neck){q.copy(bone.quaternion);bone.rotateX(tilt)}
     }
     const voice=type===1&&a?a.voiceTime:-1;
     // Two outward breaths separated by the low point in the recorded call.
     const first=voice>=0?smooth(.22,.68,voice)*(1-smooth(1.21,1.72,voice)):0;
     const second=voice>=0?smooth(1.59,1.95,voice)*(1-smooth(2.51,3.17,voice)):0;
     const resonance=first+second;
     const prepare=voice>=0?smooth(0,.24,voice)*(1-smooth(.24,.55,voice)):0;
     if(type===1&&a&&jaw){
       // Local +X closes the mandible. Keep the authored attack and run tracks.
       // Weight by clip so the same movement survives mixer crossfades.
       const inhale=.5+.5*Math.sin(mixer.time*2.28+i*1.7);
       const rest=clips[0].getEffectiveWeight()*(clips[0].isRunning()?1:0);
       const walk=clips[1].getEffectiveWeight()*(clips[1].isRunning()?1:0);
       const relax=(a.state==='watch'||a.state==='alert')?.038:.0;
       gape=lerp(gape,relax,1-Math.exp(-elapsed*5.5));
       const bias=(.051-.015*inhale-gape)*rest+(.063-.021*inhale-gape)*walk;
       const pulse=.016*Math.sin(voice*19.)+.011*Math.sin(voice*32.);
       jaw.rotateX(Math.min(bias,.211-2*Math.atan2(jaw.quaternion.x,jaw.quaternion.w))
          -.61*first-.48*second-resonance*pulse-.105*prepare);
     }
     if(a&&distance<64){
       const t=mixer.time+i*1.7;
       const alarm=a.state==='watch'||a.state==='alert'||a.state==='avoid'||a.state==='flee';
       const k=1-Math.exp(-elapsed*(alarm?6:3));
       const free=.092*Math.sin(t*1.21)+.047*Math.sin(t*2.45);
       const aim=a.focus?angDiff(Math.atan2(a.focus.x-g.position.x,a.focus.z-g.position.z),g.rotation.y):free;
       const limit=type===2?.14:type===0?.21:.39;
       look=lerp(look,clamp(aim,-limit,limit),k);
       const pitch=a.state==='watch'?(type===1?.19:type===0?.25:-.055):alarm?-.08:type===3?.14+.12*Math.sin(t*.74):0;
       nod=lerp(nod,pitch+.017*Math.sin(t*2.47)+.01*Math.sin(t*4.2),k);
       const lift=.087*first+.058*second-.039*prepare;
       if(throat&&voice>=0)offset(throat,0,-lift*.53);
       offset(skull,look,nod-lift);
       if(type!==1){
       const open=feeding?.043+.037*Math.sin(t*5.8):type===3&&alarm?.14:0;
       gape=lerp(gape,open,k);
       if(gape>.001)offset(jaw,0,gape);
       }
       if(eyeL&&eyeR&&distance<32){
         if(t>=saccade){saccade=t+.47+1.5*Math.abs(Math.sin(t*6.41));glance=.065*Math.sin(t*41)}
         const side=clamp(aim-look+glance,-.14,.14);
         offset(eyeL,side,.028*Math.sin(t*2));
         offset(eyeR,side,.028*Math.sin(t*2));
       }
     }
     elapsed=0;
   };
   const tmp=V3(0,0,0);
   animate.head=(out=V3())=>{
     if(eyeL&&eyeR)return eyeL.getWorldPosition(out).lerp(eyeR.getWorldPosition(tmp),.5);
     return skull?skull.getWorldPosition(out):g.localToWorld(out.set(0,[9,3.65,.91,.34][type],[6,4,1.7,1][type]));
   };
   return animate;
 }
 function beast(x,z,size,type,i){
   const g=group();
   g.scale.setScalar(size);g.position.set(x,groundH(x,z),z);
   const a={g,x,z,type,i,animate:attachRig(g,type,i),phase:i,yaw:type===0&&i>=4?1.16:i*2.4,panic:0,bite:0};
   // Decisions are staggered. Each animal remembers its own range and target.
   Object.assign(a,{clock:0,decision:0,goalX:x,goalZ:z,course:a.yaw,desired:0,
      rest:0,recover:0,strike:0,dwell:0,state:'roam',rand:rng(977+i*41+type*13)});
   a.lastPoint=V3();a.lastContact=-100;a.heardUntil=0;a.nextCall=0;a.voiceTime=-1;a.callStart=-20;
   animals.push(a);return a;
 }
 let populated=false;
 const nesting=group(), fliers=[];
 const roost=V3();
 function placeNest(){
   // Choose an integer mesh vertex. Every surrounding triangle within the
   // nest footprint must have a shallow grade, including the downslope edge.
   let best=Infinity;
   for(let z=1317;z>=1276;z--)for(let x=1498;x<=1528;x++){
     const d=coastDistRaw(x,z),y=heightRaw(x,z,d,lastIsle);
     if(y<26||d<18)continue;
     let relief=0;
     for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
       const v=coastDistRaw(x+i,z+j);
       relief=Math.max(relief,Math.abs(heightRaw(x+i,z+j,v,lastIsle)-y));
     }
     const score=relief*24+Math.abs(d-26)*.075+Math.hypot(x-1514,z-1300)*.09;
     if(score<best){best=score;roost.set(x,y,z)}
   }
 }
 function populate(){
   // Adult body lengths ~23 m, 12 m and 5 m in the game's metre scale.
   beast(157,-652,1.29,0,0);
   beast(10,-25,1.24,1,0);
   beast(197,-676,1.18,1,4);
   beast(-2090,-804,.97,2,0);
   beast(2095,-1361,1.16,0,7);
   const nest=new Geo();
   for(let i=0;i<48;i++){let a=i*2.4;limb(nest,V3(Math.sin(a),r()*.2,Math.cos(a)),V3(Math.sin(a+.82),r()*.23,Math.cos(a+.82)),.05,.024,5,lin(0x72512e),0)}
   for(let i=0;i<5;i++)ball(nest,.43*Math.sin(i*2.4),.18,.43*Math.cos(i*2.4),.14,.21,.15,0xd2be96);
   placeNest();
   grass.uniforms.uRoost.value.set(roost.x,roost.z);
   ball(nest,0,-.26,0,1.19,.33,1.12,0x48301d);
   mesh(nest.build(),organic,roost.x,roost.y+.04,roost.z,nesting);
   const g=group();g.scale.setScalar(1.18);
   fliers.push({g,big:true,x:1510,z:1329,lift:0,animate:attachRig(g,3,0)});
   populated=true;
 }
 // Reject bad steps ahead of time. Short probes run only during decisions,
 // with a final check over the actual displacement each frame.
 function walkable(kind,y,h,len){
   return h>(kind===2?-1.3:.52)&&Math.abs(h-y)<len*(kind===0?.32:kind===1?.45:.51)+.018;
 }
 function canFollow(a,yaw,h){
   const b=a.g.position,d=a.type===0?3.4:a.type===1?2.4:1.6;
   const x=Math.sin(yaw)*d,z=Math.cos(yaw)*d;
   const mid=groundH(b.x+x*.5,b.z+z*.5);
   return walkable(a.type,h,mid,d*.5)&&walkable(a.type,mid,groundH(b.x+x,b.z+z),d*.5);
 }
 // Bounded to local encounters and the existing decision cadence.
 const sightFrom=V3(),sightTo=V3();
 function sight(a,to,height){
   const from=a.animate.head(sightFrom);
   sightTo.copy(to);sightTo.y+=height;
   const dx=sightTo.x-from.x,dz=sightTo.z-from.z,dy=sightTo.y-from.y;
   const d2=dx*dx+dz*dz;
   if(d2<.01)return true;
   const n=Math.ceil(Math.sqrt(d2)*1.7);
   for(let j=1;j<n;j++){
     const u=j/n;
     if(groundH(from.x+dx*u,from.z+dz*u)+.09>from.y+dy*u)return false;
   }
   const x0=Math.floor((Math.min(from.x,to.x)-2)/TCELL),x1=Math.floor((Math.max(from.x,to.x)+2)/TCELL);
   const z0=Math.floor((Math.min(from.z,to.z)-2)/TCELL),z1=Math.floor((Math.max(from.z,to.z)+2)/TCELL);
   for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
     const trees=treeCell(i,j);
     for(let k=0;k<trees.length;k+=8){
       if(trees[k+6]>=forest.density)break;
       const x=trees[k]-from.x,z=trees[k+2]-from.z,u=(x*dx+z*dz)/d2;
       if(u<=0||u>=1)continue;
       const sp=SPEC[trees[k+5]],scale=trees[k+3],radius=sp.r*scale*.82;
       const y=from.y+dy*u-trees[k+1];
       if(y>=0&&y<(sp.palm?sp.palm.H:sp.H)*scale*.83&&
         (x-dx*u)**2+(z-dz*u)**2<radius*radius)return false;
     }
   }
   return true;
 }
 function warn(a){
   if(!a||a.type!==1||a.clock<a.nextCall||a.clock<a.strike||a.state==='pursue'||a.state==='withdraw')return;
   a.callStart=a.clock;a.nextCall=a.clock+15;a.warningUntil=a.clock+3.64;
   a.audioStart=fieldVoice.play('rex',a.animate.head(sightFrom),.97,.92);
   a.state='warning';a.desired=0;
 }
 function decide(a,observer,t){
   const {x,z,type,rand}=a,b=a.g.position,home=Math.hypot(b.x-x,b.z-z);
   const night=U.uNight.value>.45,croc=type===2,rex=type===1;
   let state='roam',dx=a.goalX-b.x,dz=a.goalZ-b.z;
   let speed=rex?1.15:croc?.55:.86;
   if(Math.hypot(dx,dz)<2||t>=a.dwell){
     const dir=TAU*rand(),radius=(croc?11:rex?26:20)*(.35+.65*rand());
     a.goalX=x+Math.sin(dir)*radius;a.goalZ=z+Math.cos(dir)*radius;
     dx=a.goalX-b.x;dz=a.goalZ-b.z;
     if(a.dwell)a.rest=t+(night&&!rex?9:3)+rand()*6;
     a.dwell=Math.max(t,a.rest)+14+rand()*13;
   }
   if(t<a.rest){state=croc?'bask':rex||night?'rest':'browse';speed=0}
   let other=null,gap=Infinity;
   for(const peer of animals){
     if(peer===a||peer.type===type||peer.type===2||croc)continue;
     const d=b.distanceTo(peer.g.position);
     if(d<gap){gap=d;other=peer}
   }
   if(other&&rex&&gap<54&&!sight(a,other.g.position,3.1))other=null;
   if(other&&!(t<a.warningUntil)){
     const v=other.g.position;
     if(rex&&gap<54&&t>a.recover&&home<61){
       dx=v.x-b.x;dz=v.z-b.z;
       const aligned=Math.abs(angDiff(Math.atan2(dx,dz),a.yaw))<.55;
       if(gap<9.6&&aligned){
         a.strike=t+2.9;a.recover=t+36+rand()*22;
       }else if(gap<23&&gap>9.3){state='pursue';speed=4.8}
       else {state='stalk';speed=gap<9.3?0:1.24}
     }else if(!rex&&gap<25&&other.recover<t){
       dx=b.x-v.x;dz=b.z-v.z;state=gap<19?'flee':'alert';speed=gap<19?1.74:0;
     }else if(rex&&t<a.recover&&gap<24){
       dx=b.x-v.x;dz=b.z-v.z;state='withdraw';speed=1.36;
     }
     if(!rex&&gap<12){dx=b.x-v.x;dz=b.z-v.z;speed=1.8;state='flee'}
   }
   if(home>(croc?14:rex?62:32)){
     dx=x-b.x;dz=z-b.z;state='return';speed=rex?1.55:croc?.62:1.03;
   }
   if(t<a.strike){state='display';speed=0}
   const d=observer?b.distanceTo(observer):Infinity;
   const closing=Number.isFinite(a.lastRange)?(a.lastRange-d)/Math.max(.1,t-a.lastSeen):0;
   a.lastRange=d;a.lastSeen=t;
   let challenge=false,remember=false;
   if(rex){
     const near=observer&&d<18&&home<64;
     const angle=near?Math.abs(angDiff(Math.atan2(observer.x-b.x,observer.z-b.z),a.yaw)):Math.PI;
     const visual=near&&(angle<1.98||d<3.2)&&sight(a,observer,player.swimming?.28:1.58);
     const heard=near&&d<3.4+Math.min(11,player.speed*1.8)&&player.speed>.6;
     if(visual){
       if(t-a.lastContact>2.3)a.noticed=t;
       a.lastContact=t;a.lastPoint.copy(observer);
     }else if(heard&&t-a.lastContact>.55){
       a.lastPoint.copy(observer);a.heardUntil=t+1.2;
     }
     challenge=visual&&t>=a.strike;
     remember=!visual&&observer&&home<64&&(t-a.lastContact<1.85||t<a.heardUntil)&&t>=a.strike;
     if(challenge||remember){
       dx=a.lastPoint.x-b.x;dz=a.lastPoint.z-b.z;
       if(challenge&&angle<.42&&d<12.8&&t-a.noticed>1.35)warn(a);
       state=challenge&&d>10.5&&t-a.noticed>4?'stalk':'watch';
       speed=state==='stalk'?.94:0;
     }
     if(t<a.warningUntil){state='warning';speed=0}
     a.focus=challenge||remember?a.lastPoint:['display','pursue','stalk'].includes(state)?other?.g.position:null;
   }else{
     if(observer&&d<(croc?4:8.8)+clamp(closing*.7,0,4)){
       a.panic=t+(croc?3.1:4.8);a.vigil=t+9;
     }
     if(observer&&t<a.panic){
       a.recover=Math.max(a.recover,t+6);
       dx=b.x-observer.x;dz=b.z-observer.z;state='avoid';speed=croc?1.04:1.65;
     }else if(d<(croc?8:17)+(t<a.vigil?6:0)&&['browse','bask','roam','rest'].includes(state)){
       state='watch';dx=observer.x-b.x;dz=observer.z-b.z;speed=0;
     }
     a.focus=state==='watch'?observer:state==='alert'?other?.g.position:null;
   }
   if(!game.started){state='rest';speed=0}
   let course=challenge||remember||speed||state==='stalk'||(state==='watch'&&Math.abs(angDiff(Math.atan2(dx,dz),a.yaw))>.38)?Math.atan2(dx,dz):a.yaw;
   if(speed){
     const h=groundH(b.x,b.z);
     if(!canFollow(a,course,h)){
       const turn=a.turn||((a.i+type)%2?1:-1);
       let found=false;
       for(const angle of [.62,-.62,1.28,-1.28,2.12,-2.12,Math.PI]){
         if(canFollow(a,course+turn*angle,h)){
           course+=turn*angle;a.turn=turn*Math.sign(angle);found=true;break;
         }
       }
       if(!found){speed=0;a.dwell=t}
       else speed*=.68;
     }
   }
   a.course=course;a.desired=speed;a.state=state;
 }
 const animalClip=new THREE.Frustum(),animalVP=new THREE.Matrix4(),animalBall=new THREE.Sphere();
 // A single conservative box is cheaper than skinning a hidden herd member.
 // The probe runs after opaque terrain. Never wait on a pending GPU result.
 const probeBox=new THREE.BoxGeometry(2,2,2);
 const probeMat=new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false,fog:false});
 const glProbe=renderer.getContext(),sampleTarget=glProbe.ANY_SAMPLES_PASSED_CONSERVATIVE;
 const probes=[],probeByGroup=new WeakMap();
 function createProbe(){
   const box=new THREE.Mesh(probeBox,probeMat);
   box.visible=false;box.frustumCulled=false;box.renderOrder=115;scene.add(box);
   const test={box,eye:V3(),center:V3(),rot:new THREE.Quaternion(),query:null,pending:false,active:false,hidden:false,deadline:0};
   probes.push(test);
   box.onBeforeRender=(r,world,cam)=>{
     if(cam!==camera||test.pending)return;
     if(!test.query)test.query=glProbe.createQuery();
     if(!test.query)return;
     test.eye.copy(cam.position);test.rot.copy(cam.quaternion);test.center.copy(box.position);
     glProbe.beginQuery(sampleTarget,test.query);test.active=true;
   };
   box.onAfterRender=()=>{
     if(!test.active)return;
     glProbe.endQuery(sampleTarget);test.active=false;test.pending=true;
   };
   return test;
 }
 renderer.domElement.addEventListener('webglcontextrestored',()=>{
   for(const q of probes){q.query=null;q.active=q.pending=q.hidden=false}
 });
 function blockedByLand(g,p,center,radius,inView){
   let q=probeByGroup.get(g);if(!q){q=createProbe();probeByGroup.set(g,q)}
   const now=U.uTime.value;
   q.box.visible=false;
   if(q.pending&&glProbe.getQueryParameter(q.query,glProbe.QUERY_RESULT_AVAILABLE)){
     q.hidden=!glProbe.getQueryParameter(q.query,glProbe.QUERY_RESULT);
     q.pending=false;q.deadline=now+(q.hidden?0:.08);
   }
   if(!inView||options.mirror||p.distanceToSquared(center)<(radius*2.15)**2){q.hidden=false;return false}
   if(q.eye.distanceToSquared(p)>2.25||q.center.distanceToSquared(center)>1||
      Math.abs(q.rot.dot(camera.quaternion))<.9998)q.hidden=false;
   if(!q.pending&&now>=q.deadline){
     q.box.position.copy(center);q.box.scale.setScalar(radius+1.4);q.box.visible=true;
   }
   return q.hidden;
 }
 function showAnimal(g,type,p){
   const scale=g.scale.x;
   const center=animalBall.center.copy(g.position);
   center.y+=[6,2,.6,0][type]*scale;
   animalBall.radius=[17,8.8,4.25,9][type]*scale+1.2;
   const inside=options.mirror||animalClip.intersectsSphere(animalBall);
   const inView=inside&&!blockedByLand(g,p,center,animalBall.radius,inside);
   // Off-camera animals may still cast into the camera's local shadow map.
   const cast=options.shadows&&Math.hypot(p.x-center.x,p.z-center.z)<(qualityIndex===2?97:78)+animalBall.radius;
   g.visible=inView||cast;
   g.userData.shadowOnly=!inView;
   g.userData.bound=animalBall.radius;
 }
 function roam(dt,t,p){
   camera.updateMatrixWorld();
   animalClip.setFromProjectionMatrix(animalVP.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
   for(const q of probes)q.box.visible=false;
   const observer=game.started&&!drone.on?player.pos:null;
   for(const a of animals){
     const {g,x,z,type,i}=a,b=g.position;
     const near=p.distanceTo(b);
     g.visible=options.dinosaurs&&near<206;
     if(!g.visible)continue;
     const now=a.clock+=dt;
     if(now>=a.decision){
       decide(a,observer,now);
       a.decision=now+(near<32?.15:near<86?.28:.61)+.042*a.rand();
     }
     if(type===1){
       const elapsed=now-a.callStart;
       a.voiceTime=elapsed<3.64?(a.audioStart!=null&&audio.ctx?.state==='running'?
         Math.max(0,audio.ctx.currentTime-a.audioStart):elapsed)*.92:-1;
       if(a.voiceTime>3.32)a.voiceTime=-1;
     }
     const rate=type===0?.44:type===1?1.12:.94;
     const deflect=angDiff(a.course,a.yaw);
     const targetSpeed=a.desired*(1-smooth(.35,1.24,Math.abs(deflect)));
     a.pace=lerp(a.pace||0,targetSpeed,1-Math.exp(-dt*(type===0?2.25:4.1)));
     if(a.pace<.017)a.pace=0;
     const deltaYaw=clamp(deflect,-dt*rate,dt*rate);
     a.yaw+=deltaYaw;
     // Use short alternating steps during a pivot instead of sliding locked feet.
     const pivot=Math.abs(deltaYaw)/Math.max(.001,dt)*(type===0?1.06:type===1?.52:.29);
     let speed=a.pace;
     const oldX=b.x,oldZ=b.z,step=speed*dt;
     const nx=oldX+Math.sin(a.yaw)*step,nz=oldZ+Math.cos(a.yaw)*step;
     const base=groundH(oldX,oldZ);
     let h=step?groundH(nx,nz):base;
     if(walkable(type,base,h,step)){b.x=nx;b.z=nz}
     else {h=base;speed=a.pace=0}
     const running=smooth(1.1,4.6,speed);
     const walking=smooth(.048,.39,speed);
     const stance=type===1?.613-.125*running:type===0?.695-.05*running:.64;
     const stride=(type===1?.38+.217*running:type===2?.245:.435+.138*running)*g.scale.x;
     const advance=Math.hypot(b.x-oldX,b.z-oldZ);
     const gait=Math.max(speed,pivot);
     a.phase+=Math.PI*stance*Math.max(advance,dt*pivot)/stride;
     const radius=(type===0?2.1:type===1?.64:1.25)*g.scale.x,ax=Math.sin(a.yaw)*radius,az=Math.cos(a.yaw)*radius;
     const frontH=groundH(b.x+ax,b.z+az),backH=groundH(b.x-ax,b.z-az);
     const level=near<48?(frontH+backH)*.5:groundH(b.x,b.z);
     const target=Math.max(type===2?-.58:-10,level)-(type===1?.075:.016);
     b.y=Math.abs(b.y-target)>.31?target:lerp(b.y,target,1-Math.exp(-dt*16));
     const tilt=type===2?0:clamp(Math.atan2(backH-frontH,2*radius),-.29,.29);
     const pitch=lerp(g.rotation.x,tilt,1-Math.exp(-dt*9)),roll=walking*(type===1?.024:.015)*Math.sin(a.phase-.53);
     g.rotation.set(pitch,a.yaw,roll,'YXZ');
     const swimming=type===2&&h<-.17;
     // Hysteresis prevents walk / idle jitter. Speed is calibrated to the
     // planted toe velocity of each clip before scaling the animal.
     const clip=type===1?(a.state==='display'?3:gait<(a.clip===0?.29:.15)?0:speed>(a.clip===2?2.1:2.65)?2:1):
       type===2?(swimming?3:gait>.16?2:a.state==='watch'?1:0):0;
     a.clip=clip;
     const rateScale=type===0?clamp(gait/(.81*g.scale.x),0,1.8):
       type===1&&clip===3?1.37:
       clip===0||type===2&&clip===1?1:
       clamp(gait/((type===2?(clip===3?.88:.662):clip===2?4.21:1.086)*g.scale.x),.14,1.96);
     showAnimal(g,type,p);
     a.animate(dt,near,rateScale,clip,a.state==='browse',a);
     if(options.tracks&&near<24&&a.foot!==Math.floor(a.phase/Math.PI)){
       a.foot=Math.floor(a.phase/Math.PI);const side=a.foot%2?.41:-.41;
       grassTrails.press(b.x,b.z,type?.69:1.42);deform.dent(b.x+side*Math.cos(a.yaw),b.z-side*Math.sin(a.yaw),type?.12:.32,.045);
     }
   }
   for(const [i,a] of fliers.entries()){
     const {g,big,x,z}=a;g.visible=(big?(expedition||options.dinosaurs):options.wildlife)&&Math.hypot(p.x-x,p.z-z)<290;
     if(!g.visible)continue;
     const spooked=game.started&&p.distanceTo(g.position)<15;
     a.lift=lerp(a.lift,spooked?1:0,1-Math.exp(-dt*(spooked?2.2:.22)));
     a.orbit=(a.orbit??(t*.175+i))+dt*(.175+.042*a.lift);
     const q=a.orbit,radius=32+7*Math.cos(.41*q),pitch=Math.sin(.84*q);
     const px=x+Math.sin(q)*radius,pz=z+Math.cos(q)*radius*.82;
     const deck=Math.max(groundH(x,z)+13,groundH(px,pz)+10,groundH(px+7*Math.cos(q),pz-7*Math.sin(q))+9);
     a.height=a.height===undefined?deck:lerp(a.height,deck,1-Math.exp(-dt*1.82));
     g.position.set(px,Math.max(groundH(px,pz)+5,a.height+a.lift*7+pitch*2),pz);
     const dr=-2.87*Math.sin(.41*q),vx=radius*Math.cos(q)+dr*Math.sin(q),vz=.82*(dr*Math.cos(q)-radius*Math.sin(q));
     a.pace=Math.hypot(vx,vz)*(.175+.042*a.lift);
     a.yaw=Math.atan2(vx,vz);
     g.rotation.set(-.06*Math.cos(.84*q)-.16*a.lift,a.yaw,-.24+.13*Math.cos(q)-.19*a.lift,'YXZ');
     const flap=a.lift>.24||Math.sin(t*.53+i)>.34;
     a.state=a.lift>.24?'flee':flap?'flap':'glide';
     showAnimal(g,3,p);
     a.animate(dt,p.distanceTo(g.position),.92+.22*a.lift,flap?3:4,false,a);
   }
 }

 const falls=group(),drift=group();
 // A single shallow surface, submerged at both banks. Local coordinates advect
 // the small waves along the bends instead of scrolling across the terrain.
 const streamSections=[];
 const sw=80,sh=4096,flowMap=new Uint8Array(sw*sh*4);
 for(let i=0;i<flowMap.length;i+=4)flowMap[i]=128;
 const obstacleTex=new THREE.DataTexture(flowMap,sw,sh,THREE.RGBAFormat);
 obstacleTex.magFilter=obstacleTex.minFilter=THREE.LinearFilter;
 // Each exposed rock writes its own bow, accelerated side jets and a pair of
 // trailing shear lines into one shared map indexed by channel coordinates.
 function obstacle(v,offset,R){
   const first=Math.max(0,Math.floor((v+10-2.8*R)*6));
   const last=Math.min(sh-1,Math.ceil((v+10+8.5*R)*6));
   for(let j=first;j<=last;j++){
     const z=((j+.5)/6-10-v)/R;
     for(let i=0;i<sw;i++){
       const x=((i+.5)/8-5-offset)/R,ax=Math.abs(x),d=Math.hypot(x,z);
       // Cross-channel component of flow around a cylinder. Split on
       // approach, accelerate along the shoulders, close in the lee.
       const r2=Math.max(1,x*x+z*z);
       const push=clamp(-2.35*x*z/(r2*r2),-1,1)*(1-smooth(2,3.6,d));
       const rise=Math.exp(-((d-1.07)**2)*13)*(1-smooth(-.84,.14,z));
       const sides=Math.exp(-((ax-1.12)**2)*9-z*z*.84);
       const lee=smooth(.03,1.38,z)*(1-smooth(1.05,5.4,z));
       const trail=lee*Math.exp(-((ax-1.05+.17*z-.16*Math.sin(z*1.7+v))**2)*7.3);
       const eddy=lee*Math.exp(-x*x*1.6);
       const k=(j*sw+i)*4;
       if(Math.abs(push)*126>Math.abs(flowMap[k]-128))flowMap[k]=128+clamp(push,-1,1)*126;
       flowMap[k+1]=Math.max(flowMap[k+1],255*rise);
       flowMap[k+2]=Math.max(flowMap[k+2],255*Math.min(1,trail+.58*sides));
       flowMap[k+3]=Math.max(flowMap[k+3],255*eddy);
     }
   }
 }
 // Reuse the near-shore simulation instead of allocating a second pair of targets.
 const fordUniforms={surfaceWave:waterUniforms.uRipple,waveOrigin:waterUniforms.uRipCenter,waveRes:waterUniforms.uRipRes};
 // Sediment with loose clasts, fine sand and gravel bars. The three
 // channels encode relief, mineral warmth and exposed stone coverage.
 function gravelField(){
   const n=512,data=new Uint8Array(n*n*4),rand=rng(329);
   for(let k=0;k<data.length;k+=4){
     data[k]=104+rand()*42;data[k+1]=114+rand()*35;data[k+3]=255;
   }
   function pebble(cx,cy,a){
     const b=a*(.38+.56*rand()),rot=rand()*3.14,cs=Math.cos(rot),sn=Math.sin(rot);
     const shade=rand()*121+74,warm=rand()*213+19,skew=rand()*.44-.22;
     const lim=Math.ceil(a*1.4);
     for(let y=-lim;y<=lim;y++)for(let x=-lim;x<=lim;x++){
       const u=(x*cs+y*sn)/a,v=(y*cs-x*sn)/b;
       const d=u*u+v*v*(1+skew*u)+.12*u*v;
       if(d>1.52)continue;
       const k=(((cy+y)&511)*n+((cx+x)&511))*4;
       if(d>1){data[k]*=.77+.22*(d-1)*2;continue}
       const h=Math.sqrt(1-d);
       data[k]=clamp(shade*(.56+.54*h+.19*u-.18*v)+rand()*13,0,255);
       data[k+1]=warm;data[k+2]=Math.round(h*255);
     }
   }
   for(let i=0;i<3850;i++)pebble(rand()*n|0,rand()*n|0,.8+rand()**4*2.1);
   for(let i=0;i<91;i++){
     const x=n*rand(),y=n*rand(),r=9+rand()*38;
     for(let j=0;j<29;j++){
       const t=rand()*6.283,d=rand()*r;
       pebble(Math.round(x+.67*Math.cos(t)*d),Math.round(y+Math.sin(t)*d),1.45+rand()**3*7.8);
     }
   }
   for(let i=0;i<68;i++)pebble(rand()*n|0,rand()*n|0,3+rand()**2*13);
   const tex=new THREE.DataTexture(data,n,n,THREE.RGBAFormat);
   tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.generateMipmaps=true;
   tex.minFilter=THREE.LinearMipmapLinearFilter;tex.magFilter=THREE.LinearFilter;tex.needsUpdate=true;return tex;
 }
 const film=new THREE.ShaderMaterial({uniforms:{riverSky:U.uSkyCube,gritMap:{value:gravelField()},projectScene:waterUniforms.uScreenProjection,detailed:{value:1},obstacles:{value:obstacleTex},...contacts,...fordUniforms,back:waterUniforms.uSceneColor,zBuf:waterUniforms.uSceneDepth,screen:waterUniforms.uRes,
   nearZ:waterUniforms.uNear,farZ:waterUniforms.uFar,uTime:U.uTime,uNoise:U.uNoise,uSunDir:U.uSunDir,uNight:U.uNight,uSunCol:U.uSunCol},
   transparent:true,depthWrite:false,side:THREE.DoubleSide,
   vertexShader:`varying vec3 P,N; varying vec2 flow;attribute float bend; varying float slopeX;
   uniform sampler2D surfaceWave,uNoise,obstacles;uniform vec2 waveOrigin;uniform float uTime;
   void main(){
     P=position;N=normal;flow=uv;slopeX=bend;
     vec2 w=(P.xz-waveOrigin)/24.+.5;
     float f=1.-smoothstep(.39,.49,max(abs(w.x-.5),abs(w.y-.5)));
     if(f>.0)P.y+=f*textureLod(surfaceWave,w,0.).r*.63;
     vec4 rock=textureLod(obstacles,vec2(.5+flow.x*.1,(flow.y+10.)*6./4096.),0.);
     P.y+=.052*rock.g-.018*rock.a+.017*rock.b*sin(11.*flow.y-uTime*8.+rock.r*3.);
     float chute=smoothstep(.04,.23,abs(N.z));
     P.y+=(.017+.028*chute)*(textureLod(uNoise,vec2(uv.x*.27,uv.y*.16-uTime*.135),0.).b-.5);
     gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
   }`,
   fragmentShader:CONTACT_GLSL+`varying vec3 P,N;varying vec2 flow;uniform sampler2D surfaceWave,obstacles;uniform vec2 waveOrigin;uniform float waveRes;
   uniform vec2 screen;
   uniform samplerCube riverSky;uniform sampler2D back,zBuf,gritMap;uniform mat4 projectScene; uniform float detailed;varying float slopeX;
   uniform float nearZ,farZ;
   float sceneDepth(vec2 tc){
     return nearZ*farZ/(farZ-texture2D(zBuf,tc).x*(farZ-nearZ));
   }
   uniform float uNight,uTime;uniform vec3 uSunDir,uSunCol;uniform sampler2D uNoise;
   void main(){
     vec3 eye=cameraPosition-P; float dist=length(eye);eye/=dist;
     vec2 tc=gl_FragCoord.xy/screen;
     float z=1./gl_FragCoord.w;
     float depth=max(0.,sceneDepth(tc)-z);
     if(depth<.0001||dist>=216.)discard;
     float riffle=smoothstep(.048,.27,abs(N.z));
     vec4 rock=texture2D(obstacles,vec2(.5+flow.x*.1,(flow.y+10.)*6./4096.));
     float split=(rock.r-.502)*2.;
     vec2 along=normalize(vec2(slopeX,1.));
     vec2 across=vec2(along.y,-along.x);
     // Drift two overlapping patches through the local velocity field.
     // Each patch resets only when its contribution has fallen to zero.
     float mid=1.-smoothstep(.35,1.96,abs(flow.x));
     float speed=(.43+.35*mid+.42*riffle)*(1.-.61*rock.g+.42*rock.b-.83*rock.a);
     vec2 current=vec2(.69*split,speed);
     float cycle=uTime*.76;
     vec2 age=fract(vec2(cycle,cycle+.5))-.5;
     float fade=abs(age.x)*2.;
     vec2 drift=flow-vec2(0.,.56*uTime);
     vec2 relative=(current-vec2(0.,.56))/.76;
     vec2 q=(drift-relative*age.x)*vec2(.64,.42);
     vec2 q2=(drift-relative*age.y)*vec2(.64,.42)+vec2(.38,.17);
     vec3 swell=texture2D(uNoise,drift*vec2(.14,.083)).bag-.5;
     vec4 patchNoise=mix(texture2D(uNoise,q+swell.rg*.19),texture2D(uNoise,q2+swell.rg*.19),fade);
     vec3 r=patchNoise.abg-.5;
     vec3 n=normalize(vec3(0.,1.,abs(N.z)*.59)+vec3(r.x+swell.x,0.,r.y+swell.y)*(.095+.13*riffle));
     vec2 w=(P.xz-waveOrigin)/24.+.5;
     float f=1.-smoothstep(.36,.485,max(abs(w.x-.5),abs(w.y-.5)));
     float churn=0.;
     vec3 pressure=vec3(0.);
     if(f>.001){
       pressure=contactAt(P.xz,uTime,along*speed+across*current.x);
       vec2 e=vec2(1./waveRes,0.);
       vec2 slope=vec2(texture2D(surfaceWave,w+e).r-texture2D(surfaceWave,w-e).r,
         texture2D(surfaceWave,w+e.yx).r-texture2D(surfaceWave,w-e.yx).r)*(waveRes/48.);
       n.xz-=clamp(slope*1.28,vec2(-.49),vec2(.49))*f;
       n.xz+=pressure.xy;
       churn=f*smoothstep(.065,.54,length(slope));

     }
     // The narrowest runs fold into faster ripples at the lip of a pool.
     float band=1.-smoothstep(6.,26.,dist);
     float fan=sin(15.*drift.y+2.7*flow.x+5.*swell.x+split*1.8+3.*r.y);
     float capillary=sin(32.*drift.y-11.*flow.x+7.*swell.y+6.*r.z);
     float fold=sin(12.*flow.y+split*3.+3.8*r.z+2.7*swell.x);
     n.xz+=along*((.013+.053*riffle)*fan+.011*capillary*band+.128*rock.g+.086*rock.b*fold);
     n.xz+=across*(.086*split+.22*rock.a*r.x+.078*rock.b*fan);
     n.xz+=r.xy*(rock.b+.42*rock.a)*.22;
     n=normalize(n);
     float grazing=pow(1.-clamp(dot(eye,n),0.,1.),3.2);
     vec3 reflected=reflect(-eye,n);
     float canopy=texture2D(uNoise,reflected.xz*.78+P.xz*.027).b;
     float gap=smoothstep(.46,.76,canopy+.13*swell.x);
     float light=(1.-.93*uNight)*(.54+.46*smoothstep(-.04,.38,uSunDir.y));
     float shine=pow(max(dot(reflect(-eye,n),uSunDir),0.),175.);
     vec2 bubble=patchNoise.rg;
     float streak=smoothstep(.49,.76,bubble.x*.51+bubble.y*.49+.18*r.y+.19*swell.x);
     float crest=smoothstep(.14,.96,fold+.41*r.x);
     float white=.14*churn+(.095*riffle+.145*rock.g+.285*rock.b+.028*rock.a)*streak;
     white+=crest*(.13*rock.g+.044*rock.b)*smoothstep(.2,.65,bubble.y);
     // Read the actual bed through a shallow refracting surface. Reject displaced
     // samples in front of the water so foreground stones never smear into it.
     vec2 distortion=(mat3(viewMatrix)*vec3(-n.x,0.,-n.z)).xy*vec2(screen.y/screen.x,1.);
     vec2 through=tc+distortion*min(.098,.49*min(.72,depth)/max(1.,z));
     if(sceneDepth(through)<z)through=tc;
     vec3 bedLight=texture2D(back,through).rgb;
     float column=clamp(depth*max(.12,eye.y),0.,.93);
     // The bed stays fixed as the viewer moves. Only the refracted ray
     // and shallow bands of focused light slide over its surface.
     vec3 ray=refract(-eye,n,.751);
     vec2 bed=P.xz+ray.xz*column/max(.27,-ray.y);
     float fine=(1.-smoothstep(8.,33.,dist))*smoothstep(.01,.095,depth);
     vec3 deposits=texture2D(uNoise,bed*vec2(.17,.103)).bag;
     vec2 anchor=bed+.13*(deposits.rg-.5);
     vec3 grain=texture2D(gritMap,anchor*.254).rgb;
     vec3 sand=texture2D(gritMap,mat2(.39,-.35,.35,.39)*anchor).rgb;
     float luminous=dot(bedLight,vec3(.25,.66,.09));
     float bar=smoothstep(.31,.69,deposits.x+.29*(deposits.z-.5));
     vec3 clast=mix(sand,grain,.11+.84*bar);
     vec3 quartz=mix(vec3(.71,.82,.78),vec3(1.24,1.,.66),clast.g);
     vec3 sediment=mix(vec3(.73,.63,.45),vec3(1.17,.98,.71),deposits.y);
     float glimmer=smoothstep(.21,.4,r.x+.56*swell.y)*smoothstep(.31,.75,deposits.g);
     vec3 wetBed=mix(sediment,quartz,.29+.7*clast.b)*(.22+clast.r*1.54)*(1.08*luminous+.019*light);
     bedLight=mix(bedLight,wetBed,fine*.86)*(1.+.34*glimmer*fine);
     vec3 absorb=exp(-min(2.6,depth)*vec3(.62,.39,.48));
     vec3 clear=bedLight*absorb+vec3(.013,.027,.018)*light*(1.-absorb);
     float overhead=smoothstep(.03,.87,reflected.y);
     vec3 skyLight=textureLod(riverSky,normalize(vec3(reflected.x,abs(reflected.y)+.02,reflected.z)),1.7).rgb;
     vec3 sky=mix(light*vec3(.015,.031,.013),skyLight,(.12+.7*overhead)*(.22+.78*gap));
     vec3 refl=sky;
     if(detailed>.5 && dist<35. && reflected.y>.01 && grazing>.002){
       vec4 origin=projectScene*vec4(P,1.);
       vec4 delta=projectScene*vec4(reflected,0.);
       for(int j=1;j<=6;j++){
         float stepT=float(j)*1.5-.39;
         vec4 p=origin+delta*(.079*stepT+.077*stepT*stepT);
         vec2 uv=p.xy/max(.01,p.w)*.5+.5;
         float border=max(abs(uv.x-.5),abs(uv.y-.5));
         if(border>.496||p.w<.3)break;
         float dz=p.w-sceneDepth(uv);
         if(dz>.0&&dz<.12+.21*stepT){
           float valid=smoothstep(.002,.023,grazing)*(1.-smoothstep(.39,.493,border))*(1.-smoothstep(20.,35.,dist));
           refl=mix(refl,textureLod(back,uv,0.).rgb,.88*valid);
           break;
         }
       }
     }
     float fresnel=clamp(.035+.86*grazing+.048*churn+.021*rock.b,0.,.95);
     float bubbles=(.41*pressure.z+.13*churn)*smoothstep(.43,.79,r.x+.52);
     float glint=pow(max(dot(reflected,uSunDir),0.),630.);
     vec3 color=mix(clear,refl,fresnel)+uSunCol*(.27*shine+1.22*glint)*light+light*vec3(.91,.96,1.)*bubbles;
     color=mix(color,vec3(.51,.56,.55)*light,white*.72);
     float cover=(1.-smoothstep(632.,645.,flow.y))*smoothstep(.0,.09,depth)*(1.-smoothstep(100.,216.,dist));
     gl_FragColor=vec4(color,cover);
   }`});
 film.forceSinglePass=true;
 // Breaks in exposed beds, not an even scattering over the whole run.
 // Positions are along-channel metres, bank side and size of the outcrop.
 const bars=[[-6,-1,1.19],[-3,1,.77],[1.6,-1,.74],[5.6,1,.82],[11,-1,.58],[22,1,.93],[40,-1,.81],[49,1,.55],[72,1,.82],[101,-1,.66],[132,1,.76],[149,-1,.71],[164,1,1.05],[192,1,.65],[229,-1,.98],[254,1,.57],[288,-1,.73],[331,1,.92],[363,1,.61],[390,-1,.81],[424,1,.63],[466,-1,.91],[532,1,.53],[570,1,.75],[601,-1,.56]];
 const ledges=[[-4.2,-.21,.49],[1.42,.25,.61],[3.14,-.55,.44],[6.55,.08,.53],[7.31,.61,.28],[11.7,-.38,.4],[22.9,.22,.56],[39.6,-.34,.65],[43.4,.38,.41],[72.3,-.48,.53],[102,.21,.49],[149,-.22,.59],[163,.48,.62],[230,.2,.75],[331,-.42,.71],[467,.04,.69],[571,.26,.67]];
 // Fluvially worn cobbles. Low, convex upper surfaces merge into irregular
 // shoulders. Smaller pieces at the tail use the existing cheap pebble mesh.
 function waterworn(seed){
   const geo=new THREE.SphereGeometry(1,15,10),pos=geo.attributes.position;
   const colors=new Float32Array(pos.count*3);
   const rounded=(v,p)=>Math.sign(v)*Math.pow(Math.abs(v),p);
   for(let i=0;i<pos.count;i++){
     const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
     const fold=noise3(x*1.32+seed,y*1.27,z*1.94)-.5;
     const detail=noise3(x*3.5,y*4+seed,z*3.5)-.5;
     const scale=1+.17*fold+.063*detail;
     const cap=rounded(y,.72)*.735-.074*x+.045*z+.09*fold;
     pos.setXYZ(i,rounded(x,.81)*scale+.103*z*y+.087*y,cap,rounded(z,.84)*scale+.114*x*y);
     colors.set([.66+.12*fold,.58+.13*fold,.47+.12*detail],i*3);
   }
   geo.setAttribute('color',new THREE.BufferAttribute(colors,3));geo.computeVertexNormals();return geo;
 }
 const roundedStones=[waterworn(3),waterworn(12),waterworn(23)];
 const pick=rng(40573);
 function courseMesh(start,steps,across,rows){
    const bed=new THREE.PlaneGeometry(1,1,across,rows);
    const va=bed.attributes.position,uv=bed.attributes.uv;const turn=new Float32Array(va.count);bed.setAttribute("bend",new THREE.BufferAttribute(turn,1));
    for(let i=0;i<va.count;i++){
      const v=start+steps*(1-uv.getY(i)),a=2*uv.getX(i)-1,dx=a*(runWidth(v)+.83);
      va.setXYZ(i,420+riverCentre(v)+dx,runLevel(v),v-800);
      uv.setXY(i,dx,v);turn[i]=(riverCentre(v+.55)-riverCentre(v-.55))/1.1;
    }
    bed.computeVertexNormals();
    const m=new THREE.Mesh(bed,film);m.renderOrder=2;fxScene.add(m);return m;
 }
 for(let start=-9;start<647;start+=48){
   const len=Math.min(48,647-start);
   const stones=new Geo(),grit=new Geo();let ns=0,ng=0;
   function place(v,dx,w,tall,embedded,granule=false){
     const x=420+riverCentre(v)+dx,z=v-800,water=runLevel(v);
     const base=groundH(x,z);
     const mid=base+embedded;
     const aspect=.69+.27*pick();
     const rot=new THREE.Euler(.04+pick()*.22,.86+.43*pick()+.51*Math.sin(v*.16),-.08-.2*pick());
     const tint=lin([0xb1a68c,0xc2b395,0x998f73,0x8d8469,0x968568][pick()*5|0]);
     (granule?grit:stones).add((granule?rockSm:roundedStones)[pick()*3|0],M4(V3(x,mid,z),rot,V3(w,tall,w*aspect)),tint,0);
     if(granule)ng++;else ns++;
     const above=mid+.72*tall-water;
     if(above>-.035&&mid-.8*tall<water&&Math.abs(dx)<runWidth(v)+.42&&w>.14){
       const width=w*Math.sqrt(Math.max(.09,1-((mid-water)/(.82*tall))**2));
       obstacle(v,dx,Math.max(.145,width*.97));
     }
   }
   for(const [v,side,size] of bars){
     if(v<start||v>=start+len)continue;
     const axis=side*(runWidth(v)+.06);
     // One stratum leaning out of the bank, grading to a gravel tail.
     for(let j=0;j<5;j++){
       const u=(j-1.7)*.59*size;
       const w=size*(.49+.35*pick())*(1-.09*Math.abs(j-2));
       place(v+u,axis+side*(.44*u-.27),w,w*(.48+.36*pick()),-.07);
     }
     for(let j=0;j<32;j++){
       const t=pick(),at=v+size*(t*4.3-.76);
       const width=runWidth(at);
       const w=size*(.057+.26*pick()**2)*(1-.52*t);
       place(at,side*(width-.4+pick()*.94-.24*t),w,w*(.4+.57*pick()),.004,true);
     }
   }
   for(const [v,dx,w] of ledges){
     if(v<start||v>=start+len)continue;
     const y=groundH(420+riverCentre(v)+dx,v-800);
     const relief=runLevel(v)-y;
     place(v,dx,w*1.12,(relief+w*.27)/.72,0);
     for(let j=0;j<7;j++){
       const u=pick(),size=w*(.15+.48*pick()**2)*(1-.56*u);
       place(v+w*(.42+u*2.65),dx+w*(.12+(pick()-.5)*1.72),size,size*.7,.033,true);
     }
   }
   if(start<0){
      // Undercut spring lip with a dark wet seam below the bedding plane.
      place(-7.8,-.72,1.57,.93,-.21);place(-7.4,.87,1.17,.82,-.28);
      place(-7.78,.16,1.22,.46,.26);
   }
   const slab=ns?mesh(stones.build(),rockMat,0,0,0,falls):null;
   const gravel=ng?mesh(grit.build(),rockMat,0,0,0,falls):null;
   if(slab)slab.castShadow=false;if(gravel)gravel.castShadow=false;
   const near=courseMesh(start,len,14,len*6),far=courseMesh(start,len,4,len*2);
   streamSections.push({near,far,slab,gravel,start,end:start+len});
 }
 obstacleTex.needsUpdate=true;
 const points=(n,col,size,parent)=>{
   const buf=new THREE.BufferGeometry();buf.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3));
   const mat=new THREE.PointsMaterial({color:col,size,transparent:true,depthWrite:false,opacity:n>100?.28:.44});
   mat.onBeforeCompile=sh=>sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>','diffuseColor.a*=1.-smoothstep(.05,.49,length(gl_PointCoord-.5));');
   const obj=new THREE.Points(buf,mat);
   obj.frustumCulled=false;parent.add(obj);return buf.attributes.position
 };
 const dust=points(84,0xffe8af,.022,drift);
 const insects=new THREE.InstancedMesh(sphere,lit(new THREE.MeshStandardMaterial({roughness:.75})),78);
 insects.frustumCulled=false; insects.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
 const bugColors=[0x59a1c1,0xcf8135,0xf4e59e,0x29321e].map(v=>new THREE.Color(v));
 const bugPose=new THREE.Object3D(),partPose=new THREE.Object3D(),bugMatrix=new THREE.Matrix4();
 insects.count=0;scene.add(insects);
 function drawBugPart(x,y,w,h,l,c){
   partPose.position.set(x,y,0);partPose.scale.set(w,h,l);partPose.updateMatrix();
   insects.setMatrixAt(insects.count,bugMatrix.multiplyMatrices(bugPose.matrix,partPose.matrix));
   insects.setColorAt(insects.count++,bugColors[c]);
 }
 const thicket=group();let built=false;
 function grow(){
  for(const [cx,cz] of [[0,0],[172,-650],[420,-780],[-2080,-800],[2080,-1350],[1510,1310]]){
   const B=new Geo();
   for(let i=0;i<52;i++){
     const x=cx+84*(r()-.5),z=cz+84*(r()-.5),y=groundH(x,z);
     if(y<.3||coastD(x,z)<15)continue;
     if(i%8===0){continue;
     }else for(let j=0;j<6;j++){
       const u=x+r(),v=z+r(),h=groundH(u,v),f=h+.31+r()*.42;
       limb(B,V3(u,h,v),V3(u+.06,f,v),.009,.004,3,lin(0x62652d),0);
       ball(B,u+.06,f,v,.041,.032,.045,i%2?0xd9b264:0xf3ddbc,rock)
     }
   }
   mesh(B.build(),organic,0,0,0,thicket);
  }
  built=true;
 }
 const audioRight=V3(),audioDir=V3();let next=0,stream;
 function sound(t,p,d,rx,v){
  const c=audio.ctx;if(!c)return;
  if(!stream){
    const s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain(),pan=c.createStereoPanner();
    f.frequency.value=1330;s.buffer=audio.noise;s.loop=true;s.connect(f).connect(g).connect(pan).connect(audio.lp);g.gain.value=0;s.start();stream={g,pan}
  }
  const right=audioRight.setFromMatrixColumn(camera.matrixWorld,0);
  stream.g.gain.setTargetAtTime(options.ambience?(.071+.076*(1-smooth(1,10,Math.abs(v))))*(1-smooth(1,23,d)):0,c.currentTime,.12);
  stream.pan.pan.value=right.dot(audioDir.set(rx,runLevel(v),v-800).sub(p).normalize());
  if(!options.ambience||t<next||!audio.on)return;
  next=t+1+r()*3;
  const src=c.createBufferSource(),fl=c.createBiquadFilter(),gain=c.createGain(),pan=c.createStereoPanner(),now=c.currentTime;
  src.buffer=audio.noise;fl.type='bandpass';fl.Q.value=19;
  const freq=(U.uNight.value?4900:1900)+1300*r();
  fl.frequency.setValueAtTime(freq,now);fl.frequency.exponentialRampToValueAtTime(freq*.63,now+.28);
  gain.gain.setValueAtTime(.001,now);gain.gain.linearRampToValueAtTime(.12*jungleAir.k+.018,now+.05);gain.gain.exponentialRampToValueAtTime(.001,now+.31);
  pan.pan.value=r()*2-1;src.connect(fl).connect(gain).connect(pan).connect(audio.lp);src.start(now);src.stop(now+.34)
 }
 function configure(){
   if(((expedition||options.dinosaurs)||options.wildlife)&&!populated&&rigs)populate();
   if(options.groves&&!built)grow();
   thicket.visible=options.groves;nesting.visible=(expedition||options.dinosaurs);
   if(stream&&!options.ambience)stream.g.gain.value=0
 }
 function update(dt,t){
   const p=camera.position,d=Math.hypot(p.x-420,p.z+800);
   visual.uCloudTime.value=t;visual.uCloudAmount.value=options.clouds?.27+weather.gloom*.32:0;
   visual.uContact.value.copy(p);if(!options.tracks)visual.uContact.value.y=-500;
   visual.uDew.value=options.detail?1-smooth(.12,.67,U.uSunDir.value.y):0;
   const v=clamp(p.z+800,-6,645),rx=420+riverCentre(v);
   const range=Math.hypot(p.x-rx,p.z+800-v,p.y-runLevel(v));
   falls.visible=range<310;film.uniforms.detailed.value=options.detail&&!options.fast?1:0;
   for(const seg of streamSections){
     const distance=Math.max(0,seg.start-v,v-seg.end);
     const draw=range<310&&distance<221;
     seg.near.visible=draw&&distance<41&&range<93;
     seg.far.visible=draw&&!seg.near.visible;
     if(seg.slab)seg.slab.visible=draw;
     if(seg.gravel)seg.gravel.visible=distance<53&&range<81;
   }
   drift.visible=options.spray&&!U.uNight.value&&p.y>0;
   if(drift.visible)for(let j=0;j<dust.count;j++){
     dust.setXYZ(j,p.x+((j*13.68+t*.19)%19)-9,p.y+Math.sin(j+t*.43)*3,p.z+((j*11.7+t*.14)%21)-10);
   }
   dust.needsUpdate=drift.visible;
   insects.visible=options.wildlife&&!U.uNight.value;
   if(insects.visible){
     insects.count=0;
     for(let i=0;i<26;i++){
       const x=32*Math.round((p.x-i*13)/32)+i*13+Math.sin(t+i)*1.7,z=32*Math.round((p.z-i*7)/32)+i*7+Math.cos(t*.72+i)*1.8;
       if((p.x-x)**2+(p.z-z)**2>=196)continue;
       bugPose.position.set(x,Math.max(0,groundH(x,z))+.83+.31*Math.sin(i+t*2),z);
       const dist=p.distanceTo(bugPose.position);if(dist>=14)continue;
       bugPose.rotation.y=t+i;bugPose.scale.setScalar(1-smooth(10,14,dist));bugPose.updateMatrix();
       const c=i%3,y=Math.sin(t*32+i)*.025,w=c?.029:.057,l=c?.035:.011;
       drawBugPart(-.026,y,w,.004,l,c);drawBugPart(.026,y,w,.004,l,c);
       drawBugPart(0,0,.006,.006,c?.029:.069,3);
     }
     insects.visible=insects.count>0;
     if(insects.visible){ insects.instanceMatrix.needsUpdate=true; insects.instanceColor.needsUpdate=true; }
   }
   roam(dt,t,p);sound(t,p,range,rx,v)
 }
 function subjects(){
   const list=[];
   for(const a of [...animals,...fliers]){
     if(!a.g.visible||!a.animate?.head)continue;
     list.push({actor:a,type:a.type??3,position:a.g.position,yaw:a.yaw??0,state:a.state,head:a.animate.head(),speed:a.pace||0});
   }
   return list;
 }
 return {configure,update,animals,roam,ready,fliers,subjects,roost,warn,...(TEST?{sight,decide,probes,probeByGroup,streamSections,obstacleTex,ledges}:{})}
})();

/* Last Light • one run through dusk and dawn in the herd valley. */
const run={s:{over:false}};
/**/


// Continuous swimming body. The fluke drives a lateral wave travelling aft.
const leviathan=(()=>{
 const body=new THREE.Group(); scene.add(body);body.visible=false;
 const stations=[[-10,-.62,.01,.01],[-9.4,-.5,.09,.39],[-8.7,-.23,.14,.88],[-8.1,-.39,.18,1.04],[-7.7,-.61,.21,.73],[-7,-.45,.23,.43],[-6,-.21,.32,.51],[-5,-.1,.49,.73],[-3,0,.82,1.03],[-1,0,1.04,1.18],[1,0,1.08,1.13],[2.7,.04,.94,.93],[3.6,.09,.72,.77],[4.35,.14,.8,.82],[5,.14,.73,.71],[5.65,.065,.53,.49],[6.78,.035,.37,.32],[7.12,.02,.24,.22],[7.22,.04,.03,.04]];
 const P=[],C=[],I=[],N=32;
 for(let j=0;j<stations.length;j++){
  const [z,y,w,h]=stations[j];
  for(let i=0;i<N;i++){
   const a=TAU*i/N,v=Math.sin(a),k=j*N+i,b=j*N+(i+1)%N;
   P.push(w*Math.cos(a),y+h*v,z);
   const light=1-smooth(-.65,.12,v+.09*Math.sin(z*4+a*9));
   const pigment=.78+.22*Math.sin(z*3+a*2)+.18*Math.sin(17*a+z);
   C.push(.032*pigment+.36*light,.079*pigment+.34*light,.088*pigment+.24*light);
   if(j)I.push(k-N,b-N,k,k,b-N,b);
  }
 }
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));
 geo.setAttribute('color',new THREE.Float32BufferAttribute(C,3));geo.setIndex(I);geo.computeVertexNormals();
 const scales=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.58});
 // Each ring shares a displacement. Transport its normals with the inverse
 // transpose of the local shear instead of rebuilding faces every frame.
 const restNormals=geo.attributes.normal.array.slice();
 const rings=stations.map(([q])=>({q,w:smooth(0,10,-q),x:0,y:0}));
 function swim(t){
   const pos=geo.attributes.position,norm=geo.attributes.normal;
   const p=pos.array,n=norm.array,r=restNormals;
   for(const row of rings){
     row.x=(1.57*row.w+.049)*Math.sin(t*2.57+row.q*.51);
     row.y=row.w*.24*Math.sin(t*2.57+row.q*.4);
   }
   for(let j=0;j<rings.length;j++){
     const row=rings[j],a=rings[j-1]||row,b=rings[j+1]||row;
     const dx=(b.x-a.x)/(b.q-a.q),dy=(b.y-a.y)/(b.q-a.q);
     for(let k=j*N*3,end=k+N*3;k<end;k+=3){
       p[k]=P[k]+row.x;p[k+1]=P[k+1]+row.y;
       const z=r[k+2]-dx*r[k]-dy*r[k+1],inv=1/Math.sqrt(r[k]*r[k]+r[k+1]*r[k+1]+z*z);
       n[k]=r[k]*inv;n[k+1]=r[k+1]*inv;n[k+2]=z*inv;
     }
   }
   pos.needsUpdate=norm.needsUpdate=true;
 }
 const rest=new THREE.Float32BufferAttribute(P,3);
 geo.setAttribute('restSkin',rest);
 scales.onBeforeCompile=s=>{
   s.uniforms.hideNoise=U.uNoise;
   s.vertexShader='attribute vec3 restSkin; varying vec3 vScale;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vScale=restSkin;');
   s.fragmentShader='uniform sampler2D hideNoise; varying vec3 vScale;\n'+s.fragmentShader.replace('#include <map_fragment>',`
    #include <map_fragment>
    vec2 hideUV=vec2(vScale.z,vScale.y+.52*vScale.x);
    float m=texture2D(hideNoise,hideUV*.19).b;
    float flank=smoothstep(-.62,.35,vScale.y+.21*m);
    float band=smoothstep(.34,.74,.5+.3*sin(vScale.z*4.+vScale.y*2.+m*5.)+.2*(m-.5));
    float spot=smoothstep(.63,.68,texture2D(hideNoise,hideUV*.48).r);
    vec2 detail=texture2D(hideNoise,hideUV*1.86).ra-.5;
    diffuseColor.rgb*=mix(vec3(.84,.88,.9),vec3(.66,.81,.86),flank);
    diffuseColor.rgb*=1.+flank*(.65*m-.40*band-.19)+.32*detail.x;
    diffuseColor.rgb+=vec3(.043,.049,.035)*spot*flank;
   `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    normal=normalize(normal+vec3(detail*.22,0.));
   `);
 };
 body.add(new THREE.Mesh(geo,scales));
 const round=new THREE.SphereGeometry(1,16,10),fins=[];
 function part(x,y,z,a,b,c,col,r=.44){
   let m=new THREE.Mesh(round,new THREE.MeshStandardMaterial({color:col,roughness:r}));
   m.position.set(x,y,z);m.scale.set(a,b,c);body.add(m);return m;
 }
 for(const side of [-1,1]){
   part(.711*side,.29,5,.073,.109,.145,0x1d2622);
   part(.77*side,.298,5.04,.038,.066,.077,0x94612a);
   part(.799*side,.303,5.05,.018,.05,.043,0x070707,.12);
   part(.28*side,.408,6.04,.061,.041,.13,0x121d17);
   for(let k=13;k<18;k++){
    const [z,y,w]=stations[k],[z2,y2,w2]=stations[k+1];
    const seam=part((w+w2)*.492*side,(y+y2)*.5-.105,(z+z2)*.5,.041,.047,Math.hypot(w-w2,z2-z)*.6,0x191615);
    seam.rotation.y=side*Math.atan2(w2-w,z2-z);
   }
   for(let z of [2,-3]){
    const fin=part(side*(z>0?1.66:1.24),-.61,z-.48,z>0?1.31:1,.115,.5,0x314a4b);
    fin.rotation.y=side*.56;fins.push(fin);
   }
 }
 body.traverse(o=>{if(o.isMesh)o.castShadow=true});
 const rand=rng(45891),pulses=waterUniforms.uStrike.value,axes=waterUniforms.uAxis.value;
 function clearWake(){
   for(const pulse of pulses)pulse.z=10;
   waterUniforms.uImmersion.value=0;
   visibleLast=false;wash=0;
 }
 let anchorX=150,anchorZ=166,clock=0,phase=0,site=-1,searchAt=0,visibleLast=false,oldY=-10;
 let wash=0,slot=0,wet=false,stamp=-10,lastLook=0;
 const contact=V3(),side=V3(),back=V3(),front=V3(),head=V3();
 const marine={type:4,position:body.position,yaw:0,head,state:'cruise',speed:4};
 const ports=[[150,166],[1510,1470]];
 function choose(eye,t){
   if(site>=0&&Math.hypot(eye.x-anchorX,eye.z-anchorZ)<152)return true;

   for(let k=0;k<ports.length;k++){
     const [x,z]=ports[k];if(Math.hypot(eye.x-x,eye.z-z)<142){
       site=k;anchorX=x;anchorZ=z;phase=0;clock=0;return true
     }
   }
   if(t<searchAt)return false;searchAt=t+1;
   if(eye.y>38||coastD(eye.x,eye.z)>25)return false;
   // Look for deep water beyond the beach. Test the complete circuit before spawning.
   let best=1e8,angle=0;
   for(let i=0;i<20;i++){
     const a=i*TAU/20,x=eye.x+Math.sin(a)*79,z=eye.z+Math.cos(a)*79;
     if(coastD(x,z)>-46)continue;
     let deep=true;
     for(let j=0;j<8;j++)if(groundH(x+30*Math.sin(j*TAU/8),z+30*Math.cos(j*TAU/8))>-2.65){deep=false;break}
     if(!deep)continue;
     const score=coastD(x,z)+16*Math.cos(a-player.yaw);
     if(score<best){best=score;angle=a;anchorX=x;anchorZ=z}
   }
   if(best===1e8)return false;
   site=2;phase=angle;clock=0;return true
 }
 function impact(at,dive,power,t){
   const count=(IS_TOUCH?330:1410)*power;
   const idx=slot++%2;
   pulses[idx].set(at.x,at.z,0,power);
   axes[idx].set(front.x,front.z);
   for(let i=0;i<count;i++){
     const flank=i%2?1:-1,vel=rand(),k=(rand()-.5)*4.3,w=.55+rand()*.74;
     const speed=power*(1.25+3.4*vel),vertical=power*((dive?4.7:3.9)+rand()*4.85)*(1-.49*vel);
     const x=at.x+flank*w*side.x+k*front.x,z=at.z+flank*w*side.z+k*front.z;
     const vx=side.x*flank*speed+front.x*1.8,vz=side.z*flank*speed+front.z*1.8;
     spray.emit(x,at.y+.06,z,vx,vertical,vz,.031+.101*rand(),.6+rand()*.68);
     if(i%3===0)spray.emit(x,at.y,z,vx*.82,vertical*.7,vz*.82,.3+rand()*.61,.56+rand()*.53,1.12,1);
   }
   for(let i=-1;i<=1;i++){
     const x=at.x+i*front.x*1.9,z=at.z+i*front.z*1.9;
     ripples.stamp(x,z,.94,.105,.07*(i+1));ripples.stamp(x,z,1.48,-.071,.26+.08*i);

   }
   if(t-stamp>2.1){fieldVoice.play('sea',at,dive?.96:.68,dive?.93:1.1);stamp=t}
 }
 function update(dt,t){
   const eye=camera.position;
   if(!options.dinosaurs||!choose(eye,t)){
     body.visible=false;clearWake();return
   }
   if(clock===0)clearWake();
   for(const pulse of pulses)pulse.z+=dt;
   clock+=dt;
   const a=(clock-3.4)*TAU/27, offset=phase;
   const u=28*Math.sin(a),v=-24*Math.cos(a);
   const x=anchorX+u*Math.cos(offset)+v*Math.sin(offset),z=anchorZ+v*Math.cos(offset)-u*Math.sin(offset);
   const h=waterHeight(x,z),lift=Math.pow(.5+.5*Math.cos(2*a),5);
   const y=Math.max(groundH(x,z)+1.22,h-3.75+4.62*lift);
   const pitch=clamp(visibleLast?(y-oldY)/Math.max(dt,.008)*.12:0,-.46,.46);
   const yaw=Math.atan2(28*Math.cos(a),24*Math.sin(a))+offset;
   body.visible=true;body.position.set(x,y,z);body.rotation.order='YXZ';
   body.rotation.x=lerp(body.rotation.x,-pitch,1-Math.exp(-dt*5));body.rotation.y=yaw;body.rotation.z=.068*Math.sin(t*1.9);
   oldY=y;
   front.set(Math.sin(yaw),0,Math.cos(yaw));side.set(front.z,0,-front.x);
   swim(t);
   for(const f of fins)f.rotation.z=Math.sign(f.position.x)*(.24*Math.sin(t*2.57+f.position.z)-.21);
   head.set(0,.28,5.28).applyQuaternion(body.quaternion).add(body.position);
   marine.yaw=yaw;marine.state=lift<.32?'cruise':pitch>0?'surface':'dive';
   const submergence=y+1.04-h;
   const up=submergence>(wet?-.08:.08);
   waterUniforms.uSwimmer.value.set(x,z,front.x,front.z);
   waterUniforms.uImmersion.value=smooth(-.65,.45,submergence);
   if(visibleLast&&wet!==up&&eye.distanceToSquared(body.position)<22000){
     contact.copy(body.position).addScaledVector(front,up?3.4:-1.2);contact.y=h;
     impact(contact,!up,up?.92:1.27,t);
   }
   wash-=dt;
   if(up&&wash<=0){
     wash=.16;back.copy(body.position).addScaledVector(front,-3.3);
     wake.stamp(x,z,back.x,back.z,1.98,.95);ripples.stamp(x,z,.86,.087,0);

     for(const s of [-1,1])for(let i=0;i<(IS_TOUCH?15:52);i++){
       const k=rand()*3,dx=side.x*s,dz=side.z*s;
       spray.emit(x+dx+front.x*k,h+.06,z+dz+front.z*k,dx*2.3,1.2+rand()*1.8,dz*2.3,.022+rand()*.076,.55);
     }
   }
   wet=up;visibleLast=true;
 }
 return {body,update,marine}
})();
const islandSounds={"rex": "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", "sea": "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", "herd": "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"};
const fieldVoice=(()=>{
 const buffers={},cool={},right=V3(),offset=V3();
 let ready=false;
 async function init(){
   if(!audio.ctx||ready)return;ready=true;
   for(const name of Object.keys(islandSounds)){
    try{buffers[name]=await audio.ctx.decodeAudioData(Uint8Array.from(atob(islandSounds[name]),c=>c.charCodeAt(0)).buffer)}
    catch(e){console.warn('Could not decode wildlife call',name)}
   }
 }
 function play(name,p,level=1,rate=1){
   const ctx=audio.ctx,buf=buffers[name];if(!ctx||!buf||!audio.on||!options.ambience||document.hidden)return;
   if((cool[name]||0)>ctx.currentTime)return;
   const d=offset.copy(p).sub(camera.position).length();if(d>172)return;
   const s=ctx.createBufferSource(),pan=ctx.createStereoPanner(),vol=ctx.createGain(),low=ctx.createBiquadFilter();
   low.type='lowpass';low.frequency.value=13500/(1+.025*d);
   s.buffer=buf;s.playbackRate.value=rate;
   pan.pan.value=clamp(right.setFromMatrixColumn(camera.matrixWorld,0).dot(offset)/Math.max(.01,d),-.94,.94);
   vol.gain.value=level*(1-smooth(95,172,d))/(1+d*.016);
   s.connect(low).connect(vol).connect(pan).connect(audio.lp);
   s.onended=()=>{s.disconnect();low.disconnect();vol.disconnect();pan.disconnect()};
   const start=ctx.currentTime;s.start(start);cool[name]=start+(name==='sea'?1.6:name==='rex'?7:12);return start;
 }
 return {play,init}
})();
const wildlifeCinema=(()=>{
 const goal=V3(),target=V3(),where=V3(),look=V3(),forward=V3(),startEye=V3(),origin=V3();
 let subject=null,age=0,screen=false,stepAt=0,probe=0,nextHerd=0;
 const names=['Argentinosaurus','Tyrannosaurus','Crocodile','Pteranodon','Mosasaur'];
 function nearest(kind=-1){
   const list=nature.subjects();if(leviathan.body.visible)list.push(leviathan.marine);
   let best=null,dist=175;
   for(const a of list){
     if(kind!==-1&&a.type!==kind)continue;
     const d=camera.position.distanceTo(a.position)*(a.type===1?.8:a.type===4?.72:1);
     if(d<dist){dist=d;best=a}
   }
   return best;
 }
 function end(){
   if(!screen)return;
   camera.position.copy(startEye);camera.fov=68;camera.updateProjectionMatrix();camera.rotation.set(player.pitch,player.yaw,0);
   screen=false;subject=null;document.body.classList.remove('filming');$('filmExit').hidden=true;
   keys.clear();resetHistory();hurry=2;
 }
 function start(kind=-1){
   if(screen){end();return}
   if(!game.started||paused||settingsOpen||player.under)return;
   const a=nearest(kind);if(!a){toast('Move closer to an animal first',2);return}
   fieldVoice.init();screen=true;age=0;subject=a;startEye.copy(camera.position);
   origin.copy(a.position);keys.clear();document.body.classList.add('filming');$('filmExit').hidden=false;
   if(document.pointerLockElement)document.exitPointerLock();
   resetHistory();hurry=2;
 }
 function tick(dt,t){
  if(!game.started||paused)return;
  if(!screen&&t>=probe){
    probe=t+.19;const a=nearest();if(!a)return;
    const d=camera.position.distanceTo(a.position);
    if(a.type===1&&d<45){
       if(a.speed>.5&&t>stepAt&&audio.ctx&&audio.on&&options.ambience){
          const amp=.24*(1-smooth(6,40,d));audio.tone(78,31,.32,amp,0);audio.burst(175,.24,amp*.88,'lowpass');
          stepAt=t+clamp(1.45/a.speed,.34,.93)
       }
    }
    if(a.type===0&&d<80&&t>nextHerd){fieldVoice.play('herd',a.head,.61,1);nextHerd=t+32}

  }
  if(!screen)return;
  age+=dt;
  if(age>10.6||settingsOpen){end();return}
  const a=subject.type===4?leviathan.marine:nature.subjects().find(x=>x.position===subject.position);
  if(!a){end();return}
  const k=a.type,water=k===4;
  const phase=smooth(0,10.5,age);
  if(water)forward.set(Math.sin(a.yaw),0,Math.cos(a.yaw));
  else{
    const dx=a.head.x-a.position.x,dz=a.head.z-a.position.z,inv=1/Math.max(.01,Math.hypot(dx,dz));
    const blend=age<.09?1:1-Math.exp(-dt*1.9);
    forward.x+=blend*(dx*inv-forward.x);forward.z+=blend*(dz*inv-forward.z);forward.normalize();
  }
  // Hold the camera on one side of the animal's line of action.
  const lateral=[15,3.2,3.2,8,14][k]*(1-.52*phase);
  const along=[8,7.6,3.4,4,6][k]*(1-.58*phase);
  goal.copy(a.head).addScaledVector(forward,along);
  goal.x+=forward.z*lateral;goal.z-=forward.x*lateral;
  goal.y=water?1.12+1.5*(1-phase):Math.max(groundH(goal.x,goal.z)+.75,a.head.y-[2.1,.68,.28,1,0][k]+phase*.64,.58);
  target.copy(a.head).lerp(a.position,[.29,.16,.21,.5,.44][k]*(1-phase));
  if(water)target.y=Math.max(.24,target.y);
  if(age<=dt+.0001){where.copy(goal);look.copy(target)}
  where.lerp(goal,1-Math.exp(-dt*3.1));look.lerp(target,1-Math.exp(-dt*6));
  camera.position.copy(where);camera.position.y=Math.max(camera.position.y,groundH(where.x,where.z)+.66,.56);
  camera.lookAt(look);
  camera.fov=52-11*phase;camera.updateProjectionMatrix();
  if(age>=1.48&&age-dt<1.48&&k===1&&a.speed<.45)nature.warn(a.actor);
  if(age>=2.3&&age-dt<2.3&&k===0)fieldVoice.play('herd',a.head,.57,.91);
 }
 $('watch').onclick=()=>start();$('filmExit').onclick=end;
 addEventListener('keydown',e=>{
  if(e.repeat)return;
  if(e.code==='KeyX')start();
  else if(screen&&['Escape','KeyW','KeyA','KeyS','KeyD','KeyF','KeyO'].includes(e.code))end()
 },true);
 return {start,end,tick,get active(){return screen},get name(){return subject?names[subject.type]:''}}
})();
/* ---------- HUD, minimap and main loop ---------- */
/* the whole chain at 10 m a pixel, and a 1 m map of the ground around the player */
const WMAP={x:-3100, z:-3600, w:5800, h:5400};
const mapBase=(()=>{
  const c=document.createElement('canvas'); c.width=WMAP.w/10; c.height=WMAP.h/10;
  const x=c.getContext('2d'), img=x.createImageData(c.width,c.height), d=img.data;
  for(let j=0;j<c.height;j++) for(let i=0;i<c.width;i++){
    const wx=WMAP.x+i*10, wz=WMAP.z+j*10, e=coastDistRaw(wx,wz), k=(j*c.width+i)*4;
    let col;
    if(e<-190) col=[11,74,104]; else if(e<-55) col=[24,134,156]; else if(e<0) col=[84,200,192]; else if(e<17) col=[236,214,160];
    else{ const s=1-forestAt(wx,wz,e)*.32; col=[72*s,140*s,58*s]; }
    d[k]=col[0]; d[k+1]=col[1]; d[k+2]=col[2]; d[k+3]=255;
  }
  x.putImageData(img,0,0); return c;
})();
const localMap=document.createElement('canvas'); localMap.width=localMap.height=HN;
let localVer=0, localOX=0, localOZ=0, mapWide=false;
function drawLocal(){
  if(localVer===hwin.version) return;
  localVer=hwin.version; localOX=hwin.ox; localOZ=hwin.oz;
  const x=localMap.getContext('2d'), img=x.createImageData(HN,HN), d=img.data, H=hwin.h;
  for(let j=0;j<HN;j++) for(let i=0;i<HN;i++){
    const h=H[j*HN+i], k=(j*HN+i)*4; let col;
    if(h<-7) col=[11,74,104]; else if(h<-2) col=[20,128,148]; else if(h<0) col=[78,196,190]; else if(h<2) col=[232,208,152];
    else{ const s=clamp(1+(H[Math.max(0,j-2)*HN+Math.max(0,i-2)]-h)*.22,.7,1.3); col=[58*s,122*s,52*s]; }
    d[k]=col[0]; d[k+1]=col[1]; d[k+2]=col[2]; d[k+3]=255;
  }
  x.putImageData(img,0,0);
}
const mapCtx=$('map').getContext('2d');
function drawMap(){
  const c=mapCtx, W=336, R=W/2, zoom=expedition?(mapWide?1.55:4.8):mapWide?.085:1.9;
  const px=player.pos.x, pz=player.pos.z, yaw=player.mode==='ski'?jet.yaw:player.yaw;
  c.save(); c.clearRect(0,0,W,W); c.beginPath(); c.arc(R,R,R,0,TAU); c.clip();
  c.fillStyle='#0b4a68'; c.fillRect(0,0,W,W);
  c.translate(R,R); c.rotate(yaw); c.scale(zoom,zoom); c.translate(-px,-pz);
  c.drawImage(mapBase,WMAP.x,WMAP.z,WMAP.w,WMAP.h);
  if(!mapWide){ drawLocal(); c.drawImage(localMap,localOX-.5,localOZ-.5,HN,HN); }
  const dot=(x,z,col,r)=>{
    /* keep far-off markers on the rim */
    let dx=x-px, dz=z-pz; const l=Math.hypot(dx,dz), m=(R-18)/zoom; if(l>m){ dx*=m/l; dz*=m/l; r*=.75; }
    c.fillStyle=col; c.strokeStyle='#04202a'; c.lineWidth=2/zoom; c.beginPath(); c.arc(px+dx,pz+dz,r/zoom,0,TAU); c.fill(); c.stroke();
  };
  if(crossing.mode==="pilot")crossing.sea.marks(dot);
  if(expedition&&run.s.live)run.markers(dot);
  if(!(expedition||options.primeval))for(const h of villages.homes){ const s=Math.max(5.5,mapWide?3.2/zoom:0); c.fillStyle='#f6efe2'; c.fillRect(h.x-s/2,h.z-s/2,s,s); c.fillStyle='#c4503c'; c.fillRect(h.x-s/2,h.z-s/2,s,s*.45); }
  if(!(expedition||options.primeval)&&player.mode==='foot'&&!drone.on) dot(jet.x,jet.z,'#ff7452',9);
  c.restore();
  c.save(); c.translate(R,R);
  c.fillStyle='#fff'; c.strokeStyle='#04202a'; c.lineWidth=3; c.beginPath(); c.moveTo(0,-15); c.lineTo(10,11); c.lineTo(0,5); c.lineTo(-10,11); c.closePath(); c.stroke(); c.fill();
  c.rotate(yaw); c.fillStyle='#fff'; c.font='600 24px Barlow, sans-serif'; c.textAlign='center'; c.textBaseline='middle';
  c.strokeText('N',0,-R+20); c.fillText('N',0,-R+20); c.restore();
}
function toggleMap(){ mapWide=!mapWide; toast(mapWide?(expedition?'Map: perimeter':'Map: all islands'):'Map: close up',1.4); drawMap(); }
$('map').addEventListener('click',toggleMap);

/* ---------- drone view: fly over the chain, then drop in wherever you like ---------- */
const drone={on:false, p:V3()};
function toggleDrone(){if(expedition||crossing.mode!=='off')return;
  if(settingsOpen||!game.started) return;
  if(!drone.on){
    drone.on=true; drone.p.copy(camera.position); drone.p.y=Math.max(drone.p.y+16, 30);
    if(player.mode==='ski'){ player.yaw=jet.yaw; player.mode='foot'; rider.visible=false; }
    player.pitch=-.3; player.swimming=player.under=false; player.breath=1;
    toast('WASD fly · Space up · C down · Shift fast · F lands', 4);
  }else{
    drone.on=false;
    const x=drone.p.x, z=drone.p.z, g=groundH(x,z);
    if(!(expedition||options.primeval)&&g<-1.4){ player.mode='ski'; rider.visible=true; Object.assign(jet,{x,z,y:0,vy:0,speed:0,yaw:player.yaw}); jet.prevStern=null; look.offYaw=look.offPitch=0; player.pos.set(x,0,z); toast('Jet ski dropped in',2); }
    else{ player.mode='foot'; player.pos.set(x, Math.max(g, -.4), z); player.vy=0; player.pitch=-.05; }
  }
  $('bFly').textContent=drone.on?'Land here':'Drone view';
}
function updateDrone(dt){
  const sp=(input.run?110:28)*dt, cp=Math.cos(player.pitch), sy=Math.sin(player.yaw), cy=Math.cos(player.yaw), p=drone.p;
  p.x+=(-sy*cp*input.my + cy*input.mx)*sp; p.z+=(-cy*cp*input.my - sy*input.mx)*sp; p.y+=Math.sin(player.pitch)*input.my*sp + ((input.up?1:0)-(input.down?1:0))*sp*.8;
  p.x=clamp(p.x,-3400,3400); p.z=clamp(p.z,-4100,2300);
  p.y=clamp(p.y, Math.max(groundH(p.x,p.z),0)+3, 480);
  camera.position.copy(p); camera.rotation.set(player.pitch, player.yaw, 0);
  player.pos.set(p.x, Math.max(groundH(p.x,p.z),0), p.z); player.under=false; player.breath=1;
  updateSki(dt,false);
}

/* ---------- keeping the world built around the camera ---------- */
let hurry=2, islandSeen='';
function stream(){
  const c=camera.position, now=hurry>0; if(now) hurry--;
  if(drone.on)terrainAhead.plan(c.x,c.z);
  hwinUpdate(c.x,c.z,now);
  terrain.update(c.x,c.z, options.fast?.66:Q().tk, now?1e9:drone.on?8:3);
  if(now||!options.fast||waterTick%2===0) forest.update(c, now);
  if(now||!options.fast||waterTick%2===1) undergrowth.update(c, forest.density, qualityIndex, now); terrainU.uCanAmt.value=clamp(forest.density*1.6,0,1);
}
function announce(){
  for(const s of ISLES){
    const d=Math.hypot(player.pos.x-s.x, player.pos.z-s.z);
    if(d<s.R*.95 && coastD(player.pos.x,player.pos.z)>-25){ if(islandSeen!==s.name){ if(islandSeen) toast(s.name,2.2); islandSeen=s.name; } return; }
  }
}
function setAmount(kind, v){
  v=clamp(v,0,1); store.set(kind, v.toFixed(2));
  if(kind==='grass') grass.setAmount(v); else forest.setDensity(v);
  $(kind+'Val').textContent=Math.round(v*100)+'%'; $(kind+'Range').value=Math.round(v*100);
}
for(const kind of ['grass']){
  $(kind+'Range').addEventListener('input',e=>setAmount(kind, e.target.value/100));
  $(kind+'Range').addEventListener('change',()=>canvas.focus());
}
$('bFly').addEventListener('click',()=>{ toggleDrone(); canvas.focus(); });
addEventListener('keydown',e=>{
  if(settingsOpen||!game.started||paused||e.repeat) return;
  if(e.code==='KeyF') toggleDrone();
  if(e.code==='KeyN') toggleMap();
});

let hudClock=0, lastPrompt='', paused=false;
const logbook=(()=>{
 const names=['Argentinosaurus','Tyrannosaurus rex','Nile crocodile','Cliff nest','Beach','Meadow','Forest','Herd plains','Fern spring','Marsh','Pine highlands','Sea cliffs','Pine ascent','Cliff trail','Leviathan watch','Rex encounter','Creek mouth','Stone run','Mosasaur'];
 const current=n=>n==='River falls'?'Fern spring':n==='Long-neck herd'?names[0]:n==='Small theropod'?names[1]:n;
 const found=new Set((store.get('longGrassNotes')||'').split(',').map(current).filter(n=>names.includes(n)));
 function paint(){
   $('sightings').innerHTML=names.map(n=>'<div>'+(found.has(n)?'<b>✓ '+n+'</b>':'○ '+n)+'</div>').join('');
   $('bBook').textContent='Journal · '+found.size+'/'+names.length
 }
 function add(n){if(found.has(n))return;found.add(n);store.set('longGrassNotes',[...found].map(x=>x===names[0]?'Long-neck herd':x===names[1]?'Small theropod':x).join(','));paint();if(game.started&&toastTimer<=0)toast('Recorded · '+n,1.6)}
 const dir=V3(),ray=V3();
 function update(){
   if(!game.started||paused)return;
   const p=camera.position;
   for(let i=0;i<landings.length;i++)if(Math.hypot(p.x-landings[i][0],p.z-landings[i][1])<25&&p.y-groundH(p.x,p.z)<15)add(names[4+i]);
   if(nature.roost.y>0&&p.distanceToSquared(nature.roost)<25)add(names[3]);
   camera.getWorldDirection(dir);
   if(leviathan.body.visible&&leviathan.body.position.y> -1.75){
      ray.copy(leviathan.body.position).sub(p);
      if(ray.lengthSq()<95*95&&ray.normalize().dot(dir)>.74)add('Mosasaur');
   }
   for(const a of nature.animals)if(a.g.visible&&!found.has(names[a.type])){
     ray.copy(a.g.position);ray.y+=a.type===0?2.7:1;ray.sub(p);
     if(ray.lengthSq()<29*29&&ray.normalize().dot(dir)>.84)add(names[a.type])
   }
 }
 function toggle(){if(!game.started||paused||settingsOpen)return;fieldTools(false);$('journal').hidden=!$('journal').hidden;paint()}
 $('bBook').onclick=toggle;
 addEventListener('keydown',e=>{if(e.code==='KeyJ'&&!e.repeat)toggle()});
 paint();return {update}
})();
function updateHUD(dt){
  if(crossing.mode!=='off')$('assignment').style.visibility=paused||settingsOpen?'hidden':'visible';
  if(toastTimer>0){ toastTimer-=dt; if(toastTimer<=0) $('toast').style.opacity=0; }
  hudClock-=dt; if(hudClock>0) return; hudClock=.066;
  drawMap();logbook.update();

  announce();
  const ride=player.mode==='foot'&&!drone.on&&canRide();
  let prompt='';
  if(ride && !touch.active) prompt='Press E to ride the jet ski';
  else if(player.swimming && !player.under && !touch.active) prompt='C to dive, or look down and swim';
  if(prompt!==lastPrompt){ lastPrompt=prompt; $('prompt').hidden=!prompt; $('prompt').textContent=prompt; }
  $('breath').hidden=player.breath>.995; $('breath').firstElementChild.style.width=(player.breath*100)+'%';
  $('speed').hidden=player.mode!=='ski';
  if(player.mode==='ski') $('speed').firstElementChild.textContent=Math.round(Math.abs(jet.speed)*3.6);
  if(IS_TOUCH){
    const a=$('tAct'); a.hidden=!(ride||player.mode==='ski'); a.textContent=player.mode==='ski'?'Get off':'Ride';
    $('tDown').hidden=!player.swimming; $('tUp').textContent=player.swimming?'Up':(player.mode==='ski'?'Jump':'Jump');
    $('tUp').hidden=player.mode==='ski';
  }
}

function soundLabel(){ $('bSound').textContent=audio.on?'Sound on':'Sound off'; }
function cycleTime(){
  applyTime((timeIndex+1)%TIMES.length);resetHistory();
  $('bTime').textContent=TIMES[timeIndex].name;
  toast(TIMES[timeIndex].name,1.4);
}
function showWeather(){ $('wxName').textContent=wxName(weather.target); $('wxRange').value=Math.round(weather.target*100); }
function setWeather(v, say){
  const was=wxName(weather.target);
  weather.target=clamp(v,0,1); store.set('weather', weather.target.toFixed(2)); showWeather();
  if(say && wxName(weather.target)!==was) toast(wxName(weather.target),1.4);
}
$('wxRange').addEventListener('input',e=>{ audio.init(); setWeather(e.target.value/100); });
$('wxRange').addEventListener('change',()=>canvas.focus());
addEventListener('keydown',e=>{
  if(e.code==='BracketRight') setWeather(Math.floor(weather.target*4+1.001)/4, true);
  if(e.code==='BracketLeft') setWeather(Math.ceil(weather.target*4-1.001)/4, true);
});
let pending={},tier=qualityIndex;
const dialog=$('settings'), presets=Array.from($('presets').children);
for(const [label,rows] of switches){
 const title=document.createElement('h3');title.textContent=label;$('checks').append(title);
 const section=document.createElement('section');
 for(const [id,text] of rows){
  const line=document.createElement('label'), input=document.createElement('input');
  input.type='checkbox';input.name=id;input.setAttribute('role','switch');line.textContent=text;line.append(input);section.append(line);
  input.onchange=()=>{
    pending[id]=input.checked;
    if(id==='fast'&&input.checked){tier=0;pending={...preset(0,pending),fast:true,dinosaurs:pending.dinosaurs}}
    if(id==='fast'&&!input.checked)pending.native=false;
    if(id==='native'&&input.checked)pending.dynamic=false;
    if(id==='dynamic'&&input.checked)pending.native=false;
    if(id==='cascade'&&input.checked)pending.shadows=true;
    if(id==='shadows'&&!input.checked)pending.cascade=false;
    if(id==='primeval'&&input.checked)pending.dinosaurs=true;
    syncOptions();
  };
 }
 $('checks').append(section);
}
function syncOptions(){
 presets.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===4?!!pending.daylight:i===3?pending.fast:i===tier&&!pending.fast&&!pending.daylight)));
 const defaults=preset(tier,pending);
 const custom=Object.keys(defaults).some(k=>defaults[k]!==pending[k]);
 for(const inp of $('checks').querySelectorAll('input')){
    inp.disabled=inp.name==='primeval'||(inp.name==='native'&&!pending.fast);
    inp.checked=inp.name==='primeval'||!!pending[inp.name];
 }
 $('statusPrefs').textContent=(pending.fast?(pending.native?'Native · ':'Upscaled · '):custom?'Custom · ':'')+(expedition?'Survival · Dinosaurs required':pending.primeval?'Free exploration':'Free exploration');
}
presets.forEach((b,i)=>b.onclick=()=>{tier=i===4?2:i===3?0:i;pending=i===4?daylight():preset(tier,pending);pending.fast=i===3;syncOptions()});
function openSettings(){meter.close();
 if(settingsOpen)return;
 settingsOpen=true;keys.clear();drag=null;input.mx=input.my=0;input.up=input.down=input.run=false;
 if(document.pointerLockElement)document.exitPointerLock();
 tier=qualityIndex;pending={...options};syncOptions();dialog.showModal();$('checks').scrollTop=0;
}
function closeSettings(){dialog.close();settingsOpen=false;last=0;
 if(game.started&&!paused){canvas.focus();if(!IS_TOUCH)lockMouse();}
}
$('bQual').onclick=$('openOptions').onclick=openSettings;
$('xset').onclick=closeSettings;
dialog.oncancel=e=>{e.preventDefault();closeSettings()};
addEventListener('keydown',e=>{if(e.code==='KeyO'&&!e.repeat&&!settingsOpen&&!run.s.over)openSettings()});
$('prefs').onsubmit=async e=>{
 e.preventDefault(); const modeChanged=(expedition||options.primeval)!==pending.primeval;
 options={...pending};qualityIndex=tier;
 const save=$('savePrefs');save.disabled=true;save.textContent='Loading…';
 try{await Promise.all([refreshSurfaces(),preparePlants()])}
 finally{save.disabled=false;save.textContent='Apply settings'}
 autoQuality=false;renderScale=1;
 store.set('motionPreset','1');store.set('longGrassFauna',options.dinosaurs?'on':'off');store.set('environmentV3',JSON.stringify(options)); store.set('quality',tier);
 if(modeChanged){
  rebuildContact();localVer=-1;
  if(player.mode==='ski'){player.mode='foot';rider.visible=false;player.pos.set(jet.x,.1,jet.z);jet.speed=0;player.vy=0;}
 }
 applyQuality();hurry=4;resetHistory();closeSettings();
};
const originalIntro=$('intro').textContent;
function applyEnvironment(){
 town.visible=!(expedition||options.primeval);
 $('intro').textContent=(expedition||options.primeval)?'Watch the herds, follow the trails or wait for a breach offshore. Press X for a wildlife close-up.':originalIntro;

 $('greens').hidden=!options.grass;
 $('keys').querySelectorAll('div')[5].hidden=(expedition||options.primeval);
 $('tAct').hidden=(expedition||options.primeval);
 renderer.shadowMap.enabled=options.shadows;
 sun.castShadow=options.shadows;
 closeSun.visible=options.cascade&&options.shadows;
 visual.uFine.value=+options.detail;visual.uTracksActive.value=+options.tracks;
 nature.configure();
 document.body.classList.toggle('hunt',expedition);
 $('start').classList.toggle('hideKeys',expedition);
 $('survive').setAttribute('aria-pressed',String(expedition));$('explore').setAttribute('aria-pressed',String(!expedition));
 $('episode').textContent='Wild islands   /   Field notes';
 $('runKeys').hidden=!expedition;
 $('landings').hidden=expedition||game.started;
 if(expedition)$('intro').textContent='Survive until dawn. Gather 3 timber and 2 flint, build at the yellow camp marker, and keep the fire lit. Face approaching hunters and thrust within 5 metres.';
 if(!$('play').disabled&&!game.started)$('play').textContent=expedition?'Begin survival':'Explore island';
}
let budgetSeconds=0,budgetFrames=0;
// A temporary A/B view. The saved grass setting stays untouched.
const meter=(()=>{
 const box=$('frameMeter');
 let off=false,count=0,total=0;
 function display(){
   const stats=total>0?Math.round(count/total)+' FPS · '+(1000*total/count).toFixed(1)+' ms':'Measuring…';
   box.textContent=stats+'\n'+viewW+' × '+viewH+' · '+(options.fast?'High refresh · '+renderer.domElement.width+' × '+renderer.domElement.height+' output':QUALITY[qualityIndex].name)+'\nG  Grass '+(off?'hidden':options.grass?$('grassVal').textContent:'disabled')+'  ·  P  Close';
   count=0;total=0
 }
 function restore(){
   off=false;grass.setQuality(Q().grass);resetHistory()
 }
 addEventListener('keydown',e=>{
   if(e.repeat||!game.started||settingsOpen||paused)return;
   if(e.code==='KeyP'){
      if(off)restore();
      box.hidden=!box.hidden;total=0;display()
   }else if(e.code==='KeyG'&&!box.hidden){
      if(off)restore();else{off=true;for(const l of grass.rings)l.mesh.visible=false;resetHistory()}
      total=0;display()
   }
 });
 return {
   step(raw){if(box.hidden||document.hidden||raw<=0)return;count++;total+=raw;if(total>.8)display()},
   close(){if(off)restore();box.hidden=true},
   get active(){return !box.hidden}
 }
})();
function adjustResolution(raw,dt){
 if(meter.active)return;
 if(!options.dynamic||!game.started||raw>.45||paused||document.hidden)return;
 budgetFrames++;budgetSeconds+=raw;
 if(budgetSeconds<3.25)return;
 const fps=budgetFrames/budgetSeconds, old=renderScale;
 budgetSeconds=budgetFrames=0;
 renderScale=options.fast?(options.native?1:clamp(old+(fps<148?-.08:fps>181?.06:0),.89,1.32)):clamp(old+(fps<28?-.125:fps>51?.0625:0),.625,1);
 if(old!==renderScale) resize();
}


function applyQuality(){
  const q=Q();
  applyEnvironment();
  water.geometry=options.fast?smallSeaGrid:seaGrid;
  ocean.setSize(q.fft); waterUniforms.uN.value=q.fft;
  caustics.setup(q.caustic, q.cgrid); ripples.setup(q.ripple); deform.setup(q.deform);
  if(sun.shadow.mapSize.x!==q.shadow){ sun.shadow.mapSize.set(q.shadow,q.shadow); if(sun.shadow.map){ sun.shadow.map.dispose(); sun.shadow.map=null; } }
  for(const layer of grass.rings){
    const mat=layer.mesh.material;
    const quick=!!(options.fast&&!options.shadows&&!options.detail);
    if(quick!==!!mat.defines.QUICK_FIELD){
      if(quick)mat.defines.QUICK_FIELD=1;else delete mat.defines.QUICK_FIELD;
      mat.needsUpdate=true;
    }
  }
  grass.setQuality(q.grass); forest.setQuality(qualityIndex);
  const R2=DETAIL[qualityIndex].r2; terrainU.uCan.value.set(R2*.72, R2*1.02); hurry=Math.max(hurry,1);
  resize();
  $('bQual').textContent='Settings';
}

let waterTick=0,waterDebt=0;
function step(dt){
  if(paused) dt=0;
  U.uTime.value+=dt;
  wxUpdate(dt);
  if(crossing.mode==='pilot'){readKeys();crossing.sea.tick(dt,U.uTime.value)}
  else if(game.started&&!wildlifeCinema.active){ readKeys(); if(expedition&&run.s.exhausted)input.run=false; if(drone.on) updateDrone(dt); else updatePlayer(dt); }
  else if(!game.started)idleCamera(dt);
  wildlifeCinema.tick(dt,U.uTime.value);
  const t=U.uTime.value;
  if(!(expedition||options.primeval))villages.update(t, camera.position); motes.update(camera.position.y<.2);
  for(const b of buoys){ b.g.position.set(b.x, waterHeight(b.x,b.z)-.15, b.z); b.g.rotation.set(Math.sin(t*1.3+b.x)*.1,0,Math.cos(t*1.1+b.z)*.1); }
  if(!(expedition||options.primeval))fire.update(t); fish.update(t); turtle.update(t); gulls.update(t); crabs.update(t,dt,player.pos.x,player.pos.z);
  spray.update(dt);
  waterDebt+=dt;
  waterTick=options.fast&&player.mode!=='ski'?(waterTick+1)%4:0;
  seaHidden=seaVisibility();
  ocean.update(dt,seaHidden);
  for(let i=0;i<3;i++){waterUniforms['uDisp'+i].value=ocean.disp[i];waterUniforms['uDeriv'+i].value=ocean.deriv[i]}
  const f=player.mode==='ski'?jet:player.pos;
  if(!waterTick)wake.update(f.x,f.z,waterDebt);
  if(!waterTick){ripples.update(f.x,f.z,waterDebt);waterDebt=0}
  deform.update(f.x,f.z,dt);
  const range=QUALITY[qualityIndex].far;
  for(const c of culled){ const s=c.mesh.geometry.boundingSphere; c.mesh.visible=camera.position.distanceTo(s.center)-s.radius < c.far*range; }
  updateLOD(camera.position, range);
  stream();
  nature.update(dt,t);leviathan.update(dt,t);crossing.frame(dt);
  if(expedition&&game.started&&dt>0)run.tick(dt,t);
  grassTrails.update(player.pos,options.tracks && dt>0 && game.started && !drone.on && player.mode==='foot' && !player.swimming &&
    Math.abs(player.pos.y-groundH(player.pos.x,player.pos.z))<.45);
  grass.uniforms.uPlayer.value.copy(player.pos);
  if(!options.tracks || drone.on || !game.started || player.mode!=='foot') grass.uniforms.uPlayer.value.y=-100;
}
// Preview the actual environment, with the same time and weather used for play.
const landings=[
  [START.x,START.z,-1.38,.1],
  [12,6,-1.03,-.14],
  [-16.20,-22,-1.40,-.13],
  [172,-626,0,.005],[424.8,-789,.24,-.43],[-2080,-779,0,-.07],[2080,-1350,.6,.15],[1510,1297,-.39,-.26],[pineTrail(-1110),-1110,.46,.1],[talonTrail(1320),1320,.67,.08],[150,106,Math.PI,-.05],[10,-13,0,.11],[679,-162,-2.55,-.14],[425.9,-790,.42,-.45]
];
const streamEntry=new Map([['#spring',4],['#stones',13],['#outlet',12]]).get(location.hash);
let selectedLanding=streamEntry??4;
$('landings').selectedIndex=selectedLanding;
$('landings').addEventListener('change',()=>{
  if(game.started)return;
  selectedLanding=$('landings').selectedIndex;hurry=4;jungleAir.last=0;
  const [x,z]=landings[selectedLanding]; hwinUpdate(x,z,true);
  resetHistory();
});
function landingHeight(x,z){return Math.max(groundH(x,z),.1)}
function idleCamera(dt){
  const t=U.uTime.value;
  const [x,z,yaw,pitch]=landings[selectedLanding];
  camera.position.set(x,landingHeight(x,z)+1.72+Math.sin(t*.22)*.03,z);
  camera.rotation.set(pitch,yaw+Math.sin(t*.075)*.062,0);
  player.under=false;
  updateSki(dt,false);
}

let last=0, slow=0, frames=0, slowWindow=0, autoQuality=store.get('quality')===null;
document.addEventListener('visibilitychange',()=>{
  last=slowWindow=frames=0;
  keys.clear();
  resetHistory();
});
window.addEventListener('blur',()=>{keys.clear();last=0});
window.addEventListener('focus',()=>{last=0;resetHistory()});
const audioFrame={};
function loop(now){
  requestAnimationFrame(loop);
  if(document.hidden)return;
  // Pause simulation in background windows and limit only the idle preview.
  if(!document.hasFocus()&&!document.pointerLockElement){
    if(game.started){last=0;return}
    if(now-last<200)return;
  }
  if(!game.started&&now-last<1000/30)return;
  const raw=(now-(last||now))/1000; last=now;
  const dt=clamp(raw,1/240,1/20);
  if(settingsOpen||paused||run.s.over){last=now;return;}
  step(dt); render(); crossing.expose();updateHUD(dt);
  meter.step(raw);adjustResolution(raw,dt);
  audioFrame.coast=coastD(camera.position.x,camera.position.z);
  audioFrame.time=U.uTime.value;audioFrame.ski=player.mode==='ski';
  audioFrame.speed=audioFrame.ski?jet.speed:0;
  if(crossing.mode==='pilot'&&crossing.sea.stage!=='arrive'){
    audioFrame.ski=true;audioFrame.speed=crossing.sea.speed*.77;
  }audioFrame.under=player.under;
  audioFrame.night=!!U.uNight.value;audio.update(dt,audioFrame);
  /* step the graphics down if the machine is struggling */
  if(!meter.active && autoQuality && !options.dynamic && game.started && raw<.5 && document.visibilityState==='visible'){
    slowWindow+=raw; frames++;
    if(slowWindow>4){
      if(frames/slowWindow<27 && qualityIndex>0){ autoQuality=false;toast('Use Settings to adjust performance',2.5); }
      slowWindow=0; frames=0;
    }
  }
}

let begun=false;
// The Crossing. Each plate is captured after the final display pass, before
// the browser releases its back buffer. No screenshot polling during play.
const crossing=(()=>{
 const acts=[
  [0,'Herd plains','Argentinosaurus','A herd has taken the pass. Get close enough to record the lead animal.','The herd is moving. What’s following it?',46],
  [1,'The pursuit','Tyrannosaurus rex','A hunter is closing in. Keep your distance and frame its head.','The pass is unsafe. Check the route by sea.',34],
  [4,'Outer reef','Mosasaur','Watch the wake from shore. Catch the animal as it breaks the surface.','The reef has a hunter of its own. Time to call the crew.',95]
 ];
 const card=$('assignment'),ring=$('focusRing'),action=$('shutter'),pics=[],aim=V3(),marker=V3();
 let index=0,mode='off',clock=0,ready=false,hold=0,requested=false,spent=0,prev=false,note='',delay=0,scan=0;
 function say(text){if(text!==note){note=text;$('bearing').textContent=text}}
 function label(title,help,button){
  $('chapter').textContent='The Crossing   /   0'+(index+1)+'   ·   '+acts[index][1];
  $('shot').textContent=title;say(help);action.textContent=button;
 }
 function locate(id){
  const [x,z,yaw,pitch]=landings[id];
  player.pos.set(x,landingHeight(x,z),z);player.yaw=yaw;player.pitch=pitch;
  player.vy=0;player.swimming=player.under=false;player.mode='foot';player.breath=1;
  camera.position.copy(player.pos);camera.position.y+=1.72;camera.rotation.set(pitch,yaw,0);
  keys.clear();hurry=4;resetHistory();
 }
 let sheet=null;
 // A small operational area keeps the entire channel within the rescue boat's
 // depth chart. Navigation is independent of the ground player's collision solver.
 const sea=(()=>{
  let boat,tender,beacons,route,gate=0,speed=0,yaw=0,elapsed=0,stage='',risk=false,attempts=0,closest=999,signal=0;
  const pos=V3(),target=V3(),eye=V3(),saved=V3(),stern=V3();
  let team,berth=1;
  // Blender parts use +X forward, +Y up and metres. Each rigid section has
  // one bone. Bind in local space and pose in world space for both vessels.
  function makeTeam(){
    const parts=[[784,1956,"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qQAPAfj/AIEAFh0iuQAPAfj/AIEAFh0iuQCsAfj/AH8AFh0iqQCsAfj/AH8AFh0iqQCsAQgAAH8AFh0iuQCsAQgAAH8AFh0iqgAkAc3/AAB/MzMzqgCeAc3/AAB/MzMzigCeAc3/AAB/MzMzigAkAc3/AAB/MzMzigAkAc3/gQAAMzMzigCeAc3/gQAAMzMzigCeAXv/gQAAMzMzigAkAXv/gQAAMzMzigAkAXv/AACBMzMzigCeAXv/AACBMzMzqgCeAXv/AACBMzMzqgAkAXv/AACBMzMzqgAkAXv/fwAAMzMzqgCeAXv/fwAAMzMzqgCeAc3/fwAAMzMzqgAkAc3/fwAAMzMzqgAkAc3/AIEAMzMzigAkAc3/AIEAMzMzigAkAXv/AIEAMzMzqgAkAXv/AIEAMzMzqgCeAXv/AH8AMzMzigCeAXv/AH8AMzMzigCeAc3/AH8AMzMzqgCeAc3/AH8AMzMzsQBnAcX/AAB/4NmssQCXAcX/AAB/4NmsqQCXAcX/AAB/4NmsqQBnAcX/AAB/4NmsqQBnAcX/gQAA4NmsqQCXAcX/gQAA4NmsqQCXAYP/gQAA4NmsqQBnAYP/gQAA4NmsqQBnAYP/AACB4NmsqQCXAYP/AACB4NmssQCXAYP/AACB4NmssQBnAYP/AACB4NmssQBnAYP/fwAA4NmssQCXAYP/fwAA4NmssQCXAcX/fwAA4NmssQBnAcX/fwAA4NmssQBnAcX/AIEA4NmsqQBnAcX/AIEA4NmsqQBnAYP/AIEA4NmssQBnAYP/AIEA4NmssQCXAYP/AH8A4NmsqQCXAYP/AH8A4NmsqQCXAcX/AH8A4NmssQCXAcX/AH8A4NmstAAlAcv/AAB/vmYXtABjAcv/AAB/vmYXiABjAcv/AAB/vmYXiAAlAcv/AAB/vmYXiAAlAcv/gQAAvmYXiABjAcv/gQAAvmYXiABjAX3/gQAAvmYXiAAlAX3/gQAAvmYXiAAlAX3/AACBvmYXiABjAX3/AACBvmYXtABjAX3/AACBvmYXtAAlAX3/AACBvmYXtAAlAX3/fwAAvmYXtABjAX3/fwAAvmYXtABjAcv/fwAAvmYXtAAlAcv/fwAAvmYXtAAlAcv/AIEAvmYXiAAlAcv/AIEAvmYXiAAlAX3/AIEAvmYXtAAlAX3/AIEAvmYXtABjAX3/AH8AvmYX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OABJAEoAOABKADoAOgBKAEsAOgBLADwAPABLAEwAPABMAD4APgBMAE0APgBNAEAAQABNAE4AQABOAEIAQgBOAE8AQgBPAEQARABPAEYARABGADMARgBQAFEARgBRAEcARwBRAFIARwBSAEgASABSAFMASABTAEkASQBTAFQASQBUAEoASgBUAFUASgBVAEsASwBVAFYASwBWAEwATABWAFcATABXAE0ATQBXAFgATQBYAE4ATgBYAFkATgBZAE8ATwBZAFAATwBQAEYAUABaAFsAUABbAFEAUQBbAFwAUQBcAFIAUgBcAF0AUgBdAFMAUwBdAF4AUwBeAFQAVABeAF8AVABfAFUAVQBfAGAAVQBgAFYAVgBgAGEAVgBhAFcAVwBhAGIAVwBiAFgAWABiAGMAWABjAFkAWQBjAFoAWQBaAFAAZABlAGYAZgBnAGgAaABpAGoAagBrAGwAbABtAGQAZABmAGgAaABqAGwAaABsAGQAbgBvAHAAcABxAHIAcgBzAHQAdAB1AHYAdgB3AG4AbgBwAHIAcgB0AHYAcgB2AG4AeAB5AHoAeAB6AHsAewB6AHwAewB8AH0AfQB8AH4AfQB+AH8AfwB+AIAAfwCAAIEAgQCAAIIAgQCCAIMAgwCCAIQAgwCEAIUAhQCEAIYAhQCGAIcAhwCGAIgAhwCIAIkAiQCIAIoAiQCKAIsAiwCKAIwAiwCMAI0AjQCMAI4AjQCOAI8AjwCOAHkAjwB5AHgAeQCQAJEAeQCRAHoAegCRAJIAegCSAHwAfACSAJMAfACTAH4AfgCTAJQAfgCUAIAAgACUAJUAgACVAIIAggCVAJYAggCWAIQAhACWAJcAhACXAIYAhgCXAJgAhgCYAIgAiACYAJkAiACZAIoAigCZAJoAigCaAIwAjACaAJsAjACbAI4AjgCbAJAAjgCQAHkAkACcAJ0AkACdAJEAkQCdAJ4AkQCeAJIAkgCeAJ8AkgCfAJMAkwCfAKAAkwCgAJQAlACgAKEAlAChAJUAlQChAKIAlQCiAJYAlgCiAKMAlgCjAJcAlwCjAKQAlwCkAJgAmACkAKUAmAClAJkAmQClAKYAmQCmAJoAmgCmAKcAmgCnAJsAmwCnAJwAmwCcAJAAnACoAKkAnACpAJ0AnQCpAKoAnQCqAJ4AngCqAKsAngCrAJ8AnwCrAKwAnwCsAKAAoACsAK0AoACtAKEAoQCtAK4AoQCuAKIAogCuAK8AogCvAKMAowCvALAAowCwAKQApACwALEApACxAKUApQCxALIApQCyAKYApgCyALMApgCzAKcApwCzAKgApwCoAJwAqAC0ALUAqAC1AKkAqQC1ALYAqQC2AKoAqgC2ALcAqgC3AKsAqwC3ALgAqwC4AKwArAC4ALkArAC5AK0ArQC5ALoArQC6AK4ArgC6ALsArgC7AK8ArwC7ALwArwC8ALAAsAC8AL0AsAC9ALEAsQC9AL4AsQC+ALIAsgC+AL8AsgC/ALMAswC/ALQAswC0AKgAwADBAMIAwgDDAMQAxADFAMYAxgDHAMgAyADJAMoAygDLAMAAwADCAMQAxADGAMgAyADKAMAAxADIAMAAzADNAM4AzgDPANAA0ADRANIA0gDTANQA1ADVANYA1gDXAMwAzADOANAA0ADSANQA1ADWAMwA0ADUAMwA2ADZANoA2ADaANsA2wDaANwA2wDcAN0A3QDcAN4A3QDeAN8A3wDeAOAA3wDgAOEA4QDgAOIA4QDiAOMA4wDiAOQA4wDkAOUA5QDkAOYA5QDmAOcA5wDmAOgA5wDoAOkA6QDoAOoA6QDqAOsA6wDqAOwA6wDsAO0A7QDsAO4A7QDuAO8A7wDuANkA7wDZANgA8ADxAPIA8gDzAPQA9AD1APYA9gD3APgA+AD5APoA+gD7APAA8ADyAPQA9AD2APgA+AD6APAA9AD4APAA/AD9AP4A/gD/AAABAAEBAQIBAgEDAQQBBAEFAQYBBgEHAfwA/AD+AAABAAECAQQBBAEGAfwAAAEEAfwACAEJAQoBCAEKAQsBDAENAQ4BDAEOAQ8BEAERARIBEAESARMBFAEVARYBFAEWARcBGAEZARoBGAEaARsBHAEdAR4BHAEeAR8BIAEhASIBIAEiASMBIwEiASQBIwEkASUBJQEkASYBJQEmAScBJwEmASgBJwEoASkBKQEoASoBKQEqASsBKwEqASwBKwEsAS0BLQEsAS4BLQEuAS8BLwEuATABLwEwATEBMQEwATIBMQEyATMBMwEyATQBMwE0ATUBNQE0ATYBNQE2ATcBNwE2ASEBNwEhASABOAE5AToBOgE7ATwBPAE9AT4BPgE/AUABQAFBAUIBQgFDATgBOAE6ATwBPAE+AUABQAFCATgBPAFAATgBRAFFAUYBRgFHAUgBSAFJAUoBSgFLAUwBTAFNAU4BTgFPAUQBRAFGAUgBSAFKAUwBTAFOAUQBSAFMAUQBUAFRAVIBUAFSAVMBVAFVAVYBVAFWAVcBWAFZAVoBWAFaAVsBXAFdAV4BXAFeAV8BYAFhAWIBYAFiAWMBZAFlAWYBZAFmAWcBaAFpAWoBaAFqAWsBawFqAWwBawFsAW0BbQFsAW4BbQFuAW8BbwFuAXABbwFwAXEBcQFwAXIBcQFyAXMBcwFyAXQBcwF0AXUBdQF0AXYBdQF2AXcBdwF2AXgBdwF4AXkBeQF4AXoBeQF6AXsBewF6AXwBewF8AX0BfQF8AX4BfQF+AX8BfwF+AWkBfwFpAWgBgAGBAYIBggGDAYQBhAGFAYYBhgGHAYgBiAGJAYoBigGLAYABgAGCAYQBhAGGAYgBiAGKAYABhAGIAYABjAGNAY4BjgGPAZABkAGRAZIBkgGTAZQBlAGVAZYBlgGXAYwBjAGOAZABkAGSAZQBlAGWAYwBkAGUAYwBmAGZAZoBmAGaAZsBnAGdAZ4BnAGeAZ8BoAGhAaIBoAGiAaMBpAGlAaYBpAGmAacBqAGpAaoBqAGqAasBrAGtAa4BrAGuAa8BsAGxAbIBsAGyAbMBtAG1AbYBtAG2AbcBuAG5AboBuAG6AbsBvAG9Ab4BvAG+Ab8BwAHBAcIBwAHCAcMBxAHFAcYBxAHGAccByAHJAcoByAHKAcsBzAHNAc4BzAHOAc8B0AHRAdIB0AHSAdMB1AHVAdYB1AHWAdcB2AHZAdoB2AHaAdsB3AHdAd4B3AHeAd8B4AHhAeIB4AHiAeMB5AHlAeYB5AHmAecB6AHpAeoB6AHqAesB7AHtAe4B7AHuAe8B8AHxAfIB8AHyAfMB9AH1AfYB9AH2AfcB+AH5AfoB+AH6AfsB/AH9Af4B/AH+Af8BAAIBAgICAAICAgMCBAIFAgYCBAIGAgcCCAIJAgoCCAIKAgsCDAINAg4CDAIOAg8CEAIRAhICEAISAhMCFAIVAhYCFAIWAhcCGAIZAhoCGAIaAhsCHAIdAh4CHAIeAh8CIAIhAiICIAIiAiMCJAIlAiYCJAImAicCKAIpAioCKAIqAisCLAItAi4CLAIuAi8CMAIxAjICMAIyAjMCNAI1AjYCNAI2AjcCOAI5AjoCOAI6AjsCPAI9Aj4CPAI+Aj8CQAJBAkICQAJCAkMCRAJFAkYCRAJGAkcCSAJJAkoCSAJKAksCTAJNAk4CTAJOAk8CUAJRAlICUAJSAlMCVAJVAlYCVAJWAlcCWAJZAloCWAJaAlsCXAJdAl4CXAJeAl8CYAJhAmICYAJiAmMCZAJlAmYCZAJmAmcCaAJpAmoCaAJqAmsCbAJtAm4CbAJuAm8CcAJxAnICcAJyAnMCdAJ1AnYCdAJ2AncCeAJ5AnoCeAJ6AnsCfAJ9An4CfAJ+An8CgAKBAoICgAKCAoMChAKFAoYChAKGAocCiAKJAooCiAKKAosCjAKNAo4CjAKOAo8CkAKRApICkAKSApMClAKVApYClAKWApcCmAKZApoCmAKaApsCnAKdAp4CnAKeAp8CoAKhAqICoAKiAqMCpAKlAqYCpAKmAqcCqAKpAqoCqAKqAqsCrAKtAq4CrAKuAq8CsAKxArICsAKyArMCtAK1ArYCtAK2ArcCuAK5AroCuAK6ArsCvAK9Ar4CvAK+Ar8CwALBAsICwALCAsMCxALFAsYCxALGAscCyALJAsoCyALKAssCzALNAs4CzALOAs8C0ALRAtIC0ALSAtMC1ALVAtYC1ALWAtcC2ALZAtoC2ALaAtsC3ALdAt4C3ALeAt8C4ALhAuIC4ALiAuMC5ALlAuYC5ALmAucC6ALpAuoC6ALqAusC6wLqAuwC6wLsAu0C7QLsAu4C7QLuAu8C7wLuAvAC7wLwAvEC8QLwAvIC8QLyAvMC8wLyAvQC8wL0AvUC9QL0AvYC9QL2AvcC9wL2AvgC9wL4AvkC+QL4AvoC+QL6AvsC+wL6AukC+wLpAugC/AL9Av4C/gL/AgADAAMBAwIDAgMDAwQDBAMFA/wC/AL+AgADAAMCAwQDAAMEA/wCBgMHAwgDCAMJAwoDCgMLAwwDDAMNAw4DDgMPAwYDBgMIAwoDCgMMAw4DCgMOAwYD"],[538,1644,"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eQANAez/AACB2cWJeQANAez/fwAA2cWJeQAlAez/fwAA2cWJeQAlARQAfwAA2cWJeQANARQAfwAA2cWJeQANARQAAIEA2cWJbQANARQAAIEA2cWJbQANAez/AIEA2cWJeQANAez/AIEA2cWJeQAlAez/AH8A2cWJbQAlAez/AH8A2cWJbQAlARQAAH8A2cWJeQAlARQAAH8A2cWJAAABAAIAAAACAAMAAwACAAQAAwAEAAUABQAEAAYABQAGAAcABwAGAAgABwAIAAkACQAIAAoACQAKAAsACwAKAAwACwAMAA0ADQAMAA4ADQAOAA8ADwAOABAADwAQABEAEQAQABIAEQASABMAEwASABQAEwAUABUAFQAUABYAFQAWABcAFwAWAAEAFwABAAAAAQAYABkAAQAZAAIAAgAZABoAAgAaAAQABAAaABsABAAbAAYABgAbABwABgAcAAgACAAcAB0ACAAdAAoACgAdAB4ACgAeAAwADAAeAB8ADAAfAA4ADgAfACAADgAgABAAEAAgACEAEAAhABIAEgAhACIAEgAiABQAFAAiACMAFAAjABYAFgAjABgAFgAYAAEAGAAkACUAGAAlABkAGQAlACYAGQAmABoAGgAmACcAGgAnABsAGwAnACgAGwAoABwAHAAoACkAHAApAB0AHQApACoAHQAqAB4AHgAqACsAHgArAB8AHwArACwAHwAsACAAIAAsAC0AIAAtACEAIQAtAC4AIQAuACIAIgAuAC8AIgAvACMAIwAvACQAIwAkABgAJAAwADEAJAAxACUAJQAxADIAJQAyACYAJgAyADMAJgAzACcAJwAzADQAJwA0ACgAKAA0ADUAKAA1ACkAKQA1ADYAKQA2ACoAKgA2ADcAKgA3ACsAKwA3ADgAKwA4ACwALAA4ADkALAA5AC0ALQA5ADoALQA6AC4ALgA6ADsALgA7AC8ALwA7ADAALwAwACQAMAA8AD0AMAA9ADEAMQA9AD4AMQA+ADIAMgA+AD8AMgA/ADMAMwA/AEAAMwBAADQANABAAEEANABBADUANQBBAEIANQBCADYANgBCAEMANgBDADcANwBDAEQANwBEADgAOABEAEUAOABFADkAOQBFAEYAOQBGADoAOgBGAEcAOgBHADsAOwBHADwAOwA8ADAAPABIAEkAPABJAD0APQBJAEoAPQBKAD4APgBKAEsAPgBLAD8APwBLAEwAPwBMAEAAQABMAE0AQABNAEEAQQBNAE4AQQBOAEIAQgBOAE8AQgBPAEMAQwBPAFAAQwBQAEQARABQAFEARABRAEUARQBRAFIARQBSAEYARgBSAFMARgBTAEcARwBTAEgARwBIADwAVABVAFYAVgBXAFgAWABZAFoAWgBbAFwAXABdAF4AXgBfAFQAVABWAFgAWABaAFwAXABeAFQAWABcAFQAYABhAGIAYgBjAGQAZABlAGYAZgBnAGgAaABpAGoAagBrAGAAYABiAGQAZABmAGgAaABqAGAAZABoAGAAbABtAG4AbABuAG8AbwBuAHAAbwBwAHEAcQBwAHIAcQByAHMAcwByAHQAcwB0AHUAdQB0AHYAdQB2AHcAdwB2AHgAdwB4AHkAeQB4AHoAeQB6AHsAewB6AHwAewB8AH0AfQB8AH4AfQB+AH8AfwB+AG0AfwBtAGwAbQCAAIEAbQCBAG4AbgCBAIIAbgCCAHAAcACCAIMAcACDAHIAcgCDAIQAcgCEAHQAdACEAIUAdACFAHYAdgCFAIYAdgCGAHgAeACGAIcAeACHAHoAegCHAIgAegCIAHwAfACIAIkAfACJAH4AfgCJAIAAfgCAAG0AgACKAIsAgACLAIEAgQCLAIwAgQCMAIIAggCMAI0AggCNAIMAgwCNAI4AgwCOAIQAhACOAI8AhACPAIUAhQCPAJAAhQCQAIYAhgCQAJEAhgCRAIcAhwCRAJIAhwCSAIgAiACSAJMAiACTAIkAiQCTAIoAiQCKAIAAlACVAJYAlgCXAJgAmACZAJoAmgCbAJwAnACdAJQAlACWAJgAmACaAJwAmACcAJQAngCfAKAAoAChAKIAogCjAKQApAClAKYApgCnAJ4AngCgAKIAogCkAKYAogCmAJ4AqACpAKoAqACqAKsAqwCqAKwAqwCsAK0ArQCsAK4ArQCuAK8ArwCuALAArwCwALEAsQCwALIAsQCyALMAswCyAKkAswCpAKgAqQC0ALUAqQC1AKoAqgC1ALYAqgC2AKwArAC2ALcArAC3AK4ArgC3ALgArgC4ALAAsAC4ALkAsAC5ALIAsgC5ALQAsgC0AKkAugC7ALwAvAC9AL4AvgC/ALoAvAC+ALoAwADBAMIAwgDDAMQAxADFAMAAwgDEAMAAxgDHAMgAxgDIAMkAygDLAMwAygDMAM0AzgDPANAAzgDQANEA0gDTANQA0gDUANUA1gDXANgA1gDYANkA2gDbANwA2gDcAN0A3gDfAOAA3gDgAOEA4QDgAOIA4QDiAOMA4wDiAOQA4wDkAOUA5QDkAOYA5QDmAOcA5wDmAOgA5wDoAOkA6QDoAN8A6QDfAN4A3wDqAOsA3wDrAOAA4ADrAOwA4ADsAOIA4gDsAO0A4gDtAOQA5ADtAO4A5ADuAOYA5gDuAO8A5gDvAOgA6ADvAOoA6ADqAN8A8ADxAPIA8gDzAPQA9AD1APAA8gD0APAA9gD3APgA+AD5APoA+gD7APYA+AD6APYA/AD9AP4A/AD+AP8AAAEBAQIBAAECAQMBBAEFAQYBBAEGAQcBCAEJAQoBCAEKAQsBDAENAQ4BDAEOAQ8BEAERARIBEAESARMBFAEVARYBFAEWARcBGAEZARoBGAEaARsBHAEdAR4BHAEeAR8BIAEhASIBIAEiASMBJAElASYBJAEmAScBKAEpASoBKAEqASsBLAEtAS4BLAEuAS8BLwEuATABLwEwATEBMQEwATIBMQEyATMBMwEyATQBMwE0ATUBNQE0ATYBNQE2ATcBNwE2AS0BNwEtASwBLQE4ATkBLQE5AS4BLgE5AToBLgE6ATABMAE6ATsBMAE7ATIBMgE7ATwBMgE8ATQBNAE8AT0BNAE9ATYBNgE9ATgBNgE4AS0BPgE/AUABQAFBAUIBQgFDAT4BQAFCAT4BRAFFAUYBRgFHAUgBSAFJAUQBRgFIAUQBSgFLAUwBSgFMAU0BTgFPAVABTgFQAVEBUgFTAVQBUgFUAVUBVgFXAVgBVgFYAVkBWgFbAVwBWgFcAV0BXgFfAWABXgFgAWEBYgFjAWQBYgFkAWUBZgFnAWgBZgFoAWkBagFrAWwBagFsAW0BbgFvAXABbgFwAXEBcgFzAXQBcgF0AXUBdgF3AXgBdgF4AXkBegF7AXwBegF8AX0BfgF/AYABfgGAAYEBggGDAYQBggGEAYUBhgGHAYgBhgGIAYkBigGLAYwBigGMAY0BjgGPAZABjgGQAZEBkgGTAZQBkgGUAZUBlQGUAZYBlQGWAZcBlwGWAZgBlwGYAZkBmQGYAZoBmQGaAZsBmwGaAZwBmwGcAZ0BnQGcAZ4BnQGeAZ8BnwGeAaABnwGgAaEBoQGgAaIBoQGiAaMBowGiAaQBowGkAaUBpQGkAaYBpQGmAacBpwGmAagBpwGoAakBqQGoAZMBqQGTAZIBkwGqAasBkwGrAZQBlAGrAawBlAGsAZYBlgGsAa0BlgGtAZgBmAGtAa4BmAGuAZoBmgGuAa8BmgGvAZwBnAGvAbABnAGwAZ4BngGwAbEBngGxAaABoAGxAbIBoAGyAaIBogGyAbMBogGzAaQBpAGzAbQBpAG0AaYBpgG0AbUBpgG1AagBqAG1AaoBqAGqAZMBqgG2AbcBqgG3AasBqwG3AbgBqwG4AawBrAG4AbkBrAG5Aa0BrQG5AboBrQG6Aa4BrgG6AbsBrgG7Aa8BrwG7AbwBrwG8AbABsAG8Ab0BsAG9AbEBsQG9Ab4BsQG+AbIBsgG+Ab8BsgG/AbMBswG/AcABswHAAbQBtAHAAcEBtAHBAbUBtQHBAbYBtQG2AaoBwgHDAcQBxAHFAcYBxgHHAcgByAHJAcoBygHLAcwBzAHNAcIBwgHEAcYBxgHIAcoBygHMAcIBxgHKAcIBzgHPAdAB0AHRAdIB0gHTAdQB1AHVAdYB1gHXAdgB2AHZAc4BzgHQAdIB0gHUAdYB1gHYAc4B0gHWAc4B2gHbAdwB2gHcAd0B3QHcAd4B3QHeAd8B3wHeAeAB3wHgAeEB4QHgAeIB4QHiAeMB4wHiAeQB4wHkAeUB5QHkAeYB5QHmAecB5wHmAegB5wHoAekB6QHoAeoB6QHqAesB6wHqAewB6wHsAe0B7QHsAdsB7QHbAdoB7gHvAfAB8AHxAfIB8gHzAfQB9AH1AfYB9gH3Ae4B7gHwAfIB8gH0AfYB8gH2Ae4B+AH5AfoB+gH7AfwB/AH9Af4B/gH/AQACAAIBAvgB+AH6AfwB/AH+AQAC/AEAAvgBAgIDAgQCAgIEAgUCBgIHAggCBgIIAgkCCgILAgwCCgIMAg0CDgIPAhACDgIQAhECEgITAhQCEgIUAhUCFgIXAhgCFgIYAhkC"],[120,396,"OgAr/gAAYq8AMDkyXgBV/gAAfOQAMDkyRQBV/jkAWuZWMDkyKQAr/iwARbhPMDkyCgBV/lEABeh9MDkyAAAr/j4A+ctzMDkyz/9V/jkAq+VbMDky1/8r/iwAqtRSMDkytv9V/gAAheEAMDkyxv8r/gAAiNUAMDkyz/9V/sf/q+WlMDky1/8r/tT/qtSuMDkyCgBV/q//BeiDMDkyAAAr/sL/+cuNMDkyRQBV/sf/WuaqMDkyKQAr/tT/RbixMDkyUwCM/gAAf/sAMDkyOwCM/jcAVvteMDkyAACM/k4A/Pd/MDkyxf+M/jcAp/BZMDkyrf+M/gAAg+wAMDkyxf+M/sn/p/CnMDkyAACM/rL//PeBMDkyOwCM/sn/VvuiMDkyXACs/gAAfu8AMDkyQgCs/jsAV/FbMDkyAgCs/lQAAvJ+MDkywv+s/jsArO9dMDkyqP+s/gAAg+wAMDkywv+s/sX/rO+jMDkyAgCs/qz/AvKCMDkyQgCs/sX/V/GlMDkyXwBC/wAAf/0AMDkyQABC/z4AVP5fMDky9v9C/1gAAPt/MDkyrP9C/z4ArPJeMDkyjf9C/wAAg+wAMDkyrP9C/8L/rPKiMDky9v9C/6j/APuBMDkyQABC/8L/VP6hMDkyZQDT/wAAfRYAMDkyQgDT/0IAUhRfMDky7v/T/14A/xB+MDkymv/T/0IArA5eMDkyd//T/wAAgg4AMDkymv/T/77/rA6iMDky7v/T/6L//xCCMDkyQgDT/77/UhShMDkyQAApAAAAdTIAMDkyKAApAC8ASyxdMDky7f8pAEMAACZ5MDkysv8pAC8AtCpdMDkymv8pAAAAijAAMDkysv8pANH/tCqjMDky7f8pAL3/ACaHMDkyKAApANH/SyyjMDkyKQAr/tT/AIEAMDkyOgAr/gAAAIEAMDkyKQAr/iwAAIEAMDkyAAAr/j4AAIEAMDky1/8r/iwAAIEAMDkyxv8r/gAAAIEAMDky1/8r/tT/AIEAMDkyAAAr/sL/AIEAMDkyQAApAAAAAH8AMDkyKAApANH/AH8AMDky7f8pAL3/AH8AMDkysv8pANH/AH8AMDkymv8pAAAAAH8AMDkysv8pAC8AAH8AMDky7f8pAEMAAH8AMDkyKAApAC8AAH8AMDkyMQDW/sH/AAB/OUI+MQBm/8H/AAB/OUI+rf9m/8H/AAB/OUI+rf/W/sH/AAB/OUI+rf/W/sH/gQAAOUI+rf9m/8H/gQAAOUI+rf9m/5f/gQAAOUI+rf/W/pf/gQAAOUI+rf/W/pf/AACBOUI+rf9m/5f/AACBOUI+MQBm/5f/AACBOUI+MQDW/pf/AACBOUI+MQDW/pf/fwAAOUI+MQBm/5f/fwAAOUI+MQBm/8H/fwAAOUI+MQDW/sH/fwAAOUI+MQDW/sH/AIEAOUI+rf/W/sH/AIEAOUI+rf/W/pf/AIEAOUI+MQDW/pf/AIEAOUI+MQBm/5f/AH8AOUI+rf9m/5f/AH8AOUI+rf9m/8H/AH8AOUI+MQBm/8H/AH8AOUI+OwA5/7n/AAB/JC0sOwBk/7n/AAB/JC0sqf9k/7n/AAB/JC0sqf85/7n/AAB/JC0sqf85/7n/gQAAJC0sqf9k/7n/gQAAJC0sqf9k/4//gQAAJC0sqf85/4//gQAAJC0sqf85/4//AACBJC0sqf9k/4//AACBJC0sOwBk/4//AACBJC0sOwA5/4//AACBJC0sOwA5/4//fwAAJC0sOwBk/4//fwAAJC0sOwBk/7n/fwAAJC0sOwA5/7n/fwAAJC0sOwA5/7n/AIEAJC0sqf85/7n/AIEAJC0sqf85/4//AIEAJC0sOwA5/4//AIEAJC0sOwBk/4//AH8AJC0sqf9k/4//AH8AJC0sqf9k/7n/AH8AJC0sOwBk/7n/AH8AJC0sAAABAAIAAAACAAMAAwACAAQAAwAEAAUABQAEAAYABQAGAAcABwAGAAgABwAIAAkACQAIAAoACQAKAAsACwAKAAwACwAMAA0ADQAMAA4ADQAOAA8ADwAOAAEADwABAAAAAQAQABEAAQARAAIAAgARABIAAgASAAQABAASABMABAATAAYABgATABQABgAUAAgACAAUABUACAAVAAoACgAVABYACgAWAAwADAAWABcADAAXAA4ADgAXABAADgAQAAEAEAAYABkAEAAZABEAEQAZABoAEQAaABIAEgAaABsAEgAbABMAEwAbABwAEwAcABQAFAAcAB0AFAAdABUAFQAdAB4AFQAeABYAFgAeAB8AFgAfABcAFwAfABgAFwAYABAAGAAgACEAGAAhABkAGQAhACIAGQAiABoAGgAiACMAGgAjABsAGwAjACQAGwAkABwAHAAkACUAHAAlAB0AHQAlACYAHQAmAB4AHgAmACcAHgAnAB8AHwAnACAAHwAgABgAIAAoACkAIAApACEAIQApACoAIQAqACIAIgAqACsAIgArACMAIwArACwAIwAsACQAJAAsAC0AJAAtACUAJQAtAC4AJQAuACYAJgAuAC8AJgAvACcAJwAvACgAJwAoACAAKAAwADEAKAAxACkAKQAxADIAKQAyACoAKgAyADMAKgAzACsAKwAzADQAKwA0ACwALAA0ADUALAA1AC0ALQA1ADYALQA2AC4ALgA2ADcALgA3AC8ALwA3ADAALwAwACgAOAA5ADoAOgA7ADwAPAA9AD4APgA/ADgAOAA6ADwAPAA+ADgAQABBAEIAQgBDAEQARABFAEYARgBHAEAAQABCAEQARABGAEAASABJAEoASABKAEsATABNAE4ATABOAE8AUABRAFIAUABSAFMAVABVAFYAVABWAFcAWABZAFoAWABaAFsAXABdAF4AXABeAF8AYABhAGIAYABiAGMAZABlAGYAZABmAGcAaABpAGoAaABqAGsAbABtAG4AbABuAG8AcABxAHIAcAByAHMAdAB1AHYAdAB2AHcA"],[64,276,"OABr/gAAf/YAMDkyPwC9/gAAf/sAMDkyKgC9/jMAWf1bMDkyKABr/isAXPVXMDky+P+9/kgA/AJ/MDkyAABr/j0AA+5+MDkyxv+9/jMAowVWMDky2P9r/isAqeRYMDkysf+9/gAAgQYAMDkyyP9r/gAAhd8AMDkyxv+9/s3/owWqMDky2P9r/tX/qeSoMDky+P+9/rj//AKBMDkyAABr/sP/A+6CMDkyKgC9/s3/Wf2lMDkyKABr/tX/XPWpMDkyPwDm/gAAfwEAMDkyLQDm/i4AXAJYMDkyAADm/kEABgV/MDky0//m/i4AqgZdMDkywf/m/gAAgQYAMDky0//m/tL/qgajMDkyAADm/r//BgWBMDkyLQDm/tL/XAKoMDkyPgBZ/wAAf/cAMDkyJwBZ/zQAV/hdMDky7v9Z/0oA+/h/MDkytf9Z/zQApfhYMDkynv9Z/wAAgfcAMDkytf9Z/8z/pfioMDky7v9Z/7b/+/iBMDkyJwBZ/8z/V/ijMDkyUADQ/wAAf/0AMDkyOQDQ/zgAWQBaMDkyAADQ/08AAgZ/MDkyx//Q/zgAqg1cMDkysP/Q/wAAghAAMDkyx//Q/8j/qg2kMDkyAADQ/7H/AgaBMDkyOQDQ/8j/WQCmMDkySAAaAAAAfg4AMDkyMwAaADAAWBBaMDkyAAAaAEQAABJ+MDkyzf8aADAAqBBaMDkyuP8aAAAAgg4AMDkyzf8aAND/qBCmMDkyAAAaALz/ABKCMDkyMwAaAND/WBCmMDkyKABr/tX/AIEAMDkyOABr/gAAAIEAMDkyKABr/isAAIEAMDkyAABr/j0AAIEAMDky2P9r/isAAIEAMDkyyP9r/gAAAIEAMDky2P9r/tX/AIEAMDkyAABr/sP/AIEAMDkySAAaAAAAAH8AMDkyMwAaAND/AH8AMDkyAAAaALz/AH8AMDkyzf8aAND/AH8AMDkyuP8aAAAAAH8AMDkyzf8aADAAAH8AMDkyAAAaAEQAAH8AMDkyMwAaADAAAH8AMDkyAAABAAIAAAACAAMAAwACAAQAAwAEAAUABQAEAAYABQAGAAcABwAGAAgABwAIAAkACQAIAAoACQAKAAsACwAKAAwACwAMAA0ADQAMAA4ADQAOAA8ADwAOAAEADwABAAAAAQAQABEAAQARAAIAAgARABIAAgASAAQABAASABMABAATAAYABgATABQABgAUAAgACAAUABUACAAVAAoACgAVABYACgAWAAwADAAWABcADAAXAA4ADgAXABAADgAQAAEAEAAYABkAEAAZABEAEQAZABoAEQAaABIAEgAaABsAEgAbABMAEwAbABwAEwAcABQAFAAcAB0AFAAdABUAFQAdAB4AFQAeABYAFgAeAB8AFgAfABcAFwAfABgAFwAYABAAGAAgACEAGAAhABkAGQAhACIAGQAiABoAGgAiACMAGgAjABsAGwAjACQAGwAkABwAHAAkACUAHAAlAB0AHQAlACYAHQAmAB4AHgAmACcAHgAnAB8AHwAnACAAHwAgABgAIAAoACkAIAApACEAIQApACoAIQAqACIAIgAqACsAIgArACMAIwArACwAIwAsACQAJAAsAC0AJAAtACUAJQAtAC4AJQAuACYAJgAuAC8AJgAvACcAJwAvACgAJwAoACAAMAAxADIAMgAzADQANAA1ADYANgA3ADAAMAAyADQANAA2ADAAOAA5ADoAOgA7ADwAPAA9AD4APgA/ADgAOAA6ADwAPAA+ADgA"],[112,348,"0wC2/wAAf/gAGRgZ1gDa/wAAfwoAGRgZqQDa/zAAQAduGRgZpwC2/zEAPP5wGRgZPADa/0QAAQN/GRgZPAC2/0UAAAJ/GRgZz//a/zAAwQJuGRgZ0f+2/zEAxP5wGRgZov/a/wAAgQIAGRgZpf+2/wAAgfgAGRgZz//a/9D/wQKSGRgZ0f+2/8//xP6QGRgZPADa/7z/AQOBGRgZPAC2/7v/AAKBGRgZqQDa/9D/QAeSGRgZpwC2/8//PP6QGRgZywAEAAAAaUcAGRgZoAAEAC8AOzxfGRgZOQAEAEMABw5+GRgZ0v8EAC8AwP5uGRgZp/8EAAAAgQkAGRgZ0v8EANH/wP6SGRgZOQAEAL3/Bw6CGRgZoAAEANH/OzyhGRgZdgAnAAAAU2AAGRgZWQAnADEAPDNkGRgZEwAnAEUA+/x/GRgZzf8nADEAs/hlGRgZsP8nAAAAgQEAGRgZzf8nAM//s/ibGRgZEwAnALv/+/yBGRgZWQAnAM//PDOcGRgZTwB9AAAAdTAAGRgZOAB9ADMASRllGRgZAAB9AEgA+/5/GRgZyP99ADMArflgGRgZsf99AAAAgfwAGRgZyP99AM3/rfmgGRgZAAB9ALj/+/6BGRgZOAB9AM3/SRmbGRgZpwC2/8//AIEAGRgZ0wC2/wAAAIEAGRgZpwC2/zEAAIEAGRgZPAC2/0UAAIEAGRgZ0f+2/zEAAIEAGRgZpf+2/wAAAIEAGRgZ0f+2/8//AIEAGRgZPAC2/7v/AIEAGRgZTwB9AAAAAH8AGRgZOAB9AM3/AH8AGRgZAAB9ALj/AH8AGRgZyP99AM3/AH8AGRgZsf99AAAAAH8AGRgZyP99ADMAAH8AGRgZAAB9AEgAAH8AGRgZOAB9ADMAAH8AGRgZ1wC0/wAAf/wADhIQ2ADP/wAAf/wADhIQqgDP/zQAQP5uDhIQqgC0/zQAP/5vDhIQPADP/0kAAAB/DhIQPAC0/0kAAAB/DhIQzv/P/zQAwP5uDhIQzv+0/zQAwf5vDhIQoP/P/wAAgfwADhIQof+0/wAAgfwADhIQzv/P/8z/wP6SDhIQzv+0/8z/wf6RDhIQPADP/7f/AACBDhIQPAC0/7f/AACBDhIQqgDP/8z/QP6SDhIQqgC0/8z/P/6RDhIQqgC0/8z/AIEADhIQ1wC0/wAAAIEADhIQqgC0/zQAAIEADhIQPAC0/0kAAIEADhIQzv+0/zQAAIEADhIQof+0/wAAAIEADhIQzv+0/8z/AIEADhIQPAC0/7f/AIEADhIQ2ADP/wAAAH8ADhIQqgDP/8z/AH8ADhIQPADP/7f/AH8ADhIQzv/P/8z/AH8ADhIQoP/P/wAAAH8ADhIQzv/P/zQAAH8ADhIQPADP/0kAAH8ADhIQqgDP/zQAAH8ADhIQaQAYACYAAAB/SUIxaQBGACYAAAB/SUIxRQBGACYAAAB/SUIxRQAYACYAAAB/SUIxRQAYACYAgQAASUIxRQBGACYAgQAASUIxRQBGANr/gQAASUIxRQAYANr/gQAASUIxRQAYANr/AACBSUIxRQBGANr/AACBSUIxaQBGANr/AACBSUIxaQAYANr/AACBSUIxaQAYANr/fwAASUIxaQBGANr/fwAASUIxaQBGACYAfwAASUIxaQAYACYAfwAASUIxaQAYACYAAIEASUIxRQAYACYAAIEASUIxRQAYANr/AIEASUIxaQAYANr/AIEASUIxaQBGANr/AH8ASUIxRQBGANr/AH8ASUIxRQBGACYAAH8ASUIxaQBGACYAAH8ASUIxAAABAAIAAAACAAMAAwACAAQAAwAEAAUABQAEAAYABQAGAAcABwAGAAgABwAIAAkACQAIAAoACQAKAAsACwAKAAwACwAMAA0ADQAMAA4ADQAOAA8ADwAOAAEADwABAAAAAQAQABEAAQARAAIAAgARABIAAgASAAQABAASABMABAATAAYABgATABQABgAUAAgACAAUABUACAAVAAoACgAVABYACgAWAAwADAAWABcADAAXAA4ADgAXABAADgAQAAEAEAAYABkAEAAZABEAEQAZABoAEQAaABIAEgAaABsAEgAbABMAEwAbABwAEwAcABQAFAAcAB0AFAAdABUAFQAdAB4AFQAeABYAFgAeAB8AFgAfABcAFwAfABgAFwAYABAAGAAgACEAGAAhABkAGQAhACIAGQAiABoAGgAiACMAGgAjABsAGwAjACQAGwAkABwAHAAkACUAHAAlAB0AHQAlACYAHQAmAB4AHgAmACcAHgAnAB8AHwAnACAAHwAgABgAKAApACoAKgArACwALAAtAC4ALgAvACgAKAAqACwALAAuACgAMAAxADIAMgAzADQANAA1ADYANgA3ADAAMAAyADQANAA2ADAAOAA5ADoAOAA6ADsAOwA6ADwAOwA8AD0APQA8AD4APQA+AD8APwA+AEAAPwBAAEEAQQBAAEIAQQBCAEMAQwBCAEQAQwBEAEUARQBEAEYARQBGAEcARwBGADkARwA5ADgASABJAEoASgBLAEwATABNAE4ATgBPAEgASABKAEwATABOAEgAUABRAFIAUgBTAFQAVABVAFYAVgBXAFAAUABSAFQAVABWAFAAWABZAFoAWABaAFsAXABdAF4AXABeAF8AYABhAGIAYABiAGMAZABlAGYAZABmAGcAaABpAGoAaABqAGsAbABtAG4AbABuAG8A"],[120,396,"MwC7/gAAfvAAKUdCPgAQ/wAAe+EAKUdCLAAQ/yoAV+FXKUdCJAC7/iUAWfJaKUdCAAAQ/zwAAOF7KUdCAAC7/jQAAPN+KUdC1P8Q/yoAqeFXKUdC3P+7/iUAp/JaKUdCwv8Q/wAAheEAKUdCzf+7/gAAgvAAKUdC1P8Q/9b/qeGpKUdC3P+7/tv/p/KmKUdCAAAQ/8T/AOGFKUdCAAC7/sz/APOCKUdCLAAQ/9b/V+GpKUdCJAC7/tv/WfKmKUdCSwAz/wAAfecAKUdCNQAz/zQAV+dZKUdCAAAz/0oAAOd8KUdCy/8z/zQAqedZKUdCtf8z/wAAg+cAKUdCy/8z/8z/qeenKUdCAAAz/7b/AOeEKUdCNQAz/8z/V+enKUdCUQCs/wAAfwEAKUdCOQCs/zgAWQFbKUdCAACs/08AAAJ/KUdCx/+s/zgApwFbKUdCr/+s/wAAgQEAKUdCx/+s/8j/pwGlKUdCAACs/7H/AAKBKUdCOQCs/8j/WQGlKUdCTAAMAAAAdy4AKUdCNgAMADIAVC1VKUdCAAAMAEcAACx3KUdCyv8MADIArC1VKUdCtP8MAAAAiS4AKUdCyv8MAM7/rC2rKUdCAAAMALn/ACyJKUdCNgAMAM7/VC2rKUdCJAA3AAAAXlUAKUdCGQA3ABsAQlJHKUdCAAA3ACYAAE9kKUdC5/83ABsAvlJHKUdC3P83AAAAolUAKUdC5/83AOX/vlK5KUdCAAA3ANr/AE+cKUdCGQA3AOX/QlK5KUdCJAC7/tv/AIEAKUdCMwC7/gAAAIEAKUdCJAC7/iUAAIEAKUdCAAC7/jQAAIEAKUdC3P+7/iUAAIEAKUdCzf+7/gAAAIEAKUdC3P+7/tv/AIEAKUdCAAC7/sz/AIEAKUdCJAA3AAAAAH8AKUdCGQA3AOX/AH8AKUdCAAA3ANr/AH8AKUdC5/83AOX/AH8AKUdC3P83AAAAAH8AKUdC5/83ABsAAH8AKUdCAAA3ACYAAH8AKUdCGQA3ABsAAH8AKUdCSwAh/wAAfvQAUV5UTgBC/wAAfvQAUV5UNwBC/zYAWfVaUV5UNQAh/zQAWfVaUV5UAABC/00AAPV+UV5UAAAh/0oAAPV+UV5Uyf9C/zYAp/VaUV5Uy/8h/zQAp/VaUV5Usv9C/wAAgvQAUV5Utf8h/wAAgvQAUV5Uyf9C/8r/p/WmUV5Uy/8h/8z/p/WmUV5UAABC/7P/APWCUV5UAAAh/7b/APWCUV5UNwBC/8r/WfWmUV5UNQAh/8z/WfWmUV5UNQAh/8z/AIEAUV5USwAh/wAAAIEAUV5UNQAh/zQAAIEAUV5UAAAh/0oAAIEAUV5Uy/8h/zQAAIEAUV5Utf8h/wAAAIEAUV5Uy/8h/8z/AIEAUV5UAAAh/7b/AIEAUV5UTgBC/wAAAH8AUV5UNwBC/8r/AH8AUV5UAABC/7P/AH8AUV5Uyf9C/8r/AH8AUV5Usv9C/wAAAH8AUV5Uyf9C/zYAAH8AUV5UAABC/00AAH8AUV5UNwBC/zYAAH8AUV5UGgBs/7z/AAB/wLCIGgCl/7z/AAB/wLCI5v+l/7z/AAB/wLCI5v9s/7z/AAB/wLCI5v9s/7z/gQAAwLCI5v+l/7z/gQAAwLCI5v+l/7L/gQAAwLCI5v9s/7L/gQAAwLCI5v9s/7L/AACBwLCI5v+l/7L/AACBwLCIGgCl/7L/AACBwLCIGgBs/7L/AACBwLCIGgBs/7L/fwAAwLCIGgCl/7L/fwAAwLCIGgCl/7z/fwAAwLCIGgBs/7z/fwAAwLCIGgBs/7z/AIEAwLCI5v9s/7z/AIEAwLCI5v9s/7L/AIEAwLCIGgBs/7L/AIEAwLCIGgCl/7L/AH8AwLCI5v+l/7L/AH8AwLCI5v+l/7z/AH8AwLCIGgCl/7z/AH8AwLCIAAABAAIAAAACAAMAAwACAAQAAwAEAAUABQAEAAYABQAGAAcABwAGAAgABwAIAAkACQAIAAoACQAKAAsACwAKAAwACwAMAA0ADQAMAA4ADQAOAA8ADwAOAAEADwABAAAAAQAQABEAAQARAAIAAgARABIAAgASAAQABAASABMABAATAAYABgATABQABgAUAAgACAAUABUACAAVAAoACgAVABYACgAWAAwADAAWABcADAAXAA4ADgAXABAADgAQAAEAEAAYABkAEAAZABEAEQAZABoAEQAaABIAEgAaABsAEgAbABMAEwAbABwAEwAcABQAFAAcAB0AFAAdABUAFQAdAB4AFQAeABYAFgAeAB8AFgAfABcAFwAfABgAFwAYABAAGAAgACEAGAAhABkAGQAhACIAGQAiABoAGgAiACMAGgAjABsAGwAjACQAGwAkABwAHAAkACUAHAAlAB0AHQAlACYAHQAmAB4AHgAmACcAHgAnAB8AHwAnACAAHwAgABgAIAAoACkAIAApACEAIQApACoAIQAqACIAIgAqACsAIgArACMAIwArACwAIwAsACQAJAAsAC0AJAAtACUAJQAtAC4AJQAuACYAJgAuAC8AJgAvACcAJwAvACgAJwAoACAAMAAxADIAMgAzADQANAA1ADYANgA3ADAAMAAyADQANAA2ADAAOAA5ADoAOgA7ADwAPAA9AD4APgA/ADgAOAA6ADwAPAA+ADgAQABBAEIAQABCAEMAQwBCAEQAQwBEAEUARQBEAEYARQBGAEcARwBGAEgARwBIAEkASQBIAEoASQBKAEsASwBKAEwASwBMAE0ATQBMAE4ATQBOAE8ATwBOAEEATwBBAEAAUABRAFIAUgBTAFQAVABVAFYAVgBXAFAAUABSAFQAVABWAFAAWABZAFoAWgBbAFwAXABdAF4AXgBfAFgAWABaAFwAXABeAFgAYABhAGIAYABiAGMAZABlAGYAZABmAGcAaABpAGoAaABqAGsAbABtAG4AbABuAG8AcABxAHIAcAByAHMAdAB1AHYAdAB2AHcA"],[166,588,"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ZwBmAFkAZwBZAFgAWQBoAGkAWQBpAFoAWgBpAGoAWgBqAFwAXABqAGsAXABrAF4AXgBrAGwAXgBsAGAAYABsAG0AYABtAGIAYgBtAG4AYgBuAGQAZABuAG8AZABvAGYAZgBvAGgAZgBoAFkAaABwAHEAaABxAGkAaQBxAHIAaQByAGoAagByAHMAagBzAGsAawBzAHQAawB0AGwAbAB0AHUAbAB1AG0AbQB1AHYAbQB2AG4AbgB2AHcAbgB3AG8AbwB3AHAAbwBwAGgAeAB5AHoAegB7AHwAfAB9AH4AfgB/AHgAeAB6AHwAfAB+AHgAgACBAIIAggCDAIQAhACFAIYAhgCHAIAAgACCAIQAhACGAIAAiACJAIoAiACKAIsAiwCKAIwAiwCMAI0AjQCMAI4AjQCOAI8AjwCOAJAAjwCQAJEAkQCQAJIAkQCSAJMAkwCSAIkAkwCJAIgAiQCUAJUAiQCVAIoAigCVAJYAigCWAIwAjACWAJcAjACXAI4AjgCXAJgAjgCYAJAAkACYAJkAkACZAJIAkgCZAJQAkgCUAIkAmgCbAJwAnACdAJ4AngCfAJoAnACeAJoAoAChAKIAogCjAKQApAClAKAAogCkAKAA"],[120,396,"OgAr/gAAYq8AMDkyXgBV/gAAfOQAMDkyRQBV/jkAWuZWMDkyKQAr/iwARbhPMDkyCgBV/lEABeh9MDkyAAAr/j4A+ctzMDkyz/9V/jkAq+VbMDky1/8r/iwAqtRSMDkytv9V/gAAheEAMDkyxv8r/gAAiNUAMDkyz/9V/sf/q+WlMDky1/8r/tT/qtSuMDkyCgBV/q//BeiDMDkyAAAr/sL/+cuNMDkyRQBV/sf/WuaqMDkyKQAr/tT/RbixMDkyUwCM/gAAf/sAMDkyOwCM/jcAVvteMDkyAACM/k4A/Pd/MDkyxf+M/jcAp/BZMDkyrf+M/gAAg+wAMDkyxf+M/sn/p/CnMDkyAACM/rL//PeBMDkyOwCM/sn/VvuiMDkyXACs/gAAfu8AMDkyQgCs/jsAV/FbMDkyAgCs/lQAAvJ+MDkywv+s/jsArO9dMDkyqP+s/gAAg+wAMDkywv+s/sX/rO+jMDkyAgCs/qz/AvKCMDkyQgCs/sX/V/GlMDkyXwBC/wAAf/0AMDkyQABC/z4AVP5fMDky9v9C/1gAAPt/MDkyrP9C/z4ArPJeMDkyjf9C/wAAg+wAMDkyrP9C/8L/rPKiMDky9v9C/6j/APuBMDkyQABC/8L/VP6hMDkyZQDT/wAAfRYAMDkyQgDT/0IAUhRfMDky7v/T/14A/xB+MDkymv/T/0IArA5eMDkyd//T/wAAgg4AMDkymv/T/77/rA6iMDky7v/T/6L//xCCMDkyQgDT/77/UhShMDkyQAApAAAAdTIAMDkyKAApAC8ASyxdMDky7f8pAEMAACZ5MDkysv8pAC8AtCpdMDkymv8pAAAAijAAMDkysv8pANH/tCqjMDky7f8pAL3/ACaHMDkyKAApANH/SyyjMDkyKQAr/tT/AIEAMDkyOgAr/gAAAIEAMDkyKQAr/iwAAIEAMDkyAAAr/j4AAIEAMDky1/8r/iwAAIEAMDkyxv8r/gAAAIEAMDky1/8r/tT/AIEAMDkyAAAr/sL/AIEAMDkyQAApAAAAAH8AMDkyKAApANH/AH8AMDky7f8pAL3/AH8AMDkysv8pANH/AH8AMDkymv8pAAAAAH8AMDkysv8pAC8AAH8AMDky7f8pAEMAAH8AMDkyKAApAC8AAH8AMDkyMQDW/mkAAAB/OUI+MQBm/2kAAAB/OUI+rf9m/2kAAAB/OUI+rf/W/mkAAAB/OUI+rf/W/mkAgQAAOUI+rf9m/2kAgQAAOUI+rf9m/z8AgQAAOUI+rf/W/j8AgQAAOUI+rf/W/j8AAACBOUI+rf9m/z8AAACBOUI+MQBm/z8AAACBOUI+MQDW/j8AAACBOUI+MQDW/j8AfwAAOUI+MQBm/z8AfwAAOUI+MQBm/2kAfwAAOUI+MQDW/mkAfwAAOUI+MQDW/mkAAIEAOUI+rf/W/mkAAIEAOUI+rf/W/j8AAIEAOUI+MQDW/j8AAIEAOUI+MQBm/z8AAH8AOUI+rf9m/z8AAH8AOUI+rf9m/2kAAH8AOUI+MQBm/2kAAH8AOUI+OwA5/3EAAAB/JC0sOwBk/3EAAAB/JC0sqf9k/3EAAAB/JC0sqf85/3EAAAB/JC0sqf85/3EAgQAAJC0sqf9k/3EAgQAAJC0sqf9k/0cAgQAAJC0sqf85/0cAgQAAJC0sqf85/0cAAACBJC0sqf9k/0cAAACBJC0sOwBk/0cAAACBJC0sOwA5/0cAAACBJC0sOwA5/0cAfwAAJC0sOwBk/0cAfwAAJC0sOwBk/3EAfwAAJC0sOwA5/3EAfwAAJC0sOwA5/3EAAIEAJC0sqf85/3EAAIEAJC0sqf85/0cAAIEAJC0sOwA5/0cAAIEAJC0sOwBk/0cAAH8AJC0sqf9k/0cAAH8AJC0sqf9k/3EAAH8AJC0sOwBk/3EAAH8AJC0sAAABAAIAAAACAAMAAwACAAQAAwAEAAUABQAEAAYABQAGAAcABwAGAAgABwAIAAkACQAIAAoACQAKAAsACwAKAAwACwAMAA0ADQAMAA4ADQAOAA8ADwAOAAEADwABAAAAAQAQABEAAQARAAIAAgARABIAAgASAAQABAASABMABAATAAYABgATABQABgAUAAgACAAUABUACAAVAAoACgAVABYACgAWAAwADAAWABcADAAXAA4ADgAXABAADgAQAAEAEAAYABkAEAAZABEAEQAZABoAEQAaABIAEgAaABsAEgAbABMAEwAbABwAEwAcABQAFAAcAB0AFAAdABUAFQAdAB4AFQAeABYAFgAeAB8AFgAfABcAFwAfABgAFwAYABAAGAAgACEAGAAhABkAGQAhACIAGQAiABoAGgAiACMAGgAjABsAGwAjACQAGwAkABwAHAAkACUAHAAlAB0AHQAlACYAHQAmAB4AHgAmACcAHgAnAB8AHwAnACAAHwAgABgAIAAoACkAIAApACEAIQApACoAIQAqACIAIgAqACsAIgArACMAIwArACwAIwAsACQAJAAsAC0AJAAtACUAJQAtAC4AJQAuACYAJgAuAC8AJgAvACcAJwAvACgAJwAoACAAKAAwADEAKAAxACkAKQAxADIAKQAyACoAKgAyADMAKgAzACsAKwAzADQAKwA0ACwALAA0ADUALAA1AC0ALQA1ADYALQA2AC4ALgA2ADcALgA3AC8ALwA3ADAALwAwACgAOAA5ADoAOgA7ADwAPAA9AD4APgA/ADgAOAA6ADwAPAA+ADgAQABBAEIAQgBDAEQARABFAEYARgBHAEAAQABCAEQARABGAEAASABJAEoASABKAEsATABNAE4ATABOAE8AUABRAFIAUABSAFMAVABVAFYAVABWAFcAWABZAFoAWABaAFsAXABdAF4AXABeAF8AYABhAGIAYABiAGMAZABlAGYAZABmAGcAaABpAGoAaABqAGsAbABtAG4AbABuAG8AcABxAHIAcAByAHMAdAB1AHYAdAB2AHcA"],[64,276,"OABr/gAAf/YAMDkyPwC9/gAAf/sAMDkyKgC9/jMAWf1bMDkyKABr/isAXPVXMDky+P+9/kgA/AJ/MDkyAABr/j0AA+5+MDkyxv+9/jMAowVWMDky2P9r/isAqeRYMDkysf+9/gAAgQYAMDkyyP9r/gAAhd8AMDkyxv+9/s3/owWqMDky2P9r/tX/qeSoMDky+P+9/rj//AKBMDkyAABr/sP/A+6CMDkyKgC9/s3/Wf2lMDkyKABr/tX/XPWpMDkyPwDm/gAAfwEAMDkyLQDm/i4AXAJYMDkyAADm/kEABgV/MDky0//m/i4AqgZdMDkywf/m/gAAgQYAMDky0//m/tL/qgajMDkyAADm/r//BgWBMDkyLQDm/tL/XAKoMDkyPgBZ/wAAf/cAMDkyJwBZ/zQAV/hdMDky7v9Z/0oA+/h/MDkytf9Z/zQApfhYMDkynv9Z/wAAgfcAMDkytf9Z/8z/pfioMDky7v9Z/7b/+/iBMDkyJwBZ/8z/V/ijMDkyUADQ/wAAf/0AMDkyOQDQ/zgAWQBaMDkyAADQ/08AAgZ/MDkyx//Q/zgAqg1cMDkysP/Q/wAAghAAMDkyx//Q/8j/qg2kMDkyAADQ/7H/AgaBMDkyOQDQ/8j/WQCmMDkySAAaAAAAfg4AMDkyMwAaADAAWBBaMDkyAAAaAEQAABJ+MDkyzf8aADAAqBBaMDkyuP8aAAAAgg4AMDkyzf8aAND/qBCmMDkyAAAaALz/ABKCMDkyMwAaAND/WBCmMDkyKABr/tX/AIEAMDkyOABr/gAAAIEAMDkyKABr/isAAIEAMDkyAABr/j0AAIEAMDky2P9r/isAAIEAMDkyyP9r/gAAAIEAMDky2P9r/tX/AIEAMDkyAABr/sP/AIEAMDkySAAaAAAAAH8AMDkyMwAaAND/AH8AMDkyAAAaALz/AH8AMDkyzf8aAND/AH8AMDkyuP8aAAAAAH8AMDkyzf8aADAAAH8AMDkyAAAaAEQAAH8AMDkyMwAaADAAAH8AMDkyAAABAAIAAAACAAMAAwACAAQAAwAEAAUABQAEAAYABQAGAAcABwAGAAgABwAIAAkACQAIAAoACQAKAAsACwAKAAwACwAMAA0ADQAMAA4ADQAOAA8ADwAOAAEADwABAAAAAQAQABEAAQARAAIAAgARABIAAgASAAQABAASABMABAATAAYABgATABQABgAUAAgACAAUABUACAAVAAoACgAVABYACgAWAAwADAAWABcADAAXAA4ADgAXABAADgAQAAEAEAAYABkAEAAZABEAEQAZABoAEQAaABIAEgAaABsAEgAbABMAEwAbABwAEwAcABQAFAAcAB0AFAAdABUAFQAdAB4AFQAeABYAFgAeAB8AFgAfABcAFwAfABgAFwAYABAAGAAgACEAGAAhABkAGQAhACIAGQAiABoAGgAiACMAGgAjABsAGwAjACQAGwAkABwAHAAkACUAHAAlAB0AHQAlACYAHQAmAB4AHgAmACcAHgAnAB8AHwAnACAAHwAgABgAIAAoACkAIAApACEAIQApACoAIQAqACIAIgAqACsAIgArACMAIwArACwAIwAsACQAJAAsAC0AJAAtACUAJQAtAC4AJQAuACYAJgAuAC8AJgAvACcAJwAvACgAJwAoACAAMAAxADIAMgAzADQANAA1ADYANgA3ADAAMAAyADQANAA2ADAAOAA5ADoAOgA7ADwAPAA9AD4APgA/ADgAOAA6ADwAPAA+ADgA"],[112,348,"0wC2/wAAf/gAGRgZ1gDa/wAAfwoAGRgZqQDa/zAAQAduGRgZpwC2/zEAPP5wGRgZPADa/0QAAQN/GRgZPAC2/0UAAAJ/GRgZz//a/zAAwQJuGRgZ0f+2/zEAxP5wGRgZov/a/wAAgQIAGRgZpf+2/wAAgfgAGRgZz//a/9D/wQKSGRgZ0f+2/8//xP6QGRgZPADa/7z/AQOBGRgZPAC2/7v/AAKBGRgZqQDa/9D/QAeSGRgZpwC2/8//PP6QGRgZywAEAAAAaUcAGRgZoAAEAC8AOzxfGRgZOQAEAEMABw5+GRgZ0v8EAC8AwP5uGRgZp/8EAAAAgQkAGRgZ0v8EANH/wP6SGRgZOQAEAL3/Bw6CGRgZoAAEANH/OzyhGRgZdgAnAAAAU2AAGRgZWQAnADEAPDNkGRgZEwAnAEUA+/x/GRgZzf8nADEAs/hlGRgZsP8nAAAAgQEAGRgZzf8nAM//s/ibGRgZEwAnALv/+/yBGRgZWQAnAM//PDOcGRgZTwB9AAAAdTAAGRgZOAB9ADMASRllGRgZAAB9AEgA+/5/GRgZyP99ADMArflgGRgZsf99AAAAgfwAGRgZyP99AM3/rfmgGRgZAAB9ALj/+/6BGRgZOAB9AM3/SRmbGRgZpwC2/8//AIEAGRgZ0wC2/wAAAIEAGRgZpwC2/zEAAIEAGRgZPAC2/0UAAIEAGRgZ0f+2/zEAAIEAGRgZpf+2/wAAAIEAGRgZ0f+2/8//AIEAGRgZPAC2/7v/AIEAGRgZTwB9AAAAAH8AGRgZOAB9AM3/AH8AGRgZAAB9ALj/AH8AGRgZyP99AM3/AH8AGRgZsf99AAAAAH8AGRgZyP99ADMAAH8AGRgZAAB9AEgAAH8AGRgZOAB9ADMAAH8AGRgZ1wC0/wAAf/wADhIQ2ADP/wAAf/wADhIQqgDP/zQAQP5uDhIQqgC0/zQAP/5vDhIQPADP/0kAAAB/DhIQPAC0/0kAAAB/DhIQzv/P/zQAwP5uDhIQzv+0/zQAwf5vDhIQoP/P/wAAgfwADhIQof+0/wAAgfwADhIQzv/P/8z/wP6SDhIQzv+0/8z/wf6RDhIQPADP/7f/AACBDhIQPAC0/7f/AACBDhIQqgDP/8z/QP6SDhIQqgC0/8z/P/6RDhIQqgC0/8z/AIEADhIQ1wC0/wAAAIEADhIQqgC0/zQAAIEADhIQPAC0/0kAAIEADhIQzv+0/zQAAIEADhIQof+0/wAAAIEADhIQzv+0/8z/AIEADhIQPAC0/7f/AIEADhIQ2ADP/wAAAH8ADhIQqgDP/8z/AH8ADhIQPADP/7f/AH8ADhIQzv/P/8z/AH8ADhIQoP/P/wAAAH8ADhIQzv/P/zQAAH8ADhIQPADP/0kAAH8ADhIQqgDP/zQAAH8ADhIQaQAYACYAAAB/SUIxaQBGACYAAAB/SUIxRQBGACYAAAB/SUIxRQAYACYAAAB/SUIxRQAYACYAgQAASUIxRQBGACYAgQAASUIxRQBGANr/gQAASUIxRQAYANr/gQAASUIxRQAYANr/AACBSUIxRQBGANr/AACBSUIxaQBGANr/AACBSUIxaQAYANr/AACBSUIxaQAYANr/fwAASUIxaQBGANr/fwAASUIxaQBGACYAfwAASUIxaQAYACYAfwAASUIxaQAYACYAAIEASUIxRQAYACYAAIEASUIxRQAYANr/AIEASUIxaQAYANr/AIEASUIxaQBGANr/AH8ASUIxRQBGANr/AH8ASUIxRQBGACYAAH8ASUIxaQBGACYAAH8ASUIxAAABAAIAAAACAAMAAwACAAQAAwAEAAUABQAEAAYABQAGAAcABwAGAAgABwAIAAkACQAIAAoACQAKAAsACwAKAAwACwAMAA0ADQAMAA4ADQAOAA8ADwAOAAEADwABAAAAAQAQABEAAQARAAIAAgARABIAAgASAAQABAASABMABAATAAYABgATABQABgAUAAgACAAUABUACAAVAAoACgAVABYACgAWAAwADAAWABcADAAXAA4ADgAXABAADgAQAAEAEAAYABkAEAAZABEAEQAZABoAEQAaABIAEgAaABsAEgAbABMAEwAbABwAEwAcABQAFAAcAB0AFAAdABUAFQAdAB4AFQAeABYAFgAeAB8AFgAfABcAFwAfABgAFwAYABAAGAAgACEAGAAhABkAGQAhACIAGQAiABoAGgAiACMAGgAjABsAGwAjACQAGwAkABwAHAAkACUAHAAlAB0AHQAlACYAHQAmAB4AHgAmACcAHgAnAB8AHwAnACAAHwAgABgAKAApACoAKgArACwALAAtAC4ALgAvACgAKAAqACwALAAuACgAMAAxADIAMgAzADQANAA1ADYANgA3ADAAMAAyADQANAA2ADAAOAA5ADoAOAA6ADsAOwA6ADwAOwA8AD0APQA8AD4APQA+AD8APwA+AEAAPwBAAEEAQQBAAEIAQQBCAEMAQwBCAEQAQwBEAEUARQBEAEYARQBGAEcARwBGADkARwA5ADgASABJAEoASgBLAEwATABNAE4ATgBPAEgASABKAEwATABOAEgAUABRAFIAUgBTAFQAVABVAFYAVgBXAFAAUABSAFQAVABWAFAAWABZAFoAWABaAFsAXABdAF4AXABeAF8AYABhAGIAYABiAGMAZABlAGYAZABmAGcAaABpAGoAaABqAGsAbABtAG4AbABuAG8A"],[120,396,"MwC7/gAAfvAAKUdCPgAQ/wAAe+EAKUdCLAAQ/yoAV+FXKUdCJAC7/iUAWfJaKUdCAAAQ/zwAAOF7KUdCAAC7/jQAAPN+KUdC1P8Q/yoAqeFXKUdC3P+7/iUAp/JaKUdCwv8Q/wAAheEAKUdCzf+7/gAAgvAAKUdC1P8Q/9b/qeGpKUdC3P+7/tv/p/KmKUdCAAAQ/8T/AOGFKUdCAAC7/sz/APOCKUdCLAAQ/9b/V+GpKUdCJAC7/tv/WfKmKUdCSwAz/wAAfecAKUdCNQAz/zQAV+dZKUdCAAAz/0oAAOd8KUdCy/8z/zQAqedZKUdCtf8z/wAAg+cAKUdCy/8z/8z/qeenKUdCAAAz/7b/AOeEKUdCNQAz/8z/V+enKUdCUQCs/wAAfwEAKUdCOQCs/zgAWQFbKUdCAACs/08AAAJ/KUdCx/+s/zgApwFbKUdCr/+s/wAAgQEAKUdCx/+s/8j/pwGlKUdCAACs/7H/AAKBKUdCOQCs/8j/WQGlKUdCTAAMAAAAdy4AKUdCNgAMADIAVC1VKUdCAAAMAEcAACx3KUdCyv8MADIArC1VKUdCtP8MAAAAiS4AKUdCyv8MAM7/rC2rKUdCAAAMALn/ACyJKUdCNgAMAM7/VC2rKUdCJAA3AAAAXlUAKUdCGQA3ABsAQlJHKUdCAAA3ACYAAE9kKUdC5/83ABsAvlJHKUdC3P83AAAAolUAKUdC5/83AOX/vlK5KUdCAAA3ANr/AE+cKUdCGQA3AOX/QlK5KUdCJAC7/tv/AIEAKUdCMwC7/gAAAIEAKUdCJAC7/iUAAIEAKUdCAAC7/jQAAIEAKUdC3P+7/iUAAIEAKUdCzf+7/gAAAIEAKUdC3P+7/tv/AIEAKUdCAAC7/sz/AIEAKUdCJAA3AAAAAH8AKUdCGQA3AOX/AH8AKUdCAAA3ANr/AH8AKUdC5/83AOX/AH8AKUdC3P83AAAAAH8AKUdC5/83ABsAAH8AKUdCAAA3ACYAAH8AKUdCGQA3ABsAAH8AKUdCSwAh/wAAfvQAUV5UTgBC/wAAfvQAUV5UNwBC/zYAWfVaUV5UNQAh/zQAWfVaUV5UAABC/00AAPV+UV5UAAAh/0oAAPV+UV5Uyf9C/zYAp/VaUV5Uy/8h/zQAp/VaUV5Usv9C/wAAgvQAUV5Utf8h/wAAgvQAUV5Uyf9C/8r/p/WmUV5Uy/8h/8z/p/WmUV5UAABC/7P/APWCUV5UAAAh/7b/APWCUV5UNwBC/8r/WfWmUV5UNQAh/8z/WfWmUV5UNQAh/8z/AIEAUV5USwAh/wAAAIEAUV5UNQAh/zQAAIEAUV5UAAAh/0oAAIEAUV5Uy/8h/zQAAIEAUV5Utf8h/wAAAIEAUV5Uy/8h/8z/AIEAUV5UAAAh/7b/AIEAUV5UTgBC/wAAAH8AUV5UNwBC/8r/AH8AUV5UAABC/7P/AH8AUV5Uyf9C/8r/AH8AUV5Usv9C/wAAAH8AUV5Uyf9C/zYAAH8AUV5UAABC/00AAH8AUV5UNwBC/zYAAH8AUV5UGgBs/04AAAB/wLCIGgCl/04AAAB/wLCI5v+l/04AAAB/wLCI5v9s/04AAAB/wLCI5v9s/04AgQAAwLCI5v+l/04AgQAAwLCI5v+l/0QAgQAAwLCI5v9s/0QAgQAAwLCI5v9s/0QAAACBwLCI5v+l/0QAAACBwLCIGgCl/0QAAACBwLCIGgBs/0QAAACBwLCIGgBs/0QAfwAAwLCIGgCl/0QAfwAAwLCIGgCl/04AfwAAwLCIGgBs/04AfwAAwLCIGgBs/04AAIEAwLCI5v9s/04AAIEAwLCI5v9s/0QAAIEAwLCIGgBs/0QAAIEAwLCIGgCl/0QAAH8AwLCI5v+l/0QAAH8AwLCI5v+l/04AAH8AwLCIGgCl/04AAH8AwLCIAAABAAIAAAACAAMAAwACAAQAAwAEAAUABQAEAAYABQAGAAcABwAGAAgABwAIAAkACQAIAAoACQAKAAsACwAKAAwACwAMAA0ADQAMAA4ADQAOAA8ADwAOAAEADwABAAAAAQAQABEAAQARAAIAAgARABIAAgASAAQABAASABMABAATAAYABgATABQABgAUAAgACAAUABUACAAVAAoACgAVABYACgAWAAwADAAWABcADAAXAA4ADgAXABAADgAQAAEAEAAYABkAEAAZABEAEQAZABoAEQAaABIAEgAaABsAEgAbABMAEwAbABwAEwAcABQAFAAcAB0AFAAdABUAFQAdAB4AFQAeABYAFgAeAB8AFgAfABcAFwAfABgAFwAYABAAGAAgACEAGAAhABkAGQAhACIAGQAiABoAGgAiACMAGgAjABsAGwAjACQAGwAkABwAHAAkACUAHAAlAB0AHQAlACYAHQAmAB4AHgAmACcAHgAnAB8AHwAnACAAHwAgABgAIAAoACkAIAApACEAIQApACoAIQAqACIAIgAqACsAIgArACMAIwArACwAIwAsACQAJAAsAC0AJAAtACUAJQAtAC4AJQAuACYAJgAuAC8AJgAvACcAJwAvACgAJwAoACAAMAAxADIAMgAzADQANAA1ADYANgA3ADAAMAAyADQANAA2ADAAOAA5ADoAOgA7ADwAPAA9AD4APgA/ADgAOAA6ADwAPAA+ADgAQABBAEIAQABCAEMAQwBCAEQAQwBEAEUARQBEAEYARQBGAEcARwBGAEgARwBIAEkASQBIAEoASQBKAEsASwBKAEwASwBMAE0ATQBMAE4ATQBOAE8ATwBOAEEATwBBAEAAUABRAFIAUgBTAFQAVABVAFYAVgBXAFAAUABSAFQAVABWAFAAWABZAFoAWgBbAFwAXABdAF4AXgBfAFgAWABaAFwAXABeAFgAYABhAGIAYABiAGMAZABlAGYAZABmAGcAaABpAGoAaABqAGsAbABtAG4AbABuAG8AcABxAHIAcAByAHMAdAB1AHYAdAB2AHcA"],[166,588,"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ZwBmAFkAZwBZAFgAWQBoAGkAWQBpAFoAWgBpAGoAWgBqAFwAXABqAGsAXABrAF4AXgBrAGwAXgBsAGAAYABsAG0AYABtAGIAYgBtAG4AYgBuAGQAZABuAG8AZABvAGYAZgBvAGgAZgBoAFkAaABwAHEAaABxAGkAaQBxAHIAaQByAGoAagByAHMAagBzAGsAawBzAHQAawB0AGwAbAB0AHUAbAB1AG0AbQB1AHYAbQB2AG4AbgB2AHcAbgB3AG8AbwB3AHAAbwBwAGgAeAB5AHoAegB7AHwAfAB9AH4AfgB/AHgAeAB6AHwAfAB+AHgAgACBAIIAggCDAIQAhACFAIYAhgCHAIAAgACCAIQAhACGAIAAiACJAIoAiACKAIsAiwCKAIwAiwCMAI0AjQCMAI4AjQCOAI8AjwCOAJAAjwCQAJEAkQCQAJIAkQCSAJMAkwCSAIkAkwCJAIgAiQCUAJUAiQCVAIoAigCVAJYAigCWAIwAjACWAJcAjACXAI4AjgCXAJgAjgCYAJAAkACYAJkAkACZAJIAkgCZAJQAkgCUAIkAmgCbAJwAnACdAJ4AngCfAJoAnACeAJoAoAChAKIAogCjAKQApAClAKAAogCkAKAA"],[784,1956,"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qQAPAfj/AIEAFh0iuQAPAfj/AIEAFh0iuQCsAfj/AH8AFh0iqQCsAfj/AH8AFh0iqQCsAQgAAH8AFh0iuQCsAQgAAH8AFh0iqgAkAc3/AAB/MzMzqgCeAc3/AAB/MzMzigCeAc3/AAB/MzMzigAkAc3/AAB/MzMzigAkAc3/gQAAMzMzigCeAc3/gQAAMzMzigCeAXv/gQAAMzMzigAkAXv/gQAAMzMzigAkAXv/AACBMzMzigCeAXv/AACBMzMzqgCeAXv/AACBMzMzqgAkAXv/AACBMzMzqgAkAXv/fwAAMzMzqgCeAXv/fwAAMzMzqgCeAc3/fwAAMzMzqgAkAc3/fwAAMzMzqgAkAc3/AIEAMzMzigAkAc3/AIEAMzMzigAkAXv/AIEAMzMzqgAkAXv/AIEAMzMzqgCeAXv/AH8AMzMzigCeAXv/AH8AMzMzigCeAc3/AH8AMzMzqgCeAc3/AH8AMzMzsQBnAcX/AAB/4NmssQCXAcX/AAB/4NmsqQCXAcX/AAB/4NmsqQBnAcX/AAB/4NmsqQBnAcX/gQAA4NmsqQCXAcX/gQAA4NmsqQCXAYP/gQAA4NmsqQBnAYP/gQAA4NmsqQBnAYP/AACB4NmsqQCXAYP/AACB4NmssQCXAYP/AACB4NmssQBnAYP/AACB4NmssQBnAYP/fwAA4NmssQCXAYP/fwAA4NmssQCXAcX/fwAA4NmssQBnAcX/fwAA4NmssQBnAcX/AIEA4NmsqQBnAcX/AIEA4NmsqQBnAYP/AIEA4NmssQBnAYP/AIEA4NmssQCXAYP/AH8A4NmsqQCXAYP/AH8A4NmsqQCXAcX/AH8A4NmssQCXAcX/AH8A4NmstAAlAcv/AAB/mjUatABjAcv/AAB/mjUaiABjAcv/AAB/mjUaiAAlAcv/AAB/mjUaiAAlAcv/gQAAmjUaiABjAcv/gQAAmjUaiABjAX3/gQAAmjUaiAAlAX3/gQAAmjUaiAAlAX3/AACBmjUaiABjAX3/AACBmjUatABjAX3/AACBmjUatAAlAX3/AACBmjUatAAlAX3/fwAAmjUatABjAX3/fwAAmjUatABjAcv/fwAAmjUatAAlAcv/fwAAmjUatAAlAcv/AIEAmjUaiAAlAcv/AIEAmjUaiAAlAX3/AIEAmjUatAAlAX3/AIEAmjUatABjAX3/AH8AmjUaiABjAX3/AH8AmjUaiABjAcv/AH8AmjUatABjAcv/AH8AmjUajv9WAc//AAB/9c57jv+eAc//AAB/9c57eP+eAc//AAB/9c57eP9WAc//AAB/9c57eP9WAc//gQAA9c57eP+eAc//gQAA9c57eP+eAZP/gQAA9c57eP9WAZP/gQAA9c57eP9WAZP/AACB9c57eP+eAZP/AACB9c57jv+eAZP/AACB9c57jv9WAZP/AACB9c57jv9WAZP/fwAA9c57jv+eAZP/fwAA9c57jv+eAc//fwAA9c57jv9WAc//fwAA9c57jv9WAc//AIEA9c57eP9WAc//AIEA9c57eP9WAZP/AIEA9c57jv9WAZP/AIEA9c57jv+eAZP/AH8A9c57eP+eAZP/AH8A9c57eP+eAc//AH8A9c57jv+eAc//AH8A9c57NwDp/3j/AAB/IyokNwBlAHj/AAB/Iyokyf9lAHj/AAB/Iyokyf/p/3j/AAB/Iyokyf/p/3j/gQAAIyokyf9lAHj/gQAAIyokyf9lAFD/gQAAIyokyf/p/1D/gQAAIyokyf/p/1D/AACBIyokyf9lAFD/AACBIyokNwBlAFD/AACBIyokNwDp/1D/AACBIyokNwDp/1D/fwAAIyokNwBlAFD/fwAAIyokNwBlAHj/fwAAIyokNwDp/3j/fwAAIyokNwDp/3j/AIEAIyokyf/p/3j/AIEAIyokyf/p/1D/AIEAIyokNwDp/1D/AIEAIyokNwBlAFD/AH8AIyokyf9lAFD/AH8AIyokyf9lAHj/AH8AIyokNwBlAHj/AH8AIyokqgAkAYUAAAB/MzMzqgCeAYUAAAB/MzMzigCeAYUAAAB/MzMzigAkAYUAAAB/MzMzigAkAYUAgQAAMzMzigCeAYUAgQAAMzMzigCeATMAgQAAMzMzigAkATMAgQAAMzMzigAkATMAAACBMzMzigCeATMAAACBMzMzqgCeATMAAACBMzMzqgAkATMAAACBMzMzqgAkATMAfwAAMzMzqgCeATMAfwAAMzMzqgCeAYUAfwAAMzMzqgAkAYUAfwAAMzMzqgAkAYUAAIEAMzMzigAkAYUAAIEAMzMzigAkATMAAIEAMzMzqgAkATMAAIEAMzMzqgCeATMAAH8AMzMzigCeATMAAH8AMzMzigCeAYUAAH8AMzMzqgCeAYUAAH8AMzMzsQBnAX0AAAB/4NmssQCXAX0AAAB/4NmsqQCXAX0AAAB/4NmsqQBnAX0AAAB/4NmsqQBnAX0AgQAA4NmsqQCXAX0AgQAA4NmsqQCXATsAgQAA4NmsqQBnATsAgQAA4NmsqQBnATsAAACB4NmsqQCXATsAAACB4NmssQCXATsAAACB4NmssQBnATsAAACB4NmssQBnATsAfwAA4NmssQCXATsAfwAA4NmssQCXAX0AfwAA4NmssQBnAX0AfwAA4NmssQBnAX0AAIEA4NmsqQBnAX0AAIEA4NmsqQBnATsAAIEA4NmssQBnATsAAIEA4NmssQCXATsAAH8A4NmsqQCXATsAAH8A4NmsqQCXAX0AAH8A4NmssQCXAX0AAH8A4NmstAAlAYMAAAB/mjUatABjAYMAAAB/mjUaiABjAYMAAAB/mjUaiAAlAYMAAAB/mjUaiAAlAYMAgQAAmjUaiABjAYMAgQAAmjUaiABjATUAgQAAmjUaiAAlATUAgQAAmjUaiAAlATUAAACBmjUaiABjATUAAACBmjUatABjATUAAACBmjUatAAlATUAAACBmjUatAAlATUAfwAAmjUatABjATUAfwAAmjUatABjAYMAfwAAmjUatAAlAYMAfwAAmjUatAAlAYMAAIEAmjUaiAAlAYMAAIEAmjUaiAAlATUAAIEAmjUatAAlATUAAIEAmjUatABjATUAAH8AmjUaiABjATUAAH8AmjUaiABjAYMAAH8AmjUatABjAYMAAH8AmjUajv9WAW0AAAB/9c57jv+eAW0AAAB/9c57eP+eAW0AAAB/9c57eP9WAW0AAAB/9c57eP9WAW0AgQAA9c57eP+eAW0AgQAA9c57eP+eATEAgQAA9c57eP9WATEAgQAA9c57eP9WATEAAACB9c57eP+eATEAAACB9c57jv+eATEAAACB9c57jv9WATEAAACB9c57jv9WATEAfwAA9c57jv+eATEAfwAA9c57jv+eAW0AfwAA9c57jv9WAW0AfwAA9c57jv9WAW0AAIEA9c57eP9WAW0AAIEA9c57eP9WATEAAIEA9c57jv9WATEAAIEA9c57jv+eATEAAH8A9c57eP+eATEAAH8A9c57eP+eAW0AAH8A9c57jv+eAW0AAH8A9c57NwDp/7AAAAB/IyokNwBlALAAAAB/Iyokyf9lALAAAAB/Iyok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OABJAEoAOABKADoAOgBKAEsAOgBLADwAPABLAEwAPABMAD4APgBMAE0APgBNAEAAQABNAE4AQABOAEIAQgBOAE8AQgBPAEQARABPAEYARABGADMARgBQAFEARgBRAEcARwBRAFIARwBSAEgASABSAFMASABTAEkASQBTAFQASQBUAEoASgBUAFUASgBVAEsASwBVAFYASwBWAEwATABWAFcATABXAE0ATQBXAFgATQBYAE4ATgBYAFkATgBZAE8ATwBZAFAATwBQAEYAUABaAFsAUABbAFEAUQBbAFwAUQBcAFIAUgBcAF0AUgBdAFMAUwBdAF4AUwBeAFQAVABeAF8AVABfAFUAVQBfAGAAVQBgAFYAVgBgAGEAVgBhAFcAVwBhAGIAVwBiAFgAWABiAGMAWABjAFkAWQBjAFoAWQBaAFAAZABlAGYAZgBnAGgAaABpAGoAagBrAGwAbABtAGQAZABmAGgAaABqAGwAaABsAGQAbgBvAHAAcABxAHIAcgBzAHQAdAB1AHYAdgB3AG4AbgBwAHIAcgB0AHYAcgB2AG4AeAB5AHoAeAB6AHsAewB6AHwAewB8AH0AfQB8AH4AfQB+AH8AfwB+AIAAfwCAAIEAgQCAAIIAgQCCAIMAgwCCAIQAgwCEAIUAhQCEAIYAhQCGAIcAhwCGAIgAhwCIAIkAiQCIAIoAiQCKAIsAiwCKAIwAiwCMAI0AjQCMAI4AjQCOAI8AjwCOAHkAjwB5AHgAeQCQAJEAeQCRAHoAegCRAJIAegCSAHwAfACSAJMAfACTAH4AfgCTAJQAfgCUAIAAgACUAJUAgACVAIIAggCVAJYAggCWAIQAhACWAJcAhACXAIYAhgCXAJgAhgCYAIgAiACYAJkAiACZAIoAigCZAJoAigCaAIwAjACaAJsAjACbAI4AjgCbAJAAjgCQAHkAkACcAJ0AkACdAJEAkQCdAJ4AkQCeAJIAkgCeAJ8AkgCfAJMAkwCfAKAAkwCgAJQAlACgAKEAlAChAJUAlQChAKIAlQCiAJYAlgCiAKMAlgCjAJcAlwCjAKQAlwCkAJgAmACkAKUAmAClAJkAmQClAKYAmQCmAJoAmgCmAKcAmgCnAJsAmwCnAJwAmwCcAJAAnACoAKkAnACpAJ0AnQCpAKoAnQCqAJ4AngCqAKsAngCrAJ8AnwCrAKwAnwCsAKAAoACsAK0AoACtAKEAoQCtAK4AoQCuAKIAogCuAK8AogCvAKMAowCvALAAowCwAKQApACwALEApACxAKUApQCxALIApQCyAKYApgCyALMApgCzAKcApwCzAKgApwCoAJwAqAC0ALUAqAC1AKkAqQC1ALYAqQC2AKoAqgC2ALcAqgC3AKsAqwC3ALgAqwC4AKwArAC4ALkArAC5AK0ArQC5ALoArQC6AK4ArgC6ALsArgC7AK8ArwC7ALwArwC8ALAAsAC8AL0AsAC9ALEAsQC9AL4AsQC+ALIAsgC+AL8AsgC/ALMAswC/ALQAswC0AKgAwADBAMIAwgDDAMQAxADFAMYAxgDHAMgAyADJAMoAygDLAMAAwADCAMQAxADGAMgAyADKAMAAxADIAMAAzADNAM4AzgDPANAA0ADRANIA0gDTANQA1ADVANYA1gDXAMwAzADOANAA0ADSANQA1ADWAMwA0ADUAMwA2ADZANoA2ADaANsA2wDaANwA2wDcAN0A3QDcAN4A3QDeAN8A3wDeAOAA3wDgAOEA4QDgAOIA4QDiAOMA4wDiAOQA4wDkAOUA5QDkAOYA5QDmAOcA5wDmAOgA5wDoAOkA6QDoAOoA6QDqAOsA6wDqAOwA6wDsAO0A7QDsAO4A7QDuAO8A7wDuANkA7wDZANgA8ADxAPIA8gDzAPQA9AD1APYA9gD3APgA+AD5APoA+gD7APAA8ADyAPQA9AD2APgA+AD6APAA9AD4APAA/AD9AP4A/gD/AAABAAEBAQIBAgEDAQQBBAEFAQYBBgEHAfwA/AD+AAABAAECAQQBBAEGAfwAAAEEAfwACAEJAQoBCAEKAQsBDAENAQ4BDAEOAQ8BEAERARIBEAESARMBFAEVARYBFAEWARcBGAEZARoBGAEaARsBHAEdAR4BHAEeAR8BIAEhASIBIAEiASMBIwEiASQBIwEkASUBJQEkASYBJQEmAScBJwEmASgBJwEoASkBKQEoASoBKQEqASsBKwEqASwBKwEsAS0BLQEsAS4BLQEuAS8BLwEuATABLwEwATEBMQEwATIBMQEyATMBMwEyATQBMwE0ATUBNQE0ATYBNQE2ATcBNwE2ASEBNwEhASABOAE5AToBOgE7ATwBPAE9AT4BPgE/AUABQAFBAUIBQgFDATgBOAE6ATwBPAE+AUABQAFCATgBPAFAATgBRAFFAUYBRgFHAUgBSAFJAUoBSgFLAUwBTAFNAU4BTgFPAUQBRAFGAUgBSAFKAUwBTAFOAUQBSAFMAUQBUAFRAVIBUAFSAVMBVAFVAVYBVAFWAVcBWAFZAVoBWAFaAVsBXAFdAV4BXAFeAV8BYAFhAWIBYAFiAWMBZAFlAWYBZAFmAWcBaAFpAWoBaAFqAWsBawFqAWwBawFsAW0BbQFsAW4BbQFuAW8BbwFuAXABbwFwAXEBcQFwAXIBcQFyAXMBcwFyAXQBcwF0AXUBdQF0AXYBdQF2AXcBdwF2AXgBdwF4AXkBeQF4AXoBeQF6AXsBewF6AXwBewF8AX0BfQF8AX4BfQF+AX8BfwF+AWkBfwFpAWgBgAGBAYIBggGDAYQBhAGFAYYBhgGHAYgBiAGJAYoBigGLAYABgAGCAYQBhAGGAYgBiAGKAYABhAGIAYABjAGNAY4BjgGPAZABkAGRAZIBkgGTAZQBlAGVAZYBlgGXAYwBjAGOAZABkAGSAZQBlAGWAYwBkAGUAYwBmAGZAZoBmAGaAZsBnAGdAZ4BnAGeAZ8BoAGhAaIBoAGiAaMBpAGlAaYBpAGmAacBqAGpAaoBqAGqAasBrAGtAa4BrAGuAa8BsAGxAbIBsAGyAbMBtAG1AbYBtAG2AbcBuAG5AboBuAG6AbsBvAG9Ab4BvAG+Ab8BwAHBAcIBwAHCAcMBxAHFAcYBxAHGAccByAHJAcoByAHKAcsBzAHNAc4BzAHOAc8B0AHRAdIB0AHSAdMB1AHVAdYB1AHWAdcB2AHZAdoB2AHaAdsB3AHdAd4B3AHeAd8B4AHhAeIB4AHiAeMB5AHlAeYB5AHmAecB6AHpAeoB6AHqAesB7AHtAe4B7AHuAe8B8AHxAfIB8AHyAfMB9AH1AfYB9AH2AfcB+AH5AfoB+AH6AfsB/AH9Af4B/AH+Af8BAAIBAgICAAICAgMCBAIFAgYCBAIGAgcCCAIJAgoCCAIKAgsCDAINAg4CDAIOAg8CEAIRAhICEAISAhMCFAIVAhYCFAIWAhcCGAIZAhoCGAIaAhsCHAIdAh4CHAIeAh8CIAIhAiICIAIiAiMCJAIlAiYCJAImAicCKAIpAioCKAIqAisCLAItAi4CLAIuAi8CMAIxAjICMAIyAjMCNAI1AjYCNAI2AjcCOAI5AjoCOAI6AjsCPAI9Aj4CPAI+Aj8CQAJBAkICQAJCAkMCRAJFAkYCRAJGAkcCSAJJAkoCSAJKAksCTAJNAk4CTAJOAk8CUAJRAlICUAJSAlMCVAJVAlYCVAJWAlcCWAJZAloCWAJaAlsCXAJdAl4CXAJeAl8CYAJhAmICYAJiAmMCZAJlAmYCZAJmAmcCaAJpAmoCaAJqAmsCbAJtAm4CbAJuAm8CcAJxAnICcAJyAnMCdAJ1AnYCdAJ2AncCeAJ5AnoCeAJ6AnsCfAJ9An4CfAJ+An8CgAKBAoICgAKCAoMChAKFAoYChAKGAocCiAKJAooCiAKKAosCjAKNAo4CjAKOAo8CkAKRApICkAKSApMClAKVApYClAKWApcCmAKZApoCmAKaApsCnAKdAp4CnAKeAp8CoAKhAqICoAKiAqMCpAKlAqYCpAKmAqcCqAKpAqoCqAKqAqsCrAKtAq4CrAKuAq8CsAKxArICsAKyArMCtAK1ArYCtAK2ArcCuAK5AroCuAK6ArsCvAK9Ar4CvAK+Ar8CwALBAsICwALCAsMCxALFAsYCxALGAscCyALJAsoCyALKAssCzALNAs4CzALOAs8C0ALRAtIC0ALSAtMC1ALVAtYC1ALWAtcC2ALZAtoC2ALaAtsC3ALdAt4C3ALeAt8C4ALhAuIC4ALiAuMC5ALlAuYC5ALmAucC6ALpAuoC6ALqAusC6wLqAuwC6wLsAu0C7QLsAu4C7QLuAu8C7wLuAvAC7wLwAvEC8QLwAvIC8QLyAvMC8wLyAvQC8wL0AvUC9QL0AvYC9QL2AvcC9wL2AvgC9wL4AvkC+QL4AvoC+QL6AvsC+wL6AukC+wLpAugC/AL9Av4C/gL/AgADAAMBAwIDAgMDAwQDBAMFA/wC/AL+AgADAAMCAwQDAAMEA/wCBgMHAwgDCAMJAwoDCgMLAwwDDAMNAw4DDgMPAwYDBgMIAwoDCgMMAw4DCgMOAwYD"],[578,1776,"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FAAiACMAFAAjABYAFgAjABgAFgAYAAEAGAAkACUAGAAlABkAGQAlACYAGQAmABoAGgAmACcAGgAnABsAGwAnACgAGwAoABwAHAAoACkAHAApAB0AHQApACoAHQAqAB4AHgAqACsAHgArAB8AHwArACwAHwAsACAAIAAsAC0AIAAtACEAIQAtAC4AIQAuACIAIgAuAC8AIgAvACMAIwAvACQAIwAkABgAJAAwADEAJAAxACUAJQAxADIAJQAyACYAJgAyADMAJgAzACcAJwAzADQAJwA0ACgAKAA0ADUAKAA1ACkAKQA1ADYAKQA2ACoAKgA2ADcAKgA3ACsAKwA3ADgAKwA4ACwALAA4ADkALAA5AC0ALQA5ADoALQA6AC4ALgA6ADsALgA7AC8ALwA7ADAALwAwACQAMAA8AD0AMAA9ADEAMQA9AD4AMQA+ADIAMgA+AD8AMgA/ADMAMwA/AEAAMwBAADQANABAAEEANABBADUANQBBAEIANQBCADYANgBCAEMANgBDADcANwBDAEQANwBEADgAOABEAEUAOABFADkAOQBFAEYAOQBGADoAOgBGAEcAOgBHADsAOwBHADwAOwA8ADAAPABIAEkAPABJAD0APQBJAEoAPQBKAD4APgBKAEsAPgBLAD8APwBLAEwAPwBMAEAAQABMAE0AQABNAEEAQQBNAE4AQQBOAEIAQgBOAE8AQgBPAEMAQwBPAFAAQwBQAEQARABQAFEARABRAEUARQBRAFIARQBSAEYARgBSAFMARgBTAEcARwBTAEgARwBIADwAVABVAFYAVgBXAFgAWABZAFoAWgBbAFwAXABdAF4AXgBfAFQAVABWAFgAWABaAFwAXABeAFQAWABcAFQAYABhAGIAYgBjAGQAZABlAGYAZgBnAGgAaABpAGoAagBrAGAAYABiAGQAZABmAGgAaABqAGAAZABoAGAAbABtAG4AbABuAG8AbwBuAHAAbwBwAHEAcQBwAHIAcQByAHMAcwByAHQAcwB0AHUAdQB0AHYAdQB2AHcAdwB2AHgAdwB4AHkAeQB4AHoAeQB6AHsAewB6AHwAewB8AH0AfQB8AH4AfQB+AH8AfwB+AG0AfwBtAGwAbQCAAIEAbQCBAG4AbgCBAIIAbgCCAHAAcACCAIMAcACDAHIAcgCDAIQAcgCEAHQAdACEAIUAdACFAHYAdgCFAIYAdgCGAHgAeACGAIcAeACHAHoAegCHAIgAegCIAHwAfACIAIkAfACJAH4AfgCJAIAAfgCAAG0AgACKAIsAgACLAIEAgQCLAIwAgQCMAIIAggCMAI0AggCNAIMAgwCNAI4AgwCOAIQAhACOAI8AhACPAIUAhQCPAJAAhQCQAIYAhgCQAJEAhgCRAIcAhwCRAJIAhwCSAIgAiACSAJMAiACTAIkAiQCTAIoAiQCKAIAAlACVAJYAlgCXAJgAmACZAJoAmgCbAJwAnACdAJQAlACWAJgAmACaAJwAmACcAJQAngCfAKAAoAChAKIAogCjAKQApAClAKYApgCnAJ4AngCgAKIAogCkAKYAogCmAJ4AqACpAKoAqACqAKsAqwCqAKwAqwCsAK0ArQCsAK4ArQCuAK8ArwCuALAArwCwALEAsQCwALIAsQCyALMAswCyAKkAswCpAKgAqQC0ALUAqQC1AKoAqgC1ALYAqgC2AKwArAC2ALcArAC3AK4ArgC3ALgArgC4ALAAsAC4ALkAsAC5ALIAsgC5ALQAsgC0AKkAugC7ALwAvAC9AL4AvgC/ALoAvAC+ALoAwADBAMIAwgDDAMQAxADFAMAAwgDEAMAAxgDHAMgAxgDIAMkAygDLAMwAygDMAM0AzgDPANAAzgDQANEA0gDTANQA0gDUANUA1gDXANgA1gDYANkA2gDbANwA2gDcAN0A3gDfAOAA3gDgAOEA4QDgAOIA4QDiAOMA4wDiAOQA4wDkAOUA5QDkAOYA5QDmAOcA5wDmAOgA5wDoAOkA6QDoAN8A6QDfAN4A3wDqAOsA3wDrAOAA4ADrAOwA4ADsAOIA4gDsAO0A4gDtAOQA5ADtAO4A5ADuAOYA5gDuAO8A5gDvAOgA6ADvAOoA6ADqAN8A8ADxAPIA8gDzAPQA9AD1APAA8gD0APAA9gD3APgA+AD5APoA+gD7APYA+AD6APYA/AD9AP4A/AD+AP8AAAEBAQIBAAECAQMBBAEFAQYBBAEGAQcBCAEJAQoBCAEKAQsBDAENAQ4BDAEOAQ8BEAERARIBEAESARMBFAEVARYBFAEWARcBGAEZARoBGAEaARsBHAEdAR4BHAEeAR8BIAEhASIBIAEiASMBJAElASYBJAEmAScBKAEpASoBKAEqASsBLAEtAS4BLAEuAS8BLwEuATABLwEwATEBMQEwATIBMQEyATMBMwEyATQBMwE0ATUBNQE0ATYBNQE2ATcBNwE2AS0BNwEtASwBLQE4ATkBLQE5AS4BLgE5AToBLgE6ATABMAE6ATsBMAE7ATIBMgE7ATwBMgE8ATQBNAE8AT0BNAE9ATYBNgE9ATgBNgE4AS0BPgE/AUABQAFBAUIBQgFDAT4BQAFCAT4BRAFFAUYBRgFHAUgBSAFJAUQBRgFIAUQBSgFLAUwBSgFMAU0BTgFPAVABTgFQAVEBUgFTAVQBUgFUAVUBVgFXAVgBVgFYAVkBWgFbAVwBWgFcAV0BXgFfAWABXgFgAWEBYgFjAWQBYgFkAWUBZgFnAWgBZgFoAWkBagFrAWwBagFsAW0BbgFvAXABbgFwAXEBcgFzAXQBcgF0AXUBdgF3AXgBdgF4AXkBegF7AXwBegF8AX0BfgF/AYABfgGAAYEBggGDAYQBggGEAYUBhgGHAYgBhgGIAYkBigGLAYwBigGMAY0BjgGPAZABjgGQAZEBkgGTAZQBkgGUAZUBlQGUAZYBlQGWAZcBlwGWAZgBlwGYAZkBmQGYAZoBmQGaAZsBmwGaAZwBmwGcAZ0BnQGcAZ4BnQGeAZ8BnwGeAaABnwGgAaEBoQGgAaIBoQGiAaMBowGiAaQBowGkAaUBpQGkAaYBpQGmAacBpwGmAagBpwGoAakBqQGoAZMBqQGTAZIBkwGqAasBkwGrAZQBlAGrAawBlAGsAZYBlgGsAa0BlgGtAZgBmAGtAa4BmAGuAZoBmgGuAa8BmgGvAZwBnAGvAbABnAGwAZ4BngGwAbEBngGxAaABoAGxAbIBoAGyAaIBogGyAbMBogGzAaQBpAGzAbQBpAG0AaYBpgG0AbUBpgG1AagBqAG1AaoBqAGqAZMBqgG2AbcBqgG3AasBqwG3AbgBqwG4AawBrAG4AbkBrAG5Aa0BrQG5AboBrQG6Aa4BrgG6AbsBrgG7Aa8BrwG7AbwBrwG8AbABsAG8Ab0BsAG9AbEBsQG9Ab4BsQG+AbIBsgG+Ab8BsgG/AbMBswG/AcABswHAAbQBtAHAAcEBtAHBAbUBtQHBAbYBtQG2AaoBwgHDAcQBxAHFAcYBxgHHAcgByAHJAcoBygHLAcwBzAHNAcIBwgHEAcYBxgHIAcoBygHMAcIBxgHKAcIBzgHPAdAB0AHRAdIB0gHTAdQB1AHVAdYB1gHXAdgB2AHZAc4BzgHQAdIB0gHUAdYB1gHYAc4B0gHWAc4B2gHbAdwB2gHcAd0B3QHcAd4B3QHeAd8B3wHeAeAB3wHgAeEB4QHgAeIB4QHiAeMB4wHiAeQB4wHkAeUB5QHkAeYB5QHmAecB5wHmAegB5wHoAekB6QHoAeoB6QHqAesB6wHqAewB6wHsAe0B7QHsAdsB7QHbAdoB7gHvAfAB8AHxAfIB8gHzAfQB9AH1AfYB9gH3Ae4B7gHwAfIB8gH0AfYB8gH2Ae4B+AH5AfoB+gH7AfwB/AH9Af4B/gH/AQACAAIBAvgB+AH6AfwB/AH+AQAC/AEAAvgBAgIDAgQCAgIEAgUCBgIHAggCBgIIAgkCCgILAgwCCgIMAg0CDgIPAhACDgIQAhECEgITAhQCEgIUAhUCFgIXAhgCFgIYAhkCGgIbAhwCGgIcAh0CHQIcAh4CHQIeAh8CHwIeAiACHwIgAiECIQIgAiICIQIiAiMCIwIiAiQCIwIkAiUCJQIkAiYCJQImAicCJwImAigCJwIoAikCKQIoAhsCKQIbAhoCGwIqAisCGwIrAhwCHAIrAiwCHAIsAh4CHgIsAi0CHgItAiACIAItAi4CIAIuAiICIgIuAi8CIgIvAiQCJAIvAjACJAIwAiYCJgIwAjECJgIxAigCKAIxAioCKAIqAhsCMgIzAjQCNAI1AjYCNgI3AjgCOAI5AjICMgI0AjYCNgI4AjICOgI7AjwCPAI9Aj4CPgI/AkACQAJBAjoCOgI8Aj4CPgJAAjoC"],[120,396,"OgAr/gAAYq8AJC03XgBV/gAAfOQAJC03RQBV/jkAWuZWJC03KQAr/iwARbhPJC03CgBV/lEABeh9JC03AAAr/j4A+ctzJC03z/9V/jkAq+VbJC031/8r/iwAqtRSJC03tv9V/gAAheEAJC03xv8r/gAAiNUAJC03z/9V/sf/q+WlJC031/8r/tT/qtSuJC03CgBV/q//BeiDJC03AAAr/sL/+cuNJC03RQBV/sf/WuaqJC03KQAr/tT/RbixJC03UwCM/gAAf/sAJC03OwCM/jcAVvteJC03AACM/k4A/Pd/JC03xf+M/jcAp/BZJC03rf+M/gAAg+wAJC03xf+M/sn/p/CnJC03AACM/rL//PeBJC03OwCM/sn/VvuiJC03XACs/gAAfu8AJC03QgCs/jsAV/FbJC03AgCs/lQAAvJ+JC03wv+s/jsArO9dJC03qP+s/gAAg+wAJC03wv+s/sX/rO+jJC03AgCs/qz/AvKCJC03QgCs/sX/V/GlJC03XwBC/wAAf/0AJC03QABC/z4AVP5fJC039v9C/1gAAPt/JC03rP9C/z4ArPJeJC03jf9C/wAAg+wAJC03rP9C/8L/rPKiJC039v9C/6j/APuBJC03QABC/8L/VP6hJC03ZQDT/wAAfRYAJC03QgDT/0IAUhRfJC037v/T/14A/xB+JC03mv/T/0IArA5eJC03d//T/wAAgg4AJC03mv/T/77/rA6iJC037v/T/6L//xCCJC03QgDT/77/UhShJC03QAApAAAAdTIAJC03KAApAC8ASyxdJC037f8pAEMAACZ5JC03sv8pAC8AtCpdJC03mv8pAAAAijAAJC03sv8pANH/tCqjJC037f8pAL3/ACaHJC03KAApANH/SyyjJC03KQAr/tT/AIEAJC03OgAr/gAAAIEAJC03KQAr/iwAAIEAJC03AAAr/j4AAIEAJC031/8r/iwAAIEAJC03xv8r/gAAAIEAJC031/8r/tT/AIEAJC03AAAr/sL/AIEAJC03QAApAAAAAH8AJC03KAApANH/AH8AJC037f8pAL3/AH8AJC03sv8pANH/AH8AJC03mv8pAAAAAH8AJC03sv8pAC8AAH8AJC037f8pAEMAAH8AJC03KAApAC8AAH8AJC03MQDW/sH/AAB/OUI+MQBm/8H/AAB/OUI+rf9m/8H/AAB/OUI+rf/W/sH/AAB/OUI+rf/W/sH/gQAAOUI+rf9m/8H/gQAAOUI+rf9m/5f/gQAAOUI+rf/W/pf/gQAAOUI+rf/W/pf/AACBOUI+rf9m/5f/AACBOUI+MQBm/5f/AACBOUI+MQDW/pf/AACBOUI+MQDW/pf/fwAAOUI+MQBm/5f/fwAAOUI+MQBm/8H/fwAAOUI+MQDW/sH/fwAAOUI+MQDW/sH/AIEAOUI+rf/W/sH/AIEAOUI+rf/W/pf/AIEAOUI+MQDW/pf/AIEAOUI+MQBm/5f/AH8AOUI+rf9m/5f/AH8AOUI+rf9m/8H/AH8AOUI+MQBm/8H/AH8AOUI+OwA5/7n/AAB/JC0sOwBk/7n/AAB/JC0sqf9k/7n/AAB/JC0sqf85/7n/AAB/JC0sqf85/7n/gQAAJC0sqf9k/7n/gQAAJC0sqf9k/4//gQAAJC0sqf85/4//gQAAJC0sqf85/4//AACBJC0sqf9k/4//AACBJC0sOwBk/4//AACBJC0sOwA5/4//AACBJC0sOwA5/4//fwAAJC0sOwBk/4//fwAAJC0sOwBk/7n/fwAAJC0sOwA5/7n/fwAAJC0sOwA5/7n/AIEAJC0sqf85/7n/AIEAJC0sqf85/4//AIEAJC0sOwA5/4//AIEAJC0sOwBk/4//AH8AJC0sqf9k/4//AH8AJC0sqf9k/7n/AH8AJC0sOwBk/7n/AH8AJC0sAAABAAIAAAACAAMAAwACAAQAAwAEAAUABQAEAAYABQAGAAcABwAGAAgABwAIAAkACQAIAAoACQAKAAsACwAKAAwACwAMAA0ADQAMAA4ADQAOAA8ADwAOAAEADwABAAAAAQAQABEAAQARAAIAAgARABIAAgASAAQABAASABMABAATAAYABgATABQABgAUAAgACAAUABUACAAVAAoACgAVABYACgAWAAwADAAWABcADAAXAA4ADgAXABAADgAQAAEAEAAYABkAEAAZABEAEQAZABoAEQAaABIAEgAaABsAEgAbABMAEwAbABwAEwAcABQAFAAcAB0AFAAdABUAFQAdAB4AFQAeABYAFgAeAB8AFgAfABcAFwAfABgAFwAYABAAGAAgACEAGAAhABkAGQAhACIAGQAiABoAGgAiACMAGgAjABsAGwAjACQAGwAkABwAHAAkACUAHAAlAB0AHQAlACYAHQAmAB4AHgAmACcAHgAnAB8AHwAnACAAHwAgABgAIAAoACkAIAApACEAIQApACoAIQAqACIAIgAqACsAIgArACMAIwArACwAIwAsACQAJAAsAC0AJAAtACUAJQAtAC4AJQAuACYAJgAuAC8AJgAvACcAJwAvACgAJwAoACAAKAAwADEAKAAxACkAKQAxADIAKQAyACoAKgAyADMAKgAzACsAKwAzADQAKwA0ACwALAA0ADUALAA1AC0ALQA1ADYALQA2AC4ALgA2ADcALgA3AC8ALwA3ADAALwAwACgAOAA5ADoAOgA7ADwAPAA9AD4APgA/ADgAOAA6ADwAPAA+ADgAQABBAEIAQgBDAEQARABFAEYARgBHAEAAQABCAEQARABGAEAASABJAEoASABKAEsATABNAE4ATABOAE8AUABRAFIAUABSAFMAVABVAFYAVABWAFcAWABZAFoAWABaAFsAXABdAF4AXABeAF8AYABhAGIAYABiAGMAZABlAGYAZABmAGcAaABpAGoAaABqAGsAbABtAG4AbABuAG8AcABxAHIAcAByAHMAdAB1AHYAdAB2AHcA"],[64,276,"OABr/gAAf/YAJC03PwC9/gAAf/sAJC03KgC9/jMAWf1bJC03KABr/isAXPVXJC03+P+9/kgA/AJ/JC03AABr/j0AA+5+JC03xv+9/jMAowVWJC032P9r/isAqeRYJC03sf+9/gAAgQYAJC03yP9r/gAAhd8AJC03xv+9/s3/owWqJC032P9r/tX/qeSoJC03+P+9/rj//AKBJC03AABr/sP/A+6CJC03KgC9/s3/Wf2lJC03KABr/tX/XPWpJC03PwDm/gAAfwEAJC03LQDm/i4AXAJYJC03AADm/kEABgV/JC030//m/i4AqgZdJC03wf/m/gAAgQYAJC030//m/tL/qgajJC03AADm/r//BgWBJC03LQDm/tL/XAKoJC03PgBZ/wAAf/cAJC03JwBZ/zQAV/hdJC037v9Z/0oA+/h/JC03tf9Z/zQApfhYJC03nv9Z/wAAgfcAJC03tf9Z/8z/pfioJC037v9Z/7b/+/iBJC03JwBZ/8z/V/ijJC03UADQ/wAAf/0AJC03OQDQ/zgAWQBaJC03AADQ/08AAgZ/JC03x//Q/zgAqg1cJC03sP/Q/wAAghAAJC03x//Q/8j/qg2kJC03AADQ/7H/AgaBJC03OQDQ/8j/WQCmJC03SAAaAAAAfg4AJC03MwAaADAAWBBaJC03AAAaAEQAABJ+JC03zf8aADAAqBBaJC03uP8aAAAAgg4AJC03zf8aAND/qBCmJC03AAAaALz/ABKCJC03MwAaAND/WBCmJC03KABr/tX/AIEAJC03OABr/gAAAIEAJC03KABr/isAAIEAJC03AABr/j0AAIEAJC032P9r/isAAIEAJC03yP9r/gAAAIEAJC032P9r/tX/AIEAJC03AABr/sP/AIEAJC03SAAaAAAAAH8AJC03MwAaAND/AH8AJC03AAAaALz/AH8AJC03zf8aAND/AH8AJC03uP8aAAAAAH8AJC03zf8aADAAAH8AJC03AAAaAEQAAH8AJC03MwAaADAAAH8AJC03AAABAAIAAAACAAMAAwACAAQAAwAEAAUABQAEAAYABQAGAAcABwAGAAgABwAIAAkACQAIAAoACQAKAAsACwAKAAwACwAMAA0ADQAMAA4ADQAOAA8ADwAOAAEADwABAAAAAQAQABEAAQARAAIAAgARABIAAgASAAQABAASABMABAATAAYABgATABQABgAUAAgACAAUABUACAAVAAoACgAVABYACgAWAAwADAAWABcADAAXAA4ADgAXABAADgAQAAEAEAAYABkAEAAZABEAEQAZABoAEQAaABIAEgAaABsAEgAbABMAEwAbABwAEwAcABQAFAAcAB0AFAAdABUAFQAdAB4AFQAeABYAFgAeAB8AFgAfABcAFwAfABgAFwAYABAAGAAgACEAGAAhABkAGQAhACIAGQAiABoAGgAiACMAGgAjABsAGwAjACQAGwAkABwAHAAkACUAHAAlAB0AHQAlACYAHQAmAB4AHgAmACcAHgAnAB8AHwAnACAAHwAgABgAIAAoACkAIAApACEAIQApACoAIQAqACIAIgAqACsAIgArACMAIwArACwAIwAsACQAJAAsAC0AJAAtACUAJQAtAC4AJQAuACYAJgAuAC8AJgAvACcAJwAvACgAJwAoACAAMAAxADIAMgAzADQANAA1ADYANgA3ADAAMAAyADQANAA2ADAAOAA5ADoAOgA7ADwAPAA9AD4APgA/ADgAOAA6ADwAPAA+ADgA"],[112,348,"0wC2/wAAf/gAGRgZ1gDa/wAAfwoAGRgZqQDa/zAAQAduGRgZpwC2/zEAPP5wGRgZPADa/0QAAQN/GRgZPAC2/0UAAAJ/GRgZz//a/zAAwQJuGRgZ0f+2/zEAxP5wGRgZov/a/wAAgQIAGRgZpf+2/wAAgfgAGRgZz//a/9D/wQKSGRgZ0f+2/8//xP6QGRgZPADa/7z/AQOBGRgZPAC2/7v/AAKBGRgZqQDa/9D/QAeSGRgZpwC2/8//PP6QGRgZywAEAAAAaUcAGRgZoAAEAC8AOzxfGRgZOQAEAEMABw5+GRgZ0v8EAC8AwP5uGRgZp/8EAAAAgQkAGRgZ0v8EANH/wP6SGRgZOQAEAL3/Bw6CGRgZoAAEANH/OzyhGRgZdgAnAAAAU2AAGRgZWQAnADEAPDNkGRgZEwAnAEUA+/x/GRgZzf8nADEAs/hlGRgZsP8nAAAAgQEAGRgZzf8nAM//s/ibGRgZEwAnALv/+/yBGRgZWQAnAM//PDOcGRgZTwB9AAAAdTAAGRgZOAB9ADMASRllGRgZAAB9AEgA+/5/GRgZyP99ADMArflgGRgZsf99AAAAgfwAGRgZyP99AM3/rfmgGRgZAAB9ALj/+/6BGRgZOAB9AM3/SRmbGRgZpwC2/8//AIEAGRgZ0wC2/wAAAIEAGRgZpwC2/zEAAIEAGRgZPAC2/0UAAIEAGRgZ0f+2/zEAAIEAGRgZpf+2/wAAAIEAGRgZ0f+2/8//AIEAGRgZPAC2/7v/AIEAGRgZTwB9AAAAAH8AGRgZOAB9AM3/AH8AGRgZAAB9ALj/AH8AGRgZyP99AM3/AH8AGRgZsf99AAAAAH8AGRgZyP99ADMAAH8AGRgZAAB9AEgAAH8AGRgZOAB9ADMAAH8AGRgZ1wC0/wAAf/wADhIQ2ADP/wAAf/wADhIQqgDP/zQAQP5uDhIQqgC0/zQAP/5vDhIQPADP/0kAAAB/DhIQPAC0/0kAAAB/DhIQzv/P/zQAwP5uDhIQzv+0/zQAwf5vDhIQoP/P/wAAgfwADhIQof+0/wAAgfwADhIQzv/P/8z/wP6SDhIQzv+0/8z/wf6RDhIQPADP/7f/AACBDhIQPAC0/7f/AACBDhIQqgDP/8z/QP6SDhIQqgC0/8z/P/6RDhIQqgC0/8z/AIEADhIQ1wC0/wAAAIEADhIQqgC0/zQAAIEADhIQPAC0/0kAAIEADhIQzv+0/zQAAIEADhIQof+0/wAAAIEADhIQzv+0/8z/AIEADhIQPAC0/7f/AIEADhIQ2ADP/wAAAH8ADhIQqgDP/8z/AH8ADhIQPADP/7f/AH8ADhIQzv/P/8z/AH8ADhIQoP/P/wAAAH8ADhIQzv/P/zQAAH8ADhIQPADP/0kAAH8ADhIQqgDP/zQAAH8ADhIQaQAYACYAAAB/SUIxaQBGACYAAAB/SUIxRQBGACYAAAB/SUIxRQAYACYAAAB/SUIxRQAYACYAgQAASUIxRQBGACYAgQAASUIxRQBGANr/gQAASUIxRQAYANr/gQAASUIxRQAYANr/AACBSUIxRQBGANr/AACBSUIxaQBGANr/AACBSUIxaQAYANr/AACBSUIxaQAYANr/fwAASUIxaQBGANr/fwAASUIxaQBGACYAfwAASUIxaQAYACYAfwAASUIxaQAYACYAAIEASUIxRQAYACYAAIEASUIxRQAYANr/AIEASUIxaQAYANr/AIEASUIxaQBGANr/AH8ASUIxRQBGANr/AH8ASUIxRQBGACYAAH8ASUIxaQBGACYAAH8ASUIxAAABAAIAAAACAAMAAwACAAQAAwAEAAUABQAEAAYABQAGAAcABwAGAAgABwAIAAkACQAIAAoACQAKAAsACwAKAAwACwAMAA0ADQAMAA4ADQAOAA8ADwAOAAEADwABAAAAAQAQABEAAQARAAIAAgARABIAAgASAAQABAASABMABAATAAYABgATABQABgAUAAgACAAUABUACAAVAAoACgAVABYACgAWAAwADAAWABcADAAXAA4ADgAXABAADgAQAAEAEAAYABkAEAAZABEAEQAZABoAEQAaABIAEgAaABsAEgAbABMAEwAbABwAEwAcABQAFAAcAB0AFAAdABUAFQAdAB4AFQAeABYAFgAeAB8AFgAfABcAFwAfABgAFwAYABAAGAAgACEAGAAhABkAGQAhACIAGQAiABoAGgAiACMAGgAjABsAGwAjACQAGwAkABwAHAAkACUAHAAlAB0AHQAlACYAHQAmAB4AHgAmACcAHgAnAB8AHwAnACAAHwAgABgAKAApACoAKgArACwALAAtAC4ALgAvACgAKAAqACwALAAuACgAMAAxADIAMgAzADQANAA1ADYANgA3ADAAMAAyADQANAA2ADAAOAA5ADoAOAA6ADsAOwA6ADwAOwA8AD0APQA8AD4APQA+AD8APwA+AEAAPwBAAEEAQQBAAEIAQQBCAEMAQwBCAEQAQwBEAEUARQBEAEYARQBGAEcARwBGADkARwA5ADgASABJAEoASgBLAEwATABNAE4ATgBPAEgASABKAEwATABOAEgAUABRAFIAUgBTAFQAVABVAFYAVgBXAFAAUABSAFQAVABWAFAAWABZAFoAWABaAFsAXABdAF4AXABeAF8AYABhAGIAYABiAGMAZABlAGYAZABmAGcAaABpAGoAaABqAGsAbABtAG4AbABuAG8A"],[120,396,"MwC7/gAAfvAAIjBLPgAQ/wAAe+EAIjBLLAAQ/yoAV+FXIjBLJAC7/iUAWfJaIjBLAAAQ/zwAAOF7IjBLAAC7/jQAAPN+IjBL1P8Q/yoAqeFXIjBL3P+7/iUAp/JaIjBLwv8Q/wAAheEAIjBLzf+7/gAAgvAAIjBL1P8Q/9b/qeGpIjBL3P+7/tv/p/KmIjBLAAAQ/8T/AOGFIjBLAAC7/sz/APOCIjBLLAAQ/9b/V+GpIjBLJAC7/tv/WfKmIjBLSwAz/wAAfecAIjBLNQAz/zQAV+dZIjBLAAAz/0oAAOd8IjBLy/8z/zQAqedZIjBLtf8z/wAAg+cAIjBLy/8z/8z/qeenIjBLAAAz/7b/AOeEIjBLNQAz/8z/V+enIjBLUQCs/wAAfwEAIjBLOQCs/zgAWQFbIjBLAACs/08AAAJ/IjBLx/+s/zgApwFbIjBLr/+s/wAAgQEAIjBLx/+s/8j/pwGlIjBLAACs/7H/AAKBIjBLOQCs/8j/WQGlIjBLTAAMAAAAdy4AIjBLNgAMADIAVC1VIjBLAAAMAEcAACx3IjBLyv8MADIArC1VIjBLtP8MAAAAiS4AIjBLyv8MAM7/rC2rIjBLAAAMALn/ACyJIjBLNgAMAM7/VC2rIjBLJAA3AAAAXlUAIjBLGQA3ABsAQlJHIjBLAAA3ACYAAE9kIjBL5/83ABsAvlJHIjBL3P83AAAAolUAIjBL5/83AOX/vlK5IjBLAAA3ANr/AE+cIjBLGQA3AOX/QlK5IjBLJAC7/tv/AIEAIjBLMwC7/gAAAIEAIjBLJAC7/iUAAIEAIjBLAAC7/jQAAIEAIjBL3P+7/iUAAIEAIjBLzf+7/gAAAIEAIjBL3P+7/tv/AIEAIjBLAAC7/sz/AIEAIjBLJAA3AAAAAH8AIjBLGQA3AOX/AH8AIjBLAAA3ANr/AH8AIjBL5/83AOX/AH8AIjBL3P83AAAAAH8AIjBL5/83ABsAAH8AIjBLAAA3ACYAAH8AIjBLGQA3ABsAAH8AIjBLSwAh/wAAfvQAUV5UTgBC/wAAfvQAUV5UNwBC/zYAWfVaUV5UNQAh/zQAWfVaUV5UAABC/00AAPV+UV5UAAAh/0oAAPV+UV5Uyf9C/zYAp/VaUV5Uy/8h/zQAp/VaUV5Usv9C/wAAgvQAUV5Utf8h/wAAgvQAUV5Uyf9C/8r/p/WmUV5Uy/8h/8z/p/WmUV5UAABC/7P/APWCUV5UAAAh/7b/APWCUV5UNwBC/8r/WfWmUV5UNQAh/8z/WfWmUV5UNQAh/8z/AIEAUV5USwAh/wAAAIEAUV5UNQAh/zQAAIEAUV5UAAAh/0oAAIEAUV5Uy/8h/zQAAIEAUV5Utf8h/wAAAIEAUV5Uy/8h/8z/AIEAUV5UAAAh/7b/AIEAUV5UTgBC/wAAAH8AUV5UNwBC/8r/AH8AUV5UAABC/7P/AH8AUV5Uyf9C/8r/AH8AUV5Usv9C/wAAAH8AUV5Uyf9C/zYAAH8AUV5UAABC/00AAH8AUV5UNwBC/zYAAH8AUV5UGgBs/7z/AAB/wLCIGgCl/7z/AAB/wLCI5v+l/7z/AAB/wLCI5v9s/7z/AAB/wLCI5v9s/7z/gQAAwLCI5v+l/7z/gQAAwLCI5v+l/7L/gQAAwLCI5v9s/7L/gQAAwLCI5v9s/7L/AACBwLCI5v+l/7L/AACBwLCIGgCl/7L/AACBwLCIGgBs/7L/AACBwLCIGgBs/7L/fwAAwLCIGgCl/7L/fwAAwLCIGgCl/7z/fwAAwLCIGgBs/7z/fwAAwLCIGgBs/7z/AIEAwLCI5v9s/7z/AIEAwLCI5v9s/7L/AIEAwLCIGgBs/7L/AIEAwLCIGgCl/7L/AH8AwLCI5v+l/7L/AH8AwLCI5v+l/7z/AH8AwLCIGgCl/7z/AH8AwLCIAAABAAIAAAACAAMAAwACAAQAAwAEAAUABQAEAAYABQAGAAcABwAGAAgABwAIAAkACQAIAAoACQAKAAsACwAKAAwACwAMAA0ADQAMAA4ADQAOAA8ADwAOAAEADwABAAAAAQAQABEAAQARAAIAAgARABIAAgASAAQABAASABMABAATAAYABgATABQABgAUAAgACAAUABUACAAVAAoACgAVABYACgAWAAwADAAWABcADAAXAA4ADgAXABAADgAQAAEAEAAYABkAEAAZABEAEQAZABoAEQAaABIAEgAaABsAEgAbABMAEwAbABwAEwAcABQAFAAcAB0AFAAdABUAFQAdAB4AFQAeABYAFgAeAB8AFgAfABcAFwAfABgAFwAYABAAGAAgACEAGAAhABkAGQAhACIAGQAiABoAGgAiACMAGgAjABsAGwAjACQAGwAkABwAHAAkACUAHAAlAB0AHQAlACYAHQAmAB4AHgAmACcAHgAnAB8AHwAnACAAHwAgABgAIAAoACkAIAApACEAIQApACoAIQAqACIAIgAqACsAIgArACMAIwArACwAIwAsACQAJAAsAC0AJAAtACUAJQAtAC4AJQAuACYAJgAuAC8AJgAvACcAJwAvACgAJwAoACAAMAAxADIAMgAzADQANAA1ADYANgA3ADAAMAAyADQANAA2ADAAOAA5ADoAOgA7ADwAPAA9AD4APgA/ADgAOAA6ADwAPAA+ADgAQABBAEIAQABCAEMAQwBCAEQAQwBEAEUARQBEAEYARQBGAEcARwBGAEgARwBIAEkASQBIAEoASQBKAEsASwBKAEwASwBMAE0ATQBMAE4ATQBOAE8ATwBOAEEATwBBAEAAUABRAFIAUgBTAFQAVABVAFYAVgBXAFAAUABSAFQAVABWAFAAWABZAFoAWgBbAFwAXABdAF4AXgBfAFgAWABaAFwAXABeAFgAYABhAGIAYABiAGMAZABlAGYAZABmAGcAaABpAGoAaABqAGsAbABtAG4AbABuAG8AcABxAHIAcAByAHMAdAB1AHYAdAB2AHcA"],[166,588,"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FQDo/gkArgpheEMsDwDo/gAAg+kAeEMsFQDo/vf/rgqfeEMsIADo/vf/FVemeEMsRACq/vb/AIEAeEMsSgCq/gAAAIEAeEMsRACq/goAAIEAeEMsNgCq/goAAIEAeEMsMACq/gAAAIEAeEMsNgCq/vb/AIEAeEMsJQDo/gAAAH8AeEMsIADo/vf/AH8AeEMsFQDo/vf/AH8AeEMsDwDo/gAAAH8AeEMsFQDo/gkAAH8AeEMsIADo/gkAAH8AeEMsAAABAAIAAAACAAMAAwACAAQAAwAEAAUABQAEAAYABQAGAAcABwAGAAgABwAIAAkACQAIAAoACQAKAAsACwAKAAwACwAMAA0ADQAMAA4ADQAOAA8ADwAOAAEADwABAAAAAQAQABEAAQARAAIAAgARABIAAgASAAQABAASABMABAATAAYABgATABQABgAUAAgACAAUABUACAAVAAoACgAVABYACgAWAAwADAAWABcADAAXAA4ADgAXABAADgAQAAEAEAAYABkAEAAZABEAEQAZABoAEQAaABIAEgAaABsAEgAbABMAEwAbABwAEwAcABQAFAAcAB0AFAAdABUAFQAdAB4AFQAeABYAFgAeAB8AFgAfABcAFwAfABgAFwAYABAAGAAgACEAGAAhABkAGQAhACIAGQAiABoAGgAiACMAGgAjABsAGwAjACQAGwAkABwAHAAkACUAHAAlAB0AHQAlACYAHQAmAB4AHgAmACcAHgAnAB8AHwAnACAAHwAgABgAKAApACoAKgArACwALAAtAC4ALgAvACgAKAAqACwALAAuACgAMAAxADIAMgAzADQANAA1ADYANgA3ADAAMAAyADQANAA2ADAAOAA5ADoAOAA6ADsAOwA6ADwAOwA8AD0APQA8AD4APQA+AD8APwA+AEAAPwBAAEEAQQBAAEIAQQBCAEMAQwBCAEQAQwBEAEUARQBEAEYARQBGAEcARwBGADkARwA5ADgASABJAEoASgBLAEwATABNAE4ATgBPAEgASABKAEwATABOAEgAUABRAFIAUgBTAFQAVABVAFYAVgBXAFAAUABSAFQAVABWAFAAWABZAFoAWABaAFsAWwBaAFwAWwBcAF0AXQBcAF4AXQBeAF8AXwBeAGAAXwBgAGEAYQBgAGIAYQBiAGMAYwBiAGQAYwBkAGUAZQBkAGYAZQBmAGcAZwBmAFkAZwBZAFgAWQBoAGkAWQBpAFoAWgBpAGoAWgBqAFwAXABqAGsAXABrAF4AXgBrAGwAXgBsAGAAYABsAG0AYABtAGIAYgBtAG4AYgBuAGQAZABuAG8AZABvAGYAZgBvAGgAZgBoAFkAaABwAHEAaABxAGkAaQBxAHIAaQByAGoAagByAHMAagBzAGsAawBzAHQAawB0AGwAbAB0AHUAbAB1AG0AbQB1AHYAbQB2AG4AbgB2AHcAbgB3AG8AbwB3AHAAbwBwAGgAeAB5AHoAegB7AHwAfAB9AH4AfgB/AHgAeAB6AHwAfAB+AHgAgACBAIIAggCDAIQAhACFAIYAhgCHAIAAgACCAIQAhACGAIAAiACJAIoAiACKAIsAiwCKAIwAiwCMAI0AjQCMAI4AjQCOAI8AjwCOAJAAjwCQAJEAkQCQAJIAkQCSAJMAkwCSAIkAkwCJAIgAiQCUAJUAiQCVAIoAigCVAJYAigCWAIwAjACWAJcAjACXAI4AjgCXAJgAjgCYAJAAkACYAJkAkACZAJIAkgCZAJQAkgCUAIkAmgCbAJwAnACdAJ4AngCfAJoAnACeAJoAoAChAKIAogCjAKQApAClAKAAogCkAKAA"],[120,396,"OgAr/gAAYq8AJC03XgBV/gAAfOQAJC03RQBV/jkAWuZWJC03KQAr/iwARbhPJC03CgBV/lEABeh9JC03AAAr/j4A+ctzJC03z/9V/jkAq+VbJC031/8r/iwAqtRSJC03tv9V/gAAheEAJC03xv8r/gAAiNUAJC03z/9V/sf/q+WlJC031/8r/tT/qtSuJC03CgBV/q//BeiDJC03AAAr/sL/+cuNJC03RQBV/sf/WuaqJC03KQAr/tT/RbixJC03UwCM/gAAf/sAJC03OwCM/jcAVvteJC03AACM/k4A/Pd/JC03xf+M/jcAp/BZJC03rf+M/gAAg+wAJC03xf+M/sn/p/CnJC03AACM/rL//PeBJC03OwCM/sn/VvuiJC03XACs/gAAfu8AJC03QgCs/jsAV/FbJC03AgCs/lQAAvJ+JC03wv+s/jsArO9dJC03qP+s/gAAg+wAJC03wv+s/sX/rO+jJC03AgCs/qz/AvKCJC03QgCs/sX/V/GlJC03XwBC/wAAf/0AJC03QABC/z4AVP5fJC039v9C/1gAAPt/JC03rP9C/z4ArPJeJC03jf9C/wAAg+wAJC03rP9C/8L/rPKiJC039v9C/6j/APuBJC03QABC/8L/VP6hJC03ZQDT/wAAfRYAJC03QgDT/0IAUhRfJC037v/T/14A/xB+JC03mv/T/0IArA5eJC03d//T/wAAgg4AJC03mv/T/77/rA6iJC037v/T/6L//xCCJC03QgDT/77/UhShJC03QAApAAAAdTIAJC03KAApAC8ASyxdJC037f8pAEMAACZ5JC03sv8pAC8AtCpdJC03mv8pAAAAijAAJC03sv8pANH/tCqjJC037f8pAL3/ACaHJC03KAApANH/SyyjJC03KQAr/tT/AIEAJC03OgAr/gAAAIEAJC03KQAr/iwAAIEAJC03AAAr/j4AAIEAJC031/8r/iwAAIEAJC03xv8r/gAAAIEAJC031/8r/tT/AIEAJC03AAAr/sL/AIEAJC03QAApAAAAAH8AJC03KAApANH/AH8AJC037f8pAL3/AH8AJC03sv8pANH/AH8AJC03mv8pAAAAAH8AJC03sv8pAC8AAH8AJC037f8pAEMAAH8AJC03KAApAC8AAH8AJC03MQDW/mkAAAB/OUI+MQBm/2kAAAB/OUI+rf9m/2kAAAB/OUI+rf/W/mkAAAB/OUI+rf/W/mkAgQAAOUI+rf9m/2kAgQAAOUI+rf9m/z8AgQAAOUI+rf/W/j8AgQAAOUI+rf/W/j8AAACBOUI+rf9m/z8AAACBOUI+MQBm/z8AAACBOUI+MQDW/j8AAACBOUI+MQDW/j8AfwAAOUI+MQBm/z8AfwAAOUI+MQBm/2kAfwAAOUI+MQDW/mkAfwAAOUI+MQDW/mkAAIEAOUI+rf/W/mkAAIEAOUI+rf/W/j8AAIEAOUI+MQDW/j8AAIEAOUI+MQBm/z8AAH8AOUI+rf9m/z8AAH8AOUI+rf9m/2kAAH8AOUI+MQBm/2kAAH8AOUI+OwA5/3EAAAB/JC0sOwBk/3EAAAB/JC0sqf9k/3EAAAB/JC0sqf85/3EAAAB/JC0sqf85/3EAgQAAJC0sqf9k/3EAgQAAJC0sqf9k/0cAgQAAJC0sqf85/0cAgQAAJC0sqf85/0cAAACBJC0sqf9k/0cAAACBJC0sOwBk/0cAAACBJC0sOwA5/0cAAACBJC0sOwA5/0cAfwAAJC0sOwBk/0cAfwAAJC0sOwBk/3EAfwAAJC0sOwA5/3EAfwAAJC0sOwA5/3EAAIEAJC0sqf85/3EAAIEAJC0sqf85/0cAAIEAJC0sOwA5/0cAAIEAJC0sOwBk/0cAAH8AJC0sqf9k/0cAAH8AJC0sqf9k/3EAAH8AJC0sOwBk/3EAAH8AJC0sAAABAAIAAAACAAMAAwACAAQAAwAEAAUABQAEAAYABQAGAAcABwAGAAgABwAIAAkACQAIAAoACQAKAAsACwAKAAwACwAMAA0ADQAMAA4ADQAOAA8ADwAOAAEADwABAAAAAQAQABEAAQARAAIAAgARABIAAgASAAQABAASABMABAATAAYABgATABQABgAUAAgACAAUABUACAAVAAoACgAVABYACgAWAAwADAAWABcADAAXAA4ADgAXABAADgAQAAEAEAAYABkAEAAZABEAEQAZABoAEQAaABIAEgAaABsAEgAbABMAEwAbABwAEwAcABQAFAAcAB0AFAAdABUAFQAdAB4AFQAeABYAFgAeAB8AFgAfABcAFwAfABgAFwAYABAAGAAgACEAGAAhABkAGQAhACIAGQAiABoAGgAiACMAGgAjABsAGwAjACQAGwAkABwAHAAkACUAHAAlAB0AHQAlACYAHQAmAB4AHgAmACcAHgAnAB8AHwAnACAAHwAgABgAIAAoACkAIAApACEAIQApACoAIQAqACIAIgAqACsAIgArACMAIwArACwAIwAsACQAJAAsAC0AJAAtACUAJQAtAC4AJQAuACYAJgAuAC8AJgAvACcAJwAvACgAJwAoACAAKAAwADEAKAAxACkAKQAxADIAKQAyACoAKgAyADMAKgAzACsAKwAzADQAKwA0ACwALAA0ADUALAA1AC0ALQA1ADYALQA2AC4ALgA2ADcALgA3AC8ALwA3ADAALwAwACgAOAA5ADoAOgA7ADwAPAA9AD4APgA/ADgAOAA6ADwAPAA+ADgAQABBAEIAQgBDAEQARABFAEYARgBHAEAAQABCAEQARABGAEAASABJAEoASABKAEsATABNAE4ATABOAE8AUABRAFIAUABSAFMAVABVAFYAVABWAFcAWABZAFoAWABaAFsAXABdAF4AXABeAF8AYABhAGIAYABiAGMAZABlAGYAZABmAGcAaABpAGoAaABqAGsAbABtAG4AbABuAG8AcABxAHIAcAByAHMAdAB1AHYAdAB2AHcA"],[64,276,"OABr/gAAf/YAJC03PwC9/gAAf/sAJC03KgC9/jMAWf1bJC03KABr/isAXPVXJC03+P+9/kgA/AJ/JC03AABr/j0AA+5+JC03xv+9/jMAowVWJC032P9r/isAqeRYJC03sf+9/gAAgQYAJC03yP9r/gAAhd8AJC03xv+9/s3/owWqJC032P9r/tX/qeSoJC03+P+9/rj//AKBJC03AABr/sP/A+6CJC03KgC9/s3/Wf2lJC03KABr/tX/XPWpJC03PwDm/gAAfwEAJC03LQDm/i4AXAJYJC03AADm/kEABgV/JC030//m/i4AqgZdJC03wf/m/gAAgQYAJC030//m/tL/qgajJC03AADm/r//BgWBJC03LQDm/tL/XAKoJC03PgBZ/wAAf/cAJC03JwBZ/zQAV/hdJC037v9Z/0oA+/h/JC03tf9Z/zQApfhYJC03nv9Z/wAAgfcAJC03tf9Z/8z/pfioJC037v9Z/7b/+/iBJC03JwBZ/8z/V/ijJC03UADQ/wAAf/0AJC03OQDQ/zgAWQBaJC03AADQ/08AAgZ/JC03x//Q/zgAqg1cJC03sP/Q/wAAghAAJC03x//Q/8j/qg2kJC03AADQ/7H/AgaBJC03OQDQ/8j/WQCmJC03SAAaAAAAfg4AJC03MwAaADAAWBBaJC03AAAaAEQAABJ+JC03zf8aADAAqBBaJC03uP8aAAAAgg4AJC03zf8aAND/qBCmJC03AAAaALz/ABKCJC03MwAaAND/WBCmJC03KABr/tX/AIEAJC03OABr/gAAAIEAJC03KABr/isAAIEAJC03AABr/j0AAIEAJC032P9r/isAAIEAJC03yP9r/gAAAIEAJC032P9r/tX/AIEAJC03AABr/sP/AIEAJC03SAAaAAAAAH8AJC03MwAaAND/AH8AJC03AAAaALz/AH8AJC03zf8aAND/AH8AJC03uP8aAAAAAH8AJC03zf8aADAAAH8AJC03AAAaAEQAAH8AJC03MwAaADAAAH8AJC03AAABAAIAAAACAAMAAwACAAQAAwAEAAUABQAEAAYABQAGAAcABwAGAAgABwAIAAkACQAIAAoACQAKAAsACwAKAAwACwAMAA0ADQAMAA4ADQAOAA8ADwAOAAEADwABAAAAAQAQABEAAQARAAIAAgARABIAAgASAAQABAASABMABAATAAYABgATABQABgAUAAgACAAUABUACAAVAAoACgAVABYACgAWAAwADAAWABcADAAXAA4ADgAXABAADgAQAAEAEAAYABkAEAAZABEAEQAZABoAEQAaABIAEgAaABsAEgAbABMAEwAbABwAEwAcABQAFAAcAB0AFAAdABUAFQAdAB4AFQAeABYAFgAeAB8AFgAfABcAFwAfABgAFwAYABAAGAAgACEAGAAhABkAGQAhACIAGQAiABoAGgAiACMAGgAjABsAGwAjACQAGwAkABwAHAAkACUAHAAlAB0AHQAlACYAHQAmAB4AHgAmACcAHgAnAB8AHwAnACAAHwAgABgAIAAoACkAIAApACEAIQApACoAIQAqACIAIgAqACsAIgArACMAIwArACwAIwAsACQAJAAsAC0AJAAtACUAJQAtAC4AJQAuACYAJgAuAC8AJgAvACcAJwAvACgAJwAoACAAMAAxADIAMgAzADQANAA1ADYANgA3ADAAMAAyADQANAA2ADAAOAA5ADoAOgA7ADwAPAA9AD4APgA/ADgAOAA6ADwAPAA+ADgA"],[112,348,"0wC2/wAAf/gAGRgZ1gDa/wAAfwoAGRgZqQDa/zAAQAduGRgZpwC2/zEAPP5wGRgZPADa/0QAAQN/GRgZPAC2/0UAAAJ/GRgZz//a/zAAwQJuGRgZ0f+2/zEAxP5wGRgZov/a/wAAgQIAGRgZpf+2/wAAgfgAGRgZz//a/9D/wQKSGRgZ0f+2/8//xP6QGRgZPADa/7z/AQOBGRgZPAC2/7v/AAKBGRgZqQDa/9D/QAeSGRgZpwC2/8//PP6QGRgZywAEAAAAaUcAGRgZoAAEAC8AOzxfGRgZOQAEAEMABw5+GRgZ0v8EAC8AwP5uGRgZp/8EAAAAgQkAGRgZ0v8EANH/wP6SGRgZOQAEAL3/Bw6CGRgZoAAEANH/OzyhGRgZdgAnAAAAU2AAGRgZWQAnADEAPDNkGRgZEwAnAEUA+/x/GRgZzf8nADEAs/hlGRgZsP8nAAAAgQEAGRgZzf8nAM//s/ibGRgZEwAnALv/+/yBGRgZWQAnAM//PDOcGRgZTwB9AAAAdTAAGRgZOAB9ADMASRllGRgZAAB9AEgA+/5/GRgZyP99ADMArflgGRgZsf99AAAAgfwAGRgZyP99AM3/rfmgGRgZAAB9ALj/+/6BGRgZOAB9AM3/SRmbGRgZpwC2/8//AIEAGRgZ0wC2/wAAAIEAGRgZpwC2/zEAAIEAGRgZPAC2/0UAAIEAGRgZ0f+2/zEAAIEAGRgZpf+2/wAAAIEAGRgZ0f+2/8//AIEAGRgZPAC2/7v/AIEAGRgZTwB9AAAAAH8AGRgZOAB9AM3/AH8AGRgZAAB9ALj/AH8AGRgZyP99AM3/AH8AGRgZsf99AAAAAH8AGRgZyP99ADMAAH8AGRgZAAB9AEgAAH8AGRgZOAB9ADMAAH8AGRgZ1wC0/wAAf/wADhIQ2ADP/wAAf/wADhIQqgDP/zQAQP5uDhIQqgC0/zQAP/5vDhIQPADP/0kAAAB/DhIQPAC0/0kAAAB/DhIQzv/P/zQAwP5uDhIQzv+0/zQAwf5vDhIQoP/P/wAAgfwADhIQof+0/wAAgfwADhIQzv/P/8z/wP6SDhIQzv+0/8z/wf6RDhIQPADP/7f/AACBDhIQPAC0/7f/AACBDhIQqgDP/8z/QP6SDhIQqgC0/8z/P/6RDhIQqgC0/8z/AIEADhIQ1wC0/wAAAIEADhIQqgC0/zQAAIEADhIQPAC0/0kAAIEADhIQzv+0/zQAAIEADhIQof+0/wAAAIEADhIQzv+0/8z/AIEADhIQPAC0/7f/AIEADhIQ2ADP/wAAAH8ADhIQqgDP/8z/AH8ADhIQPADP/7f/AH8ADhIQzv/P/8z/AH8ADhIQoP/P/wAAAH8ADhIQzv/P/zQAAH8ADhIQPADP/0kAAH8ADhIQqgDP/zQAAH8ADhIQaQAYACYAAAB/SUIxaQBGACYAAAB/SUIxRQBGACYAAAB/SUIxRQAYACYAAAB/SUIxRQAYACYAgQAASUIxRQBGACYAgQAASUIxRQBGANr/gQAASUIxRQAYANr/gQAASUIxRQAYANr/AACBSUIxRQBGANr/AACBSUIxaQBGANr/AACBSUIxaQAYANr/AACBSUIxaQAYANr/fwAASUIxaQBGANr/fwAASUIxaQBGACYAfwAASUIxaQAYACYAfwAASUIxaQAYACYAAIEASUIxRQAYACYAAIEASUIxRQAYANr/AIEASUIxaQAYANr/AIEASUIxaQBGANr/AH8ASUIxRQBGANr/AH8ASUIxRQBGACYAAH8ASUIxaQBGACYAAH8ASUIxAAABAAIAAAACAAMAAwACAAQAAwAEAAUABQAEAAYABQAGAAcABwAGAAgABwAIAAkACQAIAAoACQAKAAsACwAKAAwACwAMAA0ADQAMAA4ADQAOAA8ADwAOAAEADwABAAAAAQAQABEAAQARAAIAAgARABIAAgASAAQABAASABMABAATAAYABgATABQABgAUAAgACAAUABUACAAVAAoACgAVABYACgAWAAwADAAWABcADAAXAA4ADgAXABAADgAQAAEAEAAYABkAEAAZABEAEQAZABoAEQAaABIAEgAaABsAEgAbABMAEwAbABwAEwAcABQAFAAcAB0AFAAdABUAFQAdAB4AFQAeABYAFgAeAB8AFgAfABcAFwAfABgAFwAYABAAGAAgACEAGAAhABkAGQAhACIAGQAiABoAGgAiACMAGgAjABsAGwAjACQAGwAkABwAHAAkACUAHAAlAB0AHQAlACYAHQAmAB4AHgAmACcAHgAnAB8AHwAnACAAHwAgABgAKAApACoAKgArACwALAAtAC4ALgAvACgAKAAqACwALAAuACgAMAAxADIAMgAzADQANAA1ADYANgA3ADAAMAAyADQANAA2ADAAOAA5ADoAOAA6ADsAOwA6ADwAOwA8AD0APQA8AD4APQA+AD8APwA+AEAAPwBAAEEAQQBAAEIAQQBCAEMAQwBCAEQAQwBEAEUARQBEAEYARQBGAEcARwBGADkARwA5ADgASABJAEoASgBLAEwATABNAE4ATgBPAEgASABKAEwATABOAEgAUABRAFIAUgBTAFQAVABVAFYAVgBXAFAAUABSAFQAVABWAFAAWABZAFoAWABaAFsAXABdAF4AXABeAF8AYABhAGIAYABiAGMAZABlAGYAZABmAGcAaABpAGoAaABqAGsAbABtAG4AbABuAG8A"],[120,396,"MwC7/gAAfvAAIjBLPgAQ/wAAe+EAIjBLLAAQ/yoAV+FXIjBLJAC7/iUAWfJaIjBLAAAQ/zwAAOF7IjBLAAC7/jQAAPN+IjBL1P8Q/yoAqeFXIjBL3P+7/iUAp/JaIjBLwv8Q/wAAheEAIjBLzf+7/gAAgvAAIjBL1P8Q/9b/qeGpIjBL3P+7/tv/p/KmIjBLAAAQ/8T/AOGFIjBLAAC7/sz/APOCIjBLLAAQ/9b/V+GpIjBLJAC7/tv/WfKmIjBLSwAz/wAAfecAIjBLNQAz/zQAV+dZIjBLAAAz/0oAAOd8IjBLy/8z/zQAqedZIjBLtf8z/wAAg+cAIjBLy/8z/8z/qeenIjBLAAAz/7b/AOeEIjBLNQAz/8z/V+enIjBLUQCs/wAAfwEAIjBLOQCs/zgAWQFbIjBLAACs/08AAAJ/IjBLx/+s/zgApwFbIjBLr/+s/wAAgQEAIjBLx/+s/8j/pwGlIjBLAACs/7H/AAKBIjBLOQCs/8j/WQGlIjBLTAAMAAAAdy4AIjBLNgAMADIAVC1VIjBLAAAMAEcAACx3IjBLyv8MADIArC1VIjBLtP8MAAAAiS4AIjBLyv8MAM7/rC2rIjBLAAAMALn/ACyJIjBLNgAMAM7/VC2rIjBLJAA3AAAAXlUAIjBLGQA3ABsAQlJHIjBLAAA3ACYAAE9kIjBL5/83ABsAvlJHIjBL3P83AAAAolUAIjBL5/83AOX/vlK5IjBLAAA3ANr/AE+cIjBLGQA3AOX/QlK5IjBLJAC7/tv/AIEAIjBLMwC7/gAAAIEAIjBLJAC7/iUAAIEAIjBLAAC7/jQAAIEAIjBL3P+7/iUAAIEAIjBLzf+7/gAAAIEAIjBL3P+7/tv/AIEAIjBLAAC7/sz/AIEAIjBLJAA3AAAAAH8AIjBLGQA3AOX/AH8AIjBLAAA3ANr/AH8AIjBL5/83AOX/AH8AIjBL3P83AAAAAH8AIjBL5/83ABsAAH8AIjBLAAA3ACYAAH8AIjBLGQA3ABsAAH8AIjBLSwAh/wAAfvQAUV5UTgBC/wAAfvQAUV5UNwBC/zYAWfVaUV5UNQAh/zQAWfVaUV5UAABC/00AAPV+UV5UAAAh/0oAAPV+UV5Uyf9C/zYAp/VaUV5Uy/8h/zQAp/VaUV5Usv9C/wAAgvQAUV5Utf8h/wAAgvQAUV5Uyf9C/8r/p/WmUV5Uy/8h/8z/p/WmUV5UAABC/7P/APWCUV5UAAAh/7b/APWCUV5UNwBC/8r/WfWmUV5UNQAh/8z/WfWmUV5UNQAh/8z/AIEAUV5USwAh/wAAAIEAUV5UNQAh/zQAAIEAUV5UAAAh/0oAAIEAUV5Uy/8h/zQAAIEAUV5Utf8h/wAAAIEAUV5Uy/8h/8z/AIEAUV5UAAAh/7b/AIEAUV5UTgBC/wAAAH8AUV5UNwBC/8r/AH8AUV5UAABC/7P/AH8AUV5Uyf9C/8r/AH8AUV5Usv9C/wAAAH8AUV5Uyf9C/zYAAH8AUV5UAABC/00AAH8AUV5UNwBC/zYAAH8AUV5UGgBs/04AAAB/wLCIGgCl/04AAAB/wLCI5v+l/04AAAB/wLCI5v9s/04AAAB/wLCI5v9s/04AgQAAwLCI5v+l/04AgQAAwLCI5v+l/0QAgQAAwLCI5v9s/0QAgQAAwLCI5v9s/0QAAACBwLCI5v+l/0QAAACBwLCIGgCl/0QAAACBwLCIGgBs/0QAAACBwLCIGgBs/0QAfwAAwLCIGgCl/0QAfwAAwLCIGgCl/04AfwAAwLCIGgBs/04AfwAAwLCIGgBs/04AAIEAwLCI5v9s/04AAIEAwLCI5v9s/0QAAIEAwLCIGgBs/0QAAIEAwLCIGgCl/0QAAH8AwLCI5v+l/0QAAH8AwLCI5v+l/04AAH8AwLCIGgCl/04AAH8AwLCIAAABAAIAAAACAAMAAwACAAQAAwAEAAUABQAEAAYABQAGAAcABwAGAAgABwAIAAkACQAIAAoACQAKAAsACwAKAAwACwAMAA0ADQAMAA4ADQAOAA8ADwAOAAEADwABAAAAAQAQABEAAQARAAIAAgARABIAAgASAAQABAASABMABAATAAYABgATABQABgAUAAgACAAUABUACAAVAAoACgAVABYACgAWAAwADAAWABcADAAXAA4ADgAXABAADgAQAAEAEAAYABkAEAAZABEAEQAZABoAEQAaABIAEgAaABsAEgAbABMAEwAbABwAEwAcABQAFAAcAB0AFAAdABUAFQAdAB4AFQAeABYAFgAeAB8AFgAfABcAFwAfABgAFwAYABAAGAAgACEAGAAhABkAGQAhACIAGQAiABoAGgAiACMAGgAjABsAGwAjACQAGwAkABwAHAAkACUAHAAlAB0AHQAlACYAHQAmAB4AHgAmACcAHgAnAB8AHwAnACAAHwAgABgAIAAoACkAIAApACEAIQApACoAIQAqACIAIgAqACsAIgArACMAIwArACwAIwAsACQAJAAsAC0AJAAtACUAJQAtAC4AJQAuACYAJgAuAC8AJgAvACcAJwAvACgAJwAoACAAMAAxADIAMgAzADQANAA1ADYANgA3ADAAMAAyADQANAA2ADAAOAA5ADoAOgA7ADwAPAA9AD4APgA/ADgAOAA6ADwAPAA+ADgAQABBAEIAQABCAEMAQwBCAEQAQwBEAEUARQBEAEYARQBGAEcARwBGAEgARwBIAEkASQBIAEoASQBKAEsASwBKAEwASwBMAE0ATQBMAE4ATQBOAE8ATwBOAEEATwBBAEAAUABRAFIAUgBTAFQAVABVAFYAVgBXAFAAUABSAFQAVABWAFAAWABZAFoAWgBbAFwAXABdAF4AXgBfAFgAWABaAFwAXABeAFgAYABhAGIAYABiAGMAZABlAGYAZABmAGcAaABpAGoAaABqAGsAbABtAG4AbABuAG8AcABxAHIAcAByAHMAdAB1AHYAdAB2AHcA"],[166,588,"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FQDo/gkArgpheEMsDwDo/gAAg+kAeEMsFQDo/vf/rgqfeEMsIADo/vf/FVemeEMsRACq/vb/AIEAeEMsSgCq/gAAAIEAeEMsRACq/goAAIEAeEMsNgCq/goAAIEAeEMsMACq/gAAAIEAeEMsNgCq/vb/AIEAeEMsJQDo/gAAAH8AeEMsIADo/vf/AH8AeEMsFQDo/vf/AH8AeEMsDwDo/gAAAH8AeEMsFQDo/gkAAH8AeEMsIADo/gkAAH8AeEMsAAABAAIAAAACAAMAAwACAAQAAwAEAAUABQAEAAYABQAGAAcABwAGAAgABwAIAAkACQAIAAoACQAKAAsACwAKAAwACwAMAA0ADQAMAA4ADQAOAA8ADwAOAAEADwABAAAAAQAQABEAAQARAAIAAgARABIAAgASAAQABAASABMABAATAAYABgATABQABgAUAAgACAAUABUACAAVAAoACgAVABYACgAWAAwADAAWABcADAAXAA4ADgAXABAADgAQAAEAEAAYABkAEAAZABEAEQAZABoAEQAaABIAEgAaABsAEgAbABMAEwAbABwAEwAcABQAFAAcAB0AFAAdABUAFQAdAB4AFQAeABYAFgAeAB8AFgAfABcAFwAfABgAFwAYABAAGAAgACEAGAAhABkAGQAhACIAGQAiABoAGgAiACMAGgAjABsAGwAjACQAGwAkABwAHAAkACUAHAAlAB0AHQAlACYAHQAmAB4AHgAmACcAHgAnAB8AHwAnACAAHwAgABgAKAApACoAKgArACwALAAtAC4ALgAvACgAKAAqACwALAAuACgAMAAxADIAMgAzADQANAA1ADYANgA3ADAAMAAyADQANAA2ADAAOAA5ADoAOAA6ADsAOwA6ADwAOwA8AD0APQA8AD4APQA+AD8APwA+AEAAPwBAAEEAQQBAAEIAQQBCAEMAQwBCAEQAQwBEAEUARQBEAEYARQBGAEcARwBGADkARwA5ADgASABJAEoASgBLAEwATABNAE4ATgBPAEgASABKAEwATABOAEgAUABRAFIAUgBTAFQAVABVAFYAVgBXAFAAUABSAFQAVABWAFAAWABZAFoAWABaAFsAWwBaAFwAWwBcAF0AXQBcAF4AXQBeAF8AXwBeAGAAXwBgAGEAYQBgAGIAYQBiAGMAYwBiAGQAYwBkAGUAZQBkAGYAZQBmAGcAZwBmAFkAZwBZAFgAWQBoAGkAWQBpAFoAWgBpAGoAWgBqAFwAXABqAGsAXABrAF4AXgBrAGwAXgBsAGAAYABsAG0AYABtAGIAYgBtAG4AYgBuAGQAZABuAG8AZABvAGYAZgBvAGgAZgBoAFkAaABwAHEAaABxAGkAaQBxAHIAaQByAGoAagByAHMAagBzAGsAawBzAHQAawB0AGwAbAB0AHUAbAB1AG0AbQB1AHYAbQB2AG4AbgB2AHcAbgB3AG8AbwB3AHAAbwBwAGgAeAB5AHoAegB7AHwAfAB9AH4AfgB/AHgAeAB6AHwAfAB+AHgAgACBAIIAggCDAIQAhACFAIYAhgCHAIAAgACCAIQAhACGAIAAiACJAIoAiACKAIsAiwCKAIwAiwCMAI0AjQCMAI4AjQCOAI8AjwCOAJAAjwCQAJEAkQCQAJIAkQCSAJMAkwCSAIkAkwCJAIgAiQCUAJUAiQCVAIoAigCVAJYAigCWAIwAjACWAJcAjACXAI4AjgCXAJgAjgCYAJAAkACYAJkAkACZAJIAkgCZAJQAkgCUAIkAmgCbAJwAnACdAJ4AngCfAJoAnACeAJoAoAChAKIAogCjAKQApAClAKAAogCkAKAA"]];
    const nv=parts.reduce((n,p)=>n+p[0],0),ni=parts.reduce((n,p)=>n+p[1],0);
    const positions=new Float32Array(nv*3),normals=new Int8Array(nv*3),colors=new Uint8Array(nv*3);
    const weights=new Float32Array(nv*4),skin=new Uint8Array(nv*4),indices=new Uint16Array(ni);
    const bones=[],col=new THREE.Color(),geo=new THREE.BufferGeometry();
    let offset=0,k=0;
    for(const [count,length,encoded] of parts){
      const view=new DataView(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)).buffer);
      for(let n=0;n<count;n++){
        const idx=offset+n,o=n*12;
        for(let c=0;c<3;c++){
          positions[idx*3+c]=view.getInt16(o+c*2,true)*.001;
          normals[idx*3+c]=view.getInt8(o+6+c);
        }
        col.setHex((view.getUint8(o+9)<<16)|(view.getUint8(o+10)<<8)|view.getUint8(o+11));
        colors[3*idx]=Math.round(255*col.r);colors[3*idx+1]=Math.round(255*col.g);colors[3*idx+2]=Math.round(255*col.b);
        weights[4*idx]=1;skin[4*idx]=bones.length;
      }
      for(let l=0;l<length;l++)indices[k++]=offset+view.getUint16(count*12+l*2,true);
      offset+=count;bones.push(new THREE.Bone());
    }
    geo.setIndex(new THREE.BufferAttribute(indices,1));
    geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
    geo.setAttribute('normal',new THREE.BufferAttribute(normals,3,true));
    geo.setAttribute('color',new THREE.BufferAttribute(colors,3,true));
    geo.setAttribute('skinIndex',new THREE.BufferAttribute(skin,4));
    geo.setAttribute('skinWeight',new THREE.BufferAttribute(weights,4));
    const mesh=new THREE.SkinnedMesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.83,envMapIntensity:.28}));
    // Broad, matte fabric highlights. Keep a weak sky fill in the cabin shadow.
    mesh.material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <output_fragment>',`
        outgoingLight = .74 * totalDiffuse + .18 * totalSpecular + diffuseColor.rgb * .08;
        #include <output_fragment>`);
    };
    mesh.add(...bones);mesh.bind(new THREE.Skeleton(bones));mesh.frustumCulled=false;
    mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);
    const from=new THREE.Matrix4(),to=new THREE.Matrix4(),origin=V3(),dest=V3(),v=V3();
    const axis=V3(0,-1,0),up=V3(0,1,0),dir=V3(),sideAxis=V3(0,0,1),pole=V3();
    const basis=new THREE.Quaternion(),other=new THREE.Quaternion(),rot=new THREE.Quaternion();
    const pelvis=V3(),shoulder=V3(),elbow=V3(),wrist=V3(),ankle=V3(),knee=V3(),hip=V3();
    // The open gate cuts through the raised rub rail, not the lower deck.
    function deckHeight(x){
      const u=x/10.5+.5;
      return 1.7*(.46+.34*u*u*u+.07*(1-u)*(1-u)*(1-u))-.05;
    }
    const patch=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
      vertexShader:'varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
      fragmentShader:'varying vec2 p;void main(){gl_FragColor=vec4(.009,.007,.005,.55*pow(max(0.,1.-dot(p,p)),2.));}'
    }),4);
    mesh.add(patch);patch.frustumCulled=false;
    const stamp=new THREE.Matrix4(),stampSize=V3(),stampRot=new THREE.Quaternion(),right=V3(1,0,0);
    let blend=0,scale=1;
    function joint(out,x,y,z,f=blend){
      out.set(x*scale,y*scale,z*scale).applyMatrix4(from);
      v.set(x*scale,y*scale,z*scale).applyMatrix4(to);
      return out.lerp(v,f);
    }
    function segment(n,a,b,len){
      const bone=bones[n],l=dir.subVectors(b,a).length();
      bone.position.copy(a);
      v.copy(axis).applyQuaternion(basis);
      bone.quaternion.setFromUnitVectors(v,dir.normalize()).multiply(basis);
      bone.scale.set(scale,l/len,scale);
    }
    function update(t,age){
      mesh.visible=true;patch.count=0;
      tender.updateMatrixWorld();boat.updateMatrixWorld();
      for(let i=0;i<2;i++){
        const sec=age-3.15-i*1.22;
        const stand=smooth(0,.57,sec),step=smooth(.51,1.58,sec),land=smooth(1.45,1.86,sec);
        const seat=i?.15:-.9,spot=i?-2.79:-3.39;
        const face=berth*Math.PI/2,turn=smooth(1.83,2.76,sec);
        from.makeRotationY(face).setPosition(origin.set(seat,.33,0)).premultiply(tender.matrixWorld);
        to.makeRotationY(face-berth*(.28*land+3.04*turn)).setPosition(dest.set(spot,deckHeight(spot),berth*(i?1.02:.55))).premultiply(boat.matrixWorld);
        blend=step;scale=i?.963:1.015;
        basis.setFromRotationMatrix(from).slerp(other.setFromRotationMatrix(to),step);
        const n=i*12,body=bones[n],head=bones[n+1],cross=Math.sin(step*Math.PI);
        const lift=.118+.716*stand+.014*cross+.003*Math.sin(2*t+i)-.041*Math.sin(turn*Math.PI);
        const lean=.06+.38*Math.sin(stand*Math.PI)+.22*cross;
        joint(pelvis,0,lift,0);
        body.position.copy(pelvis);body.quaternion.copy(basis).multiply(rot.setFromAxisAngle(sideAxis,-lean));body.scale.setScalar(scale);
        head.position.set(0,.48*scale,0).applyQuaternion(body.quaternion).add(pelvis);
        head.quaternion.copy(basis).multiply(rot.setFromAxisAngle(up,.24*Math.sin(t*1.9+i*3)+.38*berth*Math.sin(turn*Math.PI))).multiply(rot.setFromAxisAngle(sideAxis,-.33*cross-.05));
        head.scale.setScalar(scale);
        for(let side=-1;side<=1;side+=2){
          const j=n+(side<0?2:7);
          const z=side*(.094+.033*land);
          const plant=smooth(side<0?.42:.82,side<0?1.24:1.69,sec);
          const rise=Math.sin(plant*Math.PI);
          joint(hip,0,lift,z);
          const pivot=Math.max(0,Math.sin(Math.PI*2*turn)*side)*.079;
          const planted=.076-.215*(1-stand)+rise*.274+pivot;
          joint(ankle,.31*(1-stand)+side*.064*land,planted,z,plant);
          if(plant>.99){
            // Match the boot and its contact shadow to the height at each foot.
            v.copy(ankle);boat.worldToLocal(v);
            const floor=deckHeight(v.x);
            v.y=floor+planted*scale;ankle.copy(v).applyMatrix4(boat.matrixWorld);
            v.y=floor+.008;v.applyMatrix4(boat.matrixWorld);
            const opacity=1-smooth(.078,.14,planted);
            if(opacity>.01){
              stampSize.set(.51*opacity,.328*opacity,1);
              stampRot.copy(basis).multiply(rot.setFromAxisAngle(right,-Math.PI*.5));
              patch.setMatrixAt(patch.count++,stamp.compose(v,stampRot,stampSize));
            }
          }
          // Knee pole in the direction the hips face. Limit overextension
          // while the dinghy rolls away from the higher deck.
          const d=dir.subVectors(ankle,hip).length();
          if(d>.816*scale)ankle.copy(hip).addScaledVector(dir,.816*scale/d);
          dir.subVectors(ankle,hip).normalize();
          pole.set(1,0,0).applyQuaternion(basis);pole.addScaledVector(dir,-pole.dot(dir)).normalize();
          const span=hip.distanceTo(ankle),mid=(span*span+.047*scale*scale)/(2*span);
          knee.copy(hip).addScaledVector(dir,mid).addScaledVector(pole,Math.sqrt(Math.max(0,.43*.43*scale*scale-mid*mid)));
          segment(j,hip,knee,.43);segment(j+1,knee,ankle,.373);
          bones[j+2].position.copy(ankle);bones[j+2].quaternion.copy(basis).multiply(rot.setFromAxisAngle(sideAxis,-.29*rise));bones[j+2].scale.setScalar(scale);
          const wave=side===1&&!i?1-smooth(-.45,.12,sec)+smooth(2.75,3.24,sec):0;
          const relax=(i?.058:.043)*Math.sin(t*2.1+i)*land;
          shoulder.set(.012,.453,.205*side).multiplyScalar(scale).applyQuaternion(body.quaternion).add(pelvis);
          const rest=(1-stand)*(1-wave);
          elbow.set(-.055+.14*rest+.16*cross+.124*wave+relax,-.299+.032*rest+.068*cross+.442*wave,side*(.055+.12*cross+.182*wave)).multiplyScalar(scale).applyQuaternion(basis).add(shoulder);
          wrist.set(.133+.112*rest-.102*wave+.07*cross+relax,-.22+.15*rest+.449*wave,side*(.009-.05*rest+.105*wave*Math.sin(t*6))).multiplyScalar(scale).applyQuaternion(basis).add(elbow);
          segment(j+3,shoulder,elbow,.312);segment(j+4,elbow,wrist,.26);
        }
      }
    }
    return {mesh,update(t,age){
      update(t,age);patch.visible=patch.count>0;if(patch.visible)patch.instanceMatrix.needsUpdate=true;
    }};
  }
  const outer=[[128,196],[108,160],[128,130]],inner=[[149,193],[151,165],[132,133]];
  function prepare(){
    if(boat)return;
    team=makeTeam();tender=villages.tender();tender.visible=false;scene.add(tender);boat=villages.launch();boat.visible=false;scene.add(boat);
    beacons=new THREE.Group();scene.add(beacons);
    const shape=new THREE.CylinderGeometry(.24,.46,1.3,12);
    const cap=new THREE.SphereGeometry(.21,10,6);
    const bright=new THREE.MeshBasicMaterial({color:0xfff2ac});
    for(let i=0;i<6;i++){
      const m=new THREE.Mesh(shape,new THREE.MeshStandardMaterial({color:i%2?0x28947e:0xe86028,roughness:.72}));
      const lamp=new THREE.Mesh(cap,bright);lamp.position.y=.78;m.add(lamp);beacons.add(m);
    }
  }
  function begin(direct){
    prepare();risk=direct;route=risk?inner:outer;
    saved.copy(player.pos);attempts=0;closest=999;
    $('folio').hidden=true;paused=false;last=0;keys.clear();
    mode='pilot';card.hidden=false;ring.hidden=true;document.body.classList.add('piloting');
    boat.visible=tender.visible=beacons.visible=true;
    for(let i=0;i<6;i++){
      const point=route[i>>1];
      beacons.children[i].position.set(point[0]+(i%2?7:-7),.25,point[1]);
    }
    reset();
  }
  function reset(){
    manual.gas=manual.turn=0;
    pos.set(150,0,226);speed=0;elapsed=0;gate=0;signal=0;
    yaw=risk?0:.56;stage='reveal';hurry=4;keys.clear();resetHistory();
    for(const m of beacons.children)m.visible=true;
    label(risk?'Inside the reef':'The western channel','Bring the crew through three pairs of buoys. Keep clear of the animal.','Take the helm  ·  Enter');
    $('chapter').textContent='The Crossing   /   Final passage';
  }
  function cue(){
    if(audio.on&&audio.ctx)audio.tone(570,810,.22,.09,0);
  }
  function message(title,hint,actionText){
    $('chapter').textContent=risk?'Reef shortcut':'Western channel';
    $('shot').textContent=title;say(hint);action.textContent=actionText;
  }
  function helm(){
    keys.clear();stage='drive';elapsed=0;hurry=2;resetHistory();
    action.hidden=true;$('pilotControls').hidden=false;
    message('Find the first pair','W to power ahead · A/D to steer · S to brake','');
  }
  function failure(reason){
    stage='retry';speed=0;attempts++;keys.clear();action.hidden=false;$('pilotControls').hidden=true;
    message('Crew recalled',reason+' Your photographs are safe.','Retry passage  ·  Enter');
    if(audio.ctx&&audio.on)audio.tone(260,95,.42,.09,0);
  }
  // A wave cycle opens the transfer window. Misses never discard the survey.
  let throws=0,hook=null;
  const gauge=document.createElement('div'),cursor=document.createElement('div');
  gauge.id='transferGauge';gauge.hidden=true;
  gauge.style.cssText='height:12px;border-radius:9px;background:linear-gradient(90deg,#ffffff38 36%,#66dcc6 36% 64%,#ffffff38 64%);margin:12px 0;position:relative;pointer-events:none';
  cursor.style.cssText='position:absolute;top:-4px;height:20px;width:5px;border-radius:4px;background:white;box-shadow:0 1px 4px #102522;transform:translateX(-50%)';
  gauge.append(cursor);action.before(gauge);
  function swing(){return .5-.48*Math.cos(elapsed*(risk?2.45:1.94))}
  function transfer(){
    if(elapsed<.28)return;
    if(Math.abs(swing()-.5)>.14){
      throws++;
      say('The swell pulled the line away. Try again in the green band.');
      if(audio.on&&audio.ctx)audio.tone(240,140,.22,.055,0);
      return;
    }
    cue();
    if(stage==='cast'){
      stage='secure';elapsed=0;hook.visible=true;
      message('Line caught','Pull when the marker returns to green.','Haul in  ·  Enter');
    }else{
      stage='arrive';elapsed=0;gauge.hidden=true;
      message('Line secured','Bringing the dinghy alongside.','Skip film  ·  Enter');
    }
  }
  function pressHelm(){
    if(stage==='retry'){reset();helm()}
    else if(stage==='reveal')helm();
    else if(stage==='cast'||stage==='secure')transfer();
    else if(stage==='arrive'&&elapsed>1)complete();
  }
  function leave(){
    if(!stage)return;
    team.mesh.visible=false;gauge.hidden=true;if(hook)hook.visible=false;stage='';manual.gas=manual.turn=0;boat.visible=tender.visible=beacons.visible=false;waterUniforms.uSkiV.value=0;
    document.body.classList.remove('piloting');$('pilotControls').hidden=true;action.hidden=false;
    keys.clear();player.pos.copy(saved);locate(10);player.yaw=Math.PI;player.pitch=-.05;
    camera.rotation.set(player.pitch,player.yaw,0);camera.fov=68;camera.updateProjectionMatrix();
  }
  function complete(){
    leave();clearSlot();card.hidden=true;mode='done';paused=true;keys.clear();
    if(document.pointerLockElement)document.exitPointerLock();
    $('folio').hidden=false;$('choices').hidden=true;$('saveSurvey').hidden=$('returnWild').hidden=false;
    const text=(risk?'Inner reef':'Western channel')+'  /  Crew recovered  ·  3 photographs  ·  '+Math.ceil(spent)+' s  ·  '+attempts+(attempts===1?' recall':' recalls')+'  ·  '+(throws?throws+(throws===1?' miss':' misses'):'Clean transfer');
    $('surveyRecap').textContent=text;
    $('folio').querySelector('small').textContent='Palm Cay   /   Expedition complete';
    if(sheet){
      const g=sheet.getContext('2d');g.fillStyle='#101e1b';g.fillRect(0,632,2040,108);
      g.fillStyle='#efc47c';g.font='28px sans-serif';g.fillText(text,40,673);
      $('saveSurvey').href=sheet.toDataURL('image/jpeg',.95);
    }
  }
  function tick(dt,t){
    if(!stage||paused||settingsOpen)return;
    elapsed+=dt;spent+=dt;
    const animal=leviathan.marine.position;
    const danger=leviathan.body.visible&&animal.y> -2.8?Math.hypot(pos.x-animal.x,pos.z-animal.z):999;
    const dir=clamp(input.mx+manual.turn,-1,1);
    if(stage==='drive'){
      const power=clamp(input.my+manual.gas,-1,1);
      speed=clamp(speed+dt*(power>0?power*4.8:power<0?power*9.2:-.8-speed*.23),0,10.5);
      yaw=clamp(yaw-dir*dt*(.84+.23*speed/10),-1.22,1.22);
      const fx=-Math.sin(yaw),fz=-Math.cos(yaw);
      pos.x+=fx*dt*speed;pos.z+=fz*dt*speed;
      const [x,z]=route[gate],dx=x-pos.x,dz=z-pos.z,dist=Math.hypot(dx,dz);
      const turn=angDiff(Math.atan2(-dx,-dz),yaw);
      closest=Math.min(closest,danger);
      if(danger<10.4)failure('The animal surfaced too close. Brake while its wake passes.');
      else if(pos.x<86||pos.x>188)failure('The launch left the marked channel. Keep the next pair of lights ahead.');
      else if(groundH(pos.x+fx*4,pos.z+fz*4)>-.93)failure('Shallow water. Follow the markers through the deep channel.');
      else if(pos.z<z-1.8)failure('You passed outside the buoys. Aim between the two lights.');
      else if(Math.abs(dx)<6.6&&Math.abs(dz)<1.7){
        cue();beacons.children[gate*2].visible=beacons.children[gate*2+1].visible=false;
        gate++;signal=0;
        if(gate===3){
          stage='cast';elapsed=0;speed=0;throws=0;keys.clear();manual.turn=manual.gas=0;
          action.hidden=false;$('pilotControls').hidden=true;resetHistory();
          if(!hook){
            hook=new THREE.Mesh(new THREE.CylinderGeometry(.034,.034,1,6),new THREE.MeshBasicMaterial({color:0xe8bb6e}));
            scene.add(hook);
          }
          hook.visible=false;gauge.hidden=false;
          message('Crew in sight','Throw when the white marker enters the green band.','Throw line  ·  Enter');
        }
      }else if((signal-=dt)<=0){
        signal=.11;
        const heading=Math.abs(turn)<.11?'Straight ahead':turn>0?'Steer left':'Steer right';
        $('chapter').textContent='Passage   /   '+(gate+1)+' of 3   ·   '+Math.round(speed*3.6)+' km/h';
        $('shot').textContent=heading+'   ·   '+Math.ceil(dist)+' m';
        say(danger<25?'Mosasaur nearby · Brake or steer clear':IS_TOUCH?'Hold power and steer between the lights':'W power   ·   A / D steer   ·   S brake');
      }
    }
    if(stage==='arrive'){speed*=Math.exp(-dt*2.7);pos.z-=speed*Math.cos(yaw)*dt;pos.x-=speed*Math.sin(yaw)*dt}
    const fx=-Math.sin(yaw),fz=-Math.cos(yaw);
    const bow=waterHeight(pos.x+fx*3.7,pos.z+fz*3.7),back=waterHeight(pos.x-fx*3.7,pos.z-fz*3.7);
    pos.y=(bow+back)*.5;
    const docking=stage==='cast'||stage==='secure';
    if(docking)cursor.style.left=(100*swing())+'%';
    const final=route[2],age=stage==='arrive'?elapsed:-1;
    const u=smooth(0,3.2,age);
    const lateral=(final[0]-pos.x)*(-fz)+(120-pos.z)*fx;
    if(stage!=='arrive')berth=lateral<0?-1:1;
    const along=lerp((final[0]-pos.x)*fx+(120-pos.z)*fz,-2.74,u);
    const side=lerp(lateral,2.45*berth,u)+berth*Math.sin(Math.PI*u)*Math.max(1,4.65-Math.abs(lateral)*.44);
    const tx=pos.x+fx*along-fz*side,tz=pos.z+fz*along+fx*side;
    tender.position.set(tx,waterHeight(tx,tz),tz);
    tender.rotation.set(.041*Math.cos(t*1.06),.12+angDiff(Math.PI/2+yaw,.12)*smooth(0,.87,u),.036*Math.sin(1.3*t),'YXZ');
    if(age>0&&age<3.2)ripples.stamp(tx,tz,.94,.042*Math.sin(Math.PI*u));
    if(hook&&hook.visible){
      const ax=pos.x-1.62*fx-1.65*fz*berth,az=pos.z-1.62*fz+1.65*fx*berth,ay=pos.y+.91;
      const q=stage==='secure'?smooth(0,.42,elapsed):1;
      const cleat=tender.rotation.y;
      const lx=(tx+1.27*Math.cos(cleat)-ax)*q,ly=(tender.position.y+.51-ay)*q,lz=(tz-1.27*Math.sin(cleat)-az)*q;
      hook.position.set(ax+lx*.5,ay+ly*.5,az+lz*.5);
      hook.scale.y=Math.max(.001,Math.hypot(lx,ly,lz));
      hook.quaternion.setFromUnitVectors(target.set(0,1,0),eye.set(lx,ly,lz).normalize());
    }
    waterUniforms.uSki.value.set(pos.x+fx*2,pos.z+fz*2,fx,fz);
    waterUniforms.uSkiV.value=smooth(1,8,speed);
    boat.position.copy(pos);boat.rotation.set(.029*Math.sin(t*1.4)-dir*speed*.009,Math.PI/2+yaw,Math.atan2(bow-back,7.4)+speed*.004,'YXZ');
    // In the wide chase shot update the distant crew at 24 Hz.
    if(stage!=='drive'||elapsed<dt*2||Math.floor(elapsed*24)!==Math.floor((elapsed-dt)*24))team.update(t,age);
    for(let i=0;i<6;i++){
      const m=beacons.children[i],p=m.position;
      if(!m.visible)continue;
      p.y=waterHeight(p.x,p.z)+.24;m.rotation.z=.09*Math.sin(t*1.8+i);
      m.children[0].visible=(i>>1)===gate;
    }
    const sx=pos.x-4.8*fx,sz=pos.z-4.8*fz;
    if(speed>.3){
      const prop=clamp(speed*.17,0,1);
      wake.stamp(stern.x,stern.z,sx,sz,1.45,prop);
      if(speed>1.5)wake.stamp(sx-.88*fz,sz+.88*fx,sx+.88*fz,sz-.88*fx,1.42,prop*.92);
      if(options.spray&&speed>2){
        for(const side of [-1,1]){
          const r=side*(.45+.64*Math.random()),sp=1+Math.random()*2;
          spray.emit(sx+fz*r,back+.11,sz-fx*r,fz*r*1.42-fx*sp,.4+Math.random()*1.34,-fx*r*1.42-fz*sp,.078+Math.random()*.12,.56);
        }
      }
      ripples.stamp(sx,sz,1.14,.006*speed);
      if(options.spray&&speed>2)for(const side of [-1,1]){
        const n=side*(.76+Math.random()*.37);
        spray.emit(pos.x+fx*3+n*fz,pos.y+.15,pos.z+fz*3-n*fx,n*fz*2.4,.34+speed*Math.random()*.24,-n*fx*2.4,.04+Math.random()*.073,.49);
      }
    }
    stern.set(sx,0,sz);
    player.pos.copy(pos);player.yaw=yaw;player.under=false;
    if(stage==='reveal'){
      const u=smooth(0,4.5,elapsed);
      eye.set(pos.x+13+4*u,4+5*u,pos.z-8+16*u);target.copy(pos);target.y+=1.3;
      if(elapsed>=4.5)helm();
    }else if(docking){
      eye.set(pos.x-5*fx-17*fz*berth,7.3,pos.z-5*fz+17*fx*berth);
      target.set((pos.x+tx)*.5,.93,(pos.z+tz)*.5);
    }else if(stage==='arrive'){
      if(age<2.35){
        eye.set(pos.x-5*fx-(17-3*u)*fz*berth,7.3-2*u,pos.z-5*fz+(17-3*u)*fx*berth);
        target.set((pos.x+tx)*.5,.93,(pos.z+tz)*.5);
      }else{
        const dolly=smooth(2.35,7.45,age);
        eye.set(pos.x-(6.3-2.8*dolly)*fx-8*fz*berth,3.72-.94*dolly,pos.z-(6.3-2.8*dolly)*fz+8*fx*berth);
        target.set(pos.x-2.98*fx-1.39*fz*berth,1.63,pos.z-2.98*fz+1.39*fx*berth);
        if(age>6.25){
          if(note!=='Both researchers are safe.')message('Crew aboard','Both researchers are safe.','See report  ·  Enter');
        }else if(note!=='The crew is crossing to the launch.')message('Alongside','The crew is crossing to the launch.','Skip film  ·  Enter');
      }
      if(age>7.65){complete();return}
    }else{
      eye.set(pos.x-fx*17,8.9+speed*.1,pos.z-fz*17);
      target.set(pos.x+fx*7,.45,pos.z+fz*7);
    }
    camera.position.copy(eye);camera.lookAt(target);
    const fov=age>=2.35?(camera.aspect<1?60:42):53;
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
  }
  function marks(dot){
    if(!stage)return;
    for(let i=gate;i<3;i++)dot(route[i][0],route[i][1],i===gate?'#ffe295':'#fff',i===gate?9:5);
    if(leviathan.body.visible){const a=leviathan.marine.position;dot(a.x,a.z,a.y> -2.8?'#ff754a':'#94bfcb',9)}
  }
  const manual={gas:0,turn:0};
  for(const [id,key,value] of [['portKey','turn',-1],['starboardKey','turn',1],['aheadKey','gas',1],['asternKey','gas',-1]]){
    const el=$(id);
    el.onpointerdown=e=>{e.preventDefault();el.setPointerCapture(e.pointerId);manual[key]=value};
    el.onlostpointercapture=()=>{if(manual[key]===value)manual[key]=0};
  }
  addEventListener('blur',()=>{manual.turn=manual.gas=0});
  return {begin,tick,leave,pressHelm,marks,get gate(){return gate},get stage(){return stage},get position(){return pos},get yaw(){return yaw},get speed(){return speed},get route(){return route}};
 })();

 const optics=[1,1.6,2.5,4,6.5];
 const finder=document.createElement('div');
 finder.style.cssText='position:absolute;inset:-10px;filter:drop-shadow(0 1px 2px #000)';
 finder.innerHTML='<div style="position:absolute;top:-4px;left:50%;margin-left:-5px;border-left:5px solid transparent;border-right:5px solid transparent;border-bottom:8px solid #ffda91"></div>';
 ring.append(finder);
 let glass=1,range=0,stars=1;
 const lensButton=document.createElement('button'),retake=document.createElement('button'),proof=document.createElement('div');
 lensButton.id='lensPower';retake.id='reshoot';proof.id='fieldProof';
 retake.textContent='Retake  ·  T';
 for(const b of [lensButton,retake]){b.hidden=true;b.style.cssText='margin-left:6px;background:#294943;color:white;pointer-events:auto'}
 proof.hidden=true;
 const style=document.createElement('style');
 style.textContent='#fieldProof{position:fixed;inset:0;z-index:94;background:#031318cc;pointer-events:none} #fieldProof canvas{position:absolute;top:34%;left:50%;transform:translate(-50%,-50%);width:min(90vw,101vh);height:auto;box-shadow:0 12px 56px #0008;border:1px solid #fff4}#assignment button[hidden]{display:none!important}@media(max-height:560px){#fieldProof canvas{width:min(84vw,79vh);top:25%}#assignment:has(#reshoot:not([hidden])){bottom:2vh;width:88vw}}';
 document.head.append(style);document.body.append(proof);action.after(lensButton,retake);
 function updateLens(){lensButton.textContent=optics[glass]+'×  ·  Z'}
 function cycleLens(){
   if(mode!=='frame')return;
   glass=(glass+1)%optics.length;hold=0;ready=false;scan=0;updateLens();
 }
 function clearProof(){
   proof.replaceChildren();proof.hidden=retake.hidden=lensButton.hidden=true;
 }
 function reshoot(){
   if(mode!=='saved')return;
   pics.pop();clearProof();resume();
 }
 lensButton.onclick=cycleLens;retake.onclick=reshoot;
 function chapter(i){
  clearProof();glass=(camera.aspect<1?[0,0,2]:[1,2,4])[i];
  wildlifeCinema.end();camera.fov=68;camera.updateProjectionMatrix();index=i;clock=hold=scan=0;ready=requested=false;mode='intro';
  if(i===2)locate(10);else if(i===0||Math.hypot(player.pos.x-172,player.pos.z+650)>82)locate(3);
  card.hidden=false;ring.hidden=true;
  label(acts[i][2],acts[i][3],'Skip film  ·  Enter');
 }
 function begin(shots=[],seconds=0){
  if(!game.started){selectedLanding=3;start(false,shots.length===3);toast('The crew is stranded. Scout a safe route to their boat.',3)}
  if(drone.on)toggleDrone();
  prev=options.dinosaurs;options.dinosaurs=true;nature.configure();
  document.body.classList.add('survey');$('briefing').hidden=true;
  pics.length=0;pics.push(...shots);spent=seconds;paused=false;last=0;$('folio').hidden=true;
  if(pics.length===3){index=2;finish()}else chapter(pics.length);
 }
 function resume(){
  wildlifeCinema.end();keys.clear();mode='frame';clock=hold=scan=0;requested=ready=false;lensButton.hidden=false;updateLens();
  ring.hidden=false;ring.classList.remove('locked');label(acts[index][2],'Find the animal in your view.','Photograph  ·  R');
 }
 function exit(){
  clearProof();sea.leave();wildlifeCinema.end();camera.fov=68;camera.updateProjectionMatrix();mode='off';keys.clear();paused=false;last=0;
  options.dinosaurs=prev;nature.configure();document.body.classList.remove('survey');
  $('folio').hidden=card.hidden=ring.hidden=true;
  $('briefing').hidden=false;showGame()
 }
 function press(){
   if(settingsOpen||paused)return;
  if(mode==='pilot'){sea.pressHelm();return}
   if(mode==='intro'){resume();return}
   if(mode==='saved'){clearProof();checkpoint();if(index===2)finish();else chapter(index+1);return}
   if(mode==='frame')requested=true;
 }
 function frame(dt){
  if(mode==='off'||mode==='done'||mode==='pilot'||paused||settingsOpen)return;
  clock+=dt;spent+=dt;
  const [kind,place,name,story,after,maxD]=acts[index];
  if(!options.dinosaurs){options.dinosaurs=true;nature.configure()}
  if(mode==='saved')return;
  if(mode==='intro'){
    if(clock<=dt+.00001&&mode==='intro'&&!wildlifeCinema.active)wildlifeCinema.start(kind);
    if(clock>5.6)resume();
    return;
  }
  if(wildlifeCinema.active)wildlifeCinema.end();
  const lens=2*Math.atan(Math.tan(34*Math.PI/180)/optics[glass])*180/Math.PI;
  if(Math.abs(camera.fov-lens)>.01){
    camera.fov+=(lens-camera.fov)*(1-Math.exp(-dt*5));camera.updateProjectionMatrix();
  }
  scan-=dt;
  if(scan>0&&!requested)return;
  const period=.04-scan;scan=.04;
  const a=kind===4?(leviathan.body.visible?leviathan.marine:null):nature.subjects().find(o=>o.type===kind);
  const eye=camera.position;
  const base=index===2?landings[10]:landings[3];
  if(a)aim.copy(a.head).lerp(a.position,[.38,.11,.58][index]);
  else aim.set(base[0],groundH(base[0],base[1])+1.7,base[1]);
  const d=eye.distanceTo(aim),dx=aim.x-eye.x,dz=aim.z-eye.z;
  // Score framing in the actual 16:9 print crop, including portrait screens.
  const cropX=Math.max(1,camera.aspect*9/16),cropY=Math.max(1,16/9/camera.aspect);
  const turn=angDiff(Math.atan2(-dx,-dz),player.yaw);
  camera.updateMatrixWorld();marker.copy(aim).project(camera);
  marker.x*=cropX;marker.y*=cropY;
  let cue='',clear=true;
  if(a&&d<maxD+1&&kind!==4)for(let j=1;j<14;j++){
    if(groundH(eye.x+dx*j/14,eye.z+dz*j/14)>eye.y+(aim.y-eye.y)*j/14){clear=false;break}
  }
  const compass=Math.abs(turn)>.085||Math.abs(marker.x)>.23?(Math.sin(turn)>0?'Turn left':'Turn right'):'Ahead';
  if(!a)cue=compass+' · Return to '+place+' · '+Math.round(d)+' m';
  else if(player.under||!clear)cue='Move to higher ground for a clear view';
  else if(d>maxD)cue=compass+' · Move '+Math.ceil(d-maxD+1)+' m closer';
  else if(index===1&&d<7)cue='Back away · Leave the hunter room';
  else if(index===2&&(a.position.y<waterHeight(a.position.x,a.position.z)+.16||a.head.y<waterHeight(a.head.x,a.head.z)+.38))cue=compass+' · Wait for the next surfacing';
  else if(marker.z>1||marker.z< -1||Math.abs(marker.x)>.23)cue=compass+' · '+Math.round(d)+' m';
  else if(Math.abs(marker.y)>.31)cue=marker.y>0?'Look up':'Look down';
  const behind=marker.z>1||marker.z< -1;
  finder.hidden=!behind&&Math.abs(marker.x)<.14&&Math.abs(marker.y)<.18;
  if(!finder.hidden){
    const angle=behind?(Math.sin(turn)>0?-Math.PI/2:Math.PI/2):Math.atan2(marker.x*16/9,marker.y);
    finder.style.transform='rotate('+angle+'rad)';
  }
  hold=cue?0:hold+period;
  ready=hold>(index===2?.048:.28);
  ring.classList.toggle('locked',ready);
  say(cue||(!ready?'Steady the frame…':'In focus · Take the photograph'));
  if(requested){requested=false;if(ready){
    range=Math.round(d);
    const fill=[4.8,2.7,2.1][index]*cropY/(2*d*Math.tan(camera.fov*Math.PI/360));
    stars=1+Number(fill>=.115&&fill<=.84)+Number(Math.hypot(marker.x,marker.y)<.155&&fill>.075);
    mode='expose';
  }}
 }
 function expose(){
  if(mode!=='expose')return;
  const photo=document.createElement('canvas');photo.width=1280;photo.height=720;
  const w=Math.min(canvas.width,canvas.height*16/9),h=w*9/16;
  photo.getContext('2d').drawImage(canvas,(canvas.width-w)*.5,(canvas.height-h)*.5,w,h,0,0,1280,720);photo.field={range,stars,zoom:optics[glass]};
  pics.push(photo);
  proof.replaceChildren(photo);proof.hidden=retake.hidden=false;lensButton.hidden=true;
  if(document.pointerLockElement)document.exitPointerLock();
  mode='saved';clock=0;keys.clear();ring.hidden=true;
  if(audio.on&&audio.ctx)audio.burst(2100,.055,.26,'highpass');
  label(acts[index][2]+'   ·   '+range+' m   '+ '★'.repeat(stars)+'☆'.repeat(3-stars),stars===3?acts[index][4]:'Try another angle or change the zoom for a tighter frame.','Keep photo  ·  Enter');
 }
 function finish(){
  wildlifeCinema.end();mode='done';paused=true;keys.clear();if(document.pointerLockElement)document.exitPointerLock();
  card.hidden=ring.hidden=true;$('prints').replaceChildren();
  const report=sheet=document.createElement('canvas');report.width=2040;report.height=740;
  const g=report.getContext('2d');g.fillStyle='#101e1b';g.fillRect(0,0,2040,740);
  g.fillStyle='#efc47c';g.font='22px sans-serif';g.fillText('PALM CAY     /     WILDLIFE SURVEY',40,64);
  g.fillStyle='#fff7dc';g.font='58px Georgia';g.fillText('The Crossing',38,137);
  pics.forEach((photo,i)=>{
    const fig=document.createElement('figure'),img=new Image(),cap=document.createElement('figcaption');
    img.src=photo.toDataURL('image/jpeg',.94);img.alt=acts[i][2];cap.textContent='0'+(i+1)+'   /   '+acts[i][2];
    const field=photo.field;
    if(field){
      const detail='★'.repeat(field.stars)+'☆'.repeat(3-field.stars)+'    '+field.range+' m    '+field.zoom+'×';
      g.fillStyle='#efc47c';g.font='22px sans-serif';g.fillText(detail,40+i*660,618);
      g.fillStyle='#fff7dc';cap.textContent+='   ·   '+detail;
    }
    fig.append(img,cap);$('prints').append(fig);
    g.drawImage(photo,40+i*660,178,640,360);g.font='27px Georgia';g.fillText('0'+(i+1)+'   /   '+acts[i][2],40+i*660,577);
  });
  const reportText='Both routes are active. The crew will wait offshore until the herd clears the pass.';
  g.font='25px sans-serif';g.fillText(reportText,40,672);
  $('saveSurvey').href=report.toDataURL('image/jpeg',.95);
  $('choices').hidden=false;$('returnWild').hidden=$('saveSurvey').hidden=true;
  $('bySea').onclick=()=>sea.begin(true);
  $('byLand').onclick=()=>{$('surveyRecap').textContent='The hunter has cut off the pass. The boat can still approach from the west or attempt a shorter run through the feeding grounds.'};
  $('byWait').onclick=()=>sea.begin(false);
  $('folio').querySelector('small').textContent='Palm Cay   /   Final transmission';
  $('surveyRecap').textContent='The survey crew is stranded. Choose a route, then pilot the launch to their dinghy. Watch for the red mark on your chart.';
  $('folio').hidden=false;
 }
 // One local checkpoint per browser. Rejected exposures never enter the save.
 const slot='palm-cay.crossing.v1', continueBtn=document.createElement('button');
 continueBtn.type='button';continueBtn.id='continueSurvey';continueBtn.hidden=true;
 continueBtn.style.cssText='width:min(400px,100%);margin:0 0 8px;padding:12px 16px;border:0;border-radius:12px;background:#f7d495;color:#142d27;cursor:pointer;text-align:left;font-weight:600';
 $('briefing').before(continueBtn);
 function readSlot(){
  try{
   const v=JSON.parse(localStorage.getItem(slot));
   if(v&&Number.isFinite(v.seconds)&&v.seconds>=0&&Array.isArray(v.photos)&&v.photos.length>0&&v.photos.length<=3&&
      v.photos.every(src=>typeof src==='string'&&src.startsWith('data:image/jpeg;base64,')))return v;
  }catch{}
  return null;
 }
 function showSlot(){
  const v=readSlot();
  continueBtn.hidden=!v;
  if(v)continueBtn.textContent=v.photos.length===3?'Resume boat rescue   →':'Continue survey   ·   '+v.photos.length+' of 3 photos kept   →';
 }
 function checkpoint(){
  try{
   const photos=pics.map(c=>c.toDataURL('image/jpeg',.94));
   localStorage.setItem(slot,JSON.stringify({seconds:spent,photos,fields:pics.map(c=>c.field)}));
  }catch{toast('Checkpoint unavailable. Keep this tab open to finish.',4)}
 }
 function clearSlot(){
  try{localStorage.removeItem(slot)}catch{}
  continueBtn.hidden=true;
 }
 continueBtn.onclick=async()=>{
  const save=readSlot();
  if(!save||$('briefing').disabled||game.started)return;
  continueBtn.disabled=true;
  let shots;
  try{
   shots=await Promise.all(save.photos.map(async (src,i)=>{
    const image=new Image();image.src=src;await image.decode();
    if(image.naturalWidth!==1280||image.naturalHeight!==720)throw Error();
    const c=document.createElement('canvas');c.width=1280;c.height=720;
    c.getContext('2d').drawImage(image,0,0);
    const f=save.fields?.[i];
    if(f&&[1,2,3].includes(f.stars)&&optics.includes(f.zoom)&&Number.isInteger(f.range)&&f.range>=0&&f.range<=96)c.field=f;
    return c;
   }));
  }catch{clearSlot();toast('Could not read the saved survey. Start a new crossing.',4);return}
  finally{continueBtn.disabled=false}
  if(!game.started)begin(shots,save.seconds);
 };
 showSlot();
 $('briefing').onclick=()=>begin();action.onclick=press;$('returnWild').onclick=$('leaveField').onclick=exit;
 $('surveyAgain').onclick=()=>{options.dinosaurs=prev;begin()};
 addEventListener('keydown',e=>{
  if(mode==='off'||settingsOpen||paused)return;
  if((e.code==='KeyZ'&&mode==='frame')||(e.code==='KeyT'&&mode==='saved')){
    e.stopImmediatePropagation();e.preventDefault();
    if(!e.repeat){if(e.code==='KeyZ')cycleLens();else reshoot()}
    return;
  }
  if(['KeyX','KeyF','KeyR','Enter','KeyB'].includes(e.code)){
    e.stopImmediatePropagation();e.preventDefault();
    if(!e.repeat){if(e.code==='KeyB')exit();else if(e.code==='KeyR'||e.code==='Enter')press()}
  }
 },true);
 canvas.addEventListener('pointerdown',e=>{if(mode==='frame'&&e.pointerType==='mouse'&&document.pointerLockElement===canvas&&e.button===0)press()},true);
 return {frame,expose,sea,get mode(){return mode},get index(){return index},get ready(){return ready},get aim(){return aim},get count(){return pics.length}};
})();

function showGame(automatic=false,reading=false){
  $('start').hidden=true; $('hud').hidden=false;
  if(IS_TOUCH){ $('touch').hidden=false; document.body.classList.add('touch'); }
  if(automatic){
    soundLabel();
    canvas.addEventListener('pointerdown',()=>{audio.init();fieldVoice.init();soundLabel()},{once:true});
    return;
  }
  audio.init(); fieldVoice.init(); soundLabel();
  canvas.focus(); if(!IS_TOUCH&&!reading) lockMouse();
}
function start(automatic=false,reading=false){
  if(begun){ paused=false;last=0;showGame();return; }
  begun=true; game.started=true;
  const [x,z,yaw,pitch]=landings[selectedLanding];
  player.pos.set(x,landingHeight(x,z),z);
  player.yaw=yaw; player.pitch=pitch; hurry=3;
  $('briefing').hidden=true;$('landings').hidden=true; $('openOptions').hidden=true;$('modeBar').hidden=true;
  if(expedition){run.begin();$('bHelp').textContent='Pause';showGame();return}
  showGame(automatic===true,reading); toast(automatic===true?(IS_TOUCH?'Drag to look around':'Click to look around'):'X  ·  Wildlife camera',3.5);
}
$('play').addEventListener('click',start);
$('bTime').addEventListener('click',()=>{ cycleTime(); canvas.focus(); });
$('bSound').addEventListener('click',()=>{ audio.init(); audio.toggle(); soundLabel(); canvas.focus(); });
function fieldTools(open){
  $('tuning').hidden=!open;$('tune').setAttribute('aria-expanded',String(open));
  if(open)$('journal').hidden=true
}
$('tune').onclick=()=>fieldTools($('tuning').hidden);
$('bBook').addEventListener('click',()=>fieldTools(false));
canvas.addEventListener('pointerdown',()=>fieldTools(false));
$('bHelp').addEventListener('click',()=>{
  meter.close();$('journal').hidden=true;paused=true;$('bindings').open=true;fieldTools(false); keys.clear(); if(document.pointerLockElement) document.exitPointerLock();
  if(expedition)$('intro').textContent='E gathers and feeds the fire. After building, craft at camp with 1 for extra spear reach or 2 for a slower burn. Coral fruit gives bait. Aim away and press 3 to distract hunters for 12 seconds. Drink at blue springs. At dawn press E by the lit fire.';
  $('start').hidden=false; $('hud').hidden=true; $('touch').hidden=true; $('play').textContent='Keep playing';
});
addEventListener('resize',()=>resize());
canvas.addEventListener('webglcontextlost',e=>{ e.preventDefault(); toast('Graphics reset. Reload the page to continue.',999); });

applyTime(timeIndex);
wxSnap(TEST && TEST.weather!==undefined ? TEST.weather : weather.target); showWeather();
$('bTime').textContent=TIMES[timeIndex].name;
applyQuality();

// Prepare the beach props and the surfacing marine animal before the first flight.
function primeShore(){
  if(options.fast||!options.daylight)return;
  const start=performance.now(),prev=renderer.getRenderTarget(),preview=new THREE.Scene();
  preview.fog=scene.fog;preview.environment=scene.environment;
  const seen=new Set();
  scene.traverseVisible(m=>{if(m.isLight)preview.children.push(m)});
  const include=m=>{
    if(!m.isMesh||!m.material.isMeshStandardMaterial||seen.has(m.material))return;
    seen.add(m.material);preview.children.push(m);
  };
  scene.traverse(m=>{
    if(m.isInstancedMesh&&!m.geometry.attributes.aLod&&!m.geometry.attributes.aUnderLevel)include(m);
  });
  if(options.dinosaurs)leviathan.body.traverse(include);
  try{
    renderer.setRenderTarget(RT.scene);renderer.compile(preview,camera);
  }finally{preview.children.length=0;renderer.setRenderTarget(prev)}
  if(TEST)window.primeTime=[performance.now()-start,seen.size,renderer.info.programs.length];
}
function ready(){
primeShore();
if(TEST){
  window.__palm={run,nature,player,
    buffer:()=>[viewW,viewH,renderer.domElement.width,renderer.domElement.height],
    benchmarkMode(native,scale=1){options.native=native;renderScale=scale;resize()},
    step(n,dt){ for(let i=0;i<n;i++){ step(dt||1/30); if(game.started) updateHUD(dt||1/30); } },
    render(){render();crossing.expose()},
    start(){ if(expedition){start();return} game.started=true; $('start').hidden=true; $('hud').hidden=false; soundLabel(); if(TEST.touch){ $('touch').hidden=false; document.body.classList.add('touch'); } },
    set(o){ if(o.pos){ player.pos.set(o.pos[0], o.pos[1]===null?groundH(o.pos[0],o.pos[2]):o.pos[1], o.pos[2]); } if(o.yaw!==undefined) player.yaw=o.yaw; if(o.pitch!==undefined) player.pitch=o.pitch;
      if(o.jet){ Object.assign(jet,o.jet); jet.prevStern=null; } if(o.mode==='ski'){ player.mode='ski'; rider.visible=true; } if(o.mode==='foot'){ player.mode='foot'; rider.visible=false; }
      if(o.wx!==undefined){ wxSnap(o.wx); showWeather(); }
      if(o.grass!==undefined) setAmount('grass',o.grass); if(o.trees!==undefined) forest.setDensity(o.trees); if(o.wide!==undefined) mapWide=o.wide;
      if(o.drone){ if(!drone.on) toggleDrone(); drone.p.set(o.drone[0],o.drone[1],o.drone[2]); player.yaw=o.drone[3]; player.pitch=o.drone[4]; }
      else if(o.pos||o.jet){ if(drone.on){ drone.on=false; $('bFly').textContent='Drone view'; } }
      hurry=3; if(o.time!==undefined){ applyTime(o.time); $('bTime').textContent=TIMES[o.time].name; } if(o.keys){ keys.clear(); o.keys.forEach(k=>keys.add(k)); } },
    info:()=>({start:START, pier:PIER, hut:HUT, cam:camera.position.toArray(), calls:renderer.info.render.calls, programs:renderer.info.programs.length, mode:player.mode, found:game.found, swimming:player.swimming, under:player.under})
  };
  renderer.info.autoReset=false;
  window.__palm.stats=()=>{ renderer.info.reset(); render(); return {triangles:renderer.info.render.triangles, calls:renderer.info.render.calls}; };
  window.__palm.stands=()=>forest.near.map(levels=>{
    const m=levels[0][0];return Array.from({length:m.count},(_,i)=>Array.from(m.instanceMatrix.array.slice(i*16+12,i*16+15)))
  });
  window.__palm.trees=()=>({tris:SPEC.map(s=>s.tris), drawn:forest.near.map(l=>l.map(p=>p[0].count))});
  step(1/30);
}else{
  step(1/30); render();
  requestAnimationFrame(loop);
}
$('play').textContent=expedition?'Begin survival':'Explore island'; $('play').disabled=false;$('briefing').disabled=false;
if(streamEntry!==undefined&&!TEST&&!expedition)start(true);
}
for(const kind of ['grass']){ const v=parseFloat(store.get(kind)); setAmount(kind, TEST&&TEST[kind]!==undefined ? TEST[kind] : (Number.isFinite(v)?v:.75)); }
forest.setDensity(TEST&&TEST.trees!==undefined ? TEST.trees : .7);
/* the impostor cards are photographs of the trees, so wait for the leaf textures */
Promise.all([nature.ready,...assetReady,preparePlants(),refreshSurfaces()]).then(()=>{ if(groundSource)gpuTextures.dispose(); bakeImpostors(); ready(); }).catch(e=>fatal('Could not build the island: '+e.message));
