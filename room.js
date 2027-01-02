import * as THREE from 'three';
import { OrbitControls } from './OrbitControls.js';
import { RoundedBoxGeometry } from './RoundedBoxGeometry.js';
import { createNovelReader } from './novel-reader.mjs?v=5';
import { createShelfExtraction } from './shelf-extraction.mjs?v=1';
import {roomModes,nearestVolume,createWalkIntro} from './room-experience.mjs?v=1';
const novelDialog=document.querySelector('#novel-reader');
const novelTag=document.querySelector('#novel-book-tag');
const sequelTag=document.querySelector('#sequel-book-tag');
const serialTag=document.querySelector('#serial-book-tag');

let canvas=document.querySelector('#scene');const stage=document.querySelector('#stage'), loading=document.querySelector('#loading');
const scene=new THREE.Scene();
class SoftRenderer {
  constructor(c){this.canvas=c;this.ctx=c.getContext('2d');this.shadowMap={};this.ratio=1;this.last='';this.force=true;this.v=new THREE.Vector3();this.n=new THREE.Vector3();this.a=new THREE.Vector3();this.b=new THREE.Vector3();this.light=new THREE.Vector3(.35,.92,.64).normalize();this.texCache=new WeakMap();}
  setPixelRatio(v){this.ratio=Math.min(v,1.20)}
  setSize(w,h){this.w=w;this.h=h;this.canvas.width=Math.round(w*this.ratio);this.canvas.height=Math.round(h*this.ratio);this.force=true}
  setAnimationLoop(cb){let t0=0;const loop=t=>{requestAnimationFrame(loop);if(t-t0>40){t0=t;cb(t)}};requestAnimationFrame(loop)}
  render(scene,camera){
    camera.updateMatrixWorld();scene.updateMatrixWorld(true);
    const signature=[...camera.position.toArray(),camera.zoom,...camera.quaternion.toArray()].map(x=>x.toFixed(3)).join(',')+(stage.classList.contains('day')?'day':'night');
    if(!this.force&&signature===this.last)return;this.last=signature;this.force=false;
    const day=stage.classList.contains('day');const w=this.canvas.width,h=this.canvas.height,ctx=this.ctx;
    const camDir=new THREE.Vector3();camera.getWorldDirection(camDir);const viewProj=new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const tris=[];let n=this.n,v=this.v,a=this.a,b=this.b;
    scene.traverseVisible(o=>{if(!o.isMesh)return;const g=o.geometry,ps=g.attributes.position,mat0=Array.isArray(o.material)?o.material[0]:o.material,channel=mat0?.map?.channel??0,uv=g.attributes[channel?'uv'+channel:'uv']??g.attributes.uv;if(!ps)return;
      const ind=g.index, count=ind?ind.count:ps.count, world=new Array(ps.count),proj=new Array(ps.count);
      for(let i=0;i<ps.count;i++){const q=(o.isSkinnedMesh?o.getVertexPosition(i,new THREE.Vector3()):new THREE.Vector3().fromBufferAttribute(ps,i)).applyMatrix4(o.matrixWorld);world[i]=q; const r=q.clone().applyMatrix4(viewProj);proj[i]=[(r.x*.5+.5)*w,(.5-r.y*.5)*h,r.z];}
      for(let i=0;i<count;i+=3){const ai=ind?ind.getX(i):i,bi=ind?ind.getX(i+1):i+1,ci=ind?ind.getX(i+2):i+2;
        a.subVectors(world[bi],world[ai]);b.subVectors(world[ci],world[ai]);n.crossVectors(a,b).normalize();let facing=n.dot(camDir);if(facing>=-.00001){if(mat0?.side!==THREE.DoubleSide)continue;n.negate();}
        const pp=[proj[ai],proj[bi],proj[ci]];if(pp.every(q=>q[0]<-4)||pp.every(q=>q[0]>w+4)||pp.every(q=>q[1]<-4)||pp.every(q=>q[1]>h+4))continue;
        const m=Array.isArray(o.material)?o.material[0]:o.material;if(!m||m.opacity===0)continue;
        const c=m.color?.getHex()??0xffffff;let shade=m.isMeshBasicMaterial?1:(.73+.29*Math.max(0,n.dot(this.light))+(day?.09:.0));
        const r=Math.min(255,Math.round(((c>>16)&255)*shade)),gg=Math.min(255,Math.round(((c>>8)&255)*shade)),bb=Math.min(255,Math.round((c&255)*shade));
        tris.push({pp,d:(pp[0][2]+pp[1][2]+pp[2][2])/3,rgb:[r,gg,bb],shade,transparent:!!m.transparent,opacity:m.opacity??1,map:m.map?.image&&uv?m.map.image:null,uv:uv?[[uv.getX(ai),uv.getY(ai)],[uv.getX(bi),uv.getY(bi)],[uv.getX(ci),uv.getY(ci)]]:null});
      }
    });
    // Orthographic triangle rasterizer with a true per-pixel depth test.
    // Retains textures, transparency and rotation on browsers without WebGL.
    const img=ctx.createImageData(w,h),pix=img.data,zbuf=new Float32Array(w*h);zbuf.fill(Infinity);
    function edge(p,q,x,y){return (q[0]-p[0])*(y-p[1])-(q[1]-p[1])*(x-p[0])}
    const opaque=tris.filter(t=>!t.transparent&&t.opacity>=.999),trans=tris.filter(t=>t.transparent||t.opacity<.999).sort((a,b)=>b.d-a.d);
    for(const t of [...opaque,...trans]){const [p,q,r]=t.pp;
      const area=edge(p,q,r[0],r[1]);if(Math.abs(area)<.0001)continue;
      const minx=Math.max(0,Math.floor(Math.min(p[0],q[0],r[0]))),maxx=Math.min(w-1,Math.ceil(Math.max(p[0],q[0],r[0])));
      const miny=Math.max(0,Math.floor(Math.min(p[1],q[1],r[1]))),maxy=Math.min(h-1,Math.ceil(Math.max(p[1],q[1],r[1])));
      const ix=1/area;const step0=-(r[1]-q[1])*ix,step1=-(p[1]-r[1])*ix;
      let tex=null,tw=0,th=0;if(t.map){try{if(!this.texCache.has(t.map))this.texCache.set(t.map,t.map.getContext('2d').getImageData(0,0,t.map.width,t.map.height).data);tex=this.texCache.get(t.map);tw=t.map.width;th=t.map.height}catch{}}
      const transparent=t.transparent||t.opacity<.999;const [cr,cg,cb]=t.rgb;
      for(let y=miny;y<=maxy;y++){let ba=edge(q,r,minx+.5,y+.5)*ix,bb=edge(r,p,minx+.5,y+.5)*ix;let index=y*w+minx;
        for(let x=minx;x<=maxx;x++,index++,ba+=step0,bb+=step1){let bc=1-ba-bb;if(ba<-.00001||bb<-.00001||bc<-.00001)continue;const z=ba*p[2]+bb*q[2]+bc*r[2];if(z>zbuf[index]+1e-7)continue;
          let red=cr,green=cg,blue=cb,alpha=t.opacity;
          if(tex){let u=ba*t.uv[0][0]+bb*t.uv[1][0]+bc*t.uv[2][0],v=ba*t.uv[0][1]+bb*t.uv[1][1]+bc*t.uv[2][1];const tx=Math.min(tw-1,Math.max(0,Math.floor(u*tw))),ty=Math.min(th-1,Math.max(0,Math.floor((1-v)*th)));const ti=(ty*tw+tx)*4;red=tex[ti]*t.shade;green=tex[ti+1]*t.shade;blue=tex[ti+2]*t.shade;alpha*=tex[ti+3]/255;}
          if(alpha<=.005)continue;const pos=index*4;
          if(alpha>=.995){pix[pos]=red;pix[pos+1]=green;pix[pos+2]=blue;pix[pos+3]=255;zbuf[index]=z;}
          else{const old=pix[pos+3]/255,oa=alpha+old*(1-alpha);pix[pos]=(red*alpha+pix[pos]*old*(1-alpha))/oa;pix[pos+1]=(green*alpha+pix[pos+1]*old*(1-alpha))/oa;pix[pos+2]=(blue*alpha+pix[pos+2]*old*(1-alpha))/oa;pix[pos+3]=oa*255;if(!transparent)zbuf[index]=z;}
        }
      }
    }
    ctx.putImageData(img,0,0);
  }
}
let software=false,renderer;
try{const check=document.createElement('canvas');const gl=check.getContext('webgl2',{alpha:true});if(!gl)throw new Error('WebGL unavailable');gl.getExtension('WEBGL_lose_context')?.loseContext();renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});}catch(e){software=true;const replacement=canvas.cloneNode(false);canvas.replaceWith(replacement);canvas=replacement;renderer=new SoftRenderer(canvas);stage.classList.add('software');}
renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.75)); renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;
const camera=new THREE.OrthographicCamera(-10,10,8,-8,.1,100);
const target=new THREE.Vector3(0,1.85,0);const controls=new OrbitControls(camera,canvas);controls.target.copy(target);controls.enableDamping=true;controls.dampingFactor=.075;controls.enablePan=false;controls.minPolarAngle=.70;controls.maxPolarAngle=1.11;controls.minAzimuthAngle=.18;controls.maxAzimuthAngle=1.38;controls.minZoom=.76;controls.maxZoom=1.6;controls.zoomSpeed=.65;controls.rotateSpeed=.63;
function resetCamera(){camera.position.set(13.5,13.6,16.2);camera.zoom=stage.dataset.room==='bath'?1.34:1;controls.target.copy(target);camera.updateProjectionMatrix();controls.update();}
resetCamera();
const ambient=new THREE.HemisphereLight(0xf3e7ff,0x9b8da6,2.3);scene.add(ambient);
const key=new THREE.DirectionalLight(0xf7dcff,3.65);key.position.set(4,11,6);key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.camera.left=-9;key.shadow.camera.right=9;key.shadow.camera.top=9;key.shadow.camera.bottom=-9;key.shadow.normalBias=.035;key.shadow.bias=-.0005;key.shadow.radius=4;scene.add(key);
const fill=new THREE.DirectionalLight(0xb5c9ff,1.15);fill.position.set(-6,5,3);scene.add(fill);
const lampGlow=new THREE.PointLight(0xffd49d,15,8,2);lampGlow.position.set(3.454,2.7,-2.6);scene.add(lampGlow);
const C={wood:0xc79f85,woodDark:0xa47d73,cream:0xfff0e9,white:0xeee7f7,lilac:0xb29ad1,purple:0x8974b0,deep:0x665384,ink:0x3d405b,gold:0xe5be83,pink:0xd6a5c7,green:0x8bbb9b};
const mats={};function mat(c,extra={}){if(Object.keys(extra).length)return new THREE.MeshStandardMaterial({color:c,roughness:.83,...extra});return mats[c]||(mats[c]=new THREE.MeshStandardMaterial({color:c,roughness:.83}));}
function mesh(parent,geo,m,x=0,y=0,z=0){const o=new THREE.Mesh(geo,m instanceof THREE.Material||Array.isArray(m)?m:mat(m));o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o}
const groups={};function grp(name,x=0,y=0,z=0,parent=scene){const g=new THREE.Group();g.position.set(x,y,z);parent.add(g);if(name){groups[name]=g;g.userData.item=name;}return g}
function box(p,w,h,d,x,y,z,c,r=.045){const radius=Math.min(w,h,d)*.48;return mesh(p,!software&&r>0?new RoundedBoxGeometry(w,h,d,2,Math.min(radius,r)):new THREE.BoxGeometry(w,h,d),c,x,y,z)}
function cyl(p,rt,rb,h,x,y,z,c,n=32){return mesh(p,new THREE.CylinderGeometry(rt,rb,h,software?Math.min(16,n):n),c,x,y,z)}
function sphere(p,r,x,y,z,c,sx=1,sy=1,sz=1){const s=mesh(p,new THREE.SphereGeometry(r,software?14:22,software?9:16),c,x,y,z);s.scale.set(sx,sy,sz);return s}
function torus(p,r,t,x,y,z,c){return mesh(p,new THREE.TorusGeometry(r,t,software?6:9,software?20:32),c,x,y,z)}
function line(p,points,rad,c){return mesh(p,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(v=>new THREE.Vector3(...v))),software?12:24,rad,software?6:9,false),c)}
function texture(w,h,draw){const el=document.createElement('canvas');el.width=w;el.height=h;const ctx=el.getContext('2d');draw(ctx,w,h);const tx=new THREE.CanvasTexture(el);tx.colorSpace=THREE.SRGBColorSpace;return tx}
function plane(p,w,h,x,y,z,material,rx=0,ry=0){const o=mesh(p,new THREE.PlaneGeometry(w,h),material,x,y,z);o.rotation.set(rx,ry,0);o.castShadow=false;return o}
let seed=716;function rand(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
function tMat(tx,extra={}){return new THREE.MeshStandardMaterial({map:tx,roughness:.9,...extra})}
// Foundation and cutaway walls.
const house=grp(null);
box(house,9.3,.42,8.2,0,-.28,0,0xa891ca,.13);box(house,9.22,.12,8.12,0,-.03,0,0xf5e6f1,.065);
const floorT=texture(1024,960,(ctx,w,h)=>{
 ctx.fillStyle='#c8a284';ctx.fillRect(0,0,w,h);
 const rows=15,rh=h/rows;const colors=['#d9b99c','#d0ab91','#dfc0a6','#d4b09a','#e2c8ad','#d2ae95'];
 for(let j=0;j<rows;j++){let x=-(j%3)*115;while(x<w){let len=225+rand()*95;ctx.fillStyle=colors[Math.floor(rand()*colors.length)];ctx.fillRect(x+1,j*rh+1,len-2,rh-2);
 ctx.strokeStyle='rgba(119,82,72,.14)';ctx.lineWidth=1;for(let k=0;k<7;k++){let y=j*rh+5+rand()*(rh-10);ctx.beginPath();ctx.moveTo(x+8,y);ctx.bezierCurveTo(x+len*.3,y+rand()*4,x+len*.7,y-rand()*4,x+len-10,y+rand()*2);ctx.stroke();}x+=len;}}
});plane(house,9,8,0,.04,0,tMat(floorT),-Math.PI/2);
box(house,9.24,5.2,.22,0,2.63,-4.02,0xddcfee,.04);box(house,.22,5.2,8.13,-4.54,2.63,0,0xe9dceb,.04);
box(house,9.25,.2,.30,0,5.25,-4.02,0xf0e7f7,.04);box(house,.30,.2,8.22,-4.54,5.25,0,0xf0e7f7,.04);
box(house,9,.16,.11,0,.12,-3.86,C.woodDark,.02);box(house,.11,.16,8,-4.38,.12,0,C.woodDark,.02);
box(house,9.02,.74,.10,0,.49,-3.87,0xd4c3e1,.035);box(house,.10,.74,7.96,-4.39,.49,0,0xe0cfde,.035);
box(house,9.03,.075,.13,0,.89,-3.83,0xb5a1cc,.018);box(house,.13,.075,7.99,-4.35,.89,0,0xb5a1cc,.018);
// Soft window illumination painted on existing floor, strictly coplanar with it.
// Deliberately no new furniture footprint, collision or shader dependency.
const windowFloorGlow=grp(null,-1.65,.047,-1.67,house);
const glowDay=texture(340,400,(g,w,h)=>{g.clearRect(0,0,w,h);const glow=g.createRadialGradient(w*.52,h*.50,9,w*.52,h*.50,w*.46);glow.addColorStop(0,'rgba(255,242,200,.62)');glow.addColorStop(.65,'rgba(255,235,192,.27)');glow.addColorStop(1,'rgba(255,235,192,0)');g.fillStyle=glow;g.fillRect(0,0,w,h);g.globalCompositeOperation='destination-out';g.fillStyle='rgba(0,0,0,.25)';g.fillRect(w*.48,0,w*.035,h);g.fillRect(0,h*.46,w,h*.025);g.globalCompositeOperation='source-over';});
const glowNight=texture(340,400,(g,w,h)=>{g.clearRect(0,0,w,h);const glow=g.createRadialGradient(w*.48,h*.43,0,w*.48,h*.43,w*.47);glow.addColorStop(0,'rgba(208,205,255,.38)');glow.addColorStop(.65,'rgba(207,195,252,.16)');glow.addColorStop(1,'rgba(207,195,252,0)');g.fillStyle=glow;g.fillRect(0,0,w,h);g.globalCompositeOperation='destination-out';g.fillStyle='rgba(0,0,0,.28)';g.fillRect(w*.48,0,w*.025,h);g.fillRect(0,h*.46,w,h*.025);g.globalCompositeOperation='source-over';});
const floorGlowMat=new THREE.MeshBasicMaterial({map:glowNight,transparent:true,depthWrite:false,opacity:.82});
plane(windowFloorGlow,2.35,2.65,0,0,0,floorGlowMat,-Math.PI/2);

// Night sky, moon and clear frame.
const windowG=grp('window',-1.9,3.2,-3.83);const windowSize=[3.60,2.70];
function skyTexture(day){return texture(768,576,(ctx,w,h)=>{
 let grad=ctx.createLinearGradient(0,0,0,h);grad.addColorStop(0,day?'#7cb5dc':'#252343');grad.addColorStop(1,day?'#ebceea':'#665485');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
 if(!day){let starSeed=312;function sr(){starSeed=(starSeed*1664525+1013904223)>>>0;return starSeed/4294967296}for(let i=0;i<65;i++){let x=sr()*w,y=sr()*h*.8;ctx.fillStyle=`rgba(250,234,255,${.35+sr()*.65})`;ctx.beginPath();ctx.arc(x,y,1.1+sr()*2.2,0,Math.PI*2);ctx.fill()}
 const glow=ctx.createRadialGradient(w*.71,h*.27,18,w*.71,h*.27,120);glow.addColorStop(0,'rgba(255,242,200,0.4)');glow.addColorStop(1,'rgba(255,242,200,0)');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
 ctx.fillStyle='#fff1cb';ctx.beginPath();ctx.arc(w*.71,h*.26,57,0,Math.PI*2);ctx.fill();ctx.fillStyle='#e1c9c588';for(let i=0;i<5;i++){ctx.beginPath();ctx.arc(w*.71-31+i*11,h*.26+19-i*8,4+i/2,0,Math.PI*2);ctx.fill()}
 }else{ctx.fillStyle='#fff3bf';ctx.beginPath();ctx.arc(w*.7,h*.25,52,0,Math.PI*2);ctx.fill();}
 // rolling silhouettes.
 for(let j=0;j<3;j++){ctx.fillStyle=(day?['#99a8c4','#b4b4c9','#d5c5d6']:['#403a59','#524466','#6c577a'])[j];ctx.beginPath();ctx.moveTo(0,h);for(let x=0;x<=w;x+=38){ctx.lineTo(x,h*(.66+j*.10)+Math.sin(x*.008+j*1.8)*37+Math.cos(x*.023+j)*15)}ctx.lineTo(w,h);ctx.closePath();ctx.fill()}
})}
const skyNight=skyTexture(false),skyDay=skyTexture(true);
const winMaterial=new THREE.MeshBasicMaterial({map:skyNight});box(windowG,3.87,2.96,.12,0,0,.02,C.cream,.065);plane(windowG,3.53,2.63,0,0,.087,winMaterial);
for(let x of [-1.82,0,1.82])box(windowG,.085,2.75,.14,x,0,.135,0xf6eadf,.022);
for(let y of [-1.38,.04,1.38])box(windowG,3.72,.084,.14,0,y,.135,0xf6eadf,.022);
box(windowG,4.05,.16,.47,0,-1.48,.20,0xdfc4ae,.04);
// Clickable origami crane: original folds split only along their shared hinge.
// The little cream wish slip is supported entirely by the existing window sill.
const paperCrane=grp('paper-crane',-.98,-1.38,.32,windowG);
const craneVerts=new Float32Array([0,.085,0,-.20,.19,-.08,-.085,.013,.04, 0,.085,0,.20,.19,-.08,.085,.013,.04, -.085,.013,.04,.085,.013,.04,0,.085,0, 0,.085,0,0,.13,.16,.035,.09,.08, 0,.13,.16,0,.08,.22,.035,.09,.08, 0,.085,0,0,.13,-.19,-.05,.05,-.08]);
const craneFace=mat(0xd7c2e9,{side:THREE.DoubleSide,roughness:.9});
function craneGeometry(vertices){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(vertices),3));g.computeVertexNormals();return g;}
const craneBody=mesh(paperCrane,craneGeometry(craneVerts.slice(18)),craneFace);
const craneWings=[];
for(let i=0;i<2;i++){
 const p=craneVerts.slice(i*9,i*9+9),a=new THREE.Vector3(...p.slice(0,3)),end=new THREE.Vector3(...p.slice(6,9));
 const axis=end.clone().sub(a).normalize(),tip=new THREE.Vector3(...p.slice(3,6)).sub(a),sign=tip.clone().applyAxisAngle(axis,.1).y>tip.y?1:-1;
 const h=grp(null,a.x,a.y,a.z,paperCrane),local=[];
 for(let j=0;j<9;j+=3)local.push(p[j]-a.x,p[j+1]-a.y,p[j+2]-a.z);
 const o=mesh(h,craneGeometry(local),craneFace);craneWings.push({hinge:h,axis,sign,mesh:o});
}
paperCrane.rotation.y=.23;
const wishSlip=box(paperCrane,.31,.028,.125,0,-.005,.012,0xf6e4d3,.006);
const wishSealMat=mat(0xb0a0c9,{roughness:.91});
const wishShape=new THREE.Shape();
for(let i=0;i<10;i++){const a=i*Math.PI/5+Math.PI/2,r=i%2?.012:.027;const x=Math.cos(a)*r,y=Math.sin(a)*r;i?wishShape.lineTo(x,y):wishShape.moveTo(x,y);}
wishShape.closePath();
const wishSeal=mesh(paperCrane,new THREE.ShapeGeometry(wishShape),wishSealMat,.117,.0097,.027);wishSeal.rotation.x=-Math.PI/2;wishSeal.castShadow=false;
const craneWishes=[{name:'moon',label:'一枚月光愿签',color:0xc4a5e7},{name:'sun',label:'一枚朝阳愿签',color:0xd6a66a},{name:'leaf',label:'一枚绿芽愿签',color:0x7ea88c}];
let craneWish=-1,craneStart=null,craneAngle=0,craneLastPaint=-Infinity;
const craneMotion=matchMedia('(prefers-reduced-motion: reduce)');
function applyCrane(angle){craneAngle=angle;for(const w of craneWings)w.hinge.quaternion.setFromAxisAngle(w.axis,w.sign*angle);}
function cranePose(t,force=false){
 if(craneStart===null)return;
 const elapsed=Math.max(0,t-craneStart),reduced=craneMotion.matches;
 if(software&&!force&&elapsed<1120&&!reduced&&t-craneLastPaint<110)return;
 craneLastPaint=t;const before=craneAngle;
 if(reduced||elapsed>=1120){applyCrane(0);craneStart=null;stage.dataset.crane='folded';}
 else {const f=elapsed/1120*2,part=f%1;applyCrane((f<1?.56:.34)*Math.sin(Math.PI*part)**2);stage.dataset.crane='fluttering';}
 if(software&&currentRoom==='study'&&!document.hidden&&!diary.open&&!letter.open&&!fieldbook.open&&!novelDialog.open&&(force||before!==craneAngle||craneStart===null))renderer.force=true;
}
function beginCrane(){
 if(currentRoom!=='study'||document.hidden||diary.open||letter.open||fieldbook.open||novelDialog.open)return '';
 const now=performance.now();cranePose(now,true);
 if(craneStart!==null)return '纸鹤 · 正在轻轻扑翅';
 craneWish=(craneWish+1)%craneWishes.length;const wish=craneWishes[craneWish];wishSealMat.color.setHex(wish.color);stage.dataset.craneWish=wish.name;
 if(!craneMotion.matches){craneStart=now;craneLastPaint=-Infinity;cranePose(now,true);}
 if(software)renderer.force=true;
 return '纸鹤 · '+wish.label;
}
stage.dataset.crane='folded';stage.dataset.craneWish='none';
// curtains: folded fabric as soft extruded corrugations.
box(windowG,4.13,.095,.11,0,1.54,.26,C.gold,.035);
for(const side of [-1,1]){for(let i=0;i<6;i++){const off=side*(1.78+i*.075-0.18);const ct=box(windowG,.15,2.27,.20,off,.24,.30, i%2?0xb7a0d2:0xc5b1e1,.068);ct.rotation.z=side*.055;}box(windowG,.47,.13,.29,side*1.82,-.56,.34,C.gold,.040)}
// A real upper-window roller shade. Its cloth is drawn behind the existing
// wind chime, inside the two tied side curtains, and well above the sill.
// The cloth reveals its texture as it unrolls, rather than stretching the pattern.
const studyShade=grp('study-shade',0,1.385,.25,windowG);
const shadeWidth=2.70,shadeMin=.11,shadeMax=1.14,shadeTop=-.055;
const shadeFabric=texture(512,256,(g,w,h)=>{
 g.fillStyle='#d6c4e2';g.fillRect(0,0,w,h);
 for(let i=0;i<32;i++){g.fillStyle=i%2?'rgba(255,248,252,.055)':'rgba(101,80,130,.045)';g.fillRect(i*w/32,0,w/64,h);}
 g.fillStyle='#bea8ce';g.fillRect(0,h-19,w,19);g.fillRect(0,0,7,h);g.fillRect(w-7,0,7,h);
 g.strokeStyle='#f6e4c1';g.lineWidth=2;g.beginPath();g.moveTo(8,h-19);g.lineTo(w-8,h-19);g.stroke();
});
const shadeRoll=cyl(studyShade,.036,.036,shadeWidth+.060,0,0,0,0xc8b5da,20);shadeRoll.rotation.z=Math.PI/2;
for(const side of [-1,1]){
 const end=cyl(studyShade,.041,.041,.048,side*(shadeWidth/2+.045),0,0,C.gold,14);end.rotation.z=Math.PI/2;
 box(studyShade,.065,.090,.045,side*(shadeWidth/2+.045),.064,.005,C.gold,.010);
}
const shadeSheet=plane(studyShade,shadeWidth,1,0,shadeTop-shadeMin/2,0,tMat(shadeFabric,{side:THREE.DoubleSide}));
shadeSheet.castShadow=false;shadeSheet.receiveShadow=false;
const shadeHem=grp(null,0,shadeTop-shadeMin,0,studyShade);
const shadeRail=cyl(shadeHem,.025,.025,shadeWidth+.025,0,0,0,C.gold,20);shadeRail.rotation.z=Math.PI/2;
line(shadeHem,[[0,-.016,.002],[0,-.089,.002]],.007,C.gold);
const shadePull=torus(shadeHem,.034,.008,0,-.107,.002,0xe5be83);
const shadeUV=shadeSheet.geometry.attributes.uv,shadeRestUV=shadeUV.array.slice();
const shadeMotion=matchMedia('(prefers-reduced-motion: reduce)');
let shadeProgress=0,shadeStart=null,shadeFrom=0,shadeTarget=0,shadeLastPaint=-Infinity;
function applyStudyShade(p){
 shadeProgress=p;const l=THREE.MathUtils.lerp(shadeMin,shadeMax,p);
 shadeSheet.scale.y=l;shadeSheet.position.y=shadeTop-l/2;shadeHem.position.y=shadeTop-l;
 for(let i=0;i<shadeUV.count;i++)shadeUV.setY(i,shadeRestUV[2*i+1]*l/shadeMax);shadeUV.needsUpdate=true;
 floorGlowMat.opacity=.82-.36*p;if(software)renderer.force=true;
}
function settleStudyShade(){
 if(shadeStart===null)return;
 shadeStart=null;applyStudyShade(shadeTarget);stage.dataset.studyShade=shadeTarget?'drawn':'rolled';
}
function studyShadePose(t,force=false){
 if(shadeStart===null)return;
 const elapsed=Math.max(0,t-shadeStart);
 if(elapsed>=750||shadeMotion.matches){settleStudyShade();return;}
 if(software&&!force&&t-shadeLastPaint<85)return;
 shadeLastPaint=t;const u=elapsed/750;applyStudyShade(THREE.MathUtils.lerp(shadeFrom,shadeTarget,u*u*(3-2*u)));
}
function toggleStudyShade(){
 if(currentRoom!=='study'||document.hidden||diary.open||letter.open||fieldbook.open||novelDialog.open)return '';
 const now=performance.now();studyShadePose(now,true);
 if(shadeStart!==null)return '月光卷帘 · 正在轻轻收放';
 shadeFrom=shadeProgress;shadeTarget=shadeProgress===0?1:0;shadeStart=now;shadeLastPaint=-Infinity;
 stage.dataset.studyShade=shadeTarget?'drawing':'rolling';studyShadePose(now,true);
 return shadeTarget?'月光卷帘 · 遮住一点月光':'月光卷帘 · 让窗光进来';
}
shadeMotion.addEventListener('change',()=>studyShadePose(performance.now(),true));
stage.dataset.studyShade='rolled';applyStudyShade(0);
// The sky includes physically separate shallow 3D layers behind the window mullions.
// Bounds keep every cloud/star inside the glass; their motion is decorative, not a weather feed.
const skyDetails=grp(null,0,0,.098,windowG),skyClouds=grp(null,0,0,0,skyDetails),skyStars=grp(null,0,0,.003,skyDetails);
const cloudSpecs=[[-.94,.62,.42,.118,.08],[.78,.94,.36,.10,.06],[.73,-.24,.51,.082,.09]];
const cloudLayers=[];
for(const [i,[x,y,w,h,amp]] of cloudSpecs.entries()){
 const cloud=grp(null,x,y,0,skyClouds);const cloudMat=new THREE.MeshBasicMaterial({color:0xfff6ee,transparent:false,opacity:1});
 const parts=[[-.43,-.10,.40,.65],[-.10,.36,.49,1.13],[.29,-.07,.51,.79]];
 for(const [dx,dy,sx,sy] of parts){const puff=sphere(cloud,1,dx*w,dy*h,0,cloudMat,w*sx,h*sy,.008);puff.castShadow=false;puff.receiveShadow=false;}
 cloudLayers.push({cloud,cloudMat,x,y,amp,i});
}
const starPositions=[[-1.5,1.12],[-.67,1.03],[-.36,.61],[.32,1.17],[1.47,.83],[-1.16,.32],[.69,.55],[1.39,.37],[-.53,-.16]];
const glitter=[];
for(const [i,[x,y]] of starPositions.entries()){
 const m=new THREE.MeshBasicMaterial({color:i%3===0?0xffe1bb:0xf4edff,transparent:true,opacity:.75,depthWrite:false});
 const star=grp(null,x,y,0,skyStars);
 let shape=new THREE.Shape();for(let j=0;j<8;j++){const a=j*Math.PI/4+Math.PI/2,r=j%2?.010:.043;const px=Math.cos(a)*r,py=Math.sin(a)*r;j?shape.lineTo(px,py):shape.moveTo(px,py)}shape.closePath();
 const sm=mesh(star,new THREE.ShapeGeometry(shape),m);sm.castShadow=false;sm.receiveShadow=false;glitter.push({star,m,i});
}
// A brief occasional shooting star stays within a small upper-left pane.
const meteor=grp(null,-1.40,.88,.006,skyStars),meteorMat=new THREE.MeshBasicMaterial({color:0xffe3c9,transparent:true,opacity:.0,depthWrite:false});
line(meteor,[[0,0,0],[-.09,.065,0],[-.18,.13,0]],.006,meteorMat).castShadow=false;sphere(meteor,.014,0,0,0,meteorMat).castShadow=false;
const moonChime=grp('moon-chime',1.15,1.48,.34,windowG);
torus(moonChime,.041,.009,0,.015,-.006,C.gold);line(moonChime,[[0,-.016,0],[0,-.33,0]],.008,C.gold);
const chimeBody=grp(null,0,-.33,0,moonChime);
const chimeMoon=new THREE.Shape();chimeMoon.moveTo(.028,.15);chimeMoon.quadraticCurveTo(-.19,.13,-.14,-.06);chimeMoon.quadraticCurveTo(-.07,-.18,.10,-.11);chimeMoon.quadraticCurveTo(-.012,-.07,-.006,.012);chimeMoon.quadraticCurveTo(.004,.089,.028,.15);
mesh(chimeBody,new THREE.ExtrudeGeometry(chimeMoon,{depth:.025,bevelEnabled:true,bevelSize:.006,bevelThickness:.004,bevelSegments:1,curveSegments:10,steps:1}),0xeac48a,0,-.14,0);
for(const [i,x] of [-.10,.02,.14].entries()){const strand=grp(null,x,-.275,0,chimeBody),len=.14+.035*i;line(strand,[[0,0,0],[0,-len,0]],.005,0xd0ad80);const s=new THREE.Shape();for(let j=0;j<10;j++){const a=j*Math.PI/5+Math.PI/2,r=j%2?.025:.06;const px=Math.cos(a)*r,py=Math.sin(a)*r;j?s.lineTo(px,py):s.moveTo(px,py)}s.closePath();mesh(strand,new THREE.ExtrudeGeometry(s,{depth:.016,bevelEnabled:false,curveSegments:1}),i===1?0xe1c5ef:0xf6d6a0,0,-len,0)}
let chimePulse=0,lastAmbientTick=-Infinity,lastClockKey='';
function ringChime(){chimePulse=Date.now();stage.dataset.chime='sway';if(!prefersReduced)moonChime.rotation.z=.18;if(software)renderer.force=true;}
function synchronizeSky(){floorGlowMat.map=day?glowDay:glowNight;floorGlowMat.needsUpdate=true;skyStars.visible=!day;for(const {cloudMat,i} of cloudLayers){cloudMat.color.setHex(day?(i===1?0xfff6e9:0xf9f3f1):[0x4a415f,0x504463,0x514465][i]);cloudMat.opacity=1}if(software)renderer.force=true;}
function updateAmbience(t,now=new Date(),force=false){
 // Canvas fallback avoids full-scene redraw on every animation frame. Real WebGL moves continuously.
 if(software&&!force&&t-lastAmbientTick<4500)return;
 lastAmbientTick=t;const clockKey=now.toTimeString().slice(0,software||prefersReduced?5:8);let changed=clockKey!==lastClockKey;
 if(changed||force){lastClockKey=clockKey;const sec=now.getSeconds(),min=now.getMinutes(),hour=now.getHours()%12;
  clockHour.rotation.x=-Math.PI*2*((hour+min/60)/12);
  clockMinute.rotation.x=-Math.PI*2*((min+sec/60)/60);
  clockSecond.rotation.x=-Math.PI*2*(sec/60);
  stage.dataset.clock=now.toTimeString().slice(0,8);
 }
 const seconds=t*.001;
 if(!prefersReduced||force){updateTeaSteam(seconds);windowFloorGlow.rotation.y=.04*Math.sin(seconds*.16);const elapsed=Math.max(0,(now.getTime()-chartPulse)/1000);starMapDial.rotation.z=elapsed<1.5?-.13*Math.exp(-elapsed*3):0;}else{windowFloorGlow.rotation.y=0;starMapDial.rotation.z=0;}
 if(!prefersReduced||force){
  for(const {cloud,x,y,amp,i} of cloudLayers){cloud.position.x=x+amp*Math.sin(seconds*.17+i*1.7);cloud.position.y=y+.018*Math.sin(seconds*.25+i);}
  for(const {star,m,i} of glitter){const strength=.5+.5*Math.sin(seconds*(.9+i*.055)+i*1.31);m.opacity=.38+.59*strength;star.scale.setScalar(.8+.35*strength);}
  const f=(seconds%24)/24;const phase=(f-.18)/.09;
  const active=phase>=0&&phase<=1;meteor.visible=active;
  if(active){meteor.position.set(-1.40+.92*phase,.88-.60*phase,.006);meteorMat.opacity=Math.sin(phase*Math.PI)*.78;}
  const elapsed=Math.max(0,(now.getTime()-chimePulse)/1000);const flick=elapsed<3.5?.25*Math.exp(-elapsed*.95)*Math.sin(elapsed*9):0;
  moonChime.rotation.z=.04*Math.sin(seconds*1.13)+flick;
  stage.dataset.chime=elapsed<3.5?'sway':'idle';
 }else{moonChime.rotation.z=0;meteor.visible=false;}
 if(software&&(changed||!prefersReduced||force))renderer.force=true;
}

