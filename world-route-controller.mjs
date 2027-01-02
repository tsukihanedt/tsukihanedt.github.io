// Private, opt-in bounded rug navigation: explicit reversible executed-edge graph. Original model, placement scale and gait keys unchanged.
// Separate transition patch lifts a free foot; planted contact centre drives root translation.
import {attachMoonFeatherWalkRepair} from './moonfeather-walk-toggle-fixed-v2-runtime.mjs?v=105cc3c';
export const ROUTE_SPEED=.1351558672913018/.36, SCALE=1.75, BODY_RADIUS=.75, FOOT_RADIUS=.43;
// Measured from the pinned rig: forward displacement of the stance ankle
// over each half-cycle, averaged across left and right. This is a distance
// curve, not a time-linear slide. The source skin and bone lengths stay intact.
const HALF_STRIDE=.1351558672913018;
const STANCE_DISTANCE=[0,.0232004,.0466583,.0703061,.0941132,.1166548,.1392556,.1619443,.184699,.2069881,.22928,.2515745,.2740254,.2963507,.3168314,.3283996,.3410426,.3561137,.3716604,.3859021,.3992835,.4157592,.4325919,.44972,.4671071,.4869359,.5055141,.5243792,.5434711,.5648466,.5864589,.608301,.6303621,.6537028,.6773206,.7012028,.725358,.7489654,.7725497,.7964375,.8206261,.8435604,.8668137,.8903748,.9142017,.935834,.95706,.9783393,1];
function stanceDistance(u){
 const f=clamp(u)*(STANCE_DISTANCE.length-1),i=Math.min(STANCE_DISTANCE.length-2,Math.floor(f)),a=f-i;
 return STANCE_DISTANCE[i]*(1-a)+STANCE_DISTANCE[i+1]*a;
}

