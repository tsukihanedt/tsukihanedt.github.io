// Preserve paragraph boundaries and a character offset across viewport changes.
export function paginateChapter(body, limit=850) {
 const text=String(body??'').replace(/\r/g,'').trim();
 const pages=[]; let start=0;
 while(start<text.length){
  let end=Math.min(start+limit,text.length);
  if(end<text.length){
   const min=start+Math.floor(limit*.55), para=text.lastIndexOf('\n',end);
   if(para>=min)end=para+1;
   else for(let i=end-1;i>=min;i--)if(/[。！？；”]/u.test(text[i])){end=i+1;break;}
  }
  pages.push({start,end,text:text.slice(start,end).trim()});start=end;
 }
 return pages.length?pages:[{start:0,end:0,text:''}];
}
export function createNovelReader({dialog,canOpen=()=>true,onOpen=()=>{},onClose=()=>{}}){
 const find=id=>dialog.querySelector('#novel-'+id);
 const volumeSelect=find('volume'), title=find('title'), chapter=find('chapter'), page=find('page'), prev=find('prev'), next=find('next'), progress=find('progress'), close=find('close');
 const books=[
  {title:'屠龙勇士与龙私奔',url:'./novel-story.json?v=1',key:'tsukihane-novel-dragon-v1'},
  {title:'潮汐不替人保密',url:'./novel-sequel.json?v=20270101',key:'tsukihane-novel-tide-v1'},
  {title:'潮汐以北',url:'./novel-series3.json?v=20270101',key:'tsukihane-novel-north-v1'}
 ];
 const cache=new Map(), small=matchMedia('(max-width: 700px)');
 const size=find('size'),theme=find('theme'),mode=find('mode'),mark=find('mark'),jump=find('jump');
 const readStore=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}};
 const writeStore=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
 const prefs=readStore('tsukihane-reader-prefs-v1')??{};
 let font=[16,18,21,24].includes(prefs.font)?prefs.font:18;
 let paper=['paper','light','night'].includes(prefs.paper)?prefs.paper:'paper';
 let continuous=prefs.continuous===true, restoring=false;
 function applyPrefs(){
  dialog.style?.setProperty('--reader-font',font+'px');
  if(dialog.dataset)dialog.dataset.paper=paper;
  if(size)size.value=String(font);if(theme)theme.value=paper;
  if(mode){mode.setAttribute?.('aria-pressed',String(continuous));mode.textContent=continuous?'分页阅读':'连续阅读';}
 }
 function storePrefs(){writeStore('tsukihane-reader-prefs-v1',{font,paper,continuous});applyPrefs();}
 function markKey(){return books[volume].key+'-bookmark'}
 function updateMark(){const exists=!!readStore(markKey());if(jump)jump.hidden=!exists;if(mark)mark.textContent=exists?'更新书签':'记书签';}
 applyPrefs();
 let volume=0, story=null, chapterIndex=0,pageIndex=0,pages=[],offset=0,request=0;
 const limit=()=>small.matches?500:900;
 function saved(){try{return JSON.parse(localStorage.getItem(books[volume].key)||'null')}catch{return null}}
 function position(){
  if(continuous&&story){
   const span=Math.max(0,page.scrollHeight-page.clientHeight);
   return {chapter:chapterIndex,offset:span?Math.round((page.scrollTop/span)*Math.max(0,story.chapters[chapterIndex].body.length-1)):0};
  }
  return {chapter:chapterIndex,offset:pages[pageIndex]?.start??0};
 }
 function save(){writeStore(books[volume].key,position());}
 function rebuild(at=0){
  pages=paginateChapter(story.chapters[chapterIndex].body,limit());
  pageIndex=Math.max(0,pages.findIndex(p=>at>=p.start&&at<p.end));offset=continuous?at:pages[pageIndex].start;
 }
 function render(){
  if(!story||!pages.length)return;
  const item=story.chapters[chapterIndex];page.replaceChildren();
  const h=document.createElement('h3');h.textContent=item.title;page.append(h);
  for(const line of (continuous?item.body:pages[pageIndex].text).split(/\n+/u).filter(Boolean)){
   const p=document.createElement('p');p.textContent=line.trim();page.append(p);
  }
  chapter.value=String(chapterIndex);
  const prior=story.chapters.slice(0,chapterIndex).reduce((n,c)=>n+paginateChapter(c.body,limit()).length,0);
  const total=story.chapters.reduce((n,c)=>n+paginateChapter(c.body,limit()).length,0);
  progress.textContent=continuous?`${chapterIndex+1} / ${story.chapters.length} 章`:`${prior+pageIndex+1} / ${total} 页`;
  prev.disabled=chapterIndex===0&&(continuous||pageIndex===0);next.disabled=chapterIndex===story.chapters.length-1&&(continuous||pageIndex===pages.length-1);
  prev.textContent=continuous?'← 上一章':'← 上一页';next.textContent=continuous?'下一章 →':'下一页 →';
  updateMark();restoring=true;page.scrollTop=0;
  if(continuous&&offset>0){const span=Math.max(0,page.scrollHeight-page.clientHeight);page.scrollTop=span*offset/Math.max(1,item.body.length-1);}
  restoring=false;save();
 }
 function move(d){
  if(!story)return;
  if(continuous){
   const n=chapterIndex+d;if(n<0||n>=story.chapters.length)return;
   chapterIndex=n;rebuild(0);render();return;
  }
  if(d>0){if(pageIndex<pages.length-1)pageIndex++;else if(chapterIndex<story.chapters.length-1){chapterIndex++;rebuild(0);}else return;}
  else{if(pageIndex>0)pageIndex--;else if(chapterIndex>0){chapterIndex--;pages=paginateChapter(story.chapters[chapterIndex].body,limit());pageIndex=pages.length-1;}else return;}
  offset=pages[pageIndex].start;render();
 }
 async function selectVolume(n){
  volume=Number.isInteger(n)&&n>=0&&n<books.length?n:0;const token=++request;
  story=null;pages=[];chapterIndex=pageIndex=offset=0;
  title.textContent=books[volume].title;volumeSelect.value=String(volume);
  chapter.replaceChildren();page.textContent='正在翻开书页…';prev.disabled=next.disabled=chapter.disabled=true;progress.textContent='';
  const current=volume;
  try{
   let data=cache.get(current);
   if(!data){
    const r=await fetch(books[current].url);if(!r.ok)throw Error('load');
    data=await r.json();
    if(!Array.isArray(data.chapters)||!data.chapters.length||data.chapters.some(c=>typeof c.title!=='string'||typeof c.body!=='string'||!c.body.trim()))throw Error('format');
    cache.set(current,data);
   }
   if(token!==request)return;
   story=data;
   story.chapters.forEach((c,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=c.title;chapter.append(o);});
   const pos=saved();chapterIndex=Number.isInteger(pos?.chapter)&&pos.chapter>=0&&pos.chapter<story.chapters.length?pos.chapter:0;
   rebuild(Number.isFinite(pos?.offset)&&pos.offset>=0?pos.offset:0);chapter.disabled=false;render();
  }catch{
   if(token!==request)return;
   page.replaceChildren();const p=document.createElement('p');p.textContent='书页暂时没能加载。';
   const retry=document.createElement('button');retry.type='button';retry.textContent='重试';retry.onclick=()=>selectVolume(current);page.append(p,retry);
  }
 }
 async function open(n=0){
  if(dialog.open||!canOpen())return;
  dialog.showModal();onOpen();close.focus();await selectVolume(n);
 }
 close.addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{request++;onClose()});
 dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
 dialog.addEventListener('keydown',e=>{if(e.target===chapter||e.target===volumeSelect||e.target===size||e.target===theme)return;if(e.key==='ArrowLeft'){e.preventDefault();move(-1);}else if(e.key==='ArrowRight'){e.preventDefault();move(1);}});
 prev.addEventListener('click',()=>move(-1));next.addEventListener('click',()=>move(1));
 chapter.addEventListener('change',()=>{if(!story)return;chapterIndex=Number(chapter.value);rebuild(0);render();});
 volumeSelect.addEventListener('change',()=>selectVolume(Number(volumeSelect.value)));
 function restorePosition(pos){
  if(!story||!pos||!Number.isInteger(pos.chapter)||pos.chapter<0||pos.chapter>=story.chapters.length)return;
  chapterIndex=pos.chapter;const at=Number.isFinite(pos.offset)?Math.max(0,pos.offset):0;rebuild(at);offset=at;render();
 }
 page.addEventListener('scroll',()=>{if(continuous&&story&&!restoring)save();});
 size?.addEventListener('change',()=>{const pos=position();const n=Number(size.value);if(![16,18,21,24].includes(n))return;font=n;storePrefs();if(story)restorePosition(pos);});
 theme?.addEventListener('change',()=>{if(!['paper','light','night'].includes(theme.value))return;paper=theme.value;storePrefs();});
 mode?.addEventListener('click',()=>{const pos=position();continuous=!continuous;storePrefs();if(story)restorePosition(pos);});
 mark?.addEventListener('click',()=>{if(!story)return;writeStore(markKey(),position());updateMark();mark.textContent='已记书签';});
 jump?.addEventListener('click',()=>restorePosition(readStore(markKey())));
 small.addEventListener('change',()=>{if(!story)return;const pos=position();restorePosition(pos);});
 return {open};
}