// wall-mounted cards.
const art=grp(null,2.93,3.68,-3.84);box(art,1.25,1.42,.13,0,0,.03,0xb28f80,.045);
const artTx=texture(256,286,(g,w,h)=>{g.fillStyle='#ffefe7';g.fillRect(0,0,w,h);g.fillStyle='#b5a2d3';g.beginPath();g.arc(w*.5,h*.41,58,0,Math.PI*2);g.fill();g.fillStyle='#ffefe7';g.beginPath();g.arc(w*.57,h*.37,48,0,Math.PI*2);g.fill();g.fillStyle='#806b9f';g.font='20px Georgia';g.textAlign='center';g.fillText('MOON FEATHER',w/2,h*.76);g.font='12px sans-serif';g.fillText('LOST IN THE CLOUDS',w/2,h*.86);});plane(art,1.075,1.24,0,0,.102,tMat(artTx));
const clock=grp('clock',-4.37,3.84,.28);const dial=cyl(clock,.45,.45,.09,0,0,0,0xe5be83);dial.rotation.z=Math.PI/2;const face=cyl(clock,.39,.39,.105,.055,0,0,0xfff6ec);face.rotation.z=Math.PI/2;for(let i=0;i<12;i++){const a=i*2*Math.PI/12; sphere(clock,.019,.115,Math.cos(a)*.32,Math.sin(a)*.32,C.deep)}const clockHour=grp(null,.125,0,0,clock),clockMinute=grp(null,.151,0,0,clock),clockSecond=grp(null,.174,0,0,clock);line(clockHour,[[0,-.028,0],[0,.21,0]],.027,C.deep);line(clockMinute,[[0,-.04,0],[0,.31,0]],.015,C.deep);line(clockSecond,[[0,-.09,0],[0,.335,0]],.008,0xc49a6c);sphere(clock,.032,.184,0,0,C.gold);
// Library along left wall, opening inward.
const lib=grp('library',-3.98,0,-2.30);box(lib,.74,3.43,2.28,0,1.77,0,C.wood,.07);box(lib,.09,3.24,2.06,.385,1.75,0,0xd5b39f,.02);
box(lib,.89,.15,2.43,.04,3.52,0,0xe2bea7,.045);
for(const z of [-1.067,1.067])box(lib,.69,3.28,.12,.10,1.76,z,C.woodDark,.025);
for(const y of [.18,1.0,1.85,2.69,3.40])box(lib,.74,.11,2.08,.09,y,0,C.wood,.025);
let shelfBook,novelBook,novelSpine,sequelBook,sequelSpine,serialBook,serialSpine;
const novelSpineTexture=texture(96,420,(g,w,h)=>{
 g.fillStyle='#685078';g.fillRect(0,0,w,h);g.strokeStyle='#d8b883';g.lineWidth=3;
 g.strokeRect(7,8,w-14,h-16);g.fillStyle='#f1d79f';g.textAlign='center';g.font='bold 39px "Noto Serif SC", serif';
 [...'屠龙与私奔'].forEach((c,i)=>g.fillText(c,w/2,92+i*53));
 for(const y of [30,h-30]){g.beginPath();g.arc(w/2,y,7,0,Math.PI*2);g.fill();}
});
const sequelSpineTexture=texture(96,420,(g,w,h)=>{
 g.fillStyle='#426f72';g.fillRect(0,0,w,h);g.strokeStyle='#c6bb8e';g.lineWidth=3;
 g.strokeRect(7,8,w-14,h-16);g.fillStyle='#e6dfb6';g.textAlign='center';g.font='bold 36px "Noto Serif SC", serif';
 [...'潮汐保密'].forEach((c,i)=>g.fillText(c,w/2,105+i*62));
 for(const y of [30,h-30]){g.beginPath();g.arc(w/2,y,7,0,Math.PI*2);g.fill();}
});
const serialSpineTexture=texture(96,420,(g,w,h)=>{
 g.fillStyle='#916345';g.fillRect(0,0,w,h);g.strokeStyle='#e7cb91';g.lineWidth=3;
 g.strokeRect(7,8,w-14,h-16);g.fillStyle='#f5e4ba';g.textAlign='center';g.font='bold 38px "Noto Serif SC", serif';
 [...'潮汐以北'].forEach((c,i)=>g.fillText(c,w/2,105+i*62));
 for(const y of [30,h-30]){g.beginPath();g.arc(w/2,y,7,0,Math.PI*2);g.fill();}
});
for(let shelf=0;shelf<4;shelf++){let z=-.94;const max=shelf===3?.63:.75;for(let j=0;j<10&&z<.9;j++){
 const w=.11+rand()*.15,h=.29+rand()*(max-.29),depth=.42+rand()*.11;
 const books=[0xf3d1b1,0xb9a7d7,0x829d9d,0xf1ece1,0x9279b4,0xd8a0ad,0xd0b782];
 const y=[.235,1.055,1.905,2.745][shelf]+h/2;
 const isNovel=shelf===2&&j===1,isSequel=shelf===2&&j===2,isSerial=shelf===2&&j===3;
 const parent=shelf===1&&j===1?(shelfBook=grp("shelf-book",0,0,0,lib)):isNovel?(novelBook=grp("novel-book",0,0,0,lib)):isSequel?(sequelBook=grp("sequel-book",0,0,0,lib)):isSerial?(serialBook=grp("serial-book",0,0,0,lib)):lib;
 box(parent,depth,h,w-.018,.20,y,z+w/2,isNovel?0x685078:isSequel?0x426f72:isSerial?0x916345:books[(j+shelf*3)%books.length],.016);
 if(isNovel){novelSpine=plane(parent,w-.022,h-.035,.20+depth/2+.012,y,z+w/2,tMat(novelSpineTexture),0,Math.PI/2);}
 else if(isSequel){sequelSpine=plane(parent,w-.022,h-.035,.20+depth/2+.012,y,z+w/2,tMat(sequelSpineTexture),0,Math.PI/2);}
 else if(isSerial){serialSpine=plane(parent,w-.022,h-.035,.20+depth/2+.012,y,z+w/2,tMat(serialSpineTexture),0,Math.PI/2);}
 else box(parent,.015,.022,w*.78,.20+depth/2+.006,y+h*.26,z+w/2,0xeee4ce,.005);
 z+=w;
}}
// The lavender volume stays on its original shelf, resting on the same base.
// A half-withdrawal is a reversible bookmark: enough cover is exposed to
// distinguish it from neighbors without lifting or dropping a loose book.
const shelfBookMotion=matchMedia('(prefers-reduced-motion: reduce)');
let shelfBookStart=null,shelfBookFrom=0,shelfBookTarget=0,shelfBookProgress=0,shelfBookMode='shelved';
const shelfBookDistance=.22,shelfBookDuration=620;
stage.dataset.shelfBook='shelved';
function shelfBookPose(p){shelfBookProgress=THREE.MathUtils.clamp(p,0,1);shelfBook.position.x=shelfBookDistance*shelfBookProgress;if(software)renderer.force=true}
function finishShelfBook(){shelfBookPose(shelfBookTarget);shelfBookStart=null;shelfBookMode=shelfBookTarget?'marked':'shelved';stage.dataset.shelfBook=shelfBookMode}
function settleShelfBook(){if(shelfBookStart!==null)finishShelfBook()}
function advanceShelfBook(t){if(shelfBookStart===null)return;const p=shelfBookMotion.matches?1:THREE.MathUtils.clamp((t-shelfBookStart)/shelfBookDuration,0,1);shelfBookPose(shelfBookFrom+(shelfBookTarget-shelfBookFrom)*p*p*(3-2*p));if(p===1)finishShelfBook()}
function toggleShelfBook(){if(currentRoom!=='study'||document.hidden||diary.open||letter.open||fieldbook.open||novelDialog.open)return '';advanceShelfBook(performance.now());if(shelfBookStart!==null)return '藏书 · 正在移动';shelfBookFrom=shelfBookProgress;shelfBookTarget=shelfBookMode==='shelved'?1:0;shelfBookStart=performance.now();shelfBookMode=shelfBookTarget?'marking':'returning';stage.dataset.shelfBook=shelfBookMode;if(shelfBookMotion.matches)finishShelfBook();return shelfBookTarget?'《月下札记》· 留在这里，下次接着读':'《月下札记》· 已收回原位'}
shelfBookMotion.addEventListener('change',()=>{advanceShelfBook(performance.now());placeShelfBookTag()});
// books stacked atop with small potted plant.
function plant(p,x,y,z,size=1){let g=grp(null,x,y,z,p);g.scale.setScalar(size);cyl(g,.22,.16,.37,0,.185,0,0xe2bdab);cyl(g,.19,.19,.03,0,.38,0,0x78645f);for(let i=0;i<7;i++){let a=i*2.39996, h=.30+rand()*.27;const leaf=sphere(g,.24,Math.cos(a)*.17,.47+h*.4,Math.sin(a)*.17,i%2?0x9bc1a3:0x6da78c,.46,1,.36);leaf.rotation.z=Math.cos(a)*.60;leaf.rotation.x=Math.sin(a)*.65;}return g}
plant(lib,.08,3.61,.62,.83);
// A tucked-away window perch: keep open floor and the central rug clear.
const perch=grp('perch',-2.55,0,-3.18);
for(const x of [-.67,.67])for(const z of [-.27,.27])box(perch,.12,.38,.12,x,.23,z,C.woodDark,.035);
box(perch,1.75,.16,.80,0,.45,0,0xe2bea7,.065);
box(perch,1.66,.20,.74,0,.61,0,0xcaafd9,.10);
const bolster=box(perch,1.49,.31,.24,0,.83,-.24,0xe9d9ef,.10);
const moonPillow=sphere(perch,.29,-.43,.78,.09,0xffe4be,1,.44,1.03);
const moonSeam=torus(perch,.22,.012,-.43,.892,.09,0xf5cda7);moonSeam.rotation.x=-Math.PI/2;
// Little botanical fieldbook replaces the existing decorative book on the perch.
// All geometry stays on the cushion, independent of the windowsill plant/watering can.
const fieldbookMesh=grp('fieldbook',.26,.71,.09,perch);
box(fieldbookMesh,.478,.024,.418,0,.012,0,0x71958a,.018);
box(fieldbookMesh,.442,.052,.386,.009,.047,0,0xfff3dc,.008);
for(let j=0;j<3;j++)box(fieldbookMesh,.42,.003,.006,.01,.028+j*.014,.194,0xd9c5a6,.001);
const fieldPageTex=texture(384,332,(g,w,h)=>{
 g.fillStyle='#fff3dc';g.fillRect(0,0,w,h);g.strokeStyle='#d8cdb3';g.strokeRect(16,16,w-32,h-32);
 g.fillStyle='#537e6b';g.beginPath();g.moveTo(187,261);g.bezierCurveTo(61,188,158,76,204,36);g.bezierCurveTo(300,101,277,209,187,261);g.fill();
 g.strokeStyle='#f6edca';g.lineWidth=4;g.beginPath();g.moveTo(188,265);g.quadraticCurveTo(203,160,204,48);g.stroke();
 for(let i=0;i<4;i++){const y=91+i*38,x=201-i*3;g.beginPath();g.moveTo(x,y+24);g.lineTo(x-46,y-7);g.moveTo(x,y+24);g.lineTo(x+37,y-15);g.stroke();}
 g.fillStyle='#688879';g.font='20px Georgia';g.textAlign='center';g.fillText('HERBARIUM',w/2,294);
});
plane(fieldbookMesh,.428,.375,.009,.074,0,tMat(fieldPageTex),-Math.PI/2);
const fieldCover=grp(null,-.239,.078,0,fieldbookMesh);
box(fieldCover,.478,.026,.418,.239,.013,0,0x86ae9a,.017);
const fieldCoverTex=texture(384,332,(g,w,h)=>{
 g.fillStyle='#86ae9a';g.fillRect(0,0,w,h);g.strokeStyle='#e5d2a4';g.lineWidth=3;g.strokeRect(18,18,w-36,h-36);
 g.fillStyle='#e9e7bd';g.beginPath();g.moveTo(186,205);g.bezierCurveTo(72,146,163,59,211,34);g.bezierCurveTo(293,104,265,182,186,205);g.fill();
 g.strokeStyle='#719785';g.lineWidth=4;g.beginPath();g.moveTo(179,218);g.quadraticCurveTo(206,126,211,51);g.stroke();
 g.strokeStyle='#e7d0a2';g.beginPath();g.arc(294,65,19,-Math.PI*.9,Math.PI*.7);g.stroke();
 g.fillStyle='#fdf6d9';g.font='27px Georgia';g.textAlign='center';g.fillText('FIELD NOTES',w/2,263);g.font='17px Georgia';g.fillText('WINDOW GARDEN',w/2,289);
});
plane(fieldCover,.450,.394,.239,.028,0,tMat(fieldCoverTex),-Math.PI/2);
box(fieldbookMesh,.035,.115,.418,-.222,.058,0,0x678775,.012);
const fieldRibbonMat=mat(0xcaad7f,{roughness:.9});
box(fieldbookMesh,.066,.012,.09,.143,.041,.23,fieldRibbonMat,.006);
let fieldCoverTarget=0;const fieldMotion=matchMedia('(prefers-reduced-motion: reduce)');
stage.dataset.fieldbook='closed';stage.dataset.fieldbookProgress='0';
function setFieldCover(open){fieldCoverTarget=open?1.86:0;stage.dataset.fieldbook=open?'open':'closed';if(software||fieldMotion.matches){fieldCover.rotation.z=fieldCoverTarget;if(software)renderer.force=true;}}
function advanceFieldbook(){if(Math.abs(fieldCover.rotation.z-fieldCoverTarget)>.006){fieldCover.rotation.z=fieldMotion.matches||software?fieldCoverTarget:THREE.MathUtils.lerp(fieldCover.rotation.z,fieldCoverTarget,.19);if(software)renderer.force=true;}else fieldCover.rotation.z=fieldCoverTarget;}

// A small, separately discoverable windowsill plant.
const sillPlant=grp('plant',-1.18,1.80,-3.58);
const leafPot=grp(null,0,0,0,sillPlant);
cyl(leafPot,.165,.125,.245,0,.122,0,0xd5b4a4,18);
cyl(leafPot,.179,.179,.048,0,.243,0,0xe9c4b3,18);
cyl(leafPot,.219,.219,.035,0,.017,0,0xe4c6b8,18);
const sillSoilMat=mat(0x866e62,{roughness:.9});
const sillSoil=cyl(leafPot,.147,.147,.022,0,.268,0,sillSoilMat,18);
const sillLeaves=[];
for(let i=0;i<6;i++){
 const a=i*2.39996,h=.35+(i%3)*.045,dx=Math.cos(a),dz=Math.sin(a);
 line(leafPot,[[0,.27,0],[dx*.06,.40,dz*.06],[dx*.13,h+.18,dz*.13]],.013,0x6a947e);
 const leaf=sphere(leafPot,.145,dx*.14,h+.20,dz*.14,i%2?0x97bca2:0x6a9d86,.49,1.16,.35);
 leaf.rotation.z=-dx*.75;leaf.rotation.x=dz*.75;
 sillLeaves.push({leaf,rx:leaf.rotation.x,rz:leaf.rotation.z});
}

