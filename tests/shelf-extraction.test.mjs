import test from 'node:test';
import assert from 'node:assert/strict';
import {createShelfExtraction} from '../shelf-extraction.mjs';

test('one book slides out before opening and returns after closing',()=>{
 const poses=[],opens=[];
 const c=createShelfExtraction({pose:(...x)=>poses.push(x),open:n=>{opens.push(n);return true},duration:100});
 assert.equal(c.begin(1,0),true);assert.equal(c.begin(2,5),false);
 c.tick(50);assert.equal(c.amount,.5);assert.deepEqual(opens,[]);
 c.tick(100);assert.equal(c.state,'reading');assert.deepEqual(opens,[1]);
 c.close(120);c.tick(170);assert.equal(c.amount,.5);c.tick(220);
 assert.equal(c.state,'shelved');assert.deepEqual(poses.at(-1),[1,0]);
});
test('reduced motion and blocked opens do not leave books displaced',()=>{
 let ok=true,opened=0;
 const c=createShelfExtraction({pose(){},open(){opened++;return false},enabled:()=>ok,reduced:()=>true,duration:100});
 assert.equal(c.begin(0,0),true);assert.equal(opened,1);c.tick(200);
 assert.equal(c.state,'shelved');ok=false;assert.equal(c.begin(2,300),false);
 assert.equal(c.begin(9,300),false);
});
test('cancel while pulling and reset are reversible',()=>{
 const c=createShelfExtraction({pose(){},open(){throw Error('must not open')},duration:100});
 c.begin(2,0);c.tick(50);c.close(50);c.tick(150);assert.equal(c.state,'shelved');
 c.begin(0,200);c.tick(230);c.reset();assert.equal(c.amount,0);assert.equal(c.book,null);
});
