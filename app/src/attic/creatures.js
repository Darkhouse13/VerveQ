// The ball, the cat and the old fan.
import {T,V,U,mat,COMMON,SHADOW,clamp,mix,seg,ss,easeOut,bump} from './gpu.js';
import {LIVE,SKV,SKM,BUMP,Figure} from './actors.js';
import {lin} from './parts.js';
export function makeBall(st){let geo=null;st.ballg?.scene.traverse(o=>{if(o.isMesh)geo=o.geometry});const tx=geo&&st.tex.ball_color;geo=geo||new T.IcosahedronGeometry(.17,4);
 const m=new T.Mesh(geo,mat({uniforms:{al:{value:st.tex.ball_color||null},nm:{value:st.tex.ball_normal||null}},vertexShader:`varying vec3 vP,vN;varying vec2 vU;varying float vZ;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=normalize(mat3(modelMatrix)*normal);vec4 v=viewMatrix*w;vZ=-v.z;gl_Position=projectionMatrix*v;}`,
 fragmentShader:COMMON+SHADOW+LIVE+BUMP+`uniform sampler2D al,nm;varying vec3 vP,vN;varying vec2 vU;varying float vZ;void main(){vec3 n=normalize(vN),c=${tx?'toLin(texture2D(al,vU).rgb)':'vec3(.5,.36,.2)'};${tx?'n=bumpN(n,texture2D(nm,vU).rgb,vU,-vP,1.);':''}gl_FragColor=vec4(film(shadeLive(vP,n,normalize(cameraPosition-vP),c,.42,1.,.1,.9)),coc(vZ));}`}));m.frustumCulled=false;m.layers.enable(1);st.S.add(m);return m}

// a skinned creature: one skeleton, posed by the same clip player as the footballers
class Rig{constructor(st,gltf,mats){const g=this.root=gltf.scene;let sk=null;g.traverse(o=>{if(!o.isMesh)return;const k=Object.keys(mats).find(n=>o.name.startsWith(n));o.material=mats[k];o.frustumCulled=false;if(!mats[k].nocast)o.layers.enable(1);if(o.isSkinnedMesh){if(!sk){sk=o.skeleton;sk.update0=sk.update;sk.update=()=>{}}else if(o.skeleton!==sk)o.bind(sk,o.bindMatrix)}});
  this.sk=sk;st.S.add(g);this.mx=new T.AnimationMixer(g);this.act={};for(const c of gltf.animations){const a=this.mx.clipAction(c);a.enabled=false;a.play();a.paused=true;this.act[c.name]=a}this.bones={};g.traverse(o=>{if(o.isBone)this.bones[o.name]=o});this.show(false)}
 show(v){this.root.visible=v;this.root.matrixWorldAutoUpdate=v}flush(){if(this.root.visible)this.sk.update0()}}
Rig.prototype.pose=Figure.prototype.pose;Rig.prototype.at=Figure.prototype.at;Rig.prototype.look=Figure.prototype.look;
const skinned=(u,body,o={})=>mat({...o,uniforms:u,vertexShader:SKV+`varying vec2 vU;varying vec3 vP,vN;varying float vZ;void main(){vU=uv;`+SKM+`}`,fragmentShader:COMMON+SHADOW+LIVE+BUMP+`varying vec2 vU;varying vec3 vP,vN;varying float vZ;uniform sampler2D al,dt;`+body});