// Moonlit garden detail: small sage metal watering can rests on the existing sill.
// It tips toward the soil under the leaves, with actual local 3D droplets and no floor footprint.
const sillCan=grp(null,.56,.012,.02,sillPlant);
cyl(sillCan,.122,.138,.226,0,.116,0,0x91afa9,18);
cyl(sillCan,.084,.112,.036,0,.237,0,0xb4c7b7,18);
cyl(sillCan,.070,.070,.007,0,.259,0,0x617a79,18);
const canHandle=torus(sillCan,.102,.019,.137,.143,0,0xc8b89d);canHandle.scale.set(.86,1,1);
line(sillCan,[[-.09,.113,0],[-.17,.142,0],[-.23,.201,0],[-.29,.245,0]],.028,0x8eaaa8);
const canTip=cyl(sillCan,.042,.028,.030,-.29,.245,0,0xd7c5a6,12);canTip.rotation.z=Math.PI*.67;
const canNozzle=new THREE.Vector3(-.298,.25,0);
const sillDrops=grp(null,0,0,0,sillPlant),sillDropMeshes=[];
for(let i=0;i<7;i++){
 const d=sphere(sillDrops,.014,0,0,0,mat(0xbdebf1,{roughness:.22}),.82,1.55,.82);d.castShadow=false;d.receiveShadow=false;sillDropMeshes.push(d);
}
sillDrops.visible=false;
const drySoil=new THREE.Color(0x866e62),wetSoil=new THREE.Color(0x4f433d);
const soilSip=new THREE.Vector3(.084,.281,.088);
let plantStart=-1,plantWetUntil=0,plantLastPaint=-Infinity;
stage.dataset.plantCare='dry';
function setPlantCareState(state){
 if(stage.dataset.plantCare!==state)stage.dataset.plantCare=state;
 const text=state==='watering'?'正在给窗台绿植浇水':state==='watered'?'窗台绿植的土壤还湿润':'给窗台小绿植浇水';
 plantTag.setAttribute('aria-label',text);
 plantTag.textContent=state==='watering'?'正在浇水':state==='watered'?'土壤湿润':'给绿植浇水';
}
function posePlantCare(p,moisture=null){
 const lift=THREE.MathUtils.smoothstep(p,0,.29)*(1-THREE.MathUtils.smoothstep(p,.76,1));
 const tilt=THREE.MathUtils.smoothstep(p,.22,.38)*(1-THREE.MathUtils.smoothstep(p,.72,.94));
 sillCan.position.set(.56-.06*lift,.012+.378*lift,.02+.11*lift);sillCan.rotation.z=.70*tilt;
 sillCan.updateMatrix();
 sillDrops.visible=p>=.385&&p<=.72;
 if(sillDrops.visible){
  const origin=canNozzle.clone().applyMatrix4(sillCan.matrix);
  for(const [i,d] of sillDropMeshes.entries()){
   const f=(p*9+i/sillDropMeshes.length)%1;
   d.position.copy(origin).lerp(soilSip,f);
   d.position.z+=.012*Math.sin(f*Math.PI)*(i%2?1:-1);
  }
 }
 const damp=moisture===null?THREE.MathUtils.smoothstep(p,.44,.75):moisture;
 sillSoilMat.color.copy(drySoil).lerp(wetSoil,damp);
 const leafRipple=(p>.46&&p<.94)?Math.sin((p-.46)*Math.PI/.48)*.067*Math.sin((p-.46)*22):0;
 for(const [i,{leaf,rx,rz}] of sillLeaves.entries()){leaf.rotation.x=rx+leafRipple*Math.cos(i*1.2);leaf.rotation.z=rz+leafRipple*Math.sin(i*1.2);}
}
function finishPlantCare(now){
 plantStart=-1;plantWetUntil=now+90000;posePlantCare(1,1);setPlantCareState('watered');
 if(software&&currentRoom==='study')renderer.force=true;
}
function beginPlantCare(){
 const now=performance.now();
 if(plantStart>=0)return '小绿植 · 正在慢慢喝水';
 if(plantWetUntil>now)return '小绿植 · 土还湿润，先别多浇';
 if(prefersReduced){finishPlantCare(now);return '小绿植 · 已喝饱一小口水'}
 plantStart=now;plantLastPaint=-Infinity;posePlantCare(0,0);setPlantCareState('watering');
 if(software)renderer.force=true;
 return '小绿植 · 浇一点水，慢慢长大';
}
function advancePlantCare(t){
 if(plantStart>=0){
  const p=Math.max(0,Math.min(1,(t-plantStart)/2900));
  if(p>=1){finishPlantCare(t);return;}
  if(software&&t-plantLastPaint<200)return;
  plantLastPaint=t;posePlantCare(p);
  if(software&&currentRoom==='study')renderer.force=true;
 }else if(plantWetUntil>0&&t>=plantWetUntil){
  plantWetUntil=0;posePlantCare(0,0);setPlantCareState('dry');
  if(software&&currentRoom==='study')renderer.force=true;
 }
}

// Bed, pillow and duvet.
const bed=grp(null,-2.63,0,1.76);
for(const x of [-1.09,1.09])for(const z of [-1.63,1.63])box(bed,.18,.28,.18,x,.17,z,C.woodDark,.04);
box(bed,2.60,.31,3.64,0,.41,0,0xcaa58f,.105);box(bed,2.42,.30,3.46,0,.71,0,0xffeee4,.13);
box(bed,2.66,.89,.21,0,1.01,-1.78,0xcba991,.1);box(bed,2.47,.67,.105,0,1.04,-1.63,0xd9b9ac,.09);
box(bed,2.24,.18,2.46,0,.93,.50,0xb4a1d5,.09);
box(bed,2.32,.11,.24,0,1.04,-.64,0xd9cbed,.05);
box(bed,.13,.34,2.46,-1.14,.83,.50,0xb5a0d2,.055);box(bed,.13,.34,2.46,1.14,.83,.50,0xae99cb,.055);
box(bed,2.24,.30,.14,0,.83,1.77,0xaa91c8,.06);
for(let z of [-.24,.24,.72,1.20,1.67])box(bed,2.15,.018,.014,0,1.025,z,0xc6b4e2,.004);
for(let x of [-.72,-.23,.26,.75])box(bed,.014,.018,2.36,x,1.025,.54,0xc6b4e2,.004);
for(const x of [-.55,.55]){const pillow=box(bed,.99,.24,.70,x,1.00,-1.12,0xfff3eb,.12);pillow.rotation.y=x*.07}
// plush dragon, sculpted with rounded shapes and curved tail.
const dragon=grp('dragon',-.48,1.13,.50,bed);dragon.rotation.y=.35;
sphere(dragon,.40,0,.28,0,0xf9f2ff,1.0,.87,.91);sphere(dragon,.35,0,.67,.06,0xfaf3ff,1.10,.91,1.01);
sphere(dragon,.19,0,.57,.31,0xf1e5f8,1.18,.67,.65);
for(const s of [-1,1]){sphere(dragon,.07,s*.145,.70,.33,0x514164,.61,1.14,.46);sphere(dragon,.014,s*.153,.725,.354,0xffffff);sphere(dragon,.047,s*.235,.61,.29,0xe9b8d4,1,.56,.46);
 const horn=cyl(dragon,.008,.095,.30,s*.19,.99,-.035,0xffead5,12);horn.rotation.z=-s*.29;
 const ear=sphere(dragon,.16,s*.30,.71,-.014,0xc9b5e5,.75,.39,.74);ear.rotation.z=s*.42;
 sphere(dragon,.14,s*.23,.15,.22,0xf7edfd,1,.74,1);
 const wing=new THREE.Shape();wing.moveTo(0,0);wing.quadraticCurveTo(.22,.34,.54,.37);wing.quadraticCurveTo(.53,.13,.45,.04);wing.quadraticCurveTo(.30,.13,.26,-.02);wing.quadraticCurveTo(.15,.08,0,0);const w=mesh(dragon,new THREE.ExtrudeGeometry(wing,{depth:.025,bevelEnabled:true,bevelSize:.024,bevelThickness:.02,bevelSegments:2,steps:1}),0xc5aee6,s*.24,.35,-.20);w.scale.x=s;w.rotation.y=s*.33;}
line(dragon,[[0,.19,-.28],[.30,.15,-.53],[.52,.17,-.42],[.58,.21,-.20]],.10,0xf4e8fb);
sphere(dragon,.10,.59,.22,-.17,0xb5a0da,1,.66,1.45);sphere(dragon,.027,0,.57,.425,0x866a9c,1,.65,.43);
// The gold moon cushion is one soft object: deform both the shell and its little
// highlight using the same smooth map in cushion coordinates, never the avatar.
const pillow2=grp('moon-cushion',.61,1.10,.60,bed);
const moonCushionBody=sphere(pillow2,.32,0,.10,0,0xe8c6a1,1.15,.49,1.08);
const moonCushionPatch=sphere(pillow2,.09,-.13,.23,.03,0xfce8c8,.85,.38,1.2);
const moonCushionParts=[moonCushionBody,moonCushionPatch].map(o=>({o,base:o.geometry.attributes.position.array.slice(),normals:o.geometry.attributes.normal.array.slice()}));
const moonCushionFloor=.10-.32*.49,moonCushionHeight=.64*.49;
const cushionMotion=matchMedia('(prefers-reduced-motion: reduce)');
const cushionKeys=[[0,0],[235,1],[515,-.24],[715,.10],[990,0]];
let cushionStart=null,cushionPress=0,cushionLastPaint=-Infinity;
stage.dataset.cushion='rest';
function applyCushion(p){
 cushionPress=p;
 const sy=1-.24*p;
 for(const {o,base,normals} of moonCushionParts){
  const pos=o.geometry.attributes.position,normal=o.geometry.attributes.normal;
  if(p===0){pos.array.set(base);normal.array.set(normals)}
  else for(let i=0;i<pos.count;i++){
   const k=i*3,x=base[k]*o.scale.x+o.position.x,y=base[k+1]*o.scale.y+o.position.y,z=base[k+2]*o.scale.z+o.position.z;
   const u=THREE.MathUtils.clamp((y-moonCushionFloor)/moonCushionHeight,0,1);
   const bulge=1+.04*p*Math.sin(Math.PI*u)**2;
   const slope=.04*p*Math.PI*Math.sin(2*Math.PI*u)/moonCushionHeight;
   pos.setXYZ(i,(x*bulge-o.position.x)/o.scale.x,(moonCushionFloor+(y-moonCushionFloor)*sy-o.position.y)/o.scale.y,(z*bulge-o.position.z)/o.scale.z);
   const nx=normals[k]/o.scale.x/bulge,nz=normals[k+2]/o.scale.z/bulge;
   const ny=(normals[k+1]/o.scale.y-slope*(x*nx+z*nz))/sy;
   const ax=nx*o.scale.x,ay=ny*o.scale.y,az=nz*o.scale.z,l=Math.hypot(ax,ay,az);
   normal.setXYZ(i,ax/l,ay/l,az/l);
  }
  pos.needsUpdate=true;normal.needsUpdate=true;o.geometry.computeBoundingBox();o.geometry.computeBoundingSphere();
 }
 if(software)renderer.force=true;
}
function settleCushion(){
 if(cushionStart===null&&cushionPress===0)return;
 cushionStart=null;applyCushion(0);stage.dataset.cushion='rest';
}
function cushionPose(t,force=false){
 if(cushionStart===null)return;
 const elapsed=Math.max(0,t-cushionStart);
 if(elapsed>=990||cushionMotion.matches){settleCushion();return}
 if(software&&!force&&t-cushionLastPaint<85)return;
 cushionLastPaint=t;
 for(let i=1;i<cushionKeys.length;i++){
  const [end,dest]=cushionKeys[i];if(elapsed>end)continue;
  const [begin,from]=cushionKeys[i-1],u=(elapsed-begin)/(end-begin);
  applyCushion(THREE.MathUtils.lerp(from,dest,u*u*(3-2*u)));
  stage.dataset.cushion=i===1?'pressing':i===2?'fluffing':'settling';break;
 }
}
function fluffCushion(){
 const t=performance.now();cushionPose(t,true);
 if(bedPrepareStart!==null)return '整理寝具 · 软垫正在挪动';
 if(cushionStart!==null)return '月牙软垫 · 轻轻回弹中';
 if(cushionMotion.matches)return '月牙软垫 · 蓬蓬松松的';
 cushionStart=t;cushionLastPaint=-Infinity;cushionPose(t,true);
 return '月牙软垫 · 拍一拍，蓬松一下';
}
cushionMotion.addEventListener('change',()=>{cushionPose(performance.now(),true)});
// Make room for a future rest action: the existing plush and cushion are
// moved as rigid household objects, not a substitute animation of the avatar.
// Both original object hierarchies and the original bed stay intact.
const bedPrepDuration=2550;
const bedPrepMotion=matchMedia('(prefers-reduced-motion: reduce)');
const bedPrepBase={
 dragon:{position:dragon.position.clone(),yaw:dragon.rotation.y},
 cushion:{position:pillow2.position.clone(),yaw:pillow2.rotation.y}
};
const bedPrepKeys={
 cushion:[
  [0,.61,1.10,.60,0],[130,.61,1.15,.60,0],
  [480,.61,1.15,1.37,0],[810,-.575,1.15,1.37,0],
  [935,-.575,1.0832,1.37,0],[2550,-.575,1.0832,1.37,0]
 ],
 dragon:[
  [0,-.48,1.13,.50,.35],[940,-.48,1.13,.50,.35],
  [1080,-.48,1.18,.50,.35],[1320,-.45354540735,1.18,.30694909186,.35],
  [1420,-.41215080139,1.18,.31395894460,.35+Math.PI/18],
  [1520,-.38677000054,1.18,.33861070773,.35+2*Math.PI/18],
  [1620,-.40666871206,1.18,.36260064982,.35+3*Math.PI/18],
  [1720,-.43522390263,1.18,.34839304976,.35+4*Math.PI/18],
  [1820,-.47394280704,1.18,.29081557378,.35+5*Math.PI/18],
  [1920,-.51276282044,1.18,.23151423242,.35+6*Math.PI/18],
  [2020,-.48559506325,1.18,.16966483411,.35+7*Math.PI/18],
  [2120,-.45624382809,1.18,.10784022944,.35+8*Math.PI/18],
  [2220,-.43805090814,1.18,.04854540735,.35+Math.PI/2],
  [2390,-.43805090814,1.18,.11854540735,.35+Math.PI/2],
  [2550,-.43805090814,1.089,.11854540735,.35+Math.PI/2]
 ]
};
let bedPrepareStart=null,bedPrepared=false,bedPreparingTo=false,bedPrepareProgress=0,bedPrepareLastPaint=-Infinity;
stage.dataset.bedPrep='idle';
function bedPrepPose(p){
 bedPrepareProgress=Math.max(0,Math.min(bedPrepDuration,p));
 for(const [name,obj] of [['cushion',pillow2],['dragon',dragon]]){
  const ks=bedPrepKeys[name],t=bedPrepareProgress;
  if(t===0){obj.position.copy(bedPrepBase[name].position);obj.rotation.y=bedPrepBase[name].yaw;continue}
  let i=1;while(i<ks.length-1&&t>ks[i][0])i++;
  const a=ks[i-1],b=ks[i],r=THREE.MathUtils.clamp((t-a[0])/(b[0]-a[0]),0,1),u=r*r*(3-2*r);
  obj.position.set(THREE.MathUtils.lerp(a[1],b[1],u),THREE.MathUtils.lerp(a[2],b[2],u),THREE.MathUtils.lerp(a[3],b[3],u));
  obj.rotation.y=THREE.MathUtils.lerp(a[4],b[4],u);
 }
 if(software)renderer.force=true;
}
function settleBedPrep(){
 if(bedPrepareStart===null)return;
 bedPrepared=bedPreparingTo;bedPrepareStart=null;bedPrepPose(bedPrepared?bedPrepDuration:0);
 stage.dataset.bedPrep=bedPrepared?'ready':'idle';
}
function advanceBedPrep(t,force=false){
 if(bedPrepareStart===null)return;
 const elapsed=Math.max(0,t-bedPrepareStart);
 if(elapsed>=bedPrepDuration||bedPrepMotion.matches){settleBedPrep();return}
 if(software&&!force&&t-bedPrepareLastPaint<85)return;bedPrepareLastPaint=t;
 bedPrepPose(bedPreparingTo?elapsed:bedPrepDuration-elapsed);
}
function toggleBedPrep(){
 if(currentRoom!=='study'||document.hidden||diary.open||letter.open||fieldbook.open||novelDialog.open)return '';
 advanceBedPrep(performance.now(),true);
 if(bedPrepareStart!==null)return '整理寝具 · 等小玩偶放稳';
 settleCushion();bedPreparingTo=!bedPrepared;bedPrepareStart=performance.now();bedPrepareLastPaint=-Infinity;
 stage.dataset.bedPrep=bedPreparingTo?'preparing':'returning';advanceBedPrep(performance.now(),true);
 return bedPreparingTo?'整理寝具 · 玩偶与软垫靠边，让床中央留出空间':'整理寝具 · 玩偶与软垫回到原处';
}
bedPrepMotion.addEventListener('change',()=>advanceBedPrep(performance.now(),true));

