// The other seven games. Same rules as games.js: a scene is told what happened and draws itself from how long ago that was.
import {T,V,U,mat,COMMON,OVER,clamp,mix,seg,ss,easeOut,easeIn,back,bump} from './gpu.js';
import {live,slab,mesh,canvasTex,Flaps,rattle} from './kit.js';
import {lin} from './parts.js';
const CREAM=[.95,.86,.70],BIB=['#0084ff','#ff3dc5','#ff6a00','#c6ff1a','#8f6bff'];
const kitOf=h=>({p:'plain',a:h,b:'#fff7f0',s:'#fff7f0',k:h});

export function makeMore(X,K){
 const{st,cat,men,hero,lit,strung,blink,oA,oB,aim,cheer}=X,{own,once,wooden,since,older,letters,CK,LB,layout}=K,G=()=>K.g(),fr=()=>X.calm()?9:1;
 const F5=()=>[men[0],men[1],men[2],men[3],hero()];
 // a toy on a round base standing somewhere, doing something
 function stand(f,x,y,z,k,t,list,yaw=0,face={}){f.show(true);f.full();f.root.rotation.z=0;if(f.base){f.stand(x,z,y);f.base.rotation.z=0;f.base.scale.setScalar(k)}f.pose(list||[{c:'keeper_idle',t:-20,loop:1,o:x,x,y,z,r:yaw,f:0}],t);f.root.scale.setScalar(k);f.root.updateMatrixWorld(true);f.morph({blink:clamp(blink(t+x)),...face})}
 const act=(c,x,y,z,r,sp=1,o={})=>[{c:'keeper_idle',t:-20,loop:1,o:x,x,y,z,r,f:0},{c,t:.12,s:sp,x,y,z,r,f:.14,...o}];
 const flapsAt=(z)=>{const F=letters().flaps;F.root.visible=true;F.root.position.set(0,0,z);F.root.scale.setScalar(1);return F};

 // ---------- TV: the quiz ----------
 const tvBox=()=>once('tvbox',()=>{const m=st.parts.tv,g=m.geometry;g.computeBoundingBox();const b=g.boundingBox,c=b.getCenter(V()).applyMatrix4(m.matrixWorld),n=V(Math.sin(-.36),0,Math.cos(-.36)),r=V(n.z,0,-n.x);let w=0,h=0;const p=g.attributes.position,q=V();for(let i=0;i<p.count;i++){q.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).sub(c);w=Math.max(w,Math.abs(q.dot(r)));h=Math.max(h,Math.abs(q.y))}return{c,n,r,w,h}});
 const tvCam=(d,up=0)=>{const b=tvBox();return{p:[b.c.x+b.n.x*d,b.c.y+.6+up,b.c.z+b.n.z*d],l:[b.c.x,b.c.y+up*.4,b.c.z],foc:d,ap:.10}};
 const quiz=t=>{const g=G(),D=since('deal',t),R=since('reveal',t),ok=g.correct,on=R<0?0:ss(seg(R,0,.18));const u=st.tvU;u.on.value=1;u.quiz.value=1;u.txt.value=g.i>=0?0:1;u.mood.value=R<0?0:(ok?1:-1)*(on*(1-.35*seg(R,.5,1.4)));u.zap.value=D>=0&&D<.32&&!X.calm()?1-D/.32:0;
  lit({lamp:R>=0&&!ok?mix(.55,.3,on):.55,moon:1.15,wake:R>=0&&ok?mix(.35,1.2,on*(1-seg(R,1,1.8)*.6)):.35,wa:oB,fill:.65,string:1});strung(R>=0&&ok?1.4:1,oA,oB,t);
  const b=tvBox();if(cat&&R>=0&&!ok&&X.wide())X.catAt(cat,b.c.x+1.2,b.c.y+b.h-8.2,b.c.z-7,ss(seg(R,.12,.6))*.95,t);else X.catAway(cat,t);
  const C=tvCam(X.wide()?20:18.6,X.wide()?0:.5);return{...C,f:X.wide()?46:50,shake:R>=0&&!ok&&R<.25&&!X.calm()?.05:0}};

 // ---------- the clock: sixty seconds ----------
 const wedge=()=>once('wedge',()=>{const m=own(new T.CircleGeometry(1.18,56),mat({...OVER,uniforms:{k:{value:1},hot:{value:0}},vertexShader:'varying vec2 vQ;void main(){vQ=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float k,hot;varying vec2 vQ;void main(){float a=atan(vQ.x,vQ.y);if(a<0.)a+=6.28319;if(a>k*6.28319)discard;gl_FragColor=vec4(mix(vec3(1.,.42,.0),vec3(1.,.12,.08),hot),.55);}'}));const s=own((()=>{const q=new T.BoxGeometry(.05,1.75,.03);q.translate(0,.58,.86);return q})(),live({c:'#d8201c',rough:.35,gloss:1}));for(const o of[m,s]){o.position.set(CK.x,CK.y,CK.z);o.rotation.y=CK.r}m.position.add(V(0,0,.71).applyEuler(m.rotation));return{m,s}});
 const blitz=t=>{const g=G(),P=older(),w=wedge(),R=since('reveal',t),E=since('end',t),left=clamp(X.left(t));for(const k of['face','hr','mn','pin'])P[k].visible=true;w.m.visible=w.s.visible=true;
  // the hand sweeps once round; a mistake knocks it three seconds on
  const a=(1-left)*Math.PI*2,hot=seg(left,.17,.12),ring=E>=0?Math.exp(-E*1.2):hot*.35;w.m.material.uniforms.k.value=left;w.m.material.uniforms.hot.value=hot;w.s.rotation.z=-a;P.mn.rotation.z=0;P.hr.rotation.z=0;
  const bad=R>=0&&!g.correct,on=R<0?0:1-seg(R,.1,.5);lit({lamp:bad?mix(.9,.55,on):.9,moon:.6,wake:R>=0&&g.correct?.3+.9*on:.3,wa:oB,fill:.85,string:1});strung(1,oA,oB,t);X.crowdIdle(t);
  X.catAway(cat,t);const sh=X.calm()?0:(bad?.05*on:0)+ring*.028;const C=X.wide()?{p:[SHX,9.6,-2.0],l:[SHX,9.3,-13],f:46}:{p:[SHX,9.7,-2.2],l:[SHX,9.7,-13],f:49};return{...C,foc:10.6,ap:.14,shake:sh}};const SHX=9.25;

 // ---------- the pitch: two columns, one number to beat ----------
 const cols=()=>once('cols',()=>BIB.map(c=>{const m=own(slab(1.62,7,1.62,.12),live({c,rough:.5,gloss:.6,grain:1,ao:.8}),true);return m}));
 // the tallest pillar still keeps its player's head under the question on a small phone
 const HTOP=1.65,hTo=r=>HTOP*clamp(Math.pow(Math.max(.05,r),.48),.6,1.38);
 const HI={x:1.04,z:7.6},high=t=>{const g=G(),c=cols(),D=since('deal',t),R=since('reveal',t),N=since('next',t);const ok=g.correct,top=HTOP,hb0=HTOP,ratio=g.a>0?g.b/g.a:1,want=hTo(ratio);
  const q=R<0?0:easeOut(seg(R,.05,.75)),hb=mix(hb0,want,back(q)>1?1+(back(q)-1)*.5:q),slide=N<0?1:ss(seg(N,0,.4));
  st.board('');lit({lamp:1,moon:1,wake:R>=0&&ok?mix(.4,1.2,seg(R,.5,.8)):.4,wa:oB,fill:.9,string:1});strung(1,oA,oB,t);if(R>=0&&ok)cheer(.85,.95*seg(R,.45,.75),R*2.2,[0,0,-9]);else X.crowdIdle(t);if(cat){if(R>=0&&!ok&&!X.calm())X.catSmug(cat,t,R);else cat.greet(t+X.phase(),1,0,.7,.9)}
  st.goalBulbs(30,t,R>=0&&ok,oA,oB);
  // after a right answer the new man slides over to the left and becomes the one to beat
  const A={x:-HI.x,h:N>=0?mix(g.hWas??top,top,slide):top},B={x:HI.x,h:hb};if(N>=0)A.x=mix(HI.x,-HI.x,slide);const F=flapsAt(HI.z+.90);F.begin();
  const fa=men[g.flip?1:0],fb=men[g.flip?0:1],ca=c[g.flip?1:0],cb=c[g.flip?0:1];
  [[A,fa,ca,g.a,0],[B,fb,cb,g.b,1]].forEach(([p,f,m,v,j])=>{const d=j?(N>=0?N-.25:D-.12):N>=0?9:D,up=X.calm()?0:d<0?9:d<.34?9*(1-(d/.34)**2):0,sq=d>.34?Math.exp(-(d-.34)*6)*Math.sin((d-.34)*24)*.10:0;m.visible=true;m.position.set(p.x,p.h-3.5-(d<0&&j?4:0),HI.z);const mine=j===1&&R>=0;
   stand(f,p.x,p.h+up,HI.z,1.18,t,mine?act(ok?'celebrate_small':'slump',p.x,p.h,HI.z,p.x*-.16,ok?1.05:1.4,{t:0}).map(e=>e.c==='keeper_idle'?e:{...e,t:t-R+.5}):null,-p.x*.16,mine?(ok?{grin:1,shout:.5}:{worried:1}):{wide:j?.5:.1});f.root.rotation.z=sq;
   // his number is on flaps at the foot of his column
   const s=j&&R<0?'???':String(v??''),n=Math.max(3,s.length),w=Math.min(.42,1.5/n);const len=s.length;[...s].forEach((ch,i)=>{const[from,to,k]=j&&R>=0?rattle(R-i*.05,'?',ch,6,i+3,.07):[ch,ch,1];F.put(p.x+(i-(len-1)/2)*w,.78,w*.92,w*1.34,from,to,k,{paper:[.03,.026,.022]})})});F.end();
  return X.wide()?{p:[0,2.5,17.2],l:[0,2.6,0],f:42,foc:9,ap:.14}:{p:[0,2.9,15.5],l:[0,2.35,0],f:50,foc:7.4,ap:.14}};

 // ---------- the moon wall: scarves on a line ----------
 const path=t=>{const g=G(),R=since('reveal',t),N=since('nope',t),ok=g.correct,on=R<0?0:ss(seg(R,.1,.6));lit({lamp:.45,moon:mix(1.7,2.1,on),wake:R>=0&&ok?mix(.35,1.1,on):N>=0&&N<.5?.1:.35,wa:oB,fill:.7,string:1.2});strung(R>=0&&ok?1.6:1.1,oA,oB,t);
  if(cat){if(R>=0&&ok)cat.window(t+X.phase(),2.6*Math.max(0,R-.05)**2,3);else{cat.window(t+X.phase(),-.02);if(N>=0&&N<1.4||R>=0)cat.E.k.value=1.5+.5*Math.sin(t*9)}}
  // the answer steps out in front of the moon in the last shirt on the line
  if(R>=0&&g.kit){const P=older(),x=0,y=PT.y,z=PT.z,d=R-.12,up=X.calm()?0:d<0?14:d<.36?14*(1-(d/.36)**2):0;P.shelf.visible=true;P.shelf.position.set(x,y-.21,z);P.shelf.scale.set(.34*Math.max(.01,ss(seg(R,0,.25))),.8,.7);stand(men[0],x,y+up,z,1.75,t,ok?[{c:'keeper_idle',t:-20,loop:1,x,y:y+up,z,r:0,f:0},{c:'celebrate_small',t:t-R+.5,x,y,z,r:0,f:.12}]:[{c:'slump',t:-9,x,y:y+up,z,r:0,f:0}],0,ok?{grin:1,shout:.4}:{worried:1});aim([x+3,y+11,z+12],[x,y+1.6,z],.985,1.1*on)}
  return X.wide()?{p:[0,33,-50],l:[0,37,-127],f:46,foc:R>=0&&g.kit?PT.f:60,ap:.10}:{p:[0,29,-50],l:[0,38.5,-127],f:54,foc:R>=0&&g.kit?PT.f:70,ap:.10}},PT={y:31.7,z:-62,f:12.4};

 // ---------- the chimney corner: a cabinet of nine holes ----------
 const grid=t=>{const g=G(),R=since('reveal',t),ok=g.correct,on=R<0?0:1-seg(R,.4,1.4);lit({lamp:.7,moon:1.1,wake:R>=0&&ok?.35+1.0*on:.35,wa:oB,fill:.8,string:1});strung(1,oA,oB,t);if(cat&&R>=0&&!ok&&R<1.6)X.catAt(cat,-24.5,-1.5,-82,bump(R,.05,.4,1.1,1.6),t);else X.catAway(cat,t);
  return X.wide()?{p:[-12,14,-20],l:[-28,14,-70],f:50,foc:26,ap:.34}:{p:[-14,13,-20],l:[-27,18,-70],f:54,foc:26,ap:.34}};

 // ---------- the board again: only the initials, and three bulbs ----------
 const bulbs=()=>once('bulbs',()=>[0,1,2].map(()=>{const m=live({c:'#ffd9a0',rough:.15,gloss:1.6}),s=live({c:'#8c6b34',rough:.3,gloss:1.2}),b=own(new T.SphereGeometry(.38,24,16),m),c=own(new T.CylinderGeometry(.18,.21,.32,16),s);return{b,c}}));
 const survival=t=>{const g=G(),P=letters(),F=flapsAt(LB.z);P.case.visible=P.back.visible=true;const D=since('deal',t),R=since('reveal',t),H=since('help',t),L=since('lose',t),ok=g.correct,on=R<0?0:ss(seg(R,.05,.4)),lives=g.lives??3;
  lit({lamp:R>=0&&!ok?mix(.95,.5,on):lives===1?.75+.12*Math.sin(t*3):.95,moon:1.2,wake:R>=0&&ok?mix(.35,1.1,on):.35,wa:oB,fill:.9,string:1});strung(1,oA,oB,t);if(R>=0&&ok)cheer(.8,.9*on,R*2.2,[0,0,-9]);else X.crowdIdle(t);
  const I=[...(g.initials||'')],name=g.name?layout([...g.name],[]):null,full=!name,iw=full?Math.min(2.2,6.6/Math.max(1,I.length)):1.02,ih=full?iw*1.25:1.24,iy=full?LB.y:LB.y+LB.h/2-ih/2;F.begin();
  I.forEach((c,i)=>{const d=D-i*.08,[a,b,k]=H>=0||R>=0?[c,c,1]:rattle(X.calm()?9:d,' ',c,6,i*3+(g.i||0),.07);F.put((i-(I.length-1)/2)*iw*1.04,iy,iw*.94,ih*.94,a,b,k,R>=0?{paper:mixc([.03,.026,.022],ok?[.0,.27,.055]:[.5,.018,.016],on),dark:on>.5?1:0}:{paper:[.045,.085,.0],rim:[.5,.95,.02],rimK:.5})});
  if(name){const h=LB.h-ih-.12,n=Math.max(9,...name.map(r=>r.length)),pw=Math.min(.92,LB.w/n),ph=Math.min(pw*1.3,h/name.length);name.forEach((r,ri)=>{const y=LB.y-LB.h/2+h/2+((name.length-1)/2-ri)*ph;r.forEach((c,ci)=>{const hid=c.ch==='•',ch=hid||c.ch==null?' ':c.ch,x=(ci-(r.length-1)/2)*pw,d=R>=0?R-ci*.03:H-ci*.03,[a,b,k]=rattle(X.calm()?9:d,' ',ch,4,ci+ri*5,.06);if(c.thin&&!hid){F.put(x,y,pw*.6,ph*.9,' ',ch,1,{paper:[.014,.012,.011]});return}F.put(x,y,pw*.9,ph*.92,a,b,k,hid?{paper:[.036,.030,.024],rim:CREAM,rimK:.3}:{})})})}F.end();
  bulbs().forEach(({b,c},i)=>{const x=(i-1)*1.35,y=LB.y-2.55,z=LB.z+.15,dead=i>=lives,just=i===lives&&L>=0?1-seg(L,.0,.5):0,fl=just>0?(Math.sin(L*60)>0?1.6*just:.1):0;b.visible=c.visible=true;b.position.set(x,y-.12,z);c.position.set(x,y+.33,z);const k=dead?fl:1.0+.08*Math.sin(t*2+i);b.material.uniforms.gl.value=k*.55;lin(b.material.uniforms.c.value,dead&&!just?'#2c2926':'#ffae42')});
  if(cat){X.gaze(0,lives<2?.8:.5);if(R>=0&&!ok&&!X.calm())X.catSmug(cat,t,R);else cat.greet(t+X.phase(),1,X.gz()[0],X.gz()[1],lives===1?1.35:1)}
  return X.wide()?{p:[0,10,5.6],l:[0,9.6,-13],f:46,foc:17.4,ap:.1}:{p:[0,9.7,8.2],l:[0,9.7,-13],f:52,foc:20.1,ap:.08}};
 const mixc=(a,b,k)=>a.map((v,i)=>mix(v,b[i],k));

 // ---------- the pitch: friends on their boxes ----------
 const arena=t=>{const g=G(),P=g.players||[],n=P.length||1,c=cols(),D=since('deal',t),R=since('reveal',t),E=since('final',t),gap=Math.min(1.7,(X.wide()?6.6:4.35)/n),k=Math.min(1.0,gap*.98);st.board(E>=0?'MIAOW':g.i>=0?`${g.i+1}/${g.n||5}`:'');lit({lamp:1,moon:1,wake:R>=0||E>=0?1:.45,wa:oB,fill:.9,string:1});strung(1,oA,oB,t);if(R>=0||E>=0)cheer(.7,.7,(R>=0?R:E)*2.2,[0,0,-9]);else X.crowdIdle(t);if(cat)cat.greet(t+X.phase(),1,0,.7,.9);st.goalBulbs(30,t,E>=0,oA,oB);
  P.forEach((p,i)=>{const f=F5()[i],x=(i-(n-1)/2)*gap,z=7.4,m=c[i],rank=E>=0?p.rank:9,h0=.42,h=E>=0?mix(h0,rank===1?2.1:rank===2?1.45:rank===3?1.0:.42,back(ss(seg(E,.1+.15*(4-Math.min(4,rank)),.8+.15*(4-Math.min(4,rank)))))):h0,j=g.in?.[i]?bump((t-(g.at?.[i]??-9)),0,.12,.16,.34)*.35:0;m.visible=true;m.scale.set(gap*.56,1,gap*.56);m.position.set(x,h-3.5,z);
   const right=R>=0?g.right?.[i]:E>=0?rank===1:null,go=right==null?null:[{c:'keeper_idle',t:-20,loop:1,o:i*.7,x,y:h,z,r:-x*.05,f:0},{c:right?'celebrate_small':'slump',t:t-(R>=0?R:E)+(E>=0?.9:.05+i*.04),s:1.1,x,y:h,z,r:-x*.05,f:.12}];
   stand(f,x,h+j,z,k,t,go||[{c:'keeper_idle',t:-20,loop:1,o:i*.7,x,y:h+j,z,r:-x*.05,f:0}],0,right==null?{wide:g.in?.[i]?.0:.3,grin:g.in?.[i]?.6:0}:right?{grin:1,shout:.4}:{worried:1})});
  return X.wide()?{p:[0,2.4,18.6],l:[0,1.75,0],f:42,foc:11.2,ap:.12}:{p:[0,2.7,17.0],l:[0,2.7,0],f:47,foc:9.6,ap:.12}};

 // ---------- the pitch, with the cat holding the score: pick six, then five of them play ----------
 // Three on boxes to choose from; then your five in a row, each jumping as his points go up on the board.
 const DZ=7.4,digits=v=>String(Math.max(0,Math.round(v)));
 const drawGap=()=>X.wide()?1.32:.92,PTS=.36,tote=(R,P)=>P.reduce((a,p,i)=>a+p*ss(seg(R,i*PTS,i*PTS+.26)),0);
 const drawGame=t=>{const g=G(),c=cols(),P=letters(),F=flapsAt(LB.z);P.case.visible=P.back.visible=true;const D=since('deal',t),K=since('pick',t),L=since('field',t),R=since('play',t),W=since('swap',t),pts=g.pts||[],n=pts.length,done=R<0?0:ss(seg(R,n*PTS+.25,n*PTS+.6)),ok=g.cleared,told=done>0;
  lit({lamp:told&&!ok?mix(.98,.62,done):.98,moon:1.1,wake:told&&ok?mix(.4,1.2,done):.4,wa:oB,fill:.9,string:1});strung(1,oA,oB,t);if(told&&ok)cheer(.85,.95*done,(R-n*PTS)*2.2,[0,0,-9]);else X.crowdIdle(t);st.goalBulbs(30,t,told&&ok,oA,oB);st.board('');
  // the board: what you have so far, over what you need
  const need=digits(g.need||0),have=R<0?null:digits(told?g.total:tote(R,pts)*(g.lift||1)),row=(txt,y,w,h,o,from)=>{const l=txt.length;[...txt].forEach((ch,i)=>{const[a,b,k]=from==null?[ch,ch,1]:rattle(X.calm()?9:from-i*.05,' ',ch,4,i*3+(g.i||0),.07);F.put((i-(l-1)/2)*w*1.06,y,w,h,a,b,k,o)})};
  F.begin();if(have==null)row(need,LB.y,1.86,2.42,{},L>=0?L:D);else{row(have.padStart(need.length,' '),LB.y+.68,1.48,1.92,{paper:told?mixc([.03,.026,.022],ok?[.0,.27,.055]:[.42,.012,.010],done):[.045,.085,.0],dark:ok&&done>.5?1:0,rim:[.5,.95,.02],rimK:told?0:.45});row(need,LB.y-1.02,.92,1.18,{paper:[.016,.014,.013]})}F.end();
  if(cat){if(told&&!ok&&!X.calm())X.catSmug(cat,t,R-n*PTS);else cat.greet(t+X.phase(),1,0,-.35,.95)}
  if(L<0){ // the draft: three on their boxes
   const gap=X.wide()?2.2:1.42;for(let i=0;i<3;i++){const x=(i-1)*gap,d=D-.08-i*.09,gone=K>=0&&g.who!==i,mine=K>=0&&g.who===i,h=.5+(g.on===i&&K<0?.34*back(ss(seg(t-(g.onAt??-9),0,.28))):mine?.34:0),up=X.calm()?(gone?40:0):d<0?9:(d<.32?9*(1-(d/.32)**2):0)+(gone?70*K*K:0),m=c[i];m.visible=true;m.scale.set(.74,1,.74);m.position.set(x,h-3.5,DZ);
     stand(F5()[i],x,h+up,DZ,1.08,t,mine?act('celebrate_small',x,h,DZ,-x*.05,1.1).map(e=>e.c==='keeper_idle'?e:{...e,t:t-K+.4}):[{c:'keeper_idle',t:-20,loop:1,o:i*.9,x,y:h+up,z:DZ,r:-x*.06,f:0}],0,mine?{grin:1,shout:.4}:{wide:.2,grin:g.on===i?.6:0})}
  }else{const gap=drawGap(),f5=g.five||[0,1,2,3,4];f5.forEach((_,i)=>{const x=(i-2)*gap,z=DZ+(i%2?-.55:0),fl=.17,d=(W>=0&&g.who===i?W:L-i*.06),up=X.calm()?0:d<0?9:d<.32?9*(1-(d/.32)**2):0,q=R-i*PTS,j=R>=0&&!X.calm()?bump(q,0,.12,.16,.34)*.55:0;if(i<5){const m=c[i];m.visible=true;m.scale.set(gap*.52,1,.5);m.position.set(x,fl-3.5-(d<0?.4:0),z)}
     const list=told?[{c:'keeper_idle',t:-20,loop:1,o:i*.7,x,y:fl,z,r:-x*.05,f:0},{c:ok?'celebrate_small':'slump',t:t-(R-n*PTS-.25)+i*.05,s:1.1,x,y:fl,z,r:-x*.05,f:.14}]:[{c:'keeper_idle',t:-20,loop:1,o:i*.7,x,y:fl+up+j,z,r:-x*.05,f:0}];
     stand(F5()[i],x,fl+up+j,z,1.0,t,list,0,told?(ok?{grin:1,shout:.4}:{worried:1}):{wide:.15,grin:R>=0&&q>0?.8:.1})})}
  return X.wide()?{p:[0,3.0,19.2],l:[0,3.6,0],f:44,foc:12,ap:.10}:{p:[0,3.1,17.4],l:[0,4.0,0],f:52,foc:10.2,ap:.10}};

 // ---------- the board once more: ten rows to fill, two columns of five ----------
 // The board is as tall as the room asks (k: 1 is the letter board), and grows down from under his paws.
 // A tall one would hang into the stand: it is laid out at the letter board's place, then brought towards the camera, in front of the stand, and made smaller by as much, so it looks the same.
 const tenCam=()=>X.wide()?[0,10,5.6]:[0,9.9,8.2],TZ=-4.2,near10=()=>{const c=tenCam(),s=(c[2]-TZ)/(c[2]-LB.z);return{s,at:p=>p.map((v,i)=>c[i]+(v-c[i])*s)}};
 const TW=9.8,TH=4.05,tenBoard=()=>once('ten',()=>{const c=own(slab(TW,TH,.7,.16),live({c:'#5b3319',rough:.45,gloss:.8,grain:1}),true),b=own(new T.PlaneGeometry(9.36,1),live({c:'#0e0d0c',rough:.9,gloss:.2}));return{c,b}});
 const tenAt=()=>{const k=G().k||1.5,h=TH*k,y=LB.y+TH/2-h/2,ih=h-.44,rh=ih/5;return{k,h,y,ih,rh,row:i=>[(i<5?-1:1)*2.335,y+ih/2-rh*(i%5+.5)]}};
 const ten=t=>{const g=G(),B=tenBoard(),F=flapsAt(LB.z),A=tenAt(),D=since('deal',t),R=since('reveal',t),N=since('nope',t),Q=since('right',t),won=g.won,on=R<0?0:ss(seg(R,.1,.6)),up=g.up||[],was=g.was||[];const Z=near10();B.c.visible=B.b.visible=true;B.c.scale.set(Z.s,A.k*Z.s,Z.s);B.c.position.set(...Z.at([0,A.y,LB.z-.42]));B.b.scale.set(Z.s,(A.h-.4)*Z.s,1);B.b.position.set(...Z.at([0,A.y,LB.z-.02]));F.root.scale.setScalar(Z.s);F.root.position.set(...Z.at([0,0,LB.z]));
  const bad=N>=0&&!X.calm()?1-seg(N,.1,.9):0,good=Q>=0?1-seg(Q,.2,1.2):0;lit({lamp:R>=0&&!won?mix(.95,.72,on):.95-.35*bad,moon:1.2,wake:R>=0&&won?mix(.35,1.2,on):.35+.8*good,wa:oB,fill:.9,string:1});strung(1+.5*good,oA,oB,t);
  if(R>=0&&won)cheer(.9,.95*on,R*2.2,[0,0,-9]);else if(good>0&&!X.calm())cheer(.5,.6*good,Q*2.2,[0,0,-9]);else X.crowdIdle(t);
  F.begin();for(let i=0;i<10;i++){const[x,y]=A.row(i),mine=up.includes(i),at=was[i]??-99,miss=R>=0&&!mine,q=X.calm()?1:mine?seg(t,at,at+.34):miss?seg(R,.15+i*.07,.45+i*.07):seg(D,.1+i*.05,.38+i*.05),lit1=mine&&q>.5,p=lit1?[.0,.42,.10]:miss&&q>.5?[.17,.020,.016]:[.036,.030,.024];
   F.put(x,y,4.5,A.rh-.10,' ',' ',q*q,{paper:p,rim:lit1?[.55,1,.6]:miss&&q>.5?[.9,.12,.08]:CREAM,rimK:lit1?.35:.28,push:mine&&!X.calm()?.14*bump(t-at,.05,.2,.3,.6):0})}F.end();
  if(cat){const last=g.row??-1;X.gaze(Q>=0&&Q<1.6&&last>=0?(last<5?-.7:.7):0,Q>=0&&Q<1.6?1:.55);if((R>=0&&!won||N>=0&&N<1.5)&&!X.calm())X.catSmug(cat,t,R>=0&&!won?R:N);else cat.greet(t+X.phase(),1,X.gz()[0],X.gz()[1],1)}
  return X.wide()?{p:tenCam(),l:[0,9.6,-13],f:46,foc:17.4*Z.s,ap:.05}:{p:tenCam(),l:[0,9.9,-13],f:51,foc:20.1*Z.s,ap:.04}};

 // the same three on the front page, for its Draw stop: D = seconds since they were called
 const three=D=>{const c=cols();for(let i=0;i<3;i++){const x=(i-1)*1.42,d=D-i*.09,h=.5+(i===1?.34:0),up=X.calm()?0:d<0?9:d<.32?9*(1-(d/.32)**2):0,m=c[i];m.visible=true;m.scale.set(.74,1,.74);m.position.set(x,h-3.5,DZ);stand(F5()[i],x,h+up,DZ,1.08,D,[{c:'keeper_idle',t:-20,loop:1,o:i*.9,x,y:h+up,z:DZ,r:-x*.06,f:0}],0,{wide:.2,grin:i===1?.7:.2})}};
 return{three,draw:{quiz,blitz,high,path,grid,survival,arena,ten,draw:drawGame},
  tell:{high(what,a,g){if(what==='deal'){wooden(men[0],kitOf(BIB[0]),7);wooden(men[1],kitOf(BIB[1]),9)}if(what==='next'){g.flip=!g.flip;const r=g.a>0?g.b/g.a:1;g.hWas=hTo(r)}},
   path(what,a){if(what==='reveal'&&a.kit){wooden(men[0],a.kit,a.no||10)}},
   survival(what,a,g){if(what==='deal')g.name=null},
   ten(what,a,g,t){if(what==='deal'){g.up=[...(a.up||[])];g.was={};g.row=-1}if(what==='right'){g.up=[...(g.up||[]),a.row];g.was={...g.was,[a.row]:t}}},
   // toys wear the colour of the box they stood on, so your man is still your man on the pitch
   draw(what,a,g,t){const bib=(i,b,no)=>wooden(F5()[i],kitOf(BIB[b%5]),no||i+2);if(what==='deal')[0,1,2].forEach(i=>bib(i,i,(a.no??1)+i));if(what==='on')g.onAt=t;if(what==='field'||what==='swap')(a.five||[]).forEach((p,i)=>bib(i,p.bib,p.no))},
   arena(what,a,g,t){if(what==='deal'&&a.players)a.players.forEach((p,i)=>wooden(F5()[i],kitOf(BIB[p.bib??i]),i+7));if(what==='in'){g.in={...g.in,[a.who]:1};g.at={...g.at,[a.who]:t}}}},
  marks:{quiz(){const b=tvBox();return[['screen',b.c.toArray(),0,0,[b.r.x*b.w,b.h,b.r.z*b.w]]]},
   // show: what must be in sight, whatever the screen; the page fits the camera to it
   path:()=>[['show',[0,57,-127.6],17.5,17.5],['man',[0,PT.y+2.1,PT.z],1.5,2.6]],
   high:()=>[['footA',[-HI.x,.12,HI.z+.9],0,0],['footB',[HI.x,.12,HI.z+.9],0,0],['show',[0,2.2,HI.z+.4],2*HI.x,2.2]],
   survival:()=>[['board',[0,LB.y,LB.z],4.9,2.02],['bulbs',[0,LB.y-2.7,LB.z],1.4,.3],['show',[0,LB.y-.52,LB.z],5,2.62],['cat',[0,LB.y+4.9,LB.z],3,2.9]],
   ten(){const A=tenAt(),Z=near10();return[...Array.from({length:10},(_,i)=>{const[x,y]=A.row(i);return['r'+i,Z.at([x,y,LB.z+.05]),2.25*Z.s,(A.rh-.10)/2*Z.s]}),['board',Z.at([0,A.y,LB.z]),5*Z.s,(A.h/2+.05)*Z.s],['cat',[0,LB.y+3.6,LB.z],3,1.6]]},
   blitz:()=>[['clock',[CK.x,CK.y-2.3,CK.z+1],1.7,1.7],['show',[CK.x,CK.y+.0,CK.z+.6],2.1,2.85]],
   draw(){const g=G(),L=since('field',1e9)>=0,gap=L?drawGap():X.wide()?2.2:1.42,n=L?5:3;return[...Array.from({length:n},(_,i)=>['p'+i,[(i-(n-1)/2)*gap,L?.05:.1,DZ+(L&&i%2?-.55:0)+.55],gap*.48,.1]),...Array.from({length:n},(_,i)=>['h'+i,[(i-(n-1)/2)*gap,(L?.17:.5)+2.35,DZ+(L&&i%2?-.55:0)],gap*.48,.1]),['board',[0,LB.y,LB.z],5,2.12],['show',[0,1.55,DZ],n*gap/2+.1,1.5]]},
   arena(){const P=G().players||[],n=P.length||1,gap=Math.min(1.7,(X.wide()?6.6:4.35)/n);return[...P.map((p,i)=>['p'+i,[(i-(n-1)/2)*gap,.05,8.2],gap*.48,.1]),['show',[0,1.5,7.6],Math.max(1.9,n*gap/2),1.5]]}},
  cues:{quiz:g=>({deal:[[0,'tick',.8]],reveal:[[.02,g.correct?'crowd_small':'ui_wrong',.8],...(g.correct?[]:[[.3,'cat_meow_low',.8]])]}),
   blitz:g=>({deal:[[0,'tick',.5]],reveal:[[0,g.correct?'point_2':'ui_wrong',.8]],end:[[0,'rattle',1]]}),
   high:g=>({deal:[[.34,'step_1',.8],[.46,'step_2',.8]],next:[[0,'whoosh_slow',.4],[.6,'step_1',.8]],reveal:[...[0,1,2,3,4].map(i=>[.06+i*.08,'tick',.9]),[.5,g.correct?'crowd_mid':'cat_purr',.9]]}),
   path:g=>({deal:[0,1,2,3,4].map(i=>[i*.09,'whoosh_ball',.25]),nope:[[0,'ui_wrong',.8]],reveal:[[.45,'step_1',.8],[.3,g.correct?'crowd_mid':'cat_meow_low',.9]]}),
   grid:g=>({reveal:[[0,g.correct?'point_3':'ui_wrong',.8],[.1,g.correct?'crowd_small':'cat_meow_low',.8]]}),
   survival:g=>({deal:[0,1,2,3,4,5].map(i=>[i*.07,'tick',.8]),help:[0,1,2,3].map(i=>[i*.06,'tick',.7]),lose:[[0,'lamp_die',.8]],reveal:[[.1,g.correct?'crowd_mid':'cat_purr',.9]]}),
   ten:g=>({deal:[0,1,2,3,4,5,6,7,8,9].map(i=>[.1+i*.05,'tick',.6]),right:[[0,'tick',1],[.12,'point_'+Math.min(5,1+((g.up||[]).length>>1)),.8],[.1,'crowd_small',.5]],nope:[[0,'ui_wrong',.8],[.2,'cat_meow_low',.7]],again:[[0,'tick',.6]],reveal:[...[0,1,2,3,4,5,6].map(i=>[.15+i*.07,'tick',.8]),[.4,g.won?'crowd_big':'cat_purr',.9]]}),
   draw:g=>({deal:[[.3,'step_1',.6],[.4,'step_2',.6],[.5,'step_3',.6]],on:[[0,'ui_tap',.8]],pick:[[0,'point_1',.6],[.05,'whoosh_slow',.4]],field:[0,1,2,3,4].map(i=>[.28+i*.06,'step_'+(1+i%3),.5]),swap:[[.28,'step_2',.6]],play:[...(g.pts||[]).map((_,i)=>[i*PTS,'tick',1]),...(g.pts||[]).map((_,i)=>[i*PTS+.12,'tick',.7]),[(g.pts||[]).length*PTS+.25,g.cleared?'crowd_mid':'ui_wrong',.9],...(g.cleared?[]:[[(g.pts||[]).length*PTS+.5,'cat_purr',.8]])]}),
   arena:g=>({deal:[[.2,'step_1',.6]],in:[[0,'tick',.7]],reveal:[[0,'crowd_mid',.8]],final:[[.3,'final_theme',1],[.8,'crowd_big',.8]]})},
  prepare:only=>{if(!only){cols();bulbs();wedge()}const q=(n,o={},...ev)=>[n,[['deal',{i:0,...o}],...ev],1];return[q('quiz'),q('quiz',{},['reveal',{correct:false}]),q('blitz'),q('high',{a:12,b:20}),q('path',{},['reveal',{correct:true,kit:kitOf('#ff6a00')}]),q('grid',{},['reveal',{correct:false}]),q('survival',{initials:'RV',lives:2}),q('ten',{k:1.5,up:[2]},['nope',{}],['reveal',{won:false}]),q('draw',{need:484}),q('draw',{need:484},['field',{five:[0,1,2,3,4].map(i=>({bib:i,no:i+2}))}],['play',{pts:[90,90,90,90,90],total:500,cleared:true}]),q('arena',{players:[0,1,2,3,4].map(i=>({rank:i+1}))},['final',{}])]}}}
