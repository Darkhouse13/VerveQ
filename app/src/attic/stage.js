// Loads the assets and builds the attic stadium. Knows nothing about the game or the shots.
import {T,V,U,mat,ADD,COMMON,SHADOW,createGPU,breathe,mark,clamp,mix,seg,ss} from './gpu.js';
import * as P from './parts.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {crowd,plainFan,PLAINVS,FANVS} from './crowd.js';
import {digits,LIVE} from './actors.js';
const lin=P.lin;
import SIZES from './sizes.js';
// Most pictures also come as AVIF: closer to the original than the WebP, at half the weight. Chrome and what is built on it (Android's in-app
// browsers too) opens them well from 90 on. Any other browser, iPhones above all, first tries a tiny one made the same way (tools/light-sample.mjs)
// and gets the others only if its sixteen colours come out right. A picture that will not open is asked for again as WebP.
const SAMPLE=["AAAAHGZ0eXBhdmlmAAAAAG1pZjFhdmlmbWlhZgAAANZtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAACJpbG9jAAAAAERAAAEAAQAAAAAA+gABAAAAAAAAAJoAAAAjaWluZgAAAAAAAQAAABVpbmZlAgAAAAABAABhdjAxAAAAAA5waXRtAAAAAAABAAAAVmlwcnAAAAA4aXBjbwAAAAxhdjFDgSACAAAAABRpc3BlAAAAAAAAAEAAAABAAAAAEHBpeGkAAAAAAwgICAAAABZpcG1hAAAAAAAAAAEAAQOBAgMAAACibWRhdBIACgk4FX/9tAQ0GkAyigETAmMmgADwgAAAAQDZlPA0g0AKleBPEWs66d872gOXhB/hkGZfstYDgMFtVHx71GViMxB3tLigUxkIcIY/guRXkKpWUJmLZGxq7PXGzPEbvNYTqykz0ItQ8ks1Xn3COAmgVAbLF2Nfj21cb0DDBYSbHaZb6O+A6DOAdYJqtjCcwFQJKNQnxM5ni1A=",[8,8,10,30,24,20,60,52,70,120,120,120,200,198,190,250,250,250,220,30,30,30,200,60,30,60,220,240,200,20,20,180,200,200,40,180,128,128,255,96,64,32,180,120,80,12,40,30]];
let AVIF=false;const light=u=>{const a=u.replace('.webp','.avif');return AVIF&&SIZES[a]?a:u};
async function opensLight(){try{const[pic,colours]=SAMPLE,v=/ Chrome\/(\d+)/.exec(navigator.userAgent);if(v)return+v[1]>=90;
 const im=await createImageBitmap(new Blob([Uint8Array.from(atob(pic),c=>c.charCodeAt(0))],{type:'image/avif'}),{premultiplyAlpha:'none',colorSpaceConversion:'none'});if(im.width!==64||im.height!==64)return false;
 const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0);const d=g.getImageData(0,0,64,64).data;
 return colours.every((v,i)=>{const n=i/3|0;return Math.abs(d[(((n>>2)*16+8)*64+(n&3)*16+8)*4+i%3]-v)<=8})}catch{return false}}
