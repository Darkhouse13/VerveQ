// Everything in the stadium that is not a character: baked rooms, felt, nets, banner, crowd, lights, particles.
// All motion happens in vertex shaders as a function of uTime, except the nets, which are a small cloth solver.
import {T,V,U,mat,ADD,OVER,COMMON,SHADOW,rng,clamp,mix,seg,ss} from './gpu.js';
const {BufferAttribute:BA,InstancedBufferAttribute:IA}=T;
const inst=(base,n,attrs)=>{const g=new T.InstancedBufferGeometry();g.index=base.index;for(const k in base.attributes)g.setAttribute(k,base.attributes[k]);for(const k in attrs)g.setAttribute(k,new IA(attrs[k][0],attrs[k][1]));g.instanceCount=n;return g};
const mesh=(g,m,o=0)=>{const x=new T.Mesh(g,m);x.frustumCulled=false;x.renderOrder=o;return x};
const QUAD=new T.PlaneGeometry(1,1);

// ---------- baked rooms: albedo x three light groups that are tinted live ----------
export const BAKED=/*glsl*/`
vec3 baked(vec3 s){return s*s*uScale;}
vec3 wakeCol(vec3 p){return mix(uWake,uWake2,smoothstep(-.35,.35,sin(p.x*.19+p.z*.07)));}
vec3 lit(vec3 s,vec3 p){vec3 l=baked(s);return l.r*uLamp+l.g*uMoon+l.b*wakeCol(p);}`;
export const roomMat=(alb,light,scale,gloss)=>mat({uniforms:{a:{value:alb},l:{value:light},uScale:{value:scale}},defines:gloss?{GLOSS:1}:{},vertexShader:`attribute vec4 color;uniform float uTime;varying vec2 vU;varying vec3 vP,vN;varying float vZ,vG;void main(){vU=uv;vG=color.r;vec4 w=modelMatrix*vec4(position,1.);float s=color.g;w.z+=s*(sin(uTime*1.1+w.x*.31)*.55+sin(uTime*2.3+w.x*.9)*.18);w.x+=s*sin(uTime*.83+w.z*.2)*.25;vP=w.xyz;vN=normalize(mat3(modelMatrix)*normal);vec4 v=viewMatrix*w;vZ=-v.z;gl_Position=projectionMatrix*v;}`,
 fragmentShader:COMMON+BAKED+`uniform sampler2D a,l,uProbe;uniform vec3 uProbeS;varying vec2 vU;varying vec3 vP,vN;varying float vZ,vG;void main(){vec3 c=toLin(texture2D(a,vU).rgb),s=texture2D(l,vU).rgb,n=normalize(vN);vec3 L=lit(s,vP)+extra(vP,n);vec3 o=c*L;
 #ifdef GLOSS
 if(vG>.05){vec3 v=normalize(cameraPosition-vP),r=reflect(-v,n);vec2 u=vec2(atan(r.z,r.x)*.15915+.5,asin(clamp(r.y,-1.,1.))*.31831+.5);vec3 e=textureLod(uProbe,u,3.5).rgb;e=e*e*uProbeS;float f=.04+.6*pow(1.-max(dot(n,v),0.),4.);o+=(e.r*uLamp+e.g*uMoon+e.b*uWake)*f*vG*min(1.,.25+dot(s,s));}
 #endif
 gl_FragColor=vec4(film(o),coc(vZ));}`});