// Lavender rug, tassels and cozy floor pouf.
const rug=grp(null,.25,.065,.81);const rugTop=cyl(rug,1,1,.038,0,0,0,0xd7c3e8,64);rugTop.scale.set(1.78,1,1.49);const ring=torus(rug,1,.018,0,.025,0,0xf2e1ef);ring.rotation.x=-Math.PI/2;ring.scale.set(1.58,1.29,1);
const ring2=torus(rug,1,.018,0,.027,0,0xb49bd2);ring2.rotation.x=-Math.PI/2;ring2.scale.set(1.42,1.16,1);
const rugDesign=texture(512,448,(ctx,w,h)=>{ctx.clearRect(0,0,w,h);ctx.strokeStyle='#ffffffab';ctx.lineWidth=8;ctx.beginPath();ctx.ellipse(w/2,h/2,110,95,0,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#f9e8f6';ctx.beginPath();ctx.arc(w*.52,h*.50,52,0,Math.PI*2);ctx.fill();ctx.fillStyle='#d7c3e8';ctx.beginPath();ctx.arc(w*.56,h*.44,45,0,Math.PI*2);ctx.fill();for(let j=0;j<5;j++){const a=j*2.4;const x=w*.5+Math.cos(a)*85,y=h*.5+Math.sin(a)*72;ctx.fillStyle='#fff1d9';ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.fill()}});
plane(rug,2.6,2.24,0,.037,0,new THREE.MeshBasicMaterial({map:rugDesign,transparent:true,depthWrite:false}),-Math.PI/2);
for(let i=0;i<24;i++){const a=(i+.5)*Math.PI*2/24;const x=Math.cos(a),z=Math.sin(a);line(rug,[[1.73*x,.011,1.44*z],[1.83*x,.012,1.55*z]],.015,0xd8c1e7)}
const pouf=grp(null,2.95,0,1.67);cyl(pouf,.84,.78,.27,0,.20,0,0xa18abd,48);sphere(pouf,.85,0,.41,0,0xc8b2e4,1,.51,.97);sphere(pouf,.45,-.16,.78,-.23,0xdcd0ef,1,.55,.83);
// Desk area, workstation.
const desk=grp('desk',2.1,0,-2.76);for(const x of [-1.24,1.24])for(const z of [-.49,.49])box(desk,.13,1.46,.13,x,.77,z,C.woodDark,.032);box(desk,2.91,.17,1.34,0,1.55,0,0xe2c6ab,.065);box(desk,2.62,.085,1.11,0,1.434,0,0xa98475,.026);
// Hollow desk-side cabinet and real push/pull drawer; closed shape occupies the
// existing cabinet slot. Every stationery piece travels rigidly with the tray.
const drawerCase=grp(null,-.96,1.24,.02,desk);
const drawerShell=[
 box(drawerCase,.056,.41,1.12,-.302,0,0,0xd1ac95,.016),
 box(drawerCase,.056,.41,1.12,.302,0,0,0xd1ac95,.016),
 box(drawerCase,.55,.044,1.12,0,-.183,0,0xb08372,.012),
 box(drawerCase,.55,.040,1.12,0,.185,0,0xd1ac95,.012),
 box(drawerCase,.55,.322,.044,0,.0,-.538,0x966f64,.012)
];
const drawer=grp('desk-drawer',-.96,1.24,.02,desk),drawerTravel=.56;
// Actual shallow wooden tray; its two sides and handmade divider are visible.
const drawerTray=[
 box(drawer,.46,.034,1.067,.025,-.136,.0315,0xefceae,.008),
 box(drawer,.028,.184,1.056,-.191,-.030,.026,0xd4ac92,.009),
 box(drawer,.028,.184,1.056,.241,-.030,.026,0xd4ac92,.009),
 box(drawer,.404,.184,.026,.025,-.030,-.488,0xd4ac92,.008),
 box(drawer,.404,.059,.024,.025,-.086,.078,0xc9a386,.008),
 box(drawer,.404,.184,.026,.025,-.030,.545,0xd4ac92,.008),
 box(drawer,.58,.28,.065,0,.02,.59,0xddbda3,.025)
];
const drawerFront=drawerTray[drawerTray.length-1];
const drawerHandle=box(drawer,.24,.044,.078,0,.05,.64,C.gold,.012);
// Small lavender notebook, cream page block, moon badge on its cover.
const drawerPad=grp(null,-.052,-.1085,.333,drawer);
box(drawerPad,.232,.021,.272,0,0,0,0x907bb6,.008);
box(drawerPad,.218,.029,.258,0,.022,0,0xf9efdf,.008);
box(drawerPad,.236,.015,.276,0,.042,0,0xc6b3e1,.006);
box(drawerPad,.017,.056,.276,-.111,.021,0,0x917db6,.004);
const padMoonShape=new THREE.Shape();
padMoonShape.moveTo(.021,-.039);padMoonShape.bezierCurveTo(-.050,-.058,-.052,.030,.021,.039);
padMoonShape.bezierCurveTo(-.018,.018,-.018,-.024,.021,-.039);
const padMoon=mesh(drawerPad,new THREE.ShapeGeometry(padMoonShape,12),new THREE.MeshBasicMaterial({color:0xffefc9,side:THREE.DoubleSide}),0,.050,0);padMoon.rotation.x=-Math.PI/2;
// Two real miniature pencils with separate tips and erasers, lying in a channel.
const drawerPencils=grp(null,.131,-.1035,.319,drawer);
for(const [x,c] of [[-.025,0x95bfa5],[.035,0xd4a2c8]]){
 const pen=cyl(drawerPencils,.015,.015,.238,x,0,0,c,8);pen.rotation.x=Math.PI/2;
 const sharpened=cyl(drawerPencils,.003,.015,.038,x,0,.138,0xe7c49d,8);sharpened.rotation.x=Math.PI/2;
 const eraser=cyl(drawerPencils,.015,.015,.032,x,0,-.135,0xf2dccb,8);eraser.rotation.x=Math.PI/2;
}
// A tiny gold paper clip holds the blank notes left in the back compartment.
const drawerNote=grp(null,0,-.101,-.164,drawer);
box(drawerNote,.31,.038,.24,0,0,0,0xfff0dc,.005);
for(let i=0;i<3;i++)box(drawerNote,.27,.0015,.007,-.006,.020,-.060+i*.049,0xd7c6ba,0);
const drawerClip=torus(drawerNote,.039,.006,.090,.030,.059,C.gold);drawerClip.rotation.x=-Math.PI/2;drawerClip.scale.set(.68,1.20,1);
const drawerMotion=matchMedia('(prefers-reduced-motion: reduce)');
let drawerProgress=0,drawerStart=null,drawerFrom=0,drawerTarget=0,drawerLastPaint=-Infinity;
stage.dataset.drawer='closed';
function applyDrawer(p){drawerProgress=p;drawer.position.z=.02+p*drawerTravel;if(software)renderer.force=true;}
function settleDrawer(){
 if(drawerStart===null)return;
 drawerStart=null;applyDrawer(drawerTarget);stage.dataset.drawer=drawerTarget?'open':'closed';
}
function drawerPose(t,force=false){
 if(drawerStart===null)return;
 const elapsed=Math.max(0,t-drawerStart);
 if(elapsed>=700||drawerMotion.matches){settleDrawer();return;}
 if(software&&!force&&t-drawerLastPaint<85)return;
 drawerLastPaint=t;const u=elapsed/700;applyDrawer(THREE.MathUtils.lerp(drawerFrom,drawerTarget,u*u*(3-2*u)));
}
function toggleDrawer(){
 if(currentRoom!=='study'||diary.open||letter.open||fieldbook.open||novelDialog.open||document.hidden)return '';
 const t=performance.now();drawerPose(t,true);
 if(drawerStart!==null)return '书桌抽屉 · 慢慢推拉中';
 drawerFrom=drawerProgress;drawerTarget=drawerProgress===0?1:0;drawerStart=t;drawerLastPaint=-Infinity;
 stage.dataset.drawer=drawerTarget?'opening':'closing';drawerPose(t,true);
 return drawerTarget?'书桌抽屉 · 文具都收在这里':'书桌抽屉 · 已收好';
}
drawerMotion.addEventListener('change',()=>{drawerPose(performance.now(),true);});
box(desk,1.45,.045,.93,-.08,1.672,.04,0x726779,.03);box(desk,1.35,.038,.48,-.08,1.713,.18,0x9184a4,.024);
for(let ix=0;ix<10;ix++)for(let iz=0;iz<3;iz++)box(desk,.103,.022,.095,-.63+ix*.122,1.744,.02+iz*.117,0xe7dff0,.012);
// The original lid geometry is unchanged when open. The axis lies on the
// rear base, with a rigid offset from the original screen origin. At 100%
// closure the exact old screen surface is horizontal above the actual keys.
const laptopPivot=grp(null,-.08,1.773,-.37352106,desk);
const laptop=grp('laptop',0,1.706-laptopPivot.position.y,-.43-laptopPivot.position.z,laptopPivot);
laptop.rotation.x=-.17;box(laptop,1.46,.90,.055,0,.44,0,0x756d8e,.042);box(laptop,1.35,.79,.014,0,.44,.035,0x262940,.021);
// Two small hinge supports stand on the real rear base; a coaxial barrel
// pivots with the lid. The narrow post stays clear of the swept screen.
const laptopSupports=[],laptopBarrels=[];
for(const x of [-.60,.60]){
 const support=box(desk,.11,1.768-1.6945,.020,-.08+x,(1.768+1.6945)/2,laptopPivot.position.z,0x82718e,.004);
 laptopSupports.push(support);
 const barrel=cyl(laptopPivot,.041,.041,.11,x,0,0,0x9f8fa9,24);barrel.rotation.z=Math.PI/2;laptopBarrels.push(barrel);
}
const screen=texture(768,440,(g,w,h)=>{g.fillStyle='#29283e';g.fillRect(0,0,w,h);g.fillStyle='#393850';g.fillRect(0,0,w,38);for(const [i,c] of ['#ed9db8','#f0d595','#92d1a3'].entries()){g.fillStyle=c;g.beginPath();g.arc(21+i*23,19,6,0,Math.PI*2);g.fill()}g.font='22px monospace';g.fillStyle='#b7a5e6';g.fillText('~/moon-nook',30,87);g.fillStyle='#c9e4ca';g.fillText('> hello, little world;',30,136);g.fillStyle='#efdfb8';g.fillText('> build something lovely',30,182);g.fillStyle='#a9b4eb';g.fillText('status:  active',30,228);g.fillStyle='#9479c2';g.fillRect(30,258,16,22);g.strokeStyle='#553d75';g.strokeRect(30,315,695,90);g.fillStyle='#d3c6e5';g.font='19px Georgia';g.fillText('No rush. The moon is still here.',53,365);});
const laptopScreenMaterial=new THREE.MeshBasicMaterial({map:screen});
const laptopScreen=plane(laptop,1.27,.71,0,.44,.049,laptopScreenMaterial);
// A real upper-edge latch, not a transparent hitbox. The lid's rear emblem
// sits on the outside so it becomes visible when the screen is folded.
const laptopLatch=grp('laptop-latch',0,.842,.033,laptop);
box(laptopLatch,.34,.065,.019,0,0,0,0xb7a2cc,.010);
const laptopBadgeTex=texture(96,96,(g,w,h)=>{g.clearRect(0,0,w,h);g.fillStyle='#ede0f4';g.beginPath();g.arc(46,48,27,0,Math.PI*2);g.fill();g.globalCompositeOperation='destination-out';g.beginPath();g.arc(58,39,25,0,Math.PI*2);g.fill();});
const laptopBadge=plane(laptop,.19,.19,0,.44,-.028,tMat(laptopBadgeTex,{transparent:true,depthWrite:false}),0,Math.PI);
let laptopOn=true;
const laptopOff=texture(128,72,(g,w,h)=>{const grad=g.createLinearGradient(0,0,w,h);grad.addColorStop(0,'#252337');grad.addColorStop(1,'#4c435a');g.fillStyle=grad;g.fillRect(0,0,w,h);});
const laptopMotion=matchMedia('(prefers-reduced-motion: reduce)');
let laptopLid=0,laptopLidMode='open',laptopLidStart=null,laptopLidTarget=0,laptopLidFrom=0,laptopLidDuration=680,laptopRememberPower=true,laptopPendingDiary=false;
stage.dataset.laptop='on';stage.dataset.laptopLid='open';
function setLaptopDisplay(on){laptopOn=on;laptopScreenMaterial.map=on?screen:laptopOff;laptopScreenMaterial.needsUpdate=true;stage.dataset.laptop=on?'on':'off';if(software)renderer.force=true;}
function toggleLaptop(){if(laptopLidMode!=='open'||currentRoom!=='study'||document.hidden||diary.open||letter.open||fieldbook.open||novelDialog.open)return null;setLaptopDisplay(!laptopOn);laptopRememberPower=laptopOn;return laptopOn?'电脑 · 屏幕已点亮':'电脑 · 屏幕休眠';}
function laptopLidPose(p){laptopLid=Math.max(0,Math.min(1,p));laptopPivot.rotation.x=(Math.PI/2+.17)*laptopLid;if(software)renderer.force=true;}
function finishLaptopLid(permitDiary=true){laptopLidPose(laptopLidTarget);laptopLidStart=null;laptopLidMode=laptopLidTarget?'closed':'open';stage.dataset.laptopLid=laptopLidMode;if(laptopLidMode==='open')setLaptopDisplay(laptopRememberPower);const want=laptopPendingDiary;laptopPendingDiary=false;if(want&&laptopLidMode==='open'&&permitDiary&&currentRoom==='study'&&!document.hidden&&!diary.open&&!letter.open&&!fieldbook.open&&!novelDialog.open)showDiary();}
function advanceLaptopLid(t){if(laptopLidStart===null)return;if(laptopMotion.matches){finishLaptopLid();return}const p=Math.max(0,Math.min(1,(t-laptopLidStart)/laptopLidDuration));const ease=p*p*(3-2*p);laptopLidPose(laptopLidFrom+(laptopLidTarget-laptopLidFrom)*ease);if(p===1)finishLaptopLid();}
function settleLaptopLid(){if(laptopLidStart!==null)finishLaptopLid(false);laptopPendingDiary=false;}
function moveLaptopLid(target,t=performance.now()){if(laptopLidMode==='open'&&target===1){laptopRememberPower=laptopOn;setLaptopDisplay(false);}laptopLidTarget=target;laptopLidFrom=laptopLid;laptopLidStart=t;laptopLidDuration=Math.max(100,680*Math.abs(target-laptopLid));laptopLidMode=target?'closing':'opening';stage.dataset.laptopLid=laptopLidMode;if(laptopMotion.matches)finishLaptopLid();}
function toggleLaptopLid(){if(currentRoom!=='study'||document.hidden||diary.open||letter.open||fieldbook.open||novelDialog.open)return '';advanceLaptopLid(performance.now());if(diary.open||letter.open||fieldbook.open||novelDialog.open)return '';if(laptopLidStart!==null)return '电脑 · 正在转动屏幕';if(laptopLidMode==='open'){if(Math.abs(journalCover.rotation.z)>.002||coverTarget!==0)return '电脑 · 等日记封面收好再合盖';moveLaptopLid(1);return '电脑 · 合上盖子，先休息一下';}moveLaptopLid(0);return '电脑 · 打开盖子，准备好啦';}
laptopMotion.addEventListener('change',()=>{advanceLaptopLid(performance.now());placeLaptopTags();});
box(desk,.45,.07,.30,.83,1.67,.40,0xc8bce2,.10);
// A little fifteen-second hourglass on the existing lavender desk mat.
// The stand stays still; only the symmetric brass/glass body actually turns.
// The two conical sand piles conserve volume through cbrt scaling.
const sandglass=grp('sandglass',.852,1.705,.40,desk);
const sandFoot=box(sandglass,.40,.043,.25,0,.022,0,0x927eab,.024);
box(sandglass,.35,.012,.205,0,.049,0,0xead1a5,.009);
const sandPivot=grp(null,0,.415,0,sandglass);
for(const side of [-1,1]){
 const x=side*.166;
 cyl(sandglass,.022,.025,.347,x,.228,0,C.woodDark,16);
 sphere(sandglass,.026,x,.415,0,C.gold);
 const axle=cyl(sandglass,.018,.018,.040,side*.147,.415,0,C.gold,12);axle.rotation.z=Math.PI/2;
}
for(const side of [-1,1]){
 const y=side*.265;
 cyl(sandPivot,.135,.135,.028,0,y,0,0xd4ae77,24);
 cyl(sandPivot,.107,.107,.015,0,y+side*.019,0,0xeee0cc,24);
}
for(const x of [-.125,.125])cyl(sandPivot,.009,.009,.503,x,0,0,C.gold,12);
const glassCurve=[[.113,-.251],[.128,-.234],[.124,-.191],[.115,-.155],[.094,-.106],[.056,-.05],[.023,-.018],[.018,0],
 [.023,.018],[.056,.05],[.094,.106],[.115,.155],[.124,.191],[.128,.234],[.113,.251]];
const glassGeo=new THREE.LatheGeometry(glassCurve.map(([r,y])=>new THREE.Vector2(r,y)),software?20:32);
const glassMat=mat(0xe3edf2,{transparent:true,opacity:.24,depthWrite:false,roughness:.26,side:THREE.DoubleSide});
const glassShell=mesh(sandPivot,glassGeo,glassMat);glassShell.castShadow=false;glassShell.receiveShadow=false;
for(const side of [-1,1]){
 const trim=torus(sandPivot,.122,.008,0,side*.237,0,0xe5e1ec);trim.rotation.x=Math.PI/2;
}
const sandContents=grp(null,0,.415,0,sandglass);
const sandColor=mat(0xd7a66a,{roughness:1});
const upperSand=mesh(sandContents,new THREE.CylinderGeometry(1,0,1,24),sandColor);
const lowerSand=mesh(sandContents,new THREE.ConeGeometry(1,1,24),sandColor);
const sandStream=mesh(sandContents,new THREE.CylinderGeometry(.006,.006,1,10),0xe4b97a);sandStream.castShadow=false;
const sandIndicator=mat(0x8b7ba7,{emissive:0xd4b077,emissiveIntensity:0});
const sandGem=sphere(sandglass,.026,0,.061,.086,sandIndicator,1,.58,1);
const sandMotion=matchMedia('(prefers-reduced-motion: reduce)');
const SAND_FLIP=620,SAND_SETTLE=180,SAND_FLOW=15000;
let sandStart=null,sandTurn=0,sandFrom=0,sandMode='ready',sandProgress=1,sandLastPaint=-Infinity;
let sandRenderedReduced=null;
function sandPile(o,amount,anchor,up){
 const s=Math.cbrt(Math.max(0,Math.min(1,amount))),h=.150*s,r=.098*s;
 o.visible=s>1e-5;o.scale.set(r,h,r);o.position.y=anchor+(up?1:-1)*h*.5;
}
function sandFill(progress,settle=1,flow=false){
 const p=THREE.MathUtils.clamp(progress,0,1);
 // The inverted old pile first sits at the upper outer cap and then
 // settles toward the neck; the bottom pile grows from the outer cap.
 sandPile(upperSand,1-p,THREE.MathUtils.lerp(.095,.010,settle),true);
 sandPile(lowerSand,p,-.245,true);
 const bottomTop=-.245+.150*Math.cbrt(p);
 sandStream.visible=flow&&p<1&&p>=0;
 sandStream.position.y=(.010+bottomTop)*.5;sandStream.scale.y=.010-bottomTop;
 sandProgress=p;
 stage.dataset.sandglassProgress=String(Math.floor(p*100+.00001));
}
function sandPose(t,force=false){
 if(sandStart===null)return;
 const elapsed=Math.max(0,t-sandStart),reduced=sandMotion.matches;
 const end=SAND_FLIP+SAND_SETTLE+SAND_FLOW;
 if(software&&!force&&elapsed<end&&reduced===sandRenderedReduced&&t-sandLastPaint<(elapsed<SAND_FLIP?140:500))return;
 sandLastPaint=t;sandRenderedReduced=reduced;
 const prevMode=sandMode,prevProgress=sandProgress,prevAngle=sandPivot.rotation.x,prevStream=sandStream.visible;
 if(elapsed<SAND_FLIP&&!reduced){
  const f=elapsed/SAND_FLIP,e=f*f*(3-2*f);
  sandPivot.rotation.x=(sandFrom+e)*Math.PI;sandContents.rotation.x=e*Math.PI;sandFill(1);
  sandMode='flipping';
 }else {
  sandPivot.rotation.x=(1-sandFrom)*Math.PI;sandContents.rotation.x=0;
  if(elapsed<SAND_FLIP+SAND_SETTLE){
   const settle=reduced?1:THREE.MathUtils.clamp((elapsed-SAND_FLIP)/SAND_SETTLE,0,1);
   sandFill(0,settle,false);sandMode='flipping';
  }else{
   const raw=THREE.MathUtils.clamp((elapsed-SAND_FLIP-SAND_SETTLE)/SAND_FLOW,0,1);
   const progress=reduced&&raw<1?Math.floor(raw*4)/4:raw;
   sandFill(progress,1,!reduced&&raw<1);sandMode=raw<1?'flowing':'finished';
   if(raw===1){sandTurn=1-sandFrom;sandStart=null;}
  }
 }
 stage.dataset.sandglass=sandMode;
 const active=sandStart!==null;
 sandIndicator.color.setHex(active?0xe4bc7d:sandMode==='finished'?0xc6a4e4:0x8b7ba7);
 sandIndicator.emissiveIntensity=active?.16:0;
 if(software&&currentRoom==='study'&&!document.hidden&&!diary.open&&!letter.open&&!fieldbook.open&&!novelDialog.open&&
   (prevMode!==sandMode||prevProgress!==sandProgress||prevAngle!==sandPivot.rotation.x||prevStream!==sandStream.visible||force))renderer.force=true;
}
function beginSandglass(){
 if(currentRoom!=='study'||diary.open||letter.open||fieldbook.open||novelDialog.open||document.hidden)return '';
 const now=performance.now();sandPose(now,true);
 if(sandStart!==null)return '星砂沙漏 · 正在静静落下';
 sandFrom=sandTurn;sandStart=now;sandLastPaint=-Infinity;sandPose(now,true);
 return '星砂沙漏 · 给自己留十五秒';
}
sandFill(1);stage.dataset.sandglass=sandMode;

// A tiny celestial chart on its own stand, tucked beside the laptop (not on the walking route).
// The three patterns are hand-authored decorative constellations, not a real sky location feed.
const starMap=grp('star-map',-1.105,1.65,-.405,desk);
box(starMap,.46,.058,.28,0,.023,0,0xc9a587,.03);
box(starMap,.09,.43,.09,0,.24,-.07,C.woodDark,.02);
const starMapDial=grp(null,0,.30,.025,starMap);starMapDial.rotation.x=-.12;
const dialBack=cyl(starMapDial,.232,.232,.055,0,0,0,C.gold,28);dialBack.rotation.x=Math.PI/2;
const constellations=[
 {name:'MOON PATH',label:'月之小径',nodes:[[-.11,.07],[-.05,.12],[.035,.065],[.075,-.045],[.02,-.125]],edges:[[0,1],[1,2],[2,3],[3,4]]},
 {name:'DRAGON',label:'小龙星座',nodes:[[-.13,-.035],[-.06,.09],[.01,.032],[.085,.11],[.12,-.013],[.06,-.10],[-.045,-.075]],edges:[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6]]},
 {name:'LANTERN',label:'窗前小灯',nodes:[[0,.13],[-.08,.05],[-.075,-.095],[.075,-.095],[.08,.05],[0,-.14]],edges:[[0,1],[1,2],[2,3],[3,4],[4,0],[2,5],[5,3]]}
];
function drawStarMap(entry){return texture(384,384,(g,w,h)=>{
 g.clearRect(0,0,w,h);g.save();g.beginPath();g.arc(w/2,h/2,w*.489,0,Math.PI*2);g.clip();
 g.fillStyle='#33304e';g.fillRect(0,0,w,h);
 for(const r of [w*.41,w*.31,w*.20]){g.strokeStyle='#82799e';g.lineWidth=2;g.beginPath();g.arc(w/2,h/2,r,0,Math.PI*2);g.stroke()}
 g.strokeStyle='#a993bc';g.lineWidth=2;for(let i=0;i<12;i++){const a=i*Math.PI/6;g.beginPath();g.moveTo(w/2+Math.cos(a)*w*.38,h/2+Math.sin(a)*w*.38);g.lineTo(w/2+Math.cos(a)*w*.43,h/2+Math.sin(a)*w*.43);g.stroke()}
 const pt=([x,y])=>[w/2+x/.44*w,h/2-y/.44*h];
 for(let i=0;i<25;i++){const x=w*.19+((i*67)%67+w*.64*(.5+.5*Math.sin(i*2.91))),y=h*.19+h*.63*(.5+.5*Math.cos(i*3.07));g.fillStyle='#b8aacb';g.beginPath();g.arc(x,y,1.6,0,Math.PI*2);g.fill()}
 g.strokeStyle='#dcc5e7';g.lineWidth=3;for(const [i,j] of entry.edges){const a=pt(entry.nodes[i]),b=pt(entry.nodes[j]);g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke()}
 for(const n of entry.nodes){const a=pt(n);g.fillStyle='#f5d697';g.beginPath();g.arc(...a,6,0,Math.PI*2);g.fill()}
 g.font='bold 19px Georgia';g.textAlign='center';g.fillStyle='#f3dfb5';g.fillText(entry.name,w/2,h*.92);g.restore();
});}
const chartTextures=constellations.map(drawStarMap);
const chartMat=new THREE.MeshBasicMaterial({map:chartTextures[0],transparent:true,depthWrite:false});
const chartFace=mesh(starMapDial,new THREE.CircleGeometry(.215,40),chartMat,0,0,.035);chartFace.castShadow=false;
for(const x of [-.165,.165])sphere(starMap,.025,x,.095,.09,C.gold);
let chartIndex=0,chartPulse=0;
stage.dataset.starMap=constellations[0].name;
function turnStarMap(){chartIndex=(chartIndex+1)%constellations.length;chartMat.map=chartTextures[chartIndex];chartMat.needsUpdate=true;stage.dataset.starMap=constellations[chartIndex].name;chartPulse=Date.now();if(!prefersReduced)starMapDial.rotation.z=-.13;if(software)renderer.force=true;return constellations[chartIndex].label;}

// Desk lamp.
const lamp=grp('lamp',1.204,1.64,-.36,desk);cyl(lamp,.18,.22,.08,0,.04,0,0xe4be8e);line(lamp,[[0,.08,0],[0,.5,0],[-.13,.76,0],[-.24,.82,.025]],.034,C.gold);
const shadeMat=mat(0xffe1bf,{emissive:0xf2b77c,emissiveIntensity:.20});
const shade=cyl(lamp,.11,.29,.23,-.22,.82,.024,shadeMat,24);shade.rotation.z=-.2;
const bulbMat=mat(0xfff2bd,{emissive:0xffd490,emissiveIntensity:2});sphere(lamp,.08,-.24,.69,.04,bulbMat);
const lampRim=torus(lamp,.285,.013,-.244,.711,.024,C.gold);lampRim.rotation.x=-Math.PI/2;
let lampOn=true;
function updateLamp(){
 lampGlow.intensity=lampOn?(day?2:15):0;
 shadeMat.color.setHex(lampOn?0xffe1bf:0xd4bfd9);
 shadeMat.emissiveIntensity=lampOn?(day?.08:.35):0;
 bulbMat.color.setHex(lampOn?0xfff2bd:0xc2b6ca);
 bulbMat.emissiveIntensity=lampOn?(day?.7:2):0;
 if(software)renderer.force=true;
}
// Actual bound desk journal. A hinge at the left spine opens the cover.
const journal=grp('diary',-1.025,1.64,.37,desk);journal.rotation.y=-.12;
box(journal,.75,.026,.48,0,.017,0,0x9d86be,.025);
box(journal,.692,.059,.438,.017,.058,0,0xfff1df,.010);
for(let j=0;j<3;j++)box(journal,.64,.006,.004,.032,.04+j*.017,.219,0xd9c7ba,.001);
const journalPaper=texture(512,344,(g,w,h)=>{g.fillStyle='#fff1df';g.fillRect(0,0,w,h);g.fillStyle='#a38bb5';g.font='27px Georgia';g.fillText('December 27',37,49);g.strokeStyle='#d9c9d8';g.lineWidth=2;for(let y=85;y<305;y+=33){g.beginPath();g.moveTo(37,y);g.lineTo(476,y);g.stroke();}g.fillStyle='#a38bb5';g.font='40px Georgia';g.fillText('☾',444,48);});
plane(journal,.66,.42,.026,.090,0,tMat(journalPaper),-Math.PI/2);
const journalCover=grp(null,-.365,.096,0,journal);
box(journalCover,.756,.040,.489,.366,.023,0,0xb19ace,.024);
const coverTexture=texture(512,344,(g,w,h)=>{g.fillStyle='#b39bd2';g.fillRect(0,0,w,h);g.strokeStyle='#ead8a9';g.lineWidth=6;g.strokeRect(19,19,w-38,h-38);g.strokeStyle='#d8c5df';g.lineWidth=2;g.strokeRect(29,29,w-58,h-58);g.fillStyle='#ffedc6';g.beginPath();g.arc(w/2,h*.34,43,0,Math.PI*2);g.fill();g.fillStyle='#b39bd2';g.beginPath();g.arc(w/2+17,h*.31,37,0,Math.PI*2);g.fill();g.fillStyle='#fff5e2';g.textAlign='center';g.font='bold 32px Georgia';g.fillText('MOON JOURNAL',w/2,h*.67);g.font='18px Georgia';g.fillText('TSUKIHANE',w/2,h*.79);});
plane(journalCover,.716,.455,.366,.046,0,tMat(coverTexture),-Math.PI/2);
box(journal,.043,.115,.485,-.365,.064,0,0x8e78b0,.016);
line(desk,[[-1.34,1.67,.115],[-.95,1.67,.115]],.016,C.deep);

// Desk chair.
const chair=grp(null,2.0,0,-1.39);chair.rotation.y=.17;for(const x of [-.40,.40])for(const z of [-.35,.35])box(chair,.09,.72,.09,x,.39,z,C.woodDark,.025);box(chair,1.02,.19,.89,0,.80,0,0xcfb9e0,.085);for(const x of [-.40,.40])box(chair,.10,.67,.11,x,1.11,.38,C.woodDark,.022);box(chair,.93,.64,.16,0,1.36,.41,0xb9a2d6,.075);
plant(house,4.03,.05,-.68,1.55); // Keep the new bathroom doorway unobstructed.
// Low tea table and tea set.
const tea=grp('tea',1.66,0,2.49);
for(const x of [-.36,.36])for(const z of [-.28,.28])box(tea,.10,.44,.10,x,.24,z,0xb88d78,.026);box(tea,1.06,.15,.83,0,.52,0,0xe3c3ac,.12);
const saucer=cyl(tea,.22,.20,.042,-.23,.617,.07,0xf6e6ef);
// The tea ritual changes only the existing cup: a ceramic shell and variable
// meniscus inside its real cavity. One click takes a sip; an empty cup refills.
const teaCup=grp('tea-cup',-.23,.75,.07,tea);
const teaProfile=[[0,-.11],[.095,-.11],[.108,-.102],[.14,.095],[.14,.105],[.135,.11],[.124,.11],[.121,.105],[.118,.096],[.096,-.083],[0,-.083]];
const cupSegments=32;
const teaShell=mesh(teaCup,new THREE.LatheGeometry(teaProfile.map(v=>new THREE.Vector2(...v)),cupSegments),mat(0xc3addd,{roughness:.62}));
const teaHandle=torus(teaCup,.080,.022,.16,.015,0,0xc6b2e1);teaHandle.rotation.y=0;
const teaLiquidMat=mat(0x916e63,{roughness:.52});
const teaLiquid=mesh(teaCup,new THREE.CircleGeometry(1,cupSegments),teaLiquidMat);teaLiquid.rotation.x=-Math.PI/2;teaLiquid.castShadow=false;
const teaMin=-.083,teaFillMax=.078,teaRI=.096,teaSlope=(.118-.096)/(.096-teaMin),teaDepth=teaFillMax-teaMin;
function teaVolume(h){return teaRI*teaRI*h+teaRI*teaSlope*h*h+teaSlope*teaSlope*h*h*h/3;}
function teaHeight(fill){
 const target=teaVolume(teaDepth)*Math.max(0,Math.min(1,fill));let lo=0,hi=teaDepth;
 for(let i=0;i<24;i++){const mid=(lo+hi)/2;if(teaVolume(mid)<target)lo=mid;else hi=mid}
 return (lo+hi)/2;
}
let teaSteamReady=false,teaPortions=3,teaVisual=1,teaFrom=1,teaMotionStart=null,teaLastPaint=-Infinity;
const teaMotion=matchMedia('(prefers-reduced-motion: reduce)');
function teaApply(fill){
 teaVisual=Math.max(0,Math.min(1,fill));const h=teaHeight(teaVisual),r=teaRI+teaSlope*h-.001;
 teaLiquid.position.y=teaMin+h;teaLiquid.scale.set(r,r,1);
 teaLiquid.visible=teaVisual>0.0001;
 if(teaSteamReady)updateTeaSteam(teaMotion.matches?0:performance.now()*.001);
 teaLiquidMat.color.setHex(0x916e63);
 if(software&&(!teaSteamReady||(currentRoom==='study'&&!document.hidden&&!diary.open&&!letter.open&&!fieldbook.open&&!novelDialog.open)))renderer.force=true;
}
function teaPose(t,force=false){
 if(teaMotionStart===null)return;
 const elapsed=Math.max(0,t-teaMotionStart),reduced=teaMotion.matches;
 if(software&&!force&&elapsed<360&&!reduced&&t-teaLastPaint<120)return;
 teaLastPaint=t;const f=reduced?1:Math.min(1,elapsed/360),ease=f*f*(3-2*f);
 teaApply(teaFrom+(teaPortions/3-teaFrom)*ease);
 if(f===1){teaMotionStart=null;stage.dataset.teaState=teaPortions?'ready':'empty'}
}
function sipTea(){
 if(currentRoom!=='study'||diary.open||letter.open||fieldbook.open||novelDialog.open||document.hidden)return null;
 const now=performance.now();teaPose(now,true);
 if(teaMotionStart!==null)return '茶杯 · 稍等，茶汤正在平静下来';
 const refill=teaPortions===0;teaFrom=teaVisual;teaPortions=refill?3:teaPortions-1;
 stage.dataset.teaPortions=String(teaPortions);
 teaMotionStart=now;teaLastPaint=-Infinity;stage.dataset.teaState='changing';teaPose(now,true);
 return refill?'茶杯 · 续上一杯暖茶':teaPortions?'茶杯 · 小口暖茶，还剩 '+teaPortions+' / 3':'茶杯 · 喝完啦，再轻点可以续杯';
}
teaApply(1);stage.dataset.teaState='ready';stage.dataset.teaPortions='3';
cyl(tea,.23,.23,.040,.26,.618,-.02,0xffe9e0);for(let i=0;i<3;i++){const a=i*2.15;const cookie=cyl(tea,.085,.083,.046,.26+Math.sin(a)*.105,.663,-.02+Math.cos(a)*.095,0xd0a278,16);sphere(tea,.015,cookie.position.x+.018,.69,cookie.position.z+.013,0x765449);}
const steam=grp(null,0,.14,0,teaCup),steamWisps=[];
for(let i=0;i<3;i++){const wisp=grp(null,(i-1)*.032,0,0,steam),m=mat(0xf3e9fa,{transparent:true,opacity:.38,depthWrite:false});const puff=line(wisp,[[0,0,0],[.035,.06,.01],[.012,.12,.018],[-.015,.18,.02]],.012,m);puff.castShadow=false;puff.receiveShadow=false;puff.raycast=()=>{};steamWisps.push({wisp,m,i});}
teaSteamReady=true;
function updateTeaSteam(seconds){if(teaMotion.matches)seconds=0;steam.visible=teaVisual>.0001;for(const {wisp,m,i} of steamWisps){const p=(seconds*.37+i/3)%1;wisp.position.y=.27*p;wisp.position.x=(i-1)*.032+.038*Math.sin(p*Math.PI*2+i);wisp.rotation.y=.1*Math.sin(seconds*.65+i);wisp.scale.setScalar(.7+.65*p);m.opacity=.48*Math.sin(p*Math.PI)*(1-.24*p)*Math.sqrt(teaVisual)}}
// Working mailbox: hollow body, actual hinged door and a removable paper envelope.
// All added geometry stays above the existing stand; no new floor obstacle.
const mail=grp('mail',-.88,0,-2.34);
box(mail,.83,1.06,.84,0,.57,0,C.wood,.045);box(mail,.95,.11,.94,0,1.12,0,0xe6c7af,.045);
// Shell surfaces form the real cavity rather than a solid box behind the door.
box(mail,.73,.07,.63,0,1.235,0,0xbba7dc,.025);
box(mail,.73,.28,.065,0,1.403,-.28,0xbba7dc,.025);
for(const x of [-.334,.334])box(mail,.062,.285,.57,x,1.405,0,0xbba7dc,.025);
box(mail,.60,.016,.515,0,1.279,-.022,0x73638f,.009);
const postalArch=new THREE.Shape(),rOuter=.33,rInner=.267;
postalArch.moveTo(-rOuter,0);
for(let i=1;i<=24;i++){const a=Math.PI-i*Math.PI/24;postalArch.lineTo(rOuter*Math.cos(a),rOuter*Math.sin(a));}
postalArch.lineTo(rInner,0);
for(let i=1;i<=24;i++){const a=i*Math.PI/24;postalArch.lineTo(rInner*Math.cos(a),rInner*Math.sin(a));}
postalArch.closePath();
const postalRoof=mesh(mail,new THREE.ExtrudeGeometry(postalArch,{depth:.72,bevelEnabled:false,steps:1}),0xbba7dc,-.36,1.46,0);
postalRoof.rotation.y=Math.PI/2;
const sideArch=new THREE.Shape();sideArch.moveTo(-.30,0);
for(let i=1;i<=24;i++){const a=Math.PI-i*Math.PI/24;sideArch.lineTo(.30*Math.cos(a),.30*Math.sin(a));}
sideArch.closePath();
for(const x of [-.356,.308]){
 const cap=mesh(mail,new THREE.ExtrudeGeometry(sideArch,{depth:.048,bevelEnabled:false,steps:1}),0xb29bd2,x,1.46,0);
 cap.rotation.y=Math.PI/2;
}
// Door pivots at its lower edge; handle and mail-slot relief rotate with it.
const mailHinge=grp(null,0,1.247,.329,mail);
box(mailHinge,.66,.34,.055,0,.17,.019,0xcbb9e6,.035);
box(mailHinge,.58,.272,.014,0,.17,.053,0xd8caef,.014);
box(mailHinge,.39,.047,.026,0,.223,.064,0x73638f,.012);
box(mailHinge,.23,.040,.029,0,.079,.068,C.gold,.012);
for(const x of [-.235,.235])box(mailHinge,.055,.04,.07,x,.013,.02,0xa58cba,.008);
const mailSign=texture(224,72,(g,w,h)=>{g.fillStyle='#c79f85';g.fillRect(0,0,w,h);g.strokeStyle='#eed7ad';g.lineWidth=4;g.strokeRect(6,6,w-12,h-12);g.fillStyle='#fff0d5';g.font='700 26px Georgia';g.textAlign='center';g.fillText('MOON POST',w/2,42)});
plane(mail,.43,.138,0,.84,.429,tMat(mailSign),0,0);
// A genuine solid envelope. The fold and gold crescent seal are raised geometry.
const mailEnvelope=grp(null,0,1.304,.02,mail);mailEnvelope.userData.item='mail-letter';
box(mailEnvelope,.49,.035,.275,0,0,0,0xffefe1,.011);
line(mailEnvelope,[[-.231,.019,-.127],[0,.021,.034],[.231,.019,-.127]],.006,0xb993a9);
line(mailEnvelope,[[-.231,.019,.127],[0,.021,-.03],[.231,.019,.127]],.004,0xe1c2bd);
const mailSeal=cyl(mailEnvelope,.048,.052,.017,0,.025,.035,0xcc94b4,18);
const sealMoon=texture(96,96,(g,w,h)=>{g.clearRect(0,0,w,h);g.fillStyle='#f8dfaa';g.beginPath();g.arc(45,48,24,0,Math.PI*2);g.fill();g.fillStyle='#cc94b4';g.beginPath();g.arc(56,39,21,0,Math.PI*2);g.fill()});
plane(mailEnvelope,.079,.079,0,.036,.035,new THREE.MeshBasicMaterial({map:sealMoon,transparent:true}),-Math.PI/2);
let mailProgress=0,mailOpen=false;stage.dataset.mailbox='closed';
// First the hatch opens, then the letter slides clear and tilts into view.
function poseMailbox(progress){
 const u=THREE.MathUtils.smoothstep(progress,0,.46),slide=THREE.MathUtils.smoothstep(progress,.38,.80),tilt=THREE.MathUtils.smoothstep(progress,.79,1);
 mailHinge.rotation.x=u*1.48;
 mailEnvelope.position.set(0,1.304+slide*.020+tilt*.129,.02+slide*.455+tilt*.048);
 mailEnvelope.rotation.x=tilt*1.16;mailEnvelope.rotation.y=0;
 stage.dataset.mailboxReady=progress>.96?'true':'false';
}
poseMailbox(0);
function setMailbox(open){
 mailOpen=open;stage.dataset.mailbox=open?'open':'closed';
 if(software||prefersReduced){mailProgress=open?1:0;poseMailbox(mailProgress);renderer.force=true;}
}
function advanceMailbox(){
 const dest=mailOpen?1:0;
 if(Math.abs(mailProgress-dest)>.001){mailProgress=prefersReduced||software?dest:THREE.MathUtils.lerp(mailProgress,dest,.15);poseMailbox(mailProgress);if(software)renderer.force=true;}
 else if(mailProgress!==dest){mailProgress=dest;poseMailbox(mailProgress);}
}
// little floor cushions and baskets.
const basket=grp(null,-3.75,0,3.35);cyl(basket,.37,.28,.48,0,.29,0,0xc9a78d,28);for(let y=.13;y<.55;y+=.11){const ring=torus(basket,.31+(y-.1)*.14,.014,0,y,0,0xac826e);ring.rotation.x=Math.PI/2;}sphere(basket,.29,.03,.55,0,0xd1aed8,.95,.55,.90);
plant(house,3.95,.05,3.18,.92);
// Compact custom wardrobe occupying the real 0.96m left-wall gap, not the walking rug.
const wardrobe=grp('wardrobe',-3.96,0,-.605);
const W=.69,D=.86,H=3.25;
const wardrobeDoors=[];
box(wardrobe,D,.14,W,0,.12,0,0xb18f82,.04);
box(wardrobe,.10,H,W,-D/2+.05,H/2+.18,0,0xd8bca9,.025);
for(const z of [-W/2+.05,W/2-.05])box(wardrobe,D-.08,H,.10,.015,H/2+.18,z,C.wood,.025);
box(wardrobe,D+.06,.13,W+.06,0,H+.24,0,0xe1c5b1,.035);
box(wardrobe,D-.04,.10,W-.09,0,2.91,0,C.wood,.023);
box(wardrobe,D-.04,.10,W-.09,0,.63,0,C.wood,.023);
box(wardrobe,D-.07,.09,W-.10,0,.23,0,C.wood,.022);
// Rail, real wooden hangers, two folded lavender garments, no role or costume claims.
const rail=cyl(wardrobe,.028,.028,W-.16,.04,2.69,0,C.gold,16);rail.rotation.x=Math.PI/2;
for(const [i,z] of [-.20,0,.20].entries()){
 const hanger=grp(null,.04,2.65,z,wardrobe);
 // Use explicit straight members: a fitted Catmull curve through the sharp hanger corners is unstable.
 for(const [a,b] of [[[0,0,0],[0,-.1,0]],[[0,-.1,0],[0,-.2,-.12]],[[0,-.1,0],[0,-.2,.12]],[[0,-.2,-.12],[0,-.2,.12]]]){
   const va=new THREE.Vector3(...a),vb=new THREE.Vector3(...b),d=vb.clone().sub(va),mid=va.clone().add(vb).multiplyScalar(.5);
   const piece=cyl(hanger,.012,.012,d.length(),mid.x,mid.y,mid.z,C.woodDark,10);piece.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());
 }
 const cloth=box(hanger,.10,.59,.18,0,-.49,0,[0xc7aedf,0xf1e5ef,0x9f8ebf][i],.034);
 box(hanger,.12,.09,.22,0,-.23,0,[0xb99bd2,0xe7cddf,0x8d7aa8][i],.025);
}
for(let i=0;i<3;i++)box(wardrobe,.49,.085,.43,.08,.78+i*.083,0,[0xe8d8f0,0xc2abd6,0xf5e5d8][i],.027);
for(let i=0;i<2;i++)box(wardrobe,.40,.19,.28,-.01,.39,-.16+i*.32,i?0xd4b7cd:0xe6caad,.04);
const doorW=W/2-.022;
for(const sign of [-1,1]){
 const hinge=grp(null,D/2,H/2+.18,sign*(W/2-.015),wardrobe);
 const z=-sign*doorW/2;
 box(hinge,.09,H-.16,doorW,.045,0,z,0xdcc6e8,.025);
 // Full length panels with restrained gold trim and pale lavender inset.
 box(hinge,.022,H-.37,doorW-.09,.103,0,z,0xc4afd9,.009);
 for(const y of [-1.27,1.27])box(hinge,.020,.052,doorW-.09,.117,y,z,C.cream,.008);
 box(hinge,.036,.24,.03,.13,-.14,z-sign*(doorW*.32),C.gold,.01);
 for(const y of [-1.0,1.0])box(hinge,.014,.095,.014,.104,y,-sign*.04,0xc3a58a,.006);
 wardrobeDoors.push({hinge,sign});
}
let wardrobeOpen=false;stage.dataset.wardrobe='closed';
function toggleWardrobe(){
 wardrobeOpen=!wardrobeOpen;stage.dataset.wardrobe=wardrobeOpen?'open':'closed';
 if(software||prefersReduced){for(const {hinge,sign} of wardrobeDoors)hinge.rotation.y=-sign*(wardrobeOpen?Math.PI*.48:0);renderer.force=true}
}
// A floating bedside shelf and independent moon-shaped night sconce.
// Both are strictly wall-side, above the narrow strip beside the existing bed.
const bedside=grp(null,-4.19,0,.69);
box(bedside,.32,.12,.91,0,1.35,0,0xdfc3ad,.035);
for(const z of [-.28,.28])box(bedside,.10,.28,.06,-.13,1.16,z,C.woodDark,.02);
box(bedside,.24,.064,.29,-.015,1.444,.21,0xd2b6e8,.02);
box(bedside,.22,.024,.27,-.015,1.487,.21,0xffeee4,.012);
const bedsideCup=cyl(bedside,.068,.047,.15,-.015,1.49,-.20,C.cream,16);
const bedLamp=grp('bedlamp',-4.27,2.30,.68);
box(bedLamp,.10,.62,.56,0,0,0,C.wood,.05);
const starMat=mat(0xffe9be,{emissive:0xffd592,emissiveIntensity:.65});
const moonShape=new THREE.Shape();moonShape.moveTo(.06,.35);moonShape.quadraticCurveTo(-.39,.23,-.31,-.09);moonShape.quadraticCurveTo(-.22,-.34,.12,-.22);moonShape.quadraticCurveTo(-.08,-.14,-.065,.07);moonShape.quadraticCurveTo(-.06,.24,.06,.35);
const moonShade=mesh(bedLamp,new THREE.ExtrudeGeometry(moonShape,{depth:.07,bevelEnabled:true,bevelThickness:.013,bevelSize:.012,bevelSegments:2,steps:1}),starMat,.09,0,0);moonShade.rotation.y=Math.PI/2;
const bulbNight=sphere(bedLamp,.035,.20,.15,.14,starMat);
const bedGlow=new THREE.PointLight(0xffd79c,5,3,2);bedGlow.position.set(-3.85,2.3,.68);scene.add(bedGlow);
let bedLampOn=true;
function updateBedLamp(){bedGlow.intensity=bedLampOn?(day?.7:5):0;starMat.color.setHex(bedLampOn?0xffe9be:0xd4bfd9);starMat.emissiveIntensity=bedLampOn?(day?.18:.65):0;stage.dataset.bedlamp=bedLampOn?'on':'off';if(software)renderer.force=true;}
// Recessed picture of a pale star above the bed, kept away from the clock.
const bedArt=grp(null,-4.33,3.0,2.35);
box(bedArt,.07,.83,.68,0,0,0,C.wood,.035);
const bedArtTex=texture(256,320,(g,w,h)=>{g.fillStyle='#f8e8ed';g.fillRect(0,0,w,h);g.fillStyle='#baa0d4';g.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?46:98;const x=w/2+Math.cos(a)*r,y=h*.46+Math.sin(a)*r;i?g.lineTo(x,y):g.moveTo(x,y)}g.closePath();g.fill();g.fillStyle='#9b86b5';g.font='16px Georgia';g.textAlign='center';g.fillText('GOOD NIGHT',w/2,h*.84);});
plane(bedArt,.58,.72,.045,0,0,tMat(bedArtTex),0,Math.PI/2);
// Tiny wall-mounted orrery above the bedtime picture: three concentric brass tracks,
// moon beads and enamel stars. No floor footprint, no ambient audio or modal.
// Every tap winds one third-turn of the outer orbit; the inner gears turn twice as fast.
const orrery=grp('orrery',-4.25,4.16,2.35);
orrery.rotation.y=Math.PI/2;
const orreryIvory=mat(0xf4e7e8,{roughness:.82});
const orreryBrass=mat(0xc89865,{roughness:.56,metalness:.14});
const orreryMount=cyl(orrery,.18,.18,.18,0,0,-.09,0xc3a6af,20);orreryMount.rotation.x=Math.PI/2;
const orreryDial=cyl(orrery,.61,.61,.07,0,0,0,0xc3a6af,36);orreryDial.rotation.x=Math.PI/2;
const orreryFace=cyl(orrery,.575,.575,.024,0,0,.044,0x5a5079,36);orreryFace.rotation.x=Math.PI/2;
torus(orrery,.588,.016,0,0,.061,orreryBrass);
for(const r of [.21,.35,.49])torus(orrery,r,.008,0,0,.062,orreryBrass);
for(let i=0;i<12;i++){
 const a=i*Math.PI/6;const tick=box(orrery,.014,.034,.012,Math.sin(a)*.547,Math.cos(a)*.547,.062,orreryIvory,.004);tick.rotation.z=-a;
}
const hubStarShape=new THREE.Shape();
for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,r=i%2?.061:.126,x=r*Math.cos(a),y=r*Math.sin(a);i?hubStarShape.lineTo(x,y):hubStarShape.moveTo(x,y);}
hubStarShape.closePath();
const orreryHub=grp(null,0,0,.10,orrery);
const windingStar=mesh(orreryHub,new THREE.ExtrudeGeometry(hubStarShape,{depth:.028,bevelEnabled:true,bevelSize:.006,bevelThickness:.006,bevelSegments:1,steps:1,curveSegments:4}),0xf7d9a4,0,0,0);
const orreryRotors=[];
for(const [r,initial,direction,color] of [[.21,.5,2,0xe9cfed],[.35,2.8,-1,0x97bea9],[.49,4.5,1,0xe8bd92]]){
 const rotor=grp(null,0,0,.09,orrery);
 // Rod reaches the ball from centre; the distinct z-height separates gear arms.
 const pos=orreryRotors.length;rotor.position.z+=.034*pos;
 const arm=box(rotor,.018,r,.016,0,r/2,0,orreryBrass,.004);
 const bead=sphere(rotor,pos===2?.059:.047,0,r,.023,color);
 if(pos===2){const ring=torus(rotor,.078,.009,0,r,.023,orreryIvory);ring.rotation.set(.73,.23,-.20);}
 if(pos===0){const moon=sphere(rotor,.018,.077,r+.005,.022,0xf9efeb);}
 rotor.rotation.z=initial;orreryRotors.push({rotor,r,initial,direction});
}
const orreryMotion=matchMedia('(prefers-reduced-motion: reduce)');
let orreryIndex=0,orreryStart=null,orreryLastPaint=-Infinity,orreryProgress=0;
stage.dataset.orrery='rest';stage.dataset.orreryIndex='0';
function applyOrrery(p){
 orreryProgress=p;
 const turn=(orreryIndex+p)*Math.PI*2/3;
 for(const {rotor,initial,direction} of orreryRotors)rotor.rotation.z=initial+direction*turn;
 orreryHub.rotation.z=-turn*3;
}
function settleOrrery(){
 if(orreryStart===null)return;
 orreryIndex=(orreryIndex+1)%3;orreryStart=null;applyOrrery(0);
 stage.dataset.orrery='rest';stage.dataset.orreryIndex=String(orreryIndex);if(software)renderer.force=true;
}
function orreryPose(t,force=false){
 if(orreryStart===null)return;
 const elapsed=Math.max(0,t-orreryStart);
 if(elapsed>=3600||orreryMotion.matches){settleOrrery();return;}
 if(software&&!force&&t-orreryLastPaint<115)return;
 orreryLastPaint=t;
 const u=elapsed/3600;applyOrrery(u*u*(3-2*u));
 if(software)renderer.force=true;
}
function windOrrery(){
 if(currentRoom!=='study'||diary.open||letter.open||fieldbook.open||novelDialog.open||document.hidden)return '';
 const t=performance.now();orreryPose(t,true);
 if(orreryStart!==null)return '星轨仪 · 齿轮正在慢慢转';
 orreryStart=t;orreryLastPaint=-Infinity;stage.dataset.orrery='turning';orreryPose(t,true);
 return '星轨仪 · 转动一格星轨';
}

