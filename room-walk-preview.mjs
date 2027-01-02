// Full-room opt-in execution adapter. The original source geometry is never edited.
import {startWorldRoute} from './world-route-controller.mjs?v=roomwalk2';
import {makeRoomNavigation,planRoomRoute,roomSweptBounds} from './room-route-navigation.mjs?v=2';
import {groundRoomPose} from './room-walk-grounding.mjs';
export async function startRoomWalk({THREE:T,loaded,room,house,rug,groups,...options}){
 const refreshNavigation=()=>makeRoomNavigation(T,{room,exclude:[house,rug,loaded.placement],
  sweptBounds:roomSweptBounds(T,groups)});
 const navigation=refreshNavigation();
 return startWorldRoute({...options,THREE:T,loaded,room,rug,navigation,refreshNavigation,
  groundPose:opts=>groundRoomPose(T,opts),planRoute:planRoomRoute,maxTrail:200});
}