// ---------- the pitch: felt, taped lines, mowing stripes, live lamp shadows ----------
export function pitchMat(light,scale){
 const n=256,d=new Uint8Array(n*n*4),r=rng(5);const f=new Float32Array(n*n);
 for(let k=0;k<5200;k++){let x=r()*n,y=r()*n,a=r()*6.28,b=.35+r()*.65;for(let i=0;i<14;i++){f[((y|0)&255)*n+((x|0)&255)]+=b*.5;a+=(r()-.5)*.7;x=(x+Math.cos(a)+n)%n;y=(y+Math.sin(a)+n)%n}}
 for(let i=0;i<n*n;i++){const x=i%n,y=i/n|0,h=(a,b)=>f[((y+b)&255)*n+((x+a)&255)];d[i*4]=clamp(128+(h(1,0)-h(-1,0))*70,0,255);d[i*4+1]=clamp(128+(h(0,1)-h(0,-1))*70,0,255);d[i*4+2]=clamp(h(0,0)*95+60,0,255);d[i*4+3]=255}
 const t=new T.DataTexture(d,n,n);t.wrapS=t.wrapT=T.RepeatWrapping;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;
 return mat({uniforms:{l:{value:light},f:{value:t},uScale:{value:scale}},vertexShader:`varying vec2 vU;varying vec3 vP;varying float vZ;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vec4 v=viewMatrix*w;vZ=-v.z;gl_Position=projectionMatrix*v;}`,
 fragmentShader:COMMON+SHADOW+BAKED+`uniform sampler2D l,f;varying vec2 vU;varying vec3 vP;varying float vZ;
 float ln(float d,float w,float a){return 1.-smoothstep(w-a,w+a,abs(d));}
 float box(vec2 p,vec2 c,vec2 h){vec2 q=abs(p-c)-h;return length(max(q,0.))+min(max(q.x,q.y),0.);}
 float lines(vec2 p,float a){float w=.075;vec2 m=vec2(p.x,p.y>21.5?43.-p.y:p.y);float s=ln(box(p,vec2(0.,21.5),vec2(16.,21.5)),w,a);
  s=max(s,ln(box(m,vec2(0.,5.5),vec2(11.,5.5)),w,a));s=max(s,ln(box(m,vec2(0.,1.9),vec2(6.2,1.9)),w,a));s=max(s,ln(p.y-21.5,w,a)*step(abs(p.x),16.));
  s=max(s,ln(length(p-vec2(0.,21.5))-5.,w,a));s=max(s,1.-smoothstep(.15-a,.15+a,length(m-vec2(0.,8.6))));s=max(s,ln(length(m-vec2(0.,8.6))-4.4,w,a)*step(11.,m.y));return s;}
 void main(){vec2 p=vP.xz;float a=max(fwidth(p.x)+fwidth(p.y),.004)*.6;vec4 t=texture2D(f,p*.62),t2=texture2D(f,p.yx*.171+.3);
  float near=1.-smoothstep(9.,30.,vZ);vec3 n=normalize(vec3((t.r-.5)*1.3*near+(t2.r-.5)*.5,1.,(t.g-.5)*1.3*near+(t2.g-.5)*.5));
  float st=smoothstep(-.12,.12,sin(p.y*1.4622));float mott=vn(p*.42)*.6+vn(p*1.9)*.4;
  vec3 g=mix(vec3(.030,.150,.052),vec3(.050,.215,.070),st);g*=.72+.42*mott;g*=mix(1.,.62+.62*t.b,near);
  float worn=smoothstep(.62,.95,vn(p*.55+3.)*.7+.45*exp(-dot((p-vec2(0.,1.2))*vec2(.5,.8),(p-vec2(0.,1.2))*vec2(.5,.8))));g=mix(g,vec3(.19,.17,.075)*(.7+.5*t.b),worn*.45);
  float k=lines(p,a);k*=.80+.2*t.b-.35*smoothstep(.55,.9,vn(p*3.1));g=mix(g,vec3(.80,.77,.68),clamp(k,0.,1.));
  vec3 L=baked(texture2D(l,vU).rgb);
  vec3 k0=uKeyPos[0]-vP,k1=uKeyPos[1]-vP;float w0=1./dot(k0,k0),w1=1./dot(k1,k1),s=w0+w1;w0/=s;w1/=s;
  float s0=shade0(vP,.0009,.0016),s1=shade1(vP,.0009,.0016);
  float d0=max(dot(n,normalize(k0)),0.)/max(normalize(k0).y,.2),d1=max(dot(n,normalize(k1)),0.)/max(normalize(k1).y,.2);
  vec3 e=L.r*uLamp*(w0*mix(.16,d0,s0)+w1*mix(.16,d1,s1))+L.g*uMoon+L.b*wakeCol(vP)+extra(vP,n);
  vec3 vd=normalize(cameraPosition-vP);float sheen=pow(1.-max(vd.y,0.),4.)*.05;
  gl_FragColor=vec4(film(g*e+sheen*(e*.6)),coc(vZ));}`});
}

