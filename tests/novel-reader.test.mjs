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