// A narrow threshold at the cutaway front suggests a future passage; it adds
// no tall obstacle or false door interaction, and is outside the verified route.
const threshold=grp(null,-.20,.045,3.88);
box(threshold,.94,.014,.16,0,0,0,0xd1b297,.012);
for(const x of [-.41,.41])box(threshold,.026,.016,.14,x,.004,0,C.gold,.003);
// Platform edges and four corner brass rivets.
for(let x of [-4.25,4.25])for(let z of [-3.73,3.73])cyl(house,.06,.06,.025,x,.045,z,C.gold,16);

// Room 02 is a separate reversible scene. No character assets are introduced.
const door=(parent,name,x,z,sign)=>{const g=grp(name,x,0,z,parent);
 box(g,.94,2.64,.14,0,1.32,0,C.woodDark,.035);box(g,.80,2.43,.13,0,1.27,.06,0xc2acd9,.045);
 box(g,.62,1.50,.045,0,1.34,.141,0xe9d9ef,.03);
 const ring=torus(g,.13,.022,0,1.91,.17,C.gold);sphere(g,.055,.29,1.14,.21,C.gold);
 const signTex=texture(320,112,(c,w,h)=>{c.fillStyle='#fff0e4';c.fillRect(0,0,w,h);c.strokeStyle='#c6a77e';c.lineWidth=5;c.strokeRect(7,7,w-14,h-14);c.fillStyle='#735b8d';c.textAlign='center';c.font='bold 37px Georgia';c.fillText(sign,w/2,h*.65)});
 plane(g,.77,.27,0,2.30,.19,new THREE.MeshBasicMaterial({map:signTex}));
 return g;
};
const bathDoor=door(scene,'bath-door',4.06,-3.75,'BATH');
const room01=new THREE.Group();for(const o of [...scene.children])if(o!==ambient&&o!==key&&o!==fill)room01.add(o);scene.add(room01);
const bath=grp(null);bath.visible=false;
box(bath,6.8,.34,5.7,0,-.20,0,0xa891ca,.10);
box(bath,6.72,.10,5.62,0,.02,0,0xe8dce9,.035);
const tiles=texture(768,640,(c,w,h)=>{const colors=['#ebe4ec','#e1d7e8','#f3e8eb','#e9dfef'];c.fillStyle='#b9a5c0';c.fillRect(0,0,w,h);for(let row=0;row<8;row++)for(let col=0;col<10;col++){c.fillStyle=colors[(row*5+col*3)%4];c.fillRect(col*w/10+1,row*h/8+1,w/10-2,h/8-2)}});
plane(bath,6.58,5.48,0,.075,0,tMat(tiles),-Math.PI/2);
box(bath,6.8,3.74,.18,0,1.87,-2.76,0xe9dbee,.025);
box(bath,.18,3.74,5.68,-3.3,1.87,0,0xe7d9eb,.025);
for(const y of [.52,1.00,1.48]){box(bath,6.56,.018,.018,0,y,-2.656,0xc9b6d6,0);box(bath,.018,.018,5.45,-3.20,y,0,0xc9b6d6,0);}
box(bath,6.8,.10,.23,0,3.73,-2.76,C.cream,.025);box(bath,.23,.10,5.7,-3.30,3.73,0,C.cream,.025);
const returnDoor=door(bath,'bath-return',-3.16,1.90,'ROOM');returnDoor.rotation.y=Math.PI/2;
const basin=grp('bath-basin',-1.74,0,-1.38,bath);
box(basin,1.38,.95,.86,0,.55,0,0xcbb4d8,.06);box(basin,1.49,.14,1.02,0,1.10,0,0xfff0eb,.065);
for(const x of [-.34,.34]){box(basin,.57,.72,.045,x,.58,.448,0xe6d8eb,.025);sphere(basin,.035,x+(x<0?.19:-.19),.63,.482,C.gold)}
const basinLip=torus(basin,.325,.05,0,1.20,.075,C.cream);basinLip.rotation.x=-Math.PI/2;basinLip.scale.set(1.15,.76,1);
const basinBowl=sphere(basin,.32,0,1.17,.075,0xe2d9e8,1.10,.26,.74);
// A functioning washstand tap, using the original spout and its exact outlet.
// No changed sink shape or new floor footprint.
const basinTap=grp('basin-tap',-.17,0,.045,basin);
const tapFoot=cyl(basinTap,.052,.058,.030,0,1.185,-.31,0xe9c896,18);
const tapBody=cyl(basinTap,.04,.05,.16,0,1.27,-.31,C.gold,18);
const tapSpout=line(basinTap,[[0,1.30,-.31],[0,1.49,-.30],[0,1.54,-.20],[0,1.48,-.10]],.035,C.gold);
const tapLever=grp(null,0,1.31,-.31,basinTap);
cyl(tapLever,.051,.051,.035,0,0,0,0xe9c896,18);
box(tapLever,.13,.027,.035,.078,0,0,0xe5bf89,.01);
sphere(tapLever,.029,.145,0,0,0xe8cba4,1,.75,1);
const washWater=grp(null,0,0,0,basinTap);
const landingRay=new THREE.Raycaster(),downY=new THREE.Vector3(0,-1,0);
basinBowl.updateWorldMatrix(true,false);
function landingY(x,z){
 const world=basinTap.localToWorld(new THREE.Vector3(x,2,z));
 landingRay.set(world,downY);const hit=landingRay.intersectObject(basinBowl,false)[0];
 if(!hit)throw new Error('washstand impact misses bowl');
 return basinTap.worldToLocal(hit.point.clone()).y;
}
const tapOutletZ=-.10,tapOutletY=1.472,tapLandingY=landingY(0,tapOutletZ);
const streamMat=mat(0xaedce4,{transparent:true,opacity:.76,depthWrite:false,roughness:.28});
const washStream=cyl(washWater,.015,.010,tapOutletY-tapLandingY,0,(tapOutletY+tapLandingY)/2,tapOutletZ,streamMat,12);
// Conform the lower ring to the real bowl surface, not a flat cap over a slope.
const streamPositions=washStream.geometry.attributes.position;
for(let i=0;i<streamPositions.count;i++){if(streamPositions.getY(i)<0){
 const x=streamPositions.getX(i),z=streamPositions.getZ(i)+tapOutletZ;
 streamPositions.setY(i,landingY(x,z)-.0005-washStream.position.y);
}}
streamPositions.needsUpdate=true;washStream.geometry.computeVertexNormals();washStream.geometry.computeBoundingBox();washStream.geometry.computeBoundingSphere();
washStream.castShadow=false;washStream.receiveShadow=false;washStream.raycast=()=>{};
const washRipples=[];
for(const r of [.020,.030,.040]){
 const pos=[],indices=[],n=24;
 for(let i=0;i<=n;i++){const a=i*Math.PI*2/n;for(const v of [r-.0025,r+.0025]){const x=Math.cos(a)*v,z=tapOutletZ+Math.sin(a)*v;pos.push(x,landingY(x,z)+.0025,z);}if(i<n){const j=2*i;indices.push(j,j+1,j+2,j+1,j+3,j+2)}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(indices);g.computeVertexNormals();
 const m=new THREE.MeshBasicMaterial({color:0xc1e7eb,transparent:true,opacity:.5,depthWrite:false,side:THREE.DoubleSide});
 const o=mesh(washWater,g,m);o.castShadow=false;o.receiveShadow=false;o.raycast=()=>{};washRipples.push(o);
}
const washMotion=matchMedia('(prefers-reduced-motion: reduce)');
let washOn=false,washStart=null,washEnd=null,washLastPaint=-Infinity;
washWater.visible=false;stage.dataset.washTap='off';
function washPose(t,force=false){
 if(!washOn)return;
 if(t>=washEnd){setWashTap(false,t);return}
 if(currentRoom!=='bath'||document.hidden)return;
 if(!force&&(washMotion.matches||software&&t-washLastPaint<180))return;
 washLastPaint=t;
 for(const [i,o] of washRipples.entries())o.material.opacity=washMotion.matches?.40:(.10+.55*Math.sin(Math.PI*((Math.max(0,t-washStart)/1150+i/3)%1))**2);
 if(software)renderer.force=true;
}
function setWashTap(on,t=performance.now()){
 washOn=on;washStart=on?t:null;washEnd=on?t+8000:null;washLastPaint=-Infinity;
 tapLever.rotation.y=on?-Math.PI/2:0;washWater.visible=on;stage.dataset.washTap=on?'on':'off';
 if(on)washPose(t,true);
 if(software)renderer.force=true;
}
function toggleWashTap(){
 if(currentRoom!=='bath'||document.hidden||diary.open||letter.open||fieldbook.open||novelDialog.open)return null;
 washPose(performance.now(),true);setWashTap(!washOn);
 return washOn?'洗手台 · 清水流出，8 秒后自动关水':'洗手台 · 水龙头已关闭';
}
// A real pump dispenser on the unused left-hand washstand ledge.
// The pump stem telescopes, one gel dose falls from the outlet to a ceramic dish,
// and the next touch clears the dish. All moving geometry is on the original
// counter, not in the bowl or floor; no character assets or poses are changed.
const soap=grp('soap-pump',-.57,1.17,-.22,basin);
const soapGlaze=mat(0x9cbcb0,{roughness:.56});
const soapMetal=mat(0xe0c391,{roughness:.46,metalness:.18});
const soapIvory=mat(0xf5e9dc,{roughness:.62});
const soapBody=cyl(soap,.119,.125,.302,0,.151,0,soapGlaze,24);
cyl(soap,.073,.119,.063,0,.3335,0,soapGlaze,24);
cyl(soap,.062,.062,.020,0,.375,0,soapMetal,20);
const soapLabel=texture(160,176,(g,w,h)=>{
 g.fillStyle='#f7eadc';g.fillRect(0,0,w,h);
 g.strokeStyle='#ccb58d';g.lineWidth=4;g.strokeRect(8,8,w-16,h-16);
 g.fillStyle='#85a89a';g.beginPath();g.arc(72,65,31,0,Math.PI*2);g.fill();
 g.fillStyle='#f7eadc';g.beginPath();g.arc(88,54,27,0,Math.PI*2);g.fill();
 g.fillStyle='#638a7b';g.font='700 26px Georgia';g.textAlign='center';g.fillText('SOAP',w/2,123);
 g.font='14px Georgia';g.fillText('MOON GARDEN',w/2,147);
});
// Wrap the label around the tapered bottle, 1 mm above its true surface.
const labelTop=.125+(.119-.125)*(.254/.302)+.001,labelBottom=.125+(.119-.125)*(.088/.302)+.001;
mesh(soap,new THREE.CylinderGeometry(labelTop,labelBottom,.166,24,1,true,-.60,1.20),tMat(soapLabel),0,.171,0);
const soapPress=grp(null,0,.49,0,soap),soapTravel=.075;
cyl(soapPress,.028,.028,.130,0,-.074,0,soapMetal,16);
cyl(soapPress,.083,.083,.048,0,0,0,soapIvory,20);
box(soapPress,.076,.047,.308,0,0,.171,soapIvory,.012);
const soapOutletZ=.34,soapOutletBottom=-.062;
const soapNozzle=mesh(soapPress,new THREE.CylinderGeometry(.020,.020,.052,16,1,true),mat(0xe0c391,{roughness:.46,side:THREE.DoubleSide}),0,-.036,soapOutletZ);
const soapDish=grp(null,0,0,soapOutletZ,soap);
const soapDishTop=.026,dishFloor=cyl(soapDish,.102,.085,soapDishTop,0,soapDishTop/2,0,0xf0e5ef,24);
const soapDishRim=torus(soapDish,.102,.014,0,.023,0,0xd8badf);
soapDishRim.rotation.x=-Math.PI/2;
const soapGel= sphere(soapDish,.035,0,soapDishTop+.035,0,mat(0xc8e9df,{roughness:.23}),1,1,1);
soapGel.visible=false;soapGel.raycast=()=>{};
const soapMotion=matchMedia('(prefers-reduced-motion: reduce)');
let soapState='empty',soapStart=null,soapLastPaint=-Infinity;
stage.dataset.soap='empty';
function soapStatus(state){soapState=state;stage.dataset.soap=state;}
function soapGelShape(yScale){
 const width=1/Math.sqrt(yScale);
 soapGel.scale.set(width,yScale,width); // one conserved-volume drop during landing
 soapGel.position.y=soapDishTop+.035*yScale;
}
function soapDispensePose(p){
 const press=THREE.MathUtils.smoothstep(p,0,.26)*(1-THREE.MathUtils.smoothstep(p,.43,.74));
 soapPress.position.y=.49-soapTravel*press;
 soapGel.visible=p>=.28;
 if(soapGel.visible){
  if(p<.65){
   const u=THREE.MathUtils.clamp((p-.28)/(.65-.28),0,1);
   const launch=.49-soapTravel+soapOutletBottom-.035;
   soapGel.scale.set(1,1,1);soapGel.position.y=THREE.MathUtils.lerp(launch,soapDishTop+.035,u*u);
  }else{soapGelShape(THREE.MathUtils.lerp(1,.53,THREE.MathUtils.smoothstep(p,.65,.79)));}
 }
}
function soapTakePose(p){
 // A small clearing animation, not a claim that a character hand is simulated.
 const u=1-THREE.MathUtils.smoothstep(p,0,1),s=Math.max(.0001,u),w=1/Math.sqrt(.53);
 soapGel.visible=u>.001;soapGel.scale.set(w*s,.53*s,w*s);soapGel.position.y=soapDishTop+.035*.53*s;
}
function settleSoap(){
 if(soapStart===null)return;
 const dispensing=soapState==='dispensing';soapStart=null;soapPress.position.y=.49;
 if(dispensing){soapGel.visible=true;soapGelShape(.53);soapStatus('ready');}
 else{soapGel.visible=false;soapGelShape(1);soapStatus('empty');}
 if(software)renderer.force=true;
}
function soapPose(t,force=false){
 if(soapStart===null)return;
 const elapsed=Math.max(0,t-soapStart),duration=soapState==='dispensing'?1080:420;
 if(elapsed>=duration||soapMotion.matches){settleSoap();return;}
 if(software&&!force&&t-soapLastPaint<85)return;
 soapLastPaint=t;
 if(soapState==='dispensing')soapDispensePose(elapsed/duration);
 else soapTakePose(elapsed/duration);
 if(software)renderer.force=true;
}
function toggleSoap(){
 if(currentRoom!=='bath'||document.hidden||diary.open||letter.open||fieldbook.open||novelDialog.open)return '';
 const t=performance.now();soapPose(t,true);
 if(soapStart!==null)return '洗手液 · 等一下，正在准备';
 const dispense=soapState==='empty';soapStatus(dispense?'dispensing':'taking');
 soapStart=t;soapLastPaint=-Infinity;soapPose(t,true);
 return dispense?'洗手液 · 轻轻按出一泵，接在小皂碟里':'洗手液 · 已取用这份';
}
soapMotion.addEventListener('change',()=>{soapPose(performance.now(),true);placeSoapTag()});
const mirror=grp(null,-1.60,2.30,-2.62,bath);
const mirrorDisc=cyl(mirror,.57,.57,.055,0,0,0,C.gold,32);mirrorDisc.rotation.x=Math.PI/2;
const glassDisc=cyl(mirror,.51,.51,.056,0,0,.035,mat(0xadc6d7,{metalness:.28,roughness:.23}),32);glassDisc.rotation.x=Math.PI/2;
line(mirror,[[-.28,.32,.073],[.05,.46,.073]],.017,C.cream);line(mirror,[[-.34,.20,.073],[-.12,.32,.073]],.012,C.cream);
const towels=grp(null,-2.88,0,.48,bath);box(towels,.45,1.35,1.13,0,.72,0,0xc7add3,.03);
for(const y of [.18,.65,1.25])box(towels,.53,.08,1.15,0,y,0,0xe8d6e9,.025);
for(const [i,y] of [.27,.37,.74,.84,1.34].entries())box(towels,.43,.10,.67,.025,y,-.09,[0xf0e4f1,0xd4bcdf,0xf5e4dc,0xe5d4ea,0xc8d9d2][i],.045);
plant(bath,-2.90,1.39,.70,.72);
// A dry-zone embroidered towel, hung on a brass rail. Tap its physical mesh
// to fold the lower flap up or unfold it again; all length-preserving bends are
// along the cloth's transverse axis, with a rounded fold instead of a rigid hinge.
const towelRack=grp('bath-towel',-3.12,2.40,-1.22,bath);
towelRack.rotation.y=Math.PI/2;
const railMat=mat(0xd1ad80,{roughness:.52,metalness:.18});
for(const x of [-.42,.42]){
 const mounting=cyl(towelRack,.073,.073,.024,x,.02,-.083,0xc5a6b2,18);mounting.rotation.x=Math.PI/2;
 box(towelRack,.056,.055,.17,x,.02,.003,railMat,.015);
 sphere(towelRack,.049,x,.02,.085,railMat);
}
const towelRail=cyl(towelRack,.025,.025,.88,0,.02,.085,railMat,18);towelRail.rotation.z=Math.PI/2;
const towelTex=texture(256,384,(g,w,h)=>{
 g.fillStyle='#d8bfe9';g.fillRect(0,0,w,h);
 for(let i=0;i<52;i++){g.fillStyle=i%2?'rgba(250,231,255,.13)':'rgba(117,90,150,.055)';g.fillRect(i*w/52,0,w/52*.56,h);}
 for(const y of [14,30,h-30,h-14]){g.fillStyle='#c0a2d4';g.fillRect(0,y,w,4);}
 g.fillStyle='#e6d6f2';g.fillRect(8,0,5,h);g.fillRect(w-13,0,5,h);
 // Tiny woven half moon and a star in the lower hem.
 g.fillStyle='#f9ecd4';g.beginPath();g.arc(w/2-10,h-65,18,.35,Math.PI*1.84);g.quadraticCurveTo(w/2-25,h-68,w/2+4,h-59);g.fill();
 g.beginPath();for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,r=i%2?3.3:8,x=w/2+19+Math.cos(a)*r,y=h-75+Math.sin(a)*r;i?g.lineTo(x,y):g.moveTo(x,y);}g.closePath();g.fill();
});
const towelW=.68,towelA=.34,towelB=.12,towelC=.30,towelLength=towelA+towelB+towelC,towelRows=38,towelCols=10,towelStride=towelCols+1,towelLayer=(towelRows+1)*towelStride;
const towelGeom=new THREE.BufferGeometry(),towelPos=new Float32Array(towelLayer*2*3),towelUV=new Float32Array(towelLayer*2*2),towelIndices=[];
for(let layer=0;layer<2;layer++){
 const off=layer*towelLayer;
 for(let i=0;i<=towelRows;i++)for(let j=0;j<=towelCols;j++){
  const k=off+i*towelStride+j;towelUV[k*2]=j/towelCols;towelUV[k*2+1]=1-i/towelRows;
  if(i<towelRows&&j<towelCols){const a=k,b=k+1,c=k+towelStride,d=c+1;if(layer===0)towelIndices.push(a,c,b,b,c,d);else towelIndices.push(a,b,c,b,d,c);}
 }
}
const towelBoundary=[...Array.from({length:towelCols+1},(_,j)=>j),...Array.from({length:towelRows},(_,i)=>(i+1)*towelStride+towelCols),...Array.from({length:towelCols},(_,j)=>towelRows*towelStride+towelCols-1-j),...Array.from({length:towelRows-1},(_,i)=>(towelRows-1-i)*towelStride)];
for(let i=0;i<towelBoundary.length;i++){
 const a=towelBoundary[i],b=towelBoundary[(i+1)%towelBoundary.length],c=a+towelLayer,d=b+towelLayer;towelIndices.push(a,b,c,b,d,c);
}
towelGeom.setAttribute('position',new THREE.BufferAttribute(towelPos,3));towelGeom.setAttribute('uv',new THREE.BufferAttribute(towelUV,2));towelGeom.setIndex(towelIndices);
const towelMesh=mesh(towelRack,towelGeom,tMat(towelTex,{side:THREE.DoubleSide,roughness:1}),0,0,.085);
const towelMotion=matchMedia('(prefers-reduced-motion: reduce)');
let towelFold=0,towelTarget=0,towelFrom=0,towelStart=null,towelLastPaint=-Infinity;
stage.dataset.towel='hanging';
function applyTowel(p){
 const angle=p*Math.PI;towelFold=p;
 for(let i=0;i<=towelRows;i++){
  const s=towelLength*i/towelRows;
  let y=-s,z=0,a=0;
  if(angle>1e-7&&s>towelA){
   a=angle*Math.min(1,(s-towelA)/towelB);const r=towelB/angle;
   y=-towelA-r*Math.sin(a);z=r*(1-Math.cos(a));
   const remain=Math.max(0,s-towelA-towelB);y-=remain*Math.cos(a);z+=remain*Math.sin(a);
  }
  for(let j=0;j<=towelCols;j++){
   const u=j/towelCols,x=(u-.5)*towelW,wave=.0035*Math.cos(6*Math.PI*u);
   for(let layer=0;layer<2;layer++){
    const n=(layer===0?.005:-.005),k=(layer*towelLayer+i*towelStride+j)*3;
    towelPos[k]=x;towelPos[k+1]=y+n*Math.sin(a);towelPos[k+2]=z+wave+n*Math.cos(a);
   }
  }
 }
 towelGeom.attributes.position.needsUpdate=true;towelGeom.computeVertexNormals();towelGeom.computeBoundingBox();towelGeom.computeBoundingSphere();
}
function settleTowel(){
 if(towelStart===null)return;
 towelStart=null;applyTowel(towelTarget);stage.dataset.towel=towelTarget?'folded':'hanging';if(software)renderer.force=true;
}
function towelPose(t,force=false){
 if(towelStart===null)return;
 const elapsed=Math.max(0,t-towelStart);
 if(elapsed>=1200||towelMotion.matches){settleTowel();return;}
 if(software&&!force&&t-towelLastPaint<95)return;
 towelLastPaint=t;const u=elapsed/1200,ease=u*u*(3-2*u);applyTowel(THREE.MathUtils.lerp(towelFrom,towelTarget,ease));if(software)renderer.force=true;
}
function toggleTowel(){
 if(currentRoom!=='bath'||document.hidden||diary.open||letter.open||fieldbook.open||novelDialog.open)return '';
 const t=performance.now();towelPose(t,true);
 if(towelStart!==null)return '月牙毛巾 · 轻轻整理中';
 towelFrom=towelFold;towelTarget=towelFold===0?1:0;towelStart=t;towelLastPaint=-Infinity;
 stage.dataset.towel=towelTarget?'folding':'unfolding';towelPose(t,true);
 return towelTarget?'月牙毛巾 · 折好收整':'月牙毛巾 · 展开晾干';
}
applyTowel(0);

