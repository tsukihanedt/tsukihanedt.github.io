import test from 'node:test';
import assert from 'node:assert/strict';
import { paginateChapter, createNovelReader } from '../novel-reader.mjs';

test('pagination preserves all non-whitespace text and advances', () => {
  const body = ('山路上的风吹过书页。\n').repeat(240);
  for (const limit of [500, 900]) {
    const pages = paginateChapter(body, limit);
    assert.ok(pages.length > 1);
    assert.equal(pages.map(p => p.text).join('').replace(/\s/g,''), body.replace(/\s/g,''));
    pages.forEach((p,i) => {
      assert.ok(p.end > p.start && p.text.length <= limit);
      if (i) assert.equal(p.start, pages[i-1].end);
    });
  }
});

test('reader navigation, saved position and responsive reflow', async () => {
  class Element extends EventTarget {
    constructor(){super();this.children=[];this.open=false;this.value='';this.nodes={};}
    querySelector(s){return this.nodes[s]??=new Element();}
    replaceChildren(...x){this.children=x;}
    append(...x){this.children.push(...x);}
    focus(){}
    showModal(){this.open=true;}
    close(){this.open=false;this.dispatchEvent(new Event('close'));}
  }
  const dialog=new Element(), media=new EventTarget(), store={};
  media.matches=false;
  globalThis.document={createElement:()=>new Element()};
  globalThis.matchMedia=()=>media;
  globalThis.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=v};
  globalThis.fetch=async()=>({ok:true,json:async()=>({chapters:[
    {title:'第一章',body:('山路上的风吹过书页。\n').repeat(240)},
    {title:'第二章',body:('海边的书店还亮着灯。\n').repeat(150)}
  ]})});
  const el=id=>dialog.querySelector('#novel-'+id);
  const reader=createNovelReader({dialog});await reader.open();
  assert.equal(el('page').children[0].textContent,'第一章');
  const first=el('progress').textContent;
  el('next').dispatchEvent(new Event('click'));
  const second=el('progress').textContent;assert.notEqual(first,second);
  dialog.close();await reader.open();assert.equal(el('progress').textContent,second);
  el('chapter').value='1';el('chapter').dispatchEvent(new Event('change'));
  assert.equal(el('page').children[0].textContent,'第二章');
  media.matches=true;media.dispatchEvent(new Event('change'));
  assert.equal(el('page').children[0].textContent,'第二章');
  el('prev').dispatchEvent(new Event('click'));
  assert.equal(el('page').children[0].textContent,'第一章');
  dialog.close();const reopened=createNovelReader({dialog});await reopened.open();
  assert.equal(el('page').children[0].textContent,'第一章');
});

test('room novel tag is initialized before its first top-level use', async () => {
  const { readFile } = await import('node:fs/promises');
  const { runInNewContext } = await import('node:vm');
  const source = await readFile(new URL('../room.js', import.meta.url), 'utf8');
  // Execute the top-level declarations and listener registration in source order:
  // this reproduces the temporal-dead-zone failure without requiring WebGL.
  const statements=source.split('\n').filter(l=>/^const novel(?:Dialog|Tag)=|^novelTag\.addEventListener/.test(l));
  assert.equal(statements.length,3);
  assert.doesNotThrow(()=>runInNewContext(statements.join('\n'), {
    document:{querySelector:()=>({addEventListener(){}})},
    novelReader:{open(){}}
  }));
});

test('both volumes have independent progress and readable complete chapters', async () => {
  const { readFile } = await import('node:fs/promises');
  const books = await Promise.all(['novel-story.json','novel-sequel.json','novel-series3.json'].map(async p=>JSON.parse(await readFile(new URL('../'+p,import.meta.url),'utf8'))));
  assert.equal(books[0].chapters.length,9);
  assert.equal(books[1].chapters.length,19);
  assert.equal(books[2].chapters.length,1);
  const han=books[1].chapters.map(c=>c.body).join('').match(/[\u4e00-\u9fff]/g).length;
  assert.ok(han>=30000);
  for(const b of books)for(const c of b.chapters)for(const size of [500,900]){
    const pages=paginateChapter(c.body,size);
    assert.equal(pages.map(p=>p.text).join('').replace(/\s/g,''),c.body.replace(/\s/g,''));
  }
  class El extends EventTarget{
    constructor(){super();this.nodes={};this.children=[];this.open=false;this.value='';}
    querySelector(s){return this.nodes[s]??=new El();}
    replaceChildren(...x){this.children=x;}
    append(...x){this.children.push(...x);}
    focus(){} showModal(){this.open=true;}
    close(){this.open=false;this.dispatchEvent(new Event('close'));}
  }
  const dialog=new El(), media=new EventTarget(), store={};media.matches=false;
  globalThis.document={createElement:()=>new El()};globalThis.matchMedia=()=>media;
  globalThis.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=v};
  globalThis.fetch=async url=>({ok:true,json:async()=>books[url.includes('series3')?2:url.includes('sequel')?1:0]});
  const el=id=>dialog.querySelector('#novel-'+id);
  const reader=createNovelReader({dialog});await reader.open(1);
  assert.equal(el('title').textContent,'潮汐不替人保密');
  el('chapter').value='18';el('chapter').dispatchEvent(new Event('change'));
  assert.equal(el('page').children[0].textContent,books[1].chapters[18].title);
  el('volume').value='0';el('volume').dispatchEvent(new Event('change'));await new Promise(r=>setTimeout(r,0));
  assert.equal(el('title').textContent,'屠龙勇士与龙私奔');
  el('volume').value='1';el('volume').dispatchEvent(new Event('change'));await new Promise(r=>setTimeout(r,0));
  assert.equal(el('page').children[0].textContent,books[1].chapters[18].title);
  el('volume').value='2';el('volume').dispatchEvent(new Event('change'));await new Promise(r=>setTimeout(r,0));
  assert.equal(el('title').textContent,'潮汐以北');
  assert.equal(el('page').children[0].textContent,books[2].chapters[0].title);
  dialog.close();await reader.open(0);
  assert.equal(el('page').children[0].textContent,books[0].chapters[0].title);
});
