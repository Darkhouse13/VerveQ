// The director. Every scene is a function of time, so it can be skipped, replayed, or rendered frame by frame into a reel.
// t = seconds the viewer sees. s = seconds inside the scene (slow motion bends s against t).
import {T,V,U,clamp,mix,seg,ss,easeOut,easeIn,back,bump,breathe,mark} from './gpu.js';
export {hold} from './gpu.js';
import {lin} from './parts.js';
import {loadStage} from './stage.js';
import {Figure,SKINS,HAIRS} from './actors.js';
import {makeCat,makeFan,makeBall} from './creatures.js';
import {makeGames} from './games.js';
import {makePads} from './pads.js';
const CREAM='#fff7f0',INK='#121212',ORANGE='#ff6a00';
const luma=h=>{const n=parseInt(h.slice(1),16);return(.3*(n>>16)+.59*(n>>8&255)+.11*(n&255))/255};
const a3=(a,b,k)=>a.map((v,i)=>mix(v,b[i],k));
const LOOK=[{skin:4,hair:0,h:'hair_sweep'},{skin:1,hair:1,h:'hair_curls'},{skin:1,hair:1,h:'hair_fade'},{skin:3,hair:3,h:['hair_crop','hair_beard']},{skin:0,hair:4,h:'hair_crop'}];
const OLD={p:'plain',a:'#f3eee6',b:'#1b2a5e',s:'#1b2a5e',k:'#f3eee6'},KEEP={p:'plain',a:'#e8b21a',b:'#1a1a1f',s:'#1a1a1f',k:'#e8b21a'},BRAND={p:'plain',a:ORANGE,b:CREAM,s:CREAM,k:ORANGE};