const bathRail=grp(null,0,0,0,bath);box(bathRail,3.12,.025,.025,1.52,2.92,.68,C.gold,0);box(bathRail,.025,.025,3.25,3.07,2.92,-.93,C.gold,0);
box(bath,1.12,.022,.73,-1.04,.095,.83,0xcfb7d9,.03);for(let i=0;i<5;i++)box(bath,.93,.003,.014,-1.04,.108,.60+i*.11,0xe3d3e9,0);
box(bath,3.20,.10,3.1,1.57,.10,-.89,0xc5bccb,.02);
const wetTiles=texture(480,480,(c,w,h)=>{c.fillStyle='#a4a6c4';c.fillRect(0,0,w,h);for(let r=0;r<6;r++)for(let q=0;q<6;q++){c.fillStyle=(r+q)%2?'#c6d7dd':'#d1dfe0';c.fillRect(q*80+1,r*80+1,78,78)}});
plane(bath,3.12,3.0,1.57,.157,-.89,tMat(wetTiles),-Math.PI/2);
box(bath,3.15,.10,.12,1.57,.19,.65,0xc3a9d0,.015);box(bath,.12,.10,3.0,.015,.19,-.9,0xc3a9d0,.015);
const tub=grp('bath-tub',1.64,0,-1.36,bath);
box(tub,2.48,.69,1.39,0,.53,0,0xf2e7f4,.17);box(tub,2.24,.47,1.14,0,.749,0,0xc7bfda,.11);
const roundRect=(s,w,d,r)=>{const a=-w/2,b=-d/2;s.moveTo(a+r,b);s.lineTo(a+w-r,b);s.quadraticCurveTo(a+w,b,a+w,b+r);s.lineTo(a+w,b+d-r);s.quadraticCurveTo(a+w,b+d,a+w-r,b+d);s.lineTo(a+r,b+d);s.quadraticCurveTo(a,b+d,a,b+d-r);s.lineTo(a,b+r);s.quadraticCurveTo(a,b,a+r,b);};
const rimShape=new THREE.Shape();roundRect(rimShape,2.55,1.46,.27);const rimHole=new THREE.Path();roundRect(rimHole,2.21,1.10,.24);rimShape.holes.push(rimHole);
const tubRim=mesh(tub,new THREE.ExtrudeGeometry(rimShape,{depth:.12,bevelEnabled:false,curveSegments:8}),C.cream,0,.94,0);tubRim.rotation.x=-Math.PI/2;
const tubSurfaceShape=new THREE.Shape();roundRect(tubSurfaceShape,2.20,1.09,.24);const tubWater=mesh(tub,new THREE.ShapeGeometry(tubSurfaceShape),mat(0xa8d8df,{roughness:.22,transparent:true,opacity:.92}),0,.995,0);tubWater.rotation.x=-Math.PI/2;tubWater.visible=false;
const shower=grp('bath-shower',2.61,0,-2.41,bath);
line(shower,[[0,.76,0],[0,2.68,0],[0,2.92,.16],[0,2.92,.42]],.032,C.gold);
const showerhead=cyl(shower,.15,.17,.065,0,2.86,.42,0xe5c79d,20);for(const x of [-.14,.14])sphere(shower,.073,x,1.16,.055,C.gold);
const water=grp(null,0,0,0,shower);const drops=[];
for(let i=0;i<18;i++){const a=i*2.39996,r=.04+.12*(i%4)/3;const d=cyl(water,.012,.012,.12,Math.cos(a)*r,2.70-(i%9)*.19,.42+Math.sin(a)*r,mat(0x9ccedb,{transparent:true,opacity:.76}),8);drops.push(d);}
water.visible=false;
const curtain=grp('bath-curtain',0,0,0,bath),folds=[];
for(let i=0;i<18;i++){const fold=grp(null,0,0,0,curtain);box(fold,.198,2.60,.092,0,1.50,0,i%2?0xe6d7ef:0xd4c3e7,.023);const dr=torus(fold,.043,.010,0,2.91,0,C.gold);dr.rotation.y=Math.PI/2;folds.push(fold);}
const sideFolds=[];for(let i=0;i<18;i++){const fold=grp(null,0,0,0,curtain);fold.rotation.y=Math.PI/2;box(fold,.207,2.60,.092,0,1.50,0,i%2?0xe6d7ef:0xd4c3e7,.023);const dr=torus(fold,.043,.010,0,2.91,0,C.gold);dr.rotation.y=Math.PI/2;sideFolds.push(fold);}
let curtainOpen=true,curtainProgress=1,showerOn=false,tubOn=false,currentRoom='study',gazeWhenStudy=null,lastBathSplash=-Infinity;
function poseCurtain(p){for(let i=0;i<folds.length;i++){folds[i].position.set(.05+i*(.174*(1-p)+.031*p),0,.68+.05*Math.sin(i*Math.PI/2));}for(let i=0;i<sideFolds.length;i++){sideFolds[i].position.set(3.07+.044*Math.sin(i*Math.PI/2),0,-2.52+i*(.185*(1-p)+.031*p))}stage.dataset.curtainReady=p<.002||p>.998?'true':'false';if(software)renderer.force=true;}
poseCurtain(1);stage.dataset.curtain='open';stage.dataset.shower='off';stage.dataset.tub='off';stage.dataset.room='study';
function setCurtain(){curtainOpen=!curtainOpen;stage.dataset.curtain=curtainOpen?'open':'closed';if(software||prefersReduced){curtainProgress=curtainOpen?1:0;poseCurtain(curtainProgress)}placeTag();}
function advanceBath(t){washPose(t);towelPose(t);soapPose(t);let dest=curtainOpen?1:0;if(Math.abs(curtainProgress-dest)>.001){curtainProgress=THREE.MathUtils.lerp(curtainProgress,dest,.18);poseCurtain(curtainProgress)}else if(curtainProgress!==dest){curtainProgress=dest;poseCurtain(dest)}
 if(showerOn&&!prefersReduced&&(!software||t-lastBathSplash>=240)){lastBathSplash=t;drops.forEach((d,i)=>d.position.y=1.02+(1.66-((t*.0018+i*.19)%1.66)));if(software)renderer.force=true;}
}
function toggleShower(){showerOn=!showerOn;water.visible=showerOn;stage.dataset.shower=showerOn?'on':'off';lastBathSplash=-Infinity;if(software)renderer.force=true;placeTag();}
function toggleTub(){tubOn=!tubOn;tubWater.visible=tubOn;stage.dataset.tub=tubOn?'filled':'empty';if(software)renderer.force=true;placeTag();}
function switchRoom(to){if(to===currentRoom||diary.open||letter.open||fieldbook.open||novelDialog.open)return;currentRoom=to;const b=to==='bath';if(!b&&washOn)setWashTap(false);if(!b){settleTowel();settleSoap();}if(b){shelfExtraction?.reset();settleOrrery();settleDrawer();settleCushion();settleStudyShade();settleBedPrep();settleLaptopLid();settleShelfBook();}room01.visible=!b;bath.visible=b;stage.dataset.room=to;walkPreview?.sync();routePreview?.sync();tailPreview?.sync();syncNaturalTail();syncNaturalSmile();tip.hidden=true;document.querySelector('#room-heading').textContent=b?'TSUKIHANE / ROOM 02':'TSUKIHANE / ROOM 01';document.querySelector('#room-title').textContent=b?'月光浴室':'月夜书房';document.querySelector('.stage-note').textContent=b?'干湿分区 · 一室柔和月光':roomWalkRequested?'点空地选位置 · 点人物停步':'窗边，书桌，朋友来时留一盏灯';canvas.setAttribute('aria-label',b?'月羽的小浴室':'月羽的小书房');resetCamera();if(!b)teaPose(performance.now(),true);placeTag();if(!b){updateAmbience(performance.now(),new Date(),true);if(gazeWhenStudy){const run=gazeWhenStudy;gazeWhenStudy=null;run();}}if(software)renderer.force=true}

// Small object-local feedback replaces the old collection panel. Only the diary
// introduces a new full interaction; existing lamp action and furniture picking stay.
const descriptions={
 desk:'书桌 · 写点代码，发封信',
 library:'藏书 · 慢慢读',
 window:'月亮窗 · 夜色很安静',
 dragon:'小白龙 · 软乎乎的室友',
 mail:'邮筒 · 来自远方的信',
 tea:'茶与甜点 · 慢一点也可以',
 perch:'窗边软垫 · 月亮旁边的位置',
 plant:'窗台绿植 · 一点慢慢长大的绿意'
};
const tag=document.querySelector('#diary-tag'),tip=document.querySelector('#object-tip');
const diary=document.querySelector('#diary'),prev=document.querySelector('#diary-prev'),next=document.querySelector('#diary-next');
const mailTag=document.querySelector('#mail-tag'),letter=document.querySelector('#letter');
const fieldbook=document.querySelector('#fieldbook'),fieldTag=document.querySelector('#fieldbook-tag');
const sandTag=document.querySelector('#sandglass-tag'),craneTag=document.querySelector('#crane-tag'),teaTag=document.querySelector('#tea-tag'),washTag=document.querySelector('#wash-tag'),soapTag=document.querySelector('#soap-tag');
const laptopLidTag=document.querySelector('#laptop-lid-tag'),laptopPowerTag=document.querySelector('#laptop-power-tag'),shelfBookTag=document.querySelector('#shelf-book-tag');
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&washOn)setWashTap(false);if(document.hidden){settleOrrery();settleTowel();settleDrawer();settleCushion();settleStudyShade();settleSoap();settleBedPrep();settleLaptopLid();settleShelfBook();}placeWashTag();placeTeaTag();placeSoapTag();placeLaptopTags();placeShelfBookTag();
 if(!document.hidden&&currentRoom==='study'){
  sandPose(performance.now(),true);cranePose(performance.now(),true);teaPose(performance.now(),true);placeSandTag();placeCraneTag();placeTeaTag();if(software)renderer.force=true;
 }
});
sandTag.addEventListener('click',()=>{
 if(currentRoom!=='study'||diary.open||letter.open||fieldbook.open||novelDialog.open||document.hidden)return;
 const r=sandTag.getBoundingClientRect();
 feedback(beginSandglass(),r.left+r.width/2,r.top+r.height/2);placeSandTag();
});

craneTag.addEventListener('click',()=>{
 const r=craneTag.getBoundingClientRect(),note=beginCrane();if(note)feedback(note,r.left+r.width/2,r.top+r.height/2);placeCraneTag();
});

teaTag.addEventListener('click',()=>{const r=teaTag.getBoundingClientRect(),note=sipTea();if(note)feedback(note,r.left+r.width/2,r.top+r.height/2);placeTeaTag();});
teaMotion.addEventListener('change',()=>{teaPose(performance.now(),true);updateTeaSteam(teaMotion.matches?0:performance.now()*.001);placeTeaTag();if(software)renderer.force=true;});
washTag.addEventListener('click',()=>{const r=washTag.getBoundingClientRect(),note=toggleWashTap();if(note)feedback(note,r.left+r.width/2,r.top+r.height/2);placeWashTag();});
washMotion.addEventListener('change',()=>{washPose(performance.now(),true);placeWashTag();});
soapTag.addEventListener('click',()=>{const r=soapTag.getBoundingClientRect(),note=toggleSoap();if(note)feedback(note,r.left+r.width/2,r.top+r.height/2);placeSoapTag()});
for(const [button,act] of [[laptopLidTag,toggleLaptopLid],[laptopPowerTag,toggleLaptop]])button.addEventListener('click',()=>{const r=button.getBoundingClientRect(),note=act();if(note)feedback(note,r.left+r.width/2,r.top+r.height/2);placeLaptopTags();});
const fieldClose=document.querySelector('#fieldbook-close');
const fieldData=[
 {title:'叶片轮廓',body:'窗台小绿植的叶片像细长的椭圆，叶尖收窄。对比两侧弧线，看它如何向外舒展。'},
 {title:'中央叶脉',body:'从叶柄向叶尖观察，主脉像一条细细的线，侧脉则向两边分开。图中用浅色线条标出了这次观察的位置。'},
 {title:'新叶与枝条',body:'把视线移向中央：较短的枝条向上生长，替以后展开的新叶留下一点空间。'}
];
const fieldSeen=new Set(),fieldButtons=[0,1,2].map(i=>document.querySelector('#field-detail-'+i));
function observeField(i){
 if(!fieldbook.open||!Number.isInteger(i)||i<0||i>=fieldData.length)return;
 fieldSeen.add(i);const entry=fieldData[i];fieldbook.dataset.detail=String(i);
 document.querySelector('#field-detail-title').textContent=entry.title;
 document.querySelector('#field-detail-text').textContent=entry.body;
 for(const [j,button] of fieldButtons.entries()){button.setAttribute('aria-pressed',String(i===j));button.dataset.seen=String(fieldSeen.has(j));}
 const count=fieldSeen.size;stage.dataset.fieldbookProgress=String(count);
 document.querySelector('#field-progress').textContent=count===3?'观察完成 · 已盖上小叶章':`已观察 ${count} / 3`;
 document.querySelector('#field-stamp').setAttribute('data-complete',String(count===3));
 fieldRibbonMat.color.setHex(count===3?0x779f79:0xcaad7f);if(software)renderer.force=true;
}
shelfBookTag.addEventListener('click',()=>{const r=shelfBookTag.getBoundingClientRect(),note=toggleShelfBook();if(note)feedback(note,r.left+r.width/2,r.top+r.height/2);placeShelfBookTag()});
function showFieldbook(){
 if(currentRoom!=='study'||diary.open||letter.open||fieldbook.open||novelDialog.open)return;
 tip.hidden=true;settleCushion();settleStudyShade();settleBedPrep();settleShelfBook();setFieldCover(true);fieldbook.showModal();walkPreview?.sync();routePreview?.sync();tailPreview?.sync();syncNaturalTail();syncNaturalSmile();placeTag();fieldClose.focus();
}
function closeFieldbook(){if(fieldbook.open)fieldbook.close();}
fieldTag.addEventListener('click',showFieldbook);fieldClose.addEventListener('click',closeFieldbook);
fieldbook.addEventListener('close',()=>{setFieldCover(false);walkPreview?.sync();routePreview?.sync();tailPreview?.sync();syncNaturalTail();syncNaturalSmile();placeTag();if(!fieldTag.hidden)fieldTag.focus();});
fieldbook.addEventListener('click',e=>{if(e.target===fieldbook){const b=fieldbook.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeFieldbook();}});
for(const [i,button] of fieldButtons.entries())button.addEventListener('click',()=>observeField(i));


const plantTag=document.querySelector('#plant-tag');
plantTag.addEventListener('click',()=>{
 if(currentRoom!=='study'||diary.open||letter.open||fieldbook.open||novelDialog.open)return;
 const r=plantTag.getBoundingClientRect();
 feedback(beginPlantCare(),r.left+r.width/2,r.top+r.height/2);
});