// ---------- nets: position-based cloth, deterministic, fixed step ----------
const DT=1/90;
export class Net{
 constructor(scene,z0=0,dir=1){this.z0=z0;this.d=dir;
  const GX=3.66,H=2.44,nu=30,nv=17,P=[],pin=[],uv=[],idx=[],C=[];const add=(nu,nv,f,pf)=>{const o=P.length/3;for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){const[a,b]=[i/nu,j/nv],q=f(a,b);P.push(q[0],q[1],z0+dir*q[2]);pin.push(pf(a,b,i,j)?0:1);uv.push(q[3],q[4]);
    const k=o+j*(nu+1)+i;if(i<nu)C.push([k,k+1]);if(j<nv)C.push([k,k+nu+1]);if(i<nu&&j<nv)idx.push(k,k+1,k+nu+2,k,k+nu+2,k+nu+1)}};
  const Lr=.95,Lb=Math.hypot(H,1.25),L=Lr+Lb; // roof, then the sloping back
  add(nu,nv,(a,b)=>{const s=b*L,x=(a-.5)*2*GX;if(s<Lr)return[x,H-.02*Math.sin(Math.PI*s/Lr),-s,x,s];const k=(s-Lr)/Lb;return[x,H*(1-k)+.02,-.95-1.25*k,x,s]},(a,b,i,j)=>j===0||j===nv||((i===0||i===nu)&&b*L<=Lr+.05)||(i===0||i===nu));
  for(const s of[-1,1])add(9,11,(a,b)=>{const top=.95,bot=2.2,dz=mix(top,bot,b);return[s*GX,H*(1-b)+.02,-a*dz,a*dz,H*b]},(a,b,i,j)=>j===0||j===11||i===0||i===9);
  this.n=P.length/3;this.rest=new Float32Array(P);this.p=new Float32Array(P);this.q=new Float32Array(P);this.w=new Float32Array(pin);this.w0=this.w.slice();
  this.c=new Uint16Array(C.flat());this.r=new Float32Array(C.map(([a,b])=>Math.hypot(P[a*3]-P[b*3],P[a*3+1]-P[b*3+1],P[a*3+2]-P[b*3+2])*1.035));
  const g=this.g=new T.BufferGeometry();g.setAttribute('position',this.a=new BA(this.p,3).setUsage(T.DynamicDrawUsage));g.setAttribute('uv',new BA(new Float32Array(uv),2));g.setIndex(idx);
  const m=mat({...OVER,side:T.DoubleSide,vertexShader:`varying vec2 vU;varying vec3 vP;varying float vZ;void main(){vU=uv;vP=position;vec4 v=viewMatrix*vec4(position,1.);vZ=-v.z;gl_Position=projectionMatrix*v;}`,
   fragmentShader:COMMON+`varying vec2 vU;varying vec3 vP;varying float vZ;void main(){vec2 u=vec2(vU.x+vU.y,vU.x-vU.y)*2.55;vec2 fw=fwidth(u);vec2 d=abs(fract(u)-.5);float w=.045;vec2 k=1.-smoothstep(vec2(w)-fw*.2,vec2(w)+fw*1.1,d);float a=max(k.x,k.y);a=mix(a,.16,smoothstep(.45,1.1,max(fw.x,fw.y)));
    vec3 e=uLamp*.62+uMoon*.35+uWake*.22+extra(vP,vec3(0.,.4,.9))*1.3;gl_FragColor=vec4(film(vec3(.78,.74,.64)*e),a*.92);}`});
  this.mesh=mesh(g,m,3);scene.add(this.mesh);this.reset();for(let i=0;i<150;i++)this.step(null);this.settled=this.p.slice();this.reset()}
 reset(){this.p.set(this.settled||this.rest);this.q.set(this.p);this.w.set(this.w0);this.t=0;this.ball=null;this.a.needsUpdate=true}
 // ball: {p:[x,y,z], v:[..], at: seconds}. tear lets go of the bar near the ball.
 run(t,ball,tear){if(!ball||t<=0){if(this.t)this.reset();return null}
  if(t<this.t-1e-3||this.key!==ball)this.reset();if(!this.ball){this.key=ball;this.ball={p:[...ball.p],v:[...ball.v],q:(ball.q||new T.Quaternion()).clone(),w:[...(ball.w||[0,0,0])]};if(tear)this.tear=true;else this.tear=false}
  const n=Math.min(400,Math.floor(t/DT)),b=this.ball;let k=Math.round(this.t/DT);if(n-k>0){for(;k<n;k++){if(k*DT<4)this.step(b,k*DT)}this.t=n*DT;this.a.needsUpdate=true}return b}
 step(b,at=0){const{p,q,w,c,r,n}=this,damp=b?.984:.9;
  for(let i=0;i<n;i++)if(w[i]){const j=i*3;for(let k=0;k<3;k++){const v=(p[j+k]-q[j+k])*damp;q[j+k]=p[j+k];p[j+k]+=v}p[j+1]-=9.8*DT*DT*.55}
  if(b)this.catch(b,at);
  if(b){
   if(this.tear&&at>.05)for(let i=0;i<=30;i++)if(p[i*3]*Math.sign(b.p[0]||1)>-.4)w[i]=1;
   this.push(b)}
  for(let it=0;it<(b?5:4);it++)for(let e=0,m=r.length;e<m;e++){const a=c[e*2],o=c[e*2+1],wa=w[a],wb=w[o],s=wa+wb;if(!s)continue;const i=a*3,j=o*3,dx=p[j]-p[i],dy=p[j+1]-p[i+1],dz=p[j+2]-p[i+2],l2=dx*dx+dy*dy+dz*dz,l0=r[e];if(l2<=l0*l0)continue;const l=Math.sqrt(l2),k=(l-l0)/l/s;p[i]+=dx*k*wa;p[i+1]+=dy*k*wa;p[i+2]+=dz*k*wa;p[j]-=dx*k*wb;p[j+1]-=dy*k*wb;p[j+2]-=dz*k*wb}
  if(b)this.push(b);for(let i=0;i<n;i++)if(p[i*3+1]<.012)p[i*3+1]=.012}
 // the cloth always lies outside the ball: threads near it are carried along the way it pushes
 push(b){const{p,w,n}=this,R=.27,z0=this.z0,d0=this.d;for(let i=0;i<n;i++)if(w[i]){const j=i*3,dx=p[j]-b.p[0],dy=p[j+1]-b.p[1],dz=p[j+2]-b.p[2],d=dx*dx+dy*dy+dz*dz;if(d<R*R&&d>1e-7){let l=Math.sqrt(d);const o=b.out,k=(R-l);if(o){// slide outwards, never back through the ball
     const s=(dx*o[0]+dy*o[1]+dz*o[2]);if(s<0){p[j]-=o[0]*2*s;p[j+1]-=o[1]*2*s;p[j+2]-=o[2]*2*s}}
     const ex=p[j]-b.p[0],ey=p[j+1]-b.p[1],ez=p[j+2]-b.p[2];l=Math.hypot(ex,ey,ez)||1;p[j]=b.p[0]+ex/l*R;p[j+1]=b.p[1]+ey/l*R;p[j+2]=b.p[2]+ez/l*R}}}
 // the ball itself: gravity, grass, and three elastic walls (back slope, roof, sides) that give, slow it down and let it drop
 catch(b,at){const r=.17,v=b.v,p=b.p,tear=this.tear;if(b.still)return;v[1]-=9.8*DT;let hit=0;b.out=null;const wall=(d,x,y,z,k0)=>{if(d<=0)return;hit=1;const vn=v[0]*x+v[1]*y+v[2]*z,a=(k0*d+(vn>0?(tear?5:9):46)*vn)*DT;v[0]-=a*x;v[1]-=a*y;v[2]-=a*z;const f=1-3.2*DT;const m=v[0]*x+v[1]*y+v[2]*z;v[0]=(v[0]-m*x)*f+m*x;v[1]=(v[1]-m*y)*f+m*y;v[2]=(v[2]-m*z)*f+m*z;if(!b.out||d>b.dd){b.out=[x,y,z];b.dd=d}};
  const K=tear?300:760,Z=(p[2]-this.z0)*this.d;wall((p[1]-2.44)*.456-(Z+.95)*.89+r,0,.456,-.89*this.d,K);if(Z<-.12)wall(p[1]+r-2.42,0,1,0,K);if(Z<.05){wall(p[0]+r-3.62,1,0,0,K);wall(-p[0]+r-3.62,-1,0,0,K)}
  for(let k=0;k<3;k++)p[k]+=v[k]*DT;const g=p[1]<=r+.004;if(p[1]<r){p[1]=r;v[1]=v[1]<-.7?-v[1]*.45:0}
  if(g){const f=1-(1.5+(hit?2.5:0))*DT;v[0]*=f;v[2]*=f;const s=Math.hypot(v[0],v[2]);b.w=[v[2]/r,0,-v[0]/r];if(s<.05&&Math.abs(v[1])<.02&&at>.6){v[0]=v[1]=v[2]=0;b.still=true;b.w=[0,0,0]}}else if(hit){const f=1-7*DT;b.w=b.w.map(x=>x*f)}
  const W=Math.hypot(...b.w);if(W>1e-3){DQ.setFromAxisAngle(DV.set(b.w[0]/W,b.w[1]/W,b.w[2]/W),W*DT);b.q.premultiply(DQ)}}
}
const DQ=new T.Quaternion(),DV=new T.Vector3();

