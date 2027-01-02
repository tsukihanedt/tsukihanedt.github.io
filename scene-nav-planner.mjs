// Pure XZ clearance planner. This is NOT a locomotion controller: a route must
// still be certified against the rig's planted-foot transitions before playback.
const EPS=1e-9;
const finite=Number.isFinite;
const point=p=>p && finite(p.x) && finite(p.z);
const rect=b=>b && [b.minX,b.maxX,b.minZ,b.maxZ].every(finite) &&
  b.minX<=b.maxX && b.minZ<=b.maxZ;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function pointRect(p,b){
  return Math.hypot(Math.max(b.minX-p.x,0,p.x-b.maxX),
    Math.max(b.minZ-p.z,0,p.z-b.maxZ));
}
function pointSegment(p,a,b){
  const x=b.x-a.x,z=b.z-a.z,d=x*x+z*z;
  const t=d ? Math.max(0,Math.min(1,((p.x-a.x)*x+(p.z-a.z)*z)/d)) : 0;
  return Math.hypot(p.x-a.x-t*x,p.z-a.z-t*z);
}
function intersects(a,b,r){
  let lo=0,hi=1;
  for(const [v,min,max] of [['x',r.minX,r.maxX],['z',r.minZ,r.maxZ]]){
    const d=b[v]-a[v];
    if(Math.abs(d)<EPS){if(a[v]<min||a[v]>max)return false;continue;}
    let s=(min-a[v])/d,t=(max-a[v])/d;
    if(s>t)[s,t]=[t,s];
    lo=Math.max(lo,s);hi=Math.min(hi,t);
    if(lo>hi)return false;
  }
  return true;
}
// Exact distance from a straight segment to a closed axis-aligned rectangle.
export function segmentRectDistance(a,b,r){
  if(!point(a)||!point(b)||!rect(r))throw new TypeError('Invalid segment or rectangle');
  if(intersects(a,b,r))return 0;
  let d=Math.min(pointRect(a,r),pointRect(b,r));
  for(const x of [r.minX,r.maxX])for(const z of [r.minZ,r.maxZ])
    d=Math.min(d,pointSegment({x,z},a,b));
  return d;
}
export function createSceneNavigator({bounds,obstacles=[],radius,margin=.025,step=.15}){
  if(!rect(bounds)||!Array.isArray(obstacles)||!obstacles.every(rect)||
    !finite(radius)||radius<0||!finite(margin)||margin<0||!finite(step)||step<=0)
    throw new TypeError('Invalid navigation configuration');
  // Copy input so an animated scene cannot silently change a certified route.
  const box={...bounds}, blocks=obstacles.map(b=>({...b})), clearance=radius+margin;
  const inside=p=>point(p)&&p.x>=box.minX+clearance&&p.x<=box.maxX-clearance&&
    p.z>=box.minZ+clearance&&p.z<=box.maxZ-clearance;
  const safe=p=>inside(p)&&blocks.every(b=>pointRect(p,b)>clearance+EPS);
  const visible=(a,b)=>safe(a)&&safe(b)&&blocks.every(r=>segmentRectDistance(a,b,r)>clearance+EPS);
  function plan(start,goal){
    if(!safe(start)||!safe(goal))return {ok:false,reason:'unsafe-endpoint'};
    const copy=p=>({x:p.x,z:p.z});
    if(visible(start,goal))return {ok:true,points:[copy(start),copy(goal)],length:distance(start,goal)};
    // Fixed world-aligned lattice makes repeated plans deterministic.
    const x0=box.minX+clearance,z0=box.minZ+clearance;
    const nx=Math.floor((box.maxX-clearance-x0)/step)+1;
    const nz=Math.floor((box.maxZ-clearance-z0)/step)+1;
    if(nx<1||nz<1||nx*nz>100000) return {ok:false,reason:'grid-limit'};
    const at=id=>id===-1?start:id===-2?goal:{x:x0+(id%nx)*step,z:z0+Math.floor(id/nx)*step};
    const neighbors=id=>{
      const p=at(id), out=[];
      if(id>=0){
        const i=id%nx,j=Math.floor(id/nx);
        for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
          const x=i+dx,z=j+dz;
          if((dx||dz)&&x>=0&&x<nx&&z>=0&&z<nz)out.push(z*nx+x);
        }
        if(distance(p,goal)<=step*2.1)out.push(-2);
      } else if(id===-1){
        const i=Math.round((p.x-x0)/step),j=Math.round((p.z-z0)/step);
        for(let dz=-2;dz<=2;dz++)for(let dx=-2;dx<=2;dx++){
          const x=i+dx,z=j+dz;
          if(x>=0&&x<nx&&z>=0&&z<nz)out.push(z*nx+x);
        }
      }
      return out.filter(n=>visible(p,at(n)));
    };
    const open=new Set([-1]), costs=new Map([[-1,0]]), prev=new Map(), closed=new Set();
    while(open.size){
      let cur,score=Infinity;
      for(const id of open){
        const f=costs.get(id)+distance(at(id),goal);
        if(f<score-EPS||(Math.abs(f-score)<=EPS&&(cur===undefined||id<cur))){cur=id;score=f;}
      }
      if(cur===-2){
        const raw=[];for(let n=cur;n!==undefined;n=prev.get(n))raw.push(copy(at(n)));
        raw.reverse();
        // Remove waypoints only when the entire replacement segment is clear.
        const points=[raw[0]];let i=0;
        while(i<raw.length-1){let j=raw.length-1;while(j>i+1&&!visible(raw[i],raw[j]))j--;
          points.push(raw[j]);i=j;}
        return {ok:true,points,length:points.slice(1).reduce((s,p,k)=>s+distance(points[k],p),0)};
      }
      open.delete(cur);closed.add(cur);
      for(const n of neighbors(cur)){
        if(closed.has(n))continue;
        const g=costs.get(cur)+distance(at(cur),at(n));
        if(g<(costs.get(n)??Infinity)-EPS){costs.set(n,g);prev.set(n,cur);open.add(n);}
      }
    }
    return {ok:false,reason:'no-grid-route'};
  }
  return {safe,visible,plan,clearance};
}
