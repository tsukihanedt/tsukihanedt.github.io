// Defaults and small, deterministic scene interactions, independent of rendering.
export function roomModes(search=''){
 const q=new URLSearchParams(search),gazeAsked=q.get('gaze')==='1',idleAsked=q.get('idle')==='1',
 faceAsked=q.get('face')==='1',walkAsked=q.get('walk')==='1',tailAsked=q.get('tail')==='1';
 const other=gazeAsked||idleAsked||faceAsked||walkAsked||tailAsked||q.get('route')==='1';
 const roomWalkAsked=q.get('roomwalk')==='1'||(!q.has('roomwalk')&&!other);
 const routeAsked=q.get('route')==='1'||roomWalkAsked;
 const previewConflict=[gazeAsked,idleAsked,faceAsked,walkAsked,routeAsked,tailAsked].filter(Boolean).length>1;
 return {gazeAsked,idleAsked,faceAsked,walkAsked,tailAsked,roomWalkAsked,routeAsked,previewConflict,
  roomWalkRequested:roomWalkAsked&&!previewConflict,gazeRequested:gazeAsked&&!previewConflict,
  idleRequested:idleAsked&&!previewConflict,faceRequested:faceAsked&&!previewConflict,
  walkRequested:walkAsked&&!previewConflict,routeRequested:routeAsked&&!previewConflict,tailRequested:tailAsked&&!previewConflict};
}
export function nearestVolume(points,x,y){
 let best=-1,d=Infinity;
 points.forEach((p,i)=>{if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))return;
  const n=(p.x-x)**2+(p.y-y)**2;if(n<d){d=n;best=i;}});
 return best;
}
// One purposeful outward walk and return. Never takes control after user input.
export function createWalkIntro({seen=()=>false,remember=()=>{},reduced=()=>false}={}){
 let state='waiting',since=null,route=null;
 function cancel(){if(state==='done')return;state='done';if(route?.enabled)route.stop();}
 function tick(now,control,ready){
  if(state==='done'||!control||!ready)return;
  route=control;
  if(reduced()){cancel();return;}
  if(state==='waiting'&&seen()){state='done';return;}
  if(state==='waiting'){if(since===null)since=now;if(now-since<1000)return;
   remember();const result=control.moveTo(0,2.4);
   if(!control.enabled){state='done';return;}state='out';return;
  }
  if(state==='out'&&!control.enabled){state='pause';since=now;return;}
  if(state==='pause'&&now-since>=1100){control.moveTo(.25,.81);state='return';return;}
  if(state==='return'&&!control.enabled)state='done';
 }
 return {tick,cancel,get state(){return state}};
}