// ---------- banner: unrolls from the rafters, cloth ripple on the GPU, club pattern in the shader ----------
const PAT=/*glsl*/`
// 0 plain (sun rays) 1 stripes 2 hoops 3 halves 4 sleeves
float pat(vec2 u,float k){if(k<.5||k>3.5){vec2 c=(u-.5)*vec2(2.1,1.);float a=atan(c.y,c.x)*3.8197;return smoothstep(-.12,.12,sin(a*2.+.4))*.85*smoothstep(.02,.12,length(c));}
 if(k<1.5)return smoothstep(-.04,.04,sin(u.x*40.8));if(k<2.5)return smoothstep(-.06,.06,sin(u.y*18.85));return smoothstep(.498,.502,u.x);}`;
export class Banner{
 constructor(scene,W=15,H=6.6){this.W=W;this.H=H;const c=this.c=document.createElement('canvas');c.width=1024;c.height=448;this.t=new T.CanvasTexture(c);this.t.generateMipmaps=true;this.t.minFilter=T.LinearMipmapLinearFilter;this.t.anisotropy=4;
  const u=this.u={map:{value:this.t},uDrop:{value:0},uSwing:{value:0},kind:{value:0},A:{value:new T.Color()},B:{value:new T.Color()},uW:{value:new T.Vector2(W,H)}};
  const g=new T.PlaneGeometry(1,1,46,40);
  this.mesh=mesh(g,mat({side:T.DoubleSide,uniforms:u,vertexShader:`uniform float uTime,uDrop,uSwing;uniform vec2 uW;varying vec2 vU;varying vec3 vP,vN;varying float vZ;
   vec3 f(vec2 u){float s=(1.-u.y)*uW.y,D=uDrop*uW.y;vec3 p;p.x=(u.x-.5)*uW.x;if(s<D){p.y=-s;p.z=0.;}else{float r=.16+.42*(1.-uDrop),a=(s-D)/r;p.y=-D-sin(a)*r*.9;p.z=(1.-cos(a))*r;}
    float k=s/uW.y;p.z+=sin(u.x*9.+uTime*2.1)*.16*k+sin(u.x*17.-uTime*3.+u.y*5.)*.07*k+sin(uTime*1.7+k*3.)*.12*k+uSwing*k*k*2.4;p.y+=abs(u.x-.5)*.18*sin(uTime*1.3)*k;p.z-=.3*sin(u.x*3.1416)*k;return p;}
   void main(){vU=uv;vec3 p=f(uv),a=f(uv+vec2(.01,0.)),b=f(uv+vec2(0.,.01));vec4 w=modelMatrix*vec4(p,1.);vP=w.xyz;vN=normalize(mat3(modelMatrix)*cross(a-p,b-p));vec4 v=viewMatrix*w;vZ=-v.z;gl_Position=projectionMatrix*v;}`,
   fragmentShader:COMMON+PAT+`uniform sampler2D map;uniform float kind;uniform vec3 A,B;varying vec2 vU;varying vec3 vP,vN;varying float vZ;void main(){vec4 t=texture2D(map,vU);vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;
    float k=pat(vU,kind);vec3 c=mix(A,mix(A,B,(kind<.5||kind>3.5)?.30:1.),k);vec2 e=min(vU,1.-vU)*vec2(${W.toFixed(1)},${H.toFixed(1)});float hem=smoothstep(.16,.13,min(e.x,e.y));c=mix(c,B,hem*.0);
    c=mix(c,vec3(.012,.012,.014),t.g);c=mix(c,vec3(.97,.91,.82),t.r);float w=vn(vP.xy*vec2(38.,3.))*vn(vP.xy*vec2(3.,38.));c*=.80+.55*w;float st=step(.5,fract((vU.x+vU.y)*90.))*step(abs(min(e.x,e.y)-.22),.018);c=mix(c,vec3(.8,.75,.65),st*.7);
    vec3 L=normalize(vec3(.1,.35,.93));float d=.35+.75*max(dot(n,L),0.);float back=.25*max(-dot(n,L),0.);vec3 l=uLamp*1.02*(d+back)+uMoon*.35+uWake*.5+extra(vP,n);gl_FragColor=vec4(film(c*l),coc(vZ));}`}),0);
  scene.add(this.mesh)}
 set(kit,lines){const g=this.c.getContext('2d'),w=1024,h=448;g.globalCompositeOperation='source-over';g.fillStyle='#000';g.fillRect(0,0,w,h);g.lineJoin='round';g.textAlign='center';g.textBaseline='middle';const n=lines.length;lines.forEach((s,i)=>{const max=n>1?205:255,fit=q=>{g.font=`${q}px "Bowlby One"`;return g.measureText(s).width};let px=Math.min(max,max*(w-90)/fit(max));g.font=`${px}px "Bowlby One"`;const y=h/2+(i-(n-1)/2)*px*1.0+px*.035;g.strokeStyle='#0f0';g.lineWidth=px*.2;g.strokeText(s,w/2,y);g.fillStyle='#f00';g.fillText(s,w/2,y)});this.t.needsUpdate=true;
  this.u.kind.value={plain:0,stripes:1,hoops:2,halves:3,sleeves:4}[kit.p];const A=lin(this.u.A.value,kit.a),B=lin(this.u.B.value,kit.b),L=c=>.3*c.r+.59*c.g+.11*c.b;if(kit.b===kit.a||Math.abs(L(A)-L(B))<.04&&kit.p==='plain'){if(L(A)>.45)lin(B,'#c9c4bb');else lin(B,'#fff7f0')}for(const c of[A,B]){const l=L(c);if(l>.44)c.multiplyScalar(.44/l)}}
}
const c0=new T.Color();export const lin=(c,h)=>{c0.set(h);const f=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4;return c.setRGB(f(c0.r),f(c0.g),f(c0.b))};

