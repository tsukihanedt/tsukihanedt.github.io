// Conservative, opt-in snapshot adapter for the Three.js room scene.
// Caller MUST supply exclusions (avatar, rug and non-solid decorative roots)
// and swept bounds for movable furniture. Rebuild after scene changes.
// Snapshot clearance is geometric only; it does not certify gait or foot contact.
import {createSceneNavigator} from './scene-nav-planner.mjs';
export function snapshotSceneNavigation(T,{room,exclude=[],bounds,radius,margin=.025,step=.15,sweptBounds=[],
  minY=.10,maxY=2.30,padding=.014}){
  if(!room||!Array.isArray(exclude)||!Array.isArray(sweptBounds)||
    !Number.isFinite(minY)||!Number.isFinite(maxY)||minY>=maxY||
    !Number.isFinite(padding)||padding<0)throw new TypeError('Invalid scene snapshot');
  const ignored=new Set(exclude),obstacles=[];
  room.updateMatrixWorld(true);
  room.traverseVisible(o=>{
    if(!o.isMesh)return;
    for(let k=o;k;k=k.parent){if(ignored.has(k))return;if(k===room)break;}
    const b=new T.Box3().setFromObject(o,true);
    if(b.isEmpty()||b.max.y<=minY||b.min.y>=maxY)return;
    obstacles.push({minX:b.min.x-padding,maxX:b.max.x+padding,
      minZ:b.min.z-padding,maxZ:b.max.z+padding});
  });
  // Explicit world-space swept boxes cover all states, not just current poses.
  obstacles.push(...sweptBounds.map(b=>({...b})));
  return {obstacles,navigator:createSceneNavigator({bounds,obstacles,radius,margin,step})};
}
