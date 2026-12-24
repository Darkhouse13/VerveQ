// Solid things you touch. Any page element with data-pad gets a real body in the 3D scene, exactly under it: keys, name plates,
// woollen scarves, the holes of a cabinet. The page keeps the text, the tap, the focus and the screen reader; the scene draws the object.
// So it fits every phone and every language, and a phone without 3D simply shows the page's own colours.
//   data-pad="key|plate|scarf|hole"  data-c="lime|paper|…|#hex"  data-c2  data-lit="right|wrong|on"  data-pic="n" (hole)  data-roll (scarf rolls out)
import {T,V,mat,COMMON,ADD,OVER,clamp,mix,ss,easeOut,back} from './gpu.js';
export const PAINT={lime:'#C6FF1A',paper:'#f3e6d0',tan:'#cdb994',ink:'#1b1a1e',slate:'#2b2c35',blue:'#2f9bff',pink:'#ff63d0',orange:'#ff8a2a',wood:'#8a5630',right:'#12c768',wrong:'#ff4a46',cream:'#fff7f0'};
const KIND={key:0,plate:1,hole:2},hex=h=>{const n=parseInt((PAINT[h]||h||'#ffffff').slice(1),16);return[(n>>16)/255,(n>>8&255)/255,(n&255)/255]};
const D=1,MAX=64,CL=14;

