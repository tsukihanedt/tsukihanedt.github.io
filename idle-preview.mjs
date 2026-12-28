// Independently opted-in primary skeleton loop. No cloth or hair physics.
import {attachMoonFeatherBreathe} from './moonfeather-breathe-runtime-v2.mjs?v=581dd60';
export async function startIdlePreview({THREE,loaded,renderer,software,stage,gazeActive=false,doc=document,motion=matchMedia('(prefers-reduced-motion: reduce)'),fetcher=fetch}){
 let desired=true,last=null,disposed=false,renderCost=0,controller=null;
 const paused=()=>motion.matches||doc.hidden||!desired;
 function sync(){if(disposed||!controller)return;try{last=null;controller.setEnabled(!paused());}catch{fail()}}
 function fail(){if(disposed)return;disposed=true;controller?.dispose();doc.removeEventListener?.('visibilitychange',sync);motion.removeEventListener?.('change',sync);stage.dataset.avatarIdle='static-fallback';if(software)renderer.force=true;}
 try{controller=await attachMoonFeatherBreathe(THREE,loaded,{stage,renderer,software,url:'./moonfeather-breathe-data.json?v=581dd60',fetcher,startPaused:paused(),gazeActive});}
 catch{fail();return null}
 doc.addEventListener?.('visibilitychange',sync);motion.addEventListener?.('change',sync);
 // Throttle complete software renders; let interaction redraws pass normally. A slow
 // device gets at least a render-cost-length rest between animated frames.
 function tick(t){
  if(disposed||!controller.enabled)return false;if(paused()){sync();return false;}
  if(!Number.isFinite(t))return false;if(last===null){last=t;return false;}
  const elapsed=t-last,minPeriod=software?Math.max(160,renderCost*2):16;
  if(elapsed<minPeriod)return false;last=t;
  let left=Math.min(.5,elapsed/1000);try{while(left>1e-6){const dt=Math.min(.1,left);controller.tick(dt);left-=dt;}return true;}catch{fail();return false;}
 }
 function toggle(){if(disposed)return '静态站姿';if(motion.matches)return '已减少动态效果';desired=!desired;sync();return controller.enabled?'轻轻呼吸':'静止休息';}
 sync();return {tick,toggle,afterRender(ms){if(Number.isFinite(ms)&&ms>=0)renderCost=renderCost?renderCost*.65+ms*.35:ms;},get enabled(){return controller.enabled},get disposed(){return disposed},dispose:fail};
}
