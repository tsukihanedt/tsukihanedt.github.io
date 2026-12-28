// Separate opt-in layer. The standard room never imports this module.
import {installActualGaze} from './actual-gaze-adapter.mjs?v=1';
const poses=[{x:0,y:0,label:'目光回正'},{x:-.68,y:0,label:'向左看'},{x:.68,y:0,label:'向右看'},{x:0,y:.46,label:'稍稍抬眼'}];
export async function startGazePreview({THREE,loaded,renderer,scene,camera,stage,fetcher=fetch,loadTexture}){
 if(!renderer?.isWebGLRenderer){stage.dataset.gaze='unsupported';return null}
 let control=null,index=0,failed=false,disposed=false,checking=true;
 const debug=renderer.debug,previousError=debug?.onShaderError,previousCheck=debug?.checkShaderErrors;
 const canvas=renderer.domElement;
 function neutral(){if(disposed||!control)return;index=0;control.neutral();stage.dataset.gazePose='neutral';}
 function fail(){failed=true;dispose();stage.dataset.gaze='unavailable';}
 function shaderFailure(gl,program,vertex,fragment){
  let concerned=checking;
  try{concerned||=(gl.getShaderSource(vertex)||'').includes('yhGazeUV')||(gl.getShaderSource(fragment)||'').includes('yhGazeOffset')}catch{}
  if(concerned){failed=true;if(!checking)queueMicrotask(fail);}
  else if(previousError)previousError(gl,program,vertex,fragment);else console.error('Room shader failed');
 }
 function contextLost(){fail();}
 function dispose(){if(disposed)return;disposed=true;control?.dispose();if(debug&&debug.onShaderError===shaderFailure){debug.onShaderError=previousError;debug.checkShaderErrors=previousCheck;}canvas?.removeEventListener('webglcontextlost',contextLost);delete stage.dataset.gazePose;}
 try{
  const response=await fetcher('./actual-gaze-manifest.json?v=1');if(!response.ok)throw Error('gaze manifest unavailable');
  const manifest=await response.json();
  control=await installActualGaze(THREE,loaded,manifest,'.',{renderer,loadTexture});
  if(!debug)throw Error('gaze renderer does not support shader validation');
  debug.checkShaderErrors=true;debug.onShaderError=shaderFailure;
  // Force the actual shader and shadow variants through the normal production renderer before enabling.
  renderer.compile(scene,camera);renderer.render(scene,camera);
  if(failed)throw Error('gaze shader compilation failed');
  checking=false;canvas?.addEventListener('webglcontextlost',contextLost);
  stage.dataset.gaze='ready';neutral();
  return {next(){if(disposed)return null;index=(index+1)%poses.length;const pose=poses[index];control.set(pose.x,pose.y);stage.dataset.gazePose=['neutral','left','right','up'][index];return pose.label;},neutral,dispose};
 }catch{fail();return null;}
}
