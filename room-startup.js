// The room is not interactive or visible until the actual character is mounted
// and a complete scene frame has been rendered. No static/empty-room fallback.
(function(){
 const stage=document.getElementById('stage'), overlay=document.getElementById('loading');
 const message=document.getElementById('loading-message'), retry=document.getElementById('loading-retry');
 if(!stage||!overlay||!message||!retry)return;
 const behind=[...stage.children].filter(el=>el!==overlay);
 const previous=behind.map(el=>el.inert);
 behind.forEach(el=>{el.inert=true;});
 let state='loading';
 const timer=setTimeout(()=>{
  if(state!=='loading')return;
  message.textContent='人物仍在加载。网络较慢时需要多等一会儿，也可以重试。';
  retry.hidden=false;
 },20000);
 function ready(){
  if(state!=='loading')return;
  state='ready';clearTimeout(timer);
  // The software renderer may replace the canvas while loading. Restore the
  // live element, not just the detached original, or pointer input stays inert.
  behind.forEach((el,i)=>{const live=el.id?document.getElementById(el.id):el;if(live)live.inert=previous[i];});
  stage.setAttribute('aria-busy','false');stage.dataset.startup='ready';
  overlay.hidden=true;
 }
 function failed(){
  if(state!=='loading')return;
  state='failed';clearTimeout(timer);
  stage.dataset.startup='failed';message.textContent='人物没有加载成功，房间暂不显示。请重试。';
  retry.hidden=false;
 }
 stage.dataset.startup='loading';
 window.addEventListener('moon-model-progress',event=>{
  if(state!=='loading')return;
  const {loaded,total}=event.detail||{};
  if(Number.isFinite(loaded)&&Number.isFinite(total)&&total>0){
   const percent=Math.min(100,Math.max(0,Math.floor(loaded/total*100)));
   message.textContent=percent===100?'人物已下载，正在校验和准备画面…':'正在加载人物 '+percent+'%，准备好后展示房间…';
  }
 });
 window.addEventListener('moon-room-ready',ready);
 window.addEventListener('moon-room-load-error',failed);
 retry.addEventListener('click',()=>window.location.reload());
})();
