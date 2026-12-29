'use strict';
/* ---------- sky, sun and time of day ---------- */
const TIMES = [
  {name:'Afternoon', sun:[0.64,0.55,0.49], sunCol:[1.0,0.898,0.754], sunI:3.42,
   zenith:[0.035,0.17,0.48], horizon:[0.42,0.66,0.86], glow:[0.75,0.68,0.5],
   cloudLit:[1.18,1.13,1.06], cloudDark:[0.34,0.46,0.66], exposure:0.93, env:0.72, fog:[0.46,0.60,0.62], night:0},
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
        fftMat.uniforms.uA.value=src.texture[0]; fftMat.uniforms.uB.value=src.texture[1];
        fftMat.uniforms.uSub.value=1<<s; fftMat.uniforms.uVert.value=v;
        runPass(fftMat,dst); const t=src; src=dst; dst=t;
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
  float k=min(.45, pow(uRes/uSize*1.55/60.,2.));
  float h=(2.*c.r-c.g+k*(sum-4.*c.r))*.983;
  for(int i=0;i<8;i++){ vec4 s=uStamp[i]; if(s.w==0.) continue; float d=distance(w,s.xy)/s.z; h-=s.w*exp(-d*d*2.2); }
  h*=smoothstep(0.,.04,min(min(uv.x,uv.y),1.-max(uv.x,uv.y)));
  vec2 huv=(w-uHOrigin+.5)/${HN.toFixed(1)};
  if(texture(uHeightTex,huv).r>.16) h*=.7;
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
  return textureLod(uHeightTex,uv,0.).rg;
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
const waterUniforms = {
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
  attribute float spacing; uniform vec2 uCenter;
  varying vec3 vWorld; varying vec2 vP; varying vec4 vInfo; varying vec2 vShore;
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
    float current=1.-smoothstep(11.,27.,abs(p.x-420.));
    current*=smoothstep(-812.,-796.,p.y)*(1.-smoothstep(-696.,-672.,p.y));
    float lvl=swashLevel(p);
    disp.y = mix(disp.y + breaker, lvl + disp.y*.22, near);
    if(current>.001)disp.y=mix(disp.y,.045+.057*sin(p.y*2.84-uTime*4.3+p.x*.7)+.033*sin(p.x*2.22+p.y*1.2-uTime*2.3),current);
    vec2 ru=ripUV(p);
    if(spacing<.6) disp.y+=textureLod(uRipple,ru,0.).r*ripFade(ru)*.6;
    vShore=vec2(terrainInfo(p+vec2(1.5,0.)).y-terrainInfo(p-vec2(1.5,0.)).y, terrainInfo(p+vec2(0.,1.5)).y-terrainInfo(p-vec2(0.,1.5)).y);
    vShore/=max(length(vShore),1e-3);
    vInfo=vec4(depth, d, breaker, swShape(swCycle(p,0.)));
    disp.xz+=vShore*(breaker*(.58+.24*sin(c*6.283)));
    vec3 world=vec3(p.x+disp.x, disp.y, p.y+disp.z);
    vWorld=world; vP=p;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`,
  fragmentShader: SHORE_GLSL + SURFACE_GLSL + CAUSTIC_GLSL + `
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
  varying vec3 vWorld; varying vec2 vP; varying vec4 vInfo; varying vec2 vShore;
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
    }

    /* churned water behind the jet ski and waders */
    float wk=0.;
    vec2 wuv=(vP-uWakeCenter)/${WAKE_SIZE.toFixed(1)}+.5;
    vec4 churn=texture(uNoise, vP*.19+vec2(uTime*.02,-uTime*.015));
    if(wuv.x>0.&&wuv.y>0.&&wuv.x<1.&&wuv.y<1.) wk=textureLod(uWake,wuv+(churn.ba-.5)*.0085,0.).r;
    if(wk>.01) slope+=(texture(uNoise,vP*.83+vec2(uTime*.11,uTime*.07)).ba-.5)*wk*.55;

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
    float river=(1.-smoothstep(11.,27.,abs(vP.x-420.)))*smoothstep(-812.,-796.,vP.y)*(1.-smoothstep(-696.,-672.,vP.y));
    vec2 advection=vec2(0.);
    if(river>.001){
       vec2 flow=vec2(.39*sin(vP.y*.39+vP.x*.08),1.);
       advection=flow*uTime*1.45;
       vec2 rr=vP-advection;
       vec2 rolling=texture(uNoise,rr*vec2(.22,.104)+churn.xy*.036).rg-.5;
       slope=mix(slope,rolling*.26+vec2(.05,.144)*cos(vP.y*2.84-uTime*4.3+vP.x*.7)+vec2(.067,.037)*cos(vP.x*2.22+vP.y*1.2-uTime*2.3),river);
    }else if(vInfo.z>.002){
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
    vec2 off=N.xz*.052*clamp(thick0*.7,0.,1.)/(1.+surfZ*.025);
    vec2 ruv=uv+off;
    float zr=sceneZ(ruv);
    if(zr<surfZ){ ruv=uv; zr=zBase; }
    vec3 refr=textureLod(uSceneColor,ruv,0.).rgb;
    vec3 floorP=cameraPosition+(vWorld-cameraPosition)*(zr/surfZ);
    float path=length(floorP-vWorld);
    float vert=max(vWorld.y-floorP.y,0.);
    vec3 basePt=cameraPosition+(vWorld-cameraPosition)*(zBase/surfZ);
    float thinV=max(vWorld.y-basePt.y,0.);
    vec3 T=exp(-vec3(.46,.075,.056)*(path*.55+vert*.75));
    vec3 shallow=mix(vec3(.006,.31,.27), vec3(.030,.17,.15), uGloom), deepC=mix(vec3(.001,.030,.086), vec3(.006,.024,.032), uGloom);
    vec3 scat=mix(shallow,deepC,smoothstep(1.4,12.,vert));
    scat*=lightAmt*.46+skyAmb*.34;
    vec3 body=refr*T + scat*(1.-T);

    /* light pushing through the wave crests */
    float crestH=clamp(vWorld.y*1.5+.15,0.,1.);
    float sss=pow(max(dot(-V,normalize(vec3(L.x,0.,L.z))),0.),3.)*crestH + crestH*.12;
    body+=vec3(.01,.24,.20)*sss*lightAmt*.34*smoothstep(1.,6.,vert);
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
    vec3 Ng=normalize(N+vec3(-(g1.x+g2.x),0.,-(g1.y+g2.y))*.55);
    float glint=pow(max(dot(Ng,H),0.),1100.)*smoothstep(.86,.985,nh);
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
    float cov=join(join(breakers, sheet), join(caps, join(wakeCov, arm*.42)));
    /* wind rows of spume torn off the crests in a gale */
    if(uFoamBias>.08){
      float streak=smoothstep(.56,.80,texture(uNoise,vec2(dot(vP,vec2(.8,.6))*.011, dot(vP,vec2(-.6,.8))*.085)+vec2(uTime*.012,0.)).b);
      cov=join(cov, streak*smoothstep(.08,.25,uFoamBias)*.4*smoothstep(1.,4.,vInfo.x));
    }

    vec2 fp=vP - vShore*(swShape(c0)*1.5+.52*sin(6.283*c))*smoothstep(-14.,-1.,dC) + N.xz*.36;
    fp-=river*advection;fp+=.16*churn.rg;
    if(river>.01){
      float eddy=texture(uNoise,fp*vec2(.15,.043)).b;
      cov=join(cov,river*smoothstep(.46,.88,eddy)*(.84-.53*smoothstep(-797.,-773.,vP.y)));
    }
    float l1=texture(uFoam,fp*.17+vec2(uTime*.006,uTime*.004)).r;
    float l2=texture(uFoam,fp.yx*.37-vec2(uTime*.009,uTime*.007)).b;
    float lace=l1*.62+l2*.38;
    float residue=smoothstep(.2,.52,c)*(1.-smoothstep(.52,.97,c))*win;
    cov=join(cov,residue*.47*smoothstep(.24,.68,l2));
    float th=1.-cov;
    float foam=smoothstep(th-.05, th+.26, lace)*smoothstep(.02,.16,cov);
    foam*=.66+.46*texture(uFoam,fp*.9).g;
    foam=max(foam, bead*smoothstep(.12,.55,texture(uFoam,fp*.55).b+bead*.2)*.92);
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
  const depth=-groundH(x,z), a=smooth(0.4,5.5,depth), d=coastD(x,z);
  const open=ocean.height(x,z,U.uTime.value)*a;
  const river=(1-smooth(11,27,Math.abs(x-420)))*smooth(-812,-796,z)*(1-smooth(-696,-672,z)),t=U.uTime.value;
  return lerp(lerp(open,.07,smooth(-7,-1,d)),.045+.057*Math.sin(z*2.84-t*4.3+x*.7)+.033*Math.sin(x*2.22+z*1.2-t*2.3),river);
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
  Object.assign(sh.uniforms,rootField.uniforms, surfaces,visual,{uLitter:{value:litterTex}, uRainW:U.uRain, uWetW:U.uWet, uSurge:U.uSurge, uHeightTex:U.uHeightTex, uHOrigin:U.uHOrigin, uNoise:U.uNoise, uTime:U.uTime, uSandTex:{value:sandTex}, uGrain:{value:grainTex}, uFoam:{value:foamTex},
    uSunDir:U.uSunDir, uSunCol:U.uSunCol, uNight:U.uNight, uCaustic:U.uCaustic, uSkyCube:U.uSkyCube}, terrainU);
  sh.vertexShader = 'attribute vec3 aInfo; uniform vec2 uCan; uniform float uCanAmt; varying vec3 vInfo; varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n vInfo=aInfo; transformed.y+=aInfo.z*uCanAmt*smoothstep(uCan.x,uCan.y,distance(cameraPosition.xz,position.xz));').replace('#include <project_vertex>',
    '#include <project_vertex>\n vWP=(modelMatrix*vec4(transformed,1.)).xyz; vWN=normalize(mat3(modelMatrix)*objectNormal);');
  sh.fragmentShader = scanShader+`varying vec3 vWP; varying vec3 vWN; varying vec3 vInfo; uniform vec2 uCan; uniform float uCanAmt;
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

      float inl=smoothstep(1.85,2.75, h+(n2.b-.5)*1.7+(n3.b-.5)*.8);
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
      float headland=step(1150.,xz.x)*step(xz.x,1850.)*step(855.,xz.y)*step(xz.y,1460.)*(1.-smoothstep(2.,6.,h));
      rocky=max(rocky,headland);
      alb=mix(alb,rock*mix(1.,.45,headland),rocky*smoothstep(-2.,.4,h));
      vec2 microSlope=vec2(0.);vec3 wallSlope=vec3(0.);
      float headWall=step(1150.,xz.x)*step(xz.x,1850.)*step(855.,xz.y)*step(xz.y,1460.)*rocky;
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
          fault.xz+=.44*sin(vWP.zx*.24+vWP.y*.13);
          triplanarStone(fault*(1.-.67*headWall),normalize(vWN),n2.b,stoneColor,wallSlope);
          stoneColor*=mix(1.,.81+.29*n2.b+.08*sin(fault.y*2.2+n2.b),rocky);
          material=mix(material,stoneColor,rocky);
          wallSlope*=scanWeight*rocky*(1.+headWall*.62);microSlope*=1.-rocky;
        }
        alb=mix(alb,material,scanWeight*mix(.68,.84,inl)*(1.-deepF));
      }

      float valley=(1.-smoothstep(20.,48.,abs(xz.x-420.)))*smoothstep(-830.,-802.,xz.y)*(1.-smoothstep(-727.,-704.,xz.y));
      alb*=mix(vec3(1.),vec3(.33,.37,.28),valley*(1.-rocky)*(1.-inl));
      float dune=grassLush(xz,vInfo.x,max(0.,vInfo.y));
      float living=smoothstep(.12,.62,dune)*(1.-rocky)*inl*(1.-smoothstep(.10,.53,vInfo.y));
      vec3 grassBed=mix(vec3(.025,.060,.016),vec3(.072,.105,.028),smoothstep(.23,.73,n2.a*.44+n1.g*.56));
      grassBed=mix(grassBed*(.73+.48*n2.b),fieldCover,smoothstep(12.,64.,viewD));
      alb=mix(alb,grassBed,living*(.44+.49*smoothstep(6.,46.,viewD)));
      float packedEarth=(1.-inl)*smoothstep(1.4,2.,h)*smoothstep(.005,.37,dune+(n3.g-.5)*.12);
      alb=mix(alb,alb*vec3(.38,.44,.22),packedEarth*.88);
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
      float under=1.-smoothstep(lvl-.012,lvl+.012,h);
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
        float fracture=clamp(.18+.79*rk.r+.36*(rf.g-.5),0.,1.);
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
        reflectedLight.directDiffuse*=(1.-occ*.5)*(1.-sunSh*.72)*dapple;
        reflectedLight.directSpecular*=(1.-sunSh)*dapple*(1.-inl+.68*puddle*inl);
        /* soil and grass have no sheen: without this the ground turns white looking toward the sun */
        reflectedLight.indirectSpecular*=1.-inl;
                reflectedLight.indirectDiffuse*=(1.-occ*.71)*mix(vec3(1.),vec3(.50,.63,.55),cover);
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
      const x=n.x+(i-1)*st, z=n.z+(j-1)*st, d=coastDistRaw(x,z), h=heightRaw(x,z,d,lastIsle);
      D[j*M+i]=d; H[j*M+i]=h; if(h<lo) lo=h; if(h>hi) hi=h;
    }
    const T=V+4*(N+1), pos=new Float32Array(T*3), nrm=new Float32Array(T*3), info=new Float32Array(T*3);
    for(let j=0;j<=N;j++) for(let i=0;i<=N;i++){
      const k=(j+1)*M+i+1, v=(j*(N+1)+i)*3, x=n.x+i*st, z=n.z+j*st, d=D[k], h=H[k];
      pos[v]=x; pos[v+1]=h; pos[v+2]=z;
      const nx=H[k-1]-H[k+1], ny=2*st, nz=H[k-M]-H[k+M], l=Math.hypot(nx,ny,nz);
      nrm[v]=nx/l; nrm[v+1]=ny/l; nrm[v+2]=nz/l;
      const f=forestAt(x,z,d);
      const yd=d>0?yardAt(x,z):0;
      info[v]=clamp(d,-300,300); info[v+1]=yd>.02?-yd:f; info[v+2]=h>1.8 ? f*(6.5+3.5*hash3(Math.round(x),Math.round(z),7)) : 0;
    }
    const drop=st*1.2+.8;
    edges.forEach((at,e)=>{ for(let i=0;i<=N;i++){ const a=at(i)*3, b=(V+e*(N+1)+i)*3;
      for(let c=0;c<3;c++){ pos[b+c]=pos[a+c]; nrm[b+c]=nrm[a+c]; info[b+c]=info[a+c]; } pos[b+1]-=drop; info[b+2]=Math.max(0,info[b+2]-drop); } });
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(pos,3)); g.setAttribute('normal',new THREE.BufferAttribute(nrm,3));
    g.setAttribute('aInfo',new THREE.BufferAttribute(info,3)); g.setIndex(new THREE.BufferAttribute(IDX.slice(),1));
    g.boundingSphere=new THREE.Sphere(V3(n.x+n.s/2,(lo+hi)/2,n.z+n.s/2), n.s*.72+(hi-lo)/2+12);
    const m=new THREE.Mesh(g,terrainMat); m.renderOrder=6+Math.log2(n.s);m.receiveShadow=true; m.castShadow=n.s<=64; m.visible=false; group.add(m); n.mesh=m;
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
      diffuseColor.rgb*=mix(vec3(1.),vec3(.52,.69,.42),foot*.82);
      `)
    }
    if(o.bark) sh.fragmentShader=NOISE_GLSL+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 bw=cameraPosition-vViewPosition*mat3(viewMatrix);
      vec3 bn=normalize(vNormal*mat3(viewMatrix));
      float fissure=mix(vnoise(bw.xy*vec2(24.,1.9)),vnoise(bw.zy*vec2(24.,1.9)),abs(bn.x));
      float patches=vfbm(bw.xz*2.6+bw.y*vec2(.46,.21));
      float mossPatch=smoothstep(.51,.75,patches+.09*bn.y+.12*bn.z);
      diffuseColor.rgb*=mix(.48,1.3,smoothstep(.21,.73,fissure));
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
  sh.uniforms.uNoise=U.uNoise;
  sh.vertexShader='varying vec3 vRP; varying vec3 vRN;\n'+sh.vertexShader.replace('#include <project_vertex>',
    `#include <project_vertex>
     vec4 rp=vec4(transformed,1.); vec3 rn=objectNormal;
     #ifdef USE_INSTANCING
       rp=instanceMatrix*rp; rn=mat3(instanceMatrix)*rn;
     #endif
     vRP=(modelMatrix*rp).xyz; vRN=normalize(mat3(modelMatrix)*rn);`);
  sh.fragmentShader=scanShader+'uniform sampler2D uNoise; varying vec3 vRP; varying vec3 vRN;\n'+sh.fragmentShader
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
      float wetR=1.-smoothstep(.15,.6,vRP.y+(tf.b-.5)*.3);
      diffuseColor.rgb*=1.-.55*wetR*step(-.4,vRP.y);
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
    const y=groundH(x,z)+s*.12;
    (s<.6?small:items)[r()*3|0].push({matrix:M4(V3(x,y,z), new THREE.Euler((r()-.5)*.4,r()*TAU,(r()-.5)*.4), s)});
    if(solid&&s>.7) colliders.push({x,z,r:s*.8, top:y+s*.6});
    if(s>.22) aoSpots.push({x,z,r:s*1.4,a:Math.min(.92,.5+s*.3),core:.5});
  };
  const cluster=(a,d,n,spread,big)=>{
    const rad=coastRadius(a)-d, cx=Math.cos(a)*rad, cz=Math.sin(a)*rad;
    for(let i=0;i<n;i++){ const x=cx+(r()-.5)*spread, z=cz+(r()-.5)*spread; const s=i<3?big*(.7+r()*.6):.2+r()*.8; if(clear(x,z,s)) add(x,z,s,true); }
  };
  cluster(.95,0,30,18,3.2); cluster(2.55,-1,26,15,2.6); cluster(-.3,-2,34,20,3.6); cluster(-1.9,0,28,17,2.8);
  cluster(-2.8,1,16,12,2.0); cluster(1.22,-6,9,9,1.8); cluster(.15,-18,8,7,2.4);
  add(ISLET.x+9,ISLET.z-3,2.4,true); add(ISLET.x+7,ISLET.z-6,1.2,true); add(ISLET.x-8,ISLET.z+6,1.6,true);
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
    pts.forEach((p,k)=>{ if(k) len+=p.distanceTo(pts[k-1]);
      const d=pts[Math.min(k+1,pts.length-1)].clone().sub(pts[Math.max(k-1,0)]).normalize();
      side.sub(d.clone().multiplyScalar(side.dot(d))).normalize(); const up=d.clone().cross(side); const row=[];
      for(let s=0;s<=sides;s++){ const a=s/sides*TAU, o=side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up,Math.sin(a));
        let rr=radius(k/(pts.length-1)); if(flare) rr*=flare(a,p);
        if(flare)rr*=1+.047*Math.sin(3*a+p.y*.94)+.023*Math.cos(7*a-p.y*.57);
        const q=p.clone().addScaledVector(o,rr); row.push(G.v(q,o,s/sides*uRep,len*(wind.preserve?.28:uRep>1?.76:.53),colour(q,o),wind(q),0)); }
      rows.push(row); });
    for(let k=0;k<rows.length-1;k++) for(let s=0;s<sides;s++) G.quad(rows[k][s],rows[k][s+1],rows[k+1][s+1],rows[k+1][s]);
  }
  const moss=(seed,tone)=>(q)=>{ const m=clamp((noise(q.x*1.7+seed,q.y*.8,q.z*1.7)-.48)*2.6+(1.8-q.y)*.29,0,1)*Math.max(0,1-q.y/9), ao=(.45+.55*Math.min(1,q.y/2.2))*(tone||1);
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
    tube(wood,pts,u=>1.16*o.rad*Math.pow(1-Math.pow(u,1.35),.85)+.025,[28,18,12,8][far],5-far,moss(seed),wind,
      (a,p)=>{ const b=Math.exp(-Math.max(0,p.y)*1.1); return 1+b*(.51+1.12*Math.pow(Math.max(0,Math.sin(a*5+seed+Math.sin(a*2))),3))+(noise(a*5,p.y*2.3,seed)-.5)*.16; });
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
      const path=far>=2&&pts.length>3?[pts[0],pts[2],pts[pts.length-1]]:pts;
      tube(wood,path,t=>rad*(1-.91*t)**.8,[ [8,6,5,4],[5,4,3,3],[3,3,3,3] ][tier][far],1,moss(o.seed,.88),wind);
    }
    const n=[19,14,10,7][far];
    tube(wood,Array.from({length:n+1},(_,k)=>stem(k/n)),t=>S*(.49*(1-t)**.77+.047),[16,12,9,7][far],o.gold?2:3,moss(o.seed),wind,
     (a,p)=>1+.075*Math.sin(5*a+p.y*.6)+Math.exp(-Math.max(0,p.y)*1.15)*(.35+1.27*Math.max(0,Math.cos(5*a+.5*Math.sin(2*a)))**3));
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
    tube(wood,pts,u=>.2*(1-u*.3)+.05*Math.exp(-u*9),11-2*far,1,q=>{ const k=.5+.55*noise(q.x*9,q.y*7,q.z*9); return col(k*.9,k*.72,k*.55); },wind,(a,p)=>1+.16*Math.sin(p.y*17+a*3));
    crown(leaf,at(1),{n:19,L:2.87,wid:.29,lift:[-.05,1.15],droop:.62},r,wind,far,wood);
    /* a skirt of dead brown fronds */
    for(let i=0;i<8;i++){ const a=i*2.1+r(); card(leaf,at(.96),V3(Math.cos(a)*.45,-1,Math.sin(a)*.45),1.4+r(),.5,{c:col(1.25,.78,.45),droop:.05,wind,flut:.1,ny:2}); }
    return [wood,leaf];
  }
  function cycad(o,far){
    const H=o.H, r=rng(o.seed), wood=new Geo(), leaf=new Geo(), wind=windOf(H*1.6);
    const pts=[]; for(let k=0;k<=(9-2*far);k++) pts.push(V3(0,H*k/(9-2*far)-.15,0));
    tube(wood,pts,u=>.34*(1-u*u*.35),[14,11,8,6][far],3,q=>{ const k=.55+.5*noise(q.x*8,q.y*9,q.z*8); return col(k*.95,k*.8,k*.6); },wind,(a,p)=>1+.2*Math.abs(Math.sin(a*7+p.y*13)*Math.sin(p.y*19)));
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
const palmBarkMat = foliage('tree',{map:palmSurface,normalMap:palmRelief,normalScale:new THREE.Vector2(1.05,1.05),roughness:.86,color:new THREE.Color(.71,.715,.676)});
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
      const q=new THREE.Quaternion().setFromUnitVectors(UP,tan), saw=detail?((H*t/.2)%1):.5;
      const bulb=Math.exp(-Math.pow((t-.955)/.035,2));
      const rad=(o.r-o.r*.38*t+o.r*.8*Math.exp(-t*H*1.6))*(1+(1-saw)*.13)+bulb*.1, ring=[];
      for(let k=0;k<=sides;k++){
        const a=k/sides*TAU, n=V3(Math.cos(a),0,Math.sin(a)).applyQuaternion(q);
        if(young){
          // Slanted leaf scars and a swollen fibrous foot. Scars follow the trunk as it bends.
          const u=k/sides,h=t*H,scar=.5+.5*Math.cos(TAU*h*4+.86*Math.sin(a+.97*h)+.26*Math.cos(3*a-h));
          const foot=Math.exp(-h*2.8),crown=smooth(.77,.92,t);
          const width=o.r*(1-.39*t+.54*foot)*(1+.062*Math.sin(6*a+.62*h)*foot+.023*Math.cos(3*a+h)+.065*scar)+.082*bulb;
          const tint=new THREE.Color(1.53,1.47,1.32).multiplyScalar((.88+.33*scar)*(.68+.33*smooth(.02,.26,t)));
          tint.lerp(new THREE.Color(.33,.325,.132),.53*crown);
          const uvHeight=h*.67+.031*Math.sin(2*a+h*.46)+.009*Math.cos(5*a+h);
          const point=p.clone().addScaledVector(n,width);point.y+=.022*Math.sin(a+h*2.)+.009*Math.sin(3*a+h);
          ring.push(G.v(point,n,u,uvHeight,tint,wind(p),0));continue;
        }
        const col=lin(0xf5f0e8).multiplyScalar((.83+.17*saw)*(.53+.47*smooth(.01,.18,t))); if(t>.9) col.lerp(lin(0x8d7b32),Math.min(1,(t-.9)*14));
        ring.push(G.v(p.clone().addScaledVector(n,rad), n, k/sides, H*t*.42, col, wind(p), 0));
      }
      if(prev) for(let k=0;k<sides;k++) G.quad(prev[k],ring[k],ring[k+1],prev[k+1]);
      prev=ring;
    }
    if(H<5&&detail&&level<2){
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
const studyBark = foliage('tree',{map:barkPhoto[0], normalMap:studyRelief, normalScale:new THREE.Vector2(2,2), roughness:1, color:new THREE.Color(.69,.54,.43)},{matte:1,bark:true});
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
const paleWood=stemScan(BARK_PBR.bark_bluegum,[.61,.56,.48],.84);
const fiberWood=stemScan(BARK_PBR.palm_bark,[.71,.63,.53],1.06);
const NSP = SPEC.length;
SPEC.forEach((s,i)=>{
  if(s.palm){
    const g=palmGeo(s.palm,3+i*11);
    s.hi=g.hi; s.mid=palmGeo(s.palm,3+i*11,1).hi; s.far=palmGeo(s.palm,3+i*11,2).hi; s.lo=g.lo;
    if(i===1||i===2)for(const level of [s.hi,s.mid,s.far,s.lo])level[0].mat=fiberWood;
  }
  else{
    const lm={oldTree:'leaf', conifer:'needle', treeFern:'fern', cycad:'cycad'}[s.make];
    [s.hi,s.mid,s.far,s.lo]=[0,1,2,3].map(far=>{ const [wood,leaf,near]=JUNGLE[s.make](s,far);
      if(far<2 && (s.make==='oldTree'||s.make==='conifer')){
        for(let k=0;k<7;k++){
          const a=2.4*k+i,r=.9+.66*Math.sin(4*a);
          if(s.make==='conifer')limb(wood,V3(0,1.08,0),V3(Math.cos(a)*r,-.23,Math.sin(a)*r),.21,.064,6,new THREE.Color(.87,.87,.77),0);
          else{
            const t=s.H/13,l=t*(1.35+.55*r),c=new THREE.Color(.72,.76,.62);
            const elbow=V3(Math.cos(a)*l*.53,.16*t,Math.sin(a)*l*.53);
            limb(wood,V3(0,(1.03+r*.41)*t,0),elbow,.29*t,.145*t,5,c,0);
            limb(wood,elbow,V3(Math.cos(a+.12)*l,-.25,Math.sin(a+.12)*l),.154*t,.051*t,4,c,0)
          }
        }
        // Leave the fluted bark and roots visible without repetitive coils.
      }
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
      if(Math.hypot(x-2080,z+1350)<258&&Math.hypot(x-2080,z+1350)<155+100*fbm(x*.016,z*.016,3)){if(u>.10+.19*fbm(x*.026,z*.026,2) || Math.hypot(x-2080,z+1350)<6)continue;sp=w<.72?4:7;}
      else if(Math.hypot(x-172,z+650)<36)continue;
      else if(d<20){ if(u>.2) continue; sp=w<.34?0:(w<.62?1:(w<.82?2:(w<.94?6:5))); }
      else{
        const f=forestAt(x,z,d); if(u>.012+.40*f) continue;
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
  let lastAspect=0;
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
  const SPAN=1080, PX=1536, cv=document.createElement('canvas'); cv.width=cv.height=PX;
  const g2=cv.getContext('2d'), dot_=document.createElement('canvas'); dot_.width=dot_.height=64;
  { const d=dot_.getContext('2d'), gr=d.createRadialGradient(32,32,0,32,32,32);
    gr.addColorStop(0,'rgba(255,255,255,.86)'); gr.addColorStop(.6,'rgba(255,255,255,.72)'); gr.addColorStop(1,'rgba(255,255,255,0)');
    d.fillStyle=gr; d.fillRect(0,0,64,64); }
  const shadeTex=new THREE.CanvasTexture(cv); shadeTex.flipY=false; shadeTex.anisotropy=4; U.uFarSun.value=shadeTex;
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
    g2.setTransform(1,0,0,1,0,0); g2.fillStyle='#000'; g2.fillRect(0,0,PX,PX);
    const h=Math.hypot(L.x,L.z)||1e-4, dx=-L.x/h, dz=-L.z/h, run=Math.min(2.6, h/Math.max(L.y,.05));
    for(const t of tiles.values()){
      if(!t.mesh || Math.abs(t.x-sx)>SPAN/2+TS || Math.abs(t.z-sz)>SPAN/2+TS) continue;
      const P=t.mesh.geometry.attributes.iPos.array, S=t.mesh.geometry.attributes.iSp.array, n=upTo(t.ranks,density);
      for(let m=0;m<n;m++){
        const sp=SPEC[Math.floor(S[m])], size=P[m*4+3], R=sp.R*size, shift=sp.cy*size*run;
        const a=(R+shift*.5)*k, b=R*.95*k;
        const px=(P[m*4]+dx*shift*.55-x0)*k, pz=(P[m*4+2]+dz*shift*.55-z0)*k;
        if(px<-a||pz<-a||px>PX+a||pz>PX+a) continue;
        g2.setTransform(dx*a, dz*a, -dz*b, dx*b, px, pz); g2.drawImage(dot_,-1,-1,2,2);
      }
    }
    U.uFarRect.value.set(x0,z0,1/SPAN); shadeTex.needsUpdate=true;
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
    near,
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
      if(dirty || hurry || Math.abs(cam.y-lastHeight)>2.5 || lastSun.distanceToSquared(U.uSunDir.value)>.00001 || lastAspect!==camera.aspect || Math.hypot(cam.x-lastX,cam.z-lastZ)>2.5 || Math.abs(angDiff(yaw,lastYaw))>.105||Math.abs(lastPitch-d.y)>.094){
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
      const d=coastD(x,z); if(d<11.5) continue;
      if(d<23 && u<.43*smooth(11.5,16,d)&&clear(x,z,.4)&&groundH(x,z)>1.48){
        c.push({kind:w>.48?10:11,x,y:groundH(x,z)-.018,z,s:.91+s*1.42,yaw,rank,t});
        continue;
      }
      if(d<16.5)continue;
      const f=forestAt(x,z,d); const border=smooth(.03,.32,f)*(1.-smooth(.45,.85,f));
      const grove=smooth(.33,.62,fbm(x*.092+3,z*.092-9,2));
      const riparian=Math.abs(x-420)<52&&z>-816&&z< -701&&Math.abs(x-420-riverCentre(z+800))<21;
      if(u>(riparian?.59:.016)+.49*f+.34*border*grove+.125*grove*(1.-f)) continue;
      if(!clear(x,z,.6) || Math.hypot(x-HUT.x,z-HUT.z)<5) continue;
      let kind = d<19?5 : f<.34 ? (w<.32?3:w<.59?4:5)
        : (w<.03?0:w<.06?1:w<.09?2:w<.66?3:w<.89?4:5);
      if((kind===3&&t<.72)||(kind===4&&w>.77&&f>.39))kind=6+(s*4|0);
      if(Math.abs(x-420)<38&&z>-818&&z< -740&&Math.abs(x-420-riverCentre(z+800))<20)kind=w<.4?1:6+(s*4|0);
      if(kind===5&&f>.4&&s<.043)kind=12;
      if(groundH(x,z)<.24)continue;
      c.push({kind, x, y:groundH(x,z)-(kind>2?.03:.12), z, s:kind>=6?.78+t*.64:(kind===5?.6:kind===3?.73:.62)+s*(kind===3?1.23:.94), yaw, rank, t});
    }
    cells.set(key,c); if(cells.size>900) cells.delete(cells.keys().next().value);
    return c;
  }
  let lx=1e9, lz=1e9, lastD=-1, lastQ=-1;const underLook=V3(),previousLook=V3(), clip=new THREE.Frustum(),vpClip=new THREE.Matrix4();
  function plant(m,at,p){
    const e=m.instanceMatrix.array,o=at*16,s=p.s,co=s*Math.cos(p.yaw),si=s*Math.sin(p.yaw);
    e[o]=co;e[o+2]=-si;e[o+5]=s;e[o+8]=si;e[o+10]=co;
    e[o+12]=p.x;e[o+13]=p.y;e[o+14]=p.z;e[o+15]=1;
    const c=m.instanceColor.array,fresh=p.kind>=6?1.29:p.kind===4?1.19:1.;
    c[at*3]=(.66+p.t*.24)*fresh;c[at*3+1]=(.69+p.t*.13)*fresh;c[at*3+2]=(.69-p.t*.09)*fresh;
  }
  return {
    update(cam, density, quality, hurry){
      rootField.uniforms.uRootPower.value=+options.groves;
      if(!options.groves){for(const k of KINDS)for(const m of k.meshes)if(m)m.visible=false;lastD=-1;return;}

      if(!hurry && Math.hypot(cam.x-lx,cam.z-lz)<1. && density===lastD && quality===lastQ&&camera.getWorldDirection(underLook).dot(previousLook)>.993)return;
      camera.getWorldDirection(previousLook);
      clip.setFromProjectionMatrix(vpClip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      rootField.paint(cam,density,cell);lx=cam.x; lz=cam.z; lastD=density; lastQ=quality;
      const R=DETAIL[options.distance?quality:Math.min(quality,1)].under;
      const facing=camera.getWorldDirection(underLook), flat=Math.hypot(facing.x,facing.z); edgeU.value=R; const n=KINDS.map(()=>[0,0]), limit=.25+density*.75;
      for(let j=Math.floor((cam.z-R)/CELL); j<=Math.floor((cam.z+R)/CELL); j++)
      for(let i=Math.floor((cam.x-R)/CELL); i<=Math.floor((cam.x+R)/CELL); i++)
        for(const p of cell(i,j)){
          if(p.rank>limit||((p.kind===10||p.kind===11)&&(!options.grass||grass.rings[0].mesh.visible===false)))continue;
          const k=KINDS[p.kind], d=Math.hypot(p.x-cam.x,p.z-cam.z); if(d>R*k.reach)continue;
          const rear=facing.y>-.51&&flat>.65&&d>4&&(p.x-cam.x)*facing.x+(p.z-cam.z)*facing.z < -d*.34;
          if(rear&&!k.lo&&p.kind!==12)continue;
          for(let l=0;l<k.meshes.length;l++){
          if(!k.meshes[l] || (rear&&l===0&&p.kind!==12) || (l===0 && k.lo && d>Math.min(15,R*.32)*1.24+5)) continue;
          if(l===1&&!options.shadows&&d<Math.min(15,R*.32)*.76-5)continue;
          const m=k.meshes[l], at=n[p.kind][l]; if(at>=k.cap) continue;
          const dy=p.y-cam.y;
          const slack=2.4+.135*Math.sqrt(d*d+dy*dy)+m.userData.radius*p.s;
          let outside=l===1&&d<Math.min(15,R*.32)*.76-1.1;
          for(let u=0;u<6&&!outside;u++){
            const plane=clip.planes[u],v=plane.normal;
            outside=(v.x*p.x+v.y*p.y+v.z*p.z+plane.constant)<-slack;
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
    uTrail:{value:grassTrails.tex},uTrailOrigin:{value:grassTrails.origin},uShadeMap:terrainU.uAO,uMoist:U.uWet,uGrassSky:U.uAmbient,uPlayer:{value:V3(0,-100,0)}, uFill:{value:1}, uHut:{value:new THREE.Vector2(HUT.x,HUT.z)}};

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
      ringTops[l]=top+4;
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
    const own={uS:{value:1}, uN:{value:2}};
    const mat=lit(new THREE.MeshStandardMaterial({roughness:.91, metalness:0, side:THREE.DoubleSide}));
    mat.onBeforeCompile=sh=>{
      Object.assign(sh.uniforms, visual,uniforms, own);
      sh.vertexShader=`
        uniform float uS; uniform int uN;
        uint gHash(uint x){ x^=x>>16; x*=0x7feb352du; x^=x>>15; x*=0x846ca68bu; x^=x>>16; return x; }
        float gRnd(uint h){ return float(h>>8)*(1./16777216.); }
        uniform sampler2D uHeightTex,uNoise; uniform vec2 uHOrigin; uniform float uTime,uWindT,uFill; uniform vec2 uWind,uHut; uniform vec3 uPlayer;uniform float uTracksActive; uniform sampler2D uTrail,uShadeMap; uniform vec2 uTrailOrigin; uniform float uMoist;
        varying vec3 vBlade; varying vec3 vHabitat; varying float vQ; varying float vSide;
        uniform vec2 uGrid; attribute vec2 rootOffset; vec3 bladeP;
        ` + GRASS_GLSL + sh.vertexShader
        .replace('#include <beginnormal_vertex>', `
          vec3 objectNormal=vec3(0.,1.,0.);
          {
            ivec2 at=ivec2(floor(cameraPosition.xz/uS+.5)+mat2(uGrid.x,-uGrid.y,uGrid.y,uGrid.x)*rootOffset);
            bool coarser=false;
            uint h0=gHash(uint(at.x)*0x9e3779b9u ^ gHash(uint(at.y)+${(l*7919+13)}u));
            uint h1=gHash(h0+1u), h2=gHash(h0+2u), h3=gHash(h0+3u), h4=gHash(h0+4u), h5=gHash(h0+5u);
            vec4 aRnd=vec4(gRnd(h0), gRnd(h1), gRnd(h2)*6.2831853, gRnd(h3));
            vec2 wp=(vec2(at)+(vec2(gRnd(h4),gRnd(h5))-.5)*1.31)*uS;
            /* the two finest levels gather into tufts: each blade is drawn toward its tuft's middle and leans away from it */
            if(length(wp-cameraPosition.xz)>${REACH[l]}.0+.37){gl_Position=vec4(2.,2.,2.,1.);return;}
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
            if(info4.r<1.42||info4.g<8.||length(wp-cameraPosition.xz)>${REACH[l]}.0){
              gl_Position=vec4(2.,2.,2.,1.);return;
            }
            float q=position.y,side=position.x,k3=position.z;
            float dist=length(wp-cameraPosition.xz);
            // Overlap varies by clump. At a fixed position it stays constant as time advances.
            float stagger=.925+.075*gRnd(gHash(h0+19u));
            float reachD=${REACH[l]}.0*stagger;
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
            H*=dome*(1.-.18*woods)*(.88+.21*soilMoist)*(1.-.28*shade.r);
            H=min(H,1.43+.38*aRnd.w);
            if(wp.x>1300.){
             float trailDist=100.;
             if(wp.y>1170.&&wp.y<1326.)trailDist=abs(wp.x-(1456.+17.*sin(wp.y*.043)+.16*(wp.y-1300.)));
             if(wp.y> -1350.&&wp.y< -1105.)trailDist=abs(wp.x-2080.-23.*sin((wp.y+1350.)*.032)-(wp.y+1350.)*.23);
             H*=smoothstep(.62,1.88,trailDist);
            }

            bool seedHead=${l===1?"true":"false"} && k3>1.5 && aRnd.w<=.056*open*(.32+.68*swale);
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
              bladeP=c+sd*side*wid*${l===0?'(1.-pow(q,2.4)*.96)*(.45+.55*smoothstep(0.,.35,q))':'(1.-q*.93)'};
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
    mat.customProgramCacheKey=()=>'grass'+l;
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
        varying vec3 vLeaf; varying vec2 vRib; vec3 leafP;
        ` + sh.vertexShader
        .replace('#include <beginnormal_vertex>', `
          vec3 objectNormal=vec3(0.,1.,0.);
          {
            ivec2 cell=ivec2(gl_InstanceID%uN, gl_InstanceID/uN);
            ivec2 at=cell+uN*ivec2(floor((cameraPosition.xz/uS-vec2(cell))/float(uN)+.5));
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
    g.instanceCount=220*220;
    const mesh=new THREE.Mesh(g,mat);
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

/* ---------- treasure ---------- */
const coins = [];
{
  const gold=lit(new THREE.MeshStandardMaterial({color:lin(0xffc93a), metalness:1, roughness:.24, emissive:lin(0x6a4300), emissiveIntensity:.7}));
  const face=new THREE.CylinderGeometry(.27,.27,.055,32).rotateX(Math.PI/2), rim=new THREE.TorusGeometry(.265,.04,10,32);
  const star=(()=>{ const s=new THREE.Shape(); for(let i=0;i<10;i++){ const a=i/10*TAU+Math.PI/2, r=i%2?.07:.165; s[i?'lineTo':'moveTo'](Math.cos(a)*r,Math.sin(a)*r); }
    return new THREE.ExtrudeGeometry(s,{depth:.09,bevelEnabled:false}).translate(0,0,-.045); })();
  const shore=(a,d)=>{ const rad=coastRadius(a)-d; return [Math.cos(a)*rad, Math.sin(a)*rad]; };
  const land=([x,z],h)=>({x,z,y:groundH(x,z)+(h||.75)});
  const reef=(a,d)=>{ const [x,z]=shore(a,d); return {x,z,y:groundH(x,z)+1.0, reef:true}; };
  const spots=[
    Object.assign(land([START.x+9,START.z-1]),{name:'the campfire'}),
    {x:PIER.x, z:PIER.z1-1.6, y:PIER.y+.75},
    land([HUT.x,HUT.z]),
    land(GLADES[0],1.0), land(GLADES[1]), land(GLADES[2]),
    land(shore(2.9,7)),
    reef(1.95,-26), reef(1.02,-24), reef(.42,-34),
    land([ISLET.x-4,ISLET.z+3]),
    {x:-62, z:232, y:1.5, buoy:true}
  ];
  spots.forEach((s,i)=>{
    const g=new THREE.Group();
    g.add(new THREE.Mesh(face,gold), new THREE.Mesh(rim,gold), new THREE.Mesh(star,gold));
    g.children.forEach(m=>m.castShadow=true);
    const halo=glow(0xffc43a, 1.35, .55); g.add(halo);
    g.position.set(s.x,s.y,s.z); scene.add(g);
    coins.push({group:g, x:s.x, y:s.y, z:s.z, got:false, buoy:!!s.buoy, reef:!!s.reef, phase:i*.8});
  });
}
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
  coins.filter(c=>c.reef).forEach(c=>groups.push([c.x,c.z,42,8]));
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
  const centres=coins.filter(c=>c.reef).map(c=>[c.x,c.z]).concat([[PIER.x+4,PIER.z1-2],[PIER.x-9,PIER.z1+6]], reefSpots.slice(0,9));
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

const gulls = (()=>{
  const r=rng(303), list=[];
  const white=std(0xf4f4ef,{roughness:.7}), grey=std(0x7d8590,{roughness:.7, side:THREE.DoubleSide}), beak=std(0xf2a516);
  const wing=s=>{ const sh=new THREE.Shape(); sh.moveTo(0,-.1); sh.quadraticCurveTo(s*.4,-.19,s*.95,.06); sh.quadraticCurveTo(s*.45,.07,0,.13);
    return new THREE.ShapeGeometry(sh,8).rotateX(Math.PI/2); };
  for(let i=0;i<9;i++){
    const g=new THREE.Group(); scene.add(g);
    mesh(new THREE.SphereGeometry(1,12,10), white, 0,0,0,g).scale.set(.11,.11,.3);
    mesh(new THREE.SphereGeometry(.075,10,8), white, 0,.06,-.28,g);
    mesh(new THREE.ConeGeometry(.025,.11,8), beak, 0,.05,-.39,g).rotation.x=-Math.PI/2;
    const wl=new THREE.Group(), wr=new THREE.Group(); g.add(wl,wr);
    mesh(wing(-1),grey,-.06,0,0,wl); mesh(wing(1),grey,.06,0,0,wr);
    g.traverse(o=>o.castShadow=false);
    list.push({g,wl,wr, rad:18+r()*75, spd:(.09+r()*.09)*(r()<.5?-1:1), h:9+r()*20, ph:r()*TAU, cx:-25+r()*50, cz:20+r()*60});
  }
  return { update(t){
    for(const b of list){
      const a=b.ph+t*b.spd;
      b.g.position.set(b.cx+Math.cos(a)*b.rad, b.h+Math.sin(t*.5+b.ph)*1.8, b.cz+Math.sin(a)*b.rad);
      b.g.rotation.set(0, Math.atan2(Math.sin(a)*Math.sign(b.spd), -Math.cos(a)*Math.sign(b.spd)), -.22*Math.sign(b.spd),'YXZ');
      const flap=Math.sin(t*7+b.ph*5)*.55*smooth(0,.5,Math.sin(t*.6+b.ph*3));
      b.wl.rotation.z=-flap-.06; b.wr.rotation.z=flap+.06;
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
  proto.remove(...[]);
  for(let i=0;i<16;i++){
    const g=proto.clone(); scene.add(g); g.traverse(o=>{ o.layers.set(1); o.castShadow=false; });
    let x,z,k=0; do{ x=START.x+(r()-.3)*60; z=START.z+(r()-.5)*24; }while((coastD(x,z)<1.5||coastD(x,z)>11)&&k++<60);
    list.push({g,x,z,dir:r()*TAU,timer:r()*3,spd:0});
  }
  return { update(t,dt,px,pz){
    for(const c of list){
      const dx=c.x-px, dz=c.z-pz, d=Math.hypot(dx,dz);
      c.timer-=dt;
      if(d<3.2){ c.dir=Math.atan2(dz,dx); c.spd=2.2; c.timer=.5; }
      else if(c.timer<0){ c.timer=.6+Math.random()*3; c.spd=Math.random()<.55?0:.35; c.dir=Math.random()*TAU; }
      const nx=c.x+Math.cos(c.dir)*c.spd*dt, nz=c.z+Math.sin(c.dir)*c.spd*dt, cd=coastD(nx,nz);
      if(cd>.6&&cd<14){ c.x=nx; c.z=nz; } else c.dir+=Math.PI*.7;
      if(c.spd && d<7 && (c.track=(c.track||0)+dt*c.spd)>.07){ c.track=0; for(const s of [-1,1]) deform.dent(c.x-Math.sin(c.dir)*.13*s, c.z+Math.cos(c.dir)*.13*s, .03, .006); }
      c.g.position.set(c.x, groundH(c.x,c.z)+(c.spd?Math.abs(Math.sin(t*26+c.x*9))*.012:0), c.z);
      c.g.rotation.y=-c.dir;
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
  let next=0;
  return { mat,
    emit(x,y,z,vx,vy,vz,s,l,gr,t){
      const i=next; next=(next+1)%N;
      pos[i*3]=x; pos[i*3+1]=y; pos[i*3+2]=z; vel[i*3]=vx; vel[i*3+1]=vy; vel[i*3+2]=vz; life[i]=max[i]=l; size[i]=s; grav[i]=gr===undefined?9:gr; kind[i]=t||0;
    },
    update(dt){
      for(let i=0;i<N;i++){
        if(life[i]<=0){ data[i*3+1]=0; data[i*3]=0; continue; }
        const t=kind[i];
        life[i]-=dt; vel[i*3+1]-=grav[i]*dt;
        const drag=t===1?Math.exp(-dt*2.2):1; vel[i*3]*=drag; vel[i*3+2]*=drag; if(t===1) vel[i*3+1]*=drag;
        pos[i*3]+=vel[i*3]*dt; pos[i*3+1]+=vel[i*3+1]*dt; pos[i*3+2]+=vel[i*3+2]*dt;
        if(t===4 && pos[i*3+1]>-.05) life[i]=0;
        if(t===2){ const h=groundH(pos[i*3],pos[i*3+2]); if(pos[i*3+1]<h){ pos[i*3+1]=h+.004; vel[i*3]=vel[i*3+1]=vel[i*3+2]=0; grav[i]=0; } }
        const k=life[i]/max[i];
        data[i*3]=t===1?size[i]*(2.6-k*1.8):size[i]*(t===0?.65+k*.5:1);
        data[i*3+1]=Math.min(1,k*2.4); data[i*3+2]=t;
      }
      g.attributes.position.needsUpdate=true; g.attributes.info.needsUpdate=true; g.attributes.vel.needsUpdate=true;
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
  coin(){ this.tone(1318,1318,.25,.2); this.tone(1975,1975,.5,.18,.09); },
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
        const inWater=ws-nf>.02;
        audio.step(inWater);
        if(!onPier(nx,nz) && nf<2.3 && nf>-.25) footfall(nx,nz,Math.atan2(-fx,-fz),input.run,inWater);
        if(ws-nf>.1){ for(let i=0;i<8;i++) spray.emit(nx+(Math.random()-.5)*.4, ws+.02, nz+(Math.random()-.5)*.4, fx*1.4+(Math.random()-.5), .8+Math.random()*1.6, fz*1.4+(Math.random()-.5), .04, .45); }
      }
      if(ws-nf>.08) wake.stamp(p.x,p.z,nx,nz,.34,.42);
      if(ws-nf>.015){ ripples.stamp(nx,nz,.17, .04); ripples.stamp(nx,nz,.2,-.025,.13); }
    }
  }
  /* standing or treading water still stirs it */
  if(ws-floorAt(nx,nz,p.y)>.03 && p.y<ws){
    player.stir=(player.stir||0)+dt;
    const moving=Math.hypot(nx-p.x,nz-p.z)>1e-3;
    if(player.stir>(moving?.14:1.3)){ player.stir=0; ripples.stamp(nx,nz,.2, moving?.028:.016); ripples.stamp(nx,nz,.22, moving?-.018:-.011, .14); }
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

function collect(c){
  c.got=true; c.group.visible=false; game.found++;
  $('got').textContent=game.found; audio.coin();
  for(let i=0;i<26;i++){ const a=Math.random()*TAU; spray.emit(c.x,c.y,c.z, Math.cos(a)*2*Math.random(), Math.random()*3, Math.sin(a)*2*Math.random(), .06, .7, 6, 3); }
  if(game.found===coins.length){
    game.done=true;
    const best=+store.get('best')||0;
    if(!best||game.time<best) store.set('best',game.time.toFixed(1));
    toast(`All 12 doubloons in ${fmt(game.time)}${best&&game.time>=best?' · best '+fmt(best):' · new best'}`, 9);
  }else toast(`Doubloon ${game.found} of ${coins.length}`, 2);
}
const fmt = s=> `${s/60|0}:${String(s%60|0).padStart(2,'0')}`;

function updatePlayer(dt){
  if(player.mode==='foot'){ updateFoot(dt); updateSki(dt,false); }
  else{ updateSki(dt,true); chaseCamera(dt); }
  player.breath=clamp(player.breath + (player.under ? -dt/28 : dt/3), 0, 1);
  if(game.started){
    const body=player.mode==='ski'?V3(jet.x,jet.y+.9,jet.z):V3(player.pos.x,player.pos.y+1.0,player.pos.z);
    if(!(expedition||options.primeval))for(const c of coins){
      if(c.got) continue;
      const h=Math.hypot(body.x-c.x,body.z-c.z), v=Math.abs(body.y-c.y);
      if(player.mode==='ski' ? (h<2.6&&v<2.6) : (h<1.25&&v<1.6)) collect(c);
    }
  }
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
    c=mix(c,vec3(dot(c,vec3(.26,.62,.12))),foliage*.098);
    c*=mix(vec3(.956,.993,1.085),vec3(1.06,1.014,.932),smoothstep(.045,.67,shadeY));
    c*=1.+.095*(1.-smoothstep(.025,.42,shadeY));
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
function render(){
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
   const request=await fetch(encoded.endsWith('.glb')?encoded:'data:model/gltf-binary;base64,'+encoded);
   if(!request.ok)throw Error('Animal download failed '+request.status);
   const bytes=await request.arrayBuffer();
   const gltf=await new RigLib.GLTFLoader().setKTX2Loader(gpuTextures).setMeshoptDecoder(IslandCodec.MeshoptDecoder).parseAsync(bytes,'');
   gltf.scene.traverse(o=>{
     if(!o.isMesh)return;
     o.frustumCulled=false;o.receiveShadow=true;o.castShadow=true;
     const meshID=gltf.parser.associations.get(o)?.meshes;
     const indices=animalLOD[type][meshID];
     if(indices){
       const base=o.geometry;
       base.lods=[base,...indices.map(str=>{
         const g=new THREE.BufferGeometry();
         for(const [key,attr] of Object.entries(base.attributes))g.setAttribute(key,attr);
         g.setIndex(new THREE.BufferAttribute(new Uint32Array(Uint8Array.from(atob(str),c=>c.charCodeAt(0)).buffer),1));
         g.boundingSphere=base.boundingSphere;
         return g;
       })];
     }
     const m=o.material;
     if(/cornea/i.test(m.name)){
       // Shade the iris on the convex outer eye so that the inner surface cannot wash out the pupil.
       o.material=new THREE.MeshStandardMaterial({roughness:.29,metalness:0});
       o.material.onBeforeCompile=sh=>{
         sh.vertexShader='varying vec2 pupilUV;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n pupilUV=position.xz/.0052;');
         sh.fragmentShader='varying vec2 pupilUV;\n'+sh.fragmentShader.replace('#include <map_fragment>',`
           float rr=length(pupilUV),angle=atan(pupilUV.y,pupilUV.x+.0001);
           float strands=.82+.12*sin(angle*31.+rr*4.)+.06*sin(angle*47.-rr*8.);
           float iris=smoothstep(.31,.4,rr)*(1.-smoothstep(.78,.96,rr));
           diffuseColor.rgb=mix(vec3(.0015,.0014,.001),vec3(.117,.049,.008)*strands,iris);
           diffuseColor.rgb+=vec3(.23)*exp(-95.*dot(pupilUV-vec2(.17,.22),pupilUV-vec2(.17,.22)));
         `);
       };
       o.castShadow=false;
     }else if(/eye_baked|_eye$/i.test(m.name)){
       m.color.setRGB(.19,.135,.084);m.metalness=0;m.roughness=.32;
     }else if(!/tongue|teeth|membrane/i.test(m.name)){
       const tint=[.52,.245,.31,.59][type];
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
           reflectedLight.indirectSpecular*=.42;
         `);
       };
     }
   });
   return gltf;
 })).then(list=>{rigs=list;configure()});
 function attachRig(g,type,i){
   const src=rigs[type],body=RigLib.clone(src.scene),mount=group(g);
   mount.add(body);mount.scale.setScalar([1.25,9.7,5.25,1][type]);
   mount.position.y=type===0?.055:0;
   const mixer=new THREE.AnimationMixer(body);
   const clips=src.animations.map(c=>mixer.clipAction(c));
   const parts=[];
   body.traverse(o=>{if(o.isMesh&&o.geometry.lods)parts.push([o,o.geometry.lods])});
   // Add browsing motion to the neck without changing the planted feet.
   const neck=[];
   if(type===0)body.traverse(o=>{
     if(o.isBone&&/^Bone00[3-9]_/.test(o.name))neck.push([o,o.quaternion.clone()]);
   });
   let action=null,elapsed=0,level=0,browse=0;
   const radius=[26,17,10,13][type];
   g.updateMatrixWorld=function(force){if(this.visible)THREE.Group.prototype.updateMatrixWorld.call(this,force)};
   return (dt,distance,speed,clip,feeding=false)=>{
     const d=distance/(radius*g.scale.x*(options.fast?.82:1));
     const target=d>(level===2?2.3:2.65)?2:d>(level>0?.94:1.12)?1:0;
     if(level!==target){
       level=target;
       for(const [o,geos] of parts)o.geometry=geos[level];
     }
     elapsed+=dt;
     if(action&&elapsed<(distance>90?.10:distance>44?.05:0))return;
     const next=clips[clip]||clips[0];
     if(action!==next){
       const strike=type===1&&clip===3;
       const fade=strike?.19:type===3?.72:.39;
       next.reset().setEffectiveWeight(1).play();
       next.time=strike?0:(i*.317%1)*next.getClip().duration;
       if(strike){next.setLoop(THREE.LoopOnce,1);next.clampWhenFinished=true}
       if(action){action.fadeOut(fade);next.fadeIn(fade)}
       action=next;
     }
     if(neck.length)for(const [bone,q] of neck)bone.quaternion.copy(q);
     action.timeScale=speed;
     mixer.update(elapsed);
     if(neck.length){
       browse=lerp(browse,feeding?1:0,1-Math.exp(-elapsed*1.55));
       const tilt=browse*(.116+.009*Math.sin(3*mixer.time))+.005*Math.sin(mixer.time*1.34);
       for(const [bone,q] of neck){q.copy(bone.quaternion);bone.rotateX(tilt)}
     }
     elapsed=0;
   };
 }
 function beast(x,z,size,type,i){
   const g=group();
   g.scale.setScalar(size);g.position.set(x,groundH(x,z),z);
   const a={g,x,z,type,i,animate:attachRig(g,type,i),phase:i,yaw:type===0&&i>=4?1.16:i*2.4,panic:0,bite:0};
   // Decisions are staggered. Each animal remembers its own range and target.
   Object.assign(a,{clock:0,decision:0,goalX:x,goalZ:z,course:a.yaw,desired:0,
      rest:0,recover:0,strike:0,dwell:0,state:'roam',rand:rng(977+i*41+type*13)});
   animals.push(a);return a;
 }
 let populated=false;
 const nesting=group(), fliers=[];
 function populate(){
   // Adult body lengths ~23 m, 12 m and 5 m in the game's metre scale.
   beast(157,-652,1.29,0,0);
   beast(10,-25,1.24,1,0);
   beast(197,-676,1.18,1,4);
   beast(-2090,-804,.97,2,0);
   const nest=new Geo();
   for(let i=0;i<48;i++){let a=i*2.4;limb(nest,V3(Math.sin(a),r()*.2,Math.cos(a)),V3(Math.sin(a+.82),r()*.23,Math.cos(a+.82)),.05,.024,5,lin(0x72512e),0)}
   for(let i=0;i<5;i++)ball(nest,.43*Math.sin(i*2.4),.18,.43*Math.cos(i*2.4),.14,.21,.15,0xd2be96);
   mesh(nest.build(),organic,1512,groundH(1512,1320),1320,nesting);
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
   if(other){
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
   if(d<(rex?6.5:croc?4:8.8))a.panic=t+2;
   if(observer&&t<a.panic){
     a.strike=0;a.recover=Math.max(a.recover,t+6);
     dx=b.x-observer.x;dz=b.z-observer.z;state='avoid';speed=rex?4.05:croc?1.04:1.65;
   }else if(d<(rex?13:croc?7:14)&&['browse','bask','roam','rest'].includes(state)){
     state='watch';dx=observer.x-b.x;dz=observer.z-b.z;speed=0;
   }
   if(!game.started){state='rest';speed=0}
   let course=speed||state==='watch'||state==='stalk'?Math.atan2(dx,dz):a.yaw;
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
 function roam(dt,t,p){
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
     const rate=type===0?.44:type===1?1.12:.94;
     const deflect=angDiff(a.course,a.yaw);
     const targetSpeed=a.desired*(1-smooth(.35,1.24,Math.abs(deflect)));
     a.pace=lerp(a.pace||0,targetSpeed,1-Math.exp(-dt*(type===0?2.25:4.1)));
     if(a.pace<.017)a.pace=0;
     a.yaw+=clamp(deflect,-dt*rate,dt*rate);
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
     a.phase+=Math.PI*stance*advance/stride;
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
     const clip=type===1?(a.state==='display'?3:speed<(a.clip===0?.29:.15)?0:speed>(a.clip===2?2.1:2.65)?2:1):
       type===2?(swimming?3:speed>.16?2:a.state==='watch'?1:0):0;
     a.clip=clip;
     const rateScale=type===0?clamp(speed/(.81*g.scale.x),0,1.8):
       type===1&&clip===3?1.37:
       clip===0||type===2&&clip===1?1:
       clamp(speed/((type===2?(clip===3?.88:.662):clip===2?4.21:1.086)*g.scale.x),.14,1.96);
     a.animate(dt,near,rateScale,clip,a.state==='browse');
     if(options.tracks&&near<24&&a.foot!==Math.floor(a.phase/Math.PI)){
       a.foot=Math.floor(a.phase/Math.PI);const side=a.foot%2?.41:-.41;
       grassTrails.press(b.x,b.z,type?.69:1.42);deform.dent(b.x+side*Math.cos(a.yaw),b.z-side*Math.sin(a.yaw),type?.12:.32,.045);
     }
   }
   for(const [i,a] of fliers.entries()){
     const {g,big,x,z}=a;g.visible=(big?(expedition||options.dinosaurs):options.wildlife)&&Math.hypot(p.x-x,p.z-z)<290;
     if(!g.visible)continue;
     const spooked=p.distanceTo(g.position)<15;
     a.lift=lerp(a.lift,spooked?1:0,1-Math.exp(-dt*(spooked?2.2:.22)));
     const q=t*.175+i,radius=32+7*Math.cos(.41*q),pitch=Math.sin(.84*q);
     const px=x+Math.sin(q)*radius,pz=z+Math.cos(q)*radius*.82;
     const deck=Math.max(groundH(x,z)+13,groundH(px,pz)+10,groundH(px+7*Math.cos(q),pz-7*Math.sin(q))+9);
     a.height=a.height===undefined?deck:lerp(a.height,deck,1-Math.exp(-dt*1.82));
     g.position.set(px,Math.max(groundH(px,pz)+5,a.height+a.lift*7+pitch*2),pz);
     g.rotation.set(-.06*Math.cos(.84*q)-.16*a.lift,q+Math.PI*.5,-.24+.13*Math.cos(q),'YXZ');
     const flap=a.lift>.24||Math.sin(t*.53+i)>.34;
     a.state=flap?'flap':'glide';
     a.animate(dt,p.distanceTo(g.position),.92+.22*a.lift,flap?3:4);
   }
 }

 const falls=group(), fragments=group(),drift=group();
 const fallMat=std(0x93d5d1,{side:THREE.DoubleSide,roughness:.26});
 fallMat.onBeforeCompile=sh=>{
  sh.uniforms.uFlow=U.uTime;sh.uniforms.uWaterNoise=U.uNoise;
  sh.vertexShader='varying vec2 vStream;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvStream=uv;');
  sh.fragmentShader='varying vec2 vStream;uniform float uFlow;uniform sampler2D uWaterNoise;\n'+sh.fragmentShader.replace('#include <color_fragment>',`
   float x=vStream.x, t=vStream.y;
   float falling=smoothstep(.35,.46,t)*(1.-smoothstep(.74,.79,t));
   float pool=smoothstep(.72,.8,t);
   float cut=texture2D(uWaterNoise,vec2(x*.37,.44)).r;
   float shear=.009*sin(36.*t+uFlow*2.+x*12.)+.021*sin(9.*x+8.*t);
   vec2 q=vec2(x+shear,t*(.62+cut*.068)-uFlow*.146);
   float sheets=texture2D(uWaterNoise,vec2(q.x*.78,.31)).g;
   float jets=texture2D(uWaterNoise,q*vec2(2.3,.09)).r;
   float sprayNoise=texture2D(uWaterNoise,q*vec2(4.,.62)).b;
   float foam=smoothstep(.31,.85,.37*jets+.36*sheets+.27*sprayNoise);
   float peak=1.-smoothstep(.0,.11,abs(t-.755));
   float ripple=texture2D(uWaterNoise,vec2(x*.78,t*.94-uFlow*.17)).b;
   foam=mix(foam,ripple*.7,pool);
   foam=clamp(foam+peak*.42,0.,1.);
   vec3 water=mix(vec3(.019,.059,.048),vec3(.045,.114,.105),jets);
   diffuseColor.rgb=mix(water,vec3(.49,.6,.60),foam*mix(.65,1.,falling));
   float shape=sin(x*33.+.46*sin(x*41.))*.22+.62+cut*.28;
   if(abs(x-.5)>.325+sheets*.135+sprayNoise*.055||shape+jets*.21<.59)discard;
   if(pool>.0 && ripple+jets*.24<.31+(t-.74)*3.7)discard;
   if(falling>.03 && foam+.18*jets<.19*falling)discard;
`)
 };
 const plane=new THREE.PlaneGeometry(1,1,96,96),va=plane.attributes.position,uv=plane.attributes.uv;
 for(let i=0;i<va.count;i++){
   const a=uv.getX(i),b=uv.getY(i),v=b<.38?-19+b*40:b<.75?-3.8+(b-.38)*17:2.49+(b-.75)*34;
   const y=b<.38?11.52:b<.75?11.52*(1-((b-.38)/.37)**2):.19;
   va.setXYZ(i,420+riverCentre(v)+(a-.5)*(b<.75?9.4:10.2),y+.064*Math.sin(a*43+b*9)+r()*.068,-800+v+Math.sin(a*38)*.21+Math.sin(a*16)*.31);
 }
 plane.computeVertexNormals();mesh(plane,fallMat,0,0,0,falls).castShadow=false;
 const bank=new Geo(), ledges=new Geo(),vineLeaf=new THREE.SphereGeometry(1,5,3);
 // Smaller outcrops bridge the exposed bedrock and the sand at the waterline.
 for(let j=0;j<143;j++){
   let v=r()*31+1,x=420+riverCentre(v)+(j%2?1:-1)*(6.2+r()*5),z=v-800;
   const a=groundH(x,z),w=(.12+r()*.84)*(.84+.5*Math.sin(v*.64));
   bank.add(rockSm[j%3],M4(V3(x,a-.07,z),new THREE.Euler(.21*r(),r()*5,.19*r()),V3(w,w*(.5+r()),w*.84)),lin(0x786e57),0);
 }
 for(let j=0;j<115;j++){
   const left=j%2?1:-1;
   const v=-5+r()*6,x=420+riverCentre(v)+left*(3.6+r()*17),z=v-800;
   const a=groundH(x,z),w=.62+2.6*r();
   if(j%4===1&&w>1.3){
     const pick=rng(323+j);
     for(let v=0;v<7;v++){
       const root=V3(x+(pick()-.5)*w,a+w*.48,z+.48*w),end=root.clone().add(V3(.24*pick(),-w*(.73+pick()*.68),w*(.56+pick()*.33)));
       let last=root;
       for(let k=1;k<=7;k++){
         const t=k/7,p=root.clone().lerp(end,t);p.z+=Math.sin(Math.PI*t)*.44*w;
         limb(ledges,last,p,.019,.014,4,lin(0x364326),0);
         const sz=(.057+.08*pick())*(1.1-.43*t);
         ledges.add(vineLeaf,M4(p,new THREE.Euler(pick(),v,.5-pick()),V3(sz,1.52*sz,.42*sz)),lin(pick()>.48?0x728439:0x47592c),0);
         last=p;
       }
     }
   }
   bank.add(rockGeos[j%3],M4(V3(x,a-.18,z),new THREE.Euler(.24*r(),r()*5,.12*r()),V3(w,w*(.9+r()),w*.78)),lin(0x907b69),0);
 }
 for(let i=0;i<110;i++){const v=r()*23-6,x=420+riverCentre(v)+(i%2?-1:1)*(4+r()*3),z=v-800;
   bank.add(rockLo[i%3],M4(V3(x,Math.max(-.49,groundH(x,z))-.19,z),new THREE.Euler(.5*r(),r()*6,r()*.48),V3(.45+r()*1.2,.32+r()*1.4,.6+r())),lin(0x907b69),0)}
 mesh(bank.build(),rockMat,0,0,0,falls);
 const vines=mesh(ledges.build(),organic,0,0,0,falls);vines.castShadow=false;
 const points=(n,col,size,parent)=>{
   const buf=new THREE.BufferGeometry();buf.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3));
   const mat=new THREE.PointsMaterial({color:col,size,transparent:true,depthWrite:false,opacity:n>100?.28:.44});
   mat.onBeforeCompile=sh=>sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>','diffuseColor.a*=1.-smoothstep(.05,.49,length(gl_PointCoord-.5));');
   const obj=new THREE.Points(buf,mat);
   obj.frustumCulled=false;parent.add(obj);return buf.attributes.position
 };
 const foam=points(710,0xe6f3ef,.49,fragments),dust=points(84,0xffe8af,.022,drift);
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
 function sound(t,p,d){
  const c=audio.ctx;if(!c)return;
  if(!stream){
    const s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain(),pan=c.createStereoPanner();
    f.frequency.value=1330;s.buffer=audio.noise;s.loop=true;s.connect(f).connect(g).connect(pan).connect(audio.lp);g.gain.value=0;s.start();stream={g,pan}
  }
  const right=audioRight.setFromMatrixColumn(camera.matrixWorld,0);
  stream.g.gain.setTargetAtTime(options.ambience?.34*(1-smooth(6,80,d)):0,c.currentTime,.12);
  stream.pan.pan.value=right.dot(audioDir.set(420,0,-800).sub(p).normalize());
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
   falls.visible=d<420;vines.visible=options.groves&&d<135;fragments.visible=options.spray&&d<105;drift.visible=options.spray&&!U.uNight.value&&p.y>0;
   if(fragments.visible)for(let j=0;j<foam.count;j++){
     const q=(j*.618+t*.79)%1;foam.setXYZ(j,420+Math.sin(j*5.1)*(3.3+q),(.8+9.*Math.abs(Math.sin(j*.28)))*q*(1-q),-798+q*3+Math.sin(j));
   }
   if(drift.visible)for(let j=0;j<dust.count;j++){
     dust.setXYZ(j,p.x+((j*13.68+t*.19)%19)-9,p.y+Math.sin(j+t*.43)*3,p.z+((j*11.7+t*.14)%21)-10);
   }
   dust.needsUpdate=drift.visible;foam.needsUpdate=fragments.visible;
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
   roam(dt,t,p);sound(t,p,d)
 }
 return {configure,update,animals,roam,ready,fliers}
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
 body.add(new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.39})));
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
 const rings=Array.from({length:8},()=>{
  const ring=new THREE.Mesh(new THREE.RingGeometry(.71,1,56),new THREE.MeshBasicMaterial({color:0xc9ede4,transparent:true,depthWrite:false,side:THREE.DoubleSide}));
  ring.rotation.x=-Math.PI/2;fxScene.add(ring);ring.visible=false;return ring;
 });
 // Short-lived rising curtain of broken foam, with independent ballistic droplets.
 const foamGeo=new THREE.BufferGeometry(),foamPos=new Float32Array(96*9);
 foamGeo.setAttribute('position',new THREE.BufferAttribute(foamPos,3));
 const plume=new THREE.Mesh(foamGeo,new THREE.MeshBasicMaterial({color:0xd0f4f4,transparent:true,depthWrite:false,side:THREE.DoubleSide}));
 plume.frustumCulled=false;plume.visible=false;fxScene.add(plume);
 let burst=2;
 let was=false,init=false,slot=0,wash=0;
 function update(dt,t){
  const eye=camera.position,near=Math.hypot(eye.x-150,eye.z-155)<330;
  const cx=near?150:1510,cz=near?155:1520;
  if(!options.dinosaurs||Math.hypot(eye.x-cx,eye.z-cz)>330){
   body.visible=init=plume.visible=false;burst=2;for(const r of rings)r.visible=false;return
  }
  body.visible=true;
  const a=TAU*(t-3)/28,x=cx+27*Math.sin(a),z=cz-21*Math.cos(a),h=waterHeight(x,z);
  const lift=Math.pow(.5+.5*Math.cos(2*a),6),dy=-4.2*Math.sin(2*a)*Math.pow(.5+.5*Math.cos(2*a),5);
  const y=Math.max(groundH(x,z)+1.25,h-3.13+4.05*lift);
  body.position.set(x,y,z);body.rotation.set(-.17*dy,Math.atan2(27*Math.cos(a),21*Math.sin(a)),.067*Math.sin(t*2),'YXZ');
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
   const q=P[3*i+2];p.setX(i,P[3*i]+(1.63*smooth(0,10,-q)+.065)*Math.sin(t*2.8+q*.52));
  }
  p.needsUpdate=true;geo.computeVertexNormals();
  for(const f of fins)f.rotation.z=Math.sign(f.position.x)*(.21*Math.sin(t*2.8+f.position.z)-.21);
  const up=y+.7>h;
  wash-=dt;
  if(init&&up!==was&&eye.distanceToSquared(body.position)<15000){
    burst=0;plume.position.set(x,h,z);plume.rotation.y=body.rotation.y;
    splashAt(x,h,z,up?1.7:2.17);wash=0;
    for(let i=0;i<96;i++){
     const q=TAU*i/96,r=2+Math.random()*2;
     spray.emit(x+Math.cos(q)*1.1,h+.08,z+Math.sin(q)*1.1,Math.cos(q)*r,1+Math.random()*(up?3:5),Math.sin(q)*r,.17+Math.random()*.38,.42+Math.random()*.65,1.4,1);
    }
  }
  if((up||was)&&wash<=0){
    wash=.27;wake.stamp(x,z,x+.1,z,2,.86);ripples.stamp(x,z,.65,.11,0);
    const r=rings[slot++%rings.length];r.visible=true;r.position.set(x,h+.08,z);r.age=0;
  }
  for(const r of rings)if(r.visible){
    r.age+=dt;r.position.y=waterHeight(r.position.x,r.position.z)+.06;
    r.material.opacity=.29*(1-r.age/2);r.scale.setScalar(1+r.age*2.1);r.visible=r.age<2;
  }
  burst+=dt;plume.visible=burst<1.05;
  if(plume.visible){
    plume.material.opacity=.67*(1-burst/1.05);
    for(let i=0;i<96;i++){
      const a=TAU*i/96,w=.036+.026*Math.sin(i*12.17),r=1.14+burst*(1.9+.6*Math.sin(5*a));
      const peak=Math.max(0,burst*((was?5.2:6.25)+1.9*Math.sin(i*37.2))-5.8*burst*burst);
      foamPos.set([Math.cos(a-w)*r,-.14,Math.sin(a-w)*r*1.42,Math.cos(a+w)*r,-.14,Math.sin(a+w)*r*1.42,Math.cos(a)*(r+burst),peak,Math.sin(a)*(1.42*r+burst)],9*i);
    }
    foamGeo.attributes.position.needsUpdate=true;
  }
  was=up;init=true;
 }
 return {body,update}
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
  if(expedition&&run.s.live)run.markers(dot);
  if(!(expedition||options.primeval))for(const h of villages.homes){ const s=Math.max(5.5,mapWide?3.2/zoom:0); c.fillStyle='#f6efe2'; c.fillRect(h.x-s/2,h.z-s/2,s,s); c.fillStyle='#c4503c'; c.fillRect(h.x-s/2,h.z-s/2,s,s*.45); }
  if(!(expedition||options.primeval))for(const k of coins) if(!k.got) dot(k.x,k.z,'#ffcf4d',mapWide?5:9);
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
function toggleDrone(){if(expedition)return;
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
 const names=['Argentinosaurus','Tyrannosaurus rex','Nile crocodile','Cliff nest','Beach','Meadow','Forest','Herd plains','River falls','Marsh','Pine highlands','Sea cliffs','Pine ascent','Cliff trail','Leviathan watch','Mosasaur'];
 const current=n=>n==='Long-neck herd'?names[0]:n==='Small theropod'?names[1]:n;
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
   if(Math.hypot(p.x-1512,p.z-1320)<5&&p.y-groundH(p.x,p.z)<6)add(names[3]);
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
  if(toastTimer>0){ toastTimer-=dt; if(toastTimer<=0) $('toast').style.opacity=0; }
  hudClock-=dt; if(hudClock>0) return; hudClock=.066;
  drawMap();logbook.update();
  $('clock').textContent=fmt(game.time);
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
 $('statusPrefs').textContent=(pending.fast?(pending.native?'Native · ':'Upscaled · '):custom?'Custom · ':'')+(expedition?'Survival · Dinosaurs required':pending.primeval?'Free exploration':'Treasure hunt');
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
 $('intro').textContent=(expedition||options.primeval)?'Follow the herds across open grassland, fly over the cliffs and record what you find.':originalIntro;
 $('score').hidden=(expedition||options.primeval);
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
 $('episode').textContent='Island journal   /   Sunlit';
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
  if(game.started){ if(!game.done&&!(expedition||options.primeval)) game.time+=dt; readKeys(); if(expedition&&run.s.exhausted)input.run=false; if(drone.on) updateDrone(dt); else updatePlayer(dt); }
  else idleCamera(dt);
  const t=U.uTime.value;
  for(const c of coins){ if(c.got) continue; c.group.rotation.y=t*2+c.phase;
    if(c.buoy) c.y=waterHeight(c.x,c.z)+1.9; c.group.position.y=c.y+Math.sin(t*2.2+c.phase)*.09; }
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
  nature.update(dt,t);leviathan.update(dt,t);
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
  [172,-626,0,.005],[439,-776,.657,.118],[-2080,-779,0,-.07],[2080,-1350,.6,.15],[1510,1297,-.39,-.26],[pineTrail(-1110),-1110,.46,.1],[talonTrail(1320),1320,.67,.08],[150,106,Math.PI,-.05]
];
let selectedLanding=3;
$('landings').selectedIndex=3;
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
const audioFrame={};
function loop(now){
  requestAnimationFrame(loop);
  if(document.hidden)return;
  const raw=(now-(last||now))/1000; last=now;
  const dt=clamp(raw,1/240,1/20);
  if(settingsOpen||paused||run.s.over){last=now;return;}
  step(dt); render(); updateHUD(dt);
  meter.step(raw);adjustResolution(raw,dt);
  audioFrame.coast=coastD(camera.position.x,camera.position.z);
  audioFrame.time=U.uTime.value;audioFrame.ski=player.mode==='ski';
  audioFrame.speed=audioFrame.ski?jet.speed:0;audioFrame.under=player.under;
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
function showGame(){
  $('start').hidden=true; $('hud').hidden=false;
  if(IS_TOUCH){ $('touch').hidden=false; document.body.classList.add('touch'); }
  audio.init(); soundLabel();
  canvas.focus(); if(!IS_TOUCH) lockMouse();
}
function start(){
  if(begun){ paused=false;last=0;showGame();return; }
  begun=true; game.started=true;
  const [x,z,yaw,pitch]=landings[selectedLanding];
  player.pos.set(x,landingHeight(x,z),z);
  player.yaw=yaw; player.pitch=pitch; hurry=3;
  $('landings').hidden=true; $('openOptions').hidden=true;$('modeBar').hidden=true;
  if(expedition){run.begin();$('bHelp').textContent='Pause';showGame();return}
  showGame(); toast((expedition||options.primeval)?'Explore the wilds':'Find the 12 doubloons',3.5);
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

function ready(){
if(TEST){
  window.__palm={run,nature,player,
    buffer:()=>[viewW,viewH,renderer.domElement.width,renderer.domElement.height],
    benchmarkMode(native,scale=1){options.native=native;renderScale=scale;resize()},
    step(n,dt){ for(let i=0;i<n;i++){ step(dt||1/30); if(game.started) updateHUD(dt||1/30); } },
    render,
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
$('play').textContent=expedition?'Begin survival':'Explore island'; $('play').disabled=false;
}
for(const kind of ['grass']){ const v=parseFloat(store.get(kind)); setAmount(kind, TEST&&TEST[kind]!==undefined ? TEST[kind] : (Number.isFinite(v)?v:.75)); }
forest.setDensity(TEST&&TEST.trees!==undefined ? TEST.trees : .7);
/* the impostor cards are photographs of the trees, so wait for the leaf textures */
Promise.all([nature.ready,...assetReady,preparePlants(),refreshSurfaces()]).then(()=>{ if(groundSource)gpuTextures.dispose(); bakeImpostors(); ready(); }).catch(e=>fatal('Could not build the island: '+e.message));
