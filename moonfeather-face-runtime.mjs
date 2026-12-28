// Isolated optional face presets. Exact approved GLB + sparse evaluated source deltas.
// No deformation to neutral, no skeleton/eye/wardrobe modifications; reset restores original geometry.
const STATIC='34a904b1ce84b14123dd89fe194a741f560b99c1c2f5c91df3e52dafdc3a91e9';
const DATA='7d0eb2d6cbb8cabbdd88f26e91941544a815ebed20afeb8d68e82066e38be710';
const SOURCE='bdc82803e495973707eab6b14441ec4ca2c4e861fb0e4274cc8b5c1ab16f519d';
export const FACE_PRESETS=['smile','surprise','quizzical','concern','a','i','u','e','o'];
const spec={'MoonFeather_Part_09/1':[2941,2941,3976,323],'MoonFeather_Part_09/2':[23,24,17,24],'MoonFeather_Part_09/3':[98,99,111,99]};
function bytes(s){if(typeof s!=='string'||s.length%4)throw Error('Invalid face sample');const a=atob(s),b=new Uint8Array(a.length);for(let i=0;i<a.length;i++)b[i]=a.charCodeAt(i);return b.buffer}
function decoded(s,C,len){const b=bytes(s);if(b.byteLength!==len*C.BYTES_PER_ELEMENT)throw Error('Face sample size');const a=new C(b);if(C===Float32Array&&a.some(x=>!Number.isFinite(x)))throw Error('Nonfinite face sample');return a}
async function hash(b){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('')}
export async function attachMoonFeatherFace(T,r,{dataBytes=null,url='./moonfeather-face-data.json',fetcher=fetch,stage=null,renderer=null,software=false,gazeActive=false,idleActive=false}={}){
 if(!r?.model||r.hash!==STATIC||gazeActive||idleActive||stage?.dataset?.gaze==='ready'||stage?.dataset?.avatarIdle==='breathe'||r.model.userData.facePreview)throw Error('Face preview requires isolated approved static avatar');
 const b=dataBytes??await (async()=>{const x=await fetcher(url);if(!x.ok)throw Error('Face data unavailable');return x.arrayBuffer()})();
 if(b.byteLength!==558338||await hash(b)!==DATA)throw Error('Face data hash mismatch');
 const d=JSON.parse(new TextDecoder().decode(b));if(d.schema!=='MoonFeatherFacePresets1'||d.staticSha!==STATIC||d.sourceSha!==SOURCE||JSON.stringify(d.levels)!=='[0.25,0.5,0.75,1]'||JSON.stringify(Object.keys(d.presets))!==JSON.stringify(FACE_PRESETS)||JSON.stringify(Object.keys(d.parts))!==JSON.stringify(Object.keys(spec)))throw Error('Face data contract');
 let disposed=false,current='neutral';const parts=[];const group=r.model.getObjectByName('MoonFeather_Part_09');if(!group||group.children.length!==4||group.children.some(m=>!m.isMesh||m.isSkinnedMesh))throw Error('Face mesh layout mismatch');
 try{
  for(const[key,p]of Object.entries(d.parts)){
   const i=Number(key.split('/')[1]),m=group.children[i],g=m.geometry,[baseCount,count,triCount,sparse]=spec[key];if(p.baseCount!==baseCount||p.count!==count||g.attributes.position.count!==baseCount||g.index?.count!==triCount*3)throw Error('Face geometry count mismatch');
   const vm=decoded(p.vertexMap,Uint16Array,count),ix=decoded(p.activeIndex,Uint16Array,triCount*3),id=decoded(p.indices,Uint16Array,sparse);
   if(vm.some((v,j)=>v>=baseCount||(j<baseCount&&v!==j))||ix.some((v,j)=>v>=count||vm[v]!==g.index.getX(j))||id.some((v,j)=>v>=count||(j&&id[j-1]>=v)))throw Error('Face corner map mismatch');
   const samples={};for(const n of FACE_PRESETS){const q=p.samples[n],ps=decoded(q.p,Float32Array,4*sparse*3),ns=decoded(q.n,Float32Array,4*sparse*3);if(ps.some(x=>Math.abs(x)>.01)||ns.some(x=>Math.abs(x)>1.3))throw Error('Face displacement bound');samples[n]={ps,ns};}
   const clone=new T.BufferGeometry();for(const [name,a]of Object.entries(g.attributes)){if(a.count!==baseCount||a.isInterleavedBufferAttribute)throw Error('Unsupported face attributes');const arr=new a.array.constructor(count*a.itemSize);for(let j=0;j<count;j++)arr.set(a.array.subarray(vm[j]*a.itemSize,(vm[j]+1)*a.itemSize),j*a.itemSize);clone.setAttribute(name,new T.BufferAttribute(arr,a.itemSize,a.normalized));}
   clone.setIndex(new T.BufferAttribute(ix,1));clone.computeBoundingBox();clone.computeBoundingSphere();const p0=clone.attributes.position.array.slice(),n0=clone.attributes.normal.array.slice();parts.push({key,m,g,clone,p0,n0,id,samples});
  }
 }catch(e){for(const p of parts)p.clone.dispose();throw e}
 function invalidate(){if(software&&renderer)renderer.force=true}
 function reset(){for(const p of parts)p.m.geometry=p.g;current='neutral';if(stage)stage.dataset.facePose='neutral';invalidate()}
 function setPreset(name='neutral',strength=1){if(disposed)throw Error('Face preview disposed');if(name==='neutral'||strength===0){reset();return}if(!FACE_PRESETS.includes(name)||!Number.isFinite(strength)||strength<0||strength>1)throw Error('Unknown face preset or strength');
  const scaled=strength*4,lo=Math.floor(scaled),hi=Math.ceil(scaled),blend=scaled-lo;
  // Baseline data remains exactly unchanged; create the new frame from frozen source deltas.
  for(const p of parts){const {ps,ns}=p.samples[name],len=p.id.length*3,pa=p.clone.attributes.position,na=p.clone.attributes.normal;pa.array.set(p.p0);na.array.set(p.n0);
   const delta=(arr,k)=>((lo?arr[(lo-1)*len+k]:0)*(1-blend)+(hi?arr[(hi-1)*len+k]:0)*blend);
   for(let j=0;j<p.id.length;j++){const dst=p.id[j]*3,src=j*3;let changedN=false;for(let k=0;k<3;k++){pa.array[dst+k]=p.p0[dst+k]+delta(ps,src+k);const n=delta(ns,src+k);na.array[dst+k]=p.n0[dst+k]+n;changedN||=n!==0}
    if(changedN){const mag=Math.hypot(na.array[dst],na.array[dst+1],na.array[dst+2]);if(!(mag>.05)){reset();throw Error('Face normal became degenerate')};for(let k=0;k<3;k++)na.array[dst+k]/=mag;}}
   pa.needsUpdate=true;na.needsUpdate=true;p.clone.computeBoundingBox();p.clone.computeBoundingSphere();
  }
  for(const p of parts)p.m.geometry=p.clone;current=name;if(stage)stage.dataset.facePose=name;invalidate();
 }
 function dispose(){if(disposed)return;reset();disposed=true;for(const p of parts)p.clone.dispose();delete r.model.userData.facePreview;if(stage){delete stage.dataset.facePose;stage.dataset.avatarFace='static';}}
 r.model.userData.facePreview=true;if(stage){stage.dataset.avatarFace='ready';stage.dataset.facePose='neutral'}
 return {setPreset,reset,dispose,get current(){return current},get disposed(){return disposed}};
}