function showLetter(){
 if(currentRoom!=='study'||diary.open||fieldbook.open)return;
 if(!mailOpen){setMailbox(true);return;}
 if(mailProgress<.96||letter.open||diary.open||fieldbook.open)return;
 tip.hidden=true;settleCushion();settleStudyShade();settleBedPrep();settleShelfBook();letter.showModal();placeShelfBookTag();walkPreview?.sync();routePreview?.sync();tailPreview?.sync();syncNaturalTail();syncNaturalSmile();document.querySelector('#letter-close').focus();
}
function closeLetter(){if(letter.open)letter.close();}
letter.addEventListener('close',()=>{walkPreview?.sync();routePreview?.sync();tailPreview?.sync();syncNaturalTail();syncNaturalSmile();setMailbox(false);placeTag();if(!mailTag.hidden)mailTag.focus()});
document.querySelector('#letter-close').addEventListener('click',closeLetter);
letter.addEventListener('click',e=>{if(e.target===letter){const b=letter.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeLetter()}});
mailTag.addEventListener('click',()=>{if(!mailOpen){setMailbox(true);placeMailTag()}else showLetter()});
const entries=[
 ['2026.12.26','第一扇窗','小窝开始有了形状。两面墙和一块木地板，窗外留给月亮，屋里摆下一张书桌。最初一切都还很简单。'],
 ['2026.12.27','窗边的新住客','给窗下加了一条软垫长凳，窗台多了一盆绿植。小夜灯现在可以单独开关。晚上回来时，桌角还能留着一点暖光。'],
 ['2026.12.27','一点建模笔记','今天在检查白龙的头发和翅膀。希望头发自然落下，翅膀运动时也不穿过它。慢一点检查，往往比着急收工更有用。'],
 ['2026.12.27','留一块空地','地毯中间先不放新家具。等将来住进一个会活动的小角色，它应该有足够宽敞的位置转身、坐下，又或者只是发呆。']
];
let pageIndex=0,coverTarget=0,tipTimer;
function renderEntry(){
 const [date,title,body]=entries[pageIndex];
 document.querySelector('#diary-date').textContent=date;
 document.querySelector('#diary-title').textContent=title;
 document.querySelector('#diary-text').textContent=body;
 document.querySelector('#diary-count').textContent=(pageIndex+1)+' / '+entries.length;
 prev.disabled=pageIndex===0;next.disabled=pageIndex===entries.length-1;
}
function turnPage(d){const n=pageIndex+d;if(n<0||n>=entries.length)return;pageIndex=n;renderEntry()}
function showDiary(){
 if(currentRoom!=='study'||diary.open||letter.open||fieldbook.open||novelDialog.open||document.hidden)return;
 // The diary cover has a true swept volume beside the laptop. Open the lid
 // before lifting it; never move two overlapping mechanisms together.
 if(laptopLidMode!=='open'){advanceLaptopLid(performance.now());if(diary.open)return;if(laptopLidMode!=='open'){laptopPendingDiary=true;if(laptopLidMode!=='opening')moveLaptopLid(0);return;}}
 tip.hidden=true;settleCushion();settleStudyShade();settleBedPrep();settleShelfBook();renderEntry();coverTarget=1.86;
 if(software){journalCover.rotation.z=coverTarget;renderer.force=true}
 diary.showModal();placeShelfBookTag();walkPreview?.sync();routePreview?.sync();tailPreview?.sync();syncNaturalTail();syncNaturalSmile();placeTeaTag();document.querySelector('#diary-close').focus();
}
let shelfExtraction;
const novelReader=createNovelReader({
 dialog:novelDialog,
 canOpen:()=>currentRoom==='study'&&!document.hidden&&!diary.open&&!letter.open&&!fieldbook.open,
 onOpen:()=>{tip.hidden=true;settleCushion();settleStudyShade();settleBedPrep();settleShelfBook();walkPreview?.sync();routePreview?.sync();tailPreview?.sync();syncNaturalTail();syncNaturalSmile();placeTag();},
 onClose:()=>{shelfExtraction?.close(performance.now());walkPreview?.sync();routePreview?.sync();tailPreview?.sync();syncNaturalTail();syncNaturalSmile();placeTag();}
});
const extractionMotion=matchMedia('(prefers-reduced-motion: reduce)');
shelfExtraction=createShelfExtraction({
 pose:(n,p)=>{const book=[novelBook,sequelBook,serialBook][n];book.position.x=.53*p;if(software)renderer.force=true;},
 enabled:()=>currentRoom==='study'&&!document.hidden&&!diary.open&&!letter.open&&!fieldbook.open&&!novelDialog.open,
 reduced:()=>extractionMotion.matches,
 open:n=>{novelReader.open(n);return novelDialog.open;}
});
function pullNovel(n){return shelfExtraction.begin(n,performance.now());}
function pullFromShelf(x,y){
 camera.updateMatrixWorld();scene.updateMatrixWorld(true);
 const r=canvas.getBoundingClientRect();
 const points=[novelSpine,sequelSpine,serialSpine].map(spine=>{
  if(!spine)return null;
  const v=spine.getWorldPosition(new THREE.Vector3()).project(camera);
  return {x:r.left+(v.x*.5+.5)*r.width,y:r.top+(.5-v.y*.5)*r.height};
 });
 const n=nearestVolume(points,x,y);if(n>=0)pullNovel(n);
}
document.querySelector('#shelf-open')?.addEventListener('click',()=>{
 if(currentRoom!=='study')switchRoom('study');
 if(stage.dataset.startup!=='ready'){novelReader.open(0);return;}
 pullNovel(0);
});

novelTag.addEventListener('click',()=>pullNovel(0));
sequelTag.addEventListener('click',()=>pullNovel(1));
serialTag.addEventListener('click',()=>pullNovel(2));
document.addEventListener('visibilitychange',()=>{if(document.hidden)shelfExtraction.reset();});
extractionMotion.addEventListener('change',()=>{if(extractionMotion.matches)shelfExtraction.tick(performance.now()+1000);});
function closeDiary(){if(diary.open)diary.close()}
diary.addEventListener('close',()=>{walkPreview?.sync();routePreview?.sync();tailPreview?.sync();syncNaturalTail();syncNaturalSmile();placeTeaTag();coverTarget=0;if(software){journalCover.rotation.z=0;renderer.force=true}tag.hidden=false;tag.focus()});
document.querySelector('#diary-close').addEventListener('click',closeDiary);
prev.addEventListener('click',()=>turnPage(-1));next.addEventListener('click',()=>turnPage(1));
diary.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'){e.preventDefault();turnPage(-1)}else if(e.key==='ArrowRight'){e.preventDefault();turnPage(1)}});
diary.addEventListener('click',e=>{if(e.target===diary){const b=diary.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeDiary()}});
tag.addEventListener('click',showDiary);
const projection=new THREE.Vector3();
const bathTag=document.querySelector('#bath-tag');
const bathActions=[['#curtain-tag',curtain,setCurtain],['#shower-tag',shower,toggleShower],['#tub-tag',tub,toggleTub]];
bathTag.addEventListener('click',()=>switchRoom(currentRoom==='bath'?'study':'bath'));
for(const [id,o,fn] of bathActions)document.querySelector(id).addEventListener('click',fn);
function placeMailTag(){
 camera.updateMatrixWorld();
 let visible=true;for(let node=mail;node;node=node.parent)if(!node.visible)visible=false;
 (mailOpen?mailEnvelope:mailHinge).getWorldPosition(projection);projection.y+=mailOpen?.26:.52;projection.project(camera);
 const mx=(projection.x*.5+.5)*stage.clientWidth,my=(.5-projection.y*.5)*stage.clientHeight;
 mailTag.style.left=mx+'px';mailTag.style.top=my+'px';
 mailTag.hidden=!visible||diary.open||letter.open||fieldbook.open||novelDialog.open||mx<35||mx>stage.clientWidth-35||my<48||my>stage.clientHeight-38;
 mailTag.dataset.ready=mailOpen&&mailProgress>.96?'true':'false';
 mailTag.setAttribute('aria-expanded',String(mailOpen));
 mailTag.textContent=mailOpen?'☾ 取信':'☾ 邮筒';
}

function placePlantTag(){
 camera.updateMatrixWorld();sillPlant.getWorldPosition(projection);projection.y+=.80;projection.project(camera);
 const px=(projection.x*.5+.5)*stage.clientWidth,py=(.5-projection.y*.5)*stage.clientHeight;
 plantTag.style.left=px+'px';plantTag.style.top=py+'px';
 plantTag.hidden=currentRoom!=='study'||diary.open||letter.open||fieldbook.open||novelDialog.open||px<42||px>stage.clientWidth-42||py<55||py>stage.clientHeight-45;
}
function placeFieldbookTag(){
 camera.updateMatrixWorld();fieldbookMesh.getWorldPosition(projection);projection.y+=.22;projection.project(camera);
 const x=(projection.x*.5+.5)*stage.clientWidth,y=(.5-projection.y*.5)*stage.clientHeight;
 fieldTag.style.left=x+'px';fieldTag.style.top=y+'px';
 fieldTag.hidden=currentRoom!=='study'||diary.open||letter.open||fieldbook.open||novelDialog.open||x<39||x>stage.clientWidth-39||y<48||y>stage.clientHeight-38;
}
function placeSandTag(){
 camera.updateMatrixWorld();sandglass.getWorldPosition(projection);projection.y+=.65;projection.project(camera);
 const x=(projection.x*.5+.5)*stage.clientWidth,y=(.5-projection.y*.5)*stage.clientHeight;
 sandTag.style.left=x+'px';sandTag.style.top=y+'px';
 sandTag.hidden=currentRoom!=='study'||diary.open||letter.open||fieldbook.open||novelDialog.open||document.hidden||x<40||x>stage.clientWidth-40||y<48||y>stage.clientHeight-38;
 const active=sandStart!==null,label=active?'星砂正在落下':sandMode==='finished'?'再翻一次星砂沙漏':'翻转星砂沙漏';
 if(sandTag.textContent!==label){sandTag.textContent=label;sandTag.setAttribute('aria-label',label);}
 sandTag.setAttribute('aria-disabled',String(active));
}
function placeCraneTag(){
 camera.updateMatrixWorld();paperCrane.getWorldPosition(projection);projection.y+=.30;projection.project(camera);
 const x=(projection.x*.5+.5)*stage.clientWidth,y=(.5-projection.y*.5)*stage.clientHeight;
 craneTag.style.left=x+'px';craneTag.style.top=y+'px';
 craneTag.hidden=currentRoom!=='study'||diary.open||letter.open||fieldbook.open||novelDialog.open||document.hidden||x<40||x>stage.clientWidth-40||y<48||y>stage.clientHeight-38;
 const label=craneStart!==null?'纸鹤正在扑翅':'轻触窗边纸鹤，翻一枚愿签';craneTag.textContent=label;craneTag.setAttribute('aria-label',label);craneTag.setAttribute('aria-disabled',String(craneStart!==null));
}
function placeTeaTag(){
 camera.updateMatrixWorld();teaCup.getWorldPosition(projection);projection.y+=.22;projection.project(camera);
 const x=(projection.x*.5+.5)*stage.clientWidth,y=(.5-projection.y*.5)*stage.clientHeight;
 teaTag.style.left=x+'px';teaTag.style.top=y+'px';
 teaTag.hidden=currentRoom!=='study'||diary.open||letter.open||fieldbook.open||novelDialog.open||document.hidden||x<40||x>stage.clientWidth-40||y<48||y>stage.clientHeight-38;
 const changing=teaMotionStart!==null,label=changing?'茶汤正在平静下来':teaPortions?'小口喝茶（剩余 '+teaPortions+' / 3）':'续上一杯暖茶';
 if(teaTag.textContent!==label){teaTag.textContent=label;teaTag.setAttribute('aria-label',label);}
 teaTag.setAttribute('aria-disabled',String(changing));
}
function placeWashTag(){
 camera.updateMatrixWorld();tapSpout.getWorldPosition(projection);projection.y+=1.63;projection.z-=.12;projection.project(camera);
 const x=(projection.x*.5+.5)*stage.clientWidth,y=(.5-projection.y*.5)*stage.clientHeight;
 washTag.style.left=x+'px';washTag.style.top=y+'px';
 washTag.hidden=currentRoom!=='bath'||diary.open||letter.open||fieldbook.open||novelDialog.open||document.hidden||x<54||x>stage.clientWidth-54||y<48||y>stage.clientHeight-38;
 const label=washOn?'关闭洗手台水龙头':'打开洗手台水龙头';
 if(washTag.textContent!==label){washTag.textContent=label;washTag.setAttribute('aria-label',label);}
 washTag.setAttribute('aria-pressed',String(washOn));
}
function placeSoapTag(){
 camera.updateMatrixWorld();soap.getWorldPosition(projection);projection.y+=.60;projection.project(camera);
 const x=(projection.x*.5+.5)*stage.clientWidth,y=(.5-projection.y*.5)*stage.clientHeight;
 soapTag.style.left=x+'px';soapTag.style.top=y+'px';
 soapTag.hidden=currentRoom!=='bath'||diary.open||letter.open||fieldbook.open||novelDialog.open||document.hidden||x<54||x>stage.clientWidth-54||y<48||y>stage.clientHeight-38;
 const label=soapState==='empty'?'按一下洗手液':soapState==='ready'?'取用皂碟里的一泵':soapState==='dispensing'?'正在按压洗手液':'正在清空皂碟';
 if(soapTag.textContent!==label){soapTag.textContent=label;soapTag.setAttribute('aria-label',label);}
 soapTag.setAttribute('aria-disabled',String(soapStart!==null));
}
const bedPrepTag=document.querySelector('#bed-prep-tag');
bedPrepTag.addEventListener('click',()=>{const note=toggleBedPrep();if(note){const b=bedPrepTag.getBoundingClientRect();feedback(note,b.left+b.width/2,b.top+b.height/2);}placeBedPrepTag();});
function placeBedPrepTag(){
 camera.updateMatrixWorld();dragon.getWorldPosition(projection);projection.y+=1.18;projection.project(camera);
 const x=(projection.x*.5+.5)*stage.clientWidth,y=(.5-projection.y*.5)*stage.clientHeight;
 bedPrepTag.style.left=x+'px';bedPrepTag.style.top=y+'px';
 bedPrepTag.hidden=currentRoom!=='study'||diary.open||letter.open||fieldbook.open||novelDialog.open||document.hidden||x<56||x>stage.clientWidth-56||y<48||y>stage.clientHeight-38;
 const label=bedPrepareStart!==null?'正在整理寝具':bedPrepared?'将玩偶和软垫放回':'整理床上的玩偶和软垫';
 bedPrepTag.textContent=label;bedPrepTag.setAttribute('aria-label',label);bedPrepTag.setAttribute('aria-pressed',String(bedPrepared));bedPrepTag.setAttribute('aria-disabled',String(bedPrepareStart!==null));
}
function placeWalkTag(){
 const control=tailRequested?tailPreview:routeRequested?routePreview:walkPreview;
 if(routeRequested&&routeMarker){routeMarker.visible=!!routePreview?.goal&&currentRoom==='study'&&!document.hidden&&!diary.open&&!letter.open&&!fieldbook.open&&!novelDialog.open;if(routeMarker.visible){routeMarker.position.x=routePreview.goal.x-rug.position.x;routeMarker.position.z=routePreview.goal.z-rug.position.z;if(roomWalkRequested){const g=routePreview.goal;const onRug=Math.hypot((g.x-.25)/1.78,(g.z-.81)/1.49)<=1;routeMarker.position.y=(onRug?.084:.04)-rug.position.y+.009;}}walkTag.setAttribute('aria-label',control?.enabled?'在安全落脚点停下':control?.state==='suspended'?'从暂停姿势沿原路返回':roomWalkRequested?'回到起点，或点击空地选位置':'回到安全的地毯中央，或直接点击地毯选点');}

 if((!walkRequested&&!routeRequested&&!tailRequested)||!control||control.disposed||currentRoom!=='study'||diary.open||letter.open||fieldbook.open||novelDialog.open||document.hidden){walkTag.hidden=true;return}
 const avatar=groups['moonfeather-static'];if(!avatar){walkTag.hidden=true;return}
 camera.updateMatrixWorld();avatar.getWorldPosition(projection);projection.y+=1.48;projection.project(camera);
 const x=(projection.x*.5+.5)*stage.clientWidth,y=(.5-projection.y*.5)*stage.clientHeight;
 walkTag.style.left=x+'px';walkTag.style.top=y+'px';
 walkTag.hidden=x<45||x>stage.clientWidth-45||y<55||y>stage.clientHeight-42;
 walkTag.textContent=tailRequested?(control.enabled?'正在摆尾':'轻轻摆尾'):routeRequested?(control.enabled?'停下来':control.state==='suspended'?'继续回起点':roomWalkRequested?'回到起点':'回地毯中央'):(control.enabled?'停止原地走步':'原地走步预览');
 if(tailRequested)walkTag.setAttribute('aria-label',walkTag.textContent);walkTag.setAttribute('aria-pressed',String(control.enabled));walkTag.setAttribute('aria-disabled',String(!!control.blockedReason));
}
function routeAction(x,y,fromButton=false){const msg=routePreview?(routePreview.enabled||!fromButton?routePreview.stop():routePreview.moveTo(routePreview.nav.origin.x,routePreview.nav.origin.z)):'行走暂不可用';feedback('月羽 · '+msg,x,y);placeWalkTag()}
function tailAction(x,y){feedback('月羽 · '+(tailPreview?tailPreview.start():stage.dataset.avatarTail==='loading'?'摆尾预览加载中':'摆尾暂不可用 · 保持静态站姿'),x,y);placeWalkTag()}
function walkAction(x,y){if(walkPreview){feedback('月羽 · '+walkPreview.toggle(),x,y);placeWalkTag()}else feedback('月羽 · '+(stage.dataset.avatarWalk==='loading'?'步行预览加载中':'步行预览暂不可用 · 保持静态站姿'),x,y)}
function placeLaptopTags(){
 const blocked=currentRoom!=='study'||document.hidden||diary.open||letter.open||fieldbook.open||novelDialog.open;
 function anchor(el,o){camera.updateMatrixWorld();o.getWorldPosition(projection);projection.project(camera);const x=(projection.x*.5+.5)*stage.clientWidth,y=(.5-projection.y*.5)*stage.clientHeight;el.style.left=x+'px';el.style.top=y+'px';return x<30||y<30||x>stage.clientWidth-30||y>stage.clientHeight-30;}
 const lidLabel=laptopLidMode==='open'?'合上电脑盖子':laptopLidMode==='closed'?'打开电脑盖子':'电脑盖子正在转动';
 laptopLidTag.textContent=lidLabel;laptopLidTag.setAttribute('aria-label',lidLabel);laptopLidTag.setAttribute('aria-expanded',String(laptopLidMode==='open'));laptopLidTag.setAttribute('aria-disabled',String(laptopLidStart!==null));laptopLidTag.hidden=blocked||anchor(laptopLidTag,laptopLidMode==='closed'?laptopBadge:laptopLatch);
 const powerLabel=laptopOn?'让电脑屏幕休眠':'点亮电脑屏幕';laptopPowerTag.textContent=powerLabel;laptopPowerTag.setAttribute('aria-label',powerLabel);laptopPowerTag.setAttribute('aria-pressed',String(laptopOn));laptopPowerTag.hidden=blocked||laptopLidMode!=='open'||anchor(laptopPowerTag,laptopScreen);
}
function placeNovelTag(){
 camera.updateMatrixWorld();
 for(const [spine,tag] of [[novelSpine,novelTag],[sequelSpine,sequelTag],[serialSpine,serialTag]]){
  if(!spine){tag.hidden=true;continue;}
  spine.getWorldPosition(projection);projection.project(camera);
  const x=(projection.x*.5+.5)*stage.clientWidth,y=(.5-projection.y*.5)*stage.clientHeight;
  tag.style.left=x+'px';tag.style.top=y+'px';
  tag.hidden=currentRoom!=='study'||document.hidden||diary.open||letter.open||fieldbook.open||novelDialog.open||x<35||x>stage.clientWidth-35||y<48||y>stage.clientHeight-38;
 }
}
function placeShelfBookTag(){
 const blocked=currentRoom!=='study'||document.hidden||diary.open||letter.open||fieldbook.open||novelDialog.open;
 camera.updateMatrixWorld();shelfBook.children[1].getWorldPosition(projection);projection.project(camera);
 const x=(projection.x*.5+.5)*stage.clientWidth,y=(.5-projection.y*.5)*stage.clientHeight;
 shelfBookTag.style.left=x+'px';shelfBookTag.style.top=y+'px';
 const label=shelfBookMode==='shelved'?'抽出月下札记作书签':shelfBookMode==='marked'?'收回月下札记':'月下札记正在移动';
 shelfBookTag.textContent=label;shelfBookTag.setAttribute('aria-label',label);shelfBookTag.setAttribute('aria-pressed',String(shelfBookMode==='marked'));shelfBookTag.setAttribute('aria-disabled',String(shelfBookStart!==null));shelfBookTag.hidden=blocked||x<35||y<48||x>stage.clientWidth-35||y>stage.clientHeight-38;
}
function placeTag(){
 placeNovelTag();placeMailTag();placePlantTag();placeFieldbookTag();placeSandTag();placeCraneTag();placeTeaTag();placeWashTag();placeSoapTag();placeBedPrepTag();placeLaptopTags();placeShelfBookTag();placeWalkTag();
 const b=currentRoom==='bath';
 camera.updateMatrixWorld();
 function locate(el,o,offset,point=null){if(point)projection.copy(point);else o.getWorldPosition(projection);projection.y+=offset;projection.project(camera);el.style.left=Math.max(56,Math.min(stage.clientWidth-56,(projection.x*.5+.5)*stage.clientWidth))+'px';el.style.top=Math.max(72,Math.min(stage.clientHeight-45,(.5-projection.y*.5)*stage.clientHeight))+'px';}
 locate(bathTag,b?returnDoor:bathDoor,2.75);bathTag.textContent=b?'返回书房':'前往浴室';bathTag.hidden=diary.open||letter.open||fieldbook.open||novelDialog.open;
 for(const [id,o] of bathActions){const el=document.querySelector(id);el.hidden=!b||(id!=='#curtain-tag'&&!curtainOpen);if(b){locate(el,o,id==='#curtain-tag'?2.94:id==='#shower-tag'?2.93:1.35,id==='#curtain-tag'?new THREE.Vector3(1.5,0,.68):null);el.setAttribute('aria-pressed',String(id==='#curtain-tag'?!curtainOpen:id==='#shower-tag'?showerOn:tubOn));}}
 if(b){tag.hidden=true;return;}

 camera.updateMatrixWorld();journal.getWorldPosition(projection);projection.y+=.22;projection.project(camera);
 const x=(projection.x*.5+.5)*stage.clientWidth,y=(.5-projection.y*.5)*stage.clientHeight;
 tag.style.left=x+'px';tag.style.top=y+'px';
 tag.hidden=diary.open||letter.open||fieldbook.open||novelDialog.open||x<25||x>stage.clientWidth-25||y<45||y>stage.clientHeight-28;
}
function feedback(text,x,y){
 clearTimeout(tipTimer);tip.textContent=text;tip.hidden=false;
 const r=stage.getBoundingClientRect();
 tip.style.left=Math.min(r.width-90,Math.max(90,x-r.left))+'px';
 tip.style.top=Math.max(48,y-r.top-14)+'px';
 tipTimer=setTimeout(()=>tip.hidden=true,2200);
}
let gazePreview=null,idlePreview=null,idleMount=null,facePreview=null,walkPreview=null,walkMount=null,routePreview=null,routeMount=null,tailPreview=null,tailMount=null;
const walkTag=document.querySelector('#walk-tag');walkTag.hidden=true;
walkTag.addEventListener('click',()=>{if(currentRoom!=='study'||diary.open||letter.open||fieldbook.open||novelDialog.open||(!walkPreview&&!routePreview&&!tailPreview))return;const r=walkTag.getBoundingClientRect();if(tailRequested)tailAction(r.left+r.width/2,r.top+r.height/2);else if(routeRequested)routeAction(r.left+r.width/2,r.top+r.height/2,true);else if(walkRequested)walkAction(r.left+r.width/2,r.top+r.height/2)});
const {gazeAsked,idleAsked,faceAsked,walkAsked,tailAsked,roomWalkAsked,routeAsked,previewConflict,
 roomWalkRequested,gazeRequested,idleRequested,faceRequested,walkRequested,routeRequested,tailRequested}=roomModes(location.search);
