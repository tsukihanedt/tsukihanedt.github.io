// Private repair candidate, exact double-support phase canonicalization. Real source skin + fixed-length joint corrections + prevalidated 0.5s reversible transitions.
// No mesh edits, original neutral restored exactly; do not deploy until fresh independent actual geometry QA.
import {attachMoonFeatherBreathe} from './moonfeather-breathe-runtime-v2.mjs';
const MODEL='34a904b1ce84b14123dd89fe194a741f560b99c1c2f5c91df3e52dafdc3a91e9';
const SOURCE='bdc82803e495973707eab6b14441ec4ca2c4e861fb0e4274cc8b5c1ab16f519d';
const SKIN='581dd60f53ebcf517720933d4b2a84cd3dc1a4f64cb07a37cb866c6eeae7cdca';
const SHA='ab73514ece1457f8d73e50aae687828ee00a7a3aac93928ea8a2b9cb60658bde',SIZE=561509;
const TRACKS=['Spine','Chest','Head','Clavicle.R','UpperArm.R','Forearm.R','Clavicle.L','UpperArm.L','Forearm.L','Wing.L.01','Wing.R.01',...Array.from({length:8},(_,i)=>['Skirt.New.0'+i+'.01','Skirt.New.0'+i+'.02']).flat(),'Thigh.R','Shin.R','Foot.R','Thigh.L','Shin.L','Foot.L','Tail.01','Tail.02'];
const finite=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite), dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i])),qnear=(a,b)=>Math.min(dist(a,b),dist(a,b.map(x=>-x)))<1e-5,unit=q=>finite(q,4)&&Math.abs(Math.hypot(...q)-1)<1e-5;
function fail(msg){throw Error(msg)}
function validClip(c,n){
 if(!Array.isArray(c?.times)||c.times.length!==n||c.times.some((t,i)=>!Number.isFinite(t)||Math.abs(t-i/(n-1))>1e-10))fail('invalid timed clip');
 if(!c.tracks||Object.keys(c.tracks).length!==TRACKS.length||TRACKS.some(n=>!Object.hasOwn(c.tracks,n)))fail('bad track set');
 for(const k of TRACKS){if(!Array.isArray(c.tracks[k])||c.tracks[k].length!==n||!c.tracks[k].every(unit))fail('bad quaternion track '+k);}
 if(Object.keys(c.positionTracks||{}).length!==1||!Array.isArray(c.positionTracks.Pelvis)||c.positionTracks.Pelvis.length!==n||!c.positionTracks.Pelvis.every(v=>finite(v,3)))fail('bad pelvis track');
}
export function validateMoonFeatherWalkRepair(d){
 if(d?.schema!=='MoonFeatherStaticWalkClip1'||d.source_sha!==SOURCE||d.staticSha!==MODEL||d.skinSha!==SKIN||d.action!=='Motion.Dressed.Walk')fail('unknown repair contract');
 validClip(d,97);
 if(!d.transitions||Object.keys(d.transitions).length!==2)fail('missing start/stop');
 for(const k of TRACKS)if(!qnear(d.tracks[k][0],d.tracks[k].at(-1)))fail('non-looping repair '+k);
 if(dist(d.positionTracks.Pelvis[0],d.positionTracks.Pelvis.at(-1))>1e-5)fail('pelvis loop failed');
 for(const phase of [0,.5]){
  const c=d.transitions[phase.toFixed(1)],i=phase*96;validClip(c,49);if(c.phase!==phase||c.duration!==.5)fail('wrong transition duration');
  for(const k of TRACKS)if(!qnear(c.tracks[k].at(-1),d.tracks[k][i]))fail('transition endpoint mismatch '+k);
  if(dist(c.positionTracks.Pelvis.at(-1),d.positionTracks.Pelvis[i])>1e-5)fail('pelvis transition mismatch');
 }
 for(const n of ['Foot.L','Foot.R'])for(const c of [d,...Object.values(d.transitions)])if(c.tracks[n].some(q=>!qnear(q,d.tracks[n][0])))fail('cuff lock broken');
 return true;
}
export async function attachMoonFeatherWalkRepair(T,staticResult,{dataBytes=null,skinBytes=null,url='./moonfeather-walk-repair-pulse-data.json',skinURL='./moonfeather-breathe-data.json',fetcher=fetch,renderer=null,software=false,stage=null,startPaused=true,gazeActive=false,breatheActive=false,faceActive=false}={}){
 if(staticResult.hash!==MODEL||gazeActive||breatheActive||faceActive||['loading','ready'].includes(stage?.dataset?.gaze)||['breathe','paused-neutral'].includes(stage?.dataset?.avatarIdle)||['loading','ready'].includes(stage?.dataset?.avatarFace))fail('exclusive walk mode only');
 let bytes=dataBytes;if(!bytes){const r=await fetcher(url);if(!r.ok)fail('missing walk repair');bytes=await r.arrayBuffer()}
 if((!(bytes instanceof ArrayBuffer)&&!ArrayBuffer.isView(bytes))||bytes.byteLength!==SIZE)fail('unexpected walk data size');
 const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');if(digest!==SHA)fail('repair SHA mismatch');
 const d=JSON.parse(new TextDecoder().decode(bytes));validateMoonFeatherWalkRepair(d);let base=null,disposed=false,state='stopped',wanted=false,phase=0,transitionPhase=0,transT=0,stopAt=0;
 const q0=new T.Quaternion(),q1=new T.Quaternion(),v0=new T.Vector3(),v1=new T.Vector3();
 const mark=()=>{if(stage)stage.dataset.avatarWalk=state;if(software&&renderer)renderer.force=true};
 const dispose=()=>{if(disposed)return;disposed=true;wanted=false;state='static-fallback';base?.dispose();mark()};
 let neutral=null;
 try{
  base=await attachMoonFeatherBreathe(T,staticResult,{dataBytes:skinBytes,url:skinURL,fetcher,renderer,software,stage:null,startPaused:true});
  neutral={q:new Map(),p:base.bones.get('Pelvis').position.toArray()};
  for(const n of TRACKS)neutral.q.set(n,base.bones.get(n).quaternion.toArray());
  for(const c of Object.values(d.transitions)){
   for(const n of TRACKS)if(!qnear(c.tracks[n][0],neutral.q.get(n)))fail('transition not exact accepted neutral '+n);
   if(dist(c.positionTracks.Pelvis[0],neutral.p)>1e-5)fail('transition pelvis not neutral');
  }
  for(const n of ['Foot.L','Foot.R'])if(!qnear(d.tracks[n][0],neutral.q.get(n)))fail('boot lock not exact neutral');
 }catch(e){dispose();throw e}
 // The source quaternions are verified within tolerance, not necessarily exactly unit.
 // Normalize both before slerp (otherwise nearly identical keys can make cosHalfTheta >= 1).
 // Binary rounding may put an exact authored sample just below its integer key index.
 const apply=(c,t)=>{let u=Math.max(0,Math.min(1,t))*(c.times.length-1);const key=Math.round(u);if(Math.abs(u-key)<=1e-8)u=key;const i=Math.min(c.times.length-2,Math.floor(u)),a=u-i;
  for(const n of TRACKS){const qs=c.tracks[n],b=base.bones.get(n);q0.fromArray(qs[i]).normalize();q1.fromArray(qs[i+1]).normalize();if(a===0)b.quaternion.copy(q0);else if(a===1)b.quaternion.copy(q1);else b.quaternion.slerpQuaternions(q0,q1,a).normalize();}
  const p=c.positionTracks.Pelvis;v0.fromArray(p[i]);v1.fromArray(p[i+1]);base.bones.get('Pelvis').position.lerpVectors(v0,v1,a);
  staticResult.model.updateMatrixWorld(true);mark();
 };
 const tr=()=>d.transitions[transitionPhase.toFixed(1)];
 // Canonicalize tolerant boundary decisions once, then pass the selected phase explicitly.
 // Never infer the transition from a floating-point strict equality after a tolerance check.
 const BOUNDARY_EPS=1e-10,TIME_EPS=1e-11;
 const doubleSupport=p=>Math.abs(p-.5)<=BOUNDARY_EPS?.5:(Math.abs(p)<=BOUNDARY_EPS||Math.abs(p-1)<=BOUNDARY_EPS?0:null);
 const stopBegin=support=>{if(support!==0&&support!==.5)fail('invalid double-support phase');phase=support;transitionPhase=support;transT=.5;state='stopping';apply(tr(),1)};
 const update=fn=>{if(disposed)return;try{fn()}catch(e){dispose();throw e}};
 const api={
  setEnabled(v){v=!!v;if(disposed||v===wanted)return;wanted=v;update(()=>{
   if(v){if(state==='stopped'){transitionPhase=0;transT=0;state='starting';apply(tr(),0)}else if(state==='stopping'){state='starting';mark()}else if(state==='stop-wait'){state='walking';mark()}}
   else if(state==='starting'){state='stopping';mark()}
   else if(state==='walking'){const support=doubleSupport(phase);if(support!==null)stopBegin(support);else{stopAt=phase<.5?.5:1;state='stop-wait';mark();}}
  })},
  tick(dt){if(disposed||!Number.isFinite(dt)||dt<0)return;update(()=>{
   let rem=Math.min(.1,dt),guard=0;
   while(rem>TIME_EPS&&guard++<8){
    if(state==='stopped')break;
    if(state==='starting'){const k=Math.min(rem,Math.max(0,.5-transT));transT=Math.min(.5,transT+k);rem=Math.max(0,rem-k);apply(tr(),transT/.5);if(transT>=.5-TIME_EPS){transT=.5;state='walking';phase=transitionPhase;apply(d,phase)}}
    else if(state==='walking'){phase=(phase+rem)%1;rem=0;apply(d,phase)}
    else if(state==='stop-wait'){const k=Math.min(rem,Math.max(0,stopAt-phase));phase=Math.min(stopAt,phase+k);rem=Math.max(0,rem-k);apply(d,phase);if(phase>=stopAt-TIME_EPS)stopBegin(stopAt===1?0:.5);}
    else if(state==='stopping'){const k=Math.min(rem,Math.max(0,transT));transT=Math.max(0,transT-k);rem=Math.max(0,rem-k);apply(tr(),transT/.5);if(transT<=TIME_EPS){base.reset();state='stopped';phase=0;transitionPhase=0;transT=0;mark();}}
    else break;
   }
  })},
  // Internal diagnostic sample: no public user control. Exact data and runtime bone path, bypass state timing only.
  sampleForQA(kind,t,p=0){update(()=>apply(kind==='loop'?d:d.transitions[p.toFixed(1)],t))},
  reset(){if(disposed)return;wanted=false;state='stopped';phase=0;transT=0;base.reset();mark()},
  dispose,get state(){return state},get enabled(){return wanted},get disposed(){return disposed},bones:base.bones,skinMeshes:base.skinMeshes,clipDuration:1
 };
 if(!startPaused)api.setEnabled(true);else mark();return api;
}