export function makeCat(st){if(!st.cg)return null;const x=st.tex,E={k:{value:0},slit:{value:.5}},far={value:0},tx=(a,d)=>({al:{value:x[a]},dt:{value:x[d]||null},far});
 // black fur is mostly what it reflects: a soft sheen of moon and lamp along every edge
 const FUR=`uniform float far;vec3 fur(vec3 n,vec3 v,vec3 c,float r,float ao){c*=1.-.38*smoothstep(.25,.8,c.r);float e=pow(1.-max(dot(n,v),0.),2.2);vec3 k=shadeLive(vP,n,v,c,r,ao,.35,.55);float m=max(0.,dot(n,uMoonDir)*.6+.4);if(far>.5)return c*uMoon*.10+e*uMoon*.28;return k+e*ao*(uMoon*m*.42+(uKeyCol[0]*max(0.,dot(n,normalize(uKeyPos[0]-vP)))+uKeyCol[1]*max(0.,dot(n,normalize(uKeyPos[1]-vP))))*.05+(uWake+uWake2)*.03);}`;
 const body=skinned(tx('cat_albedo','cat_detail'),FUR+`void main(){vec3 d=texture2D(dt,vU).rgb,v=normalize(cameraPosition-vP),n=normalize(vN);if(!gl_FrontFacing)n=-n;n=bumpN(n,vec3(d.rg,1.),vU,-vP,.9);vec3 c=toLin(texture2D(al,vU).rgb);gl_FragColor=vec4(film(fur(n,v,c,max(.3,d.b),1.)),coc(vZ));}`,{side:T.DoubleSide});
 const furM=skinned(tx('cat_fur'),FUR+`void main(){vec4 a=texture2D(al,vU);if(a.a<.4)discard;vec3 v=normalize(cameraPosition-vP),n=normalize(vN);gl_FragColor=vec4(film(fur(n,v,toLin(a.rgb),.55,1.)),coc(vZ));}`,{side:T.DoubleSide});furM.nocast=1;
 const trim=skinned(tx('cat_trim'),`uniform float far;void main(){vec3 v=normalize(cameraPosition-vP),n=normalize(vN);if(!gl_FrontFacing)n=-n;vec3 a=toLin(texture2D(al,vU).rgb);gl_FragColor=vec4(film(far>.5?a*uMoon*.12:shadeLive(vP,n,v,a,.34,1.,.1,1.3)),coc(vZ));}`,{side:T.DoubleSide});
 const eye=skinned({...tx('cat_eye'),...E},`uniform float k,slit;void main(){vec3 v=normalize(cameraPosition-vP),n=normalize(vN);vec2 q=(vU-.5)*2.;float r=length(q);float w=mix(.06,.50,slit),h=mix(.66,.56,slit);float p=smoothstep(-.05,.05,length(q/vec2(w,h))-1.);p=mix(p,1.,smoothstep(.7,.8,r));vec3 c=toLin(texture2D(al,vU).rgb)*mix(.02,1.,p);vec3 col=shadeLive(vP,n,v,c,.08,1.,.3,2.2)+c*k*(.4+.6*smoothstep(.75,.2,r));gl_FragColor=vec4(film(col),coc(vZ));}`);eye.nocast=1;
 const rig=new Rig(st,st.cg,{catBody:body,catFur:furM,catTrim:trim,catEye:eye}),O=[0,-.35,-26],a=V(),b=V(),p1=V();let on=false;
 const eyes=(k,size=5)=>{E.k.value=k*1.5;[['eyeL',a],['eyeR',b]].forEach(([n,q],i)=>{rig.at(n,q);const g=st.catG[i],u=g.material.uniforms;g.visible=k>.02;u.at.value.copy(q).z+=1.6;u.c.value.setRGB(.55,.95,.16).multiplyScalar(.16*k);u.s.value=size;u.st.value=.1})};
 const legs=k=>{for(const n of['thighL','thighR'])rig.bones[n].scale.setScalar(k)};
 const place=(x,y,z,l,t)=>{unturn();legs(l[0].c==='sit_idle'?1:.02);rig.show(true);rig.pose(l.map(e=>({x,y,z,...e})),t)};
 // his paws are planted on the scoreboard, so only the head follows you
 // (the turn is taken back before the next pose: the clip player only writes a bone when its clip moves it)
 const turned=[];const unturn=()=>{while(turned.length){const[o,q]=turned.pop();o.quaternion.copy(q)}};
 const watch=(t,k)=>{for(const n of['neck','head'])turned.push([rig.bones[n],rig.bones[n].quaternion.clone()]);rig.bones.neck.rotateY(.16*k*Math.sin(t*.45));rig.bones.head.rotateY(.20*k*Math.sin(t*.45-.35));rig.root.updateMatrixWorld(true)};
 // one take, no cuts: he comes up, stares, bats the toy over, pins it, drags it behind the scoreboard and washes
 const A=1.75,HIT=A+.80,G=3.70,PR=G+.68,LIFT=G+1.30,L=G+3.15;
 const track=(ks,t)=>{let i=0;while(i<ks.length-2&&ks[i+1][0]<=t)i++;const a=ks[i],b=ks[i+1],q=ss(seg(t,a[0],b[0]));return a.slice(1).map((v,j)=>Array.isArray(v)?v.map((x,n)=>mix(x,b[j+1][n],q)):mix(v,b[j+1],q))};
 const CAM=[[0,[.42,1.35,20.2],[.06,4.6,3],58,9],[1.35,[.70,.80,18.6],[.15,4.7,0],56,28],[A+.25,[.70,.80,18.6],[.15,4.7,0],56,28],[HIT,[.80,.85,18.9],[.45,4.4,1],57,7.2],[HIT+.75,[1.7,1.0,18.9],[2.5,4.0,0],57,8.8],[LIFT+.25,[1.6,1.05,18.9],[2.4,4.4,0],57,9.2],[L-.2,[1.6,6.4,16.4],[.9,11.4,-12],47,29],[L+2.2,[1.0,8.6,14.4],[.35,12.3,-12],46,27],[99,[1.0,8.6,14.4],[.35,12.3,-12],46,27]];
 return{rig,E,flush:()=>rig.flush(),show(v){rig.show(v);E.k.value=0;far.value=0},end:4.95,
  // sitting in the round window, black against the moon; y 1 = below the sill
  window(t,y=0,end=1){if(y>=end)return;far.value=1;place(3.5,42.4-24*y,-122,[{c:'sit_idle',t:-20,loop:1,r:-.12}],t);E.slit.value=.7;eyes(.30*(1-y),4.5)},
  // under ten seconds left: two eyes come up behind the scoreboard
  lurk(t,k){if(k<=0)return;const s=ss(k);place(...O,[{c:'rise',t:0,w:()=>mix(0,1.33,s),r:0}],t);watch(t,s);E.slit.value=.75;eyes((.35+.65*s)*Math.min(1,k*3),6)},
  // the front page: he sits over the scoreboard and his head goes where your finger goes. k 1 = all of him, 0 = gone
  greet(t,k,gx,gy,glow=1){if(k<=0)return;place(...O,k>=1?[{c:'stare',t:-1,loop:1,r:0,f:0}]:[{c:'stare',t:-1,w:()=>t%4,r:0,f:0},{c:'rise',t:-1,w:()=>mix(0,2.4,k),r:0,f:.2}],k>=1?t:0);
   for(const n of['neck','head'])turned.push([rig.bones[n],rig.bones[n].quaternion.clone()]);rig.bones.neck.rotateY(.20*gx*k);rig.bones.head.rotateY(.30*gx*k);rig.bones.head.rotateX(.16*gy*k);rig.root.updateMatrixWorld(true);E.slit.value=.45+.25*Math.sin(t*.7);eyes(glow*Math.min(1,k*2),7)},
  // looks over something other than the scoreboard: x,y,z is where he sits
  peek(t,k,x,y,z){if(k<=0)return;const s=ss(k);place(x,y,z,[{c:'rise',t:0,w:()=>mix(0,1.75,s),r:0}],t);watch(t,s*.6);E.slit.value=.5;eyes((.4+.6*s)*Math.min(1,k*3),6)},
  // you got it wrong: he washes a paw as if he had known all along
  smug(t,s){place(...O,[{c:'stare',t:-1,w:()=>t%4,r:0,f:0},{c:'lick',t:.15,f:.3}],s);E.slit.value=.25;eyes(1,7)},
  // done washing: sinks out of sight behind the scoreboard
  duck(t,k,at=0){k=Math.min(1,k);place(...O,[{c:'stare',t:-1,w:()=>at%4,r:0,f:0},{c:'rise',t:0,w:()=>mix(2.4,.0,k*(.4+.6*k)),r:0,f:.2}],k);eyes(.5*(1-k),6)},
  cues:[[.0,'lamp_die'],[.35,'cat_purr',.8],[1.55,'cat_meow_low',.8],[HIT+.02,'cat_swipe'],[HIT+.1,'whoosh_ball',.7],[PR,'step_3'],[LIFT+.7,'cat_bell',.8],[L+.6,'cat_purr',.6]],
  scene(t,c){const{hero,keep,roll,st,lit,strung,oB,B0,HX,HZ,from,now,phase,seat}=c,F=from?.cat||null,k0=F?.[0]==='lurk'?1.33*ss(F[1]):0,r0=k0?0:.30;
   const fl=t<.10?1:t<.16?.15:t<.24?.8:t<.30?.1:t<.36?.45:0,back=seg(t,L,L+1.4);lit({lamp:Math.max(fl,.13+.55*back),moon:1.7,wake:.08+.12*back,wa:oB,fill:mix(.34,.7,back),string:.12});strung(.35,oB,oB,t);st.goalBulbs(0,t,false,oB,oB,t<.3?.7:.05);st.board(t<HIT?c.goals:'MIAOW');
   const put=t=>{place(...O,[{c:'rise',t:-1,w:t=>mix(k0,2.4,seg(t,r0,1.38)),f:0},{c:'stare',t:1.38,o:0,f:.18},{c:'swipe',t:A,f:.14},{c:'grab',t:G,f:.22},{c:'lick',t:L,f:.35},{c:'stare',t:L+3.95,loop:1,f:.5}],t);if(k0)watch(t+phase,k0/1.33*(1-ss(seg(t,0,1.0))));rig.root.updateMatrixWorld(true)};
   if(F?.[0]==='window'&&t<.24)this.window(t+phase,F[1]+seg(t,.05,.24));else if(t>=r0)put(t);
   now.cat=t>L-.6?['big',t>L+3.95?t-L-3.95:0]:['big',0];
   if(t>=r0){E.slit.value=mix(.85,.22,seg(t,1.4,2.2))+.7*seg(t,L+2,L+3);eyes(mix(k0?1:0,1.15,seg(t,k0?0:.55,.95))*(1-.55*back),7)}
   hero.show(true);const gone=t>LIFT+1.18,kn={c:'knocked',t:HIT,x:HX+.25*easeOut(clamp((t-HIT)/1.15)),z:HZ-2.3*easeOut(clamp((t-HIT)/1.15)),r:0,f:0};
   if(t<HIT){hero.pose([seat()],t);hero.root.rotation.z=0;hero.stand(HX,HZ,0);hero.base.rotation.z=0}
   else{hero.pose([kn],t);const k=t-HIT;hero.stand(HX+.7*easeOut(clamp(k/.9)),HZ,.02*Math.min(1,k*8)*Math.max(0,1-k)+Math.abs(Math.sin(k*9))*.16*Math.exp(-k*3));hero.base.rotation.z=Math.sin(k*17)*.32*Math.exp(-k*2.4);
    // the toy hangs from his toes from the moment they close on it
    if(t>LIFT&&!gone){if(!this.hold){put(LIFT);rig.at('toesR',b);this.hold=b.clone();put(t)}rig.at('toesR',a);const r=hero.root,u=ss(seg(t,LIFT+.22,LIFT+.62)),k=t-LIFT-.5,w=-Math.PI/2*u+(k>0?.38*Math.sin(k*9)*Math.exp(-k*1.6):0);
     {const g=seg(t,LIFT+.2,LIFT+.5)*(1-seg(t,LIFT+.95,LIFT+1.15));U.uGlowPos.value.set(a.x+.5,a.y-1.6,a.z+2.6);U.uGlowCol.value.setRGB(2.6,2.2,1.6).multiplyScalar(g)} // a little light, so you see who is being carried off
     r.position.x+=a.x-this.hold.x;r.position.y+=Math.max(0,a.y-this.hold.y);r.position.z+=a.z-this.hold.z;r.updateMatrixWorld(true);
     // off the ground he swings down and hangs by one boot, like a caught mouse
     if(u>0){hero.at('footR',p1);const dx=r.position.x-p1.x,dy=r.position.y-p1.y,cw=Math.cos(w),sw=Math.sin(w);r.position.set(mix(p1.x,a.x,u)+dx*cw-dy*sw,mix(p1.y,a.y-1.15,u)+dx*sw+dy*cw,r.position.z+u*(a.z+.55-p1.z));r.rotation.z=w}
     hero.root.updateMatrixWorld(true)}}
   hero.grey();hero.morph(t<HIT?{worried:seg(t,.7,1.4),wide:seg(t,1.0,1.6)}:{worried:1,wide:1});if(gone){hero.root.visible=false}
   keep(t,'keeper_wrongfoot',HIT,0);const hp=(t0,h)=>{const k=t-t0;return k<=0||k>.62?0:k<.4?h*4*(k/.4)*(1-k/.4):h*.6*((k-.4)/.22)*(1-(k-.4)/.22)};c.ball.visible=true;roll([B0[0],.17+hp(HIT+.05,.10)+hp(PR,.34),B0[2]]);
   const[cp,l,f,fo]=track(CAM,t),sk=(T,a,d)=>t>T?a*Math.exp(-(t-T)*d):0;return{p:cp,l,f,foc:fo,ap:.17,shake:sk(HIT,.12,7)+sk(PR,.15,8),sh:[Math.min(2.4,Math.max(0,(t-HIT)*4)),0,HZ-1],shr:6.5}}}}

