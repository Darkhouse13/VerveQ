// Plays the sound files in time with the scenes. Off until asked for; nothing is downloaded before that.
let ac=null,out=null,on=false,meta=null,buf={},live=[],beds={};
async function load(){if(meta)return;meta=await(await fetch('/attic/v1/sfx/sfx.json')).json();meta=meta.sounds||meta;const names=Object.keys(meta);
 await Promise.all(names.map(async n=>{try{buf[n]=await ac.decodeAudioData(await(await fetch('/attic/v1/sfx/'+meta[n].file)).arrayBuffer())}catch(e){console.warn('sound',n,e.message)}}))}
export async function sound(v){on=v;if(!v){out?.gain.setTargetAtTime(0,ac.currentTime,.05);return}
 if(!ac){ac=new(window.AudioContext||window.webkitAudioContext)();const c=ac.createDynamicsCompressor();c.threshold.value=-14;c.ratio.value=5;out=ac.createGain();out.connect(c).connect(ac.destination)}
 ac.resume();out.gain.setTargetAtTime(1,ac.currentTime,.05);await load();if(want)bed(...want)}
function start(n,at,gain=1,rate=1){const b=buf[n],m=meta?.[n];if(!on||!b)return null;const s=ac.createBufferSource(),g=ac.createGain();s.buffer=b;s.playbackRate.value=rate;g.gain.value=(m.gain??1)*gain;s.connect(g).connect(out);const hit=(m.hit||0)/rate,t=ac.currentTime+Math.max(0,at-hit);s.start(t,Math.max(0,hit-at)*rate);const h={s,g,t};live.push(h);s.onended=()=>{live=live.filter(x=>x!==h)};return h}
export const play=(n,g,r)=>start(n,0,g,r);
// cues: [seconds, name, gain, rate]
export function cues(list,from=0){hush();for(const[t,n,g,r]of list)if(t>=from-.02)start(n,t-from,g,r)}
export function hush(){for(const h of live){try{h.g.gain.setTargetAtTime(0,ac.currentTime,.06);h.s.stop(ac.currentTime+.3)}catch{}}live=[]}
let want=null;
export function bed(list){want=[list];if(!on||!meta)return;for(const n in beds)if(!list[n]){beds[n].g.gain.setTargetAtTime(0,ac.currentTime,.5);const b=beds[n];setTimeout(()=>{try{b.s.stop()}catch{}},2500);delete beds[n]}
 for(const n in list){const v=(meta[n]?.gain??1)*list[n];if(beds[n])beds[n].g.gain.setTargetAtTime(v,ac.currentTime,.4);else if(buf[n]){const s=ac.createBufferSource(),g=ac.createGain();s.buffer=buf[n];s.loop=true;s.loopStart=meta[n].loopStart||0;s.loopEnd=meta[n].loopEnd||0;g.gain.value=0;g.gain.setTargetAtTime(v,ac.currentTime,.6);s.connect(g).connect(out);s.start(0,meta[n].loopStart||0);beds[n]={s,g}}}}
