// Headless test fixture from the same room construction source. Rounded boxes
// use their enclosing boxes, conservative for clearance; no WebGL required.
import {readFile} from 'node:fs/promises';
export async function buildRoomFixture(){
 const src=await readFile(new URL('../room.js',import.meta.url),'utf8');
 const begin=src.indexOf('const C='),end=src.indexOf('const bath=grp(null)');
 if(begin<0||end<begin)throw Error('room fixture source markers changed');
 const three=new URL('../three.module.min.js',import.meta.url).href;
 const pre=`
import * as THREE from '${three}';
class RoundedBoxGeometry extends THREE.BoxGeometry {constructor(w,h,d){super(w,h,d,1,1,1)}}
const scene=new THREE.Scene(),software=false,renderer={force:false};
const ambient=new THREE.HemisphereLight(),key=new THREE.DirectionalLight(),fill=new THREE.DirectionalLight();scene.add(ambient,key,fill);
const stage={dataset:{},classList:{add(){},contains(){return false}}};
const novelDialog={},diary={},letter={},fieldbook={};let currentRoom='study';
`;
 const ctx=new Proxy({}, {get(t,k){if(k in t)return t[k];if(k==='createLinearGradient'||k==='createRadialGradient')return ()=>({addColorStop(){}});if(k==='measureText')return ()=>({width:10});return ()=>{};},set(t,k,v){t[k]=v;return true}});
 const savedDoc=globalThis.document,savedMedia=globalThis.matchMedia;
 globalThis.document={hidden:false,createElement:()=>({width:1,height:1,getContext:()=>ctx}),querySelector:()=>({addEventListener(){},dataset:{}})};
 globalThis.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
 try{
  const code=pre+src.slice(begin,end)+'\nexport {THREE,room01,house,rug,groups,scene};';
  return await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 }finally{
  if(savedDoc===undefined)delete globalThis.document;else globalThis.document=savedDoc;
  if(savedMedia===undefined)delete globalThis.matchMedia;else globalThis.matchMedia=savedMedia;
 }
}