export function makeFan(st){if(!st.fg)return null;const x=st.tex,A={value:new T.Color(.8,.1,.1)},B={value:new T.Color(1,1,1)};
 const M=(a,d,extra)=>skinned({al:{value:x[a]},dt:{value:x[d]||null},A,B},`uniform vec3 A,B;void main(){vec3 v=normalize(cameraPosition-vP),n=normalize(vN);if(!gl_FrontFacing)n=-n;`+extra+`}`,{side:T.DoubleSide});
 const body=M('fan_albedo','fan_detail',`vec3 d=texture2D(dt,vU).rgb;n=bumpN(n,vec3(d.rg,1.),vU,-vP,1.);gl_FragColor=vec4(film(shadeLive(vP,n,v,toLin(texture2D(al,vU).rgb),max(.25,d.b),1.,.22,.8)),coc(vZ));`),
  eye=M('fan_eye','',`gl_FragColor=vec4(film(shadeLive(vP,n,v,toLin(texture2D(al,vU).rgb),.08,1.,.3,2.4)),coc(vZ));`),
  scarf=M('fan_scarf','',`vec3 s=texture2D(al,vU).rgb;vec3 c=mix(A,B,s.g)*(.35+.9*s.r);gl_FragColor=vec4(film(shadeLive(vP,n,v,c,.9,1.,.4,.2)),coc(vZ));`);
 const rig=new Rig(st,st.fg,{fanBody:body,fanEyes:eye,fanScarf:scarf});rig.root.scale.setScalar(1);const s=st.env.seats[92],home=[s.x,s.y,s.z+.12];
 return{rig,home,flush:()=>rig.flush(),show:v=>rig.show(v),tint(a,b){A.value.copy(a);B.value.copy(b)},
  put(l,t){rig.show(true);rig.pose(l.map(e=>({x:home[0],y:home[1],z:home[2],r:.05,...e})),t)},
  act(t,d){this.put([{c:'sit_alone',t:-3,loop:1,f:0},{c:'notice',t:.25,s:2.4,f:.12},{c:'stand_raise_scarf',t:1.55,s:1.6,f:.12},{c:'cheer',t:3.1,loop:1,f:.2}],t)},cheer(t){this.put([{c:'cheer',t:-1,loop:1,f:0}],t)}}}
