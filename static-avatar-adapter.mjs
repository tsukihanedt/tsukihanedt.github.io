// Strict reader scoped ONLY to the independently evaluated static clothed GLB generated for this room.
// It never requests the source BLEND, obsolete avatar, or any other model. No skin/animations.
import {sha256Hex} from './sha256-fallback.mjs';
const EXPECTED='34a904b1ce84b14123dd89fe194a741f560b99c1c2f5c91df3e52dafdc3a91e9';
const SIZE=13747508;
const types={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
const sizes={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};
export async function loadStaticMoonFeather(T,{url='./assets/moonfeather-neutral-standing.glb',software=false,decodeImage=null,fetcher=fetch,onProgress=()=>{}}={}){
 const response=await fetcher(url);
 if(!response.ok)throw Error('MoonFeather file unavailable');
 let asset;
 if(response.body?.getReader){
  const reader=response.body.getReader(),bytes=new Uint8Array(SIZE);let offset=0,last=-1;
  while(true){const {done,value}=await reader.read();if(done)break;
   if(offset+value.byteLength>SIZE){await reader.cancel();throw Error('Unexpected MoonFeather file size');}
   bytes.set(value,offset);offset+=value.byteLength;
   const percent=Math.floor(offset/SIZE*100);if(percent!==last){last=percent;onProgress(offset,SIZE);}
  }
  if(offset!==SIZE)throw Error('Unexpected MoonFeather file size');
  asset=bytes.buffer;
 }else asset=await response.arrayBuffer();
 if(asset.byteLength!==SIZE)throw Error('Unexpected MoonFeather file size');
 let hash;
 try{
  const subtle=globalThis.crypto?.subtle;
  if(!subtle)throw Error('SubtleCrypto unavailable');
  hash=[...new Uint8Array(await subtle.digest('SHA-256',asset))].map(v=>v.toString(16).padStart(2,'0')).join('');
 }catch{hash=sha256Hex(asset);}
 if(hash!==EXPECTED)throw Error('MoonFeather file failed verified hash');
 const dv=new DataView(asset);if(dv.getUint32(0,true)!==0x46546c67||dv.getUint32(4,true)!==2||dv.getUint32(8,true)!==asset.byteLength||dv.getUint32(16,true)!==0x4e4f534a)throw Error('invalid GLB');
 const n=dv.getUint32(12,true),doc=JSON.parse(new TextDecoder().decode(new Uint8Array(asset,20,n))),off=20+n;
 if(dv.getUint32(off+4,true)!==0x004e4942||doc.skins||doc.animations||doc.nodes.length!==17||doc.buffers.length!==1||doc.buffers[0].uri||doc.images.some(i=>i.uri)||doc.extensionsUsed.some(e=>e!=='KHR_materials_specular'))throw Error('unsupported static MoonFeather contract');
 const payload=asset.slice(off+8,off+8+dv.getUint32(off,true));
 function read(i){
  const a=doc.accessors[i],v=doc.bufferViews[a.bufferView],Ctor=types[a.componentType],size=sizes[a.type],stride=v.byteStride||size*Ctor.BYTES_PER_ELEMENT,start=(v.byteOffset||0)+(a.byteOffset||0);
  if(!Ctor||!size||a.sparse||v.buffer!==0)throw Error('unsupported accessor');
  let out;
  if(stride===size*Ctor.BYTES_PER_ELEMENT)out=new Ctor(payload,start,a.count*size);
  else{out=new Ctor(a.count*size);for(let k=0;k<a.count;k++)out.set(new Ctor(payload,start+k*stride,size),k*size)}
  return new T.BufferAttribute(out,size,!!a.normalized);
 }
 // In ordinary browser, decode embedded exact texture bytes and preserve glTF top-left orientation.
 // Software room expects canvas textures sampled at 1-v, so invert only decoded canvas vertically.
 async function browserDecode(blob){
  let im;
  try{if(typeof createImageBitmap!=='function')throw Error('bitmap decoder unavailable');im=await createImageBitmap(blob);}
  catch{
   const url=URL.createObjectURL(blob);
   try{im=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('texture decode failed'));image.src=url;});}
   finally{URL.revokeObjectURL(url);}
  }
  if(!software)return im;
  const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const ctx=c.getContext('2d');
  ctx.translate(0,c.height);ctx.scale(1,-1);ctx.drawImage(im,0,0);im.close?.();return c;
 }
 const decoded=await Promise.all(doc.images.map(im=>{const v=doc.bufferViews[im.bufferView];if(v.buffer!==0)throw Error('invalid image view');return (decodeImage||browserDecode)(new Blob([payload.slice(v.byteOffset||0,(v.byteOffset||0)+v.byteLength)],{type:im.mimeType}));}));
 const texCache=new Map(),wr={10497:T.RepeatWrapping,33071:T.ClampToEdgeWrapping,33648:T.MirroredRepeatWrapping},flt={9728:T.NearestFilter,9729:T.LinearFilter,9984:T.NearestMipmapNearestFilter,9985:T.LinearMipmapNearestFilter,9986:T.NearestMipmapLinearFilter,9987:T.LinearMipmapLinearFilter};
 function texture(info,color){
  if(!info)return null;const key=info.index+':'+(info.texCoord||0)+':'+color;if(texCache.has(key))return texCache.get(key);
  const def=doc.textures[info.index],s=doc.samplers?.[def.sampler]||{},tex=software?new T.CanvasTexture(decoded[def.source]):new T.Texture(decoded[def.source]);
  tex.flipY=false;tex.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace;tex.channel=info.texCoord||0;
  tex.wrapS=wr[s.wrapS||10497];tex.wrapT=wr[s.wrapT||10497];tex.magFilter=flt[s.magFilter||9729];tex.minFilter=flt[s.minFilter||9987];tex.needsUpdate=true;texCache.set(key,tex);return tex;
 }
 const materialCache=new Map();
 function material(i,hasColor){
  const key=i+':'+hasColor;if(materialCache.has(key))return materialCache.get(key);
  const m=doc.materials[i],p=m.pbrMetallicRoughness||{},f=p.baseColorFactor||[1,1,1,1],sp=m.extensions?.KHR_materials_specular;
  // All actual material alphaModes are OPAQUE; reject novel alpha before serving different assets.
  if(m.alphaMode&&m.alphaMode!=='OPAQUE')throw Error('unexpected alpha material');
  const props={name:m.name,color:new T.Color().setRGB(f[0],f[1],f[2]),map:texture(p.baseColorTexture,true),metalness:p.metallicFactor??1,roughness:p.roughnessFactor??1,
   metalnessMap:texture(p.metallicRoughnessTexture,false),roughnessMap:texture(p.metallicRoughnessTexture,false),normalMap:texture(m.normalTexture,false),
   normalScale:new T.Vector2(m.normalTexture?.scale??1,m.normalTexture?.scale??1),side:m.doubleSided?T.DoubleSide:T.FrontSide,vertexColors:hasColor};
  const mat=sp?new T.MeshPhysicalMaterial({...props,specularIntensity:sp.specularFactor??1,specularColor:new T.Color().setRGB(...(sp.specularColorFactor||[1,1,1])),specularIntensityMap:texture(sp.specularTexture,false),specularColorMap:texture(sp.specularColorTexture,true)}):new T.MeshStandardMaterial(props);
  materialCache.set(key,mat);return mat;
 }
 const nodes=doc.nodes.map((n,i)=>{
  if(n.skin!==undefined||n.weights)throw Error('unexpected animated node');
  const group=new T.Group();group.name=n.name;
  if(n.matrix){group.matrix.fromArray(n.matrix);group.matrix.decompose(group.position,group.quaternion,group.scale)}
  else{if(n.translation)group.position.fromArray(n.translation);if(n.rotation)group.quaternion.fromArray(n.rotation);if(n.scale)group.scale.fromArray(n.scale)}
  if(n.mesh!==undefined)for(const p of doc.meshes[n.mesh].primitives){
   if(p.targets||p.mode!==undefined&&p.mode!==4)throw Error('unexpected mesh mode');const g=new T.BufferGeometry(),attrs=p.attributes;
   for(const [a,j]of Object.entries(attrs)){const name={POSITION:'position',NORMAL:'normal',TEXCOORD_0:'uv',TEXCOORD_1:'uv1',COLOR_0:'color',COLOR_1:'color1'}[a];if(!name)throw Error('unexpected vertex attribute '+a);g.setAttribute(name,read(j));}
   if(p.indices!==undefined)g.setIndex(read(p.indices));g.computeBoundingBox();g.computeBoundingSphere();const m=new T.Mesh(g,material(p.material,attrs.COLOR_0!==undefined));m.name=group.name+'_surface';m.castShadow=true;m.receiveShadow=true;group.add(m);
  }return group;
 });
 for(let i=0;i<nodes.length;i++)for(const j of doc.nodes[i].children||[])nodes[i].add(nodes[j]);
 const model=new T.Group();model.name='MoonFeather standing (static)';for(const i of doc.scenes[doc.scene||0].nodes)model.add(nodes[i]);
 model.updateMatrixWorld(true);const bounds=new T.Box3().setFromObject(model,true);
 if(Math.abs(bounds.min.y+.005999985616654158)>1e-5||Math.abs(bounds.max.y-1.1895165328983808)>1e-5)throw Error('unexpected neutral bounds');
 return {model,bounds,hash,bytes:asset.byteLength};
}
export async function mountStaticMoonFeather({THREE:T,parent,stage,renderer,software=false,url,decodeImage,fetcher,onProgress}){
 if(stage)stage.dataset.avatar='static-loading';
 try{
  const r=await loadStaticMoonFeather(T,{url,software,decodeImage,fetcher,onProgress});
  const placement=new T.Group();placement.name='MoonFeather static standing';placement.userData.item='moonfeather-static';
  placement.scale.setScalar(1.75);placement.position.set(.25,.084-r.bounds.min.y*1.75,.81);placement.rotation.y=.66;placement.add(r.model);parent.add(placement);placement.updateMatrixWorld(true);
  if(stage){stage.dataset.avatar='static-ready';stage.dataset.avatarSha=r.hash;stage.dataset.avatarMode='static';}
  if(renderer&&software)renderer.force=true;
  return {placement,...r};
 }catch(e){if(stage)stage.dataset.avatar='static-unavailable';throw e}
}