// What only some games show. The room comes first; these come with it, or later.
export const LATER={toys:['player.json.bin','player.glb.v2.bin','player_detail.webp','player_normal.webp'],show:['ball.glb.bin','ball_color.webp','ball_normal.webp','fan.glb.v2.bin','fan_albedo.webp','fan_detail.webp','fan_eye.webp','fan_scarf.webp']};
export async function loadStage(canvas,progress,want=['toys','show'],fonts=null,soft=false){
 const G=createGPU(canvas),S=new T.Scene();S.matrixWorldAutoUpdate=true;
 AVIF=await opensLight();
 // soft: whoever comes straight for one game gets the room at half size, 0.5 MB less to wait for. The sharp one is fetched while they play and
 // put in its place behind the next change of scene; a phone at the plainest pictures (tier 3, 4) keeps the half: it could not show more.
 const half=u=>{const s=u.replace('.webp','_s.webp');return soft&&SIZES[s]?s:u},blunt=[];
 // progress counts bytes as they arrive (sizes.js), so it can say how long is left; low priority: the page's own files go first
 let done=0;const skip=Object.keys(LATER).filter(g=>!want.includes(g)).flatMap(g=>LATER[g]),total=Object.keys(SIZES).reduce((a,u)=>a+(/\.avif$|_s\.webp$/.test(u)||skip.includes(u)?0:SIZES[light(half(u))][1]),0),add=n=>{if(done<total)progress(Math.min(1,(done+=n)/total)*.9)},kept={};
 const get=u=>kept[u]||(kept[u]=load(light(u)).catch(e=>{if(light(u)===u)throw e;return load(u)})),load=async u=>{const[raw,wire]=SIZES[u]||[1,0];let got=0;const r=await fetch('/attic/v1/'+u,{priority:'low'});if(!r.ok)throw Error(u);if(!r.body?.getReader||!wire){const b=await r.blob();add(wire);return b}
  const d=r.body.getReader(),parts=[];for(;;){const{done:end,value}=await d.read();if(end)break;parts.push(value);const n=Math.min(raw-got,value.length);got+=n;add(n/raw*wire)}add((raw-got)/raw*wire);return new Blob(parts,{type:r.headers.get('content-type')||''})};
 const J=u=>get(u).then(b=>b.text()).then(JSON.parse).catch(()=>null),gl=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),M=u=>get(u).then(b=>b.arrayBuffer()).then(b=>b.byteLength>99?gl.parseAsync(b,''):null).catch(e=>(console.warn(u,e.message),null));
 const open=(b,o)=>createImageBitmap(b,{premultiplyAlpha:'none',colorSpaceConversion:'none',...(o.flip?{imageOrientation:'flipY'}:{})}),image=(u,o)=>get(u).then(b=>open(b,o).catch(e=>{if(light(u)===u)throw e;return load(u).then(b=>open(b,o))})),Tx=(u,o={})=>image(half(u),o).then(im=>{const t=new T.Texture(im);if(half(u)!==u)blunt.push({t,u,o});t.flipY=false;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=o.an??4;t.wrapS=t.wrapT=o.wrap||T.ClampToEdgeWrapping;t.needsUpdate=true;return t}).catch(e=>(console.warn('texture',u,e.message),null));
 const tex={};for(const n of['cat_albedo','cat_detail','cat_eye','cat_fur','cat_trim','crowd_albedo','crowd_mask'])tex[n]=Tx(n+'.webp');
 const late={tex},more=async g=>{if(g==='toys')[late.player,late.pg,tex.detail,tex.normal]=await Promise.all([J('player.json.bin'),M('player.glb.v2.bin'),Tx('player_detail.webp'),Tx('player_normal.webp')]);
  else{const n=['fan_albedo','fan_detail','fan_eye','fan_scarf','ball_color','ball_normal'],[a,b,...t]=await Promise.all([M('ball.glb.bin'),M('fan.glb.v2.bin'),...n.map(x=>Tx(x+'.webp'))]);late.ballg=a;late.fg=b;n.forEach((x,i)=>tex[x]=t[i])}for(const u of LATER[g])delete kept[u]},
  // only fetched, so that it is at hand; nothing is unpacked while someone plays
  fetchLater=sharp=>{for(const g in LATER)if(!late[g==='toys'?'pg':'ballg'])for(const u of LATER[g])get(u).catch(()=>delete kept[u]);if(sharp)for(const x of blunt)get(x.u).then(()=>x.here=true,()=>delete kept[x.u])},
  sharpen=async()=>{for(const x of blunt.filter(x=>x.here)){blunt.splice(blunt.indexOf(x),1);const{t,u,o}=x;try{const im=await image(u,o);t.dispose();t.image=im;t.needsUpdate=true;G.R.initTexture(t)}catch(e){console.warn('texture',u,e.message)}delete kept[u];await breathe()}};
 const [env,catj,eg,cg,crg,aA,lA,aB,lB,aC,lC,lP,probe,pd,pn]=await Promise.all([J('env.json.bin'),J('cat.json.bin'),M('env.glb.v2.bin'),M('cat.glb.v2.bin'),M('crowd.glb.bin'),Tx('envA_albedo.webp'),Tx('envA_light.webp'),Tx('envB_albedo.webp',{an:2}),Tx('envB_light.webp',{an:1}),Tx('envC_albedo.webp',{an:2}),Tx('envC_light.webp',{an:1}),Tx('envP_light.webp',{an:1}),Tx('probe.webp',{flip:true}),...want.map(more)]);
 for(const n of catj?.textures||[])if(!tex[n])tex[n]=Tx(n+'.webp');for(const k in tex)tex[k]=await tex[k];
 await fonts;mark('files');await breathe();
 // ---------- light from the baked probe ----------
 const v3=o=>V(o.R,o.G,o.B),LS=env.lightScale;U.uProbe.value=probe;U.uProbeS.value.copy(v3(LS.probe));const SHg=[0,1,2].map(()=>new Float32Array(9));
 {const c=document.createElement('canvas');c.width=64;c.height=32;const g=c.getContext('2d');g.drawImage(probe.image,0,0,64,32);const d=g.getImageData(0,0,64,32).data,s=[LS.probe.R,LS.probe.G,LS.probe.B];let W=0;
  for(let y=0;y<32;y++){const la=((y+.5)/32-.5)*Math.PI,cy=Math.cos(la);for(let x=0;x<64;x++){const lo=((x+.5)/64-.5)*2*Math.PI,n=[Math.cos(lo)*cy,Math.sin(la),Math.sin(lo)*cy],w=cy;W+=w;const b=[.282095,.488603*n[1],.488603*n[2],.488603*n[0],1.092548*n[0]*n[1],1.092548*n[1]*n[2],.315392*(3*n[2]*n[2]-1),1.092548*n[0]*n[2],.546274*(n[0]*n[0]-n[1]*n[1])];
   for(let k=0;k<3;k++){const e=(d[(y*64+x)*4+k]/255)**2*s[k];for(let i=0;i<9;i++)SHg[k][i]+=e*w*b[i]}}}
  const A=[1,2/3,2/3,2/3,.25,.25,.25,.25,.25],Bn=[.282095,.488603,.488603,.488603,1.092548,1.092548,.315392,1.092548,.546274];for(let k=0;k<3;k++)for(let i=0;i<9;i++)SHg[k][i]*=4*Math.PI/W*A[i]*Bn[i]}
 await breathe();
 // ---------- rooms ----------
 const parts={};if(eg)eg.scene.traverse(o=>{if(o.isMesh)parts[/^mesh_\d|^$/.test(o.name)?o.parent.name:o.name]=o});const own=o=>{if(!o)return null;o.updateWorldMatrix(true,false);const m=new T.Mesh(o.geometry);o.matrixWorld.decompose(m.position,m.quaternion,m.scale);m.matrixAutoUpdate=false;m.updateMatrix();S.add(m);return m};
 const set=(n,m,o)=>{const x=own(parts[n]);if(x){x.material=m;if(o!==undefined)x.renderOrder=o}return x};
 // the big rooms are cut into blocks, so what is behind the camera is not drawn, and near blocks go first to hide far ones cheaply
 const blocks=[],cut=(x,size=11)=>{if(!x)return;const g=x.geometry,ix=g.index,pa=g.attributes.position,q=V(),M=new Map();for(let i=0;i<ix.count;i+=3){const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);let X=0,Y=0,Z=0;for(const k of[a,b,c]){q.fromBufferAttribute(pa,k).applyMatrix4(x.matrix);X+=q.x/3;Y+=q.y/3;Z+=q.z/3}const k=Math.round(X/size)+','+Math.round(Y/size/1.4)+','+Math.round(Z/size);let l=M.get(k);if(!l)M.set(k,l=[]);l.push(a,b,c)}
  // crumbs join one shared block
  const rest=[];for(const[k,l]of M)if(l.length<450){rest.push(...l);M.delete(k)}if(rest.length)M.set('rest',rest);S.remove(x);
  for(const l of M.values()){const h=new T.BufferGeometry();for(const k in g.attributes)h.setAttribute(k,g.attributes[k]);h.setIndex(new T.BufferAttribute(pa.count>65535?new Uint32Array(l):new Uint16Array(l),1));const bb=new T.Box3();for(const i of l)bb.expandByPoint(q.fromBufferAttribute(pa,i));h.boundingBox=bb;h.boundingSphere=bb.getBoundingSphere(new T.Sphere());let r=0;for(const i of l)r=Math.max(r,q.fromBufferAttribute(pa,i).distanceTo(h.boundingSphere.center));h.boundingSphere.radius=r;
   const m=new T.Mesh(h,x.material);m.matrixAutoUpdate=false;m.matrix.copy(x.matrix);m.matrixWorldNeedsUpdate=true;m.renderOrder=x.renderOrder;S.add(m);blocks.push({m,o:x.renderOrder,c:h.boundingSphere.center.clone().applyMatrix4(x.matrix)})}};
 const nearFirst=cam=>{for(const b of blocks)b.m.renderOrder=b.o+Math.min(.98,b.c.distanceTo(cam.position)/220)};
 cut(set('envA',P.roomMat(aA,lA,v3(LS.A),true),1));await breathe();cut(set('envB',P.roomMat(aB,lB,v3(LS.B),false),2));await breathe();if(aC)cut(set('envC',P.roomMat(aC,lC,v3(LS.C),false),2));set('envP',P.pitchMat(lP,v3(LS.P)),0);
 const flat=(f,u)=>mat({uniforms:u,side:T.DoubleSide,vertexShader:`varying vec2 vU;varying vec3 vP;varying float vZ;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vec4 v=viewMatrix*w;vZ=-v.z;gl_Position=projectionMatrix*v;}`,fragmentShader:COMMON+`varying vec2 vU;varying vec3 vP;varying float vZ;`+f});
 const lampK=[{value:new T.Color()},{value:new T.Color()}];['L','R'].forEach((s,i)=>set('lampBulb'+s,flat(`uniform vec3 k;void main(){gl_FragColor=vec4(film(k),coc(vZ));}`,{k:lampK[i]}),1));
 const moonU={value:1};set('moon',flat(`uniform float k;void main(){vec2 p=vU-.5;float n=vn(p*3.+vec2(uTime*.01,2.))*.6+vn(p*7.+vec2(uTime*.02,0.))*.4;vec3 sky=mix(vec3(.012,.03,.10),vec3(.05,.10,.24),smoothstep(-.4,.4,-p.y+.1))*1.5;vec2 m=p-vec2(.10,-.08);float r=length(m);float d=smoothstep(.205,.195,r);float cr=.72+.28*vn(m*22.)*vn(m*9.+4.)*2.;vec3 c=sky+vec3(.35,.5,.9)*exp(-r*7.)*.55;c=mix(c,vec3(.95,.97,1.)*cr*1.7,d);c=mix(c,c*.35+vec3(.02,.035,.07),smoothstep(.45,.8,n)*.75);float st=step(.9965,h21(floor(vU*90.)))*(.5+.5*sin(uTime*2.+vU.x*90.));c+=st*(1.-d);gl_FragColor=vec4(film(c*k),coc(vZ));}`,{k:moonU}),2);
 const qc=document.createElement('canvas');qc.width=256;qc.height=200;{const g=qc.getContext('2d');g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.font='84px "Bowlby One"';g.fillText('QUIZ',128,104)}const qt=new T.CanvasTexture(qc);qt.flipY=false;
 const tvU={quiz:{value:0},txt:{value:1},mood:{value:0},zap:{value:0},tq:{value:qt},on:{value:.35},A:{value:new T.Color()},B:{value:new T.Color()}};set('tv',flat(`uniform float on,quiz,txt,mood,zap;uniform sampler2D tq;uniform vec3 A,B;void main(){vec2 u=vU;float t=floor(uTime*24.);float n=h21(floor(u*vec2(120.,90.))+t);float l=.55+.45*sin(u.y*260.);float roll=smoothstep(.0,.08,abs(fract(u.y+uTime*.13)-.5));vec3 s=vec3(.35,.45,.6)*(n*.8+.1)*roll;vec3 club=mix(A,B,step(.5,fract(u.x*3.+uTime*.4)))*(.7+.5*n);vec3 c=mix(s*.45,club*1.6,smoothstep(.5,1.,on))*l*on;if(quiz>.01){vec2 w=u+vec2(sin(u.y*40.+uTime*9.)*.004,0.);vec3 g=mix(vec3(.02,.05,.16),vec3(.05,.16,.42),1.-length(u-.5)*1.3)*(.8+.3*n)*(.75+.25*l);g*=mix(.42,1.,txt);g=mix(g,vec3(.0,.30,.09)*(.7+.3*n),max(0.,mood));g=mix(g,vec3(.42,.03,.03)*(.7+.3*n),max(0.,-mood));g+=zap*vec3(.5,.6,.8)*smoothstep(.12,.0,abs(fract(u.y+zap*1.3)-.5));g+=txt*vec3(1.,.80,.35)*1.5*texture2D(tq,w).a*(.7+.3*l);c=mix(c,g,quiz);}vec2 q=abs(u-.5)*2.;c*=1.-pow(max(q.x,q.y),6.);gl_FragColor=vec4(film(c),coc(vZ));}`,tvU),2);
 await breathe();
 // ---------- scoreboard with flip letters ----------
 const bc=document.createElement('canvas');bc.width=512;bc.height=200;const bt=new T.CanvasTexture(bc);bt.flipY=false;bt.anisotropy=4;let boardTxt=null;set('board',flat(`uniform sampler2D m;void main(){vec3 c=toLin(texture2D(m,vU).rgb);gl_FragColor=vec4(film(c*(uLamp*.55+uWake*.5+.03)),coc(vZ));}`,{m:{value:bt}}),1);
 function board(s){s=String(s);if(s===boardTxt)return;boardTxt=s;const g=bc.getContext('2d'),n=5,w=512/n;g.fillStyle='#0c0b0a';g.fillRect(0,0,512,200);const p=s.length>n?s.slice(0,n):s.padStart(Math.ceil((n+s.length)/2)).padEnd(n);g.font='118px "Bowlby One"';g.textAlign='center';g.textBaseline='middle';for(let i=0;i<n;i++){g.fillStyle='#211e1b';g.beginPath();g.roundRect(i*w+5,14,w-10,172,10);g.fill();g.fillStyle='#2b2723';g.beginPath();g.roundRect(i*w+5,14,w-10,84,10);g.fill();g.save();g.translate(i*w+w/2,106);g.scale(.82,1);g.fillStyle='#f6e6c4';g.fillText(p[i],0,0);g.restore();g.fillStyle='#0c0b0a';g.fillRect(i*w+5,98,w-10,4)}bt.needsUpdate=true}
 await breathe();
 // ---------- goal, nets, lights, particles ----------
 const net=new P.Net(S),net2=new P.Net(S,43,-1),banner=new P.Banner(S);banner.mesh.position.set(0,14.6,-9.2);
 const gb=P.bulbs(S,env.goalBulbs.flat(),.5),sb=P.bulbs(S,env.stringBulbs.flat(),2.6);
 const lampG=env.lamps.map(l=>{const g=P.glow(S);g.material.uniforms.at.value.set(...l.rimCentre).add(V(...l.dir).multiplyScalar(.6));return g}),
  cones=env.lamps.map(l=>{const a=V(...l.rimCentre),d=V(...l.dir);return P.shaft(S,a,a.clone().addScaledVector(d,19),l.rimRadius*.95,7.2)});
 const mc=V(...env.moon.centre),md=V(...env.moonDir),moonS=P.shaft(S,mc.clone().addScaledVector(md,3),mc.clone().addScaledVector(md,150),env.moon.radius*.86,env.moon.radius*1.15);
 const ballG=P.glow(S),catG=[P.glow(S),P.glow(S)];
 const fx={conf:P.confetti(S),drops:P.drops(S),drops2:P.drops(S,60),smoke:P.smoke(S),dust:P.dust(S),trail:P.trail(S)};
 let cr;{let geo=null;crg?.scene.traverse(o=>{if(o.isMesh&&o.name.startsWith('crowdFan'))geo=o.geometry});let t=tex.crowd_albedo;if(!t){t=new T.DataTexture(new Uint8Array([205,160,115,255]),1,1);t.needsUpdate=true}cr=crowd(S,env.seats,geo||plainFan(),t,{vs:geo?FANVS:PLAINVS},tex.crowd_mask)}
 await breathe();const cc=new T.Color();
 // ---------- light desk: every scene calls this once per frame ----------
 const C=env.colours,cLamp=lin(new T.Color(),C.lamp),cMoon=lin(new T.Color(),C.moon),cWake=lin(new T.Color(),C.wake),mx=Math.max;const nrm=c=>c.multiplyScalar(1/mx(c.r,c.g,c.b));nrm(cLamp);nrm(cMoon);nrm(cWake);
 U.uKeyPos.value=env.lamps.map(l=>V(...l.rimCentre));U.uMoonDir.value.copy(md).negate().setY(.45).normalize();
 function lights({lamp=1,moon=1,wake=0,wa=null,wb=null,string=wake,l0=1,l1=1,fill=.8}={}){const u=U;u.uLamp.value.copy(cLamp).multiplyScalar(lamp*(l0+l1)*.5);u.uMoon.value.copy(cMoon).multiplyScalar(moon);u.uWake.value.copy(wa||cWake).multiplyScalar(wake);u.uWake2.value.copy(wb||wa||cWake).multiplyScalar(wake);
  u.uKeyCol.value[0].copy(cLamp).lerp(cc.setRGB(1,.93,.84),.5).multiplyScalar(1.12*lamp*l0);u.uKeyCol.value[1].copy(cLamp).lerp(cc,.5).multiplyScalar(.86*lamp*l1);
  u.uFill.value.copy(cLamp).lerp(cc.setRGB(1,.95,.88),.6).multiplyScalar(fill*(.25+.75*lamp));const a=u.uLamp.value,b=u.uMoon.value,c=u.uWake.value,d=u.uWake2.value;for(let i=0;i<9;i++)u.uSH.value[i].set(SHg[0][i]*a.r+SHg[1][i]*b.r+SHg[2][i]*(c.r+d.r)*.5,SHg[0][i]*a.g+SHg[1][i]*b.g+SHg[2][i]*(c.g+d.g)*.5,SHg[0][i]*a.b+SHg[1][i]*b.b+SHg[2][i]*(c.b+d.b)*.5);
  [l0,l1].forEach((k,i)=>{const e=lamp*k;lampK[i].value.setRGB(1,.86,.62).multiplyScalar(.03+4.5*e);const g=lampG[i].material.uniforms;g.c.value.copy(cLamp).multiplyScalar(.5*e);g.s.value=9;g.st.value=.35;cones[i].material.uniforms.c.value.copy(cLamp).multiplyScalar(.07*e);cones[i].visible=lampG[i].visible=e>.01});
  moonS.material.uniforms.c.value.copy(cMoon).multiplyScalar(.055*moon);moonU.value=.55+.45*moon;sb.k.value=string}
 // fairy lights along the rafters: k 0..1 how many are on, by distance from the pitch
 const order=env.stringBulbs.map((p,i)=>[Math.hypot(p[0],p[2]-8),i]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
 function strings(k,a,b,t){const n=order.length;for(let j=0;j<n;j++){const i=order[j],on=clamp((k*n*1.05-j)/6);cc.copy(i%2?a:b);const w=.8+.2*Math.sin(t*2.2+i*1.9);sb.set(i,cc.r*1.1+.05,cc.g*1.1+.04,cc.b*1.1+.02,on*w)}sb.touch()}
 function goalBulbs(n,t,party,a,b,dead=.05){for(let i=0;i<30;i++){const on=party?((i+Math.floor(t*12))%4<2):i<n;cc.copy(party?(i%2?a:b):cWake);const f=on?.85+.15*Math.sin(t*9+i*1.7):dead;gb.set(i,cc.r*f+.02,cc.g*f+.02,cc.b*f+.02,1)}gb.touch()}
 mark('room');
 tex.digits=digits();return Object.assign(late,{more,fetchLater,sharpen,G,S,nearFirst,env,catj,cg,net,net2,banner,board,lights,strings,goalBulbs,ballG,catG,fx,crowd:cr,tvU,cWake,cLamp,cMoon,parts})}
