// Route composition for the real, reversible authored gait. Every leg ends on
// a neutral supported pose. Geometry paths are guides, never root teleports.
import {createSceneNavigator} from './scene-nav-planner.mjs';
import {snapshotSceneNavigation} from './scene-nav-snapshot.mjs';
import {fitRoomGait,planBoundedRoute} from './world-route-controller.mjs?v=turn4';
export const ROOM_BOUNDS=Object.freeze({minX:-4.35,maxX:4.35,minZ:-3.85,maxZ:3.85});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
export function makeRoomNavigation(T,{room,exclude=[],sweptBounds=[]}){
 const {navigator,obstacles}=snapshotSceneNavigation(T,{room,exclude,bounds:ROOM_BOUNDS,
  radius:.75,margin:.025,step:.16,sweptBounds,minY:.12,maxY:2.3});
 const b=ROOM_BOUNDS,c=navigator.clearance;
 // Spatial bins keep repeated continuous-gait clearance checks cheap.
 // Distances beyond one metre are capped; callers only require a small margin.
 const bins=new Map(),cell=1,cap=1;
 for(const o of obstacles){
  for(let x=Math.floor((o.minX-c-cap)/cell);x<=Math.floor((o.maxX+c+cap)/cell);x++)
   for(let z=Math.floor((o.minZ-c-cap)/cell);z<=Math.floor((o.maxZ+c+cap)/cell);z++){
    const key=x+','+z;if(!bins.has(key))bins.set(key,[]);bins.get(key).push(o);
   }
 }
 const margin=p=>{
  let m=Math.min(cap,p.x-b.minX-c,b.maxX-c-p.x,p.z-b.minZ-c,b.maxZ-c-p.z);
  for(const o of bins.get(Math.floor(p.x/cell)+','+Math.floor(p.z/cell))||[])
   m=Math.min(m,Math.hypot(Math.max(o.minX-p.x,0,p.x-o.maxX),Math.max(o.minZ-p.z,0,p.z-o.maxZ))-c);
  return m;
 };
 const safe=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.z)&&margin(p)>0;
 safe.margin=margin;
 const guide=createSceneNavigator({bounds:b,obstacles,radius:.75,margin:.18,step:.16});
 return {safe,margin,navigator,guide,obstacles,origin:{x:.25,z:.81}};
}
// Plan on the deterministic clearance grid, then fit actual supported gait
// starts, turns and stops to successive waypoints. Fail closed if a fit fails.
// No point is snapped onto the goal: arrival is the actual authored foot pose.
export function planRoomRoute(from,goal,data,nav,{fit=fitRoomGait,maxLegs=24,direct=planBoundedRoute}={}){
 if(!nav.safe(from)||!nav.safe(goal))return null;
 if(dist(from,goal)<=.18)return null;
 // Prefer one continuous supported gait when it can safely reach the target.
 // The grid is a fallback for furniture, not a reason to stop and restart at
 // every arbitrary waypoint. In particular, avoid a tiny final shuffle.
 const straight=direct?.(from,goal,data,nav.safe);
 if(straight?.halfSteps>=2&&straight.error<=.18){
  return {segments:straight.segments,legs:[straight],arrival:straight.arrival,goal,error:straight.error};
 }
 let p={...from},legs=[],remaining=0;
 for(let count=0;count<maxLegs;count++){
  if(dist(p,goal)<=.18)return legs.length?{segments:legs.flatMap(x=>x.segments),legs,arrival:legs.at(-1).arrival,goal,error:dist(p,goal)}:null;
  const guided=nav.guide?.plan(p,goal);
  const path=guided?.ok?guided:nav.navigator.plan(p,goal);
  if(!path.ok||path.points.length<2)return null;
  const next=path.points[1],d=dist(p,next);
  if(d<.10)return null;
  let found=null;
  for(const reach of [1.45,1.20,.98,.78,.60,.45]){
   const aim=lerp(p,next,Math.min(1,reach/d));
   const candidate=fit(p,aim,data,nav.safe);
   if(!candidate||dist(p,candidate.arrival)<.09)continue;
   // Progress must be positive toward this visible waypoint. A stop that
   // slightly overshoots a corner is accepted only if the next plan is safe.
   if(dist(candidate.arrival,next)>=d-.045&&dist(candidate.arrival,goal)>.18)continue;
   if(!nav.safe(candidate.arrival))continue;
   found=candidate;break;
  }
  if(!found)return null;
  legs.push(found);p={...found.arrival};remaining=dist(p,goal);
 }
 return null;
}
// Cover the full sweep of movable furniture, even if a door or drawer is
// currently closed. These are intentionally conservative world-space bounds.
export function roomSweptBounds(T,groups){
 const pads={'wardrobe':[.85,.85,.85,.85], 'mail':[.025,.025,.025,.52],
  'desk-drawer':[.025,.025,.025,.55], 'moon-cushion':[.2,.2,.2,.2],
  'dragon':[.3,.3,.5,.3], 'shelf-book':[.025,.25,.025,.025], 'laptop':[.3,.3,.55,.55]};
 const out=[];
 for(const [name,[left,right,back,front]] of Object.entries(pads)){
  const g=groups[name];if(!g)continue;
  g.updateWorldMatrix(true,true);
  const b=new T.Box3().setFromObject(g,true);if(b.isEmpty()||b.min.y>2.3||b.max.y<.12)continue;
  out.push({minX:b.min.x-left,maxX:b.max.x+right,minZ:b.min.z-back,maxZ:b.max.z+front});
 }
 return out;
}

