const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));

export function hydraulicHeight(time){
  if(!Number.isFinite(time)||time<0||time>1.3)return 0;
  const phase=time/1.3;
  return .18*Math.pow(Math.sin(phase*Math.PI),1.2)*(0.68+.32*Math.abs(Math.sin(time*11)));
}

export function applyHydraulicLift(mesh,age){
  const body=mesh?.userData?.motionRig?.body;
  if(!body)return 0;
  const baseline=mesh.userData.motionState?.read?.()?.heave??0;
  const lift=hydraulicHeight(age);
  body.position.y=clamp(baseline,-.12,.15)+lift;
  return lift;
}

/** Crowd appeal is a parked show at a real cypher spot, once per game day. */
export function awardLowriderAppeal(save,{day,spot}={}){
  if(!save?.profile||!Number.isFinite(day)||!spot)return null;
  const prior=save.world?.motorsAppeal?.day;
  if(Number.isFinite(prior)&&prior>=day)return null;
  return {...save,profile:{...save.profile,reputation:(Number(save.profile.reputation)||0)+4},
    world:{...save.world,motorsAppeal:{day,spot}}};
}