// ---------- fairy lights: one instanced quad cloud, colour and blink in the shader ----------
export function bulbs(scene,pos,size,o=0){const n=pos.length/3,c=new Float32Array(n*4).fill(1),g=inst(QUAD,n,{at:[new Float32Array(pos),3],col:[c,4]});g.attributes.col.setUsage(T.DynamicDrawUsage);
 const m=mesh(g,mat({...ADD,uniforms:{s:{value:size},k:{value:1}},vertexShader:`attribute vec3 at;attribute vec4 col;uniform float s;uniform vec4 uFocus;varying vec2 vU;varying vec4 vC;varying float vB;void main(){vU=position.xy*2.;vC=col;vec4 v=viewMatrix*vec4(at,1.);float d=-v.z;vB=clamp(abs(1.-uFocus.x/d)*uFocus.y,0.,1.);float r=s*(1.+vB*1.6);v.xy+=position.xy*r;v.z+=.12;gl_Position=projectionMatrix*v;}`,
  fragmentShader:`uniform float k;varying vec2 vU;varying vec4 vC;varying float vB;void main(){float r=length(vU);if(r>1.)discard;float core=smoothstep(.22,.10,r),halo=pow(1.-r,2.6)*.5;float disc=smoothstep(1.,.9,r)*(.35+.25*smoothstep(.6,.95,r));float a=mix(core+halo,disc*.55,smoothstep(.15,.6,vB));vec3 c=mix(vC.rgb,vec3(1.),core*.65*(1.-vB));gl_FragColor=vec4(c*a*vC.a*k,0.);}`}),6);scene.add(m);
 return{mesh:m,n,col:c,touch(){g.attributes.col.needsUpdate=true},set(i,r,gg,b,a){c[i*4]=r;c[i*4+1]=gg;c[i*4+2]=b;c[i*4+3]=a},k:m.material.uniforms.k}}

