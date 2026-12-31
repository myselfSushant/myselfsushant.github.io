'use strict';
const $ = id => document.getElementById(id);
const TEST = window.__TEST || null;
let expedition=false;
function fatal(msg){ const p=$('play'); p.textContent=msg; p.disabled=true; throw new Error(msg); }
if(!window.THREE) fatal('The 3D library could not load. Check your connection and reload.');

const TAU = Math.PI*2;
const clamp = (v,a,b)=> v<a?a : v>b?b : v;
const lerp = (a,b,t)=> a+(b-a)*t;
const smooth = (a,b,x)=>{ const t=clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); };
const V3 = (x,y,z)=> new THREE.Vector3(x,y,z);
const lin = hex => new THREE.Color(hex).convertSRGBToLinear();
const IS_TOUCH = matchMedia('(pointer: coarse)').matches;
const store = {
  get(k){ try{ return localStorage.getItem('palmcay.'+k); }catch(e){ return null; } },
  set(k,v){ try{ localStorage.setItem('palmcay.'+k, v); }catch(e){} }
};

function rng(seed){
  return ()=>{ seed=(seed+0x6D2B79F5)|0; let t=Math.imul(seed^(seed>>>15), 1|seed);
    t=(t+Math.imul(t^(t>>>7), 61|t))^t; return ((t^(t>>>14))>>>0)/4294967296; };
}
const hash3 = (x,y,z)=>{ let h=(Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(z,1440662683))|0;
  h=Math.imul(h^(h>>>13),1274126177); return ((h^(h>>>16))>>>0)/4294967296; };
function vnoise(x,y,period){
  const xi=Math.floor(x), yi=Math.floor(y), xf=x-xi, yf=y-yi;
  let x0=xi,x1=xi+1,y0=yi,y1=yi+1;
  if(period){
    x0=((xi%period)+period)%period;x1=((x1%period)+period)%period;
    y0=((yi%period)+period)%period;y1=((y1%period)+period)%period;
  }
  const a=hash3(x0,y0,0), b=hash3(x1,y0,0), c=hash3(x0,y1,0), d=hash3(x1,y1,0);
  const u=xf*xf*(3-2*xf), v=yf*yf*(3-2*yf);
  return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;
}
function fbm(x,y,oct,period){
  let s=0, a=0.5, f=1, n=0;
  for(let i=0;i<oct;i++){ s+=a*vnoise(x*f+i*17.3*(period?0:1), y*f+i*9.1*(period?0:1), period?period*f:0); n+=a; a*=0.5; f*=2; }
  return s/n;
}
function noise3(x,y,z){
  const xi=Math.floor(x), yi=Math.floor(y), zi=Math.floor(z);
  const s=t=>t*t*(3-2*t), u=s(x-xi), v=s(y-yi), w=s(z-zi);
  const h=(i,j,k)=>hash3(xi+i,yi+j,zi+k);
  return lerp(lerp(lerp(h(0,0,0),h(1,0,0),u), lerp(h(0,1,0),h(1,1,0),u), v),
              lerp(lerp(h(0,0,1),h(1,0,1),u), lerp(h(0,1,1),h(1,1,1),u), v), w);
}

/* ---------- renderer ---------- */
let renderer;
try{
  renderer = new THREE.WebGLRenderer({canvas:$('gl'), antialias:false, powerPreference:'high-performance', preserveDrawingBuffer:!!TEST&&!TEST.benchmark});
}catch(e){ fatal('This game needs WebGL 2. Try a current Chrome, Edge, Firefox or Safari.'); }
if(!renderer.capabilities.isWebGL2) fatal('This game needs WebGL 2. Try a current Chrome, Edge, Firefox or Safari.');
const HAS_FLOAT = !!renderer.extensions.get('EXT_color_buffer_float');
if(!HAS_FLOAT) renderer.extensions.get('EXT_color_buffer_half_float');
renderer.outputEncoding = THREE.LinearEncoding;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());

const QUALITY = [
  {name:'Low',    tk:.85, pr:0.7,  fft:128, refl:0,    shadow:1024, msaa:0, grass:0.35, caustic:256, cgrid:128, ripple:192, deform:512,  ao:0, rays:0, far:0.7},
  {name:'Medium', tk:1.1, pr:1.0,  fft:128, refl:0.4,  shadow:2048, msaa:2, grass:0.65, caustic:512, cgrid:192, ripple:256, deform:768,  ao:0, rays:1, far:0.85},
  {name:'High',   tk:1.35, pr:1.5,  fft:256, refl:0.5,  shadow:renderer.capabilities.maxTextureSize>=4096?4096:2048, msaa:4, grass:1,    caustic:512, cgrid:256, ripple:384, deform:1024, ao:1, rays:1, far:1}
];
let qualityIndex = store.get('quality')!==null ? clamp(+store.get('quality')|0,0,2) : (IS_TOUCH?1:2);
if(TEST && TEST.quality!==undefined) qualityIndex = TEST.quality;
const switches=[
 ['World',[['primeval','Prehistoric mode',9],['dinosaurs','Dinosaurs & flying reptiles',1],['wildlife','Insects & animal reactions',1],['ambience','Spatial nature sounds',1]]],
 ['Vegetation & terrain',[['grass','Grass blades',0],['groves','Ferns, vines & wildflowers',1],['tracks','Tracks & interactive foliage',1],['detail','Scanned materials, mud & dew',1],['distance','Extended draw distance',2]]],
 ['Lighting & water',[['shadows','Sun shadows',1],['cascade','Cascaded shadows',2],['bounce','Screen-space bounce light',2],['clouds','Moving cloud shade',1],['mist','Ground mist & light shafts',1],['mirror','Water reflections',1],['ssr','Screen-space reflections',2],['spray','Ocean spray & drifting pollen',1]]],
 ['Display',[['fast','High refresh · reduced effects',9],['native','Native resolution in High refresh',9],['taa','Temporal anti-aliasing',1],['adapt','Eye adaptation & filmic color',1],['bloom','Bloom',1],['dynamic','Adaptive resolution',0]]]
];
function preset(q,prev={}){
 const o={};for(const [,rows] of switches)for(const [key,,min] of rows)o[key]=q>=min;
 o.primeval=true;
 if(q===0)o.dinosaurs=prev.dinosaurs!==false;
 return o;
}
function daylight(q=2){
 return {...preset(q),daylight:true,shadows:true,cascade:false,bounce:false,mist:false,ssr:false,mirror:false,bloom:false,taa:true,adapt:true,dynamic:IS_TOUCH,dinosaurs:true};
}
let options=preset(qualityIndex),settingsOpen=false,renderScale=1;
try{if(!TEST)Object.assign(options,JSON.parse(store.get('environmentV3')||'{}'))}catch{}
options.primeval=true;
if(TEST||store.get('longGrassFauna')===null)options.dinosaurs=true;
else options.dinosaurs=store.get('longGrassFauna')==='on';
if(!TEST&&!IS_TOUCH&&store.get('motionPreset')===null){
  qualityIndex=2;options=daylight();
}
if((TEST&&TEST.quality===2&&!TEST.full)||(!TEST&&IS_TOUCH&&store.get('motionPreset')===null))options=daylight(qualityIndex);
if(TEST?.fast)options={...preset(0),fast:true,native:!!TEST.native,dinosaurs:true};
const Q=()=>{const v=QUALITY[qualityIndex];return {...v,pr:v.pr*renderScale,msaa:options.taa?0:v.msaa,shadow:options.daylight&&!options.cascade?(IS_TOUCH?1024:2048):options.cascade?Math.min(v.shadow,2048):v.shadow,ao:options.bounce?1:0,refl:options.mirror?(v.refl||.3):0,grass:options.grass?(qualityIndex===0?.19:v.grass):0}};
const visual={uJitter:{value:0},uFine:{value:0},uCloudTime:{value:0},uCloudAmount:{value:0},uContact:{value:new THREE.Vector3()},uDew:{value:0},uTracksActive:{value:0}};



