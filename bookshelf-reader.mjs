import {createNovelReader} from './novel-reader.mjs?v=5';
const dialog=document.querySelector('#novel-reader');
let trigger=null;
const reader=createNovelReader({dialog,onClose:()=>{trigger?.focus();trigger=null;}});
for(const link of document.querySelectorAll('.book-card[data-volume]')){
 link.addEventListener('click',e=>{
  if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||dialog.open)return;
  const n=Number(link.dataset.volume);
  if(!Number.isInteger(n)||n<0||n>2)return;
  e.preventDefault();trigger=link;reader.open(n);
 });
}
