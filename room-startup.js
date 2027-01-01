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
 },90000);
 function ready(){
  if(state!=='loading')return;
  state='ready';clearTimeout(timer);
  behind.forEach((el,i)=>{el.inert=previous[i];});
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
 window.addEventListener('moon-room-ready',ready);
 window.addEventListener('moon-room-load-error',failed);
 retry.addEventListener('click',()=>window.location.reload());
})();