const CAP=.75, TAU=2*Math.PI, MAX_TURN=Math.PI/12, TURN_TIME=.30, START_TIME=.40, MAX_STEPS=12, MAX_SNAP=.18, MAX_TRAIL=80;
const clamp=x=>Math.min(1,Math.max(0,x)), smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
// Consecutive pivot steps share angular velocity. Easing every 15-degree
// step separately made a long turn repeatedly stop and start.
export function turnProgress(u,index=0,count=1){
 u=clamp(u);const a=index>0?.7:0,b=index<count-1?.7:0;
 return (-2*u**3+3*u*u)+(u**3-2*u*u+u)*a+(u**3-u*u)*b;
}
// The authored start/stop clips already settle at their endpoints. Ease the
// adjacent half-strides instead, keeping root and planted foot on the same clock.
export function strideProgress(u,easeIn=false,easeOut=false){
 u=clamp(u);
 if(easeIn&&easeOut)return smooth(u);
 if(easeIn)return u*u*(2-u);
 if(easeOut)return -u*u*u+u*u+u;
 return u;
}
const xy=(x,z)=>({x,z}), dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const rot=(a,h)=>xy(Math.cos(h)*a[0]+Math.sin(h)*a[1],-Math.sin(h)*a[0]+Math.cos(h)*a[1]);
const add=(p,q,k=1)=>xy(p.x+k*q.x,p.z+k*q.z);
const anchor=(p,local,h=p.yaw)=>add(p,rot(local,h),SCALE);
function rootFromAnchor(p,local,h){return {...add(p,rot(local,h),-SCALE),yaw:h}}
function interp(seq,u){const f=clamp(u)*(seq.length-1),i=Math.min(seq.length-2,Math.floor(f)),a=f-i;return seq[i].map((x,j)=>x*(1-a)+seq[i+1][j]*a);}
function poseCenter(seg,u){return seg.kind==='stop'?interp(seg.patch.centers,1-u):interp(seg.patch.centers,u)}
export function sampleSegment(seg,u){u=clamp(u);
 if(seg.base)return sampleSegment(seg.base,seg.u0+(seg.u1-seg.u0)*u);
 if(seg.kind==='loop'){
  u=strideProgress(u,seg.easeIn,seg.easeOut);
  if(seg.footCurve){
   const h=seg.from.yaw+(seg.angle||0)*turnProgress(u,seg.turnIndex,seg.turnCount);
   return {...rootFromAnchor(seg.plant,interp(seg.footCurve,u),h),phase:(seg.phase0+.5*u)%1};
  }
  const p=add(seg.from,xy(Math.sin(seg.from.yaw),Math.cos(seg.from.yaw)),HALF_STRIDE*stanceDistance(u));return {...p,yaw:seg.from.yaw,phase:(seg.phase0+.5*u)%1};
 }
 const h=seg.kind==='turn'?seg.from.yaw+seg.angle*turnProgress(u,seg.turnIndex,seg.turnCount):seg.from.yaw;
 return rootFromAnchor(seg.plant,poseCenter(seg,u),h);
}
const mkPatch=(kind,from,name,data,angle=0)=>{
 const patch=data.variants[name],u0=kind==='stop'?1:0;
 const seg={kind,from,patch,name,angle,duration:kind==='turn'?TURN_TIME:START_TIME,plant:anchor(from,interp(patch.centers,u0))};
 seg.to=sampleSegment(seg,1);return seg;
};
const mkLoop=(from,i)=>{
 const seg={kind:'loop',from,duration:HALF_STRIDE/ROUTE_SPEED,phase0:(i%2)*.5,easeIn:i===0};seg.to=sampleSegment(seg,1);return seg;
};
// A moving turn: rotate around the planted ankle, not the pelvis. Each
// alternating half-step starts from the previous supported pose.
function mkCurvedLoop(from,i,data,angle,index,count){
 const phase0=(i%2)*.5,footCurve=data.footCurves[i%2],plant=anchor(from,footCurve[0]);
 const seg={kind:'loop',from,duration:HALF_STRIDE/ROUTE_SPEED,phase0,
  footCurve,plant,angle,turnIndex:index,turnCount:count,easeIn:i===0};
 seg.to=sampleSegment(seg,1);return seg;
}
const stopFrom=(from,i,data)=>mkPatch('stop',from,(i%2)?'stop1':'stop0',data);
function validSegment(seg,safe){
 // Margin is 1-Lipschitz in XZ (distance-to-AABB and scaled ellipse); bound the
 // normalized root speed by the linear centre-track slope plus maximum pivot speed.
 // Thus between adjacent 1/32 samples, margin can fall at most speed/64.
 let speed=HALF_STRIDE*1.17*1.5; // includes the eased first/last half-stride
 if(seg.footCurve){
  const c=seg.footCurve;let slope=0,radius=0;
  for(let i=0;i<c.length;i++){radius=Math.max(radius,Math.hypot(...c[i]));if(i)slope=Math.max(slope,Math.hypot(c[i][0]-c[i-1][0],c[i][1]-c[i-1][1])*(c.length-1))}
  speed=SCALE*1.5*(slope+1.5*Math.abs(seg.angle||0)*radius);
 }else if(seg.kind!=='loop'){
  const c=seg.patch.centers,n=c.length;let slope=0,radius=0;
  for(let i=0;i<n;i++){radius=Math.max(radius,Math.hypot(...c[i]));if(i)slope=Math.max(slope,Math.hypot(c[i][0]-c[i-1][0],c[i][1]-c[i-1][1])*(n-1))}
  speed=SCALE*(slope+(seg.kind==='turn'?1.5*Math.abs(seg.angle)*radius:0));
 }
 for(let i=0;i<=32;i++){const p=sampleSegment(seg,i/32);if(!safe(p)||safe.margin&&safe.margin(p)<.025+speed/64+1e-8)return false}
 return true;
}
// Fit a walking arc before considering any stationary pivot. The stance
// ankle is the rotation centre; left/right support changes only at the
// authored double-support boundary. Search is deterministic and bounded.
export function planCurvedRoute(from,goal,data,safe,maxAngle=Math.PI/6){
 if(!data.footCurves||!safe(from)||!safe(goal)||dist(from,goal)<.12)return null;
 const choices=[],start=mkPatch('start',from,'start',data);
 const extend=(p,loops,angle,count)=>{
  for(let j=0;j<count;j++){
   const s=mkCurvedLoop(p,loops.length,data,angle/count,j,count);
   loops.push(s);p=s.to;
  }
  return p;
 };
 // Two moving arcs also cover a U-turn followed by a correction toward
 // the destination. A single arc cannot generally return to the same line.
 for(let deg=-240;deg<=240;deg+=15){
  const a=deg*Math.PI/180,na=Math.ceil(Math.abs(a)/maxAngle);
  const prefix=[],corner=extend(start.to,prefix,a,na);
  const aim=Math.atan2(goal.x-corner.x,goal.z-corner.z);
  const b0=Math.atan2(Math.sin(aim-corner.yaw),Math.cos(aim-corner.yaw));
  for(const b of [0,b0,b0-Math.PI/12,b0+Math.PI/12,b0-Math.PI/3,b0+Math.PI/3]){
   const nb=Math.ceil(Math.abs(b)/maxAngle),base=prefix.slice();
   const end=extend(corner,base,b,nb);
   let p=end;const loops=base.slice();
   for(let i=loops.length;i<32;i++){
    const seg=mkCurvedLoop(p,i,data,0,0,1);loops.push(seg);p=seg.to;
    const stop=stopFrom(p,i+1,data),error=dist(stop.to,goal);
    if(i<1||error>MAX_SNAP||dist(stop.to,from)<.09)continue;
    const steps=[...loops.slice(0,-1),{...seg,easeOut:true}].map((s,j)=>({...s,prevAngle:j?loops[j-1].angle:0}));
    const segments=[start,...steps,{...stop,prevAngle:seg.angle,prevSide:seg.phase0===0?'L':'R'}];
    const score=error+.009*(i+1)+.025*(Math.abs(a)+Math.abs(b));
    choices.push({segments,arrival:stop.to,goal,error,score,halfSteps:i+1,curved:true});
   }
  }
 }
 for(const c of choices.sort((a,b)=>a.score-b.score))
  if(c.segments.every(s=>validSegment(s,safe)))return c;
 // In a tight corner use a deliberate shorter-radius step turn, not a
 // stationary series of pivots. Still reject any uncleared route.
 if(maxAngle<Math.PI/4-1e-8)return planCurvedRoute(from,goal,data,safe,Math.PI/4);
 return null;
}
// In a narrow recess a forward arc may not fit. Take one short, supported
// back-step into open space, then turn while walking. Never reverse the whole
// journey. The reversed clip is bounded to at most three half-steps.
export function planBackstepExit(from,goal,data,safe){
 if(!data.footCurves||!safe(from)||!safe(goal))return null;
 function forward(start,n){
  const segs=[mkPatch('start',start,'start',data)];let p=segs[0].to;
  for(let i=0;i<n;i++){const s=mkCurvedLoop(p,i,data,0,0,1);segs.push(s);p=s.to;}
  segs[segs.length-1]={...segs.at(-1),easeOut:true};
  segs.push(stopFrom(p,n,data));return segs;
 }
 for(let n=1;n<=3;n++){
  const trial=forward({x:0,z:0,yaw:from.yaw},n),end=trial.at(-1).to;
  const origin={x:from.x-end.x,z:from.z-end.z,yaw:from.yaw};
  const back=forward(origin,n);
  if(!back.every(s=>validSegment(s,safe)))continue;
  const onward=planCurvedRoute(origin,goal,data,safe);
  if(onward)return {segments:[...back.reverse().map(s=>edge(s,1,0)),...onward.segments],
   arrival:onward.arrival,goal,error:onward.error,backstep:true};
 }
 return null;
}
function enumerateRoutes(from,goal,data,safe,firstOnly=false){
 if(!safe(from)||!safe(goal)||dist(goal,from)<.12)return [];
 const choices=[],aim=Math.atan2(goal.x-from.x,goal.z-from.z),diff=Math.atan2(Math.sin(aim-from.yaw),Math.cos(aim-from.yaw));
 const headings=[diff,...[1,-1,2,-2,3,-3].map(k=>Math.atan2(Math.sin(diff+k*MAX_TURN),Math.cos(diff+k*MAX_TURN))),...Array.from({length:25},(_,i)=>(i-12)*MAX_TURN)];
 for(const angle of headings)for(const first of [0,1]){
  let n=Math.ceil(Math.abs(angle)/MAX_TURN-1e-10),p=from,turns=[],ok=true;
  for(let i=0;i<n;i++){
   const seg=mkPatch('turn',p,(i+first)%2?'turnL':'turnR',data,angle/n);
   seg.turnIndex=i;seg.turnCount=n;
   if(!validSegment(seg,safe)){ok=false;break;}turns.push(seg);p=seg.to;
  }
  if(!ok)continue;
  const start=mkPatch('start',p,'start',data);if(!validSegment(start,safe))continue;p=start.to;
  const segs=[...turns,start],stopBranches=[];
  for(let i=0;i<=MAX_STEPS;i++){
   const stop=stopFrom(p,i,data);if(!validSegment(stop,safe))break;stopBranches.push(stop);
   const error=dist(stop.to,goal),score=error+.001*n+.0001*i;
   if(error<=MAX_SNAP&&dist(stop.to,from)>=.09){
    const joined=segs.map((s,k)=>s.kind==='loop'&&k===segs.length-1?{...s,easeOut:true}:s);
    const candidate={segments:[...joined,stop],stopBranches:stopBranches.slice(),goal,arrival:stop.to,error,score,turnCount:n,halfSteps:i};
    if(firstOnly)return [candidate];choices.push(candidate);
   }
   if(i===MAX_STEPS)break;
   const loop=mkLoop(p,i);if(!validSegment(loop,safe))break;segs.push(loop);p=loop.to;
  }
 }
 return choices.sort((a,b)=>a.score-b.score);
}
// Geometry-only planner. Safety of returning does not depend on planning a route
// through recursively "parkable" positions: every executed edge has its exact inverse.
export function planBoundedRoute(from,goal,data,safe){
 if(data.footCurves)return planCurvedRoute(from,goal,data,safe);
 return enumerateRoutes(from,goal,data,safe)[0]??null;
}
export function fitRoomGait(from,goal,data,safe){return data.footCurves?planCurvedRoute(from,goal,data,safe):enumerateRoutes(from,goal,data,safe,true)[0]??null;}
export function edge(base,u0=0,u1=1,retreat=false){
 return {base,u0,u1,retreat,kind:base.kind,patch:base.patch,plant:base.plant,phase0:base.phase0,
  from:sampleSegment(base,u0),to:sampleSegment(base,u1),duration:base.duration*Math.abs(u1-u0)};
}
export class RetreatGraph {
 constructor(home){this.home={...home};this.trail=[]}
 get size(){return this.trail.length}
 get end(){return this.trail.at(-1)?.to||this.home}
 // The graph is a rooted, currently occupied branch; pruning a retraced edge does not
 // lose a certificate. Every edge, including partial prefixes, retains the full source.
 append(e){if(e.duration>1e-10)this.trail.push(e)}
 update(e,fraction){
  const u=e.u0+(e.u1-e.u0)*clamp(fraction);
  if(e.retreat){
   const prev=this.trail.pop();
   if(!prev||prev.base!==e.base||Math.abs(prev.u1-e.u0)>1e-8)throw Error('retreat edge mismatch');
   this.append(edge(prev.base,prev.u0,u));
  }else this.append(edge(e.base,e.u0,u));
 }
 retreat(){return [...this.trail].reverse().map(e=>edge(e.base,e.u1,e.u0,true))}
}
export function makeRugNav(T,{room,avatar,rug}){
 const boxes=[];room.updateMatrixWorld(true);const origin=rug.getWorldPosition(new T.Vector3()),rx=1.42,rz=1.16;const isChild=(o,g)=>{for(let k=o;k;k=k.parent)if(k===g)return true;return false};
 room.traverseVisible(o=>{
  if(!o.isMesh||isChild(o,rug)||isChild(o,avatar))return;
  const b=new T.Box3().setFromObject(o,true);
  if(!Number.isFinite(b.min.x)||b.max.y<=.10||b.min.y>=2.30)return;
  // XZ swept bounds of all actual room meshes. Inflated furniture clearance includes wings and tail,
  // not just foot/capsule radius. Doors/mail far from rug; a 0.5m sweep padding for movable elements.
  let pad=.014;for(let k=o;k&&k!==room;k=k.parent)if(['wardrobe','mail','mail-letter'].includes(k.userData.item)){pad=.55;break;}
  const q={minX:b.min.x-pad,maxX:b.max.x+pad,minZ:b.min.z-pad,maxZ:b.max.z+pad};
  // Valid centers are inside inner rug ellipse; even the farthest center plus full avatar
  // radius is <2.0m from rug origin. Discard only farther boxes (cannot intersect any route).
  if(Math.hypot(Math.max(q.minX-origin.x,0,origin.x-q.maxX),Math.max(q.minZ-origin.z,0,origin.z-q.maxZ))<=2.1)boxes.push(q);
 });

 function margin(p){
  let m=Infinity;
  for(const b of boxes){const dx=Math.max(b.minX-p.x,0,p.x-b.maxX),dz=Math.max(b.minZ-p.z,0,p.z-b.maxZ);m=Math.min(m,Math.hypot(dx,dz)-BODY_RADIUS);}
  m=Math.min(m, (1-Math.hypot((p.x-origin.x)/rx,(p.z-origin.z)/rz))*rz-FOOT_RADIUS-.022);
  return m;
 }
 const safe=p=>{
  if(!Number.isFinite(p.x)||!Number.isFinite(p.z)||(1-Math.hypot((p.x-origin.x)/rx,(p.z-origin.z)/rz))*rz-FOOT_RADIUS-.022<.025)return false;
  return boxes.every(b=>Math.hypot(Math.max(b.minX-p.x,0,p.x-b.maxX),Math.max(b.minZ-p.z,0,p.z-b.maxZ))>=BODY_RADIUS+.025);
 };
 safe.margin=margin;return {safe,margin,boxes,origin:xy(origin.x,origin.z)};
}
export async function startWorldRoute({THREE:T,loaded,renderer,software,stage,room,rug,navigation=null,refreshNavigation=null,groundPose=null,maxTrail=MAX_TRAIL,planRoute=(from,to,data,nav)=>planBoundedRoute(from,to,data,nav.safe),active=()=>true,onStateChange=()=>{},doc=document,win=window,motion=matchMedia('(prefers-reduced-motion: reduce)'),fetcher=fetch}){
 let walk=null,disposed=false,blockedReason=null,queue=[],current=null,held=null,t=0,last=null,renderCost=0,stopRequested=false,state='loading',goal=null,lastPlan=null,returningHome=false;
 const place=loaded.placement,initial={x:place.position.x,z:place.position.z,yaw:place.rotation.y},baseY=place.position.y;
 let nav=navigation||makeRugNav(T,{room,avatar:place,rug});const graph=new RetreatGraph(initial);
 const pos=()=>({x:place.position.x,z:place.position.z,yaw:place.rotation.y});
 const reason=()=>motion.matches?'reduced-motion':doc.hidden?'hidden-paused':!active()?'room-paused':null;
 const update=()=>{stage.dataset.avatarRoute=disposed?'static-fallback':blockedReason||state;onStateChange();if(software)renderer.force=true;};
 const q0=new T.Quaternion(),q1=new T.Quaternion();
 // Motion is interrupted only at the exact sampled primary pose. Store the
 // traversed prefix in the reversible graph; freeze all original skin vertices.
 // Never place an arbitrary stationary transition under a moving planted foot.
 const eps=1e-9;
 const near=(u,v)=>Math.abs(u-v)<=eps;
 function neutralPose(seg,u){
  return seg.kind==='turn'&&(near(u,0)||near(u,1))||seg.kind==='start'&&near(u,0)||seg.kind==='stop'&&near(u,1);
 }
 function supportIndex(seg,u){
  if(seg.kind==='loop'&&(near(u,0)||near(u,1)))return ((seg.phase0===0?0:1)+(near(u,1)?1:0))%2;
  if(seg.kind==='start'&&near(u,1))return 0;
  if(seg.kind==='stop'&&near(u,0))return seg.patch.phase===0?0:1;
  return null;
 }
 function park(){
  // This is called only at an authored neutral endpoint, never mid-step.
  walk?.reset();place.position.y=baseY;place.updateMatrixWorld(true);groundPose?.({placement:place,model:loaded.model,bones:walk.bones,baseY});
  // A forward return ends at a real supported pose, not necessarily the exact
  // original coordinate. Rebase only there; never teleport to the old origin.
  if(returningHome&&dist(pos(),initial)<=MAX_SNAP){graph.home=pos();graph.trail=[];}
  returningHome=false;queue=[];current=null;held=null;t=0;last=null;goal=null;stopRequested=false;state='stopped';update();
 }
 function hold(){
  if(current&&walk&&!walk.disposed){
   const f=clamp(t/current.duration),u=current.u0+(current.u1-current.u0)*f,b=current.base;
   graph.update(current,f);
   held=neutralPose(b,u)?null:{base:b,u};
  }
  // No bone/placement mutation here; preserving the exact visible pose and root.
  queue=[];current=null;t=0;last=null;goal=null;stopRequested=false;state=held?'suspended':'stopped';update();
 }
 function sync(){if(disposed)return;const r=reason();if(r!==blockedReason){blockedReason=r;if(r&&current)hold();else update()}else if(r&&current)hold();}
 function dispose(){if(disposed)return;disposed=true;queue=[];current=null;held=null;goal=null;walk?.dispose();doc.removeEventListener?.('visibilitychange',sync);motion.removeEventListener?.('change',sync);win?.removeEventListener?.('pagehide',onPageHide);update()}
 function onPageHide(e){if(e?.persisted)hold();else dispose()}
 let data;
 try{
  if(!nav.safe(initial))throw Error('original avatar outside verified rug');
  const r=await fetcher('./route-gait-patches.json?v=f3e2c5d');if(!r.ok)throw Error('missing route motion');const bytes=await r.arrayBuffer(),sha=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
  if(sha!=='f3e2c5d4413a090b9d63090a15a2a912117c5b17c4c0131b6c07e7e2b47e6759')throw Error('unverified route motion');data=JSON.parse(new TextDecoder().decode(bytes));
  if(data.sourceSha!=='ab73514ece1457f8d73e50aae687828ee00a7a3aac93928ea8a2b9cb60658bde'||['start','stop0','stop1','turnL','turnR'].some(k=>!data.variants[k]))throw Error('invalid route patch');
  walk=await attachMoonFeatherWalkRepair(T,loaded,{stage:null,renderer,software,startPaused:true,fetcher,url:'./moonfeather-walk-repair-pulse-data.json?v=ab73514',skinURL:'./moonfeather-breathe-data.json?v=581dd60'});
  // Measure the actual rig in placement-local coordinates. Curved steps use
  // these ankle tracks as their support anchors rather than a guessed radius.
  const curves=[[],[]],v=new T.Vector3();
  for(let side=0;side<2;side++)for(let i=0;i<=48;i++){
   walk.sampleForQA('loop',(side*.5+i/96)%1);
   place.updateMatrixWorld(true);
   const foot=walk.bones.get(side?'Foot.R':'Foot.L');
   foot.getWorldPosition(v);place.worldToLocal(v);
   curves[side].push([v.x,v.z]);
  }
  walk.reset();data.footCurves=curves;
 }catch(e){dispose();console.warn('World route unavailable:',e.message);return null;}
 function twistUpper(name,angle){
  const b=walk.bones.get(name);if(!b||Math.abs(angle)<1e-9)return;
  b.updateWorldMatrix(true,false);
  const parent=b.parent.getWorldQuaternion(new T.Quaternion());
  const worldTurn=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),angle);
  b.quaternion.premultiply(parent.clone().invert().multiply(worldTurn).multiply(parent)).normalize();
  b.updateWorldMatrix(true,true);
 }
 function applyPose(seg,u){
  if(seg.kind==='loop'){
   walk.sampleForQA('loop',sampleSegment(seg,u).phase);
   if(seg.footCurve&&seg.angle){
    const phase=((seg.turnIndex??0)+strideProgress(u,seg.easeIn,seg.easeOut))/(seg.turnCount??1);
    const follow=Math.sin(Math.PI*clamp(phase)),sign=Math.sign(seg.angle);
    twistUpper('Chest',sign*.045*follow);twistUpper('Head',sign*.13*follow);
   }
  }
  else{
   let v=seg.kind==='stop'?1-u:seg.kind==='turn'?turnProgress(u,seg.turnIndex,seg.turnCount):u;
   walk.sampleForQA('transition',seg.kind==='turn'?0:v,seg.patch.phase??0);
   for(const [n,seq]of Object.entries(seg.patch.tracks)){let f=clamp(v)*(seq.length-1),i=Math.min(seq.length-2,Math.floor(f)),a=f-i;
    q0.fromArray(seq[i]).normalize();q1.fromArray(seq[i+1]).normalize();walk.bones.get(n).quaternion.slerpQuaternions(q0,q1,a).normalize();
   }loaded.model.updateMatrixWorld(true);
   if(seg.kind==='turn'){
    // Look into the turn before the chest follows. Local rotations only;
    // endpoint envelopes are zero so reversible edges stay exact.
    const sign=Math.sign(seg.angle);
    const phase=((seg.turnIndex??0)+u)/(seg.turnCount??1);
    // One anticipatory look for the entire turn, not one nod per pivot.
    const lead=Math.sin(Math.PI*clamp(phase));
    const follow=Math.sin(Math.PI*clamp(phase));
    twistUpper('Chest',sign*.025*follow);twistUpper('Head',sign*.085*lead);
   }
  }
 }
 function correctFootYaw(seg,u){
  let offsets=[];
  if(seg.kind==='loop'&&seg.footCurve){
   const v=strideProgress(u,seg.easeIn,seg.easeOut),side=seg.phase0===0?'L':'R';
   offsets=[[side,-(seg.angle||0)*turnProgress(v,seg.turnIndex,seg.turnCount)],
    [side==='L'?'R':'L',-(seg.prevAngle||0)*(1-smooth(v))]];
  }else if(seg.kind==='stop'&&seg.prevAngle){
   offsets=[[seg.prevSide,-seg.prevAngle*(1-smooth(clamp(u/.5)))]];
  }
  for(const [side,angle] of offsets){
   if(!side||Math.abs(angle)<1e-9)continue;
   const foot=walk.bones.get('Foot.'+side);
   foot.updateWorldMatrix(true,false);
   const world=foot.getWorldQuaternion(new T.Quaternion()),parent=foot.parent.getWorldQuaternion(new T.Quaternion());
   const yaw=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),angle);
   foot.quaternion.copy(parent.invert().multiply(yaw).multiply(world)).normalize();
   foot.updateWorldMatrix(true,true);
  }
 }
 function apply(e,u){
  const seg=e.base??e;u=e.base?e.u0+(e.u1-e.u0)*u:u;
  const p=sampleSegment(seg,u);if(!nav.safe(p))throw Error('route clearance failed');
  place.position.set(p.x,baseY,p.z);place.rotation.y=p.yaw;place.updateMatrixWorld(true);applyPose(seg,u);groundPose?.({placement:place,model:loaded.model,bones:walk.bones,baseY});correctFootYaw(seg,u);
 }
 function next(){
  const done=current;
  if(done){
   graph.update(done,1);current=null;
   if(stopRequested){
    // A neutral end is already visually exact. At an authored double-support
    // boundary we can finish with a normal planted stop. If the stop footprint
    // is unsafe, continue only existing certified edges until a neutral node.
    if(neutralPose(done.base,done.u1)){park();return;}
    const i=supportIndex(done.base,done.u1);
    if(i!==null){
     const seg=stopFrom(pos(),i,data);
     if(validSegment(seg,nav.safe)){queue=[edge(seg)];stopRequested=false;}
    }
   }
  }
  if(!queue.length){
   if(done&&!neutralPose(done.base,done.u1))throw Error('route ended without neutral anchor');
   park();return;
  }
  current=queue.shift();held=null;t=0;state=current.retreat?'retreating':current.u1<current.u0?'backstepping':current.kind==='turn'?'turning':current.kind==='loop'?'walking':current.kind==='start'?'starting':'stopping';apply(current,0);update();
 }
 function launch(p,entries,label,stopAtAnchor=false){
  lastPlan=p;goal=p.arrival;queue=entries;stopRequested=stopAtAnchor;try{next();return label}catch(e){console.warn('World route launch refused:',e.message);dispose();return'走步暂不可用'}
 }
 function home(){
  if(!graph.size)return'已经在起点附近';
  // Prefer an ordinary forward-facing route. Reversing authored frames makes
  // feet and body language run backwards, so reserve it for a trapped pose.
  if(!held){
   const p=planRoute(pos(),initial,data,nav);
   if(p&&graph.size+p.segments.length<=maxTrail){
    returningHome=true;return launch(p,p.segments.map(s=>edge(s)),'转身走回起点附近');
   }
   const escape=planBackstepExit(pos(),initial,data,nav.safe);
   if(escape&&graph.size+escape.segments.length<=maxTrail){
    returningHome=true;return launch(escape,escape.segments.map(s=>s.base?s:edge(s)),'先退一步让开空间，再转身走回');
   }
   return '转身空间不足，请先点旁边的空地';
  }
  if(refreshNavigation&&graph.trail.some(e=>!validSegment(e.base,nav.safe)))return '原路已被挡住，请先移开障碍';
  const entries=graph.retreat();
  return launch({segments:entries,goal:initial,arrival:initial,error:0,retreat:true},entries,'沿已验证的原路稳稳回中央');
 }
 function moveTo(x,z){
  if(disposed)return'走步暂不可用';sync();if(blockedReason)return '当前保持暂停姿势';if(current)return'正在走，点人物停下再选位置';
  if(refreshNavigation)nav=refreshNavigation();
  const target=xy(x,z);
  if(dist(target,initial)<.12)return home();
  let p=null;
  // A suspended non-neutral pose must follow the existing certified graph.
  // Starting a new gait from unrelated neutral bones would produce a visible jump.
  if(!held&&graph.size<maxTrail)p=planRoute(pos(),target,data,nav);
  if(p&&graph.size+p.segments.length<=maxTrail)return launch(p,p.segments.map(s=>edge(s)),'沿安全路线走过去');
  // A dead-end outward branch is not a trap: exact trail back to home is itself
  // a certified route, then continue from the original anchor if the target is reachable.
  if(held&&graph.size&&(!refreshNavigation||graph.trail.every(e=>validSegment(e.base,nav.safe)))){
   p=planRoute(initial,target,data,nav);
   if(p&&p.segments.length<=maxTrail){const entries=[...graph.retreat(),...p.segments.map(s=>edge(s))];return launch({...p,viaHome:true,segments:entries},entries,'先沿原路回中央，再走过去');}
  }
  return'这里暂时没有经过验证的落脚路线';
 }
 function stop(){
  if(disposed)return'走步暂不可用';sync();
  if(blockedReason)return'当前保持暂停姿势';
  if(!current){
   if(!held)return'点地毯中间选择目的地';
   const entries=graph.retreat();
   if(!entries.length)return'已经在地毯中央';
   return launch({segments:entries,goal:null,arrival:null,error:0,retreat:true},entries,'从暂停姿势走到安全落脚点',true);
  }
  stopRequested=true;return'下一处安全落脚点稳稳停下';
 }
 function reset(){if(disposed)return;sync();if(!blockedReason&&(current||held))stop();else update();}

 function advance(dt){
  if(disposed||!current)return false;sync();if(blockedReason||!current)return false;
  let rem=Math.min(CAP,Math.max(0,dt)),guard=0,changed=false;
  try{while(current&&rem>1e-10&&guard++<16){const k=Math.min(current.duration-t,rem);t+=k;rem-=k;apply(current,t/current.duration);changed=true;if(t>=current.duration-1e-10)next();}if(changed)update();return changed}catch(e){console.warn('Route motion refused:',e.message);hold();dispose();return false}
 }
 function tick(now){
  if(disposed)return false;sync();if(blockedReason||!current){last=null;return false;}
  if(!Number.isFinite(now))return false;if(last===null||now<last){last=now;return false;}
  const elapsed=now-last,minPeriod=software?Math.max(75,renderCost*.7):12;if(elapsed<minPeriod)return false;last=now;return advance(elapsed/1000);
 }
 doc.addEventListener?.('visibilitychange',sync);motion.addEventListener?.('change',sync);win?.addEventListener?.('pagehide',onPageHide);
 blockedReason=reason();park();
 return {tick,moveTo,stop,reset,sync,dispose,afterRender(ms){if(Number.isFinite(ms)&&ms>=0)renderCost=renderCost?renderCost*.65+ms*.35:ms;},
  get enabled(){return !disposed&&!!current},get state(){return state},get blockedReason(){return blockedReason},get disposed(){return disposed},get goal(){return goal},get nav(){return nav},get graph(){return graph},get held(){return held},get plan(){return lastPlan},get walk(){return walk},get segment(){return current},get segmentTime(){return t},advance};
}

