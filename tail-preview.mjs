// Opt-in, single-shot distal-tail authored gesture. No real-time cloth simulation.
import {attachMoonFeatherBreathe} from './moonfeather-breathe-runtime-v2.mjs?v=581dd60';
const SOURCE='a5894ced87eb3bd5e97c3308db983d5b480007ec7217191feedf1989c172bc81',
 MODEL='34a904b1ce84b14123dd89fe194a741f560b99c1c2f5c91df3e52dafdc3a91e9',
 DATA='4dcfc021804c8232d66566274df3aa3f71ae5905b15b0f41fef62eea555fa06b',TRACK='Tail.02';
const unit=q=>Array.isArray(q)&&q.length===4&&q.every(Number.isFinite)&&Math.abs(Math.hypot(...q)-1)<1e-5;
const demand=(condition,msg)=>{if(!condition)throw Error(msg)};
export function validateTailData(data){
 demand(data?.source===SOURCE&&data.staticSha===MODEL&&data.fps===48,'Tail source mismatch');
 const a=data.actions?.TailSway;demand(a&&Object.keys(data.actions).length===1&&Object.keys(a.tracks||{}).join(',')===TRACK,'wrong Tail tracks');
 const q=a.tracks[TRACK];demand(q.length===145&&q.every(unit)&&a.pelvis?.length===145&&a.pelvis.every(p=>Array.isArray(p)&&p.length===3&&p.every(x=>x===0)),'invalid Tail samples');
 demand(q[0].join(',')==='0,0,0,1'&&q.at(-1).join(',')==='0,0,0,1','not neutral endpoints');
 return q;
}
export function createTailGesture(T,bone,tracks,apply){
 demand(bone?.name===TRACK&&tracks.length===145,'tail skeleton mismatch');
 const rest=bone.quaternion.clone(),q1=new T.Quaternion(),q2=new T.Quaternion();
 const duration=3;
 function sample(t){
  if(t<=0||t>=duration){bone.quaternion.copy(rest);apply();return;}
  // Monotonic cosine easing avoids start/end velocity discontinuity without
  // changing the evaluated authored pose path.
  const f=(.5-.5*Math.cos(Math.PI*t/duration))*(tracks.length-1);
  const i=Math.min(tracks.length-2,Math.floor(f));
  bone.quaternion.copy(rest).multiply(q1.fromArray(tracks[i]).normalize().slerp(q2.fromArray(tracks[i+1]).normalize(),f-i)).normalize();apply();
 }
 let elapsed=0,state='ready';
 return {start(){if(state==='playing')return false;if(state==='ready'){elapsed=0;sample(0);}state='playing';return true},
  pause(){if(state==='playing')state='held'},
  advance(dt){if(state!=='playing'||!Number.isFinite(dt)||dt<=0)return false;elapsed=Math.min(duration,elapsed+Math.min(.25,dt));sample(elapsed);if(elapsed===duration)state='ready';return true},
  reset(){elapsed=0;state='ready';sample(0)},sample,
  get elapsed(){return elapsed},get state(){return state},get duration(){return duration}};
}
export async function startTailPreview({THREE,loaded,renderer,software,stage,
 active=()=>true,doc=document,motion=matchMedia('(prefers-reduced-motion: reduce)'),fetcher=fetch,onStateChange=()=>{}}){
 let skin=null,gesture=null,disposed=false,last=null,renderCost=0;
 const available=()=>!doc.hidden&&!motion.matches&&active();
 const sync=()=>{if(disposed)return;if(!available()){if(gesture&&gesture.state!=='ready')gesture.reset();last=null;}stage.dataset.avatarTail=gesture?.state||'static-fallback';onStateChange()};
 const fail=()=>{if(disposed)return;disposed=true;doc.removeEventListener?.('visibilitychange',sync);motion.removeEventListener?.('change',sync);skin?.dispose();stage.dataset.avatarTail='static-fallback';if(software)renderer.force=true;onStateChange()};
 try{
  demand(loaded.hash===MODEL,'wrong original model');
  const response=await fetcher('./tail-tip-data.json?v=4dcfc02');demand(response.ok,'missing Tail data');const bytes=await response.arrayBuffer();
  const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
  demand(hash===DATA,'Tail data hash mismatch');const tracks=validateTailData(JSON.parse(new TextDecoder().decode(bytes)));
  skin=await attachMoonFeatherBreathe(THREE,loaded,{url:'./moonfeather-breathe-data.json?v=581dd60',fetcher,startPaused:true});
  gesture=createTailGesture(THREE,skin.bones.get(TRACK),tracks,()=>{loaded.model.updateMatrixWorld(true);if(software)renderer.force=true;});
 }catch{fail();return null;}
 doc.addEventListener?.('visibilitychange',sync);motion.addEventListener?.('change',sync);
 stage.dataset.avatarTail='ready';
 function start(){if(disposed)return '静态站姿';if(motion.matches)return '已减少动态效果';if(!available())return '暂时休息';if(gesture.state==='playing')return '正在轻轻摆尾';const held=gesture.state==='held';try{gesture.start();last=null;sync();return held?'继续摆尾':'轻轻摆尾'}catch{fail();return '静态站姿'}}
 function advance(dt){if(disposed)return false;if(!available()){sync();return false;}try{const changed=gesture.advance(dt);if(gesture.state==='ready'&&changed)sync();return changed}catch{fail();return false}}
 function tick(t){if(disposed)return false;if(!available()){if(gesture.state==='playing')sync();return false;}if(gesture.state!=='playing'||!Number.isFinite(t))return false;if(last===null){last=t;return false;}const elapsed=t-last,period=software?Math.max(160,renderCost*2):16;if(elapsed<period)return false;last=t;return advance(elapsed/1000)}
 return {start,tick,advance,sync,reset(){if(disposed)return;try{gesture.reset();last=null;sync();}catch{fail()}},afterRender(ms){if(Number.isFinite(ms)&&ms>=0)renderCost=renderCost?renderCost*.65+ms*.35:ms;},get enabled(){return !disposed&&gesture.state==='playing'&&available()},get state(){return gesture?.state},get elapsed(){return gesture?.elapsed},get disposed(){return disposed},dispose:fail};
}
