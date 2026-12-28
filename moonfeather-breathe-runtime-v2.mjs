// Actual approved MoonFeather primary skeletal Breathe loop (not cloth/hair physics).
// Strict hash pin + transactional bind. Static artifact remains untouched on every failure.
const MODEL_HASH='34a904b1ce84b14123dd89fe194a741f560b99c1c2f5c91df3e52dafdc3a91e9';
const DATA_HASH='581dd60f53ebcf517720933d4b2a84cd3dc1a4f64cb07a37cb866c6eeae7cdca';
const DATA_BYTES=600693, SOURCE='bdc82803e495973707eab6b14441ec4ca2c4e861fb0e4274cc8b5c1ab16f519d';
const TRACKS=['Spine','Chest','Head','Clavicle.L','Clavicle.R'];
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const finite=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite);
const unit=q=>finite(q,4)&&Math.abs(Math.hypot(...q)-1)<1e-5;
const nearQ=(a,b)=>Math.abs(a.reduce((v,x,i)=>v+x*b[i],0))>1-1e-7;
function fail(msg){throw Error(msg)}
// Pure preflight: exported for independent QA; it cannot modify the scene.
export function validateBreatheDataAgainstModel(staticResult,data){
 if(staticResult.hash!==MODEL_HASH||!staticResult.model)fail('wrong static avatar, breathing patch refused');
 const {model}=staticResult;
 if(!data||data.schema!=='MoonFeatherStaticBreatheSkin1'||data.staticSha!==MODEL_HASH||data.source_sha!==SOURCE||data.action!=='Motion.Dressed.Idle.Breathe / exact primary delta rebase')fail('wrong breathing data contract');
 if(!Array.isArray(data.times)||data.times.length!==13||data.times.some((x,i)=>!Number.isFinite(x)||Math.abs(x-i/4)>1e-12))fail('bad Breathe time samples');
 if(!Array.isArray(data.bones)||data.bones.length!==87)fail('wrong source deform skeleton');
 const bmap=new Map();
 for(const n of data.bones){
  if(!n||typeof n.n!=='string'||!n.n||bmap.has(n.n)||!finite(n.p,3)||!unit(n.q)||!finite(n.s,3)||n.s.some(x=>x<=0)||!(n.parent===null||bmap.has(n.parent)))fail('invalid source bone hierarchy or transform');
  bmap.set(n.n,n);
 }
 if(!data.tracks||Object.keys(data.tracks).length!==TRACKS.length||TRACKS.some(n=>!Object.prototype.hasOwnProperty.call(data.tracks,n)))fail('wrong primary Breathe track set');
 for(const n of TRACKS){
  const qs=data.tracks[n],b=bmap.get(n);
  if(!b||!Array.isArray(qs)||qs.length!==data.times.length||!qs.every(unit)||!nearQ(qs[0],b.q)||!nearQ(qs.at(-1),b.q))fail('invalid Breathe track '+n);
 }
 if(!data.parts||Object.keys(data.parts).length!==22||model.children.length!==17)fail('wrong visible primitive contract');
 const seen=new Set(),pending=[];
 for(const group of model.children){
  if(group.isBone||!group.isGroup)fail('already bound or unexpected static hierarchy');
  const surfaces=group.children;
  if(!surfaces.length||surfaces.some(o=>!o.isMesh||o.isSkinnedMesh||!o.geometry?.attributes?.position))fail('wrong static surface');
  for(let k=0;k<surfaces.length;k++){
   const old=surfaces[k],key=group.name+'/'+k,p=data.parts[key];
   if(!p||seen.has(key)||!Number.isInteger(p.count)||p.count!==old.geometry.attributes.position.count||typeof p.j!=='string'||typeof p.w!=='string')fail('wrong skin data '+key);
   seen.add(key);
   const j=decode(p.j),bytes=decode(p.w);
   if(j.length!==p.count*4||bytes.length!==p.count*8)fail('bad skin byte arrays '+key);
   const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),w=new Uint16Array(p.count*4);
   for(let i=0;i<p.count;i++){let sum=0;for(let k=0;k<4;k++){const idx=i*4+k;if(j[idx]>=data.bones.length)fail('joint outside data');w[idx]=dv.getUint16(idx*2,true);sum+=w[idx]}if(sum!==65535)fail('bad normalized weights')}
   pending.push({group,old,key,j,w,index:k});
  }
 }
 if(pending.length!==22||seen.size!==Object.keys(data.parts).length)fail('wrong number of primitives');
 return pending;
}
export async function attachMoonFeatherBreathe(T,staticResult,{dataBytes=null,url='./assets/moonfeather-breathe-data.json',fetcher=fetch,renderer=null,software=false,stage=null,startPaused=false,gazeActive=false}={}){
 if(staticResult.hash!==MODEL_HASH)fail('wrong static avatar, breathing patch refused');
 if(gazeActive||['loading','ready'].includes(stage?.dataset.gaze))fail('unverified gaze + Breathe combination refused');
 let bytes=dataBytes;
 if(!bytes){const response=await fetcher(url);if(!response.ok)fail('breathing data missing');bytes=await response.arrayBuffer()}
 if(!(bytes instanceof ArrayBuffer)&&!ArrayBuffer.isView(bytes))fail('breathing data must be exact bytes');
 if(bytes.byteLength!==DATA_BYTES)fail('breathing data size mismatch');
 const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');
 if(digest!==DATA_HASH)fail('breathing data failed exact SHA');
 const data=JSON.parse(new TextDecoder().decode(bytes)),pending=validateBreatheDataAgainstModel(staticResult,data);
 const {model}=staticResult,bm=new Map(),bones=[],roots=[],prepared=[],skinMeshes=new Map(),originalChildren=new Map();
 let skeleton=null,mixer=null,clip=null,action=null,enabled=!startPaused,disposed=false;
 const priorStage=stage?.dataset.avatarIdle;
 const restore=(runtimeFailure=false)=>{
  if(disposed)return;disposed=true;enabled=false;
  try{mixer?.stopAllAction();mixer?.uncacheRoot(model)}catch{}
  for(const entry of prepared){entry.mesh?.removeFromParent();entry.geometry?.dispose()}
  for(const root of roots)root.removeFromParent();
  for(const [group,children] of originalChildren){
   for(const c of children){if(c.parent!==group)group.add(c);}
   // Restore original ordering and object identity after removing only our new meshes.
   group.children.sort((a,b)=>children.indexOf(a)-children.indexOf(b));
  }
  skeleton?.dispose();model.updateMatrixWorld(true);
  if(stage){if(runtimeFailure)stage.dataset.avatarIdle='static-fallback';else if(priorStage===undefined)delete stage.dataset.avatarIdle;else stage.dataset.avatarIdle=priorStage}
  if(software&&renderer)renderer.force=true;
 };
 try{
  // Detached construction; no old mesh replaced before every binding and track is ready.
  for(const n of data.bones){const b=new T.Bone();b.name=n.n;b.position.fromArray(n.p);b.quaternion.fromArray(n.q).normalize();b.scale.fromArray(n.s);if(n.parent)bm.get(n.parent).add(b);else roots.push(b);bm.set(n.n,b);bones.push(b);}
  const tracks=TRACKS.map(n=>new T.QuaternionKeyframeTrack(bm.get(n).uuid+'.quaternion',data.times,data.tracks[n].flat()));
  clip=new T.AnimationClip('MoonFeather • Breathe (primary only)',data.times.at(-1),tracks);
  if(!clip.validate())fail('invalid AnimationClip');
  model.updateMatrixWorld(true);
  for(const item of pending){
   if(!originalChildren.has(item.group))originalChildren.set(item.group,item.group.children.slice());
   const entry={...item,bind:item.old.matrixWorld.clone(),geometry:null,mesh:null};prepared.push(entry);
   const g=item.old.geometry.clone();entry.geometry=g;g.setAttribute('skinIndex',new T.Uint8BufferAttribute(item.j,4));g.setAttribute('skinWeight',new T.Uint16BufferAttribute(item.w,4,true));
   const old=item.old,mesh=new T.SkinnedMesh(g,old.material);entry.mesh=mesh;
   mesh.name=old.name;mesh.position.copy(old.position);mesh.quaternion.copy(old.quaternion);mesh.scale.copy(old.scale);mesh.matrix.copy(old.matrix);mesh.matrixAutoUpdate=old.matrixAutoUpdate;mesh.visible=old.visible;mesh.castShadow=old.castShadow;mesh.receiveShadow=old.receiveShadow;mesh.renderOrder=old.renderOrder;mesh.layers.mask=old.layers.mask;mesh.userData={...old.userData};mesh.frustumCulled=false;
  }
  // Add only newly built skeleton, then bind each detached skinned mesh to exact original world matrix.
  for(const b of roots)model.add(b);
  model.updateMatrixWorld(true);skeleton=new T.Skeleton(bones);skeleton.calculateInverses();
  for(const entry of prepared){entry.mesh.bind(skeleton,entry.bind);skinMeshes.set(entry.key,entry.mesh);}
  mixer=new T.AnimationMixer(model);action=mixer.clipAction(clip);action.setLoop(T.LoopRepeat,Infinity);
  if(enabled){action.play();mixer.setTime(0);}
  // Commit replacements only when all items are constructed and bound.
  for(const e of prepared){e.group.add(e.mesh);e.group.remove(e.old);const k=e.group.children.indexOf(e.mesh);e.group.children.splice(k,1);e.group.children.splice(e.index,0,e.mesh);}
  model.updateMatrixWorld(true);
  for(const e of prepared){e.mesh.computeBoundingSphere();e.mesh.boundingSphere.radius+=.02;}
 }catch(e){restore(true);throw e}
 const reset=()=>{if(disposed)return;enabled=false;mixer.stopAllAction();for(const n of data.bones){const b=bm.get(n.n);b.position.fromArray(n.p);b.quaternion.fromArray(n.q).normalize();b.scale.fromArray(n.s);}model.updateMatrixWorld(true);if(stage)stage.dataset.avatarIdle='paused-neutral';if(software&&renderer)renderer.force=true;};
 const update=(fn)=>{if(disposed)return;try{fn();model.updateMatrixWorld(true);if(software&&renderer)renderer.force=true;}catch(e){restore(true);throw e}};
 const controller={
  tick(dt){if(disposed||!enabled||!Number.isFinite(dt)||dt<0)return;update(()=>mixer.update(Math.min(dt,.1)));},
  setEnabled(v){v=!!v;if(disposed||v===enabled)return;enabled=v;if(!v){reset();if(stage)stage.dataset.avatarIdle='paused-neutral';}else{update(()=>{action.reset().play();mixer.setTime(0)});if(stage)stage.dataset.avatarIdle='breathe';}},
  setTime(t){if(disposed||!Number.isFinite(t))return;update(()=>mixer.setTime(t));},
  reset,dispose:()=>restore(false),get enabled(){return enabled},get disposed(){return disposed},skeleton,skinMeshes,mixer,clip,action,bones:bm
 };
 if(stage)stage.dataset.avatarIdle=enabled?'breathe':'paused-neutral';
 if(software&&renderer)renderer.force=true;
 return controller;
}