// ---------- soft glows, light shafts, dust ----------
export function glow(scene,o=7){const m=mesh(QUAD,mat({...ADD,depthTest:true,uniforms:{at:{value:V()},s:{value:1},c:{value:new T.Color()},st:{value:0}},vertexShader:`uniform vec3 at;uniform float s,st;varying vec2 vU;void main(){vU=position.xy*2.;vec4 v=viewMatrix*vec4(at,1.);v.xy+=position.xy*s*vec2(1.+st*2.4,1.);v.z+=.5;gl_Position=projectionMatrix*v;}`,
 fragmentShader:`uniform vec3 c;uniform float st;varying vec2 vU;void main(){float r=length(vU);float a=pow(max(0.,1.-r),3.);float f=pow(max(0.,1.-abs(vU.y)*9.),2.)*pow(max(0.,1.-abs(vU.x)),2.)*st;gl_FragColor=vec4(c*(a+f*.7),0.);}`}),o);scene.add(m);return m}
export function shaft(scene,a,b,r0,r1,o=4){const h=a.distanceTo(b),g=new T.CylinderGeometry(r0,r1,h,24,7,true);g.translate(0,-h/2,0);const m=mesh(g,mat({...ADD,side:T.DoubleSide,uniforms:{c:{value:new T.Color()}},vertexShader:COMMON+`varying vec3 vN,vV;varying float vY;void main(){vec4 w=modelMatrix*vec4(position,1.);vec3 vP=w.xyz;vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);vY=pow(uv.y,1.6)*(.65+.5*vn(vP.xy*.35+uTime*.12)+.25*vn(vP.zy*.9-uTime*.2));gl_Position=projectionMatrix*viewMatrix*w;}`,
 fragmentShader:`uniform vec3 c;varying vec3 vN,vV;varying float vY;void main(){float f=abs(dot(normalize(vN),normalize(vV)));gl_FragColor=vec4(c*f*f*vY,0.);}`}),o);m.position.copy(a);m.quaternion.setFromUnitVectors(V(0,-1,0),b.clone().sub(a).normalize());scene.add(m);return m}
