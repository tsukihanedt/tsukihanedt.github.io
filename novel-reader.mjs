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
 let volume=0, story=null, chapterIndex=0,pageIndex=0,pages=[],offset=0,request=0;
 const limit=()=>small.matches?500:900;
 function saved(){try{return JSON.parse(localStorage.getItem(books[volume].key)||'null')}catch{return null}}
 function save(){try{localStorage.setItem(books[volume].key,JSON.stringify({chapter:chapterIndex,offset:pages[pageIndex]?.start??0}));}catch{}}
 function rebuild(at=0){
  pages=paginateChapter(story.chapters[chapterIndex].body,limit());
  pageIndex=Math.max(0,pages.findIndex(p=>at>=p.start&&at<p.end));offset=pages[pageIndex].start;
 }
 function render(){
  if(!story||!pages.length)return;
  const item=story.chapters[chapterIndex];page.replaceChildren();
  const h=document.createElement('h3');h.textContent=item.title;page.append(h);
  for(const line of pages[pageIndex].text.split(/\n+/u).filter(Boolean)){
   const p=document.createElement('p');p.textContent=line.trim();page.append(p);
  }
  chapter.value=String(chapterIndex);
  const prior=story.chapters.slice(0,chapterIndex).reduce((n,c)=>n+paginateChapter(c.body,limit()).length,0);
  const total=story.chapters.reduce((n,c)=>n+paginateChapter(c.body,limit()).length,0);
  progress.textContent=`${prior+pageIndex+1} / ${total} 页`;
  prev.disabled=chapterIndex===0&&pageIndex===0;next.disabled=chapterIndex===story.chapters.length-1&&pageIndex===pages.length-1;
  page.scrollTop=0;save();
 }
 function move(d){
  if(!story)return;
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
 dialog.addEventListener('keydown',e=>{if(e.target===chapter||e.target===volumeSelect)return;if(e.key==='ArrowLeft'){e.preventDefault();move(-1);}else if(e.key==='ArrowRight'){e.preventDefault();move(1);}});
 prev.addEventListener('click',()=>move(-1));next.addEventListener('click',()=>move(1));
 chapter.addEventListener('change',()=>{if(!story)return;chapterIndex=Number(chapter.value);rebuild(0);render();});
 volumeSelect.addEventListener('change',()=>selectVolume(Number(volumeSelect.value)));
 small.addEventListener('change',()=>{if(!story)return;const at=pages[pageIndex]?.start??0;rebuild(at);render();});
 return {open};
}
