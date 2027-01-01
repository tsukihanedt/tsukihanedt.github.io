import test from 'node:test';
import assert from 'node:assert/strict';
import { initialDirectorState, decideSceneAction } from '../scene-director.mjs';

function world() {
  return {
    position: 'bed',
    routes: [
      {id:'b', from:'door', to:'desk', safe:true},
      {id:'a', from:'bed', to:'door', safe:true},
      {id:'c', from:'desk', to:'bed', safe:true}
    ],
    objects: {
      journal: {approach:'desk', state:{open:false}, actions:{
        open:{requires:{open:false}, ensures:{open:true}},
        close:{requires:{open:true}, ensures:{open:false}}
      }},
      lamp: {approach:'bed', state:{on:false}, actions:{
        on:{requires:{on:false}, ensures:{on:true}}
      }}
    }
  };
}
const intent = (id, objectId='journal', action='open') => ({id, objectId, action});
const step = (s,w,e) => decideSceneAction(s,w,e);
const complete = (s,w,extra={}) => step(s,w,{type:'completed', commandId:s.pending.id, ok:true, ...extra});

test('deterministic, immutable multi-edge route then interaction and next FIFO task', () => {
  const w = world(), s = initialDirectorState(), original = structuredClone({w,s});
  const e = {type:'enqueue',intents:[intent('1'),intent('2','lamp','on')]};
  const a = step(s,w,e);
  assert.deepEqual(step(s,w,e),a);
  assert.deepEqual({w,s},original);
  assert.equal(a.command.type,'move'); assert.equal(a.command.to,'door');
  w.position='door';
  const b = complete(a.state,w);
  assert.equal(b.command.to,'desk');
  w.position='desk';
  const c = complete(b.state,w);
  assert.equal(c.command.type,'interact'); assert.equal(c.command.action,'open');
  w.objects.journal.state.open=true;
  const d = complete(c.state,w);
  assert.equal(d.command.type,'move'); assert.equal(d.command.to,'bed');
  assert.equal(d.notices[0].type,'completed');
  w.position='bed';
  const f=complete(d.state,w);
  w.objects.lamp.state.on=true;
  const g=complete(f.state,w);
  assert.equal(g.state.phase,'idle'); assert.equal(g.command,null);
});

test('no teleport on missing route or unconfirmed arrival', () => {
  const w=world(); w.routes=[];
  const a=step(null,w,{type:'enqueue',intents:[intent('1')]});
  assert.equal(a.command,null); assert.equal(a.notices[0].type,'unreachable');
  const v=world(), b=step(null,v,{type:'enqueue',intents:[intent('2')]});
  const c=complete(b.state,v);
  assert.equal(c.command.type,'safe-stop'); assert.equal(c.notices[0].type,'arrival-unconfirmed');
  assert.equal(v.position,'bed');
});

test('interrupt waits for acknowledged safe stop; old completion cannot restart', () => {
  const w=world(), a=step(null,w,{type:'enqueue',intents:[intent('1'),intent('2','lamp','on')]});
  const b=step(a.state,w,{type:'interrupt',clear:false});
  assert.equal(b.command.type,'safe-stop'); assert.equal(b.command.cancelCommandId,a.command.id);
  const stale=step(b.state,w,{type:'completed',commandId:a.command.id,ok:true});
  assert.equal(stale.notices[0].type,'stale-completion');
  const c=complete(stale.state,w,{safe:true});
  assert.equal(c.state.phase,'paused');
  assert.equal(step(c.state,w,{type:'tick'}).command,null);
  const d=step(c.state,w,{type:'resume'});
  assert.equal(d.command.objectId,'lamp');
});

test('unsafe route triggers stop, failed stop requires explicit recovery', () => {
  const w=world(), a=step(null,w,{type:'enqueue',intents:[intent('1')]});
  w.routes[1].safe=false;
  const b=step(a.state,w,{type:'tick'});
  assert.equal(b.command.type,'safe-stop'); assert.equal(b.notices[0].type,'route-unsafe');
  const c=complete(b.state,w,{safe:false});
  assert.equal(c.state.phase,'fault');
  assert.equal(step(c.state,w,{type:'tick'}).command,null);
  const d=step(c.state,w,{type:'resume'});
  assert.equal(d.command.type,'safe-stop');
  assert.equal(complete(d.state,w,{safe:true}).state.phase,'paused');
});

test('needs ranked deterministically, user requests first, no repeat on persistent need', () => {
  const w=world(); w.position='bed';
  w.needs=[{...intent('z','lamp','on'),priority:2},{...intent('a','journal'),priority:1}];
  let a=step(null,w,{type:'enqueue',intents:[intent('user','lamp','on')]});
  assert.equal(a.command.type,'interact');
  w.objects.lamp.state.on=true;
  let b=complete(a.state,w);
  assert.equal(b.notices[0].type,'completed');
  assert.equal(b.command.type,'move'); // second lamp need rejected by its precondition
  assert.equal(b.notices[1].type,'precondition-failed');
  assert.equal(b.state.active.id,'need:a');
});

test('duplicate intents, unsafe environment and invalid effects', () => {
  const w=world(); w.position='bed'; w.motionSafe=false;
  let a=step(null,w,{type:'enqueue',intents:[intent('1','lamp','on'),intent('1','lamp','on')]});
  assert.equal(a.command,null); assert.equal(a.state.queue.length,1);
  w.motionSafe=true;
  let b=step(a.state,w,{type:'tick'});
  assert.equal(b.command.type,'interact');
  let c=complete(b.state,w);
  assert.equal(c.command.type,'safe-stop'); assert.equal(c.notices[0].type,'effect-unconfirmed');
});

test('unsafe motion during interaction stops rather than continuing', () => {
  const w=world(), a=step(null,w,{type:'enqueue',intents:[intent('1','lamp','on')]});
  w.motionSafe=false;
  const b=step(a.state,w,{type:'tick'});
  assert.equal(b.command.type,'safe-stop'); assert.equal(b.notices[0].type,'unsafe-motion');
});
