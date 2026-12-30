const compressedLand=["c1_materials-23.ktx2", "c1_materials-21642958.ktx2", "c1_materials-25273389.ktx2"];

const decodeScan=async uri=>{const image=new Image();image.src=uri;await image.decode();return image};
const palmSurface=new THREE.CompressedTexture(),palmRelief=new THREE.CompressedTexture();
const surfaces={uScan:{value:0},uEarth:{value:null}};
let palmReady;
function startPalm(){return Promise.all([palmSurface,palmRelief].map(async(tex,i)=>{
 const t=await gpuTextures.loadAsync(compressedLand[i+1]);
 tex.copy(t);tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
 tex.encoding=i?THREE.LinearEncoding:THREE.sRGBEncoding;
 tex.anisotropy=4;tex.needsUpdate=true;
}));}
let scanGeneration=0;
let groundSource;
async function refreshSurfaces(){
 const generation=++scanGeneration;
 if(options.detail&&!groundSource)groundSource=gpuTextures.loadAsync(compressedLand[0]);
 await Promise.all([palmReady??=startPalm(),options.detail?groundSource:null]);
 if(generation!==scanGeneration)return;
 const n=!options.detail?1:qualityIndex===2?1024:512;
 if(surfaces.uEarth.value?.image.width===n)return;
 let tex;
 if(n===1){
   tex=new THREE.DataArrayTexture(new Uint8Array(4),1,1,1);
 }else{
   // Keep the transcoded mip chain on the CPU for later quality changes.
   if(!groundSource)groundSource=gpuTextures.loadAsync(compressedLand[0]);
   const src=await groundSource;
   if(generation!==scanGeneration)return;
   tex=new THREE.CompressedArrayTexture(src.mipmaps.slice(n===1024?0:1),n,n,12,src.format,src.type);
   tex.minFilter=THREE.LinearMipmapLinearFilter;
 }
 tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
 tex.magFilter=THREE.LinearFilter;tex.anisotropy=qualityIndex===2?3:1;tex.needsUpdate=true;
 surfaces.uEarth.value?.dispose();surfaces.uEarth.value=tex;surfaces.uScan.value=+(n>1);
}
const scanShader=`
uniform highp sampler2DArray uEarth;
uniform float uScan;
vec3 albedoAt(vec2 uv,float layer){
 vec3 v=texture(uEarth,vec3(uv,layer)).rgb;
 return v*(v*(v*.305306+.682171)+.012523);
}
vec2 slopeAt(vec2 uv,float layer){return texture(uEarth,vec3(uv,layer+1.)).rg*2.-1.;}
void triplanarStone(vec3 p,vec3 n,float moss,out vec3 c,out vec3 slope){
 vec3 w=pow(abs(n),vec3(4.));w/=max(.001,w.x+w.y+w.z);
 p*=.265;
 vec2 a=p.zy,b=vec2(p.x,-p.z),d=p.xy;
 vec3 base=albedoAt(a,8.)*w.x+albedoAt(b,8.)*w.y+albedoAt(d,8.)*w.z;
 vec3 patina=albedoAt(b*1.36,10.);
 float ledge=smoothstep(.22,.92,moss);
 vec3 living=patina*w.y+albedoAt(a*.76,10.)*w.x+albedoAt(d*.76,10.)*w.z;
 c=mix(base*vec3(.52,.68,.76),living*vec3(.39,.48,.38),ledge*(.55+.45*w.y));
 vec2 sx=slopeAt(a,8.),sy=mix(slopeAt(b,8.),slopeAt(b*1.36,10.),moss),sz=slopeAt(d,8.);
 slope=(vec3(0.,sx.y,sx.x)*w.x+vec3(sy.x,0.,-sy.y)*w.y+vec3(sz,0.)*w.z)*1.28;
 slope-=n*dot(n,slope);
}
`;