// the games without a toy, a ball or the fan in them, so nobody waits for those there
const FC='forgotten',BARE=['letters','quiz','blitz','survival','ten'],needs=n=>!n||n===FC?['toys','show']:BARE.includes(n)?[]:['toys'];
// what shows walls and boxes from near by: never at half size (stage.js, soft)
const SHARP=['',FC,'grid','path'];
export async function createWorld(canvas,progress,opts={}){
 const st=await loadStage(canvas,progress,needs(opts.first),opts.fonts,!SHARP.includes(opts.first||'')),{G,S,env,fx,net,net2,banner,crowd}=st;S.matrixWorldAutoUpdate=false;const cam=new T.PerspectiveCamera(45,.5,.08,420);cam.layers.enable(0);
 const K=n=>{const c=st.player?.clips?.[n]||{};return{dur:1.2,disp:[0,0,0],...c,hit:c.contact?.t??.5,ball:c.contact?.ball||[.12,.17,.45]}};
 const cat=makeCat(st),men=[],all=[],casters=cat?[cat.rig.root]:[],made=new Set();let hero=null,keeper=null,model=null,ball=new T.Object3D(),ball2=new T.Object3D(),fan=null;
 const make={async toys(){const lib={gltf:st.pg,tex:st.tex,scene:S},F=async o=>{await breathe();return new Figure(lib,{hair:'hair_crop',...o})};
   const h=await F({}),k=await F({gloves:true,base:false}),m=[];for(let i=0;i<4;i++)m.push(await F({}));model=await F({base:false,shadow:false});model.root.traverse(o=>o.layers.set(2));
   // an entry can carry its own path: fn(s) gives where he is at that moment
   for(const f of[h,k]){const b=f.pose.bind(f);f.pose=(list,s)=>{const l=list.map(e=>e.fn?{...e,...e.fn(s)}:e);f.last=[l.map(e=>({...e,w:e.w&&(k=>()=>k)(e.w(s))})),s];return b(l,s)}}
   hero=h;keeper=k;men.push(...m);all.push(hero,keeper,...men);casters.push(keeper.root);for(const f of all)f.show(false);model.show(false);menOld=false},
  async show(){ball=makeBall(st);ball2=makeBall(st);await breathe();fan=makeFan(st);if(fan){fan.show(false);casters.push(fan.rig.root)}ball.visible=ball2.visible=false}},
  // what a scene needs beyond the room itself
  have=async n=>{for(const g of needs(n))if(!made.has(g)){if(!(g==='toys'?st.pg:st.ballg))await st.more(g);await make[g]();made.add(g)}};
 await breathe();
 const A=new T.Color(),B=new T.Color(),wA=new T.Color(),wB=new T.Color(),oA=lin(new T.Color(),ORANGE),oB=lin(new T.Color(),'#ffb25c');
 // ---------- state ----------
 let W=390,H=780,mode='title',arg={},t0=performance.now(),frozen=null,calm=false,left=1,goals=0,vA=0,vB=0,vT=-9,vD=1,vC=null,gz=[0,0],gzTo=[0,0],leftV=1,leftR=0,leftAt=0,lift=0,liftTo=0,plan=null,nopeAt=-9,phase=0,lastT=0,from=null,now_={},menOld=false,warming=false,side=0,sideTo=0;
 const Q0=new T.Quaternion().setFromEuler(new T.Euler(0,.5,0)),qa=new T.Quaternion(),va=V(),spun=(ax,ang,q)=>{const n=Math.hypot(...ax)||1;return new T.Quaternion().setFromAxisAngle(va.set(ax[0]/n,ax[1]/n,ax[2]/n),ang).multiply(q)};
 function club(kit){lin(A,kit.a);lin(B,kit.b===kit.a?CREAM:kit.b);const bright=(c,o)=>{const m=Math.max(c.r,c.g,c.b);if(m<.06)return o.set(1,.82,.55);o.copy(c).multiplyScalar(1/m);const l=.3*o.r+.59*o.g+.11*o.b;return l>.55?o.multiplyScalar(.55/l):o};bright(A,wA);bright(B,wB);if(Math.min(wB.r,wB.g,wB.b)>.75)wB.lerp(wA,.35);
  for(const m of[fx.conf,fx.drops,fx.drops2,fx.smoke]){m.material.uniforms.A.value.copy(A);m.material.uniforms.B.value.copy(B)}crowd.u.A.value.copy(A).lerp(U.uLamp.value,0);crowd.u.B.value.copy(B);const lift=c=>{const m=Math.max(c.r,c.g,c.b);if(m<.05)c.addScalar(.045)};lift(crowd.u.A.value);lift(crowd.u.B.value);st.tvU.A.value.copy(wA);st.tvU.B.value.copy(wB);fan?.tint(A,B)}
 const HAIR={bald:null,crop:'hair_crop',sweep:'hair_sweep',curls:'hair_curls',fade:'hair_fade',long:'hair_long'},hairOf=l=>l.h||[...new Set((l.style||'crop').split('+').map(x=>x==='beard'?'hair_beard':x in HAIR?HAIR[x]:'hair_crop').filter(Boolean))];
 function dress(f,i,kit,no,look){const l=look||LOOK[i%5];f.worn=[i,kit,no,look];f.setHair(hairOf(l));f.paint(kit,{...l,no})}
 const oldMen=()=>{if(menOld)return;menOld=true;men.forEach((m,i)=>{m.setHair(['hair_fade','hair_sweep','hair_crop','hair_curls'][i]);m.paint(OLD,{skin:[1,0,3,2][i],hair:[1,4,3,1][i],no:4+i})})};
 // ---------- frame helpers ----------
 function reset(){for(const f of all){f.show(false);f.full()}ball.visible=ball2.visible=false;for(const k of['conf','drops','drops2','smoke'])fx[k].visible=false;fx.trail.mesh.visible=st.ballG.visible=false;banner.mesh.visible=false;st.catG.forEach(g=>g.visible=false);cat?.show(false);fan?.show(false);
  U.uGlowCol.value.set(0,0,0);U.uSpotCol.value.set(0,0,0);crowd.u.hype.value=0;crowd.u.wave.value=0;crowd.u.turn.value.set(0,0,0,0);st.tvU.on.value=.3;st.tvU.quiz.value=st.tvU.mood.value=st.tvU.zap.value=0;st.tvU.txt.value=1;net2.mesh.visible=true;for(const p of games.props)p.visible=false}
 const splash=(d,at,dir,s,amt=1)=>{if(s<0||s>3)return;d.visible=true;const u=d.material.uniforms;u.at.value.set(...at);u.dir.value.set(...dir);u.s.value=s;u.amt.value=amt};
 const party=(s,power,smoke)=>{if(s<0)return;now_.party=[s,power,smoke];fx.conf.visible=power>0;fx.conf.geometry.instanceCount=760*power|0;fx.conf.material.uniforms.s.value=s;if(smoke){fx.smoke.visible=true;fx.smoke.material.uniforms.s.value=s;fx.smoke.material.uniforms.amt.value=smoke}};
 const drop=(k,t)=>{if(k<=0)return;banner.mesh.visible=true;now_.ban=banner.u.uDrop.value=Math.min(1,k);banner.u.uSwing.value=k>=1?0:0;banner.u.uSwing.value=Math.exp(-Math.max(0,t)*1.6)*Math.sin(t*5)*.5};
 const cheer=(share,hype,wave,from)=>{now_.cheer=[share,hype,wave];const u=crowd.u;u.share.value=share;u.hype.value=hype;u.wave.value=wave;if(from)u.from.value.set(...from)};
 const comet=(p,past,w,c,k)=>{fx.trail.mesh.visible=true;fx.trail.pts.forEach((q,i)=>q.set(...past(i)));fx.trail.w.value=w;fx.trail.c.copy(c).multiplyScalar(k);st.ballG.visible=true;const u=st.ballG.material.uniforms;u.at.value.set(...p);u.c.value.copy(c).lerp(cW,.25).multiplyScalar(k*.42);u.s.value=w*7;u.st.value=.45;U.uGlowPos.value.set(...p);U.uGlowCol.value.copy(c).multiplyScalar(k*.55)};
 const tmp2=V(),cW=new T.Color(1,1,1),hideBase=f=>{if(f.base)f.base.visible=false};
 // place a kick: the clip's contact point lands on the ball at time tk
 function kick(clip,at,yaw,tk,sp=1){const k=K(clip),c=Math.cos(yaw),s=Math.sin(yaw),[bx,,bz]=k.ball;return{c:clip,t:tk-k.hit/sp,s:sp,x:at[0]-(bx*c+bz*s),z:at[2]-(-bx*s+bz*c),r:yaw,r0:yaw+(k.yaw0||0)*Math.PI/180}}
 const after=(e,s)=>{const k=K(e.c),c=Math.cos(e.r||0),q=Math.sin(e.r||0),[dx,,dz]=k.disp;return[e.x+dx*c+dz*q,e.z-dx*q+dz*c]};
 // flight from a to b in time d, with lift (up) and bend (sideways)
 const fly=(a,b,k,up=0,bend=0)=>{const h=4*k*(1-k);return[mix(a[0],b[0],k)+bend*Math.sin(Math.PI*k)*(1-.25*k),mix(a[1],b[1],k)+up*h,mix(a[2],b[2],k)]};
 const roll=(p,q=Q0)=>{ball.position.set(...p);ball.quaternion.copy(q)};
 const blink=t=>Math.max(0,Math.sin(t*1.7)-.985)*66+Math.max(0,Math.sin(t*.93+2)-.992)*125;
 function keep(s,mode,tk,x=0,sp=1){x+=KX;const e=[{c:'keeper_idle',t:-20-phase,loop:1,x,z:.7,r:0}];if(mode)e.push({c:mode,t:tk,s:sp,x,z:.7,r:0,f:.1});now_.keep=mode&&s>tk?[mode,x]:null;
  if(from?.keep&&mode_()&&s<.72){const[c,x0]=from.keep,[ex,ez]=after({c,x:x0,z:.7,r:0},0);e.length=0;e.push({c,t:-99,x:x0,z:.7,r:0},hopTo(.1,[ex,0,ez,0],[x,0,.7,0],1.6),{c:'keeper_idle',t:.62,o:20+phase+.62,loop:1,x,z:.7,r:0,f:.1})}
  keeper.show(true);keeper.pose(e,s);keeper.morph(s>tk+.3&&mode?{shout:.7,wide:.6}:{blink:clamp(blink(s+phase))})}
 const KX=.62,mode_=()=>mode==='ask'||mode==='team';
 // a toy's hop from one spot to another, turning in the air: crouch, leap, land
 const HOPD=.8;function hopTo(t0,a,b,sp=1.45,f=.12,h=0){return{c:'wall_jump',t:t0,f,w:t=>.12+Math.max(0,t-t0)*sp,fn:t=>{const c=.12+Math.max(0,t-t0)*sp,k=seg(c,.34,.88),q=mix(k,ss(k),.5);let d=b[3]-a[3];return{x:mix(a[0],b[0],q),z:mix(a[2],b[2],q),y:mix(a[1],b[1],q)+h*4*k*(1-k),r:a[3]+d*ss(k)}}}}
 // everything a cut must not jump: lights, strings and the room carry on from the last picture
 const lk=d=>from&&mode!=='title'?ss(seg(now_.t,0,d)):1,cX=new T.Color(),cY=new T.Color();
 function lit(o){const n={lamp:1,moon:1,wake:0,l0:1,l1:1,fill:.8,...o};n.string=n.string??n.wake;n.wa=n.wa||st.cWake;n.wb=n.wb||n.wa;const k=lk(.6),L=from?.L;if(L&&k<1){for(const q of['lamp','moon','wake','l0','l1','fill','string'])n[q]=mix(L[q],n[q],k);n.wa=cX.copy(L.wa).lerp(n.wa,k);n.wb=cY.copy(L.wb).lerp(n.wb,k)}now_.L=n;st.lights(n)}
 const cS=new T.Color(),cR=new T.Color();function strung(k,a,b,t){const q=lk(.6),F=from?.str;if(F&&q<1){k=mix(F[0],k,q);a=cS.copy(F[1]).lerp(a,q);b=cR.copy(F[2]).lerp(b,q)}now_.str=[k,a,b];st.strings(k,a,b,t)}
 // the toy that has played goes back up where he came from, with his base and the ball
 function leave(t){const F=from,k=seg(t,0,.5);if(!F)return;if(F.ban&&k<1)drop(F.ban*(1-ss(k)),9);if(F.party&&t<.7){const[a,b,c]=F.party;party(a+t,b*(1-seg(t,.15,.7)),c*(1-seg(t,0,.5)))}if(F.cheer){const[a,b,c]=F.cheer;cheer(a,b*(1-k),Math.min(c,2.2)*(1-ss(k)))}else cheer(0,0,0);if(F.tv>.3)st.tvU.on.value=mix(F.tv,.3,k);
  const up=85*t*t;if(up>14)return;if(F.hero){const m=men[3];m.show(true);m.pose(F.hero.list,F.hero.s);m.root.position.y+=up;m.root.updateMatrixWorld(true);m.u.lvl.value=F.hero.lvl;m.u.wet.value=0}if(F.base){const m=men[3];if(!F.hero)m.u.lvl.value=F.baseLvl;m.stand(F.base[0],F.base[2],F.base[1]+up);m.base.visible=true;m.base.rotation.z=F.base[3]*(1-k)}if(F.ball){ball2.visible=true;ball2.position.set(F.ball[0],F.ball[1]+up,F.ball[2]);ball2.quaternion.copy(F.bq)}}

 // ---------- the beats that every goal shares ----------
 const HX=0,HZ=11.5,B0=[1.05,.17,9.4],HOP=1.5,WAKE=1.80,LAND=2.03; // the ball never moves until someone kicks it
 const wet=(t)=>{hero.u.lvl.value=mix(2.12,-.25,ss(seg(t,.12,1.2))*.55+seg(t,.12,1.2)*.45);hero.u.wet.value=1-.75*seg(t,1.3,2.2)-.25*seg(t,2.2,3.6);splash(fx.drops,[HX,1.75,HZ+.05],[0,.35,.5],t-.14,.55)};
 // he remembers: paint runs down from the head, he breathes in, looks at his own shirt, and hops off the base
 function wake(t,{glow=1}={}){hero.show(true);hero.pose(plan.moves,t);hero.stand(HX,HZ);wet(t);
  const k=seg(t,.12,1.2);hero.morph(t<.42?{wide:0}:{wide:bump(t,.42,.6,1,1.4),grin:seg(t,1,1.4)*.9,blink:bump(t,.38,.42,.44,.5)});
  const g=bump(t,.1,.4,.9,1.5)*glow;U.uGlowPos.value.set(HX,mix(2.2,.3,k),HZ+1.1);U.uGlowCol.value.copy(wA).multiplyScalar(g*.38);ball.visible=true;roll(B0);
  const q=ss(seg(t,0,1.8));return{p:a3([.5,1.75,HZ+5.4],[-.55,1.12,HZ+3.9],q),l:a3([0,1.35,HZ],[.05,1.25,HZ],q),f:mix(33,38,q),ap:.42}}
 // the last frame: he faces us, the stand and the banner behind him, room for the interface above and below
 const endCam=(k,p,from)=>{const q=ss(k),[x,z]=p.fin,D=6.9+Math.max(0,z-9.7)*.35,T=.4557*6.9/D,e={p:[x*.6,2.15,z+D],l:[x*.6,2.15+.103*T/.4557*(D+6.7),z-6.7],f:2*Math.atan(T)*180/Math.PI};from=from||{p:[x+1.3,1.0,z+3.9],l:[x,1.35,z-3],f:47};return{p:a3(from.p,e.p,q),l:a3(from.l,e.l,q),f:mix(from.f,e.f,q),ap:.2,to:[x,1.2,z]}};

 const travel=(c,o)=>{hero.pose([{c,t:0,x:0,z:0,r:0,f:0}],o);const v=hero.at('hips');return v.z};
 // a celebration joined part-way: the root is moved back so the hips start where he stands
 const join=(c,t,o,x,z,r,f=.14,sp=1)=>{const d=travel(c,o),D=K(c).disp[2];return{c,t,o,s:sp,x:x-Math.sin(r)*d,z:z-Math.cos(r)*d,r,f,end:[x+Math.sin(r)*(D-d),z+Math.cos(r)*(D-d)],stop:t+(K(c).dur-o)/sp}};
 const seat=()=>({c:'idle_grey',t:-9,x:HX,z:HZ,f:0}),awake=()=>({c:'wake',t:.22,s:1.5,x:HX,z:HZ,f:.12}),fwd=(e)=>{const[x,z]=after(e);return[x,0,z,e.r]};
 const hold=(e,d=.45)=>{const D=K(e.c).dur;return{...e,t:e.stop-.02,f:.02,w:t=>D-.02-d*.5*(1-Math.cos((t-e.stop+.02)*1.7))}};
 const rest=(e,f=.35)=>({c:'idle',t:e.stop,x:e.end[0],z:e.end[1],r:0,loop:1,f});
 // ---------- plans: times and places, worked out once when the answer is known. Every goal starts from the same base and the same ball ----------
 const PLAN={
  1(){const at=B0,tk=LAND+1.0,k=kick('tapin',at,Math.PI+.12,tk),th=tk+1.75,to=[-1.05,.17,-.12],T1=th+.12,L=T1+HOPD/1.45,s0=fwd(k),c={c:'celebrate_small',t:L,x:s0[0],z:s0[2],r:0,f:.14,end:[s0[0],s0[2]],stop:L+1.75};
   return{at,to,tk,th,end:L+1.8,up:0,bend:0,rate:[[99,1]],moves:[seat(),awake(),hopTo(HOP,[HX,.0,HZ,0],[k.x,0,k.z,k.r0]),k,{c:'idle',t:tk+1.0,x:s0[0],z:s0[2],r:k.r,loop:1,f:.35},hopTo(T1,s0,[s0[0],0,s0[2],0]),c,rest(c)],fin:c.end,cel:T1,keeper:['keeper_shrug',th-1.1],share:.02,hype:.4}},
  2(){const at=B0,tk=LAND+1.05,k=kick('drive',at,Math.PI+.36,tk),th=tk+.62,to=[-2.72,.42,-.12],T1=tk+1.02,L=T1+HOPD/1.45,s0=fwd(k),c={c:'celebrate_small',t:L,x:s0[0],z:s0[2],r:0,f:.14,end:[s0[0],s0[2]],stop:L+1.75};
   return{at,to,tk,th,end:L+1.8,up:.42,bend:.35,rate:[[99,1]],moves:[seat(),awake(),hopTo(HOP,[HX,0,HZ,0],[k.x,0,k.z,k.r0]),k,hopTo(T1,s0,[s0[0],0,s0[2],0]),c,rest(c)],fin:c.end,cel:th+.62,keeper:['keeper_dive_R',tk+.10,1.2],share:.42,hype:.55}},
  3(){const at=B0,tk=LAND+1.40,k=kick('freekick',at,Math.PI+.02,tk),th=tk+1.12,to=[-2.80,1.98,-.12],T1=tk+1.30,L=T1+HOPD/1.5,s0=fwd(k),r=.10,c=join('celebrate_slide',L-.05,1.15,s0[0]+.62,s0[2],r);
   return{at,to,tk,th,end:c.stop,up:1.36,bend:1.15,rate:[[tk-.20,1],[.70,.42],[1.3,.70],[99,1]],moves:[seat(),awake(),hopTo(HOP,[HX,0,HZ,0],[k.x,0,k.z,k.r0]),k,hopTo(T1,s0,[s0[0]+.62,0,s0[2],r],1.5),c,hold(c)],fin:c.end,cel:th+.72,keeper:['keeper_dive_R',tk+.52,1.1],share:.75,hype:.8,ban:.8}},
  4(){const f=kick('flick',B0,Math.PI,2.74);f.o=.10;f.t+=.10;const tf=2.74,tk=4.15,at=[f.x-.133,1.94,f.z-.894],k=kick('overhead',at,0,tk),T2=3.32;k.o=K('overhead').hit-(tk-T2);k.t=T2;k.f=.12;const th=tk+.62,to=[-2.72,2.0,-.12],h1=[.62,0,10.55,Math.PI-.55],up=T2-HOPD/2.1,end=fwd({...k,c:'overhead'}),S=T2+(3.35-k.o),c={c:'celebrate_small',t:S,x:end[0],z:end[2],r:0,f:.25,end:[end[0],end[2]],stop:S+1.75};
   return{at,to,tk,th,tf,end:S+1.8,up:.24,bend:0,rate:[[tk-.32,1],[1.9,.16],[.35,.55],[99,1]],moves:[seat(),awake(),hopTo(HOP,[HX,0,HZ,0],h1),{c:'run',t:LAND,s:1.2,loop:1,x:h1[0],z:h1[2],r:h1[3],f:.1,fn:t=>{const q=seg(t,LAND,f.t);return{x:mix(h1[0],f.x,q),z:mix(h1[2],f.z,q),r:mix(h1[3],Math.PI,ss(q))}}},{...f,f:.12},hopTo(up,[f.x,0,f.z,Math.PI],[k.x,0,k.z,2*Math.PI],2.1,.08),{...k,r:0},c,rest(c)],fin:c.end,cel:th+.95,keeper:['keeper_dive_R',tk+.10,1.2],share:.92,hype:.95,ban:1,smoke:.25}},
  5(){const tk=9.35,at=[-.6,.17,17.5],k=kick('cannon',at,Math.PI-.17,tk),th=tk+.72,to=[2.62,1.95,-.12],s0=fwd(k),R0=tk+.80,v=4.057*1.3,gx=1.02,gz=9.0,dist0=Math.hypot(s0[0]-gx,s0[2]-gz),R1=R0+dist0/v,yaw=Math.atan2(gx-s0[0],gz-s0[2]),yr=yaw<0?yaw+2*Math.PI:yaw,L=R1+HOPD/1.6,c=join('celebrate_big',L-.04,.85,gx,gz,0);
   return{at,to,tk,th,end:c.stop,up:.62,bend:-.9,rate:[[tk-.15,1],[1.55,.22],[.9,.62],[99,1]],moves:[],fin:c.end,cel:th+2.45,keeper:['keeper_wrongfoot',tk+.27],share:1,hype:1.15,ban:1,smoke:.8,tear:true,fan:2.35,run:5.35,k,
    tail:[{c:'sprint',t:R0,s:1.3,loop:1,x:s0[0],z:s0[2],r:yr,f:.22,fn:t=>{const q=seg(t,R0,R1);return{x:mix(s0[0],gx,q),z:mix(s0[2],gz,q)}}},hopTo(R1,[gx,0,gz,yr],[gx,0,gz,2*Math.PI],1.6,.1),c,hold(c)]}}};
 const bend=(r,t)=>{let s=0;for(const[d,v]of r){if(t<=d)return s+t*v;s+=d*v;t-=d}return s},unbend=(r,s)=>{let t=0;for(const[d,v]of r){if(s<=d*v)return t+s/v;s-=d*v;t+=d}return t};
 const sub=(p,q)=>[p[0]-q[0],p[1]-q[1],p[2]-q[2]],dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);

 const draw={
  // ---------- opening: moon, rafters, down to the lit table ----------
  title(t){const on=t<1.15?0:t<1.24?.5:t<1.32?.12:1,on2=t<1.62?0:1;lit({lamp:on||on2?1:.0,l0:on,l1:on2*(t<1.7?.4:1),moon:mix(1.7,1,seg(t,1.1,2)),wake:.42*seg(t,2.1,4),wa:oB,fill:.75,string:seg(t,1.8,2.2)});
   strung(seg(t,1.9,4.6),oA,oB,t);st.goalBulbs(30*seg(t,1.4,2.2),t,t>2.4,oA,oB);drop(easeOut(seg(t,2.0,3.1)),t-3.1);cheer(.42,.34*seg(t,2.4,3.2),seg(t,2.2,4)*3,[0,0,-6]);st.board(t<1.2?'':'0');
   hero.show(true);hero.stand(.0,HZ);hero.pose([{c:'idle_grey',t:-9,x:0,z:HZ,f:0}],0);hero.grey();const c=(t-3.4)%9;if(t>3.4){hero.u.lvl.value=c<5?mix(2.1,-.2,ss(seg(c,0,1.8))):mix(-.2,2.1,ss(seg(c,6.2,7.6)));hero.u.wet.value=.8;hero.morph({blink:clamp(blink(t)),grin:.6*bump(c,1.4,2,6,6.6)})}
   ball.visible=true;roll(B0);keep(t,null,0);now_.cat=['window',0];cat?.window(t+phase,0);
   const q=ss(seg(t,0,3.5)),q2=easeOut(seg(t,0,3.4));const sway=Math.sin(t*.23)*.5*seg(t,3,6);
   return{p:[mix(10,sway,q2),mix(34,2.5,ss(seg(t,.2,3.4))),mix(62,17.4,q2)],l:[mix(0,0,q),mix(44,4.55,ss(seg(t,.1,2.9))),mix(-90,2,q)],f:mix(44,50,q),foc:mix(110,6.2,ss(seg(t,1.4,3.3))),ap:mix(.12,.16,q)}},
  // ---------- the question: a grey toy, thirty bulbs, and something behind the stand ----------
  ask(t){const low=seg(left,.32,.0),fl=left<.12?.72+.28*Math.sign(Math.sin(t*31)*Math.sin(t*17)):1;lit({lamp:mix(1,.42,low)*fl,moon:mix(1,1.35,low),wake:.2,wa:oB,fill:mix(.8,.5,low),string:.6});strung(1,oB,oB,t);st.goalBulbs(Math.min(Math.ceil(left*30),Math.floor(t*70)),t,false,A,B);st.board(goals);leave(t);
   hero.show(true);const t1=t-(from?.swoop?.88:from?.hero||from?.base?.length?.32:0),fall=t1<0?9:Math.max(0,6*(1-(t1/.34)**2)),w=t1>.34?Math.exp(-(t1-.34)*3.2)*Math.sin((t1-.34)*19)*.16:0,nk=Math.exp(-(t-nopeAt)*4)*Math.sin((t-nopeAt)*26)*(t>nopeAt?.22:0);
   hero.stand(HX,HZ,fall);hero.pose([{c:'idle_grey',t:-9,x:HX,z:HZ,y:fall,f:0,r:nk}],0);hero.root.rotation.z=w;hero.base.rotation.z=w*.8;hero.grey();
   const bt=t1-.46,by=bt<0?Math.max(0,-bt*13):Math.max(0,bt<.44?4.9*bt*(.44-bt):bt<.66?4.9*(bt-.44)*(.66-bt):0);ball.visible=t1>=0;roll([B0[0],.17+by,B0[2]]);
   keep(t,null,0,0);if(cat){const F=from?.cat?.[0],T=t+phase;
    if(F==='big'&&t<.55)cat.duck(T,t/.5,from.cat[1]);else if(F==='lurk'&&t<.5)cat.lurk(T,from.cat[1]*(1-t/.5));
    else if(left>.44){const y=(F==='window'?from.cat[1]*(1-ss(seg(t,0,.5))):1-ss(seg(t,.9,1.6)))+ss(seg(left,.50,.44))*(left<.5?1:0);now_.cat=['window',Math.min(1,y)];cat.window(T,Math.min(1,y))}else if(left<.36){const k=seg(left,.34,.1);now_.cat=['lurk',k];cat.lurk(T,k)}else now_.cat=null}
   const k=from?1:easeOut(seg(t,0,1.2)),br=Math.sin(t*.31),pb=ss(seg(left,.36,.12));return{p:[mix(1.4,.42,k)+br*.16,mix(3.2,1.95,k)-pb*.5,HZ+mix(9,6.6,k)+pb*2.6],l:[.06,mix(2.6,1.75,k)+pb*3.4,HZ-4-pb*6],f:mix(50,45,k)+pb*15,foc:mix(9,6.6,k),ap:.24}},
  // ---------- a right answer ----------
  shot(t){const p=plan,{tier}=arg,s=bend(p.rate,t),ks=s-p.tk,rs=s-p.th;let C,Lg={lamp:1,moon:.85,wake:.18,wa:wA,wb:wB,fill:.8,string:.5},str=0;
   if(cat&&!(tier===5&&t>p.fan&&t<p.run)){const F=from?.cat;if(F?.[0]==='window'){const y=F[1]*(1-ss(seg(t,0,.4)));now_.cat=['window',y];cat.window(t+phase,y)}else if(F?.[0]==='lurk'&&t<.7)cat.lurk(t+phase,F[1]*(1-seg(t,.1,.7)));else if(t>.8){const y=1-ss(seg(t,p.th,p.th+.8));now_.cat=['window',y];if(y<1)cat.window(t+phase,y)}}
   if(tier===3)wall(s,p);
   if(t<WAKE){C=wake(t);keep(t,null,0,0);Lg.lamp=mix(.9,.66,bump(t,.05,.3,1,1.6));Lg.fill=.55;cheer(p.share,.0,0)}
   else{
    hero.show(true);if(tier!==5||t<p.fan||t>p.run)hero.stand(HX,HZ);wet(t);hero.pose(p.moves,s);
    let bp=B0,q=Q0;const T=p.th-p.tk;
    if(ks<0){if(p.tf&&s>p.tf){const a=s-p.tf,D=p.tk-p.tf,v=(p.at[1]-.17)/D+4.9*D,k=a/D;bp=[mix(B0[0],p.at[0],k),.17+v*a-4.9*a*a,mix(B0[2],p.at[2],k)];q=spun([1,.15,0],a*9,Q0)}}
    else{q=p.spin(Math.min(ks,T));bp=p.path(Math.min(ks,T))}
    const nb=net.run(rs,p.hit,p.tear);if(rs>=0&&nb){bp=nb.p;q=nb.q}ball.visible=true;roll(bp,q);
    if(tier>1&&ks>0&&rs<.55){const past=i=>{const q=Math.max(0,ks-i*(tier===5?.013:.010));return q>=T?bp:p.path(q)},kk=(rs>0?1-rs/.55:1)*[0,0,.35,.7,.8,rs<0?.55:.9][tier];comet(bp,past,tier===5?.24:.17,wA,kk)}
    keep(s,p.keeper[0],p.keeper[1],0,p.keeper[2]);
    // the crowd wakes from the goal outwards
    if(rs>0)cheer(p.share,p.hype*clamp(rs*3),rs*(tier>3?2.4:1.7),[0,0,-5]);else cheer(p.share,0,0);
    const inCel=s>=p.cel;hero.morph(s<LAND+.1&&tier<5?{grin:.9}:ks<-.6?{grin:.5}:ks<.2?{shout:.35,wide:.5}:rs<0?{wide:.7}:{grin:1,shout:tier>2?.5+.4*Math.sin(s*7):0,blink:clamp(blink(s))});
    if(p.ban&&rs>.12)drop(easeOut(seg(rs,.15,1.05))*p.ban,rs-1.05);if(tier>2&&rs>0)party(rs,[0,0,0,.35,.6,1][tier],p.smoke);
    C=cams[tier](t,s,ks,rs,bp,p,inCel)||{};
    if(tier>2&&rs>0){const w=clamp(rs*2.5);Lg.wake=[0,0,0,.7,1.0,1.5][tier]*w+.18;str=seg(rs,0,1.2)*[0,0,0,.35,.6,1][tier];st.tvU.on.value=tier>3?mix(.3,1,w):.3}
    if(tier===5&&rs>0)fan?.cheer(t);if(tier===5)five(t,s,ks,rs,bp,p,Lg,x=>{str=x});
    C.shake=(C.shake||0)+(rs>0?Math.exp(-rs*[0,9,7,6,5,3][tier])*[0,0,.04,.08,.13,.30][tier]:0);C.fringe=(tier>3&&rs>0?Math.exp(-rs*5)*[0,0,0,0,.8,1.4][tier]:0)+(tier>3&&ks>0&&ks<.12?.5:0);C.flash=tier===5&&rs>0?Math.exp(-rs*11)*.5:0}
   lit(Lg);strung(str,wA,wB,t);st.goalBulbs(30,t,rs>0&&tier>1,wA,wB);st.board(rs>0?(rs>.6?'+'+tier:tier===5?'GOAL!':'GOAL'):goals);return C},
  // ---------- no answer ----------
  cat(t){return cat?cat.scene(t,{goals,hero,ball,keep,roll,st,lit,strung,oB,arg,B0,HX,HZ,from,now:now_,phase,seat}):{p:[0,2,18],l:[0,2,0],f:45}},
  // ---------- the front page: the attic is the menu. Every game has its own spot, and visit(n) flies there ----------
  home(t){const q=calm?1:ss(clamp((t-vT)/vD)),a=vC||SPOTS[vA],b=SPOTS[vB],m=(x,y)=>mix(x,y,q),here=q<.5?vA:vB,near=n=>(n===vA?1-q:0)+(n===vB?q:0),up=n=>ss(clamp(near(n)*2-1)),low=vA<4||vB<4||vB>6||vA>6,wideA=W/H>1.05;
   const on=calm?1:t<.95?0:t<1.03?.6:t<1.12?.1:1,L={};for(const n of['lamp','moon','wake','fill','string'])L[n]=m(SPOTS[vA].L[n],b.L[n]);L.lamp*=on;L.fill*=.3+.7*on;L.wake*=on;L.string*=calm?1:seg(t,1.2,2.2);lit({...L,wa:oB});strung(L.string,oA,oB,t);st.goalBulbs(on?Math.floor(clamp((t-1.1)*1.4)*30):0,t,up(1)>.9,oA,oB);
   const LT=['M_SSI','MESSI','SAL_H','SALAH','HEN_Y','HENRY'];st.board(here===2?LT[Math.floor(t/1.7)%6]:here===8?['TOP10','10/10'][Math.floor(t/2.2)%2]:t<1.0&&!calm?'':arg.board||'MIAOW');
   if(cat){if(here===0||here===7){now_.cat=['big',t%4];cat.greet(t+phase,here===7?1:up(0),gz[0],gz[1],on?1:.9)}else if(here>3){now_.cat=['window',0];cat.window(t+phase,-.07)}else{const e=Math.max(up(2),up(8));now_.cat=['lurk',e];cat.lurk(t+phase,e)}}
   cheer(.42,on*.30,on?2.2:0,[0,0,-6]);if(here===7)games.three(calm?9:t-vT-vD*.5);if(low){hero.show(here!==7);hero.stand(0,HZ);hero.pose([{c:'idle_grey',t:-9,x:0,z:HZ,f:0}],0);hero.grey();const c=(t+2.2)%9;hero.u.lvl.value=c<5?mix(2.1,-.2,ss(seg(c,0,1.8))):mix(-.2,2.1,ss(seg(c,6.2,7.6)));hero.u.wet.value=.8;hero.morph({blink:clamp(blink(t)),grin:.6*bump(c,1.4,2,6,6.6)});ball.visible=here!==7;roll(B0);keep(t,null,0);drop(easeOut(up(1)),9);
    // two toys by the clock, sizing each other up; the light goes from one to the other
    if(here!==7)[0,1].forEach(j=>{const f=men[j],s=j?1:-1;f.show(true);if(f.base)f.base.visible=false;f.full();f.root.rotation.z=0;f.pose([{c:'keeper_idle',t:-20,loop:1,o:j*.8,x:CLOCK[0]+s*1.02,y:CLOCK[1],z:CLOCK[2],r:-s*.42,f:0}],t);f.morph({blink:clamp(blink(t+j*2.1)),wide:.35,worried:.35})})}
   if(here===3){const j=ss(clamp(Math.sin(t*1.5)*2.4+.5)),x=CLOCK[0]+mix(-1.02,1.02,j);aim([x,CLOCK[1]+9,CLOCK[2]+7],[x,CLOCK[1]+1.1,CLOCK[2]],.987,.85*up(3))}
   if(here===5){const n=(t*.75)%3,j=Math.floor(n),x=[21.5,29,37],u=ss(seg(n-j,.72,1));aim([mix(x[j],x[(j+1)%3],u)-6,46,-22],[mix(x[j],x[(j+1)%3],u),37,-62],.9905,3.2*up(5))}
   st.tvU.on.value=mix(.3,1,near(4));st.tvU.quiz.value=near(4);
   // a flight goes over things, not through them; the first second leans in on the cat
   const far=dist(a.p,b.p),arc=Math.sin(Math.PI*q)*(far>14?far*.16:0),z=vA===0&&vB===0?(1-(calm?1:easeOut(seg(t,.9,2.6))))*1.6:0,F=x=>x===vC?x.f:x.f*(wideA?x.w:1);
   return{p:[m(a.p[0],b.p[0])+Math.sin(t*.23)*.12,m(a.p[1],b.p[1])+arc,m(a.p[2],b.p[2])-z],l:a3(a.l,b.l,q),f:m(F(a),F(b)),foc:m(a.foc,b.foc),ap:m(a.ap,b.ap),sx:wideA?-.17:0}},
  survey(t){lit({lamp:1,moon:1.1,wake:.5,wa:oB,fill:.8,string:1});strung(1,oA,oB,t);st.goalBulbs(30,t,false,oA,oB);keep(t,null,0,0);if(cat&&arg.cat)cat.lurk(t+phase,arg.cat);return{ap:.02,...arg.C}},
  // ---------- team photo ----------
  team(t){lit({lamp:1,moon:.9,wake:.75,wa:oA,wb:oB,fill:1.05,string:1});strung(1,oA,oB,t);st.goalBulbs(30,t,true,oA,oB);leave(t);cheer(1,.5*seg(t,.2,.9),seg(t,.1,1.4)*4,[0,0,-6]);if(t>.5)drop(easeOut(seg(t,.5,1.3)),t-1.3);st.board(arg.score);if(t>1.2)party(t-1.2,arg.score>=18?1:arg.score>=8?.5:.15,arg.score>=18?.4:0);
   const F=[hero,...men],X=[-1.86,0,1.98,-.90,.74],Z=[8.4,8.1,8.4,9.7,9.7];F.forEach((f,i)=>{const m=arg.list[i];if(!m||i===3&&t<.45&&from?.hero)return;f.show(true);const d=Math.max(0,t-.45-.1*i),fall=Math.max(0,8*(1-(d/.36)**2));f.root.rotation.z=0;
    if(m.kit){f.pose([{c:'photo_'+(i+1),t:-9,x:X[i],z:Z[i],y:fall,r:-X[i]*.10,f:0}],0);if(f.base)f.base.visible=false;f.full();f.morph({grin:i%2?1:.8,blink:clamp(blink(t+i*1.7)),shout:i===1?.5:0})}
    else{f.pose([{c:'idle_grey',t:-9,x:X[i],z:Z[i],y:fall,r:0,f:0}],0);f.stand(X[i],Z[i],fall);if(f.base)f.base.rotation.z=0;f.grey()}});
   ball.visible=t>.3;roll([0,.17+Math.max(0,7*(1-((t-.3)/.4)**2)),10.35]);keep(t,null,0,0);if(cat){const b=from?.cat?.[0]==='big';if(b&&t<.55)cat.duck(t+phase,t/.5,from.cat[1]);else cat.window(t+phase,b?1-ss(seg(t,.8,1.4)):0)}
   if(arg.snap)banner.mesh.visible=false; // half a banner looks like a mistake: the photo shows the scoreboard instead
   return arg.snap?{p:[.1,2.0,17.6],l:[0,2.06,6],f:37.6,foc:8.7,ap:.14}:{p:[.08+Math.sin(t*.4)*.3,2.0,19.9],l:[.08,2.8,6],f:47,foc:10.6,ap:.17}}};

 // ---------- the other games: their own file, the same tools ----------
 const games=makeGames({S,st,cat,men,hero:()=>hero,left:t=>leftR?clamp(leftV-leftR*(performance.now()-leftAt)/1000):left,lit,strung,dress,blink,oA,oB,cheer,aim:(...a)=>aim(...a),calm:()=>calm,wide:()=>W/H>1.05,phase:()=>phase,gaze:(x,y)=>{gzTo=[x,y]},gz:()=>gz,
  crowdIdle:t=>cheer(.42,.22,t*.0+2.2,[0,0,-6]),catAway(c,t){now_.cat=null},catAt(c,x,y,z,k,t){now_.cat=['lurk',k];c.peek(t+phase,k,x,y,z)},catSmug(c,t,R){c.smug(t+phase,R)}});
 for(const n in games.draw)draw[n]=games.draw[n];
 const pads=makePads(S);

 // ---------- cameras for the five goals ----------
 // the camera follows the ball in and stays on it: it hits the net, drops, and lies still
 const inNet=(rs,b,p,c)=>{const X=p.to[0],k=ss(seg(rs,-.2,.9)),e={p:[X*mix(.70,.99,k),mix(1.75,1.25,k),mix(5.4,3.3,k)],l:[mix(X*.95,b[0]*.93,k),mix(b[1],.55,ss(seg(rs,.1,.8))),-1.4],f:mix(50,40,k)};if(!c)return{...e,to:b,ap:.22};const q=ss(seg(rs,-.12,.38));return{p:a3(c.p,e.p,q),l:a3(c.l,e.l,q),f:mix(c.f,e.f,q),to:b,ap:.22,roll:(c.roll||0)*(1-q)}};
 const strikeCam=(ks,p)=>{const j=ss(seg(ks,-.10,.24));return{p:[p.at[0]+4.15-j*.25,.62,p.at[2]+1.15-j*.2],l:[p.at[0]-.2,mix(.92,1.05,j),p.at[2]+.28-j*.42],f:47,to:[p.at[0]-.2,1,p.at[2]+.2],ap:.26,roll:-.02}};
 const cams={
  1(t,s,ks,rs,b,p,cel){if(cel)return endCam(seg(s,p.cel,p.cel+1.5),p);const k=ss(seg(ks,-.35,1.7)),j=ss(seg(t,WAKE,p.tk));return{p:[mix(mix(2.1,1.9,j),.45,k)+1.3*Math.sin(Math.PI*k),mix(.95,.7,k),mix(mix(16.2,15.0,j),4.9,k)],l:[mix(.25,-.32,k),mix(1.0,.85,k),mix(6,-1,k)],f:mix(47,49,k),to:ks<0?[.7,.9,10]:b,ap:.3}},
  2(t,s,ks,rs,b,p,cel){if(cel)return endCam(seg(s,p.cel,p.cel+1.3),p);if(ks<.23){const k=ss(seg(t,WAKE,p.tk)),j=ss(seg(ks,-.05,.23));return{p:[mix(2.45,2.15,k),mix(.42,.58,k),mix(16.0,14.3,k)],l:[mix(.55,.42,k)-j*.15,mix(1.15,1.0,k),7.2],f:mix(47,48,k),to:[.9,.9,10.6],ap:.30,roll:mix(.04,-.02,k)}}
   const k=seg(ks,.23,.62);return inNet(rs,b,p,{p:[b[0]+mix(.55,.9,k),Math.max(.34,b[1]+mix(.24,.6,k)),b[2]+mix(2.1,3.0,k)],l:[mix(b[0]-.2,b[0]+.05,k),mix(.7,.8,k),Math.min(b[2]-3,-1)],f:mix(50,52,k),roll:mix(-.10,-.03,k)})},
  3(t,s,ks,rs,b,p,cel){if(cel){const h=hero.at('hips',tmp2);return endCam(seg(s,p.cel+.2,p.end-.5),p,{p:[h.x-.5,.85,h.z+5.2],l:[h.x-.1,1.25,h.z-3],f:50})};if(ks<.34){const k=ss(seg(t,WAKE+.5,p.tk)),j=ss(seg(ks,0,.34));return{p:[mix(1.35,2.05,k),mix(.75,.85,k),mix(18.4,14.9,k)],l:[mix(-.28,.50,k)-j*.1,mix(1.15,1.05,k)+j*.12,7.5],f:mix(46,48,k),to:[.6,.9,10.6],ap:.28}}
   const k=seg(ks,.34,1.0);return inNet(rs,b,p,{p:[b[0]+mix(.6,.8,k),b[1]+mix(.55,.5,k)+.55*bump(k,.05,.35,.5,.8),b[2]+mix(1.9,3.0,k)],l:[mix(b[0],p.to[0],.4),mix(b[1],1.3,.5),b[2]-5],f:mix(50,56,k),roll:mix(-.08,.08,k)})},
  4(t,s,ks,rs,b,p,cel){if(cel)return endCam(seg(s,p.cel+.2,p.end-1.1),p,{p:[p.fin[0]+1.7,.70,p.fin[1]+4.0],l:[p.fin[0]+.12,.95,p.fin[1]-.4],f:48});
   const hp=hero.at('hips',tmp2),hb=[hp.x,hp.y,hp.z],tq=unbend(p.rate,p.tk),k0=ss(seg(t,WAKE,p.tf)),orb=seg(t,p.tf-.2,tq+.15);if(rs<-.10){splash(fx.drops2,p.at,[.1,.2,-1.6],ks,.8);
     const a=mix(1.0,-.55,ss(orb)),r=mix(5.6,4.5,ss(orb)),hi=Math.max(0,b[1]-2);const w=mix(.14,.36,orb);return{p:[mix(mix(3.6,3.9,k0),hb[0]+Math.sin(a)*r,ss(seg(orb,0,.25))),mix(mix(.75,.6,k0),mix(.5,.95,orb),ss(seg(orb,0,.25))),mix(mix(15.4,13.6,k0),hb[2]+Math.cos(a)*r,ss(seg(orb,0,.25)))],l:[mix(hb[0],b[0],w),mix(hb[1],b[1],mix(.10,.36,orb))+.2+hi*.18,mix(hb[2],b[2],w)],f:47+hi*2.5,to:hb,ap:mix(.26,.40,orb),roll:mix(0,.08,ss(orb))}}
   const k=seg(rs,-.10,.9);return inNet(rs,b,p)},
  5(t,s,ks,rs,b,p,cel){if(ks>=0&&ks<.19)return strikeCam(ks,p);if(rs<.62&&ks>=.19){const k=clamp((ks-.19)/(p.th-p.tk-.19)),q=easeIn(k);return inNet(rs,b,p,{p:[b[0]+mix(.6,-.5,k),b[1]+mix(.28,.42,k),b[2]+mix(3.4,2.5,k)],l:[b[0]+mix(-.1,.3,k),b[1]+mix(.25,.05,k),b[2]-4],f:mix(52,66,q),roll:mix(.10,-.12,k)})}
   if(rs>=-.02){if(rs<.62)return null
    // the whole attic, awake
    if(!cel){const k=ss(seg(rs,.62,2.45));return{p:[mix(-9,-15,k),mix(5,15,k),mix(24,45,k)],l:[mix(0,2,k),mix(6,12,k),-14],f:mix(56,60,k),foc:mix(20,46,k),ap:.05}}return endCam(seg(rs,2.75,4.3),p,{p:[p.fin[0]+.9,.75,p.fin[1]+3.9],l:[p.fin[0]-.1,1.55,p.fin[1]-4],f:49})}
   return null}};
 // the wall drops onto the grass while he wakes, so it is already there when we turn round
 function wall(s,p){men.forEach((m,i)=>{const x=-.62+i*.76,z=4.4,r=Math.atan2(B0[0]-x,B0[2]-z)*.8,a=s-.55-i*.11,y=Math.max(0,6*(1-(a/.36)**2));if(a<0)return;m.show(true);if(m.base)m.base.visible=false;m.pose([{c:'keeper_idle',t:-20,loop:1,o:i*.3,x,z,y,r},{c:'wall_jump',t:p.tk+.06+i*.035,x,z,r,f:.08}],s);m.root.rotation.z=a>.36?Math.exp(-(a-.36)*6)*Math.sin((a-.36)*24)*.10:0;m.morph(s>p.tk+.2?{worried:1,wide:.5}:{worried:.6})})}
 // the five-pointer: lights out, one man who remembers, the attic wakes, the run, the cannon
 function five(t,s,ks,rs,b,p,L,setStr){
  if(t<p.fan){const k=seg(t,WAKE,p.fan);L.lamp=k<.12?.7:k<.2?.2:k<.27?.5:0;L.moon=1.25;L.wake=0;L.fill=.15;L.string=0;hero.morph({grin:0,worried:.8*seg(k,.1,.4),wide:.8*k});const w=wake(WAKE-.0001,{glow:0});hero.pose(p.moves,t);const q=k*.5;Object.assign(cut,w,{p:[w.p[0]+q*.3,w.p[1],w.p[2]+q],roll:0,foc:undefined});return}
  if(t<p.run){const k=seg(t,p.fan,p.run),F=fan?.home||[-3.2,3.6,-8.0];L.lamp=0;L.moon=1.35;L.wake=.55*seg(k,.55,1);L.fill=.10;L.string=1;setStr(seg(k,.45,1)*.45);hero.show(false);ball.visible=false;cheer(0,0,0);fan?.act(t-p.fan,p.run-p.fan);U.uSpotPos.value.set(F[0]-2,F[1]+9,F[2]+6);U.uSpotDir.value.set(2,-8.4,-6).normalize();U.uSpotCos.value=.955;U.uSpotCol.value.setRGB(1,.86,.62).multiplyScalar(1.9*seg(t,p.fan+.1,p.fan+.5));
   const q=ss(k);Object.assign(cut,{p:[F[0]+mix(2.4,.55,q),F[1]+mix(2.2,1.35,q),F[2]+mix(8.2,3.0,q)],l:[F[0],F[1]+mix(.8,1.12,q),F[2]],f:mix(40,34,q),to:[F[0],F[1]+1.1,F[2]],ap:.4,roll:0,foc:undefined});return}
  if(ks<0){const k=seg(t,p.run,p.tk),r=p.runZ(s);L.lamp=k<.04?0:k<.07?.6:k<.1?.2:mix(.45,1,seg(k,.1,.5));L.moon=1.1;L.wake=mix(.35,1.1,k);L.fill=.8;L.string=1;setStr(mix(.45,.95,k));cheer(1,.55*seg(k,.1,.5),k*3.2,[-3,0,-8]);
   ball.visible=true;const bz=p.ballRun(s);roll(bz,spun([-1,0,0],(p.z0-bz[2])/.17,Q0));runners(s,p);const lat=mix(5.4,4.0,ss(k)),end=ss(seg(t,p.tk-.85,p.tk-.10));const cp=[r[0]+lat,mix(.55,.45,k),r[1]+mix(-3.4,1.6,ss(seg(k,.15,.85)))],cl=[r[0],1.05,r[1]-mix(.2,.75,k)];const kc=strikeCam(ks,p),kp=kc.p,kl=kc.l;
   Object.assign(cut,{p:a3(cp,kp,end),l:a3(cl,kl,end),f:mix(mix(50,54,k),kc.f,end),to:[r[0],1,r[1]],ap:.24,roll:mix(mix(-.06,.08,k),kc.roll,end),foc:undefined,shake:.012});return}
  if(rs<0){L.lamp=mix(1,.35,seg(ks,.19,.32));L.wake=.8;setStr(.95)}else{L.lamp=1;L.wake=1.25;setStr(1);if(rs>.62){const w=1-seg(rs,2.3,3.4);L.wake=mix(1.25,1.7,w);L.moon=mix(.85,1.2,w)}}}
 // the spots: cat, pitch, flip board, clock, TV, scarves, moon
 const CLOCK=[9.4,7.42,-11.6],SPOTS=[
  {p:[0,9.6,9.4],l:[0,12.0,-13],f:53,w:.72,foc:31,ap:.10,L:{lamp:.62,moon:1.55,wake:.22,fill:.6,string:.8}},
  {p:[.2,2.3,18.2],l:[0,4.2,2],f:58,w:.86,foc:6.8,ap:.16,L:{lamp:1,moon:1,wake:.42,fill:.8,string:1}},
  {p:[-1.0,9.8,6.2],l:[0,10.4,-13],f:46,w:.68,foc:19.4,ap:.14,L:{lamp:.9,moon:1.2,wake:.35,fill:.8,string:.8}},
  {p:[9.9,9.7,-2.4],l:[9.4,9.4,-13],f:46,w:.74,foc:9.4,ap:.2,L:{lamp:.8,moon:1.1,wake:.3,fill:.7,string:.8}},
  {p:[23.5,17.5,-42],l:[27.8,14.2,-73],f:46,w:.86,foc:31,ap:.05,L:{lamp:.55,moon:1.5,wake:.35,fill:.6,string:1}},
  {p:[18,37,-16],l:[28,35,-62],f:46,w:.84,foc:47,ap:.05,L:{lamp:.4,moon:1.5,wake:.4,fill:.6,string:1}},
  {p:[0,42,-30],l:[0,54,-127],f:46,w:.74,foc:92,ap:.03,L:{lamp:.3,moon:1.9,wake:.3,fill:.5,string:1}},
  {p:[0,3.1,17.4],l:[0,3.6,0],f:46,w:.86,foc:10.2,ap:.10,L:{lamp:.98,moon:1.1,wake:.4,fill:.9,string:1}},
  {p:[-3.4,8.9,5.2],l:[.2,10.2,-13],f:46,w:.68,foc:18.8,ap:.14,L:{lamp:.95,moon:1.2,wake:.45,fill:.85,string:1}}];
 const aim=(p,to,cos,k)=>{const d=dist(p,to);U.uSpotPos.value.set(...p);U.uSpotDir.value.set((to[0]-p[0])/d,(to[1]-p[1])/d,(to[2]-p[2])/d);U.uSpotCos.value=cos;U.uSpotCol.value.setRGB(1,.86,.62).multiplyScalar(k)};
 const cut={};
 function runners(s,p){[0,1].forEach(i=>{const m=men[i],z=p.def[i],hx=p.runX(z),side=i%2?1:-1,x=hx+side*1.30,tt=p.tAt(z)-.42;m.show(true);if(m.base)m.base.visible=false;m.root.rotation.z=0;m.pose([{c:'keeper_idle',t:-20,loop:1,o:i*.4,x,z:z-1.2,r:0},{c:'defender_lunge',t:tt,x,z:z-1.2,r:-side*.20,f:.12}],s);m.morph({worried:1,wide:s>tt?.8:.2})})}

 function build(tier){const p=PLAN[tier](),T=p.th-p.tk;
  p.path=k=>{const q=clamp(k/T);return tier===1?[mix(p.at[0],p.to[0],1-Math.pow(1-q,1.7)*.62-(1-q)*.38),.17,mix(p.at[2],p.to[2],1-Math.pow(1-q,1.7)*.62-(1-q)*.38)]:fly(p.at,p.to,q,p.up,p.bend)};
  const e=T*.985,a=p.path(e),b=p.path(T),v=b.map((x,i)=>(x-a[i])/(T-e)),dir=[p.to[2]-p.at[2],0,p.at[0]-p.to[0]],w=[0,0,17,24,20,14][tier],ax=tier===3?[.25,1,.1]:tier===4?[1,.2,0]:dir;
  let q0=Q0;if(tier===4)q0=spun([1,.15,0],(p.tk-p.tf)*9,Q0);
  if(tier===5){p.lean=.40;const k=p.k,sp=1.75,v=(K('dribble').speed||2.546)*sp,per=K('dribble').dur/sp,z0=p.z0=k.z+(k.t-p.run)*v,t0=k.t-.02-Math.ceil((k.t-p.run)/per)*per-.4/sp; // every touch of the ball falls on his right foot; the last one leaves it rolling to the strike
   const phase=z=>Math.sin((z0-z)*.42)*1.5*clamp((z-k.z)/6)*clamp((z0-z)/2);p.runX=z=>{const u=Math.max(0,z-k.z);return k.x+phase(z)-p.lean*u*Math.exp(-u*.38)};p.tAt=z=>p.run+(z0-z)/v;p.runZ=s=>{const z=Math.max(k.z,z0-(s-p.run)*v);return[p.runX(z),z]};p.def=[z0-3.6,z0-8.2];const TL=t0+.4/sp+Math.ceil((k.t-p.run)/per)*per;
   p.ballRun=s=>{const f=s<TL?((s-t0)*sp-.4)/K('dribble').dur:0,g=((f%1)+1)%1;const near=s=>{const[x,z]=p.runZ(s);return[x+.05,z-.43]};if(s<TL){const[x,z]=near(s);return[x,.17,z-.55*Math.sin(Math.PI*g)]}const[x,z]=near(TL),q=clamp((s-TL)/(p.tk-TL-.12)),h=1-(1-q)**2;return[mix(x,p.at[0],h),.17,mix(z,p.at[2],h)]};
   p.moves=[seat(),{...awake()},{c:'dribble',t:p.run,s:sp,o:(p.run-t0)*sp,loop:1,x:0,z:0,r:Math.PI,f:0,fn:s=>{const[x,z]=p.runZ(s),[x2,z2]=p.runZ(s+.06);return{x,z,r:Math.PI+(z-z2>.01?Math.atan(clamp((x-x2)/(z-z2),-1,1)):0)}}},{...k,f:.14},...p.tail];q0=spun([-1,0,0],(z0-p.at[2])/.17,Q0)}
  p.spin=k=>tier===1?spun(ax,Math.hypot(p.path(k)[0]-p.at[0],p.path(k)[2]-p.at[2])/.17,q0):spun(ax,w*k,q0);
  const n=Math.hypot(...ax);p.hit={p:b,v,q:p.spin(T),w:ax.map(x=>x/n*(tier===1?Math.hypot(...v)/.17:w))};return p}

 // ---------- camera and frame ----------
 const tmp=V();
 const focOf=C=>C.foc||Math.max(.6,dist(C.p,C.to||[0,1.2,9.7]));
 let halt=false; // no page shows the attic right now
 let near=1,nearTo=1; // how far the camera moves in on what is being read
 function view(C,t){const a=W/H;banner.mesh.scale.setScalar(a<.8?.77:1);let f=C.f||45;const h=Math.tan(f/2*Math.PI/180);const want=a<.62?1:a<1.05?mix(1,.86,seg(a,.62,1.05)):a<1.5?.88:.92;cam.fov=2*Math.atan(h*near*want/(1-1.35*Math.max(0,lift))*(a<.47?Math.min(1.16,.47/a):1))*180/Math.PI;cam.aspect=a;const sh=C.shake||0;
  cam.position.set(C.p[0]+Math.sin(t*61)*sh+Math.sin(t*.9)*.012,C.p[1]+Math.cos(t*53)*sh+Math.sin(t*1.13)*.010,C.p[2]+Math.sin(t*47)*sh*.5);cam.up.set(0,1,0);cam.lookAt(...C.l);if(C.roll)cam.rotateZ(C.roll);if(sh)cam.rotateZ(Math.sin(t*43)*sh*.06);
  cam.setViewOffset(W,H,W*((C.sx||0)+side),H*lift,W,H);cam.updateProjectionMatrix();cam.updateMatrixWorld();
  const d=focOf(C);U.uFocus.value.set(d,C.ap??.22,C.ex||1.12,1)}
 let focusAt=V(0,0,8);
 let stepDt=null,lastNow=0;
 // while he waits on his base nothing in the light moves for seconds: the shadows of the last picture are still right
 const sA=V(),sB=V(),stillness=r=>{const h=hero.root;hero.at('head',sA);hero.at('handR',sB);return[r,...focusAt.toArray(),...h.position.toArray(),h.rotation.z,sA.x,sA.y,sA.z,sB.x,sB.y,sB.z,...ball.position.toArray(),...U.uKeyPos.value[0].toArray(),...U.uKeyPos.value[1].toArray(),men.reduce((a,m)=>a+(m.root.visible?1:0),0),cat?.rig.root.visible&&now_.cat?.[0]!=='window'&&now_.cat?.[0]!=='lurk'?U.uTime.value:0]};
 function frame(now,force){if(gone||!hero&&!games.draw[mode])return;if(!force&&(document.hidden||halt||frozen!=null))return;let t=frozen??(now-t0)/1000;if(calm&&frozen==null)t=games.draw[mode]?Math.max(t,2):{home:9,title:7.6,ask:3,cat:5.2,team:3}[mode]??unbend(plan.rate,plan.end)+2;if(frozen==null){pace(now);
   // the page's clock ticks a dozen times a second; between ticks the camera keeps gliding on its own
   if(leftR&&mode==='ask')left=Math.max(0,leftV-leftR*clamp((now-leftAt)/1000,-.02,.3))}
  const dt=stepDt??clamp((now-lastNow)/1000,0,.1);lastNow=now;side+=(sideTo-side)*(frozen!=null&&stepDt==null||calm?1:1-Math.exp(-dt*6.3));{const e=frozen!=null&&stepDt==null||calm?1:1-Math.exp(-dt*6.3);lift+=(liftTo-lift)*e;near+=(nearTo-near)*e}{const e=calm?1:1-Math.exp(-dt*4);gz[0]+=(gzTo[0]-gz[0])*e;gz[1]+=(gzTo[1]-gz[1])*e}U.uTime.value=t+phase;lastT=t;reset();for(const k in cut)delete cut[k];now_={t};let C=draw[mode](t);if(cut.p)C={...C,...cut};const T1=mode==='home'?{...SPOTS[vB],f:SPOTS[vB].f*(W/H>1.05?SPOTS[vB].w:1),sx:W/H>1.05?-.17:0}:mode==='title'?TITLE:{...C,shake:0};const D={ask:1,shot:.6,cat:1,team:1}[mode]??(games.draw[mode]?1.1:0);
  if(from?.C&&D&&t<D&&!arg.snap&&!calm){const F=from.C,q=ss(t/D);C={p:a3(F.p,C.p,q),l:a3(F.l,C.l,q),f:mix(F.f,C.f,q),foc:mix(F.foc,focOf(C),q),ap:mix(F.ap??.22,C.ap??.22,q),roll:mix(F.roll||0,C.roll||0,q),shake:C.shake,ex:C.ex,sh:C.sh,shr:C.shr,fringe:C.fringe,flash:C.flash}}
  now_.T=T1;now_.C={...C,foc:focOf(C)};view(C,t);if(!warming)pads.update(cam,W,H,performance.now(),dt,calm);
  const at=C.sh||(mode==='shot'&&t>WAKE?[ball.position.x*.5+hero.root.position.x*.5,0,ball.position.z*.5+hero.root.position.z*.5]:[0,0,mode==='team'?9:HZ-1.5]);focusAt.set(...at);focusAt.z=clamp(focusAt.z,2,30);const r=C.shr||(mode==='shot'&&t>WAKE?clamp(Math.abs(ball.position.z-hero.root.position.z)*.6+3.2,4,12):4.6);
  if(!net.t&&mode!=='shot')net.reset();S.updateMatrixWorld();for(const f of all)if(f.root.visible)f.sk.update0();cat?.flush?.();fan?.flush?.();if(dry)return;st.nearFirst(cam);G.shadows(S,focusAt,r,casters,mode==='ask'?stillness(r):null);G.render(S,cam,{glow:.62,fringe:C.fringe,flash:C.flash,tint:'#fff6e6'})}
 // ---------- pacing ----------
 // Late frames: first the picture is drawn a little smaller, at once and without a hitch (nothing is rebuilt), even in the middle of a long
 // question. Only if that is not enough does the quality drop a level, at the next cut. A calm scene earns one step back, twice at most.
 let pf=0,n=0,late=0,bench=0,half=false,calmN=0,ups=0,want=0,floor=-1; // floor: the last level that really ran late here
 const fans=()=>crowd.count([1,1,.85,.65,.45][G.tier]),dense=()=>G.info().w*G.scale/W;
 const step=()=>{if(want>G.tier){const d=dense();G.tier=want;G.scale=1;G.scale=Math.min(1,d/dense());fans()}else if(calmN>240&&ups<6){if(G.scale<1)G.scale=Math.min(1,G.scale/.86);else if(G.tier-1>floor){G.tier=want=G.tier-1;fans()}else return;ups++;calmN=0}};
 // the level this phone settled on last time. From 3 down there is no focus blur, so its effects are not made at all, and nothing climbs to where they would be needed
 if(opts.level){G.tier=want=opts.level;if(G.tier>2)floor=2;fans()}
 let heavy=0,slow=false; // slow: even the plainest picture comes too late on this machine
 // The five pictures timed while loading (tune) may make a phone look slower than it is at play, resting between them: three phones lost the
 // 3D to them alone, one after a night of a hundred games in it (27 December). So they only settle a hopeless case (HOPELESS). One in doubt
 // plays, and play decides: sooner than for the others, and for the next screen, never in the middle of a game.
 const HOPELESS=100;let doubt=false,beat=0; // beat: ms from one picture to the next at play, roughly
 function pace(now){const d=now-pf;pf=now;if(seen>34&&d<3000){heavy=Math.max(0,heavy+(d>(doubt?58:G.tier>2?75:150)?1:-1));if(heavy>(doubt?45:90))slow=true}if(seen<34||d<=0||d>400)return;beat=beat?beat+(d-beat)*.02:d;const T=Math.max(15,gap*every);n++;if(d>T*1.35){late++;calmN=0}else calmN++;
  if(n>=24||late>=7){if(late>=7){if(G.scale>.6&&dense()>.95)G.scale*=.86;else if(G.tier<4){if(want>G.tier)step();else{floor=Math.max(floor,G.tier);want=G.tier+1}}else half=true}n=late=0}}
 // fast screens (90 to 240 Hz) get an even 60-ish pictures a second instead of a race they lose; very slow phones an even 30
 let gap=16.7,every=1,seen=0,tk=0,lt=0;const gaps=[];
 function tick(t){const d=t-lt;lt=t;seen++;if(seen<30){if(seen%2){if(seen>8)gaps.push(d);return frame(t)}return} // the gap after a tick that drew nothing is the screen's own rhythm
  if(seen===30){gaps.sort((a,b)=>a-b);gap=clamp(gaps[gaps.length>>1]||16.7,3.5,34);every=Math.max(1,Math.floor(16.9/gap))}
  if(++tk%(every*(half?2:1)))return;frame(t)}
 G.R.setAnimationLoop(t=>frame(t));let loop=false;G.R.setAnimationLoop(null);
 // what each stop of the home page is about
 const stop=()=>{const p=pitch(),b=p[4],c=b[1];if(vB===0)return[['show',...p[5].slice(1)]];if(vB===1)return[['show',...p[0].slice(1)]];if(vB===2||vB===8)return[['show',...b.slice(1)],['above',[c[0],c[1]+b[3]+.8,c[2]],2,.8]];if(vB===4){const s=games.marks('quiz')[0];return[['show',s[1],0,0,s[4].map(x=>x*1.25)]]}return[['show',...[0,0,0,[[9.3,9.75,-12.4],2.3,3],0,[[29.2,37,-62],10.5,6.5],[[0,57,-127.6],17.5,17.5],[[0,1.85,7.4],2.4,1.85]][vB]]]};
 // where the opening flight ends
 const TITLE={p:[0,2.5,17.4],l:[0,4.55,2],f:50,foc:6.2,ap:.16};
 let boardBox=null;const pitch=()=>{const k=banner.mesh.scale.x,b=boardBox||(boardBox=new T.Box3().setFromObject(st.parts.board)),c=b.getCenter(V()),h=b.getSize(V()),q=hero.root.position,sit=mode==='title'||mode==='home'||mode==='ask'?[HX,0,HZ]:[hero.at('hips',V()).x,0,q.z];return[['banner',[0,14.6-3.3*k,-9.2],7.5*k,3.4*k],['goal',[0,1.3,.2],4,1.4],['hero',[sit[0],1.25,sit[2]],.8,1.45],['bust',[sit[0],1.95,sit[2]],.8,.75],['board',c.toArray(),h.x/2+.3,h.y/2+.3],['cat',[c.x,c.y+h.y/2+3.6,c.z],3,3.6]]};
 // what the last picture looked like, so the next scene can pick everything up from there
 function snap(){if(!now_.C||mode==='team')return null;if(!hero)return{...now_,hero:null,base:null,ball:null,tv:st.tvU.on.value,L:now_.L&&{...now_.L,wa:now_.L.wa.clone(),wb:now_.L.wb.clone()},str:now_.str&&[now_.str[0],now_.str[1].clone(),now_.str[2].clone()]};const h=hero.root.visible&&hero.last?{list:hero.last[0],s:hero.last[1],lvl:hero.u.lvl.value,wet:hero.u.wet.value}:null,b=hero.base;return{...now_,hero:h,worn:hero.worn,base:b?.visible?[b.position.x,b.position.y,b.position.z,b.rotation.z]:null,baseLvl:hero.u.lvl.value,ball:ball.visible?ball.position.toArray():null,bq:ball.quaternion.clone(),tv:st.tvU.on.value,L:now_.L&&{...now_.L,wa:now_.L.wa.clone(),wb:now_.L.wb.clone()},str:now_.str&&[now_.str[0],now_.str[1].clone(),now_.str[2].clone()]}}
 const start=(m,a={},f=null)=>{step();from=m==='title'||m==='home'?null:f||snap();phase=m==='title'||m==='home'?0:phase+lastT;lastT=0;now_={t:0};mode=m;arg=a;t0=performance.now();nopeAt=-9;if(m!=='shot')net.reset();if(m==='team'||m==='ask'){menOld=false}};
 // long names take two lines, broken where they balance best
 const split=n=>{if(n.length<13||!/[ -]/.test(n))return[n];let b=null;for(let i=1;i<n.length-1;i++)if(n[i]===' '||n[i]==='-'){const l=n.slice(0,n[i]==='-'?i+1:i),r=n.slice(i+1),m=Math.max(l.length,r.length);if(!b||m<b[0])b=[m,l,r]}return[b[1],b[2]]};
 const farewell=f=>{if(f?.worn){const[i,k,no,l]=f.worn;dress(men[3],i,k,no,l)}};
 // ---------- stickers: the figure photographed in each kit ----------
 const icons=new Map(),irt=new T.WebGLRenderTarget(176,176,{samples:4}),icam=new T.PerspectiveCamera(18.5,1,.1,30),ibuf=new Uint8Array(176*176*4);icam.layers.set(2);
 function icon(i,kit,no,look,later){const key=i+JSON.stringify([kit,no,look]);if(icons.has(key))return icons.get(key);dress(model,i,kit,no,look);if(look?.wood)games.wooden(model,kit,no);model.show(true);model.full();model.pose([{c:'photo_2',t:-9,x:0,z:HZ,r:.12,f:0}],0);model.morph({grin:.9});
  const u=['uLamp','uMoon','uWake','uWake2','uFill','uGlowCol','uSpotCol'].map(k=>[k,U[k].value.clone()]),f=U.uFocus.value.clone(),on=U.uShOn.value,kc=U.uKeyCol.value.map(c=>c.clone());st.lights({lamp:.9,moon:.8,wake:.1,fill:1.35});U.uGlowCol.value.set(0,0,0);U.uSpotCol.value.set(0,0,0);U.uShOn.value=0;U.uFocus.value.set(4,0,1.15,1);
  icam.position.set(.25,1.42,HZ+4.0);icam.lookAt(0,1.33,HZ);icam.updateMatrixWorld();const R=G.R;R.setRenderTarget(irt);R.setClearColor('#000',0);R.clear(true,true,false);S.updateMatrixWorld();model.sk.update0();R.render(S,icam);const buf=later?new Uint8Array(ibuf.length):ibuf;const got=later?R.readRenderTargetPixelsAsync(irt,0,0,176,176,buf):R.readRenderTargetPixels(irt,0,0,176,176,buf);
  // three leaves its buffer bound until the answer is in, and any other read in between would come back empty
  if(later){const gl=R.getContext();gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null)}R.setRenderTarget(null);
  for(const[k,c]of u)U[k].value.copy(c);U.uFocus.value.copy(f);U.uShOn.value=on;kc.forEach((c,j)=>U.uKeyCol.value[j].copy(c));model.show(false);const done=()=>{
  const c=document.createElement('canvas');c.width=c.height=176;const g=c.getContext('2d'),im=g.createImageData(176,176);for(let y=0;y<176;y++)for(let x=0;x<176;x++){const a=((175-y)*176+x)*4,o=(y*176+x)*4;const s=buf[a]+buf[a+1]+buf[a+2];im.data[o]=buf[a];im.data[o+1]=buf[a+1];im.data[o+2]=buf[a+2];im.data[o+3]=s>0?255:0}g.putImageData(im,0,0);icons.set(key,c);return c};if(!later)return done();got.then(done,()=>{})}
 let queue=[],gone=false;const idle=()=>{if(gone)return;if(queue.length){const q=queue.shift();icon(...q,true);}if(queue.length)setTimeout(idle,120)};
 // ---------- photo ----------
 async function photo(n=900){const w=W,h=H,l=lift,nr=near,nt=nearTo,tr=G.tier;W=H=n;lift=0;near=nearTo=1;G.size(n/Math.min(devicePixelRatio||1,1),n);const f=frozen;frozen=(performance.now()-t0)/1000;const old=liftTo;liftTo=0;arg.snap=1;frame(0,true);arg.snap=0;const url=G.R.domElement.toDataURL('image/jpeg',.9);liftTo=old;near=nr;nearTo=nt;frozen=f;W=w;H=h;lift=l;G.size(w,h);frame(performance.now(),true);return url}
 const cueList=()=>{if(mode==='ask')return[[.66,'step_1',1.4]];if(mode==='team')return[[0,'final_theme'],[.8,'step_1',.8],[1.2,'crowd_big',.8]];if(mode==='cat')return cat?.cues||[];if(mode!=='shot')return[];
  const p=plan,q=x=>unbend(p.rate,x),n=arg.tier,L=[[.12,'wake'],...(n<5?[[LAND,'step_1',.7]]:[])];const kn=['','kick_soft','kick_hard','kick_hard','kick_hard','kick_cannon'][n],net=['','net_soft','net_soft','net_soft','net_rip','net_rip'][n],cr=['','clap_one','crowd_small','crowd_mid','crowd_big','crowd_huge'][n];
  L.push([q(p.tk),kn],[q(p.th),net],[q(p.th)+.1,cr],[q(p.th)+(n===5?1:.5),'point_'+n]);if(n===1)L.push([q(p.th)+.75,'clap_one'],[q(p.th)+1.2,'clap_one',.8]);if(n>1&&n<4)L.push([q(p.tk),'whoosh_ball']);if(n===4)L.push([p.tf,'kick_soft'],[q(p.tk)-1.2,'whoosh_slow']);if(n===3)for(let i=0;i<4;i++)L.push([.9+i*.11,'step_1',.35]);if(p.ban)L.push([q(p.th)+.45,'banner_drop']);if(n>2)L.push([q(p.th)+.05,'confetti_pop']);if(n>3)L.push([q(p.th)+.9,'rattle']);
  if(n===5){L.push([1.8,'lamp_die']);for(let i=0;i<3;i++)L.push([p.fan+1.4+i*.55,'clap_one',.8+i*.2]);for(let i=0;i<8;i++)L.push([p.run+i*.5,'drum',.6+i*.05]);L.push([p.run+.1,'lamp_on'],[p.run+.4,'crowd_mid',.8],[q(p.tk)-.1,'whoosh_slow'])}return L};

 // ---------- getting ready: nothing may be made or compiled while someone plays ----------
 let LINES=null,queued=Promise.resolve(),dry=false,tuned=false;let busy=false;const done=new Set(),KIT1={p:'stripes',a:'#d0021b',b:'#111114',s:'#fff7f0',k:'#111114'};
 // the scenes that also photograph a toy, and how
 const PORTRAIT={[FC]:{},grid:{skin:0,hair:0,h:[],wood:1}};
 // the moments that show everything a game can show: [how to get there, the seconds to look at]
 function moments(n){const L=[],fc=n===FC;
  // the front page: the camera at each of its stops. The games behind it are got ready when someone goes there: a phone that has never been here
  // needs seconds to make their effects, and most of those are seen by nobody
  if(!n)return SPOTS.map((_,i)=>[()=>{vA=vB=i;vC=null;vT=-9;api.home(LINES,'1-0')},[2.1,4]]);
  if(fc){for(const[m,ts]of[['title',[1,4]],['ask',[1]],['cat',[1.5,3,4.5]]])L.push([()=>start(m,{no:9,i:0}),ts]);for(const k of[3,5])L.push([()=>api.shot(0,9,k,KIT1,'X'),[1,2.6,4.6,7,9.6,11,13,15]])}
  if(n!==FC)for(const[g,ev,at]of games.prepare(n))L.push([()=>{frozen=0;api.open(g);let u=.1;for(const[w,a]of ev){games.tell(g,w,a,u);u+=.05}},[at]]);
  if(fc)L.push([()=>start('team',{list:[1,1,1,1,1].map(()=>({kit:KIT1})),score:20,cats:1}),[1]]);return L}
 async function get(n=''){busy=warming=true;pads.warm(true);await have(n);if(gone)return;if(hero){keeper.setHair('hair_crop');keeper.paint(KEEP,{skin:3,hair:3,no:1});oldMen();dress(hero,0,KIT1,9)}club(KIT1);banner.set(BRAND,LINES);await breathe();
  const L=moments(n),w=W,h=H,look=async f=>{for(const[go,ts]of L){go();for(const t of ts){frozen=t;frame(0,true);if(f)f();else await G.paced();await breathe();if(gone)return}}};
  // only what can be seen in it
  let need=new Set();{dry=true;await look(()=>S.traverseVisible(o=>need.add(o)));dry=false;if(PORTRAIT[n]){dress(model,0,KIT1,9);if(PORTRAIT[n].wood)games.wooden(model,KIT1,9);model.root.traverse(o=>need.add(o))}}
  if(gone)return;await G.compile(S,cam,need);mark('compiled');progress(.95);if(gone)return;
  // draw every scene once at postage-stamp size so no shader or texture is prepared during play
  W=64;H=128;G.size(64,128);await look();if(gone)return;await G.settled();if(PORTRAIT[n]){icon(0,KIT1,9,PORTRAIT[n]);icons.clear()}await breathe(0);if(gone)return;
  progress(.98);warming=false;pads.warm(false);W=w;H=h;G.size(w,h);mark('drawn');
  // pick a starting quality by timing the heaviest view, so slow phones never see a slow first scene; one light game says little about the goals
  if(!tuned||n===FC&&tuned!==true){await tune(n);if(gone)return;tuned=n===FC||'light'}frozen=null;done.add(n);busy=false}
 async function tune(n){await G.settled();const px=new Uint8Array(4),gl=G.R.getContext(),one=async gently=>{const a=performance.now();frame(0,true);if(gently)await G.settled();else gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);const ms=performance.now()-a;await breathe(40);return ms};
  let T=11.2;if(n===FC)api.shot(0,9,5,KIT1,'X');else{const[go,ts]=moments(n)[n?0:1];go();T=ts[0]}
  for(;;){frozen=T;let first=await one(true);if(first>150&&G.tier<4){first=await one(true);if(first>150){G.tier=want=4;fans();continue}}
   const l=[];for(let i=0;i<5&&!(i===2&&l[0]>60&&l[1]>60);i++){frozen=T+i*.03;l.push(await one(first>40))}if(gone)return;const ms=bench=l.sort((a,b)=>a-b)[l.length>>1];if(G.tier>=4){slow||=ms>HOPELESS;doubt=ms>45;break}if(ms<[7,8.5,10.5,13][G.tier])break;G.tier+=ms>45?2:1;want=G.tier;fans()}}
 mark('toys');
 const free=()=>{const T2=new Set();S.traverse(o=>{o.geometry?.dispose();for(const m of[].concat(o.material||[])){for(const k in m.uniforms||{}){const v=m.uniforms[k].value;if(v?.isTexture)T2.add(v)}m.dispose()}if(o.isSkinnedMesh)o.skeleton.dispose()});for(const k in st.tex)if(st.tex[k]?.isTexture)T2.add(st.tex[k]);T2.forEach(t=>t.dispose());irt.dispose();icons.clear();G.R.dispose();G.R.forceContextLoss()};
