// Reversible single-book extraction. The scene supplies transforms and opens the reader.
export function createShelfExtraction({pose,open,enabled=()=>true,reduced=()=>false,duration=560}) {
 let state='shelved', book=null, amount=0, start=0, from=0, to=0;
 const ease=t=>t*t*(3-2*t);
 function apply(v){amount=Math.max(0,Math.min(1,v));if(book!==null)pose(book,amount);}
 function reset(){if(book!==null)pose(book,0);state='shelved';book=null;amount=0;}
 function begin(n,now){
  if(!enabled()||state!=='shelved'||!Number.isInteger(n)||n<0||n>2)return false;
  book=n;from=0;to=1;start=now;state='pulling';apply(0);
  if(reduced())tick(now+duration);
  return true;
 }
 function close(now){
  if(state!=='reading'&&state!=='pulling')return false;
  from=amount;to=0;start=now;state='returning';
  if(reduced())tick(now+duration);
  return true;
 }
 function tick(now){
  if(state!=='pulling'&&state!=='returning')return false;
  const t=Math.max(0,Math.min(1,(now-start)/duration));
  apply(from+(to-from)*ease(t));
  if(t===1){
   if(state==='pulling'){
    state='reading';
    if(!enabled()||open(book)===false){from=amount;to=0;start=now;state='returning';}
   }else reset();
  }
  return true;
 }
 return {begin,close,tick,reset,get state(){return state},get book(){return book},get amount(){return amount}};
}
