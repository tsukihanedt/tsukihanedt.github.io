import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {buildRoomFixture} from '../tools/scene-qa-fixture.mjs';
import {loadStaticMoonFeather} from '../static-avatar-adapter.mjs';
import {startRoomWalk} from '../room-walk-preview.mjs';
import {makeRoomNavigation,planRoomRoute,roomSweptBounds} from '../room-route-navigation.mjs';
import {roomSurface,FLOOR_Y,RUG_Y} from '../room-walk-grounding.mjs';
const bytes=p=>readFile(new URL('../'+p.split('?')[0].replace(/^\.\//,''),import.meta.url));
test('terrain ramp is conservative at the rug edge and flat away from it',()=>{
 assert.equal(roomSurface(.25,.81),RUG_Y);
 assert.equal(roomSurface(4,3),FLOOR_Y);
 for(let i=0;i<100;i++){
  const a=i/100*Math.PI*2,x=.25+1.78*Math.cos(a),z=.81+1.49*Math.sin(a);
  assert.equal(roomSurface(x,z,{foot:true}),RUG_Y);
 }
});
test('actual room and rig: walk off rug, stop, reverse and return without stretching',async()=>{
 const {THREE:T,room01,house,rug,groups}=await buildRoomFixture();
 const asset=await bytes('moonfeather-neutral-standing.glb');
 const loaded=await loadStaticMoonFeather(T,{fetcher:async()=>new Response(asset),decodeImage:async()=>({width:1,height:1})});
 const place=new T.Group();place.scale.setScalar(1.75);place.position.set(.25,RUG_Y-loaded.bounds.min.y*1.75,.81);place.rotation.y=.66;
 place.add(loaded.model);room01.add(place);loaded.placement=place;
 const nav=makeRoomNavigation(T,{room:room01,exclude:[house,rug,place],sweptBounds:roomSweptBounds(T,groups)});
 const data=JSON.parse((await bytes('route-gait-patches.json')).toString());
 assert.ok(nav.safe({x:.25,z:.81}));
 assert.equal(planRoomRoute({x:.25,z:.81,yaw:.66},{x:2,z:-2.7},data,nav),null);
 const plan=planRoomRoute({x:.25,z:.81,yaw:.66},{x:0,z:2.4},data,nav);
 assert.ok(plan?.legs.length>=2);assert.ok(plan.error<=.18);
 const stage={dataset:{}},doc={hidden:false,addEventListener(){},removeEventListener(){}},
  motion={matches:false,addEventListener(){},removeEventListener(){}},win={addEventListener(){},removeEventListener(){}};
 const fetcher=async p=>new Response(await bytes(p));
 const route=await startRoomWalk({THREE:T,loaded,room:room01,house,rug,groups,renderer:{force:false},software:false,stage,doc,win,motion,fetcher});
 assert.ok(route);
 const v=new T.Vector3(),sole=[];
 place.updateMatrixWorld(true);
 for(const m of route.walk.skinMeshes.values())for(let i=0;i<m.geometry.attributes.position.count;i++){
  m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld);if(v.y<.105)sole.push([m,i]);
 }
 assert.ok(sole.length>50);
 let maxPen=0,maxRadius=0,frames=0;
 const sample=()=>{
  place.updateMatrixWorld(true);
  for(const [m,i] of sole){m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld);
   const ground=Math.hypot((v.x-.25)/1.78,(v.z-.81)/1.49)<=1?RUG_Y:FLOOR_Y;
   maxPen=Math.max(maxPen,ground-v.y);
  }
  for(const m of route.walk.skinMeshes.values())for(let i=0;i<m.geometry.attributes.position.count;i+=17){
   m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld);
   maxRadius=Math.max(maxRadius,Math.hypot(v.x-place.position.x,v.z-place.position.z));
  }
 };
 for(const goal of [{x:0,z:2.4},{x:.25,z:-.85},{x:-.5,z:2.7}]){
  assert.equal(route.moveTo(goal.x,goal.z),'沿安全路线走过去');
  let n=0;while(route.enabled&&n++<3000){route.advance(.05);frames++;if(frames%5===0)sample();}
  assert.equal(route.disposed,false);assert.equal(route.state,'stopped');
  assert.ok(Math.hypot(place.position.x-goal.x,place.position.z-goal.z)<=.18);
  assert.ok(place.position.y<RUG_Y); // on the lower wood floor
  route.moveTo(.25,.81);n=0;while(route.enabled&&n++<3000){route.advance(.05);frames++;if(frames%5===0)sample();}
  assert.ok(Math.hypot(place.position.x-.25,place.position.z-.81)<1e-7);
 }
 assert.ok(frames>500);assert.ok(maxPen<.001,'sole penetration '+maxPen);
 assert.ok(maxRadius<.75,'body envelope '+maxRadius);
 assert.equal(route.moveTo(0,2.4),'沿安全路线走过去');
 for(let i=0;i<20;i++)route.advance(.05);
 route.stop();let n=0;while(route.enabled&&n++<3000)route.advance(.05);
 assert.equal(route.state,'stopped');route.dispose();assert.equal(route.disposed,true);
});