const api={
  st,G,cam,U,get hero(){return hero},
  calm(v){calm=v},size(w,h){W=w;H=h;G.size(w,h);if(!loop&&frozen==null)return},
  side(v){sideTo=v},lift(v,now){liftTo=v;if(now)lift=v},left(v,perSecond=0){left=leftV=v;leftR=perSecond;leftAt=performance.now()},score(n){goals=n},nope(){nopeAt=(performance.now()-t0)/1000},
  // first: the one game that is wanted now; the others are got ready when someone goes there (ready). Without it: the front page.
  async warm(lines,first){LINES=lines;progress(.92);await get(first);if(gone)return;from=null;now_={};lastT=phase=0;if(hero)hero.last=null;mode='title';mark('ready');progress(1);loop=true;G.R.setAnimationLoop(tick);setTimeout(()=>gone||st.fetchLater(G.tier<3),4000)},
  has:n=>!busy&&done.has(n),
  // one after the other: two at once would draw over each other
  ready(n){return queued=queued.then(async()=>{if(gone||api.has(n))return;await st.sharpen();if(gone)return;await get(n);if(gone)return;from=null;now_={};lastT=phase=0;if(hero)hero.last=null;mode='title'})},
  title(lines){club(BRAND);dress(hero,4,BRAND,9);banner.set({p:'plain',a:ORANGE,b:'#ffb25c'},lines);start('title');lift=liftTo},
  ask(i,no,kits,look){const f=snap();if(f&&mode==='home'&&vB!==1){f.hero=f.base=f.ball=null;f.swoop=true} // from the cat's face the camera flies back over the pitch: nothing may stand or fall in its way
   farewell(f);dress(hero,i,{p:'plain',a:'#8d8a86',b:'#8d8a86',s:'#8d8a86',k:'#8d8a86'},no,look);left=leftV=1;leftR=0;start('ask',{i,no},f);queue=(kits||[]).map(k=>[i,k,no,look]);setTimeout(idle,900)},
  shot(i,no,tier,kit,name,look){const f=snap();club(kit);oldMen();dress(hero,i,kit,no,look);start('shot',{tier,kit,no,name},f);plan=build(tier);net.reset();banner.set(kit,split(name.toUpperCase()));return unbend(plan.rate,plan.th)+[0,1.0,1.0,1.6,2.0,3.4][tier]},
  cat(i,no,lit,look){if(cat)cat.hold=null;if(look&&!lastT)dress(hero,i,BRAND,no,look);start('cat',{i,no,lit});return cat?.end||4},
  team(list,score,names=['FORGOTTEN','CLUB']){const f=snap();if(f?.hero||f?.base)f.hero=f.base=null;club(BRAND);const F=[hero,...men];list.forEach((x,i)=>dress(F[i],x.i,x.kit||BRAND,x.no,x.look));banner.set({p:'plain',a:ORANGE,b:'#ffb25c'},names);start('team',{list,score,cats:list.filter(x=>!x.kit).length},f);return 2.5},
  // the front page. board: what the scoreboard says. visit(n): fly to stop n, now = be there already. gaze: where the finger is, -1..1
  home(lines,board){club(BRAND);dress(hero,4,BRAND,9);dress(men[0],1,{p:'plain',a:'#0084ff',b:CREAM,s:CREAM,k:'#0084ff'},8,{skin:3,hair:1,h:'hair_curls'});dress(men[1],2,{p:'stripes',a:'#fff7f0',b:'#121212',s:'#121212',k:'#fff7f0'},10,{skin:1,hair:4,h:['hair_crop','hair_beard']});dress(men[2],3,{p:'plain',a:'#ff8a1f',b:CREAM,s:CREAM,k:'#ff8a1f'},7,{skin:2,hair:0,h:'hair_crop'});banner.set({p:'plain',a:ORANGE,b:'#ffb25c'},lines);vA=vB;vC=null;vT=-9;start('home',{board});menOld=false;lift=liftTo},visit(n,now){if(n===vB&&!now)return;const C=now_.C;now_.T=null;if(now||calm||mode!=='home'||!C){vA=vB=n;vC=null;vT=-9;return}vA=vB;vB=n;vT=lastT;vC={p:[...C.p],l:[...C.l],f:C.f,foc:C.foc,ap:C.ap};vD=.85+Math.min(.6,dist(C.p,SPOTS[n].p)*.009)},gaze(x,y){gzTo=[x,y]},board(s){arg.board=s},
  // another game: open(name) goes there, tell(what, facts) moves it on, marks() is where its pieces are on the page (px)
  open(n,a){const f=snap();if(f)f.hero=f.base=f.ball=null;for(const m of men){m.root.scale.setScalar(1);m.wood=0}games.open(n,a);start(n,a||{},f);if(calm)from=null},
  tell(what,a={}){if(what==='deal')step();games.tell(mode,what,a,frozen??(performance.now()-t0)/1000);return games.cues(mode,what)},
  // what the pitch shows: the banner, the goal, the player, the scoreboard and the cat over it
  // at: where they will be once the camera has arrived, if the picture were lifted that much (null while the scene is not up yet)
 marks(at,z){const keep=lift,kn=near,ks=side;if(at!=null){if(!now_.T)return null;lift=at;near=z??near;side=sideTo;view(now_.T,0)}const o={},q=V(),r=V();for(const[id,p,hw,hh,d]of games.draw[mode]?games.marks(mode):mode==='home'?stop():pitch()){q.set(...p).project(cam);r.set(p[0]+(d?d[0]:hw),p[1]+(d?d[1]:hh),p[2]+(d?d[2]:0)).project(cam);o[id]={x:(q.x*.5+.5)*W,y:(.5-q.y*.5)*H,w:Math.abs(r.x-q.x)*W,h:Math.abs(r.y-q.y)*H}}if(at!=null){lift=keep;near=kn;side=ks;view(now_.C,lastT)}return o},pause(v){halt=v},close(z,now){nearTo=z;if(calm||now)near=z},when:()=>lastT,
  survey(C,k){start('survey',{C,cat:k,snap:1})},
  after(){oldMen()},pads,tooSlow:()=>slow,left:()=>G.left(),
  cues:cueList,icon,photo,
  // leaving the page: stop, and give the phone its memory back
  // giving the memory back holds the page up until the chip has drawn all it was given (22 seconds, once): it is let finish first, and one that is stuck is left alone
  dispose(){if(gone)return;gone=true;G.stop();loop=false;queue=[];G.R.setAnimationLoop(null);void G.settled(60000).then(ok=>ok&&free())},skip(t){t0=performance.now()-t*1000},seek(t){frozen=t;lift=liftTo;frame(0,true)},live(){frozen=null},step(t,dt){frozen=t;stepDt=dt;frame(0,true);stepDt=null},
  // numbers for the glitch hunt: where everything is on this frame
  dbg(){const v=(o)=>{const q=V();o.getWorldPosition(q);return[q.x,q.y,q.z]},scr=p=>{const q=V(...p).project(cam);return[q.x,q.y,q.z]},f=(k)=>k.root.visible?{hips:v(k.bones.hips),head:v(k.bones.head),fl:v(k.bones.footL),fr:v(k.bones.footR),tl:v(k.bones.toeL),tr:v(k.bones.toeR),hl:v(k.bones.handL),hr:v(k.bones.handR),r:k.root.rotation.y,lvl:k.u.lvl.value,base:k.base?.visible?k.base.position.toArray():null}:null;return{mode,t:frozen,cam:cam.position.toArray(),q:cam.quaternion.toArray(),fov:cam.fov,ball:ball.visible?ball.position.toArray():null,ballScr:ball.visible?scr(ball.position.toArray()):null,hero:f(hero),heroScr:hero.root.visible?scr(v(hero.bones.head)):null,keeper:f(keeper),men:men.map(f),lamp:U.uLamp.value.r,moon:U.uMoon.value.b,wake:U.uWake.value.r}},info:()=>({...G.info(),gap,every,half,doubt,beat:Math.round(beat*10)/10,bench:Math.round(bench*10)/10})};
 return api}
