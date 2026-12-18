const c=document.querySelector('canvas'),g=c.getContext('webgl',{antialias:false}),btn=document.querySelector('#pause');let running=true,T=0,point=[.69,.5],tap=[.7,.35,-10],mode=0;
function shader(type,src){let s=g.createShader(type);g.shaderSource(s,src);g.compileShader(s);if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s));return s}
let pr=g.createProgram();g.attachShader(pr,shader(g.VERTEX_SHADER,'attribute vec2 v;void main(){gl_Position=vec4(v,0.,1.);}'));g.attachShader(pr,shader(g.FRAGMENT_SHADER,`
precision highp float;
uniform vec2 R,P;uniform vec3 D;uniform float t,m;
float hash(vec2 a){vec3 p=fract(a.xyx*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float n(vec2 a){vec2 f=fract(a),i=floor(a);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float sea(vec2 a){float h=0.,w=.43;for(int i=0;i<5;i++){h+=w*n(a+vec2(t*.23,t*.11));a=mat2(1.88,.72,-.72,1.88)*a;w*=.49;}return h;}
vec3 sky(vec3 d){
 float h=d.y;vec3 a=mix(vec3(1.,.75,.56),vec3(.43,.61,.87),smoothstep(-.04,.34,h));a=mix(a,vec3(.035,.09,.22),smoothstep(.25,1.,h));
 a+=vec3(1.,.75,.45)*pow(max(0.,dot(d,normalize(vec3(-.55,.13,-1.)))),80.);
 if(h<0.)a=mix(vec3(.018,.04,.085),vec3(.42,.57,.76),smoothstep(.42,1.,n(d.xz*vec2(16.,65.)+t*.15)));
 return a;}
void main(){
 vec2 u=gl_FragCoord.xy/R;float ar=R.x/R.y;vec2 scale=vec2(ar,1.);
 vec2 q=(u-vec2(ar<1.?.5:.705,ar<1.?.39:.535))*scale;
 float age=t-D.z,dist=length((u-D.xy)*scale),ring=sin(104.*dist-13.*age)*exp(-5.*abs(dist-age*.22)-age*.75);
 vec3 col;
 if(m>1.5){
 vec2 a=u*scale*3.;for(int i=0;i<7;i++){a+=.38*vec2(sin(a.y*1.9+t*.35),cos(a.x*2.1-t*.31));a+=.11*sin(a.yx*4.+t);}
 col=mix(vec3(.04,.035,.16),vec3(.25,.42,.94),.5+.5*sin(a.x*3.));col=mix(col,vec3(1.,.44,.15),smoothstep(.3,.9,sin(a.y*2.+ring)));col+=.3*pow(.5+.5*cos(a.x*9.),8.);
 }else{
 float hor=ar<1.?.36:.49;vec3 d=normalize(vec3((u.x-.62)*ar,u.y-hor,-.82));col=sky(d);
 if(u.y<hor||m>.5){
 float z=m>.5?1.:.2/(hor-u.y+.04);vec2 a=m>.5?u*scale*5.:vec2((u.x-.7)*ar*z,z)*4.;
 float h=sea(a);vec2 grad=vec2(sea(a+vec2(.016,0)),sea(a+vec2(0,.016)))-h;
 grad+=.035*ring*(u-D.xy)/max(.001,dist);
 vec3 norm=normalize(vec3(grad.x*6.,1.,grad.y*9.));vec3 ref=reflect(m>.5?normalize(vec3(.1,-.46,-1.)):d,norm);
 col=mix(vec3(.016,.115,.19),sky(ref),.35+.55*pow(1.-abs(dot(norm,d)),2.));col+=vec3(1.,.72,.45)*pow(max(0.,dot(ref,normalize(vec3(-.27,.21,-1.)))),160.)*1.6;
 if(m<.5){col*=1.-.75*exp(-pow(q.x*4.,2.)-pow((q.y+.31)*16.,2.));col=mix(sky(d),col,smoothstep(0.,.035,hor-u.y));}
 }
 q-=.045*(P-.5)+vec2(0.,.012*sin(t));float rad=min(.283,ar*.34);vec2 b=q/rad;float l=dot(b,b);
 if(l<1.&&m<.5){
 vec3 N=vec3(b,sqrt(1.-l));vec3 r=reflect(vec3(0,0,-1),N);r.y+=.07*sin(t*.5+r.x*3.);
 col=sky(normalize(r));col*=.48+.52*smoothstep(-.08,.16,r.y);col+=.88*smoothstep(.91,.98,dot(r,normalize(vec3(-.72,.68,.08))));
 col+=.68*smoothstep(.96,.985,dot(r,normalize(vec3(.95,.26,-.21))));col+=.48*pow(1.-N.z,3.);
 }}
 gl_FragColor=vec4(col+.019*(hash(gl_FragCoord.xy)-.5),1.);}
`));g.linkProgram(pr);g.useProgram(pr);let buf=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,buf);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),g.STATIC_DRAW);let v=g.getAttribLocation(pr,'v');g.enableVertexAttribArray(v);g.vertexAttribPointer(v,2,g.FLOAT,false,0,0);
let loc=x=>g.getUniformLocation(pr,x),last=0;
function draw(now){if(running&&now-last>32){T+=Math.min(.07,(now-last)/1000);last=now;paint()}requestAnimationFrame(draw)}
function paint(){let w=Math.min(1500,c.clientWidth),h=Math.round(w*c.clientHeight/c.clientWidth);if(c.width!=w||c.height!=h){c.width=w;c.height=h;g.viewport(0,0,w,h)}g.uniform2f(loc('R'),w,h);g.uniform2fv(loc('P'),point);g.uniform3fv(loc('D'),tap);g.uniform1f(loc('t'),T);g.uniform1f(loc('m'),mode);g.drawArrays(g.TRIANGLES,0,3)}
c.onpointermove=e=>{let r=c.getBoundingClientRect();point=[(e.clientX-r.left)/r.width,1-(e.clientY-r.top)/r.height]};c.onpointerdown=e=>{c.onpointermove(e);tap=[...point,T];paint()};btn.onclick=()=>{running=!running;btn.textContent=running?'Pause':'Play'};document.querySelectorAll('[data-mode]').forEach((el,i)=>el.onclick=()=>{mode=i;document.querySelector('.active').classList.remove('active');el.classList.add('active');paint()});paint();requestAnimationFrame(draw)
