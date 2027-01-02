// Fixed-length two-bone terrain correction. No mesh, weight or scale edits.
// Coordinates are world-space; only thigh/shin/foot rotations are changed.
// A conservative shoulder-width ramp begins outside the physical rug edge.
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
export const FLOOR_Y=.040, RUG_Y=.084;
export function roomSurface(x,z,{foot=false}={}){
 const r=Math.hypot((x-.25)/1.78,(z-.81)/1.49);
 // Elliptic distance lower bound, expanded for the footprint at the ankle.
 const d=(r-1)*1.49, pad=foot?.30:0, ramp=foot?.10:.55;
 return FLOOR_Y+(RUG_Y-FLOOR_Y)*(1-smooth((d-pad+ramp)/ramp));
}
function worldQuaternion(T,b){return b.getWorldQuaternion(new T.Quaternion())}
function worldPosition(T,b){return b.getWorldPosition(new T.Vector3())}
function setWorldQuaternion(T,b,q){
 const parent=b.parent?worldQuaternion(T,b.parent):new T.Quaternion();
 b.quaternion.copy(parent.invert().multiply(q)).normalize();b.updateWorldMatrix(true,true);
}
export function groundRoomPose(T,{placement,model,bones,baseY,strict=true}){
 const x=placement.position.x,z=placement.position.z;
 const rootSurface=roomSurface(x,z);
 placement.position.y=baseY+rootSurface-RUG_Y;placement.updateMatrixWorld(true);
 // Capture the uncorrected pose for both legs before modifying either.
 const legs=['L','R'].map(side=>{
  const thigh=bones.get('Thigh.'+side),shin=bones.get('Shin.'+side),foot=bones.get('Foot.'+side);
  if(!thigh||!shin||!foot)throw Error('missing leg bones');
  const hip=worldPosition(T,thigh),knee=worldPosition(T,shin),ankle=worldPosition(T,foot);
  const target=ankle.clone();target.y+=roomSurface(ankle.x,ankle.z,{foot:true})-rootSurface;
  const upper=knee.clone().sub(hip),lower=ankle.clone().sub(knee);
  const a=upper.length(),b=lower.length(),v=target.clone().sub(hip),d=v.length();
  const error=Math.max(0,d-a-b,Math.abs(a-b)-d);
  const pole=upper.clone().addScaledVector(v,-upper.dot(v)/(d*d||1));
  return {thigh,shin,foot,hip,knee,ankle,target,upper,lower,a,b,v,d,error,pole,
   tq:worldQuaternion(T,thigh),sq:worldQuaternion(T,shin),fq:worldQuaternion(T,foot)};
 });
 const maxError=Math.max(...legs.map(l=>l.error));
 if(strict&&maxError>.004)throw Error('unreachable terrain foot '+maxError.toFixed(4));
 for(const l of legs){
  if(l.target.distanceTo(l.ankle)<1e-8)continue;
  const dir=l.v.clone().normalize(),d=Math.max(Math.abs(l.a-l.b)+1e-8,Math.min(l.a+l.b-1e-8,l.d));
  let pole=l.pole.clone();
  if(pole.lengthSq()<1e-10){pole.set(0,0,1).addScaledVector(dir,-dir.z);}
  if(pole.lengthSq()<1e-10){pole.set(1,0,0).addScaledVector(dir,-dir.x);}
  pole.normalize();
  const along=(l.a*l.a-l.b*l.b+d*d)/(2*d);
  const desiredKnee=l.hip.clone().addScaledVector(dir,along).addScaledVector(pole,Math.sqrt(Math.max(0,l.a*l.a-along*along)));
  const delta=new T.Quaternion().setFromUnitVectors(l.upper.clone().normalize(),desiredKnee.clone().sub(l.hip).normalize());
  setWorldQuaternion(T,l.thigh,delta.multiply(l.tq));
  const kneeNow=worldPosition(T,l.shin),ankleNow=worldPosition(T,l.foot);
  const lowerNow=ankleNow.sub(kneeNow).normalize(),want=l.target.clone().sub(kneeNow).normalize();
  const dq=new T.Quaternion().setFromUnitVectors(lowerNow,want);
  setWorldQuaternion(T,l.shin,dq.multiply(worldQuaternion(T,l.shin)));
  setWorldQuaternion(T,l.foot,l.fq);
 }
 placement.updateMatrixWorld(true);
 return {maxError,rootSurface,feet:legs.map(l=>({side:l.foot.name,error:worldPosition(T,l.foot).distanceTo(l.target)}))};
}
