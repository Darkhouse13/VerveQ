// The wooden fans, a handful of draw calls. Jumping, waves, scarves and colours all happen in the vertex shader.
import {T,V,U,mat,COMMON,rng} from './gpu.js';
export const FANVS=`attribute vec4 _anim;void fan(out vec3 p,out vec3 n,out vec2 u,out float part,out float mask,out vec3 piv,vec4 k){p=position;n=normal;float c=floor(k.x*7.99);u=uv+vec2(mod(c,4.)*.25,floor(c*.25)*.5);part=_anim.w>1.5?_anim.w-1.:0.;mask=-1.;piv=_anim.xyz;}`;
export function crowd(scene,seats,geo,tex,meta,mask=null){const n=seats.length,r=rng(77),A=new Float32Array(n*4),L=new Float32Array(n*4),K=new Float32Array(n*4);
 // shuffled, so drawing fewer fans on slow phones thins the stand evenly
 const o=seats.map((_,i)=>i);for(let i=n-1;i>0;i--){const j=r()*(i+1)|0;[o[i],o[j]]=[o[j],o[i]]}
 o.forEach((k,i)=>{const s=seats[k];A.set([s.x,s.y,s.z,s.yaw],i*4);L.set([...s.l,r()],i*4);K.set([r(),r(),r(),.9+r()*.22],i*4)});
 // one draw per block of seats, so a stand that is out of the picture costs nothing
 const B=new Map();for(let i=0;i<n;i++){const k=Math.round(A[i*4]/7)+','+Math.round(A[i*4+2]/9);let l=B.get(k);if(!l)B.set(k,l=[]);l.push(i)}
 const geos=[...B.values()].map(l=>{const g=new T.InstancedBufferGeometry();g.index=geo.index;for(const k in geo.attributes)g.setAttribute(k,geo.attributes[k]);const pick=X=>new T.InstancedBufferAttribute(new Float32Array(l.flatMap(i=>[...X.subarray(i*4,i*4+4)])),4);g.setAttribute('iA',pick(A));g.setAttribute('iL',pick(L));g.setAttribute('iK',pick(K));g.instanceCount=l.length;
  const b=new T.Box3(),q=V();for(const i of l)b.expandByPoint(q.set(A[i*4],A[i*4+1]+.9,A[i*4+2]));g.boundingSphere=b.getBoundingSphere(new T.Sphere());g.boundingSphere.radius+=2.4;return[g,l.length]});
 const u={map:{value:tex},mk:{value:mask},hype:{value:0},share:{value:0},wave:{value:0},from:{value:V()},A:{value:new T.Color()},B:{value:new T.Color()},turn:{value:new T.Vector4(0,0,0,0)}};
 const M=mat({uniforms:u,vertexShader:COMMON+meta.vs+`
  attribute vec4 iA,iL,iK;uniform float hype,share,wave;uniform vec3 from,A,B;uniform vec4 turn;varying vec2 vU;varying vec3 vP,vN,vT,vL;varying float vZ,vM;
  mat2 r2(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
  void main(){vec3 p,nn;vec2 uu;float part,mask;vec3 piv;fan(p,nn,uu,part,mask,piv,iK);
   float d=distance(iA.xyz,from)*.06;float on=smoothstep(d,d+.25,wave)*step(iK.x,share);float h=hype*on;float ph=uTime*(5.6+iK.y*1.5)+iK.z*6.28;
   if(part>.5){float s=part<1.5?1.:-1.;float up=h*(2.35+.35*sin(ph*1.3+s));p-=piv;p.xy=r2(s*up)*p.xy;nn.xy=r2(s*up)*nn.xy;p+=piv;}
   float lean=sin(uTime*(.7+iK.y)+iK.z*6.28)*.035*(1.-on)+sin(ph*.5)*.16*h;p.xy=r2(lean)*p.xy;p*=iK.w;
   float yw=iA.w+(iK.y-.5)*.3;if(turn.w>0.){vec2 q=turn.xz-iA.xz;yw=mix(yw,atan(q.x,q.y),turn.w);}
   p.xz=r2(-yw)*p.xz;nn.xz=r2(-yw)*nn.xz;p.y+=abs(sin(ph*.5))*.62*h*h+.02;vP=p+iA.xyz;vN=nn;vU=uu;vM=mask;
   vec3 dull=mix(mix(vec3(.075,.07,.085),vec3(.12,.085,.06),step(.33,iK.y)),vec3(.06,.085,.075),step(.7,iK.y));vT=mix(dull,iK.z<.62?A:B,on);
   vec3 q3=iL.xyz;q3.r=q3.r/(1.+q3.r*.55);vL=q3.r*uLamp*.8+iL.g*uMoon+iL.b*mix(uWake,uWake2,step(.5,iK.x));vec4 v=viewMatrix*vec4(vP,1.);vZ=-v.z;gl_Position=projectionMatrix*v;}`,
  fragmentShader:COMMON+`uniform sampler2D map,mk;varying vec2 vU;varying vec3 vP,vN,vT,vL;varying float vZ,vM;void main(){vec3 n=normalize(vN),v=normalize(cameraPosition-vP);vec3 c=toLin(texture2D(map,vU).rgb);float m=vM<0.?texture2D(mk,vU).r:vM;c=mix(c,vT*(.55+c.r*1.1),m);
   vec3 k=normalize(vec3(-sign(vP.x+.01)*.25,.62,.74));float d=.38+1.05*max(dot(n,k),0.);vec3 h=normalize(k+v);float s=pow(max(dot(n,h),0.),36.);float rim=pow(1.-max(dot(n,v),0.),3.);
   gl_FragColor=vec4(film(c*vL*d+vL*s*.16+uMoon*rim*.10+c*extra(vP,n)*1.2),coc(vZ));}`});
 for(const[g]of geos)scene.add(new T.Mesh(g,M));return{u,n,count(k){for(const[g,c]of geos)g.instanceCount=Math.round(c*k)}}}
// stand-in shape until the modelled fan is loaded
export function plainFan(){const g=new T.CapsuleGeometry(.24,.42,3,8).toNonIndexed();g.translate(0,.45,0);const h=new T.SphereGeometry(.22,8,6).toNonIndexed();h.translate(0,1.05,0);const P=[],N=[],C=[],W=[];for(const[x,part,m]of[[g,0,1],[h,0,0]]){P.push(...x.attributes.position.array);N.push(...x.attributes.normal.array);for(let i=0;i<x.attributes.position.count;i++)C.push(part,m)}
 const o=new T.BufferGeometry();o.setAttribute('position',new T.BufferAttribute(new Float32Array(P),3));o.setAttribute('normal',new T.BufferAttribute(new Float32Array(N),3));o.setAttribute('uv',new T.BufferAttribute(new Float32Array(P.length/3*2),2));o.setAttribute('pm',new T.BufferAttribute(new Float32Array(C),2));return o}
export const PLAINVS=`attribute vec2 pm;void fan(out vec3 p,out vec3 n,out vec2 u,out float part,out float mask,out vec3 piv,vec4 k){p=position;n=normal;u=uv;part=pm.x;mask=pm.y;piv=vec3(0.);}`;
