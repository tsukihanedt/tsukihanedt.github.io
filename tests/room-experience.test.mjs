import test from 'node:test';
import assert from 'node:assert/strict';
import {roomModes,nearestVolume,createWalkIntro} from '../room-experience.mjs';

test('ordinary homepage enables walking; explicit experiments remain exclusive',()=>{
 assert.equal(roomModes('').roomWalkRequested,true);
 assert.equal(roomModes('?build=shelf3').routeRequested,true);
 assert.equal(roomModes('?roomwalk=0').routeRequested,false);
 assert.equal(roomModes('?face=1').faceRequested,true);
 assert.equal(roomModes('?face=1').roomWalkRequested,false);
 assert.equal(roomModes('?roomwalk=1&face=1').previewConflict,true);
});
test('shelf selection chooses the nearest actual visible spine',()=>{
 assert.equal(nearestVolume([{x:10,y:10},{x:50,y:20},null],48,21),1);
 assert.equal(nearestVolume([null,{x:NaN,y:0}],0,0),-1);
});
test('intro walks out and returns once, without interrupting user control',()=>{
 let seen=false, calls=[],route={enabled:false,moveTo(x,z){calls.push([x,z]);this.enabled=true;},stop(){calls.push('stop');this.enabled=false;}};
 const c=createWalkIntro({seen:()=>seen,remember:()=>{seen=true}});
 c.tick(0,route,true);c.tick(999,route,true);assert.equal(calls.length,0);
 c.tick(1000,route,true);assert.deepEqual(calls,[[0,2.4]]);
 route.enabled=false;c.tick(2000,route,true);c.tick(3100,route,true);
 assert.deepEqual(calls,[[0,2.4],[.25,.81]]);
 route.enabled=false;c.tick(4000,route,true);assert.equal(c.state,'done');
 const other=createWalkIntro();other.tick(0,route,true);other.tick(1000,route,true);
 other.cancel();assert.equal(calls.at(-1),'stop');other.tick(9999,route,true);assert.equal(other.state,'done');
});
test('reduced motion and input prevent automatic movement',()=>{
 let n=0;const route={moveTo(){n++},enabled:false};
 const c=createWalkIntro({reduced:()=>true});c.tick(0,route,true);c.tick(3000,route,true);
 assert.equal(n,0);assert.equal(c.state,'done');
});
