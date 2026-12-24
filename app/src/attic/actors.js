// Characters: one paint material for every figure, the clip player, the wooden crowd, the cat and the old fan.
import {T,V,U,mat,ADD,COMMON,SHADOW,rng,clamp,mix,seg,ss} from './gpu.js';
import {lin} from './parts.js';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';
export const REG=['skin','hair','shirt','sleeve','trim','shorts','sock','sockTop','boot','sole','eyeWhite','iris','pupil','mouth','teeth','lips','glove','tongue','lace','baseTop','baseRim','glovePalm'];

// ---------- live light for anything that moves: two shadowed lamps, moon rim, and the attic itself as a probe ----------
export const LIVE=/*glsl*/`
uniform vec3 uFill,uFillDir;uniform vec3 uSH[9];uniform sampler2D uProbe;uniform vec3 uProbeS,uMoonDir;
vec3 irr(vec3 n){return max(vec3(0.),uSH[0]+uSH[1]*n.y+uSH[2]*n.z+uSH[3]*n.x+uSH[4]*n.x*n.y+uSH[5]*n.y*n.z+uSH[6]*(3.*n.z*n.z-1.)+uSH[7]*n.x*n.z+uSH[8]*(n.x*n.x-n.y*n.y));}
vec3 env(vec3 r,float rough){vec2 u=vec2(atan(r.z,r.x)*.15915+.5,asin(clamp(r.y,-1.,1.))*.31831+.5);vec3 s=textureLod(uProbe,u,1.5+rough*5.).rgb;s=s*s*uProbeS;return s.r*uLamp+s.g*uMoon+s.b*.5*(uWake+uWake2);}
float ggx(float nh,float a){float a2=a*a;a2*=a2;float d=nh*nh*(a2-1.)+1.;return a2/(3.1416*d*d);}
vec3 shadeLive(vec3 p,vec3 n,vec3 v,vec3 c,float rough,float ao,float wrap,float gloss){
 vec3 k0=normalize(uKeyPos[0]-p),k1=normalize(uKeyPos[1]-p);float s0=shade0(p+n*.03,.0011,.0013),s1=shade1(p+n*.03,.0011,.0013);
 float d0=max((dot(n,k0)+wrap)/(1.+wrap),0.)*mix(1.,s0,1.-wrap*.3),d1=max((dot(n,k1)+wrap)/(1.+wrap),0.)*mix(1.,s1,1.-wrap*.3);
 vec3 dif=uKeyCol[0]*d0+uKeyCol[1]*d1+uFill*max((dot(n,uFillDir)+.25)/1.25,0.)*mix(.55,1.,ao)+irr(n)*ao+extra(p,n)*mix(.6,1.,ao);
 float nv=max(dot(n,v),0.),f=.04+.96*pow(1.-nv,5.);
 vec3 sp=uKeyCol[0]*s0*max(dot(n,k0),0.)*ggx(max(dot(n,normalize(k0+v)),0.),rough)+uKeyCol[1]*s1*max(dot(n,k1),0.)*ggx(max(dot(n,normalize(k1+v)),0.),rough);
 vec3 r=reflect(-v,n);vec3 e=env(r,rough)*(f*(1.1-rough)+.03)*ao;
 float rim=pow(1.-nv,2.6)*max(0.,dot(n,uMoonDir)*.7+.35);
 sp+=uFill*ggx(max(dot(n,normalize(uFillDir+v)),0.),rough)*max(dot(n,uFillDir),0.)*.7;return c*dif+(sp*.05+min(e,vec3(1.2))*.8)*gloss+uMoon*rim*.85*ao;}
`;
export const SKV=/*glsl*/`#include <common>
#include <skinning_pars_vertex>
#include <morphtarget_pars_vertex>
`;
export const SKM=/*glsl*/`
#include <beginnormal_vertex>
#include <morphinstance_vertex>
#include <morphnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <morphtarget_vertex>
#include <skinning_vertex>
vec4 wp=modelMatrix*vec4(transformed,1.);vP=wp.xyz;vN=normalize(mat3(modelMatrix)*objectNormal);vec4 vv=viewMatrix*wp;vZ=-vv.z;gl_Position=projectionMatrix*vv;
`;
export const BUMP=/*glsl*/`
vec3 bumpN(vec3 n,vec3 t,vec2 u,vec3 p,float k){vec3 a=dFdx(p),b=dFdy(p);vec2 c=dFdx(u),d=dFdy(u);vec3 bp=cross(b,n),ap=cross(n,a);vec3 T=bp*c.x+ap*d.x,B=bp*c.y+ap*d.y;float m=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-12));t=t*2.-1.;t.xy*=k;return normalize(T*m*t.x+B*m*t.y+n*t.z);}`;