export function makePads(S,X){
 // ---------- the body: a rounded box whose corners keep their size whatever the button's shape ----------
 const inst=(g,n,s,max)=>{const a=new T.InstancedBufferAttribute(new Float32Array(max*s),s);a.setUsage(T.DynamicDrawUsage);g.setAttribute(n,a);return a.array};
 const N=5,out=[];for(let c=0;c<4;c++)for(let i=0;i<N;i++){const a=c*Math.PI/2+i/(N-1)*Math.PI/2;out.push([c===0||c===3?1:-1,c<2?1:-1,Math.cos(a),Math.sin(a)])}
 const R=[[0,0,0],[.72,0,0],[.93,.30,.75],[1,1,1]],P=[],Q=[],I=[],m=out.length;R.forEach(([z,inset,up])=>out.forEach(([sx,sy,c,s])=>{P.push(c,s,z);Q.push(sx,sy,inset,up)}));for(let r=0;r<3;r++)for(let i=0;i<m;i++){const a=r*m+i,b=r*m+(i+1)%m;I.push(a,b,a+m,b,b+m,a+m)}for(let i=1;i<m-1;i++)I.push(3*m,3*m+i,3*m+i+1);
 const g=new T.InstancedBufferGeometry();g.setIndex(I);g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('q',new T.Float32BufferAttribute(Q,4));
 const A={box:inst(g,'box',4,MAX),dim:inst(g,'dim',4,MAX),ca:inst(g,'ca',4,MAX),cb:inst(g,'cb',4,MAX)};g.instanceCount=0;
 const cw={value:new T.Matrix4()},u={cw,pic:{value:null},px:{value:.001}};
 // box: centre and half size · dim: thickness, corner radius, how far it is pressed, kind · ca: colour, light from inside · cb: picture (hole), shake, fade, -
 const VS=`attribute vec4 q,box,dim,ca,cb;uniform mat4 cw;varying vec3 vN,vV,vW;varying vec2 vL,vH;varying vec4 vC,vB;varying float vK,vU2;
  void main(){float bev=min(dim.x*.55,dim.y);vec2 h=box.zw;vec2 xy=q.xy*(h-dim.y)+position.xy*(dim.y-q.z*bev);float z=position.z*dim.x-dim.z*dim.x*.72;vL=xy;vH=h;vK=dim.w;vC=ca;vB=cb;vU2=dim.y;
   vN=normalize(vec3(position.xy*(1.-q.w),q.w+.02));vec4 v=vec4(box.xy+xy-vec2(0.,(1.-position.z)*dim.x*(1.-dim.z*.75)*(dim.w>1.5?0.:.6)),-${D.toFixed(1)}+z,1.);vV=v.xyz;vW=(cw*v).xyz;gl_Position=projectionMatrix*v;}`;
 const FS=COMMON+`varying vec3 vN,vV,vW;varying vec2 vL,vH;varying vec4 vC,vB;varying float vK,vU2;uniform sampler2D pic;uniform float px;
  float wood(vec2 p){p/=px;return .80+.26*vn(vec2(p.x*.012,p.y*.16))+.12*vn(vec2(p.x*.05,p.y*.55));}
  void main(){vec3 n=normalize(vN),e=normalize(-vV),L=normalize(vec3(-.32,.82,.62)),a=toLin(vC.rgb);if(vK>.5)a*=wood(vL+vC.rg);
   vec3 h=normalize(L+e);float d=max(0.,dot(n,L));vec3 room=(uLamp*.10+uWake*.05+vec3(.02));
   vec3 col=a*(.20+.70*d+room);col+=pow(max(0.,dot(n,h)),42.)*.12*(1.-step(.5,vK)*.6);if(n.y<-.3)col*=.55;
   col+=a*.10*smoothstep(-vH.y,vH.y,vL.y);col+=a*vC.w*(.55+.25*sin(uTime*7.));
   if(vK>1.5&&vN.z>.9){vec2 in2=vH-px*7.;vec2 p=abs(vL)-in2;if(max(p.x,p.y)<0.){ // looking into the hole: walls, back and whoever stands inside
     vec3 r=vec3(vV.xy/-vV.z,1.);float dp=in2.x*1.15;vec2 g=vec2(r.x<0.?-1.:1.,r.y<0.?-1.:1.);r.xy=g*max(abs(r.xy),1e-4);vec2 w=(g*in2-vL)/r.xy;float t=min(min(w.x,w.y),dp);vec3 q=vec3(vL+r.xy*t,t);bool bk=t>=dp-1e-6;float wd=wood(bk?q.xy*1.3:vec2(q.z*3.,q.y+q.x));
     vec3 lit2=toLin(vC.rgb)*wd*(bk?.40:(w.y<w.x&&r.y>0.?.16:.62))*(1.-.45*q.z/dp);lit2+=vC.rgb*vC.w*.35;col=lit2;
     if(vB.x>-.5){float zt=dp*.42;vec2 b=(vL+r.xy*zt)/in2*.5+.5;b.y+=vB.y;if(b.x>0.&&b.x<1.&&b.y>0.&&b.y<1.){float i=floor(vB.x+.5);vec4 s=texture2D(pic,(vec2(mod(i,3.),floor(i/3.))+vec2(b.x,1.-b.y))/3.);vec2 g=b-vec2(.5,.03);col*=1.-.5*smoothstep(.45,.0,length(g*vec2(1.,3.)));col=mix(col,toLin(s.rgb/max(s.a,.01))*1.02,s.a);}}
     float ed=smoothstep(0.,-px*5.,max(p.x,p.y));col*=mix(.45,1.,ed);}}
   col*=1.-vB.z;gl_FragColor=vec4(pow(clamp(col,0.,1.),vec3(.4545)),0.);}`;
 const body=new T.Mesh(g,mat({uniforms:u,vertexShader:VS,fragmentShader:FS}));body.frustumCulled=false;body.renderOrder=-5;S.add(body);
 // the soft shadow each one throws on the picture behind it
 const g2=new T.InstancedBufferGeometry();g2.setIndex([0,1,2,0,2,3]);g2.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));for(const k of['box','dim'])g2.setAttribute(k,g.attributes[k]);g2.instanceCount=0;
 const shade=new T.Mesh(g2,mat({...OVER,uniforms:u,vertexShader:`attribute vec4 box,dim;uniform float px;varying vec2 vL,vH;varying float vA;void main(){vec2 e=box.zw+px*16.;vL=position.xy*e;vH=box.zw;vA=1.-dim.z*.5;vec4 v=vec4(box.xy+vL+vec2(0.,-px*7.*vA),-${(D+.002).toFixed(3)},1.);gl_Position=projectionMatrix*v;}`,fragmentShader:`uniform float px;varying vec2 vL,vH;varying float vA;void main(){vec2 p=abs(vL)-vH+px*6.;float d=length(max(p,0.))+min(max(p.x,p.y),0.);gl_FragColor=vec4(0.,0.,0.,.62*smoothstep(px*18.,-px*4.,d));}`}));shade.frustumCulled=false;shade.renderOrder=5;S.add(shade);
 // ---------- wool: a strip of cloth that rolls out, hangs in soft waves and ends in a fringe ----------
 const gc=new T.InstancedBufferGeometry(),pc=[],ic=[],NX=48;for(let i=0;i<=NX;i++)for(let j=0;j<3;j++)pc.push(i/NX*2-1,j-1,0);for(let i=0;i<NX;i++)for(let j=0;j<2;j++){const a=i*3+j;ic.push(a,a+3,a+1,a+1,a+3,a+4)}gc.setIndex(ic);gc.setAttribute('position',new T.Float32BufferAttribute(pc,3));
 const C={box:inst(gc,'box',4,CL),dim:inst(gc,'dim',4,CL),ca:inst(gc,'ca',4,CL),cb:inst(gc,'cb',4,CL)};gc.instanceCount=0;
 const wool=new T.Mesh(gc,mat({side:T.DoubleSide,uniforms:u,vertexShader:`attribute vec4 box,dim,ca,cb;uniform float uTime,px;varying vec2 vL,vH;varying vec3 vA,vB,vN;varying float vF;
  void main(){vec2 h=box.zw;float x=(position.x*.5+.5)*2.*h.x,len=2.*h.x*dim.x,r=mix(h.y*.95,px*3.,dim.x);vec3 p=vec3(x,position.y*h.y,0.);vN=vec3(0.,0.,1.);
   if(x>len){float a=(x-len)/r;float rr=r*max(.25,1.-a*.03);p.x=len+rr*sin(a);p.z=r-rr*cos(a);vN=vec3(-sin(a),0.,cos(a));}
   float s=dim.y;p.z+=px*(5.*sin(x/px*.021+uTime*1.1+s)+3.*sin(x/px*.05-uTime*.7+s*2.)+4.);p.y+=px*(1.6*sin(x/px*.017+uTime*.9+s*1.7));vN.x-=.10*cos(x/px*.021+uTime*1.1+s)+.12*cos(x/px*.05-uTime*.7+s*2.);
   vL=vec2(x,position.y*h.y);vH=h;vA=ca.rgb;vB=cb.rgb;vF=cb.w;vec4 v=vec4(box.x-h.x+p.x,box.y+p.y,-${(D+.0).toFixed(1)}+p.z,1.);gl_Position=projectionMatrix*v;}`,
  fragmentShader:COMMON+`uniform float px;varying vec2 vL,vH;varying vec3 vA,vB,vN;varying float vF;
  void main(){float x=vL.x/px,w=vH.x*2./px,e=min(x,w-x),y=vL.y/px;if(e<9.&&(fract(y/5.2)>.62||e<2.5*h21(vec2(floor(y/5.2),3.))))discard;
   float bar=vH.x/px<95.?step(9.,e)*step(e,13.):step(14.,e)*step(e,20.)+step(26.,e)*step(e,32.);vec3 a=toLin(mix(vA,vB,bar));
   vec2 k=vec2(x/7.,y/5.);float v=abs(fract(k.x)-.5)*2.;float st=.5+.5*cos((k.y+v*.6)*6.2832);a*=.86+.20*st*smoothstep(.0,.35,1.-abs(v-.5)*1.2);
   vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;float d=max(0.,dot(n,normalize(vec3(-.35,.55,.75))));vec3 c=a*(.30+.92*d)*(1.-.25*pow(abs(vL.y/vH.y),6.));c*=1.-vF;gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(.4545)),0.);}`}));wool.frustumCulled=false;wool.renderOrder=-4;S.add(wool);

 // ---------- from the page to the scene ----------
 let root=null,els=[],dirty=true,down=null,n=0,nc=0;const st=new WeakMap(),mo=new MutationObserver(()=>dirty=true),art=document.createElement('canvas');art.width=art.height=528;const ag=art.getContext('2d',{willReadFrequently:true}),at=new T.CanvasTexture(art);at.flipY=false;u.pic.value=at;
 const press=e=>{down=e.target.closest?.('[data-pad]')||null},lift=()=>{down=null};
 function read(now){dirty=false;els=[...root.querySelectorAll('[data-pad]')].map((e,i)=>{let s=st.get(e);const r=e.getBoundingClientRect(),d=e.dataset;if(!s)st.set(e,s={born:now+(+d.wait||0),p:0,g:0,f:0,c:null,seed:i*1.7});Object.assign(s,{e,x:r.x+r.width/2-(e.__x||0),y:r.y+r.height/2-(e.__y||0),w:r.width,h:r.height,kind:d.pad,on:r.width>2&&r.height>2&&getComputedStyle(e).visibility!=='hidden',col:hex(d.lit==='right'||d.lit==='wrong'?d.lit:d.c||'paper'),c2:hex(d.c2||d.c),lit:d.lit||'',pic:d.pic==null||d.pic===''?-1:+d.pic,off:d.off!=null?1:0,flat:d.thick?+d.thick:null});if(s.pic!==s.pw){s.pw=s.pic;s.pt=now}if(s.lit!==s.lw){s.lw=s.lit;s.lt=now}return s})}
 return{meshes:[body,shade,wool],
  // the part of the page whose data-pad elements are solid; null = none
  use(r){root=r;els=[];n=nc=0;mo.disconnect();removeEventListener('pointerdown',press,true);if(!r)return;dirty=true;mo.observe(r,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','data-pad','data-c','data-c2','data-lit','data-pic','data-off','data-roll','hidden','data-state']});addEventListener('pointerdown',press,true);for(const k of['pointerup','pointercancel','blur'])addEventListener(k,lift,true)},
  touch(){dirty=true},press(e){down=e;setTimeout(()=>{if(down===e)down=null},90)},
  picture(i,c){ag.clearRect(i%3*176,(i/3|0)*176,176,176);if(c)ag.drawImage(c,i%3*176,(i/3|0)*176,176,176);at.needsUpdate=true},
  // each picture: camera matrices are ready; W,H are the page's size
  update(cam,W,H,now,dt,calm){if(!root||root.hidden){g.instanceCount=g2.instanceCount=gc.instanceCount=0;return}if(dirty)read(now);const e=cam.projectionMatrix.elements,sx=2/W/e[0]*D,sy=2/H/e[5]*D;u.px.value=sy;cw.value.copy(cam.matrixWorld);n=nc=0;const K=calm?1:1-Math.exp(-dt*26);
   for(const s of els){if(!s.on)continue;const age=calm?9:(now-s.born)/1000;if(age<0)continue;const X0=s.x+(s.e.__x||0),Y0=s.y+(s.e.__y||0),cx=(X0*2/W-1+e[8])/e[0]*D,cy=(1-Y0*2/H+e[9])/e[5]*D;const lt=(now-s.lt)/1000,wrong=s.lit==='wrong'&&lt<.5&&!calm?Math.sin(lt*46)*Math.exp(-lt*8)*7:0;
    if(s.kind==='scarf'){if(nc>=CL)continue;const j=nc++*4,k=s.e.dataset.roll!=null?easeOut(clamp(age/.55)):1;C.box.set([cx+wrong*sx,cy,s.w/2*sx,s.h/2*sy],j);C.dim.set([Math.max(.02,k),s.seed,0,0],j);C.ca.set([...s.col,0],j);C.cb.set([...s.c2,s.off*.6],j);continue}
    if(n>=MAX)continue;const j=n++*4;s.p+=((down===s.e||s.e.classList.contains('down')?1:0)-s.p)*(down===s.e?1:K);s.g+=((s.lit?s.lit==='on'?.55:.22:0)-s.g)*K;s.f+=((s.off?.55:0)-s.f)*K;s.c=s.c?s.c.map((v,i)=>mix(v,s.col[i],K)):s.col;
    const pop=age<.28?back(clamp(age/.28)):1,jump=s.lit==='right'&&lt<.4&&!calm?Math.sin(lt/.4*Math.PI):0,kind=KIND[s.kind]||0,th=(s.flat??(kind===2?16:kind?8:12)),near=1-th*sy/D,rad=Math.min(kind===2?8:kind?9:10,s.h*.32);
    A.box.set([(cx+wrong*sx)*near,(cy+(jump*5+(kind===2?0:th*.3))*sy)*near,s.w/2*sx*pop*near,s.h/2*sy*pop*near],j);A.dim.set([th*sy*(1+jump),rad*sy,s.p,kind],j);A.ca.set([...s.c,s.g],j);const pt=calm?9:(now-(s.pt||0))/1000;A.cb.set([s.pic,s.pic>=0&&pt<.35?-(1-back(clamp(pt/.35)))*.9:0,s.f,0],j)}
   g.instanceCount=g2.instanceCount=n;gc.instanceCount=nc;for(const[q,l]of[[g,['box','dim','ca','cb']],[gc,['box','dim','ca','cb']]])for(const k of l)q.attributes[k].needsUpdate=true},
  // one of everything, for the loading screen
  warm(on){g.instanceCount=g2.instanceCount=gc.instanceCount=on?1:0;if(on){for(const Z of[A,C]){Z.box.set([0,0,.1,.1]);Z.dim.set([.02,.01,0,0]);Z.ca.set([1,1,1,0]);Z.cb.set([-1,0,0,0])}for(const q of[g,gc])for(const k of['box','dim','ca','cb'])q.attributes[k].needsUpdate=true}},
  count:()=>[n,nc]}}
