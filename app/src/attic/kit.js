// Props the games are played with. Everything here is lit like the rest of the attic and posed as a function of time.
import {T,V,U,mat,COMMON,SHADOW,clamp,mix,seg,ss,rng} from './gpu.js';
import {LIVE} from './actors.js';
import {lin} from './parts.js';
const VS=`varying vec3 vP,vN;varying vec2 vU;varying float vZ;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=normalize(mat3(modelMatrix)*normal);vec4 v=viewMatrix*w;vZ=-v.z;gl_Position=projectionMatrix*v;}`;
// paint, wood or a printed face. o: {c, tex, rough, gloss, grain}
export function live(o={}){const u={c:{value:lin(new T.Color(),o.c||'#ffffff')},tx:{value:o.tex||null},gl:{value:0}};
 return mat({uniforms:u,side:o.side??T.FrontSide,vertexShader:VS,fragmentShader:COMMON+SHADOW+LIVE+`uniform vec3 c;uniform sampler2D tx;uniform float gl;varying vec3 vP,vN;varying vec2 vU;varying float vZ;
 void main(){vec3 n=normalize(vN),v=normalize(cameraPosition-vP),a=c;if(!gl_FrontFacing)n=-n;${o.tex?'a*=toLin(texture2D(tx,vU).rgb);':''}${o.grain?`vec2 g=${o.grain===2?'vP.zy':'vP.xy'};a*=.62+.55*vn(vec2(g.x*1.3,g.y*22.))*vn(vec2(g.x*5.,g.y*60.)+7.)+.18*vn(g*3.);`:''}
 gl_FragColor=vec4(film(shadeLive(vP,n,v,a,${(o.rough??.5).toFixed(2)},${(o.ao??1).toFixed(2)},.15,${(o.gloss??.8).toFixed(2)})+a*gl),coc(vZ));}`})}
export const canvasTex=(w,h,draw,flip=true)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});draw(g,w,h);const t=new T.CanvasTexture(c);t.flipY=flip;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=4;t.redraw=f=>{f(g,w,h);t.needsUpdate=true};return t};
export const mesh=(S,geo,m,shadow)=>{const x=new T.Mesh(geo,m);x.frustumCulled=false;if(shadow)x.layers.enable(1);S.add(x);return x};
// a box with soft edges: the one shape cheap furniture needs
export function slab(w,h,d,b=.08){const s=new T.Shape(),x=w/2-b,y=h/2-b;s.moveTo(-x,-y-b);s.lineTo(x,-y-b);s.absarc(x,-y,b,-Math.PI/2,0);s.lineTo(x+b,y);s.absarc(x,y,b,0,Math.PI/2);s.lineTo(-x,y+b);s.absarc(-x,y,b,Math.PI/2,Math.PI);s.lineTo(-x-b,-y);s.absarc(-x,-y,b,Math.PI,Math.PI*1.5);
 const g=new T.ExtrudeGeometry(s,{depth:d-b,bevelEnabled:true,bevelThickness:b/2,bevelSize:b/2,bevelOffset:-b/2,bevelSegments:2,curveSegments:3});g.translate(0,0,-(d-b)/2);return g}