const scene = new THREE.Scene();
const fxScene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, 1, 0.3, 14000);
camera.rotation.order = 'YXZ';
camera.layers.enable(1);   // layer 1: things that are not mirrored in the water

/* uniforms shared by every custom shader */
const U = {
  uTime:{value:0}, uWindT:{value:0},
  uSunDir:{value:V3(0,1,0)},
  uSunCol:{value:new THREE.Color(1,1,1)},
  uAmbient:{value:new THREE.Color(0.4,0.5,0.6)},
  uNight:{value:0},
  uNoise:{value:null},
  uHeightTex:{value:null},
  uHOrigin:{value:new THREE.Vector2()},
  uCaustic:{value:null},
  uWind:{value:new THREE.Vector2(0.8,0.6)},
  uA2C:{value:1},
  uFarSun:{value:null}, uFarRect:{value:V3(0,0,0)}, uFarNear:{value:48}
};
/* Shadows of trees too far off for the shadow map are painted into a map of the ground (f_xforest)
   and taken out of the sunlight here, so they lie on whatever surface is there and cannot float. */
THREE.ShaderChunk.lights_pars_begin+=`
#ifdef USE_FARSUN
uniform float uCloudTime,uCloudAmount;uniform sampler2D uFarSun; uniform vec3 uFarRect; uniform float uFarNear;
float farSunLight(){
  vec3 w=cameraPosition-vViewPosition*mat3(viewMatrix);
  vec2 uv=(w.xz-uFarRect.xy)*uFarRect.z, e=abs(uv-.5);
  float d=distance(w.xz,cameraPosition.xz);
  vec2 p=w.xz*.037-uCloudTime*vec2(.062,.048);
  float rolling=sin(p.x+sin(p.y*1.9))*.51+sin(p.y+cos(p.x*1.35))*.29+sin(dot(p,vec2(2.3,-2.7)))*.20;
  return (1.-uCloudAmount*smoothstep(.05,.76,rolling))*(1.-texture2D(uFarSun,uv).r*smoothstep(uFarNear*.57,uFarNear*.92,d)*(1.-smoothstep(.44,.5,max(e.x,e.y))));
}
#endif
`;
THREE.ShaderChunk.lights_fragment_begin=THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, geometry, directLight );',`getDirectionalLightInfo( directionalLight, geometry, directLight );
    #if NUM_DIR_LIGHTS == 2
      #if UNROLLED_LOOP_INDEX == 0
        directLight.color*=smoothstep(9.,16.,length(vViewPosition));
      #else
        directLight.color*=1.-smoothstep(9.,16.,length(vViewPosition));
      #endif
    #endif
		#ifdef USE_FARSUN
		directLight.color *= farSunLight();
		#endif`);
