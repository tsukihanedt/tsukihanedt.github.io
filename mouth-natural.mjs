// Independently qualified mouth-local correction only. No whole-face preset.
// Static source meshes are never mutated; the three affected mouth primitives
// receive private clones during this single gesture and are restored exactly.
const MODEL='34a904b1ce84b14123dd89fe194a741f560b99c1c2f5c91df3e52dafdc3a91e9',
 DATA='c9b785ef4f5e6ca96e9b51302f995fe50259ddbf06afd988068a949805f0eb39';
const names=[12,13,14],counts=[2941,23,98],rowsCounts=[212,23,98];
const world=[1.382486405120389,0,-1.0729544909535094,0,0,1.75,0,0,1.0729544909535094,0,1.382486405120389,0,.25,.09449997482914478,.81,1];
const demand=(v,m)=>{if(!v)throw Error(m)};
const ease=u=>.5-.5*Math.cos(Math.PI*Math.max(0,Math.min(1,u)));
export function smileStrength(t){return t<=0||t>=2.4?0:t<.65?ease(t/.65):t<=1.45?1:ease((2.4-t)/.95)}
export async function startMouthSmile({THREE:T,loaded,renderer,software,active=()=>true,fetcher=fetch}){
 const records=[];
 let disposed=false,state='ready',elapsed=0,last=null,renderCost=0,strength=0;
 function restore(){for(const p of records)if(p.m.geometry===p.clone)p.m.geometry=p.g;if(software)renderer.force=true;strength=0;}
 function dispose(){if(disposed)return;disposed=true;restore();for(const p of records)p.clone.dispose();state='ready';}
 try{
  demand(loaded.hash===MODEL,'wrong original avatar');
  const response=await fetcher('./mouth-local-offsets.json?v=c9b785e');demand(response.ok,'mouth offsets unavailable');
  const bytes=await response.arrayBuffer(),hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
  demand(hash===DATA,'mouth data mismatch');const data=JSON.parse(new TextDecoder().decode(bytes));
  demand(active(),'smile no longer available');demand(Object.keys(data).join(',')===names.join(','),'mouth primitive mismatch');
  loaded.placement.updateWorldMatrix(true,true);
  const meshes=[];loaded.model.traverse(m=>{if(m.isMesh)meshes.push(m)});
  demand(meshes.length===22&&meshes.every(m=>!m.isSkinnedMesh),'not original static meshes');
  for(let k=0;k<names.length;k++){
   const i=names[k],m=meshes[i],g=m.geometry,a=g.attributes.position,n=g.attributes.normal;
   demand(m.parent.name==='MoonFeather_Part_09'&&a.count===counts[k]&&n.count===counts[k]&&a.itemSize===3&&n.itemSize===3&&a.array instanceof Float32Array&&n.array instanceof Float32Array&&g.index,'mouth source layout mismatch');
   demand(m.matrixWorld.elements.every((v,j)=>Math.abs(v-world[j])<1e-12),'mouth source placement mismatch');
   const base=a.array,normal=n.array,local=new Map(),inv=new T.Matrix3().setFromMatrix4(m.matrixWorld.clone().invert());
   demand(data[i].length===rowsCounts[k],'mouth row count mismatch');
   for(const row of data[i]){const [id,x,y,z]=row;demand(row.length===4&&Number.isInteger(id)&&id>=0&&id<a.count&&!local.has(id)&&[x,y,z].every(Number.isFinite),'bad sparse offset');local.set(id,new T.Vector3(x/1000,y/1000,z/1000).applyMatrix3(inv))}
   const smooth0=new Float64Array(base.length),smooth1=new Float64Array(base.length),indices=g.index.array,normalIds=new Set(),p0=new T.Vector3(),p1=new T.Vector3(),p2=new T.Vector3(),cross=new T.Vector3();
   function smooth(pa,out){
    out.fill(0);
    for(let j=0;j<indices.length;j+=3){const a=indices[j],b=indices[j+1],c=indices[j+2];if(pa===base&&(local.has(a)||local.has(b)||local.has(c)))[a,b,c].forEach(id=>normalIds.add(id));
     p0.fromArray(pa,a*3);p1.fromArray(pa,b*3).sub(p0);p2.fromArray(pa,c*3).sub(p0);cross.crossVectors(p1,p2);
     for(const id of [a,b,c]){out[id*3]+=cross.x;out[id*3+1]+=cross.y;out[id*3+2]+=cross.z;}
    }
   }
   smooth(base,smooth0);
   records.push({i,m,g,clone:g.clone(),base,normal,local,smooth,smooth0,smooth1,normalIds});
  }
 }catch{dispose();return null}
 const a=new T.Vector3(),b=new T.Vector3(),n=new T.Vector3(),q=new T.Quaternion();
 function sample(s){
  demand(!disposed&&active(),'stale smile');demand(Number.isFinite(s)&&s>=0&&s<=1,'invalid smile strength');
  if(!s){restore();return}
  // No source object mutation. Set all three clones only after every
  // position/normal computation succeeded, or restore transaction on failure.
  for(const p of records){
   const {g,m,clone,base,normal,local,smooth,smooth0,smooth1,normalIds}=p;
   demand(m.geometry===g||m.geometry===clone,'mouth geometry ownership lost');
   const pa=clone.attributes.position.array,na=clone.attributes.normal.array;
   pa.set(base);na.set(normal);
   for(const [id,d] of local){pa[id*3]=base[id*3]+s*d.x;pa[id*3+1]=base[id*3+1]+s*d.y;pa[id*3+2]=base[id*3+2]+s*d.z}
   smooth(pa,smooth1);
   for(const id of normalIds){a.fromArray(smooth0,id*3);b.fromArray(smooth1,id*3);demand(a.length()>=1e-13&&b.length()>=1e-13,'degenerate mouth normal');q.setFromUnitVectors(a.normalize(),b.normalize());n.fromArray(normal,id*3).applyQuaternion(q).normalize().toArray(na,id*3)}
   clone.attributes.position.needsUpdate=true;clone.attributes.normal.needsUpdate=true;clone.computeBoundingBox();clone.computeBoundingSphere();
  }
  for(const p of records)p.m.geometry=p.clone;
  strength=s;
  if(software)renderer.force=true;
 }
 function apply(s){try{sample(s);return true}catch{dispose();return false}}
 function start(){if(disposed||!active()||state==='playing')return false;elapsed=0;last=null;state='playing';return apply(0)}
 function tick(t){
  if(disposed||state!=='playing'||!Number.isFinite(t))return false;
  if(!active()){dispose();return false}
  if(last===null){last=t;return false}
  const dt=t-last,period=software?Math.max(160,renderCost*2):16;
  if(dt<period)return false;last=t;elapsed=Math.min(2.4,elapsed+Math.min(.25,dt/1000));
  const changed=apply(smileStrength(elapsed));if(elapsed===2.4)dispose();return changed;
 }
 return {start,tick,dispose,apply,afterRender(ms){if(Number.isFinite(ms)&&ms>=0)renderCost=renderCost?renderCost*.65+ms*.35:ms},get enabled(){return !disposed&&state==='playing'&&active()},get state(){return state},get disposed(){return disposed},get strength(){return strength},get elapsed(){return elapsed}};
}
