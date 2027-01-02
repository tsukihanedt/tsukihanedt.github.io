import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#x27;");
test('standalone library contains all chapters without WebGL or JavaScript',async()=>{
 const index=await read('bookshelf.html');
 for(const [json,html] of [['novel-story.json','read-dragon.html'],['novel-sequel.json','read-tide.html'],['novel-series3.json','read-north.html']]){
  const b=JSON.parse(await read(json)),page=await read(html);
  assert.ok(index.includes('href="'+html+'"'));assert.ok(page.includes('<h1>'+esc(b.title)+'</h1>'));
  assert.ok(!page.includes('<script'));assert.ok(!page.includes('webgl'));
  b.chapters.forEach((c,i)=>{
   assert.ok(page.includes('id="chapter-'+(i+1)+'"'));
   for(const p of c.body.split(/\n+/).map(x=>x.trim()).filter(Boolean))
    assert.ok(page.includes('<p>'+esc(p)+'</p>'),html+' chapter '+(i+1));
  });
 }
});