let pendingRoomAction=null;
const intro=createWalkIntro({
 seen:()=>{try{return sessionStorage.getItem('tsukihane-walk-intro')==='1'}catch{return false}},
 remember:()=>{try{sessionStorage.setItem('tsukihane-walk-intro','1')}catch{}},
 reduced:()=>matchMedia('(prefers-reduced-motion: reduce)').matches
});
document.addEventListener('pointerdown',()=>{intro.cancel();pendingRoomAction=null;},{capture:true});
document.addEventListener('keydown',()=>intro.cancel(),{capture:true,once:true});
// Default room: a real, single-shot qualified tail-tip gesture on a visible
// avatar tap. Bind lazily only for the gesture; immediately restore original
// static meshes after completion or cancellation. Never mix preview modes.
if(roomWalkRequested){document.querySelector('.stage-note').textContent='点空地选位置 · 点人物停步';const entry=document.querySelector('#roomwalk-entry');if(entry){entry.href='?roomwalk=0';entry.textContent='关闭走步';}}
const naturalTailAllowed=!gazeAsked&&!idleAsked&&!faceAsked&&!walkAsked&&!routeAsked&&!tailAsked;
const naturalTailMotion=matchMedia('(prefers-reduced-motion: reduce)');
let naturalTail=null,naturalTailMount=null,naturalTailSerial=0;
function naturalTailAvailable(){return naturalTailAllowed&&currentRoom==='study'&&!diary.open&&!letter.open&&!fieldbook.open&&!novelDialog.open&&!document.hidden&&!naturalTailMotion.matches;}
function clearNaturalTailStage(){if(naturalTailAllowed){delete stage.dataset.avatarNaturalTail;delete stage.dataset.avatarTail;}}
function cancelNaturalTail(){
 if(!naturalTailAllowed)return;
 ++naturalTailSerial;
 const control=naturalTail;naturalTail=null;
 control?.dispose();
 clearNaturalTailStage();
}
function syncNaturalTail(){if(!naturalTailAvailable()&&(naturalTail||naturalTailMount))cancelNaturalTail()}
function tickNaturalTail(t){
 const control=naturalTail;if(!control)return false;
 if(!naturalTailAvailable()){cancelNaturalTail();return true;}
 const changed=control.tick(t);
 if(control.disposed||control.state==='ready'){cancelNaturalTail();return true;}
 return changed;
}
function beginNaturalTail(x,y){
 if(!naturalTailAvailable()){feedback('月羽 · 静态站姿',x,y);return;}
 if(naturalTail||naturalTailMount){feedback('月羽 · 正在轻轻摆尾',x,y);return;}
 if(naturalSmile||naturalSmileMount){feedback('月羽 · 正在微笑',x,y);return;}
 const serial=++naturalTailSerial;
 stage.dataset.avatarNaturalTail='loading';
 const task=(async()=>{
  let control=null;
  try{
   const loaded=await avatarMount;
   if(!loaded||serial!==naturalTailSerial||!naturalTailAvailable())return;
   const {startTailPreview}=await import('./tail-preview.mjs?v=4dcfc02');
   if(serial!==naturalTailSerial||!naturalTailAvailable())return;
   control=await startTailPreview({THREE,loaded,renderer,software,stage,active:()=>serial===naturalTailSerial&&naturalTailAvailable()});
   if(!control||serial!==naturalTailSerial||!naturalTailAvailable()){control?.dispose();return;}
   naturalTail=control;
   control.start();
   if(control.disposed||!control.enabled){naturalTail=null;control.dispose();return;}
   stage.dataset.avatarNaturalTail='playing';
   feedback('月羽 · 轻轻摆尾（转到侧面可见）',x,y);
  }catch{if(naturalTail===control)naturalTail=null;control?.dispose();}
  finally{if(!naturalTail)clearNaturalTailStage();}
 })();
 naturalTailMount=task;task.finally(()=>{if(naturalTailMount===task)naturalTailMount=null;});
}
if(naturalTailAllowed){document.addEventListener('visibilitychange',syncNaturalTail);naturalTailMotion.addEventListener('change',syncNaturalTail);}
// A chime produces the new mouth-only corrective gesture, never the old
// full-face shape. Exclusive bind locks also cover in-flight fetch cancellation.
let naturalSmile=null,naturalSmileMount=null,naturalSmileSerial=0;
function naturalSmileAvailable(){return naturalTailAvailable();}
function clearNaturalSmileStage(){delete stage.dataset.avatarNaturalSmile;}
function cancelNaturalSmile(){
 ++naturalSmileSerial;const control=naturalSmile;naturalSmile=null;
 control?.dispose();clearNaturalSmileStage();
}
function syncNaturalSmile(){if(!naturalSmileAvailable()&&(naturalSmile||naturalSmileMount))cancelNaturalSmile()}
function tickNaturalSmile(t){
 const control=naturalSmile;if(!control)return false;
 if(!naturalSmileAvailable()){cancelNaturalSmile();return true;}
 const changed=control.tick(t);
 if(control.disposed||control.state==='ready'){cancelNaturalSmile();return true;}
 return changed;
}
function beginNaturalSmile(x,y){
 if(!naturalSmileAvailable()||naturalTail||naturalTailMount||naturalSmile||naturalSmileMount)return;
 const serial=++naturalSmileSerial;stage.dataset.avatarNaturalSmile='loading';
 const available=()=>serial===naturalSmileSerial&&naturalSmileAvailable()&&!naturalTail&&!naturalTailMount;
 const task=(async()=>{
  let control=null;
  try{
   const loaded=await avatarMount;if(!loaded||!available())return;
   const {startMouthSmile}=await import('./mouth-natural.mjs?v=c9b785e');
   if(!available())return;
   control=await startMouthSmile({THREE,loaded,renderer,software,active:available});
   if(!control||!available()){control?.dispose();return;}
   naturalSmile=control;
   if(!control.start()){naturalSmile=null;control.dispose();return;}
   stage.dataset.avatarNaturalSmile='playing';
   feedback('月羽 · 微微一笑（放大更清楚）',x,y);
  }catch{if(naturalSmile===control)naturalSmile=null;control?.dispose();}
  finally{if(!naturalSmile)clearNaturalSmileStage();}
 })();
 naturalSmileMount=task;task.finally(()=>{if(naturalSmileMount===task)naturalSmileMount=null;});
}
if(naturalTailAllowed){document.addEventListener('visibilitychange',syncNaturalSmile);naturalTailMotion.addEventListener('change',syncNaturalSmile);}
if(previewConflict){stage.dataset.avatarIdle='conflict-disabled';if(faceAsked)stage.dataset.avatarFace='conflict-disabled';if(walkAsked)stage.dataset.avatarWalk='conflict-disabled';if(routeAsked)stage.dataset.avatarRoute='conflict-disabled';if(tailAsked)stage.dataset.avatarTail='conflict-disabled'}
const routeMarker=routeRequested?mesh(rug,new THREE.RingGeometry(.12,.15,32),new THREE.MeshBasicMaterial({color:0xf9d586,transparent:true,opacity:.88,side:THREE.DoubleSide,depthWrite:false}),0,.045,0):null;
if(routeMarker){routeMarker.rotation.x=-Math.PI/2;routeMarker.visible=false;routeMarker.raycast=()=>{};}
const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();let down=null;
function pick(clientX,clientY){
 const r=canvas.getBoundingClientRect();pointer.set((clientX-r.left)/r.width*2-1,-(clientY-r.top)/r.height*2+1);
 camera.updateMatrixWorld();scene.updateMatrixWorld(true);ray.setFromCamera(pointer,camera);
 const active=Object.values(groups).filter(g=>{if(currentRoom==='bath'&&!curtainOpen&&(g===tub||g===shower))return false;for(let n=g;n;n=n.parent)if(!n.visible)return false;return true});
 const hits=ray.intersectObjects(active,true).filter(h=>{for(let n=h.object;n;n=n.parent)if(!n.visible)return false;return true});
 for(const h of hits){let p=h.object;while(p&&!p.userData.item)p=p.parent;
  if(p?.userData.item==='library'){
   const nearest=ray.intersectObjects(room01.children,true).find(k=>{for(let n=k.object;n;n=n.parent)if(!n.visible)return false;return true;});
   for(let q=nearest?.object;q;q=q.parent){if(q===novelBook)return 'novel-book';if(q===sequelBook)return 'sequel-book';if(q===serialBook)return 'serial-book';if(q===lib)return 'library';}
   continue;
  }
  if(p?.userData.item==='novel-book'||p?.userData.item==='sequel-book'||p?.userData.item==='serial-book'){
   const nearest=ray.intersectObjects(room01.children,true).find(k=>{for(let n=k.object;n;n=n.parent)if(!n.visible)return false;return true;});
   for(let q=nearest?.object;q;q=q.parent){if(q===novelBook)return 'novel-book';if(q===sequelBook)return 'sequel-book';if(q===serialBook)return 'serial-book';}
   continue;
  }
  if(p?.userData.item==='shelf-book'){
   // Never pick a book through a cabinet side, the avatar or another object.
   const nearest=ray.intersectObjects(room01.children,true).find(k=>{for(let n=k.object;n;n=n.parent)if(!n.visible)return false;return true;});
   for(let q=nearest?.object;q;q=q.parent)if(q===shelfBook)return 'shelf-book';
   continue;
  }
  if(p?.userData.item==='laptop-latch'||p?.userData.item==='laptop'&&laptopLidMode!=='open'){
   // Newly moving lid and latch use true nearest visible geometry; a hidden
   // latch never steals a click from a pre-existing neighboring object.
   const nearest=ray.intersectObjects(room01.children,true).find(k=>{for(let n=k.object;n;n=n.parent)if(!n.visible)return false;return true;});
   for(let q=nearest?.object;q;q=q.parent){if(q===laptopLatch)return 'laptop-latch';if(q===laptop)return laptopLidMode==='open'?'laptop':'laptop-latch';}
   continue;
  }
  if(p?.userData.item==='soap-pump'){
   // A hidden pump can never steal another old room target: skip its nested duplicate hits.
   const nearest=ray.intersectObjects(bath.children,true).find(k=>{for(let n=k.object;n;n=n.parent)if(!n.visible)return false;return true;});
   for(let q=nearest?.object;q;q=q.parent)if(q===soap)return 'soap-pump';
   continue;
  }
  if(p?.userData.item==='basin-tap'||p?.userData.item==='bath-towel'){
   // Tap rays must hit the nearest visible mesh, not pass through the counter or curtain.
   const nearest=ray.intersectObjects(bath.children,true).find(k=>{for(let n=k.object;n;n=n.parent)if(!n.visible)return false;return true;});
   if(!nearest)return null;let q=nearest.object;while(q&&!q.userData.item)q=q.parent;
   return q?.userData.item??null;
  }
  if(p?.userData.item==='dragon'){
   const nearest=ray.intersectObjects(room01.children,true).find(k=>{for(let n=k.object;n;n=n.parent)if(!n.visible)return false;return true;});
   for(let q=nearest?.object;q;q=q.parent)if(q===dragon)return 'dragon';
   continue;
  }
  if(p?.userData.item==='tea-cup'||p?.userData.item==='orrery'||p?.userData.item==='desk-drawer'||p?.userData.item==='moon-cushion'||p?.userData.item==='study-shade'){
   // Do not accept a hidden object through the table, chair, avatar, etc.
   // Return the nearest actually visible scene item's ancestor.
   const nearest=ray.intersectObjects(room01.children,true).find(k=>{for(let n=k.object;n;n=n.parent)if(!n.visible)return false;return true;});
   if(!nearest)return null;let q=nearest.object;while(q&&!q.userData.item)q=q.parent;
   return q?.userData.item??null;
  }
  if(p?.userData.item==='moon-chime'&&naturalTailAllowed){
   const nearest=ray.intersectObjects(room01.children,true).find(k=>{for(let n=k.object;n;n=n.parent)if(!n.visible)return false;return true;});
   for(let q=nearest?.object;q;q=q.parent)if(q===moonChime)return 'moon-chime';
   continue;
  }
  if(p?.userData.item==='moonfeather-static'&&naturalTailAllowed){
   const nearest=ray.intersectObjects(room01.children,true).find(k=>{for(let n=k.object;n;n=n.parent)if(!n.visible)return false;return true;});
   for(let q=nearest?.object;q;q=q.parent)if(q===groups['moonfeather-static'])return 'moonfeather-static';
   continue;
  }
  if(p?.userData.item)return p.userData.item
 }
 return null;
}
// Route clicks are limited to physically visible rug geometry. An empty interactive
// pick is not a floor hit: raycast all actual scene meshes, including unlabelled
// walls/furniture, so a click on their silhouette can never move the character.
function pickVisibleRoomFloor(clientX,clientY){
 if(currentRoom!=='study'||!roomWalkRequested||diary.open||letter.open||fieldbook.open||novelDialog.open)return null;
 const r=canvas.getBoundingClientRect();pointer.set((clientX-r.left)/r.width*2-1,-(clientY-r.top)/r.height*2+1);
 camera.updateMatrixWorld();scene.updateMatrixWorld(true);ray.setFromCamera(pointer,camera);
 for(const h of ray.intersectObjects(room01.children,true)){
  let visible=true,root=null;for(let p=h.object;p;p=p.parent){if(!p.visible){visible=false;break;}if(p===rug||p===house)root=p;}
  if(!visible)continue;
  if(root===rug||(root===house&&h.point.y>=.035&&h.point.y<=.052))return h.point;
  return null; // furniture, walls and the avatar mask the floor behind them
 }
 return null;
}
function roomWalkSceneBusy(){
 return bedPrepareStart!==null||drawerStart!==null||laptopLidStart!==null||shelfBookStart!==null||
  cushionStart!==null||shadeStart!==null||Math.abs(mailProgress-(mailOpen?1:0))>.001||
  wardrobeDoors.some(({hinge,sign})=>Math.abs(hinge.rotation.y+sign*(wardrobeOpen?Math.PI*.48:0))>.003);
}
function pickVisibleRug(clientX,clientY){
 if(currentRoom!=='study'||!routeRequested||diary.open||letter.open||fieldbook.open||novelDialog.open)return null;
 const r=canvas.getBoundingClientRect();pointer.set((clientX-r.left)/r.width*2-1,-(clientY-r.top)/r.height*2+1);
 camera.updateMatrixWorld();scene.updateMatrixWorld(true);ray.setFromCamera(pointer,camera);
 const hits=ray.intersectObjects(room01.children,true);
 for(const h of hits){
  let visible=true;for(let p=h.object;p;p=p.parent)if(!p.visible){visible=false;break;}if(!visible)continue;
  let inRug=false;for(let p=h.object;p;p=p.parent)if(p===rug){inRug=true;break;}
  if(inRug)return h.point;
  // The nearest visible non-rug mesh masks all floor beneath. Conservative for translucent items.
  return null;
 }
 return null;
}
canvas.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];tip.hidden=true});
canvas.addEventListener('pointercancel',()=>{down=null});
canvas.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse'||down)return;canvas.style.cursor=pick(e.clientX,e.clientY)?'pointer':'grab'});
canvas.addEventListener('pointerup',e=>{
 if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>7){down=null;return;}down=null;
 if(diary.open||letter.open||fieldbook.open||novelDialog.open)return;
 const name=pick(e.clientX,e.clientY);
 if(roomWalkRequested&&currentRoom==='study'&&routePreview){
  if(routePreview.enabled&&['library','novel-book','sequel-book','serial-book'].includes(name)){
   const x=e.clientX,y=e.clientY;
   pendingRoomAction=()=>name==='library'?pullFromShelf(x,y):pullNovel(['novel-book','sequel-book','serial-book'].indexOf(name));
   routePreview.stop();return;
  }
  if(routePreview.enabled&&name&&name!=='moonfeather-static'){feedback('先在安全落脚点停下，再操作物件',e.clientX,e.clientY);routePreview.stop();return}
  if(!name){const p=pickVisibleRoomFloor(e.clientX,e.clientY);if(p){
   if(roomWalkSceneBusy()){feedback('等场景物件停稳再走',e.clientX,e.clientY);return}
   if(routePreview.enabled){pendingRoomAction=()=>routePreview.moveTo(p.x,p.z);routePreview.stop();feedback('停稳后走过去',e.clientX,e.clientY);return;}
   feedback('月羽 · '+routePreview.moveTo(p.x,p.z),e.clientX,e.clientY);return;
  }}
 }

 if(name==='bath-door'){switchRoom('bath');return}
 if(name==='bath-return'){switchRoom('study');return}
 if(name==='bath-curtain'){setCurtain();feedback(curtainOpen?'浴帘 · 已拉开':'浴帘 · 已合上',e.clientX,e.clientY);return}
 if(name==='bath-shower'){toggleShower();feedback(showerOn?'淋浴 · 已开启':'淋浴 · 已关闭',e.clientX,e.clientY);return}
 if(name==='bath-tub'){toggleTub();feedback(tubOn?'浴缸 · 已注水':'浴缸 · 已排水',e.clientX,e.clientY);return}
 if(name==='basin-tap'){const note=toggleWashTap();if(note)feedback(note,e.clientX,e.clientY);placeWashTag();return}
 if(name==='bath-towel'){const note=toggleTowel();if(note)feedback(note,e.clientX,e.clientY);return}
 if(name==='soap-pump'){const note=toggleSoap();if(note)feedback(note,e.clientX,e.clientY);placeSoapTag();return}
 if(name==='bath-basin'){feedback('洗手台 · 软毛巾已经备好',e.clientX,e.clientY);return}
 if(name==='tea-cup'){const note=sipTea();if(note)feedback(note,e.clientX,e.clientY);placeTeaTag();return}
 if(name==='paper-crane'){const note=beginCrane();if(note)feedback(note,e.clientX,e.clientY);placeCraneTag();return}
 if(name==='sandglass'){const note=beginSandglass();if(note)feedback(note,e.clientX,e.clientY);placeSandTag();return}
 if(name==='study-shade'){const note=toggleStudyShade();if(note)feedback(note,e.clientX,e.clientY);return}
 if(name==='dragon'){const note=toggleBedPrep();if(note)feedback(note,e.clientX,e.clientY);placeBedPrepTag();return}
 if(name==='moon-cushion'){feedback(fluffCushion(),e.clientX,e.clientY);return}
 if(name==='desk-drawer'){const note=toggleDrawer();if(note)feedback(note,e.clientX,e.clientY);return}
 if(name==='orrery'){const note=windOrrery();if(note)feedback(note,e.clientX,e.clientY);return}
 if(name==='star-map'){feedback('星图 · '+turnStarMap(),e.clientX,e.clientY);return}
 if(name==='moonfeather-static'){if(previewConflict){feedback('月羽 · 请单独开启一种实验模式',e.clientX,e.clientY);return}if(tailRequested){tailAction(e.clientX,e.clientY);return}if(naturalTailAllowed){beginNaturalTail(e.clientX,e.clientY);return}if(routeRequested){routeAction(e.clientX,e.clientY);return}if(walkRequested){walkAction(e.clientX,e.clientY);return}if(idlePreview){feedback('月羽 · '+idlePreview.toggle(),e.clientX,e.clientY);return}if(facePreview){feedback('月羽 · '+facePreview.next(),e.clientX,e.clientY);return}const gazeLabel=gazePreview?.next();feedback(gazeLabel?'月羽 · '+gazeLabel:(gazeRequested&&stage.dataset.gaze==='unsupported'?'月羽 · 当前保持静态目光':'月羽 · 静态站姿'),e.clientX,e.clientY);return}
 if(name==='wardrobe'){toggleWardrobe();feedback(wardrobeOpen?'衣柜 · 门已打开':'衣柜 · 门已合上',e.clientX,e.clientY);return}
 if(name==='bedlamp'){bedLampOn=!bedLampOn;updateBedLamp();feedback(bedLampOn?'床头月灯 · 已点亮':'床头月灯 · 已熄灭',e.clientX,e.clientY);return}
 if(name==='novel-book'){pullNovel(0);return}
 if(name==='library'){pullFromShelf(e.clientX,e.clientY);return}
 if(name==='sequel-book'){pullNovel(1);return}
 if(name==='serial-book'){pullNovel(2);return}
 if(name==='shelf-book'){const note=toggleShelfBook();if(note)feedback(note,e.clientX,e.clientY);placeShelfBookTag();return}
 if(name==='laptop-latch'){const note=toggleLaptopLid();if(note)feedback(note,e.clientX,e.clientY);placeLaptopTags();return}
 if(name==='laptop'){const note=toggleLaptop();if(note)feedback(note,e.clientX,e.clientY);placeLaptopTags();return}
 if(name==='clock'){feedback('时钟 · '+new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'}),e.clientX,e.clientY);return}
 if(name==='moon-chime'){ringChime();feedback('月牙风铃 · 叮，轻轻摇一下',e.clientX,e.clientY);beginNaturalSmile(e.clientX,e.clientY);return}
 if(name==='mail-letter'&&mailOpen){if(mailProgress>.96)showLetter();return}
 if(name==='mail'||name==='mail-letter'){setMailbox(!mailOpen);feedback(mailOpen?'邮筒 · 轻轻取出月牙信封':'邮筒 · 信件已收好',e.clientX,e.clientY);return}
 if(name==='plant'){feedback(beginPlantCare(),e.clientX,e.clientY);return}
 if(name==='fieldbook'){showFieldbook();return}
 if(name==='diary'){showDiary();return}
 if(name==='lamp'){lampOn=!lampOn;updateLamp();feedback(lampOn?'小夜灯 · 已点亮':'小夜灯 · 已熄灭',e.clientX,e.clientY);return}
 if(descriptions[name]){feedback(descriptions[name],e.clientX,e.clientY);return}
 if(!name&&routeRequested&&!roomWalkRequested&&routePreview){const p=pickVisibleRug(e.clientX,e.clientY);if(p)feedback('月羽 · '+routePreview.moveTo(p.x,p.z),e.clientX,e.clientY)}
});
document.querySelector('#reset').addEventListener('click',()=>{resetCamera();gazePreview?.neutral();facePreview?.neutral();walkPreview?.reset();routePreview?.reset();tailPreview?.reset();cancelNaturalTail();cancelNaturalSmile();placeWalkTag()});
function rotate(d){const v=camera.position.clone().sub(controls.target);const s=new THREE.Spherical().setFromVector3(v);s.theta=THREE.MathUtils.clamp(s.theta+d,controls.minAzimuthAngle,controls.maxAzimuthAngle);v.setFromSpherical(s);camera.position.copy(controls.target).add(v);controls.update();}
document.querySelector('#left').addEventListener('click',()=>rotate(-.20));document.querySelector('#right').addEventListener('click',()=>rotate(.20));
let day=false;document.querySelector('#light').addEventListener('click',()=>{day=!day;stage.classList.toggle('day',day);const b=document.querySelector('#light');b.setAttribute('aria-pressed',String(day));b.innerHTML=day?'<span aria-hidden="true">☾</span> 夜晚':'<span aria-hidden="true">☀</span> 白天';document.querySelector('#time-label').textContent=day?'白昼':'夜间';winMaterial.map=day?skyDay:skyNight;winMaterial.needsUpdate=true;synchronizeSky();ambient.intensity=day?2.8:2.3;key.color.setHex(day?0xfff0d7:0xf7dcff);key.intensity=day?4.0:3.65;fill.intensity=day?1.2:1.15;updateLamp();updateBedLamp()});updateLamp();updateBedLamp();
function resize(){const w=stage.clientWidth,h=stage.clientHeight;renderer.setSize(w,h,false);const aspect=w/h;const frame=Math.max(13.25,12.8/aspect);camera.left=-frame*aspect/2;camera.right=frame*aspect/2;camera.top=frame/2;camera.bottom=-frame/2;camera.updateProjectionMatrix()}
new ResizeObserver(resize).observe(stage);resize();
const prefersReduced=matchMedia('(prefers-reduced-motion: reduce)').matches;synchronizeSky();updateAmbience(0,new Date(),true);
let time=0;renderer.setAnimationLoop(t=>{controls.update();if(Math.abs(journalCover.rotation.z-coverTarget)>.006){journalCover.rotation.z=prefersReduced||software?coverTarget:THREE.MathUtils.lerp(journalCover.rotation.z,coverTarget,.19);if(software)renderer.force=true;}else journalCover.rotation.z=coverTarget;if(currentRoom==='study'){updateAmbience(t);drawerPose(t);cushionPose(t);studyShadePose(t);advanceBedPrep(t);advanceLaptopLid(t);advanceShelfBook(t);shelfExtraction?.tick(t);}else advanceBath(t);for(const {hinge,sign} of wardrobeDoors){const dest=-sign*(wardrobeOpen?Math.PI*.48:0);if(Math.abs(hinge.rotation.y-dest)>.002){hinge.rotation.y=prefersReduced||software?dest:THREE.MathUtils.lerp(hinge.rotation.y,dest,.18);if(software)renderer.force=true}else hinge.rotation.y=dest;}advanceMailbox();advancePlantCare(t);advanceFieldbook();sandPose(t);cranePose(t);teaPose(t);orreryPose(t);placeTag();const idleFrame=currentRoom==='study'&&idlePreview?.tick(t);const walkFrame=walkPreview?.tick(t),routeFrame=routePreview?.tick(t),tailFrame=tailPreview?.tick(t),naturalTailFrame=tickNaturalTail(t),naturalSmileFrame=tickNaturalSmile(t);if(roomWalkRequested)intro.tick(t,routePreview,currentRoom==='study'&&stage.dataset.startup==='ready'&&!document.hidden&&!diary.open&&!letter.open&&!fieldbook.open&&!novelDialog.open);if(pendingRoomAction&&routePreview?.state==='stopped'&&currentRoom==='study'&&!document.hidden){const run=pendingRoomAction;pendingRoomAction=null;run();}if((idleFrame||walkFrame||routeFrame||tailFrame||naturalTailFrame||naturalSmileFrame)&&software){const started=performance.now();renderer.render(scene,camera);const cost=performance.now()-started;if(idleFrame)idlePreview.afterRender(cost);if(walkFrame)walkPreview.afterRender(cost);if(routeFrame)routePreview.afterRender(cost);if(tailFrame)tailPreview.afterRender(cost);if(naturalTailFrame)naturalTail?.afterRender(cost);if(naturalSmileFrame)naturalSmile?.afterRender(cost)}else renderer.render(scene,camera);});

// Verified, fully dressed static model only. Keep room operational if the asset is unavailable.
stage.dataset.avatar='static-loading';
const avatarMount=import('./static-avatar-adapter.mjs?v=20270102-compat1').then(({mountStaticMoonFeather})=>mountStaticMoonFeather({THREE,parent:room01,stage,renderer,software,url:'./moonfeather-neutral-standing.glb?v=34a904b',onProgress:(loaded,total)=>window.dispatchEvent(new CustomEvent('moon-model-progress',{detail:{loaded,total}}))})).then(r=>{groups['moonfeather-static']=r.placement;renderer.force=true;if(gazeRequested){if(software||prefersReduced){stage.dataset.gaze='unsupported'}else{stage.dataset.gaze='loading';const start=()=>import('./gaze-preview.mjs?v=1').then(({startGazePreview})=>{if(currentRoom==='bath'){gazeWhenStudy=start;return null;}return startGazePreview({THREE,loaded:r,renderer,scene,camera,stage});}).then(control=>{if(control){gazePreview=control;controls.maxZoom=2.6;}}).catch(()=>{stage.dataset.gaze='unavailable'});if(currentRoom==='study')start();else gazeWhenStudy=start}}else if(idleRequested){stage.dataset.avatarIdle='loading';idleMount=import('./idle-preview.mjs?v=581dd60').then(({startIdlePreview})=>startIdlePreview({THREE,loaded:r,renderer,software,stage,gazeActive:gazeRequested})).then(control=>{idlePreview=control;return control;}).catch(()=>{stage.dataset.avatarIdle='static-fallback';return null;});}else if(faceRequested){stage.dataset.avatarFace='loading';import('./face-preview.mjs?v=7d0eb2d').then(({startFacePreview})=>startFacePreview({THREE,loaded:r,renderer,software,stage,gazeActive:gazeRequested,idleActive:idleRequested})).then(control=>{if(control){facePreview=control;controls.maxZoom=3.2;}}).catch(()=>{stage.dataset.avatarFace='static-fallback'});}else if(tailRequested){stage.dataset.avatarTail='loading';tailMount=import('./tail-preview.mjs?v=4dcfc02').then(({startTailPreview})=>startTailPreview({THREE,loaded:r,renderer,software,stage,active:()=>currentRoom==='study'&&!diary.open&&!letter.open&&!fieldbook.open&&!novelDialog.open,onStateChange:placeWalkTag})).then(control=>{tailPreview=control;placeWalkTag();return control}).catch(()=>{stage.dataset.avatarTail='static-fallback';placeWalkTag();return null});}else if(routeRequested){stage.dataset.avatarRoute='loading';routeMount=(roomWalkRequested?import('./room-walk-preview.mjs?v=20270102-2').then(({startRoomWalk})=>startRoomWalk({THREE,loaded:r,renderer,software,stage,room:room01,house,rug,groups,active:()=>currentRoom==='study'&&!diary.open&&!letter.open&&!fieldbook.open&&!novelDialog.open,onStateChange:placeWalkTag})):import('./world-route-controller.mjs?v=roomwalk2').then(({startWorldRoute})=>startWorldRoute({THREE,loaded:r,renderer,software,stage,room:room01,rug,active:()=>currentRoom==='study'&&!diary.open&&!letter.open&&!fieldbook.open&&!novelDialog.open,onStateChange:placeWalkTag}))).then(control=>{routePreview=control;placeWalkTag();return control}).catch(()=>{stage.dataset.avatarRoute='static-fallback';placeWalkTag();return null});}else if(walkRequested){stage.dataset.avatarWalk='loading';walkMount=import('./walk-preview.mjs?v=105cc3c').then(({startWalkPreview})=>startWalkPreview({THREE,loaded:r,renderer,software,stage,active:()=>currentRoom==='study'&&!diary.open&&!letter.open&&!fieldbook.open&&!novelDialog.open,onStateChange:placeWalkTag})).then(control=>{walkPreview=control;placeWalkTag();return control}).catch(()=>{stage.dataset.avatarWalk='static-fallback';placeWalkTag();return null});}// Keep the opaque startup cover until the verified model is in the scene
// and a complete frame has actually rendered.
requestAnimationFrame(()=>{
 try{
  renderer.force=true;renderer.render(scene,camera);
  requestAnimationFrame(()=>window.dispatchEvent(new Event('moon-room-ready')));
 }catch(error){console.warn('Room first frame failed:',error.message);window.dispatchEvent(new Event('moon-room-load-error'));}
});
return r;}).catch(err=>{window.dispatchEvent(new Event('moon-room-load-error'));stage.dataset.avatar='static-unavailable';if(walkRequested)stage.dataset.avatarWalk='static-fallback';if(routeRequested)stage.dataset.avatarRoute='static-fallback';if(tailRequested)stage.dataset.avatarTail='static-fallback';console.warn('Static MoonFeather unavailable:',err.message);return null;});
