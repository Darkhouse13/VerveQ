// Renderer, shared light uniforms, two lamp shadows, focus blur, glow and the quality governor.
// Every material writes display-ready colour in RGB and its blur amount in alpha, so focus blur
// needs no depth texture and the whole post chain is five small passes.
import * as T from 'three';
export {T};
export const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x,mix=(a,b,k)=>a+(b-a)*k,seg=(t,a,b)=>clamp((t-a)/(b-a));
export const ss=k=>k*k*(3-2*k),easeOut=k=>1-(1-k)**3,easeIn=k=>k*k*k,back=k=>1+2.7*(k-1)**3+1.7*(k-1)**2;
export const bump=(t,a,b,c,d)=>ss(seg(t,a,b))*(1-ss(seg(t,c,d)));
// Getting the attic ready takes seconds on a phone. It is done in small pieces, and between two pieces the page may answer a tap or draw.
// hold: someone is playing without the attic meanwhile, so nothing more is made until they are done.
let held=null;export const hold=v=>{if(v&&!held){let go;held=new Promise(r=>go=r);held.go=go}else if(!v&&held){held.go();held=null}};
let since=0;export const breathe=async(ms=8)=>{while(held)await held;if(document.hidden||performance.now()-since<ms)return;await new Promise(r=>setTimeout(r));since=performance.now()};
// how far the room is, for the statistics: attic:files, room, toys, compiled, drawn, ready
export const mark=n=>{try{performance.mark('attic:'+n)}catch{}};
export const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};

const v1=x=>({value:x});
export const U={ // one object, shared by reference between all materials
 uTime:v1(0),uFocus:v1(new T.Vector4(20,0,1,1)),uRes:v1(new T.Vector2(1,1)),
 uLamp:v1(new T.Color()),uMoon:v1(new T.Color()),uWake:v1(new T.Color()),uWake2:v1(new T.Color()),
 uScale:v1(new T.Vector3(1,1,1)),
 uKeyPos:v1([V(-13,14,-6),V(13,14,-6)]),uKeyCol:v1([new T.Color(),new T.Color()]),uMoonDir:v1(V(.2,.5,-.84).normalize()),
 uSh0:v1(null),uSh1:v1(null),uShM:v1([new T.Matrix4(),new T.Matrix4()]),uShOn:v1(1),
 uSH:v1([...Array(9)].map(()=>V())),uProbe:v1(null),uProbeS:v1(new T.Vector3(1,1,1)),
 uGlowPos:v1(V(0,-50,0)),uGlowCol:v1(new T.Color(0,0,0)),
 uSpotPos:v1(V(0,20,0)),uSpotDir:v1(V(0,-1,0)),uSpotCol:v1(new T.Color(0,0,0)),uSpotCos:v1(.97),
 uFill:v1(new T.Color(0,0,0)),uFillDir:v1(V(-.42,.42,.8).normalize()),
 uClubA:v1(new T.Color('#ff6a00')),uClubB:v1(new T.Color('#fff7f0'))
};
export const COMMON=/*glsl*/`
uniform float uTime;uniform vec4 uFocus;uniform vec3 uLamp,uMoon,uWake,uWake2,uScale;
uniform vec3 uGlowPos,uGlowCol,uSpotPos,uSpotDir,uSpotCol;uniform float uSpotCos;uniform vec3 uClubA,uClubB;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
vec3 toLin(vec3 c){return c*(c*(c*.305306011+.682171111)+.012522878);}
vec3 film(vec3 x){x*=uFocus.z;float pk=max(x.r,max(x.g,x.b));x=mix(x,vec3(dot(x,vec3(.3,.55,.15))),smoothstep(1.2,7.,pk)*.75);x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);return pow(clamp(x,0.,1.),vec3(.4545));}
float coc(float d){return clamp(abs(1.-uFocus.x/d)*uFocus.y,0.,1.);}
vec3 extra(vec3 p,vec3 n){vec3 g=uGlowPos-p;float d2=dot(g,g);vec3 c=uGlowCol*(.25+.75*max(0.,dot(n,g)*inversesqrt(d2)))/(1.+d2*.35);
 vec3 s=p-uSpotPos;float k=dot(normalize(s),uSpotDir);c+=uSpotCol*smoothstep(uSpotCos,mix(uSpotCos,1.,.35),k)*(.15+.85*max(0.,dot(n,-normalize(s))));return c;}
`;
export const SHADOW=/*glsl*/`
uniform highp sampler2DShadow uSh0,uSh1;uniform mat4 uShM[2];uniform float uShOn;uniform vec3 uKeyPos[2];uniform vec3 uKeyCol[2];
float shTap(highp sampler2DShadow s,vec3 c,float r){float a=texture(s,c);a+=texture(s,c+vec3(r,r*.4,0.))+texture(s,c+vec3(-r*.4,r,0.))+texture(s,c+vec3(-r,-r*.4,0.))+texture(s,c+vec3(r*.4,-r,0.));return a*.2;}
float shade0(vec3 p,float b,float r){if(uShOn<.5)return 1.;vec4 q=uShM[0]*vec4(p,1.);vec3 c=q.xyz/q.w;c.z-=b;if(any(greaterThan(abs(c.xy-.5),vec2(.5)))||c.z>1.)return 1.;return shTap(uSh0,c,r);}
float shade1(vec3 p,float b,float r){if(uShOn<.5)return 1.;vec4 q=uShM[1]*vec4(p,1.);vec3 c=q.xyz/q.w;c.z-=b;if(any(greaterThan(abs(c.xy-.5),vec2(.5)))||c.z>1.)return 1.;return shTap(uSh1,c,r);}
`;
// transparent things must leave the blur channel alone
export const ADD={transparent:true,depthWrite:false,blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor};
export const OVER={transparent:true,depthWrite:false,blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor};
export const mat=(o)=>new T.ShaderMaterial({...o,uniforms:{...U,...(o.uniforms||{})}});

