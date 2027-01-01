import test from 'node:test';
import assert from 'node:assert/strict';
import {handleDirectorRequest} from '../scene-director-worker.mjs';
const origin='https://tsukihanedt.github.io';
const req=(body,headers={})=>new Request('https://example.test/decide',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
test('stateless handler returns the same decision for identical input',async()=>{
 const input={observation:{position:'desk',routes:[],objects:{lamp:{approach:'desk',state:{on:false},actions:{on:{requires:{on:false},ensures:{on:true}}}}}},event:{type:'enqueue',intents:[{id:'lamp-1',objectId:'lamp',action:'on'}]}};
 const a=await handleDirectorRequest(req(input)),b=await handleDirectorRequest(req(input));
 assert.equal(a.status,200);assert.equal(a.headers.get('Access-Control-Allow-Origin'),origin);
 assert.deepEqual(await a.json(),await b.json());
});
test('rejects unrelated origins, methods, malformed state and oversized payload',async()=>{
 assert.equal((await handleDirectorRequest(req({}, {Origin:'https://other.test'}))).status,403);
 assert.equal((await handleDirectorRequest(new Request('https://example.test/decide'))).status,405);
 assert.equal((await handleDirectorRequest(req({observation:{},state:{}}))).status,400);
 assert.equal((await handleDirectorRequest(req({observation:{padding:'x'.repeat(70000)}}))).status,413);
});
test('preflight and health are explicit',async()=>{
 const p=await handleDirectorRequest(new Request('https://example.test/decide',{method:'OPTIONS',headers:{Origin:origin}}));
 assert.equal(p.status,204);
 assert.equal((await handleDirectorRequest(new Request('https://example.test/health'))).status,200);
});
