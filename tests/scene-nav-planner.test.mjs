import test from 'node:test';
import assert from 'node:assert/strict';
import {createSceneNavigator,segmentRectDistance} from '../scene-nav-planner.mjs';
const bounds={minX:0,maxX:6,minZ:0,maxZ:6};
const block={minX:2.5,maxX:3.5,minZ:1.5,maxZ:4.5};
const p=(x,z)=>({x,z});
const nav=(obstacles=[block],radius=.25)=>createSceneNavigator({bounds,obstacles,radius,step:.15});
test('segment clearance detects crossings and corner grazes between endpoints',()=>{
  assert.equal(segmentRectDistance(p(1,3),p(5,3),block),0);
  assert.equal(segmentRectDistance(p(1,1),p(5,1),block),.5);
  assert.ok(Math.abs(segmentRectDistance(p(2,1),p(2,1),block)-Math.SQRT1_2)<1e-9);
});
test('routes around furniture deterministically with continuous clearance',()=>{
  const n=nav(),r=n.plan(p(1,3),p(5,3));
  assert.equal(r.ok,true);assert.ok(r.points.length>=3);assert.ok(r.length>4);
  assert.deepEqual(r,n.plan(p(1,3),p(5,3)));
  for(let i=1;i<r.points.length;i++)assert.ok(n.visible(r.points[i-1],r.points[i]));
});
test('rejects unsafe endpoints, walls and gaps too narrow for body envelope',()=>{
  const wall={minX:2.8,maxX:3.2,minZ:0,maxZ:6};
  assert.equal(nav([wall]).plan(p(1,3),p(5,3)).ok,false);
  assert.equal(nav().plan(p(3,3),p(5,3)).reason,'unsafe-endpoint');
  assert.equal(nav().safe(p(.1,2)),false);
  const gap=[{minX:2.8,maxX:3.2,minZ:0,maxZ:2.8},{minX:2.8,maxX:3.2,minZ:3.2,maxZ:6}];
  assert.equal(nav(gap).plan(p(1,3),p(5,3)).ok,false);
});
test('direct route and immutable obstacle snapshot',()=>{
  const input=[{...block}],n=nav(input);input[0].minX=0;
  assert.equal(n.safe(p(1,3)),true);
  const r=n.plan(p(1,1),p(2,1));assert.equal(r.ok,true);assert.equal(r.length,1);
});
test('reject invalid configurations',()=>{
  assert.throws(()=>createSceneNavigator({bounds,radius:-1}),TypeError);
  assert.throws(()=>segmentRectDistance(p(NaN,0),p(1,1),block),TypeError);
});

test('Three scene snapshot excludes avatar and rug, preserves furniture and swept bounds',async()=>{
  const T=await import('../three.module.min.js');
  const {snapshotSceneNavigation}=await import('../scene-nav-snapshot.mjs');
  const room=new T.Group(),avatar=new T.Group(),rug=new T.Group(),table=new T.Mesh(new T.BoxGeometry(1,1,1));
  const body=new T.Mesh(new T.BoxGeometry(1,2,1)),carpet=new T.Mesh(new T.BoxGeometry(3,.03,3));
  avatar.add(body);rug.add(carpet);table.position.set(3,.5,3);room.add(avatar,rug,table);
  const swept={minX:4,maxX:4.5,minZ:2,maxZ:4};
  const {navigator:n,obstacles}=snapshotSceneNavigation(T,{room,exclude:[avatar,rug],bounds,radius:.25,sweptBounds:[swept]});
  assert.equal(obstacles.length,2);
  assert.equal(n.safe(p(3,3)),false);assert.equal(n.safe(p(4.25,3)),false);
  assert.equal(n.safe(p(1,1)),true);
});