const FS='varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
export function createGPU(canvas){
 const R=new T.WebGLRenderer({canvas,antialias:false,alpha:false,stencil:false,depth:false,powerPreference:'high-performance',preserveDrawingBuffer:false});
 R.outputColorSpace=T.LinearSRGBColorSpace;R.toneMapping=T.NoToneMapping;R.autoClear=false;R.info.autoReset=false;R.debug.checkShaderErrors=false;T.ColorManagement.enabled=false;
 const tri=new T.BufferGeometry();tri.setAttribute('position',new T.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));
 const quad=new T.Mesh(tri);quad.frustumCulled=false;const qs=new T.Scene();qs.add(quad);const qc=new T.Camera();
 const rt=(o={})=>new T.WebGLRenderTarget(4,4,{depthBuffer:false,type:T.UnsignedByteType,minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false,...o});
 let main=rt({depthBuffer:true,samples:4});const half=rt(),disc=rt(),b1=rt(),b2=rt();
 const pm=(f,u)=>new T.ShaderMaterial({vertexShader:FS,fragmentShader:'varying vec2 vUv;'+f,uniforms:u,depthTest:false,depthWrite:false,blending:T.NoBlending});
 const px=()=>v1(new T.Vector2()),K=v1(new T.Vector2(1,1)); // K: the part of the main picture in use
 const Mdown=pm(`uniform sampler2D a;uniform vec2 px,k;void main(){vec4 s=vec4(0.);for(int i=0;i<4;i++){vec2 o=vec2(i%2,i/2)*2.-1.;vec4 c=texture2D(a,min(vUv*k+o*px,k-px*.5));s+=vec4(c.rgb*(c.a+.004),c.a+.004);}gl_FragColor=vec4(s.rgb/s.a,s.a*.25);}`,{a:v1(null),px:px(),k:K});
 const Mdisc=pm(`uniform sampler2D a;uniform vec2 px;void main(){vec4 c0=texture2D(a,vUv);vec3 s=c0.rgb*(c0.a+.02);float w=c0.a+.02,m=c0.a;for(int i=0;i<18;i++){float f=float(i)+.5,r=sqrt(f/18.)*7.,t=f*2.39996;vec4 c=texture2D(a,vUv+vec2(cos(t),sin(t))*r*px*max(.35,c0.a));float k=c.a+.004;float hot=1.+2.5*smoothstep(.55,1.,max(c.r,max(c.g,c.b)));s+=c.rgb*k*hot;w+=k*hot;m+=c.a;}gl_FragColor=vec4(s/w,m/19.);}`,{a:v1(null),px:px()});
 const Mbright=pm(`uniform sampler2D a;uniform vec2 px,k;void main(){vec3 s=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i%2,i/2)*2.-1.;vec3 c=texture2D(a,min(vUv*k+o*px,k-px*.25)).rgb;float l=max(c.r,max(c.g,c.b));s+=c*c*smoothstep(.62,1.,l);}gl_FragColor=vec4(s*.25,1.);}`,{a:v1(null),px:px(),k:K});
 const Mblur=pm(`uniform sampler2D a;uniform vec2 px;void main(){vec3 s=texture2D(a,vUv).rgb*.1964;s+=(texture2D(a,vUv+px*1.4117).rgb+texture2D(a,vUv-px*1.4117).rgb)*.2969;s+=(texture2D(a,vUv+px*3.2941).rgb+texture2D(a,vUv-px*3.2941).rgb)*.0944;s+=(texture2D(a,vUv+px*5.1765).rgb+texture2D(a,vUv-px*5.1765).rgb)*.0103;gl_FragColor=vec4(s,1.);}`,{a:v1(null),px:px()});
 const Mout=pm(`uniform vec2 k;uniform sampler2D a,d,b;uniform vec4 fx;uniform vec3 tint;uniform vec2 px;uniform float dof;
  float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  void main(){vec2 c=vUv-.5,e=k-px*.5;vec4 s=texture2D(a,min(vUv*k,e));
  // a hair of colour fringing during impacts
  if(fx.x>.001){s.r=texture2D(a,min((vUv+c*fx.x*.03)*k,e)).r;s.b=texture2D(a,min((vUv-c*fx.x*.03)*k,e)).b;}
  vec3 col=s.rgb;if(dof>.5){vec4 q=texture2D(d,vUv);float k=smoothstep(.06,.42,max(s.a,q.a*.85));col=mix(col,q.rgb,k);}
  col+=texture2D(b,vUv).rgb*fx.w;
  float l=dot(col,vec3(.3,.59,.11));col=mix(col,col*mix(vec3(.86,.96,1.14),vec3(1.05,1.,.93),smoothstep(.05,.6,l)),.55); // cold shadows, warm lights
  col=mix(vec3(l),col,1.09);col=mix(col,tint,fx.z);
  float v=1.-dot(c*vec2(.95,.8),c*vec2(.95,.8))*1.15;col*=mix(1.,v,.8);
  col+=(h(vUv*vec2(913.,771.)+fx.y)-.5)*.028;gl_FragColor=vec4(col,1.);}`,{a:v1(null),d:v1(null),b:v1(null),fx:v1(new T.Vector4(0,0,0,.8)),tint:v1(new T.Color(1,1,1)),px:px(),dof:v1(1),k:K});
 const pass=(m,to)=>{quad.material=m;R.setRenderTarget(to);R.render(qs,qc)};
 // ---------- lamp shadows ----------
 const shc=[0,1].map(()=>new T.PerspectiveCamera(30,1,4,60)),sht=[0,1].map(()=>{const d=new T.DepthTexture(1024,1024,T.UnsignedIntType);d.compareFunction=T.LessEqualCompare;d.minFilter=d.magFilter=T.LinearFilter;return new T.WebGLRenderTarget(1024,1024,{depthTexture:d,depthBuffer:true})});
 U.uSh0.value=sht[0].depthTexture;U.uSh1.value=sht[1].depthTexture;
 const bias=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
 const Mdep=new T.MeshBasicMaterial({side:T.DoubleSide});shc.forEach(c=>c.layers.set(1));
 let sf=0,seen=null;
 // casters: who can throw a shadow inside the lit circle; still: numbers that tell whether anything moved since the last time
 function shadows(scene,at,r,casters=[],still=null){if(!U.uShOn.value)return;if(still){if(seen&&seen.length===still.length&&still.every((v,i)=>Math.abs(v-seen[i])<1.5e-3)){if(++same>2)return}else same=0;seen=still}else{seen=null;same=0}
  const hid=[];for(const o of casters)if(o.visible&&Math.hypot(o.position.x-at.x,o.position.z-at.z)>r+4){o.visible=false;hid.push(o)}
  scene.overrideMaterial=Mdep;sf++;for(let i=0;i<2;i++){if(tier>1&&sf>4&&(sf+i)%2)continue;const c=shc[i],p=U.uKeyPos.value[i];c.position.copy(p);c.up.set(0,0,-1);c.lookAt(at);const d=p.distanceTo(at);c.fov=2*Math.atan(r/d)*57.2958;c.near=Math.max(1,d-r*2.2);c.far=d+r*2.6;c.updateProjectionMatrix();c.updateMatrixWorld();
   U.uShM.value[i].copy(bias).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);R.setRenderTarget(sht[i]);R.clear(true,true,false);if(i===0||tier<3)R.render(scene,c)}scene.overrideMaterial=null;for(const o of hid)o.visible=true}let same=0;
 // ---------- quality ----------
 // 0 is best. Resolution goes first, then focus blur, then the second shadow.
 const TIER=[{d:2,s:4,dof:1},{d:1.6,s:4,dof:1},{d:1.3,s:4,dof:1},{d:1.1,s:2,dof:0},{d:.85,s:0,dof:0}];
 let tier=0,W=1,H=1,scale=1;
 // on dense screens two samples per pixel look the same as four and cost far less
 const smooth=(q,d)=>q.s===4&&d>=1.25?2:q.s;
 const fit=()=>{const w=Math.round(main.width*scale),h=Math.round(main.height*scale);main.viewport.set(0,0,w,h);main.scissor.set(0,0,w,h);main.scissorTest=scale<1;K.value.set(w/main.width,h/main.height);U.uRes.value.set(w,h)};
 function apply(){const q=TIER[tier],d=Math.min(devicePixelRatio||1,q.d),w=Math.max(4,Math.round(W*d)),h=Math.max(4,Math.round(H*d));R.setPixelRatio(1);R.setSize(w,h,false);
  const s=smooth(q,d);if(main.samples!==s){main.dispose();main=rt({depthBuffer:true,samples:s})}main.setSize(w,h);const w4=Math.max(2,w>>2),h4=Math.max(2,h>>2);half.setSize(w4,h4);disc.setSize(w4,h4);b1.setSize(Math.max(2,w4>>1),Math.max(2,h4>>1));b2.setSize(b1.width,b1.height);
  fit();Mout.uniforms.dof.value=q.dof}
 function render(scene,cam,fx={}){R.info.reset();
  R.setRenderTarget(main);R.setClearColor('#05070d',1);R.clear(true,true,false);R.render(scene,cam);
  const w=main.width,h=main.height,q=TIER[tier];Mout.uniforms.px.value.set(1/w,1/h);
  if(q.dof&&U.uFocus.value.y>0){Mdown.uniforms.a.value=main.texture;Mdown.uniforms.px.value.set(1/w,1/h);pass(Mdown,half);Mdisc.uniforms.a.value=half.texture;Mdisc.uniforms.px.value.set(1/half.width,1/half.height);pass(Mdisc,disc);Mout.uniforms.dof.value=1}else Mout.uniforms.dof.value=0;
  Mbright.uniforms.a.value=main.texture;Mbright.uniforms.px.value.set(2/w,2/h);pass(Mbright,b1);
  Mblur.uniforms.a.value=b1.texture;Mblur.uniforms.px.value.set(1.6/b1.width,0);pass(Mblur,b2);Mblur.uniforms.a.value=b2.texture;Mblur.uniforms.px.value.set(0,1.6/b1.height);pass(Mblur,b1);
  const u=Mout.uniforms;u.a.value=main.texture;u.d.value=disc.texture;u.b.value=b1.texture;u.fx.value.set(fx.fringe||0,(U.uTime.value*7)%10,fx.flash||0,fx.glow??.85);u.tint.value.set(fx.tint||'#ffffff');pass(Mout,null)}
 // Every effect is handed to the phone's graphics driver at once, where it works on them in the background. Where it does not (cheap Androids), the first
 // question to it would hold the page until all of them are done, 8 s on a real one: there each is waited for by itself, and the page lives in between.
 // only: just these things of the scene.
 let over=false,pace=null;const beside=R.extensions.has('KHR_parallel_shader_compile');if(!beside)mark('onebyone');
 async function compile(scene,cam,only){const had=R.info.programs.length,post=[...TIER[tier].dof?[Mdown,Mdisc]:[],Mbright,Mblur,Mout];
  const seen=new Set(),all=[],take=o=>{if(o.isMesh||o.isPoints||o.isLine)all.push(o)};only?only.forEach(take):scene.traverse(take);
  const kind=o=>{const g=o.geometry;return[!!o.isSkinnedMesh,!!o.isInstancedMesh,g.morphAttributes.position?.length||0,g.morphAttributes.normal?.length||0,!!g.morphAttributes.color].join()};
  // how many there will be, near enough: a look and a kind of thing make one
  const want=new Set();for(const o of all){for(const m of[].concat(o.material))want.add(kind(o)+m.type+m.side+m.transparent+(m.vertexShader||'').length+(m.fragmentShader||'').length+JSON.stringify(m.defines||0));if(o.layers.isEnabled(1))want.add(kind(o))}
  const total=had?0:want.size+post.length;let asked=had,done=0,ms=0;
  const make=o=>{const a=performance.now();R.compile(...o);if(!beside)for(;asked<R.info.programs.length;asked++){R.info.programs[asked].getUniforms();done++}ms+=performance.now()-a;if(!beside&&total)pace={done,total,ms}};
  const was=quad.material;for(const m of post){quad.material=m;make([qs,qc]);quad.material=was;await breathe();if(over)return}
  for(const o of all){const own=o.material,kids=o.children,k=kind(o);o.children=[];make([o,cam,scene]);
   if(o.layers.isEnabled(1)&&!seen.has(k)){seen.add(k);o.material=Mdep;make([o,cam,scene]);o.material=own}
   o.children=kids;await breathe();if(over)return}
  const from=performance.now(),end=from+15000,left=()=>R.info.programs.reduce((n,p)=>n+!p.isReady(),0);
  for(let n;!over&&(n=left())&&performance.now()<end;){const all=R.info.programs.length-had;pace={done:all-n,total:all,ms:performance.now()-from};await new Promise(r=>setTimeout(r,16))}
  pace=null;
  for(const p of R.info.programs){if(over)return;p.getUniforms();p.getAttributes();await breathe()}
  const T2=new Set();for(const o of all)for(const m of[].concat(o.material))for(const k in m.uniforms||{}){const t=m.uniforms[k].value;if(t?.isTexture&&!t.isDepthTexture&&!t.isRenderTargetTexture&&t.image&&t.version>0)T2.add(t)}
  for(const t of T2){if(over)return;R.initTexture(t);await breathe()}}
 // Until the graphics chip has drawn all it was given. A plain read-back would hold the page up for as long as that takes.
 // False when it still had not after ms.
 const fence=()=>{const gl=R.getContext(),s=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);if(s)gl.flush();return s};
 async function drawn(s,ms){const gl=R.getContext(),end=performance.now()+ms;while(gl.getSyncParameter(s,gl.SYNC_STATUS)!==gl.SIGNALED&&!gl.isContextLost()){if(performance.now()>end){gl.deleteSync(s);return false}await new Promise(r=>setTimeout(r,4))}gl.deleteSync(s);return true}
 async function settled(ms=15000){const s=fence();return!s||drawn(s,ms)}
 // While pictures are made ahead of time: never more than a few that a slow chip has not drawn yet, for the page itself is drawn by the same chip, behind them.
 const due=[];async function paced(){const s=fence();if(s)due.push(s);while(due.length>3&&!over)await drawn(due.shift(),15000)}
 // Roughly how many ms of making effects are left at the speed so far. Null before a fifth is done (the first ones may be the slow ones) or 2 s are gone, and when none are being made.
 const left=()=>pace&&pace.done>2&&(pace.done*5>=pace.total?pace.ms>300:pace.ms>2000)?Math.max(0,pace.total-pace.done)*pace.ms/pace.done:null;
 return{R,render,shadows,compile,left,settled,paced,stop(){over=true},get scale(){return scale},set scale(v){v=clamp(v,.5,1);if(v!==scale){scale=v;fit()}},size(w,h){W=w;H=h;apply()},get tier(){return tier},set tier(v){v=clamp(v,0,4);if(v!==tier){tier=v;apply()}},TIER,info:()=>({tier,scale,aa:main.samples,w:main.width,h:main.height,calls:R.info.render.calls,tris:R.info.render.triangles,progs:R.info.programs.length,geos:R.info.memory.geometries,texs:R.info.memory.textures})};
}
