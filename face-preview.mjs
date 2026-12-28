import {attachMoonFeatherFace,FACE_PRESETS} from './moonfeather-face-runtime.mjs?v=7d0eb2d';
const names=['neutral',...FACE_PRESETS],labels=['中性表情','微笑','惊讶','疑惑','担心','嘴型 A','嘴型 I','嘴型 U','嘴型 E','嘴型 O'];
export async function startFacePreview({THREE,loaded,stage,renderer,software=false,gazeActive=false,idleActive=false,fetcher=fetch}){
 let c=null,i=0;
 try{c=await attachMoonFeatherFace(THREE,loaded,{stage,renderer,software,gazeActive,idleActive,url:'./moonfeather-face-data.json?v=7d0eb2d',fetcher});return {next(){i=(i+1)%names.length;try{c.setPreset(names[i]);return labels[i]}catch{c.dispose();stage.dataset.avatarFace='static-fallback';return '静态表情'}},neutral(){i=0;c.reset()},dispose(){c.dispose()}}}catch{stage.dataset.avatarFace='static-fallback';return null}
}
