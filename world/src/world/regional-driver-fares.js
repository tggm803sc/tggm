/** Chester pilot: local metres, never a Meridian dispatch stop. */
const stop=(id,name,x,walkZ=17.15)=>Object.freeze({id,name,sceneId:'scene-neighborhood',x,z:15.05,
  heading:-Math.PI/2,walk:Object.freeze({x,z:walkZ})});
export const CHESTER_DRIVER_FARE=Object.freeze({
  id:'chester-park-to-counter',sceneId:'scene-neighborhood',metres:76.5,
  from:stop('chester-park-driver-curb','Chester Park curb',60),
  to:stop('chester-counter-driver-curb','The Chester Counter curb',-16.5,16.94),
});
export function regionalDriverStop(id){
  const {from,to}=CHESTER_DRIVER_FARE;
  return id===from.id?from:id===to.id?to:null;
}
export function regionalDriverRoute(fromId,toId){
  const route=CHESTER_DRIVER_FARE;
  return route.from.id===fromId&&route.to.id===toId?route:null;
}
export function regionalFareReady(vehicle,stop){
  return !!vehicle&&!!stop&&Math.abs(vehicle.speed)<=.35&&
    Math.abs(vehicle.x-stop.x)<=1.1&&Math.abs(vehicle.z-stop.z)<=.42&&
    Math.cos(vehicle.heading-stop.heading)>=Math.cos(.23);
}
// The generic player exit can step 2 m from the center. At the diner that
// lands against the storefront sill. A rider walks from just outside the
// actual side of this body, then makes the final short step to the curb.
export function regionalRiderStepOffset(collision,meshScale=1,footRadius=.42){
  return ((collision.halfWidth??collision.radius)+footRadius+.12)/Math.max(.01,Math.abs(meshScale));
}

/** Per-frame grounded approach; no legacy 1.15 m snap radius on the local fare. */
export function moveRegionalRider(state,to,delta){
  const dx=to.x-state.x,dz=to.z-state.z,span=Math.hypot(dx,dz);
  const t=span>.001?Math.min(1,Math.max(0,delta)*1.45/span):1;
  const goal=span>.001?Math.atan2(dx,dz):state.heading;
  const angle=Math.atan2(Math.sin(goal-state.heading),Math.cos(goal-state.heading));
  return {...state,x:state.x+dx*t,z:state.z+dz*t,
    heading:state.heading+angle*Math.min(1,8*delta),moving:t<1};
}

export function blendRegionalRider(from,to,t){
  const x=Math.max(0,Math.min(1,t));
  const w=x*x*(3-2*x), angle=Math.atan2(Math.sin(to.heading-from.heading),Math.cos(to.heading-from.heading));
  return {x:from.x+(to.x-from.x)*w,y:from.y+(to.y-from.y)*w,z:from.z+(to.z-from.z)*w,
    heading:from.heading+angle*w};
}