export function figureMat(tex){
 const u={dt:{value:tex.detail},nm:{value:tex.normal},dg:{value:tex.digits},pal:{value:REG.map(()=>new T.Color(.5,.5,.5))},kind:{value:0},no:{value:9},numC:{value:new T.Color(1,1,1)},numE:{value:new T.Color(0,0,0)},
  lvl:{value:-9},wet:{value:0},glowC:{value:new T.Color()},blush:{value:1},fade:{value:0}};
 const m=mat({uniforms:u,vertexShader:SKV+`attribute vec4 color;attribute vec2 uv1;uniform vec3 pal[22];varying vec2 vU,vU1;varying vec3 vP,vN,vC;varying float vZ,vY,vB;flat varying int vR;void main(){vU=uv;vU1=uv1;int r=int(color.r*255./8.+.5);vR=r;vC=pal[r];vB=color.g;vY=position.y;`+SKM+`}`,
 fragmentShader:COMMON+SHADOW+LIVE+BUMP+`uniform sampler2D dt,nm,dg;uniform vec3 pal[22];uniform float kind,no,lvl,wet,blush,fade;uniform vec3 numC,numE,glowC;varying vec2 vU,vU1;varying vec3 vP,vN,vC;varying float vZ,vY,vB;flat varying int vR;
 vec2 digit(vec2 q,float d){if(q.x<0.||q.x>1.||q.y<0.||q.y>1.)return vec2(0.);return texture2D(dg,vec2((d+q.x)*.1,q.y)).rg;}
 void main(){vec4 d=texture2D(dt,vU);vec3 v=normalize(cameraPosition-vP),n=normalize(vN);if(!gl_FrontFacing)n=-n;n=bumpN(n,texture2D(nm,vU).rgb,vU,-vP,1.);
  vec3 c=vC;float rough=.42,gloss=1.,wrap=.12;vec3 B=pal[3];
  if(vR==2||vR==3){vec2 q=vU1;float k=0.;float aa=fwidth(q.x)*6.;
   if(kind>.5&&kind<1.5)k=smoothstep(-.1-aa,.1+aa,sin(q.x*6.28318*(vR==2?7.:4.)+(vR==2?1.5708:0.)));
   else if(kind>1.5&&kind<2.5)k=smoothstep(-.1,.1,sin(q.y*6.28318*(vR==2?3.:1.5)+.4));
   else if(kind>2.5&&kind<3.5)k=vR==2?step(.25,q.x)*step(q.x,.75):step(0.,vP.x*0.+fade);
   c=mix(pal[2],B,k);if(vR==3&&(kind<.5||kind>3.5))c=B;if(vR==3&&kind>2.5&&kind<3.5)c=vC;
   if(vR==2){vec2 w=vec2((.75-q.x)*3.1,(q.y-.34)*1.85);float two=step(10.,no);float dA=floor(no/10.),dB=mod(no,10.);vec2 g=two>.5?max(digit(vec2(w.x*1.9+.98,w.y),dA),digit(vec2(w.x*1.9+.02,w.y),dB)):digit(vec2(w.x*1.75+.5,w.y),dB);c=mix(c,numE,g.g);c=mix(c,numC,g.r);}
   rough=.62;gloss=.55;}
  else if(vR==0){wrap=.28;c=mix(c,c*vec3(1.12,.74,.66),vB*blush);rough=.40;}
  else if(vR==1){rough=.5;c*=.62+.76*d.b;}
  else if(vR==8||vR==9)rough=.30;else if(vR>=10&&vR<=12){rough=.10;gloss=1.6;}
  c*=.80+.40*d.b;if(vR==19){c*=.42;gloss*=.4;rough=.7;}if(vR==20)c*=.6;
  // worn old paint: chips show the wood underneath
  vec3 wood=vec3(.30,.19,.10)*(.6+.8*d.b);float chip=(vR>=10&&vR<=15)?0.:smoothstep(.45,.75,d.g);c=mix(c,wood,chip*.85);rough=mix(rough,.8,chip);
  // before he remembers: bare, chalky, dusty
  float y=vY-lvl+(vn(vU*34.)-.5)*.07+(vn(vec2(vP.x*19.+vP.z*11.,2.))-.5)*.26,on=smoothstep(-.012,.012,y);
  float g=.15+.12*d.b;vec3 raw=mix(vec3(g,g*.955,g*.89),wood*1.1,smoothstep(.35,.7,d.g)*.6);raw*=mix(.55,1.,d.r);if(vR==12)raw*=.35;if(vR==11)raw*=.8;
  c=mix(raw,c,on);rough=mix(.86,rough,on);gloss=mix(.3,gloss,on);wrap*=on;
  float edge=exp(-y*y*900.)*step(-8.,lvl)*wet;float fresh=on*exp(-max(y,0.)*4.)*wet;rough=mix(rough,.16,fresh);gloss+=fresh*1.6;
  vec3 col=shadeLive(vP,n,v,c,rough,mix(.35,1.,d.r),wrap,gloss)+glowC*edge*2.6;
  gl_FragColor=vec4(film(col),coc(vZ));}`});return m}

