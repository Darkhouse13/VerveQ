// The other games. Each one is a place in the attic with its own props. A game is told what happened (deal, pick, reveal)
// and draws itself from how long ago that was, so any moment can be replayed, tested or skipped, like the goals.
import {T,V,U,clamp,mix,seg,ss,easeOut,easeIn,back,bump,rng} from './gpu.js';
import {lin} from './parts.js';
import {live,slab,mesh,canvasTex,Flaps,rattle} from './kit.js';
import {REG} from './actors.js';
import {makeMore} from './games2.js';
const RIGHT=[.0,.27,.055],WRONG=[.50,.018,.016],LIME=[.50,.95,.02],CREAM=[.95,.86,.70];

export function makeGames(X){
 const{S,st,cat,men,lit,strung,dress,blink,oA,oB,aim,cheer}=X,props=[];
 const own=(geo,m,sh)=>{const x=mesh(S,geo,m,sh);x.visible=false;props.push(x);return x};
 let ev={},g={},T0=0;const since=(n,t)=>ev[n]==null?-1:X.calm()&&t>=ev[n]?99:t-ev[n];
 // the wood every loose piece of furniture is made of
 let built={};const once=(n,f)=>built[n]||(built[n]=f());

 // ---------- Who's Older: two unpainted toys on a shelf in front of the alarm clock ----------
 const CK={x:9.2,y:7.409+2.30,z:-13.4,r:-.22},SH={x:9.25,y:6.62,z:-7.7},SIDE=1.16,TK=1.22;
 const older=()=>once('older',()=>{const shelf=own(slab(7.4,.42,2.7,.1),live({c:'#6b4022',rough:.8,gloss:.12,grain:1,ao:.4}),true);shelf.position.set(SH.x,SH.y-.21,SH.z);
  const f=new T.Object3D();f.position.set(CK.x,CK.y,CK.z);f.rotation.y=CK.r;f.updateMatrixWorld(true);
  const face=own(new T.CircleGeometry(1.62,48),live({tex:canvasTex(512,512,c=>{c.translate(256,256);const G=c.createRadialGradient(0,0,20,0,0,256);G.addColorStop(0,'#fbf0d6');G.addColorStop(1,'#d9c294');c.fillStyle=G;c.fillRect(-256,-256,512,512);c.fillStyle=c.strokeStyle='#1d1a17';for(let i=0;i<60;i++){c.save();c.rotate(i*Math.PI/30);c.fillRect(-(i%5?1.5:4),-238,i%5?3:8,i%5?12:24);c.restore()}c.font='54px "Bowlby One"';c.textAlign='center';c.textBaseline='middle';for(let i=1;i<13;i++){const a=i*Math.PI/6;c.fillText(i,Math.sin(a)*182,-Math.cos(a)*182+4)}}),rough:.6,gloss:.15,c:'#a8977a'}));
  const hand=(l,w,z)=>{const h=own((()=>{const s=new T.Shape();s.moveTo(-w,-.22);s.lineTo(w,-.22);s.lineTo(w*.8,l*.8);s.lineTo(0,l);s.lineTo(-w*.8,l*.8);const q=new T.ExtrudeGeometry(s,{depth:.035,bevelEnabled:false});q.translate(0,0,z);return q})(),live({c:'#17120f',rough:.3,gloss:1.2}));return h},hr=hand(.86,.075,.72),mn=hand(1.30,.055,.77),pin=own(new T.SphereGeometry(.13,16,10),live({c:'#c39a4a',rough:.25,gloss:1.4}));
  for(const o of[face,hr,mn,pin]){o.position.copy(f.position);o.rotation.y=CK.r}face.position.add(V(0,0,.695).applyEuler(face.rotation));pin.position.add(V(0,0,.80).applyEuler(face.rotation));
  return{shelf,face,hr,mn,pin}});
 const WOOD='#c58f56',PINK={p:'plain',a:'#ff3dc5',b:'#fff7f0',s:'#fff7f0',k:'#ff3dc5'},BLUE={p:'plain',a:'#0084ff',b:'#fff7f0',s:'#fff7f0',k:'#0084ff'};
 // plain wood, no hair: nobody we do not know the look of is given one
 const wooden=(f,kit,no)=>{f.setHair([]);f.paint(kit,{skin:0,hair:0,no});const p=f.u.pal.value,s=(n,h)=>lin(p[REG.indexOf(n)],h);s('skin',WOOD);s('lips','#8a5630');s('hair','#e9e6df');f.wood=1;f.aged=false};
 const age=(f,on)=>{if(f.aged===on)return;f.aged=on;f.setHair(on?['hair_sweep','hair_beard']:[])};
 function toy(f,j,t,o){const s=j?1:-1,x=SH.x+s*SIDE,d=t-j*.09,y0=d<0?9:d<.32?9*(1-(d/.32)**2):0,w=d>.32?Math.exp(-(d-.32)*5)*Math.sin((d-.32)*22)*.14:0;let y=SH.y+y0+(o.up||0);
  f.show(true);if(f.base){f.stand(x,SH.z+.25,y-0);f.base.rotation.z=w}
  f.full();f.pose(o.list||[{c:'keeper_idle',t:-20,loop:1,o:j*.8,x,y:y+.0,z:SH.z+.25,r:-s*.22,f:0}],o.t??t);f.root.rotation.z=w+(o.lean||0);f.root.scale.setScalar(TK*(o.k||1));if(f.base)f.base.scale.setScalar(TK);f.root.updateMatrixWorld(true);return x}
 const draw={
  older(t){const P=older();for(const k in P)P[k].visible=true;const D=since('deal',t),K=since('pick',t),R=since('reveal',t),win=g.older==='b'?1:0,ok=g.correct,on=ss(seg(R,.25,.7)),pj=g.side==='b'?1:g.side==='a'?0:-1;
   lit({lamp:mix(.92,.62,R>=0?on:0),moon:.55,wake:.3,wa:oB,fill:mix(.95,.62,R>=0?on:0),string:.9});strung(.9,oA,oB,t);X.crowdIdle(t);
   // the hands tick on; when you answer they fly back through the years
   const turn=R<0?0:-easeOut(clamp(R/1.15))*Math.PI*2*3,base=t*.02+(g.i||0)*.9;P.mn.rotation.z=-(base*12+.9)-turn;P.hr.rotation.z=-(base+5.2)-turn/4;
   const pair=Math.max(0,g.i)%2;if(g.i>=0)[0,1].forEach(j=>{const f=men[pair*2+j],o={},isOld=j===win,s=j?1:-1,x=SH.x+s*SIDE,z=SH.z+.25;if(R<0||D>=0&&false)age(f,false);
     if(K>=0&&R<0&&pj===j){o.up=.0;o.k=1+.05*Math.min(1,K*8)}
     if(R>=0){if(R>.34)age(f,isOld);o.k=isOld?mix(1,1.10,back(seg(R,.3,.75))):mix(1,.70,back(seg(R,.3,.75)));
      const happy=pj===j&&ok,sad=pj===j&&!ok;if(happy||sad)o.list=[{c:'keeper_idle',t:-20,loop:1,o:j*.8,x,y:SH.y,z,r:-s*.22,f:0},{c:happy?'celebrate_small':'slump',t:.38,s:happy?1.05:1.5,x,y:SH.y,z,r:-s*.12,f:.14}],o.t=R;}
     const q=X.calm()?9:D;toy(f,j,q,o);
     f.morph(R<0?{blink:clamp(blink(t+j*2.1)),wide:pj===j?.6:.2,worried:pj===j?.5:.2}:pj===j?(ok?{grin:1,shout:.4+.3*Math.sin(t*8)}:{worried:1}):{grin:isOld?.7:0,wide:isOld?0:.6});
     // the last pair goes back up out of sight
     const old=men[(1-pair)*2+j];if(D>=0&&D<.3&&g.i>0){old.show(true);old.full();const up=95*D*D;old.pose([{c:'keeper_idle',t:-20,loop:1,o:j*.8,x,y:SH.y+up,z,r:-s*.22,f:0}],t);if(old.base)old.stand(x,z,SH.y+up)}});
   if(R>=0){const x=SH.x+(win?1:-1)*SIDE;aim([x+(win?-1:1)*1.5,SH.y+9,SH.z+7],[x,SH.y+1.3,SH.z],.978,.75*on)}
   if(cat&&R>=0&&!ok)X.catAt(cat,CK.x-.1,-2.9,-25,ss(seg(R,.15,.8))*.9,t);else X.catAway(cat,t,.0);
   return X.wide()?{p:[SH.x-.1,9.2,1.6],l:[SH.x,8.7,-13],f:44,foc:9.3,ap:.10}:{p:[SH.x,9.5,1.55],l:[SH.x,9.0,-13],f:51,foc:9.4,ap:.10}},

  // ---------- Missing Letters: a split-flap board hangs under the cat's paws ----------
  letters(t){const P=letters(),F=P.flaps;P.case.visible=P.back.visible=F.root.visible=true;F.root.position.set(0,0,LB.z);F.root.scale.setScalar(1);const D=since('deal',t),R=since('reveal',t),N=since('nudge',t);
   const rows=g.rows||[],n=Math.max(7,...rows.map(r=>r.length)),pw=Math.min(1.16,LB.w/n),ph=Math.min(pw*1.30,LB.h/Math.max(rows.length,1)),cw=pw*.90,chh=ph*.92;let slots=0,good=0;
   F.begin();const old=g.old;
   rows.forEach((row,ri)=>{const y=LB.y+((rows.length-1)/2-ri)*ph,x0=-(row.length-1)/2*pw;row.forEach((c,ci)=>{const x=x0+ci*pw,del=D-(ci*.035+ri*.08),seed=ci+ri*9+(g.i||0)*5;
     if(c.slot==null){if(c.thin){F.put(x,y,cw*.62,chh,' ',c.ch,1,{paper:[.014,.012,.011]});return}const[a,b,k]=rattle(del,' ',c.ch,5,seed);F.put(x,y,cw,chh,a,b,k);return}
     const s=c.slot,ty=g.typed?.[s]||null,was=g.was?.[s]||' ',at=g.at?.[s],q=at==null||X.calm()?1:seg(t,at,at+.13),cur=s===g.cursor;slots++;
     if(R>=0&&!g.kept){const r=X.calm()?9:R-s*(g.step||.07),right=g.guess?.[s]===c.ch;if(right)good++;const[a,b,k]=rattle(r,ty||' ',c.ch,right?1:4,seed);const m=r>(right?.08:.3)?1:0;F.put(x,y,cw,chh,a,b,k,{paper:m?(right?RIGHT:WRONG):[.05,.045,.04],dark:m,rim:CREAM,rimK:m?0:.5,push:.10*bump(r,.05,.2,.3,.6)});return}
     const e=ss(seg(del,.1,.35)),pulse=.75+.25*Math.sin(t*5.5),bad=N>=0&&N<.9&&!ty;F.put(x,y,cw,chh,was,ty||' ',q*q,{paper:cur?[.045,.085,.0]:[.036,.030,.024],rim:bad?WRONG:cur?LIME:CREAM,rimK:e*(bad?1:cur?pulse:ty?.75:.40),push:cur?.05:0})})});F.end();
   const ok=g.correct,on=R<0?0:ss(seg(R,.1,.5));lit({lamp:R>=0&&!ok?mix(.95,.6,on):.95,moon:1.2,wake:R>=0&&ok?mix(.35,1.1,on):.35,wa:oB,fill:.9,string:1});strung(1,oA,oB,t);
   if(R>=0&&ok)cheer(.8,.9*on*(1-seg(R,1.3,1.9)*.6),R*2.2,[0,0,-9]);else X.crowdIdle(t);
   // he reads along: his head goes to the letter you are on
   if(cat){let gx=0;rows.forEach(r=>r.forEach((c,ci)=>{if(c.slot===g.cursor)gx=(ci-(r.length-1)/2)/n*2}));X.gaze(R>=0?0:gx,.55);if(R>=0&&!ok&&!X.calm())X.catSmug(cat,t,R);else cat.greet(t+X.phase(),1,X.gz()[0],X.gz()[1],1)}
   return X.wide()?{p:[0,10.0,5.6],l:[0,9.6,-13],f:46,foc:17.4,ap:.10}:{p:[0,9.9,8.2],l:[0,9.9,-13],f:51,foc:20.1,ap:.08}}};
 const LB={x:0,y:9.42,z:-11.35,w:8.9,h:3.35};
 const letters=()=>once('letters',()=>{const c=own(slab(9.8,4.05,.7,.16),live({c:'#5b3319',rough:.45,gloss:.8,grain:1}),true);c.position.set(0,LB.y,LB.z-.42);const b=own(new T.PlaneGeometry(9.3,3.58),live({c:'#0e0d0c',rough:.9,gloss:.2}));b.position.set(0,LB.y,LB.z-.02);const f=new Flaps(S);f.root.position.z=LB.z;f.root.visible=false;props.push(f.root);return{case:c,back:b,flaps:f}});
 // names on rows: one word a row, a long double name breaks at its hyphen, short words share a row when there are many
 function layout(tiles,blanks){const slot=new Map(blanks.map((b,i)=>[b,i])),W=[[]];tiles.forEach((c,i)=>{if(c===' ')W.push([]);else W[W.length-1].push({ch:c,slot:slot.has(i)?slot.get(i):null,thin:c!==null&&!/\p{L}/u.test(c)})});
  let r=W.flatMap(w=>{const h=w.findIndex(c=>c.ch==='-');return w.length<=10||h<0?[w]:[w.slice(0,h+1),w.slice(h+1)]});
  while(r.length>3){let b=-1,m=99;for(let i=0;i<r.length-1;i++){const l=r[i].length+r[i+1].length;if(l<m){m=l;b=i}}if(m>11)break;r.splice(b,2,[...r[b],{ch:' ',thin:true,slot:null},...r[b+1]])}return r}

 const more=makeMore(X,{own,once,wooden,since,older,letters,CK,LB,layout,g:()=>g});Object.assign(draw,more.draw);
 return{three:more.three,draw,props,wooden,
  // builds every prop and lists a moment of each game, so nothing is made or compiled while someone plays
  // only: just the moments of that game; what it needs is built as they are drawn
  prepare(only){if(!only){older();letters()}const l=[['older',[['deal',{i:0}]],2],['older',[['deal',{i:0}],['reveal',{older:'b',side:'a',correct:false}]],1],['letters',[['deal',{i:0,tiles:['A',null,'B'],blanks:[1]}]],2],...more.prepare(only)];return only?l.filter(m=>m[0]===only):l},
  // what each game understands. Times are the scene's own.
  open(n,a={}){ev={};g={i:-1,...a}},
  tell(n,what,a,t){
   if(what==='deal'){ev={deal:t,was:ev.deal};g={...g,correct:undefined,...a,i:a.i??((g.i??-1)+1)};if(n==='older'||n==='letters')g={...a,i:g.i};more.tell[n]?.(what,a,g,t);if(n==='older'){const p=(g.i%2)*2;wooden(men[p],BLUE,g.i%9+2);wooden(men[p+1],PINK,g.i%8+3)}
    if(n==='letters'){letters();g.rows=layout(a.tiles,a.blanks);g.typed=a.blanks.map(()=>null);g.was=a.blanks.map(()=>null);g.at=[];g.cursor=0;for(const r of g.rows)for(const c of r)if(c.ch)P0(c.ch)}}
   else if(what==='type'){a.typed.forEach((c,i)=>{if(c!==g.typed[i]){g.was[i]=g.typed[i];g.at[i]=t}});g.typed=[...a.typed];g.cursor=a.cursor}
   else{more.tell[n]?.(what,a,g,t);if(what==='reveal'&&n==='letters'&&a.name){const L=[...a.name];g.rows.forEach(r=>r.forEach(c=>{if(c.slot!=null)c.ch=L[a.blanks[c.slot]]}))}if(what==='next')ev={deal:ev.deal};ev[what]=t;Object.assign(g,a)}},
  // things on screen the page puts a button or a label on: [id, centre, half width, half height]
  marks(n){if(n==='older')return[['a',[SH.x-SIDE,SH.y+1.45,SH.z+.3],1.1,1.6],['b',[SH.x+SIDE,SH.y+1.45,SH.z+.3],1.1,1.6],['footA',[SH.x-SIDE,SH.y-.42,SH.z+1.35],0,0],['footB',[SH.x+SIDE,SH.y-.42,SH.z+1.35],0,0],['toys',[SH.x,SH.y+1.33,SH.z+.3],2.35,1.63],['bell',[CK.x,CK.y+.2,CK.z],1.9,2.6]];if(more.marks[n])return more.marks[n]();
   if(n==='letters'){const o=[],rows=g.rows||[],m=Math.max(7,...rows.map(r=>r.length)),pw=Math.min(1.16,LB.w/m),ph=Math.min(pw*1.30,LB.h/Math.max(rows.length,1));rows.forEach((r,ri)=>r.forEach((c,ci)=>{if(c.slot!=null)o.push(['s'+c.slot,[(ci-(r.length-1)/2)*pw,LB.y+((rows.length-1)/2-ri)*ph,LB.z],pw/2,ph/2])}));o.push(['board',[0,LB.y,LB.z],5,2.12],['cat',[0,LB.y+4.9,LB.z],3,2.9]);return o}return[]},
  cues(n,what){if(n==='older')return{deal:[[.30,'step_1',.8],[.40,'step_2',.8]],pick:[[0,'ui_tap']],reveal:[[0,'whoosh_slow',.6],[.45,g.correct?'crowd_small':'cat_meow_low',.8],[.4,'step_3']]}[what]||[];
   if(n==='letters')return{deal:[...Array(8)].map((_,i)=>[i*.07,'tick',.7,1+i%3*.12]),type:[[0,'tick',1]],nudge:[[0,'ui_wrong',.7]],reveal:[...(g.typed||[]).map((_,i)=>[.05+i*.07,'tick',1]),[.35,g.correct?'crowd_mid':'cat_purr',.9]]}[what]||[];const c=more.cues[n]?.(g);return c?.[what]||[]}};
 function P0(c){built.letters?.flaps.glyph(c)}
}