export function dust(scene,n=170){const r=rng(9),p=new Float32Array(n*3),k=new Float32Array(n);for(let i=0;i<n;i++){p[i*3]=r()*40-20;p[i*3+1]=r()*18+.3;p[i*3+2]=r()*44-8;k[i]=r()}
 const m=mesh(inst(QUAD,n,{at:[p,3],k:[k,1]}),mat({...ADD,uniforms:{amt:{value:1}},vertexShader:`attribute vec3 at;attribute float k;uniform float uTime,amt;uniform vec4 uFocus;uniform vec3 uLamp,uMoon;varying vec2 vU;varying vec3 vC;void main(){vU=position.xy*2.;vec3 p=at+vec3(sin(uTime*.21+k*40.),sin(uTime*.17+k*70.)*.7,cos(uTime*.13+k*20.));vec4 v=viewMatrix*vec4(p,1.);float b=clamp(abs(1.+uFocus.x/v.z)*uFocus.y,0.,1.);v.xy+=position.xy*(.035+.05*k+b*.3);vC=mix(uMoon*.25,uLamp*.35,step(.35,k))*amt*(.25+.75*pow(.5+.5*sin(uTime*(.5+k)+k*50.),2.))/(1.+b*22.);gl_Position=projectionMatrix*v;}`,
 fragmentShader:`varying vec2 vU;varying vec3 vC;void main(){float r=length(vU);gl_FragColor=vec4(vC*smoothstep(1.,.2,r),0.);}`}),8);scene.add(m);return m}

// ---------- confetti cannon, paint drops, smoke: closed-form motion, so slow motion and rewinding are free ----------
export function confetti(scene,n=760){const r=rng(21),v=new Float32Array(n*4),k=new Float32Array(n*4);for(let i=0;i<n;i++){const s=i%2?1:-1;v.set([s,2.2+r()*8,9+r()*10,r()*15-2],i*4);k.set([r(),r()*.4,r()*6.28,4+r()*8],i*4)}
 const g=inst(new T.PlaneGeometry(.2,.12),n,{v:[v,4],k:[k,4]});const m=mesh(g,mat({side:T.DoubleSide,uniforms:{s:{value:0},A:{value:new T.Color()},B:{value:new T.Color()}},vertexShader:`attribute vec4 v,k;uniform float s;varying vec3 vP,vN;varying float vZ,vK;
  mat3 rot(vec3 a){vec3 c=cos(a),d=sin(a);return mat3(c.y*c.z,c.y*d.z,-d.y,d.x*d.y*c.z-c.x*d.z,d.x*d.y*d.z+c.x*c.z,d.x*c.y,c.x*d.y*c.z+d.x*d.z,c.x*d.y*d.z-d.x*c.z,c.x*c.y);}
  void main(){float d=max(0.,s-k.y),e=(1.-exp(-1.8*d))/1.8;vec3 p=vec3(v.x*10.5-v.x*v.y*e*1.5,.5+v.z*e*1.55-1.35*d,-3.+v.w*e*1.35);p.x+=sin(d*2.2+k.z)*.35;p.z+=cos(d*1.7+k.z)*.3;float fly=step(.03,p.y);p.y=max(p.y,.02+k.x*.012);
  float tt=min(d,8.);mat3 R=fly>.5?rot(vec3(k.z+tt*k.w,k.z*2.+tt*2.,tt*k.w*.6)):rot(vec3(-1.5708,0.,k.z));vec3 q=R*position*step(.0001,d);vN=R*vec3(0.,0.,1.);vP=p+q;vK=k.x;vec4 w=viewMatrix*vec4(vP,1.);vZ=-w.z;gl_Position=projectionMatrix*w;}`,
  fragmentShader:COMMON+`uniform vec3 A,B;varying vec3 vP,vN;varying float vZ,vK;void main(){vec3 c=vK<.44?A:vK<.76?B:vK<.9?vec3(.9,.6,.12):vec3(.9,.86,.78);vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec3 L=normalize(vec3(-.3,.75,.35)),h=normalize(L+normalize(cameraPosition-vP));float d=.35+.75*abs(dot(n,L))+pow(max(dot(n,h),0.),24.)*2.2;gl_FragColor=vec4(film(c*(uLamp*d+uMoon*.4+uWake*.35+extra(vP,n))),coc(vZ));}`}),1);scene.add(m);return m}
