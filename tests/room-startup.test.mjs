import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const source=await readFile(new URL('../room-startup.js',import.meta.url),'utf8');
function setup(){
 class El extends EventTarget{
  constructor(){super();this.inert=false;this.hidden=false;this.dataset={};this.attrs={};this.children=[];this.textContent='';}
  setAttribute(k,v){this.attrs[k]=v;}
 }
 const stage=new El(),overlay=new El(),message=new El(),retry=new El(),canvas=new El(),button=new El(),originalInert=new El();
 canvas.id='scene';originalInert.inert=true;retry.hidden=true;stage.children=[canvas,button,originalInert,overlay];
 const els={stage,scene:canvas,loading:overlay,'loading-message':message,'loading-retry':retry};
 const win=new EventTarget();let timer,cleared=false,reloaded=false;
 win.location={reload:()=>{reloaded=true;}};
 runInNewContext(source,{document:{getElementById:id=>els[id]},window:win,
  setTimeout:fn=>{timer=fn;return 1;},clearTimeout:()=>{cleared=true;}});
 return {stage,overlay,message,retry,canvas,button,originalInert,win,replaceCanvas:el=>{els.scene=el;},timeout:()=>timer(),get cleared(){return cleared},get reloaded(){return reloaded}};
}
test('room stays covered and inert until the first complete model frame',()=>{
 const x=setup();assert.equal(x.overlay.hidden,false);assert.equal(x.canvas.inert,true);assert.equal(x.stage.dataset.startup,'loading');
 x.win.dispatchEvent(new Event('moon-room-ready'));
 assert.equal(x.overlay.hidden,true);assert.equal(x.canvas.inert,false);assert.equal(x.button.inert,false);assert.equal(x.originalInert.inert,true);
 assert.equal(x.stage.attrs['aria-busy'],'false');assert.equal(x.cleared,true);
});
test('a failed model never reveals an empty room; retry reloads',()=>{
 const x=setup();x.win.dispatchEvent(new Event('moon-room-load-error'));
 assert.equal(x.stage.dataset.startup,'failed');assert.equal(x.overlay.hidden,false);assert.equal(x.retry.hidden,false);
 x.win.dispatchEvent(new Event('moon-room-ready'));assert.equal(x.overlay.hidden,false);
 x.retry.dispatchEvent(new Event('click'));assert.equal(x.reloaded,true);
});
test('slow loads remain covered but offer retry; eventual success still works',()=>{
 const x=setup();x.timeout();assert.equal(x.retry.hidden,false);assert.equal(x.overlay.hidden,false);
 x.win.dispatchEvent(new Event('moon-room-ready'));assert.equal(x.overlay.hidden,true);
});

test('software-renderer replacement is released when the room becomes ready',()=>{
 const x=setup(),replacement={inert:true};
 x.replaceCanvas(replacement);x.win.dispatchEvent(new Event('moon-room-ready'));
 assert.equal(replacement.inert,false);assert.equal(x.overlay.hidden,true);
});