// ---------- split-flap letters ----------
// Every cell is one instance: a fixed top half (the new letter), a fixed bottom half (the old one until the flap has landed) and the flap that falls between them.
export class Flaps{
 constructor(S,max=48){this.max=max;this.G=8;this.ids=new Map();const cw=128,ch=160;
  this.tex=canvasTex(cw*8,ch*8,g=>{g.fillStyle='#000';g.fillRect(0,0,cw*8,ch*8)},false);this.cw=cw;this.ch=ch;for(const c of ` ABCDEFGHIJKLMNOPQRSTUVWXYZ-'.0123456789ÀÁÂÃÄÉËÍÓÔÖØÚÜĆČĘĚĞİŠŽ`)this.glyph(c);
  const g=new T.InstancedBufferGeometry(),P=[],A=[],I=[];const quad=(part,y0,y1)=>{const n=P.length/3;P.push(-.5,y0,0,.5,y0,0,.5,y1,0,-.5,y1,0);for(let i=0;i<4;i++)A.push(part);I.push(n,n+1,n+2,n,n+2,n+3)};
  quad(0,0,.5);quad(1,-.5,0);quad(2,0,.5);quad(3,-.5,0);g.setIndex(I);g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('part',new T.Float32BufferAttribute(A,1));
  const at=(n,s)=>{const a=new T.InstancedBufferAttribute(new Float32Array(max*s),s);a.setUsage(T.DynamicDrawUsage);g.setAttribute(n,a);return a.array};
  this.at=at('at',4);this.ch0=at('ch',4);this.tint=at('tint',4);this.rim=at('rim',4);this.geo=g;g.instanceCount=0;
  // at: x,y,width,height · ch: old, new, fall 0..1, push (towards us) · tint: flap colour, 1 = dark letter · rim: edge colour, strength
  this.root=mesh(S,g,mat({side:T.DoubleSide,uniforms:{tx:{value:this.tex}},vertexShader:`attribute float part;attribute vec4 at,ch,tint,rim;varying vec3 vP,vN;varying vec2 vQ;varying float vZ,vPart;flat varying vec2 vC;varying vec4 vT,vR;varying vec2 vS;
   void main(){vec3 p=position;vQ=p.xy+.5;vPart=part;vT=tint;vR=rim;vS=at.zw;float z=.02+ch.w;vec3 n=vec3(0.,0.,1.);vC=vec2(part<.5||part>2.5?ch.y:(part<1.5&&ch.z>=1.?ch.y:ch.x),0.);
    if(part>1.5){float a=ch.z*3.14159;float y=abs(p.y);p.y=y*cos(a);z+=y*sin(a)*at.w+.014;n=vec3(0.,sin(a),cos(a));if(part>2.5)n=-n;if((part<2.5&&ch.z>=.5)||(part>2.5&&ch.z<.5)||ch.z<=0.||ch.z>=1.)p.x=0.;}
    p.xy=p.xy*at.zw+at.xy;p.z=z;vec4 w=modelMatrix*vec4(p,1.);vP=w.xyz;vN=mat3(modelMatrix)*n;vec4 v=viewMatrix*w;vZ=-v.z;gl_Position=projectionMatrix*v;}`,
   fragmentShader:COMMON+SHADOW+LIVE+`uniform sampler2D tx;varying vec3 vP,vN;varying vec2 vQ,vS;varying float vZ,vPart;flat varying vec2 vC;varying vec4 vT,vR;
   void main(){vec2 q=vQ,s=vS,p=abs(q-.5)*s;float r=.09*min(s.x,s.y);vec2 e=p-(s*.5-r);float d=length(max(e,0.))+min(max(e.x,e.y),0.)-r;if(d>0.)discard;
    float i=floor(vC.x+.5);vec2 c=vec2(mod(i,8.),floor(i/8.));float ink=texture2D(tx,(c+vec2(q.x,1.-q.y))/8.).r;
    vec3 paper=vT.rgb,a=mix(paper*(q.y>.5?1.12:.92),mix(vec3(.93,.79,.55),vec3(.006),vT.a),ink);
    float seam=smoothstep(.0,.012,abs(q.y-.5));a*=mix(.12,1.,seam);
    vec3 n=normalize(vN),v=normalize(cameraPosition-vP);vec3 col=shadeLive(vP,n,v,a,.45,1.,.25,.7)+a*.16;
    float w=.055*min(s.x,s.y),k=smoothstep(-w-.012,-w,d)*vR.a;col=mix(col,vR.rgb,k);gl_FragColor=vec4(film(col),coc(vZ));}`}));
  this.n=0}
 glyph(c){if(this.ids.has(c))return this.ids.get(c);if(this.ids.size>=64)return 0;const i=this.ids.size;this.ids.set(c,i);if(c!==' ')this.tex.redraw(g=>{g.save();g.fillStyle='#fff';g.textAlign='center';g.textBaseline='alphabetic';g.font='118px "Bowlby One"';const x=(i%8)*this.cw,y=(i>>3)*this.ch;g.beginPath();g.rect(x,y,this.cw,this.ch);g.clip();const w=g.measureText(c).width,k=Math.min(1,112/w)*.94;g.translate(x+this.cw/2,y+123);g.scale(k,1);g.fillText(c,0,0);g.restore()});return i}
 begin(){this.n=0}
 // one cell. from,to: letters; k: how far the flap has fallen
 put(x,y,w,h,from,to,k=1,{paper=[.028,.024,.021],dark=0,rim=null,rimK=0,push=0}={}){const i=this.n++;if(i>=this.max)return;const j=i*4;this.at.set([x,y,w,h],j);this.ch0.set([this.glyph(from),this.glyph(to),k,push],j);this.tint.set([...paper,dark],j);this.rim.set(rim?[...rim,rimK]:[0,0,0,0],j)}
 end(){this.geo.instanceCount=Math.min(this.n,this.max);for(const a of['at','ch','tint','rim'])this.geo.attributes[a].needsUpdate=true}
}
// a letter that rattles through a few others before it lands. t: seconds since it started, n: how many it passes
const AB='ABCDEFGHIJKLMNOPRSTUVWZ';
export function rattle(t,from,to,n=4,seed=0,step=.075){if(t<=0)return[from,from,1];const i=Math.floor(t/step);if(i>=n)return[to,to,1];const L=j=>j<0?from:j>=n-1?to:AB[(seed*7+j*11+3)%AB.length],k=t/step-i;return[L(i-1),L(i),k*k*(3-2*k)]}