THREE.ShaderChunk.lights_fragment_begin=THREE.ShaderChunk.lights_fragment_begin.replace(
  /directLight\.color \*= [^\n]*getShadow\( directionalShadowMap[^\n]*;/,
  line=>'{'+line.replace('directLight.color *=','float localVisibility =')+`
    #ifdef USE_FARSUN
      float receiverD=length((vViewPosition*mat3(viewMatrix)).xz);
      localVisibility=mix(localVisibility,1.,smoothstep(uFarNear*.57,uFarNear*.92,receiverD));
    #endif
    directLight.color *= localVisibility;}`);
THREE.ShaderChunk.lights_fragment_begin='vec3 leafSun=vec3(0.);\n'+THREE.ShaderChunk.lights_fragment_begin.replace(
  /(getDirectionalLightInfo\( directionalLight,[\s\S]*?)(RE_Direct\( directLight, geometry, material, reflectedLight \);)/,
  '$1leafSun+=directLight.color;\n$2');
const farShaded = m => {
  const key=m.customProgramCacheKey(), prev=m.onBeforeCompile;
  m.defines=Object.assign(m.defines||{}, {USE_FARSUN:''});
  m.onBeforeCompile=function(sh,r){ prev.call(this,sh,r); Object.assign(sh.uniforms,visual,{uFarSun:U.uFarSun, uFarRect:U.uFarRect, uFarNear:U.uFarNear}); };
  m.customProgramCacheKey=()=>key+'|far';
  return m;
};
/* where the grass grows, shared by the blades and the ground under them */
/* noise worked out on the fly: unlike a texture it never repeats */
const NOISE_GLSL = `
#ifndef HAS_VNOISE
#define HAS_VNOISE
float vhash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(vhash(i),vhash(i+vec2(1.,0.)),f.x), mix(vhash(i+vec2(0.,1.)),vhash(i+vec2(1.,1.)),f.x), f.y); }
float vfbm(vec2 p){ mat2 m=mat2(1.6,1.2,-1.2,1.6); vec2 q=m*p+vec2(11.3,4.7); return vnoise(p)*.55+vnoise(q)*.3+vnoise(m*q+vec2(5.1,9.2))*.15; }
vec2 vwarp(vec2 p){ return vec2(vnoise(p), vnoise(p+vec2(19.7,7.3)))-.5; }
#endif
`;
const GRASS_GLSL = NOISE_GLSL + `
float grassCover(vec2 p, float coast){
  float n=vfbm(p*.033), m=vfbm(p*.13+31.);
  return smoothstep(16.,21.,coast+(n-.5)*7.)*smoothstep(.17,.31,m*.6+n*.4);
}
/* how well grass is doing: 1 in open meadow, falling over many metres toward sand, bare ground and deep shade */
float grassLush(vec2 p, float coast, float forest){
  p=mat2(.86,.51,-.51,.86)*p+1.45*vwarp(p*.28);
  float n=vfbm(p*.033), m=vfbm(p*.13+31.), rag=(vnoise(p*.35)-.5)*.14+(vnoise(p*1.3)-.5)*.08;
  return smoothstep(14.,28.,coast+(n-.5)*9.+rag*24.+2.6*(m-.5)) * mix(.6,1.,smoothstep(.08,.40,m*.6+n*.4+rag*.4)) * (1.-.5*smoothstep(.03,.46,forest+rag));
}
`;

const aoSpots = [];   // soft contact shade, baked once
const culled = [];    // {mesh, far}: hidden when out of range

/* ---------- the archipelago: a main island and a chain of cays, about 10 km² of land ---------- */
const SEABED = -22;
const ISLAND_R = 105;            // the home cove keeps its original shape
function angDiff(a,b){ let d=(a-b)%TAU; if(d>Math.PI) d-=TAU; if(d<-Math.PI) d+=TAU; return d; }
function coastRadius(a){
  let r = ISLAND_R*(1 + 0.16*Math.sin(2*a+0.6) + 0.09*Math.sin(3*a+2.1) + 0.045*Math.sin(7*a+4.0));
  r *= 1 - 0.34*Math.exp(-Math.pow(angDiff(a,Math.PI*0.5)/0.42,2));   // the bay
  return r;
}
const ISLET = {x:148, z:104, r:13};
/* centre, half widths, turn, height of the middle, houses */
const ISLES = [
  {name:'Talon Head', x:1510,z:1140,rx:238,rz:202,rot:0,hill:9},
  {name:'Palm Cay',       x:-60,   z:-1180, rx:1350, rz:1180, rot:0,    hill:40},
  {name:'Conch Cay',      x:250,   z:470,   rx:190,  rz:125,  rot:.35,  hill:2,  houses:9},
  {name:'Harbour Island', x:-960,  z:400,   rx:400,  rz:230,  rot:-.35, hill:12, houses:14},
  {name:'Lantern Rock',   x:-330,  z:860,   rx:120,  rz:100,  rot:0,    hill:14, lighthouse:true},
  {name:'The Sisters',    x:850,   z:900,   rx:220,  rz:160,  rot:.9,   hill:5,  houses:5},
  {name:'Stocking Cay',   x:1600,  z:250,   rx:400,  rz:250,  rot:-.7,  hill:10, houses:7},
  {name:'Pine Cay',       x:2080,  z:-1350, rx:520,  rz:640,  rot:.3,   hill:22},
  {name:'Mangrove Cay',   x:-2080, z:-800,  rx:470,  rz:690,  rot:-.2,  hill:7},
  {name:'North Caicos',   x:-1100, z:-2900, rx:560,  rz:330,  rot:.25,  hill:14},
  {name:'Little Exuma',   x:760,   z:-2830, rx:420,  rz:290,  rot:-.5,  hill:9,  houses:5},
  {name:'Sandbar',        x:-190,  z:330,   rx:62,   rz:22,   rot:.5,   hill:0},
  {name:'Gull Cay',       x:-600,  z:1250,  rx:75,   rz:55,   rot:.2,   hill:2},
  {name:'Egg Cay',        x:420,   z:1300,  rx:65,   rz:48,   rot:-.4,  hill:1},
  {name:'Ragged Cay',     x:-1650, z:950,   rx:150,  rz:95,   rot:.7,   hill:4},
  {name:'Iguana Cay',     x:1250,  z:-2250, rx:120,  rz:95,   rot:0,    hill:6}
];
for(const s of ISLES){
  s.c=Math.cos(s.rot); s.s=Math.sin(s.rot); s.R=Math.max(s.rx,s.rz);
  s.amp=Math.min(Math.min(s.rx,s.rz)*.85, 270);
}
/* metres inland (+) or out to sea (-); also notes which island is nearest */
let lastIsle=null;
function coastDistRaw(x,z){
  let d=-320; lastIsle=null;
  const n9=(fbm(x*0.035+9, z*0.035-4, 3)-0.5)*9;
  if(x>-430&&x<430&&z>-430&&z<430) d=Math.max(d, coastRadius(Math.atan2(z,x)) - Math.hypot(x,z) + n9);
  let warp=99;
  for(let k=0;k<ISLES.length;k++){
    const s=ISLES[k], dx=x-s.x, dz=z-s.z, m=s.R+330;
    if(dx>m||dx<-m||dz>m||dz<-m) continue;
    const u=dx*s.c+dz*s.s, v=dz*s.c-dx*s.s, len=Math.sqrt(u*u+v*v), a=u/s.rx, b=v/s.rz, q=Math.sqrt(a*a+b*b);
    let e = q>1e-3 ? len/q-len : Math.min(s.rx,s.rz);
    if(e+s.amp*.6+5<d) continue;
    if(warp===99) warp=(fbm(x*.0046+3, z*.0046+7, 4)-.5)*2;
    /* the wobble fades near the home cove so that beach stays as drawn */
    const hx=x, hz=z-30, calm=smooth(150,520,Math.sqrt(hx*hx+hz*hz));
    if(k===0){
      const head=fbm(dx*.012+9,dz*.012,3)-.5;
      // Broad windward shoulder, two wave-cut coves and a tapering eastern spit.
      const shelf=Math.exp(-(((dx-191)/119)**2+((dz+49)/83)**2));
      const notch=Math.exp(-(((dx-139)/63)**2+((dz-137)/89)**2));
      const inlet=Math.exp(-(((dx+173)/79)**2+((dz+97)/67)**2));
      const shore=e+head*56+warp*38+56*shelf-68*notch-54*inlet+10*Math.sin(dx*.019+dz*.014);
      const spine=(1-smooth(47,123,Math.abs(dx)))*smooth(91,176,dz);
      e=lerp(shore+n9*.79,e+n9*1.8+head*86+warp*55+13*Math.sin(dx*.041+dz*.022),spine);
    } else if(s.R<=220){
      // Keep the cay cores and house sites. Blend short-wave noise into wider tidal bends.
      const axis=u/s.rx,side=v/s.rz;
      const drift=Math.sin(axis*2.9+k*.73)*side-.48*Math.sin(side*3.7+k);
      const edge=1.-smooth(.18,.78,Math.abs(e)/s.rz);
      const base=warp*s.amp*calm+n9;
      const sculpt=warp*s.amp*.51*calm+n9*.46+clamp(drift,-1,1)*s.rz*.18;
      e+=lerp(base,sculpt,edge);
    } else e += warp*s.amp*calm + n9;
    if(e>d){ d=e; lastIsle=s; }
  }
  const ix=x-ISLET.x,iz=z-ISLET.z,rad=Math.hypot(ix,iz);
  let di=ISLET.r-rad;
  if(rad<49){
    // A curved sand spit. The distance field is shared by land, swash and the map.
    const along=.86*ix+.51*iz,cross=.86*iz-.51*ix;
    const bend=.020*along*along-2.4+.6*Math.sin(along*.23);
    const width=10.9-3.8*smooth(-6,23,along);
    const tip=width*(1-Math.hypot((along-2)/24,(cross-bend)/width));
    di=lerp(tip+.86*(fbm(x*.122,z*.115,2)-.5),di,smooth(30,49,rad));
  }
  return d>di?d:di;
}
// Spring run. The grade, cross-section, wet soil and water use the same survey.
// Wide-scale valley axis. Small bends are cut into this line rather than
// translating the surrounding hills each time the channel changes direction.
function valleyX(v){
  return .072*v+157*smooth(140,424,v)+62*smooth(402,666,v);
}
function riverCentre(v){
  return valleyX(v)+5.6*Math.sin(.078*v)+2.9*Math.sin(.142*v-.8)+.83*Math.sin(.369*v+.57)+.28*Math.sin(.74*v);
}
function runWidth(v){
  return (1.37+.29*Math.sin(.33*v)+.15*Math.cos(.77*v)+.8*(1-smooth(0,4,Math.abs(v-5)))+
    .62*(1-smooth(0,8,Math.abs(v-44)))+1.38*smooth(127,139,v)*(1-smooth(141,153,v))+.44*smooth(142,220,v)+.31*Math.sin(.095*v)*smooth(151,173,v)+1.83*smooth(605,648,v))*
    (.76+.24*smooth(-6,2,v));
}
function runLevel(v){
  if(v>140){
    const t=clamp((v-140)/504,0,1);
    return 9.974-7.564*t-.42*smooth(160,165,v)-.58*smooth(225,231,v)
      -.56*smooth(328,333,v)-.4*smooth(462,468,v)-.38*smooth(567,573,v);
  }
  return 19.1-.047*clamp(v,-8,128)-.69*smooth(-4,-1,v)-.55*smooth(1,3,v)
    -.51*smooth(21,24,v)-.38*smooth(39,41,v)-.67*smooth(70,74,v)-.31*smooth(99,102,v);
}
function runMargin(x,z){
  if(x<390||x>721||z< -811||z> -149||Math.abs(x-385-(z+800)*.49)>74)return 100;
  const v=z+800;
  const dx=x-420-riverCentre(v),margin=Math.abs(dx)-runWidth(v);
  if(margin>4)return margin;
  const bank=Math.sign(dx)*(.25*Math.sin(v*.078)+.19*Math.sin(v*.142-.8));
  return Math.max(-7-v,v-649,margin-bank+.31*Math.sin(v*.73+x*.59)+.24*Math.cos(v*.38-x*1.52));
}
function pineTrail(z){const v=z+1350;return 2080+23*Math.sin(v*.032)+v*.23}
function talonTrail(z){return 1456+17*Math.sin(z*.043)+.16*(z-1300)}
function heightRaw(x,z,d,isle){
  let h;
  if(d<0){
    const o=-d;
    if(o<12) h = -0.11*o;
    else if(o<42) h = -1.32 - (o-12)*0.11;
    else{
      /* the wide, pale banks between the cays, then the drop into blue water */
      const bank = -4.62 - 1.4*smooth(42,110,o) + (fbm(x*.017+1,z*.017+2,3)-.5)*5*smooth(42,90,o);
      h = o>135 ? lerp(bank, SEABED, smooth(135,290,o)) : bank;
    }
    if(o>14&&o<52) h += smooth(14,22,o)*(1-smooth(40,52,o))*(fbm(x*0.14,z*0.14,4)-0.5)*3.2;
    if(o>3&&o<160) h += (fbm(x*0.06+3,z*0.06,3)-0.5)*0.5*smooth(3,12,o);
    if(h>-.02 && o>1) h=-.02-(h+.02)*.2;
  }else{
    h = d<20 ? d*0.095 : 1.9 + (d-20)*0.11*smooth(20,34,d);
    if(d>12&&d<30) h += smooth(12,19,d)*(1-smooth(22,30,d))*(fbm(x*0.12,z*0.12,3)-0.42)*1.1;
    if(d>30){
      const up = smooth(30,72,d);
      h = lerp(h, 3.2 + fbm(x*0.028+5,z*0.028+1,4)*7, up);
      if(x>-130&&x<100&&z>-130&&z<90) h += 13*Math.exp(-((x+18)*(x+18)+(z+22)*(z+22))/(2*24*24))*up;
      if(isle&&isle.hill&&isle!==ISLES[0]&&isle!==ISLES[6]&&d>120) h += isle.hill*smooth(120,120+isle.R*.55,d)*Math.max(0,fbm(x*.0062+11,z*.0062+5,4)*2.6-.75);
    }
  }
  if(Math.abs(x-148)<31&&Math.abs(z-104)<31&&d>0){
    const along=(x-148)*.86+(z-104)*.51;
    const ridge=1.-smooth(2,17,Math.abs(along+3));
    h=.093*d+(.42+.36*ridge+.18*(fbm(x*.11,z*.13,2)-.5))*smooth(0,9,d);
  }
  // Cut a narrow channel from a hillside seep through a pool and down to the tidal inlet.
  if(d>0){
    const v=z+800;
    if(x>310&&x<820&&v>-111&&v<663&&Math.abs(x-385-v*.49)<160){
      const dx=x-420-riverCentre(v),w=runWidth(v);
      const n=fbm(x*.42,z*.42,2)-.5, bank=fbm(x*.097,z*.106,3)-.5;
      // Erode one side of each bend and leave a shallow shelf on the inside.
      const side=Math.sign(dx),curve=Math.sin(.078*v)*.56+Math.sin(.142*v-.8)*.44;
      const cut=side*curve;
      const edge=Math.max(Math.abs(dx)-w+clamp(n*1.14+bank*.42-.42*cut,-.55,.54),-7-v,v-659);
      const trunk=Math.hypot(x-422-valleyX(v),Math.max(0,-v-5,v-652));
      const terrace=lerp(Math.max(0,edge),trunk,smooth(3,29,trunk));
      const rise=(.13-.087*smooth(465,642,v))*terrace+.32*Math.max(-v-6,0)*(1-smooth(0,30,-v));
      const pool=.255+.145*smooth(1.4,2.4,w)+.095*cut+.14*bank+.044*Math.sin(v*.81);
      const floor=runLevel(v)-pool+(pool+.17)*smooth(-1.12+.36*cut,.64-.21*cut,edge)+rise+n*.19+
        bank*1.08*smooth(.2,5,edge)+5.2*(fbm(x*.035,z*.035,3)-.5)*smooth(3,22,terrace);
      // Leave clearance across the diagonal of each 1 m terrain cell at a riffle.
      const clearance=(1-smooth(.52,1.19,Math.abs(dx-.26*curve)))*smooth(-7,-5,v)*(1-smooth(645,651,v));
      const scour=lerp(floor,Math.min(floor,runLevel(v)-.18+.075*n-.042*curve),clearance);
      const blend=1-smooth(8,91-53*smooth(350,623,v),terrace);
      const beach=smooth(585,635,v);
      h=lerp(h,lerp(scour,Math.min(h,scour),beach),blend*(1-smooth(648,662,v)));
    }
    if(Math.abs(x+2080)<245 && Math.abs(z+800)<235){
      const r=Math.hypot(x+2080,z+800);
      const banks=fbm(x*.051,z*.051,3);
      const mud=(banks-.45)*3.8-.22+1.32*smooth(8,22,r)-1.2*smooth(31,46,r);
      h=lerp(h,mud,1-smooth(100,202,r));
    }
    if(isle===ISLES[0]){
      // A tilted shelf cut by gullies and fractured headlands above the swell.
      const u=x-1510,v=z-1140;
      const joint=fbm(u*.029+3,v*.027,3),erosion=fbm(u*.008,v*.011+8,3);
      // A wave-cut foot and three offset beds. Their widths and dip vary
      // along the coast and converge into the protected inlet.
      const ramp=(1-smooth(9,58,Math.abs(x-talonTrail(z))))*smooth(1100,1190,z);
      const split=fbm(u*.083+19,v*.074-17,3)-.5;
      const cleft=1-smooth(.012,.095,Math.abs(joint-.53));
      const foot=smooth(0,4.4+5*joint,d);
      const shelter=smooth(.21,.77,erosion*.63+.37*(.5+.5*Math.sin(u*.017-v*.022)));
      const valley=Math.exp(-(((u-114)/64)**2+((v-112)/97)**2));
      const toe=1.-smooth(11,104,d);
      const band=d*(1.-(.44*shelter+.24*valley)*toe)+foot*(split*3.6+5*(joint-.5)-2.4*cleft);
      const low=smooth(1.6,6.4+5*erosion,band);
      const mid=smooth(7+4*joint,14+6*joint,band+1.8*split);
      const cap=smooth(14+7*erosion,24+9*erosion,band-2*split);
      const rim=1-smooth(17,43,d);
      const debris=fbm(.23*u,.21*v,2)-.5;
      const relief=foot*rim*(2.4*split+2.6*(joint-.5)-2.*cleft+1.27*debris);
      const top=Math.max(.095*d*rim,foot*(2.5+3*joint)+low*(9+6*erosion)+mid*(6+7*joint)
         +cap*(9+9*erosion+.016*u+.018*(110-v))+relief);
      const ridge=13*Math.exp(-(((u+54)/122)**2+((v+59)/71)**2));
      const bench=1.-smooth(5,86,d);
      const back=1.-smooth(19,85,Math.abs(u-6))*smooth(67,134,v);
      const eased=top*(1.-bench*(.18+.45*shelter)-valley*.34)+ridge*smooth(12,92,d)+5*(erosion-.5)*foot;
      const weathered=lerp(Math.max(.07*d*rim,eased),top,back*smooth(69,148,v)*.82);
      h=lerp(weathered,Math.min(d*.245,1.4+39*smooth(0,180,1344-z))+.12*Math.sin(z*.16)*foot,ramp);
    }
    const px=x-2080,pz=z+1350;
    if(isle===ISLES[6] && d>0){
      const warp=fbm(px*.0061+17,pz*.0052,3)-.5;
      const basin=fbm(px*.003,pz*.004+11,3);
      const a=px-.41*pz,b=pz+.41*px+warp*82+27*Math.sin(a*.011);
      const spine=1-smooth(0,184,Math.abs(b));
      const spur=1-smooth(0,107,Math.abs(a+.66*b-58));
      const mass=1-smooth(167,425,Math.hypot(px*.84,pz)+warp*80);
      const fault=b+.25*a+21*warp;
      const shelf=smooth(-45,-16,fault)*(1-smooth(36,53,fault));
      const ridge=mass*(9+Math.max(32*spine,23*spur)+8*shelf+warp*14+10*(basin-.5));
      const apron=smooth(7,61,d);
      const valley=5+9*basin+4*warp+1.9*(fbm(x*.024,z*.024,2)-.5);
      h=lerp(h,valley+ridge,apron);
      const trail=(1-smooth(5,58,Math.abs(x-pineTrail(z))))*smooth(-62,0,pz)*(1-smooth(218,337,pz));
      h=lerp(h,10+40*smooth(0,270,254-pz)+.32*Math.sin(pz*.046),trail*apron);
    }
    if(Math.abs(x-172)<125&&Math.abs(z+650)<125) h=lerp(h,6+.012*(z+650)+fbm(x*.019,z*.019,3)*2,1-smooth(46,88,Math.hypot(x-172,z+650)+42*(fbm(x*.023,z*.023,2)-.5)));
  }
  if(isle===ISLES[0]&&d<=0&&d>-34){
    const ramp=(1-smooth(7,41,Math.abs(x-talonTrail(z))))*smooth(1140,1175,z);
    h=lerp(h,lerp(-5.6,-.12,smooth(-4,0,d)),(1-ramp)*smooth(-34,-12,d));
  }
  return h;
}

/* cleared ground around houses and along village paths, looked up through a coarse grid */
const yards = new Map();
function addYard(x,z,r){
  const y={x,z,r};
  for(let j=Math.floor((z-r-6)/32); j<=Math.floor((z+r+6)/32); j++)
  for(let i=Math.floor((x-r-6)/32); i<=Math.floor((x+r+6)/32); i++){
    const k=i*4096+j; let l=yards.get(k); if(!l) yards.set(k,l=[]); l.push(y);
  }
}
const yardsAt = (x,z)=>yards.get(Math.floor(x/32)*4096+Math.floor(z/32));
function yardAt(x,z){ if((expedition||options.primeval)) return 0;
  const l=yardsAt(x,z); if(!l) return 0;
  let v=0;
  for(const y of l){ const dx=x-y.x, dz=z-y.z, m=y.r+2; if(dx>m||dx<-m||dz>m||dz<-m) continue; const k=1-smooth(y.r-1.6,y.r+1.2,Math.sqrt(dx*dx+dz*dz)); if(k>v) v=k; }
  return v;
}
function yardBlocks(x,z,pad){ const l=yardsAt(x,z); return !!l && l.some(y=>Math.hypot(x-y.x,z-y.z)<y.r+pad); }
/* ---------- a detailed 1 m height window that follows the player ---------- */
// Both terrain and the sliding grass field request the same integer samples.
 // Store exact coast distance for forestAt. Heights enter Float32 buffers in both consumers.
 const gridBits=IS_TOUCH?9:10,gridEdge=1<<gridBits,gridMask=gridEdge-1;
 const gridD=new Float64Array(gridEdge*gridEdge),gridH=new Float32Array(gridEdge*gridEdge),gridTag=new Int32Array(gridEdge*gridEdge).fill(-1);
 const sampleTag=(x,z)=>((x>>gridBits)+32768)*65536+((z>>gridBits)+32768)|0;
 function gridSample(x,z){
   const index=((z&gridMask)<<gridBits)|(x&gridMask);
   const tag=sampleTag(x,z);
   if(gridTag[index]!==tag){
     const d=coastDistRaw(x,z);
     gridD[index]=d;gridH[index]=heightRaw(x,z,d,lastIsle);gridTag[index]=tag;
   }
   return index;
 }
// Prefetch only the leading edge of the moving terrain window. A miss always
// computes the exact same sample immediately, even without Worker support.
const terrainAhead=(()=>{
 let worker=null,failed=IS_TOUCH||typeof Worker==='undefined';
 const pending=new Set(),stats={sent:0,ready:0,late:0};
 let lx=NaN,lz=NaN,cx=0,cz=0;
 function generate(){
   self.onmessage=({data:[x,z,key]})=>{
     const D=new Float64Array(1024),H=new Float32Array(1024);
     for(let j=0;j<32;j++)for(let i=0;i<32;i++){
       const d=coastDistRaw(x+i,z+j),k=j*32+i;
       D[k]=d;H[k]=heightRaw(x+i,z+j,d,lastIsle);
     }
     postMessage({D,H,x,z,key},[D.buffer,H.buffer]);
   };
 }
 function stop(){if(worker)worker.terminate();pending.clear();failed=true;worker=null}
 function start(){
   const code='const TAU=Math.PI*2,SEABED='+SEABED+',ISLAND_R='+ISLAND_R+',ISLET='+JSON.stringify(ISLET)+',ISLES='+JSON.stringify(ISLES)+
     ',clamp='+clamp+',lerp='+lerp+',smooth='+smooth+',hash3='+hash3+';let lastIsle=null;\n'+
     [vnoise,fbm,angDiff,coastRadius,coastDistRaw,valleyX,riverCentre,runWidth,runLevel,pineTrail,talonTrail,heightRaw,generate].join('\n')+'\ngenerate();';
   const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
   try{worker=new Worker(url)}catch{stop();return}finally{URL.revokeObjectURL(url)}
   worker.onerror=stop;
   worker.onmessage=({data:{D,H,x,z,key}})=>{
     pending.delete(key);
     if(Math.abs(x+16-cx)>435||Math.abs(z+16-cz)>435){stats.late++;return}
     const tag=sampleTag(x,z);
     for(let j=0;j<32;j++){
       const k=(((z+j)&gridMask)<<gridBits)|(x&gridMask);
       gridD.set(D.subarray(j*32,j*32+32),k);gridH.set(H.subarray(j*32,j*32+32),k);
       gridTag.fill(tag,k,k+32);
     }
     stats.ready++;
   };
 }
 function plan(x,z){
   if(failed)return;
   cx=x;cz=z;
   const dx=x-lx,dz=z-lz,dist=Math.hypot(dx,dz);
   if(dist<9)return;
   lx=x;lz=z;
   if(!(dist<90))return;
   if(!worker)start();
   if(!worker||pending.size>=30)return;
   const ax=dx/dist,az=dz/dist;
   const jobs=[];
   for(let j=(z>>5)-11;j<=(z>>5)+11;j++)for(let i=(x>>5)-11;i<=(x>>5)+11;i++){
     const px=i*32,pz=j*32,u=px+16-x,v=pz+16-z;
     const lead=u*ax+v*az;
     if(lead<30)continue;
     const lateral=Math.abs(u*az-v*ax);
     if(lateral>267)continue;
     const front=Math.max(Math.abs(u),Math.abs(v));
     if(front<177||front>351)continue;
     const key=i*65536+j;
     if(pending.has(key))continue;
     const k=((pz&gridMask)<<gridBits)|(px&gridMask),tag=sampleTag(px,pz);
     if(gridTag[k]===tag&&gridTag[k+31]===tag&&gridTag[k+31*gridEdge]===tag&&gridTag[k+31*gridEdge+31]===tag&&gridTag[k+15*gridEdge+15]===tag)continue;
     jobs.push([px,pz,key,Math.abs(front-249)+lateral*.24+Math.max(0,front-lead)*.48]);
   }
   jobs.sort((a,b)=>a[3]-b[3]);
   for(let i=0;i<jobs.length&&i<12&&pending.size<30;i++){
      const job=jobs[i];pending.add(job[2]);worker.postMessage(job);stats.sent++;
   }
 }
 return {plan,stats};
})();
const HN = 385, HH = 192;
const hwin = {ox:-HH, oz:-132, h:new Float32Array(HN*HN), d:new Float32Array(HN*HN), y:new Float32Array(HN*HN), f:new Float32Array(HN*HN), f2:new Float32Array(HN*HN), h2:new Float32Array(HN*HN), d2:new Float32Array(HN*HN), y2:new Float32Array(HN*HN), job:null, version:1, tex:null};
// Sliding height window. Copy the overlap, including its packed GPU representation.
const spareHeight=new Uint16Array(HN*HN*4);
function hwinFill(J,budget){
  let made=0;
  const {h,d,y,f,ox,oz}=J,delta=ox-hwin.ox,half=THREE.DataUtils.toHalfFloat;
  const first=clamp(-delta,0,HN),end=clamp(HN-delta,0,HN);
  while(J.row<HN && made<budget){
    const j=J.row++,z=oz+j,sj=z-hwin.oz,base=j*HN;
    const overlap=!J.fresh&&sj>=0&&sj<HN&&end>first;
    // Straight flight can transfer contiguous rows together.
    if(overlap&&delta===0){
      const rows=Math.min(HN-j,HN-sj,Math.ceil((budget-made)/6));
      const from=sj*HN,endRow=from+rows*HN;
      h.set(hwin.h.subarray(from,endRow),base);d.set(hwin.d.subarray(from,endRow),base);
      y.set(hwin.y.subarray(from,endRow),base);f.set(hwin.f.subarray(from,endRow),base);
      spareHeight.set(hwin.tex.image.data.subarray(from*4,endRow*4),base*4);
      J.row+=rows-1;made+=6*rows;continue;
    }
    if(overlap){
      const left=sj*HN+delta+first,right=left+end-first,to=base+first;
      h.set(hwin.h.subarray(left,right),to);d.set(hwin.d.subarray(left,right),to);
      y.set(hwin.y.subarray(left,right),to);f.set(hwin.f.subarray(left,right),to);
      spareHeight.set(hwin.tex.image.data.subarray(4*left,4*right),4*to);
    }
    for(let i=0;i<HN;i++){
      if(overlap&&i===first){i=end-1;continue}
      const x=ox+i,k=base+i,g=gridSample(x,z),c=gridD[g];
      d[k]=c;h[k]=gridH[g];y[k]=c>0?Math.max(yardAt(x,z),1-smooth(.67,1.9,runMargin(x,z))):0;f[k]=forestAt(x,z,c);
      spareHeight[k*4]=half(h[k]);spareHeight[k*4+1]=half(clamp(d[k],-300,300));
      spareHeight[k*4+2]=half(y[k]);spareHeight[k*4+3]=half(f[k]);
      made++;
    }
    made+=6;
  }
  return J.row>=HN;
}
function hwinUpload(){
  hwin.tex.image.data.set(spareHeight);
  hwin.tex.needsUpdate=true; U.uHOrigin.value.set(hwin.ox,hwin.oz); hwin.version++;
}
/* keeps the window centred on (cx,cz); spreads the work over frames unless told to hurry */
function hwinUpdate(cx,cz,hurry){
  const off=Math.max(Math.abs(cx-(hwin.ox+HH)), Math.abs(cz-(hwin.oz+HH)));
  if(hurry && off>24) hwin.job=null;
  if(!hwin.job){
    if(off<(hurry?24:32)) return;
    hwin.job={ox:Math.round(cx)-HH, oz:Math.round(cz)-HH, h:hwin.h2, d:hwin.d2, y:hwin.y2, f:hwin.f2, row:0, fresh:false};
  }
  const J=hwin.job;
  if(hwinFill(J, hurry||off>66?1e9:off>45?7900:3450)){
    hwin.h2=hwin.h; hwin.d2=hwin.d; hwin.y2=hwin.y; hwin.f2=hwin.f; hwin.f=J.f; hwin.h=J.h; hwin.d=J.d; hwin.y=J.y; hwin.ox=J.ox; hwin.oz=J.oz; hwin.job=null; hwinUpload();
  }
}
{
  hwinFill({ox:hwin.ox, oz:hwin.oz, h:hwin.h, d:hwin.d, y:hwin.y, f:hwin.f, row:0, fresh:true}, 1e9);
  const half=THREE.DataUtils.toHalfFloat, data=new Uint16Array(HN*HN*4);
  
  const t=new THREE.DataTexture(data,HN,HN,THREE.RGBAFormat,THREE.HalfFloatType);
  t.magFilter=t.minFilter=THREE.LinearFilter; hwin.tex=t; U.uHeightTex.value=t; hwinUpload();
}
function groundH(x,z){
  const fx=x-hwin.ox, fz=z-hwin.oz;
  if(fx>=0&&fz>=0&&fx<HN-1&&fz<HN-1){
    const i=fx|0, j=fz|0, u=fx-i, v=fz-j, k=j*HN+i, a=hwin.h;
    return lerp(lerp(a[k],a[k+1],u), lerp(a[k+HN],a[k+HN+1],u), v);
  }
  const d=coastDistRaw(x,z); return heightRaw(x,z,d,lastIsle);
}
function coastD(x,z){
  const fx=x-hwin.ox, fz=z-hwin.oz;
  if(fx>=0&&fz>=0&&fx<HN-1&&fz<HN-1){
    const i=fx|0, j=fz|0, u=fx-i, v=fz-j, k=j*HN+i, a=hwin.d;
    return lerp(lerp(a[k],a[k+1],u), lerp(a[k+HN],a[k+HN+1],u), v);
  }
  return coastDistRaw(x,z);
}
function groundNormal(x,z,out){
  return out.set(groundH(x-0.8,z)-groundH(x+0.8,z), 1.6, groundH(x,z-0.8)-groundH(x,z+0.8)).normalize();
}
/* how thick the woods are: 0 on the beach and in meadows, 1 in deep forest */
function forestAt(x,z,d){
  if(d<18) return 0;
  const margin=runMargin(x,z);
  if(margin<14){
    const thicket=fbm(x*.051+7,z*.054,2);
    const base=smooth(.36,.56,fbm(x*.0105+21,z*.0105+8,3))*smooth(18,38,d);
    const bank=(.28+.56*thicket)*smooth(.25,4.6,margin);
    return lerp(bank,base,smooth(3.6+3*thicket,14,margin));
  }
  if(Math.abs(x-172)<91 && Math.abs(z+650)<91) return smooth(38,82,Math.hypot(x-172,z+650))*.84;
  if(Math.abs(x-2080)<280 && Math.abs(z+1350)<280){
    const r=Math.hypot(x-2080,z+1350),f=fbm(x*.015,z*.015,3);
    if(r<255)return .16+(.18+.69*smooth(.29,.67,f))*smooth(8,53,r)*(1-smooth(165,255,r));
  }
  if(Math.hypot(x+2080,z+800)<145) return .53;
  return smooth(.36,.56,fbm(x*.0105+21, z*.0105+8, 3))*smooth(18,38,d)*(1-yardAt(x,z));
}

/* ---------- tileable noise textures ---------- */
function worley(u,v,cells,seed){
  const x=u*cells, y=v*cells, xi=Math.floor(x), yi=Math.floor(y);
  let f1=9, f2=9;
  for(let j=-1;j<=1;j++) for(let i=-1;i<=1;i++){
    const cx=xi+i, cy=yi+j, wx=(cx+cells)%cells, wy=(cy+cells)%cells;
    const dx=cx+hash3(wx,wy,seed)-x, dy=cy+hash3(wx,wy,seed+1)-y, d=Math.sqrt(dx*dx+dy*dy);
    if(d<f1){ f2=f1; f1=d; } else if(d<f2) f2=d;
  }
  return [f1,f2];
}
function dataTex(data,size,srgb){
  const t=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
  t.wrapS=t.wrapT=THREE.RepeatWrapping; t.magFilter=THREE.LinearFilter; t.minFilter=THREE.LinearMipmapLinearFilter;
  t.generateMipmaps=true; t.anisotropy=ANISO; if(srgb) t.encoding=THREE.sRGBEncoding; t.needsUpdate=true; return t;
}
{
  // r: caustic web, g: foam lace, b and a: smooth noise
  const S=384, data=new Uint8Array(S*S*4);
  for(let j=0;j<S;j++) for(let i=0;i<S;i++){
    const u=i/S, v=j/S;
    const wu=u+(fbm(u*8,v*8,3,8)-0.5)*0.07, wv=v+(fbm(u*8+3,v*8+5,3,8)-0.5)*0.07;
    const c=worley((wu+1)%1,(wv+1)%1,7,11), a=worley((wu+1)%1,(wv+1)%1,11,23), b=worley((wu+1)%1,(wv+1)%1,29,41);
    const web=Math.pow(1-clamp((c[1]-c[0])*1.25,0,1),5);
    let lace=(1-clamp((a[1]-a[0])*1.6,0,1))*0.6 + (1-clamp((b[1]-b[0])*1.4,0,1))*0.4;
    lace=clamp(lace*0.9+(fbm(u*24,v*24,3,24)-0.5)*0.55,0,1);
    const k=(j*S+i)*4;
    data[k]=web*255; data[k+1]=lace*255;
    data[k+2]=clamp((fbm(u*6,v*6,5,6)-0.5)*1.8+0.5,0,1)*255;
    data[k+3]=clamp((fbm(u*32,v*32,4,32)-0.5)*1.8+0.5,0,1)*255;
  }
  U.uNoise.value=dataTex(data,S,false);
}
function canvasTex(w,h,draw,opts){
  const c=document.createElement('canvas'); c.width=w; c.height=h;
  draw(c.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(c);
  t.encoding=THREE.sRGBEncoding; t.anisotropy=ANISO;
  if(!opts||opts.repeat!==false) t.wrapS=t.wrapT=THREE.RepeatWrapping;
  return t;
}

/* ---------- geometry builder ---------- */
class Geo{
  constructor(){ this.p=[]; this.n=[]; this.uv=[]; this.c=[]; this.w=[]; this.f=[]; this.i=[]; this.count=0; }
  v(p,n,u,v,col,w,f){
    this.p.push(p.x,p.y,p.z); this.n.push(n.x,n.y,n.z); this.uv.push(u,v);
    this.c.push(col.r,col.g,col.b); this.w.push(w||0); this.f.push(f||0); return this.count++;
  }
  tri(a,b,c){ this.i.push(a,b,c); }
  quad(a,b,c,d){ this.i.push(a,b,c, a,c,d); }
  add(geo,matrix,col,wind,colFn){
    const g=geo.index?geo:geo, P=g.attributes.position, N=g.attributes.normal, T=g.attributes.uv;
    const nm=new THREE.Matrix3().getNormalMatrix(matrix), p=V3(), n=V3(), base=this.count, cc=new THREE.Color();
    for(let k=0;k<P.count;k++){
      p.fromBufferAttribute(P,k); n.fromBufferAttribute(N,k);
      const lp=p.clone(); p.applyMatrix4(matrix); n.applyMatrix3(nm).normalize();
      if(colFn){ colFn(lp,cc); }
      this.v(p,n, T?T.getX(k):0, T?T.getY(k):0, colFn?cc:col, typeof wind==='function'?wind(p):wind);
    }
    if(g.index){ const I=g.index; for(let k=0;k<I.count;k++) this.i.push(base+I.getX(k)); }
    else for(let k=0;k<P.count;k++) this.i.push(base+k);
    return this;
  }
  build(){
    const g=new THREE.BufferGeometry(), f=(a,s)=>new THREE.Float32BufferAttribute(a,s);
    g.setAttribute('position',f(this.p,3)); g.setAttribute('normal',f(this.n,3)); g.setAttribute('uv',f(this.uv,2));
    g.setAttribute('color',f(this.c,3)); g.setAttribute('aWind',f(this.w,1)); g.setAttribute('aFlut',f(this.f,1));
    g.setIndex(this.count>65535 ? new THREE.Uint32BufferAttribute(this.i,1) : new THREE.Uint16BufferAttribute(this.i,1));
    g.computeBoundingSphere(); return g;
  }
}
const M4 = (pos,rot,scale)=> new THREE.Matrix4().compose(
  pos||V3(0,0,0),
  rot ? (rot.isQuaternion?rot:new THREE.Quaternion().setFromEuler(rot)) : new THREE.Quaternion(),
  scale ? (typeof scale==='number'?V3(scale,scale,scale):scale) : V3(1,1,1));
const UP = V3(0,1,0);
/* cylinder between two points */
function limb(G,a,b,r0,r1,sides,col,wind,uvScale){
  const d=b.clone().sub(a), len=d.length();
  const g=new THREE.CylinderGeometry(r1,r0,len,sides,1,true);
  if(uvScale){ const T=g.attributes.uv; for(let k=0;k<T.count;k++) T.setXY(k,T.getX(k)*uvScale,T.getY(k)*len*0.6); }
  const q=new THREE.Quaternion().setFromUnitVectors(UP,d.normalize());
  G.add(g, M4(a.clone().add(b).multiplyScalar(0.5),q), col, wind);
}