export function digits(){const c=document.createElement('canvas');c.width=1000;c.height=128;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,1000,128);g.font='112px "Bowlby One"';g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';for(let i=0;i<10;i++){g.save();g.translate(i*100+50,68);g.scale(.86,1);g.strokeStyle='#0f0';g.lineWidth=15;g.strokeText(i,0,0);g.fillStyle='#f00';g.fillText(i,0,0);g.restore()}const t=new T.CanvasTexture(c);t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=4;return t}
const lum=c=>.3*c.r+.59*c.g+.11*c.b,TMP=new T.Color();
export const SKINS=['#e9b48a','#a9683c','#8a5230','#dfa67c','#efc09b','#6d3f26'],HAIRS=['#d8b25a','#1a100b','#120c09','#40291a','#6e4526','#17110d'];

export class Figure{
 constructor(lib,{hair='hair_crop',gloves=false,base=true,shadow=true}={}){this.lib=lib;const g=this.root=clone(lib.gltf.scene);this.mat=figureMat(lib.tex);this.u=this.mat.uniforms;this.heads=[];
  const keep=new Set(['body','head',gloves?'gloves':'hands',...(Array.isArray(hair)?hair:[hair])]);const kill=[];
  g.traverse(o=>{if(!o.isMesh)return;const nm=o.name.replace(/_\d+$/,'');if(o.name==='base'){this.base=o;o.material=this.mat;return}if(o.name.startsWith('hair_'))o.userData.hair=1;else if(!keep.has(nm)){kill.push(o);return}o.material=this.mat;o.frustumCulled=false;if(shadow)o.layers.enable(1);if(o.morphTargetInfluences)this.heads.push(o)});
  kill.forEach(o=>o.removeFromParent());this.setHair(hair);if(this.base){this.base.removeFromParent();this.base.frustumCulled=false;if(shadow)this.base.layers.enable(1);if(base)lib.scene.add(this.base);else this.base=null}
  lib.scene.add(g);let sk=null;g.traverse(o=>{if(o.isSkinnedMesh){if(!sk){sk=o.skeleton;sk.update0=sk.update;sk.update=()=>{}}else if(o.skeleton!==sk)o.bind(sk,o.bindMatrix)}});this.sk=sk;this.mx=new T.AnimationMixer(g);this.act={};for(const c0 of lib.gltf.animations){const c=gloves?new T.AnimationClip(c0.name,c0.duration,c0.tracks.filter(k=>!k.name.startsWith('hands.'))):c0;const a=this.mx.clipAction(c);a.enabled=false;a.play();a.paused=true;this.act[c.name]=a}this.bones={};g.traverse(o=>{if(o.isBone)this.bones[o.name]=o});this.low=[['handL',.055],['handR',.055],['toeL',.03],['toeR',.03],['footL',.045],['footR',.045],['head',.17],['hips',.13],['chest',.13],['foreArmL',.05],['foreArmR',.05]].map(([n,r])=>[this.bones[n],r]).filter(x=>x[0]);this.face={}}
 setHair(h){const s=new Set(Array.isArray(h)?h:[h]);this.root.traverse(o=>{if(o.isMesh&&o.userData.hair)o.visible=s.has(o.name)})}
 // kit: {p,a,b,s,k}; every colour is a uniform, so changing club costs nothing
 paint(kit,{skin=0,hair=0,no=9,iris='#3d2a18'}={}){const p=this.u.pal.value,s=(n,h)=>lin(p[REG.indexOf(n)],h);s('skin',SKINS[skin]);s('hair',HAIRS[hair]);s('shirt',kit.a);s('sleeve',kit.p==='sleeves'||kit.p==='stripes'||kit.p==='hoops'||kit.p==='halves'?kit.b:kit.a);
  s('trim',kit.b===kit.a?'#fff7f0':kit.b);s('shorts',kit.s);s('sock',kit.k);s('sockTop',kit.k===kit.a?(kit.b===kit.a?'#fff7f0':kit.b):kit.a);s('boot','#17130f');s('sole','#4a2f1a');s('eyeWhite','#f4ece0');s('iris',iris);s('pupil','#060505');s('mouth','#3a0f10');s('teeth','#f3ead9');s('lips',SKINS[skin]);p[REG.indexOf('lips')].multiply(TMP.setRGB(.82,.5,.46));s('glove','#f0e2c4');s('glovePalm','#c8803a');s('tongue','#a8443f');s('lace','#e9dcc4');s('baseTop',kit.a);s('baseRim',kit.b===kit.a?'#fff7f0':kit.b);
  for(const n of['shirt','sleeve','trim','shorts','sock','sockTop','baseTop','baseRim']){const c=p[REG.indexOf(n)],l=lum(c);if(l>.52)c.multiplyScalar(.52/l)}
  this.u.kind.value={plain:0,stripes:1,hoops:2,halves:3,sleeves:4}[kit.p];this.u.no.value=no;const A=p[2],Bc=p[3],plain=kit.p==='plain'||kit.p==='sleeves',L=lum(A);lin(this.u.numC.value,plain?(L>.32?'#121212':'#fff7f0'):'#fff7f0');if(plain)this.u.numE.value.copy(A).multiplyScalar(.6);else lin(this.u.numE.value,'#121212');
  this.u.glowC.value.copy(L>.05?A:lum(Bc)>.05?Bc:TMP.setRGB(1,.75,.4))}
 grey(){this.u.lvl.value=9;this.u.wet.value=0}full(){this.u.lvl.value=-9;this.u.wet.value=0}
 show(v){this.root.visible=v;this.root.matrixWorldAutoUpdate=v;if(this.base)this.base.visible=v}
 // list: [{c:clip,t:start,s:speed,o:offset,loop,x,z,y,r(yaw),f:fade}], a pure function of t
 pose(list,t){let i=0;while(i<list.length-1&&list[i+1].t<=t)i++;const e=list[i],q=list[i-1],w=q&&e.f!==0?ss(seg(t,e.t,e.t+(e.f??.16))):1;for(const n in this.act){const a=this.act[n];if(a.enabled){a.enabled=false;a.setEffectiveWeight(0)}}
  const put=(e,w)=>{const a=this.act[e.c];if(!a){if(!this.miss){this.miss=1;console.warn('no clip',e.c)}return}const d=a.getClip().duration;let k=e.w?e.w(t):(t-e.t)*(e.s??1)+(e.o||0);k=e.loop?((k%d)+d)%d:clamp(k,0,d-.0001);a.enabled=true;a.time=k;a.setEffectiveWeight(a.enabled&&w)};
  if(w<1)put(q,1-w);if(q&&q.c===e.c&&w<1){this.act[e.c].setEffectiveWeight(1)}else put(e,w);
  const m=k=>w<1?mix(q[k]||0,e[k]||0,w):e[k]||0;let r=e.r||0;if(w<1){let d=(e.r||0)-(q.r||0);d=Math.atan2(Math.sin(d),Math.cos(d));r=(q.r||0)+d*w}
  this.root.position.set(m('x'),m('y'),m('z'));this.root.rotation.set(0,r,0);this.mx.update(0);this.root.updateMatrixWorld(true);let up=0;if(this.low)for(const[b,r]of this.low){const y=b.matrixWorld.elements[13]-r;if(-y>up)up=-y}if(up>0){this.root.position.y+=up;this.root.updateMatrixWorld(true)}return e}
 look(bone,x=0,y=0,z=0){const b=this.bones[bone];if(b){b.rotateX(x);b.rotateY(y);b.rotateZ(z)}}
 morph(o){for(const h of this.heads)for(const k in o){const i=h.morphTargetDictionary[k];if(i!==undefined)h.morphTargetInfluences[i]=Math.max(h.morphTargetInfluences[i]*(o._add?1:0),o[k])}}
 at(bone,v=V()){return this.bones[bone].getWorldPosition(v)}
 stand(x,z,y=0,r=0){if(this.base){this.base.visible=this.root.visible;this.base.position.set(x,y,z);this.base.rotation.set(0,r,0)}}
}
