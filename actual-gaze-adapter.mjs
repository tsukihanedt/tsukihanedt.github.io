// Exact live, independently approved static GLB only. No public deployment here.
// On non-WebGL/software room renderer, keep existing neutral model; CPU projection is QA only.
// Usage: const control = await installActualGaze(T, resultOfLoadStaticMoonFeather,
// manifest, './eye-gaze'); control.set(x,y); control.neutral(); control.dispose();
export async function installActualGaze(T,loaded,manifest,baseUrl,{renderer,loadTexture}={}){
 const EXPECTED='34a904b1ce84b14123dd89fe194a741f560b99c1c2f5c91df3e52dafdc3a91e9';
 if(renderer && !renderer.isWebGLRenderer)throw Error('gaze requires WebGL; keep static neutral');
 if(loaded?.hash!==EXPECTED||manifest?.asset_sha256!==EXPECTED||manifest?.matched_eye_triangles!==80||manifest.primitives.length!==1)throw Error('gaze asset contract mismatch');
 const spec=manifest.primitives[0],group=loaded.model.getObjectByName(spec.node),mesh=group?.children[spec.primitive];
 if(!mesh?.isMesh||Array.isArray(mesh.material)||mesh.material.name!==spec.material||mesh.geometry.groups.length!==0||mesh.geometry.getAttribute('position').count!==spec.vertexCount||mesh.geometry.index?.count!==spec.indexCount)throw Error('gaze primitive contract mismatch');
 if(mesh.userData.actualGazeInstalled)throw Error('gaze already installed');
 const originalGeometry=mesh.geometry,originalMaterial=mesh.material;
 const originalIndices=originalGeometry.index.array;
 const selected=new Map(),uvs=new Float32Array(spec.vertexCount*2);
 for(const [id,row] of Object.entries(spec.eyes)){
  if(!['10','11'].includes(id)||row.triangles.length!==40||Object.keys(row.uv).length!==30||row.offset_uv.length!==2)throw Error('invalid source eye manifest');
  const vertices=new Set();
  for(const tri of row.triangles){
   if(!Number.isInteger(tri)||tri<0||tri>=spec.indexCount/3||selected.has(tri))throw Error('invalid or overlapping eye triangles');
   selected.set(tri,id);
   for(let j=0;j<3;j++){
    const i=originalIndices[tri*3+j],uv=row.uv[i];
    if(!uv||uv.length!==2||uv.some(v=>!Number.isFinite(v)||v<0||v>1))throw Error('incomplete source eye UV');
    vertices.add(i);uvs.set(uv,i*2);
   }
  }
  if(vertices.size!==30)throw Error('source eye vertex count mismatch');
 }
 const base=baseUrl.endsWith('/')?baseUrl:baseUrl+'/';
 const loader=new T.TextureLoader();
 const load=loadTexture||((url)=>loader.loadAsync(url));
 let textures=[];
 let eyes={};
 try{
  // Entire texture set loaded/validated before model mutation.
  for(const id of ['10','11']){
   const row=spec.eyes[id];const iris=await load(base+'gaze-runtime-'+id+'-iris.png');textures.push(iris);
   const sclera=await load(base+'gaze-runtime-'+id+'-sclera.png');textures.push(sclera);
   for(const tex of [iris,sclera]){
    if(tex.image?.width!==320||tex.image?.height!==320)throw Error('gaze texture dimensions mismatch');
    tex.colorSpace=T.SRGBColorSpace;tex.flipY=false;tex.wrapS=tex.wrapT=T.ClampToEdgeWrapping;
    tex.magFilter=tex.minFilter=T.LinearFilter;tex.generateMipmaps=false;tex.needsUpdate=true;
   }
   eyes[id]={iris,sclera,shift:new T.Vector2(...row.offset_uv),offset:{value:new T.Vector2(0,0)}};
  }
 }catch(e){textures.forEach(t=>t.dispose());throw e;}
 let newGeometry=null,newMaterials=[];
 try{
  // Partition existing index triples by source material group only; no new vertices,
  // no changed attributes, normals, winding or original UV coordinates.
  newGeometry=originalGeometry.clone();
  newGeometry.setAttribute('yhGazeUV',new T.BufferAttribute(uvs,2));
  const reordered=new originalIndices.constructor(originalIndices.length),order=[null,'10','11'];
  let at=0;
  for(const [matIndex,id]of order.entries()){
   const start=at;
   for(let tri=0;tri<originalIndices.length/3;tri++){
    if((selected.get(tri)??null)!==id)continue;
    reordered.set(originalIndices.subarray(tri*3,tri*3+3),at);at+=3;
   }
   if(id!==null && at-start!==120)throw Error('gaze index isolation mismatch');
   newGeometry.addGroup(start,at-start,matIndex);
  }
  if(at!==originalIndices.length)throw Error('gaze index coverage mismatch');
  newGeometry.setIndex(new T.BufferAttribute(reordered,1));
  for(const id of ['10','11']){
   const eye=eyes[id],cloned=originalMaterial.clone(),previous=originalMaterial.onBeforeCompile;
   cloned.name='YH_GazeEye_'+id;
   cloned.onBeforeCompile=function(shader,renderer){
    previous?.call(this,shader,renderer);
    if(!shader.vertexShader.includes('#include <uv_vertex>')||!shader.fragmentShader.includes('#include <map_fragment>'))throw Error('incompatible Three.js gaze shader');
    shader.uniforms.yhGazeOffset=eye.offset;shader.uniforms.yhIris={value:eye.iris};shader.uniforms.yhSclera={value:eye.sclera};
    shader.vertexShader='attribute vec2 yhGazeUV; varying vec2 vYhGazeUV;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvYhGazeUV = yhGazeUV;');
    shader.fragmentShader='varying vec2 vYhGazeUV; uniform vec2 yhGazeOffset; uniform sampler2D yhIris; uniform sampler2D yhSclera;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    // Exact neutral bypass. No iris/sclera texel is sampled at zero.
    if (dot(yhGazeOffset,yhGazeOffset)>0.0) {
      vec2 p=vYhGazeUV-yhGazeOffset;
      vec4 ir=texture2D(yhIris,clamp(p,0.0,1.0));
      float inside=step(0.0,p.x)*step(p.x,1.0)*step(0.0,p.y)*step(p.y,1.0);
      vec3 sc=texture2D(yhSclera,clamp(vYhGazeUV,0.0,1.0)).rgb;
      vec3 gazec=mix(sc,ir.rgb,ir.a*inside);
      float blend=smoothstep(0.0,0.014,length(yhGazeOffset));
      diffuseColor.rgb=mix(diffuseColor.rgb,gazec,blend);
    }`);
   };
   cloned.customProgramCacheKey=()=>'YH-exact-live-static-gaze-v1';
   cloned.needsUpdate=true;newMaterials.push(cloned);
  }
  mesh.geometry=newGeometry;mesh.material=[originalMaterial,...newMaterials];mesh.userData.actualGazeInstalled=true;
 }catch(e){newGeometry?.dispose();newMaterials.forEach(t=>t.dispose());textures.forEach(t=>t.dispose());throw e;}
 let disposed=false;
 function set(x=0,y=0){
  if(disposed)throw Error('gaze disposed');
  x=Number(x); y=Number(y); if(!Number.isFinite(x))x=0;if(!Number.isFinite(y))y=0;
  x=Math.max(-1,Math.min(1,x));y=Math.max(-1,Math.min(1,y));
  const n=Math.max(1,Math.hypot(x,y));
  for(const eye of Object.values(eyes))eye.offset.value.set(x/n*eye.shift.x,-y/n*eye.shift.y);
 }
 return {set,neutral(){set(0,0)},dispose(){
   if(disposed)return;
   mesh.geometry=originalGeometry;mesh.material=originalMaterial;delete mesh.userData.actualGazeInstalled;
   newGeometry.dispose();newMaterials.forEach(t=>t.dispose());textures.forEach(t=>t.dispose());disposed=true;
 }};
}
