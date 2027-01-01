// Stateless serverless adapter. Deploy separately from GitHub Pages.
// The browser must execute commands through a locally validated motion adapter.
import { decideSceneAction, initialDirectorState } from './scene-director.mjs';
const ORIGIN='https://tsukihanedt.github.io', LIMIT=65536;
function response(body,status,origin){
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Origin'};
 if(origin===ORIGIN)headers['Access-Control-Allow-Origin']=ORIGIN;
 return new Response(JSON.stringify(body),{status,headers});
}
async function boundedText(request){
 const reader=request.body?.getReader();if(!reader)return '';
 const parts=[];let length=0;
 while(true){const {done,value}=await reader.read();if(done)break;
  length+=value.byteLength;if(length>LIMIT){await reader.cancel();throw new RangeError('body too large');}parts.push(value);
 }
 const all=new Uint8Array(length);let at=0;for(const p of parts){all.set(p,at);at+=p.length;}
 return new TextDecoder().decode(all);
}
export async function handleDirectorRequest(request){
 const origin=request.headers.get('Origin'),url=new URL(request.url);
 if(origin&&origin!==ORIGIN)return response({error:'origin not allowed'},403);
 if(url.pathname==='/health'&&request.method==='GET')return response({ok:true},200,origin);
 if(url.pathname!=='/decide')return response({error:'not found'},404,origin);
 if(request.method==='OPTIONS'){
  const h={'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS',
   'Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'600','Vary':'Origin'};
  return new Response(null,{status:204,headers:h});
 }
 if(request.method!=='POST')return response({error:'method not allowed'},405,origin);
 if(Number(request.headers.get('Content-Length')||0)>LIMIT)return response({error:'body too large'},413,origin);
 try{
  const data=JSON.parse(await boundedText(request));
  if(!data||typeof data!=='object'||!data.observation||typeof data.observation!=='object')
   return response({error:'invalid observation'},400,origin);
  const state=data.state??initialDirectorState();
  if(!Array.isArray(state.queue)||!Array.isArray(state.seen)||!Number.isSafeInteger(state.nextCommand)||state.nextCommand<1||
     !['idle','moving','acting','paused','stopping','fault'].includes(state.phase))
   return response({error:'invalid state'},400,origin);
  const event=data.event??{type:'tick'};
  if(!['tick','enqueue','interrupt','resume','completed'].includes(event.type))
   return response({error:'invalid event'},400,origin);
  return response(decideSceneAction(state,data.observation,event),200,origin);
 }catch(e){
  return response({error:e instanceof RangeError?'body too large':'invalid request'},e instanceof RangeError?413:400,origin);
 }
}
export default {fetch:handleDirectorRequest};
