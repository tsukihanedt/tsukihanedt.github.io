// Opt-in preview only: stationary avatar placement, original rig/data. Do not auto-play.
import {attachMoonFeatherWalkRepair} from './moonfeather-walk-toggle-fixed-v2-runtime.mjs?v=105cc3c';
export async function startWalkPreview({THREE,loaded,renderer,software=false,stage,active=()=>true,doc=document,motion=matchMedia('(prefers-reduced-motion: reduce)'),win=window,fetcher=fetch,onStateChange=()=>{}}){
 let controller=null,disposed=false,last=null,renderCost=0,blockedReason=null;
 const reason=()=>motion.matches?'reduced-motion':doc.hidden?'hidden-neutral':!active()?'room-neutral':null;
 function status(){
  if(disposed)stage.dataset.avatarWalk='static-fallback';
  else if(blockedReason)stage.dataset.avatarWalk=blockedReason;
  else if(controller)stage.dataset.avatarWalk=controller.state;
  onStateChange();
 }
 function sync(){
  if(disposed||!controller)return;
  const next=reason();
  // Hidden document, modal, room switch and reduced-motion preference terminate the preview.
  // Returning does not auto-restart; a new intentional user click is required.
  try{if(next){if(next!==blockedReason||controller.state!=='stopped'){last=null;controller.reset()}}
   else if(blockedReason!==null){last=null;controller.reset()}
   blockedReason=next;status();
  }catch{dispose()}
 }
 function onPageHide(e){if(e?.persisted){reset();return}dispose()}
 function dispose(){
  if(disposed)return;disposed=true;last=null;
  try{controller?.dispose()}finally{
   doc.removeEventListener?.('visibilitychange',sync);motion.removeEventListener?.('change',sync);win?.removeEventListener?.('pagehide',onPageHide);
   status();if(software)renderer.force=true;
  }
 }
 try{
  controller=await attachMoonFeatherWalkRepair(THREE,loaded,{stage,renderer,software,url:'./moonfeather-walk-repair-pulse-data.json?v=ab73514',skinURL:'./moonfeather-breathe-data.json?v=581dd60',fetcher,startPaused:true});
 }catch{dispose();return null}
 doc.addEventListener?.('visibilitychange',sync);motion.addEventListener?.('change',sync);win?.addEventListener?.('pagehide',onPageHide);
 function reset(){if(disposed)return;try{last=null;controller.reset();blockedReason=reason();status();if(software)renderer.force=true}catch{dispose()}}
 function toggle(){
  if(disposed)return '步行预览暂不可用';
  sync();
  if(disposed)return '步行预览暂不可用';
  if(blockedReason)return blockedReason==='reduced-motion'?'已减少动态效果 · 保持静态':'保持静态站姿';
  try{controller.setEnabled(!controller.enabled);last=null;status();return controller.enabled?'原地走步 · 动作预览':'慢慢停步 · 回到站姿';}catch{dispose();return '步行预览暂不可用'}
 }
 function tick(t){
  if(disposed)return false;
  if(reason()!==blockedReason||reason()){sync();return false;}
  if(controller.state==='stopped'){last=null;return false;}
  if(!Number.isFinite(t))return false;if(last===null){last=t;return false;}
  if(t<last){last=t;return false;}
  const elapsed=t-last,minPeriod=software?Math.max(120,renderCost*2):12;
  if(elapsed<minPeriod)return false;last=t;
  // Software rendering may advance slowly to avoid large visible steps/catch-up after long frames.
  // The actual rig uses its tested ≤0.1s clock cap. No skipped loop or opposite-leg teleport.
  try{controller.tick(Math.min(.1,elapsed/1000));status();return true}catch{dispose();return false;}
 }
 sync();return {tick,toggle,reset,sync,dispose,afterRender(ms){if(Number.isFinite(ms)&&ms>=0)renderCost=renderCost?renderCost*.65+ms*.35:ms;},get enabled(){return !disposed&&controller.enabled},get state(){return controller.state},get disposed(){return disposed},get blockedReason(){return blockedReason}};
}
