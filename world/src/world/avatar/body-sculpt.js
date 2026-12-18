/** The user-selected body controls are visual proportions, not measurements. */
export const BODY_SCULPT_CONTROLS=Object.freeze({
  heightScale:Object.freeze({label:'Height',min:.85,max:1.15,neutral:1,step:.01}),
  wingspanScale:Object.freeze({label:'Wingspan',min:.90,max:1.10,neutral:1,step:.01}),
  muscleDefinition:Object.freeze({label:'Muscle Definition',min:0,max:1,neutral:.5,step:.01}),
  buildScale:Object.freeze({label:'Build',min:.85,max:1.15,neutral:1,step:.01}),
});
const finiteNumber=value=>{
  if(typeof value==='number')return value;
  if(typeof value==='string'&&value.trim())return Number(value);
  return NaN;
};
const between=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));

export function resolveBodySculpt(config={}){
  return Object.fromEntries(Object.entries(BODY_SCULPT_CONTROLS).map(([id,range])=>{
    const n=finiteNumber(config?.[id]);
    return [id,Number.isFinite(n)?between(n,range.min,range.max):range.neutral];
  }));
}

/** Small cabin-only visual limits, while the saved standing avatar is intact.
 * No capsule, car dimensions, angular controls, door, or seat anchor change. */
export function avatarBodyFit(config,{seated=false}={}){
  const body=resolveBodySculpt(config);
  return !seated?body:{
    heightScale:between(body.heightScale,.975,1.025),
    buildScale:between(body.buildScale,.955,1.055),
    wingspanScale:1,
    muscleDefinition:.5+(body.muscleDefinition-.5)*.45,
  };
}

/** In-game free pickup only. Exact neutral defaults maintain old matches.
 * Reach influences a real steal attempt, not a promise to make every shot. */
export function courtBodyBenefits(config,{paid=false}={}){
  if(paid)return {reach:0,recovery:0};
  const b=resolveBodySculpt(config);
  const round=n=>Math.round(n*100000)/100000;
  return {
    reach:round(between((b.wingspanScale-1)*.34+(b.heightScale-1)*.08,-.045,.045)),
    recovery:round(between((b.muscleDefinition-.5)*.045-(b.buildScale-1)*.035,-.025,.025)),
  };
}