export function drops(scene,n=90){const r=rng(33),v=new Float32Array(n*4);for(let i=0;i<n;i++){const a=r()*6.28,q=.8+r()*3.6;v.set([Math.cos(a)*q,1.2+r()*4.6,Math.sin(a)*q,r()],i*4)}
 const m=mesh(inst(new T.IcosahedronGeometry(1,1),n,{v:[v,4]}),mat({uniforms:{s:{value:-1},at:{value:V()},dir:{value:V()},A:{value:new T.Color()},B:{value:new T.Color()},amt:{value:1}},vertexShader:`attribute vec4 v;uniform float s,amt;uniform vec3 at,dir;varying vec3 vP,vN;varying float vZ,vK;void main(){vK=v.w;float d=max(0.,s);vec3 vel=(v.xyz+dir*(.4+v.w))*amt;vec3 p=at+normalize(v.xyz)*.42*amt+vel*d+vec3(0.,-4.9*d*d,0.);float land=step(p.y,.03);float r=(.012+.036*v.w*v.w)*step(0.,s)*(1.-smoothstep(1.4,2.2,d));vec3 q=normalize(normal)*r;float st=clamp(length(vel)*.12,0.,.8);q+=normalize(vel+vec3(0.,-9.8*d,0.))*dot(q,normalize(vel+vec3(0.,-9.8*d,0.)))*st;if(land>.5){p.y=.012;q*=vec3(1.9,.12,1.9);}vP=p+q;vN=normalize(normal);vec4 w=viewMatrix*vec4(vP,1.);vZ=-w.z;gl_Position=projectionMatrix*w;}`,
  fragmentShader:COMMON+`uniform vec3 A,B;varying vec3 vP,vN;varying float vZ,vK;void main(){vec3 n=normalize(vN),e=normalize(cameraPosition-vP);vec3 c=vK<.6?A:B;vec3 L=normalize(vec3(-.5,.7,.4)),h=normalize(L+e);float f=pow(1.-max(dot(n,e),0.),3.);gl_FragColor=vec4(film(c*(uLamp*(.25+.8*max(dot(n,L),0.))+uMoon*.4+uWake*.2)+uLamp*pow(max(dot(n,h),0.),70.)*2.+uMoon*f*.18),coc(vZ));}`}),1);scene.add(m);return m}
export function smoke(scene,n=26){const r=rng(4),k=new Float32Array(n*4);for(let i=0;i<n;i++)k.set([(i%7-3)*4.2+r()*2-1,r(),r()*6.28,r()],i*4);
 const m=mesh(inst(QUAD,n,{k:[k,4]}),mat({...OVER,uniforms:{s:{value:0},amt:{value:0},A:{value:new T.Color()},B:{value:new T.Color()}},vertexShader:`attribute vec4 k;uniform float s,amt;varying vec2 vU;varying float vA,vK;void main(){vU=position.xy;vK=k.w;float a=fract(s*.16+k.y);vA=sin(3.1416*a)*amt*smoothstep(0.,.8,s-k.y*.6);vec3 p=vec3(k.x*(1.+a*.4)+sin(a*4.+k.z)*.8,1.+a*12.,-5.5-k.w*5.);float r=3.5+a*8.,c=cos(k.z+a*1.4),d=sin(k.z+a*1.4);vec4 v=viewMatrix*vec4(p,1.);v.xy+=mat2(c,d,-d,c)*position.xy*r;gl_Position=projectionMatrix*v;}`,
  fragmentShader:COMMON+`uniform vec3 A,B;varying vec2 vU;varying float vA,vK;void main(){float r=length(vU)*2.;float n=vn(vU*5.+vK*20.+uTime*.2)*.65+vn(vU*11.-vK*9.)*.35;float a=smoothstep(1.,.1,r+n*.45-.1)*vA;vec3 c=mix(vK<.55?A:B,vec3(.9),.14);gl_FragColor=vec4(film(c*(uLamp*.55+uWake*.6+uMoon*.3)*(.55+.7*n)),a*.42);}`}),4);scene.add(m);return m}

// ---------- ball trail: a camera-facing ribbon through sampled past positions ----------
export function trail(scene,n=26){const p=[],ix=[];for(let i=0;i<n;i++)p.push(i/(n-1),-1,0,i/(n-1),1,0);for(let i=0;i<n-1;i++)ix.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);const g=new T.BufferGeometry();g.setAttribute('position',new BA(new Float32Array(p),3));g.setIndex(ix);
 const pts=[...Array(n)].map(()=>V());const m=mesh(g,mat({...ADD,side:T.DoubleSide,uniforms:{q:{value:pts},w:{value:.2},c:{value:new T.Color()}},vertexShader:`uniform vec3 q[${n}];uniform float w;varying vec2 vU;void main(){float f=position.x*${(n-1).toFixed(1)};int i=int(f+.5);int a=max(i-1,0),b=min(i+1,${n-1});vec3 p=q[i],t=q[a]-q[b];vec3 e=cameraPosition-p;vec3 s=cross(t,e);float l=length(s);s=l>1e-5?s/l:vec3(0.);p+=s*position.y*w*(1.-position.x*.75);vU=position.xy;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  fragmentShader:`uniform vec3 c;varying vec2 vU;void main(){float a=pow(1.-vU.x,1.7)*pow(max(0.,1.-abs(vU.y)),1.4);gl_FragColor=vec4(mix(c,vec3(1.),a*a*.8)*a,0.);}`}),6);scene.add(m);return{mesh:m,pts,w:m.material.uniforms.w,c:m.material.uniforms.c.value}}
