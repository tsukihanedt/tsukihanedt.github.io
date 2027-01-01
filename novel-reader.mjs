// The reader paginates real paragraphs, keeping a character offset so progress
// survives a change of screen size. No content is fetched until the book opens.
export function paginateChapter(body, limit=850) {
 const text=String(body??'').replace(/\r/g,'').trim();
 const pages=[]; let start=0;
 while(start<text.length){
  let end=Math.min(start+limit,text.length);
  if(end<text.length){
   const min=start+Math.floor(limit*.55);
   const para=text.lastIndexOf('\n',end);
   if(para>=min)end=para+1;
   else {for(let i=end-1;i>=min;i--)if(/[。！？；”]/u.test(text[i])){end=i+1;break;}}
  }
  pages.push({start,end,text:text.slice(start,end).trim()});start=end;
 }
 return pages.length?pages:[{start:0,end:0,text:''}];
}
export function createNovelReader({dialog,canOpen=()=>true,onOpen=()=>{},onClose=()=>{}}){
 const find=id=>dialog.querySelector('#novel-'+id);
 const chapter=find('chapter'),page=find('page'),prev=find('prev'),next=find('next'),progress=find('progress'),close=find('close');
 const storageKey='tsukihane-novel-dragon-v1';
 let story=null,loading=null,chapterIndex=0,pageIndex=0,pages=[],offset=0,small=matchMedia('(max-width: 700px)');
 const limit=()=>small.matches?500:900;
 function saved(){try{return JSON.parse(localStorage.getItem(storageKey)||'null')}catch{return null}}
 function save(){try{localStorage.setItem(storageKey,JSON.stringify({chapter:chapterIndex,offset:pages[pageIndex]?.start??0}));}catch{}}
 function rebuild(at=offset){pages=paginateChapter(story.chapters[chapterIndex].body,limit());pageIndex=Math.max(0,pages.findIndex(p=>at>=p.start&&at<p.end));offset=pages[pageIndex].start;}
 function render(){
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
  else {if(pageIndex>0)pageIndex--;else if(chapterIndex>0){chapterIndex--;pages=paginateChapter(story.chapters[chapterIndex].body,limit());pageIndex=pages.length-1;}else return;}
  offset=pages[pageIndex].start;render();
 }
 async function open(){
  if(dialog.open||!canOpen())return;
  dialog.showModal();onOpen();close.focus();
  if(story){render();return;}
  page.textContent='正在翻开书页…';prev.disabled=next.disabled=chapter.disabled=true;progress.textContent='';
  try{
   loading??=fetch('./novel-story.json?v=1').then(r=>{if(!r.ok)throw Error('load');return r.json()}).then(data=>{
    if(!Array.isArray(data.chapters)||!data.chapters.length||data.chapters.some(c=>typeof c.title!=='string'||typeof c.body!=='string'||!c.body.trim()))throw Error('format');
    story=data;return data;
   });
   await loading;
   chapter.replaceChildren();
   story.chapters.forEach((c,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=c.title;chapter.append(o);});
   const pos=saved();chapterIndex=Number.isInteger(pos?.chapter)&&pos.chapter>=0&&pos.chapter<story.chapters.length?pos.chapter:0;
   offset=Number.isFinite(pos?.offset)&&pos.offset>=0?pos.offset:0;rebuild(offset);chapter.disabled=false;if(dialog.open)render();
  }catch{loading=null;page.replaceChildren();const p=document.createElement('p');p.textContent='书页暂时没能加载。';const retry=document.createElement('button');retry.type='button';retry.textContent='重试';retry.onclick=()=>{dialog.close();open()};page.append(p,retry);}
 }
 close.addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',onClose);
 dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
 dialog.addEventListener('keydown',e=>{if(e.target===chapter)return;if(e.key==='ArrowLeft'){e.preventDefault();move(-1);}else if(e.key==='ArrowRight'){e.preventDefault();move(1);}});
 prev.addEventListener('click',()=>move(-1));next.addEventListener('click',()=>move(1));
 chapter.addEventListener('change',()=>{if(!story)return;chapterIndex=Number(chapter.value);offset=0;rebuild(0);render();});
 small.addEventListener('change',()=>{if(!story)return;offset=pages[pageIndex]?.start??0;rebuild(offset);if(dialog.open)render();});
 return {open};
}
