import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {sha256Hex} from '../sha256-fallback.mjs';
import {loadStaticMoonFeather} from '../static-avatar-adapter.mjs';
import * as T from '../three.module.min.js';
const hash=b=>createHash('sha256').update(b).digest('hex');
test('SHA fallback agrees with native hashes across block boundaries',()=>{
 for(const n of [0,1,55,56,63,64,65,1024,10000]){
  const b=Uint8Array.from({length:n},(_,i)=>(i*37+11)&255);assert.equal(sha256Hex(b),hash(b));
 }
});
test('original GLB hash and streamed loading preserve the original model',async()=>{
 const bytes=await readFile(new URL('../moonfeather-neutral-standing.glb',import.meta.url));
 assert.equal(sha256Hex(bytes),'34a904b1ce84b14123dd89fe194a741f560b99c1c2f5c91df3e52dafdc3a91e9');
 let progress=0;
 const r=await loadStaticMoonFeather(T,{fetcher:async()=>new Response(bytes),decodeImage:async()=>({width:1,height:1}),onProgress:(n,total)=>{assert.ok(n>=progress&&n<=total);progress=n;}});
 assert.equal(progress,bytes.length);assert.equal(r.hash,hash(bytes));assert.ok(r.bounds.max.y>1);
});
test('truncated model is rejected instead of displaying an empty room',async()=>{
 await assert.rejects(loadStaticMoonFeather(T,{fetcher:async()=>new Response(new Uint8Array(20))}),/file size/);
});
