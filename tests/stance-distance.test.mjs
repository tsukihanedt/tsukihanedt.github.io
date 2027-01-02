import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../three.module.min.js';
import {loadStaticMoonFeather} from '../static-avatar-adapter.mjs';
import {attachMoonFeatherWalkRepair} from '../moonfeather-walk-toggle-fixed-v2-runtime.mjs';
import {sampleSegment,ROUTE_SPEED} from '../world-route-controller.mjs';

test('distance-matched gait keeps the stance ankle planted on flat ground',async()=>{
 const get=p=>readFile(new URL('../'+p.split('?')[0].replace(/^\.\//,''),import.meta.url));
 const fetcher=async p=>new Response(await get(p));
 const loaded=await loadStaticMoonFeather(T,{url:'./moonfeather-neutral-standing.glb',fetcher,decodeImage:async()=>({width:1,height:1})});
 const place=new T.Group();place.scale.setScalar(1.75);place.add(loaded.model);loaded.placement=place;
 const walk=await attachMoonFeatherWalkRepair(T,loaded,{fetcher});
 for(const yaw of [0,.7,-1.3])for(const phase0 of [0,.5]){
  const seg={kind:'loop',from:{x:0,z:0,yaw},phase0,duration:.36};
  let first=null,max=0;
  for(let i=0;i<=48;i++){
   const u=i/48,p=sampleSegment(seg,u);
   place.position.set(p.x,0,p.z);place.rotation.y=p.yaw;walk.sampleForQA('loop',p.phase);
   place.updateMatrixWorld(true);
   const foot=walk.bones.get(phase0===0?'Foot.L':'Foot.R').getWorldPosition(new T.Vector3());
   if(!first)first=foot.clone();
   max=Math.max(max,Math.hypot(foot.x-first.x,foot.z-first.z));
  }
  assert.ok(max<.0003,'stance horizontal drift '+max);
 }
 assert.ok(ROUTE_SPEED>0);walk.dispose();
});
