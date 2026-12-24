// tgg.bridge.v1: row-major matrices, column vectors; canonical Three meters.
export const TICK_HZ = 60;
export function threePosToUnrealCm({x,y,z}) { return {x:-z*100,y:x*100,z:y*100}; }
export function unrealCmPosToThree({x,y,z}) { return {x:y/100,y:z/100,z:-x/100}; }
export function threeMat3ToUnrealMat3(r) {
  return [[r[2][2],-r[2][0],-r[2][1]],[-r[0][2],r[0][0],r[0][1]],[-r[1][2],r[1][0],r[1][1]]];
}
export function unrealMat3ToThreeMat3(r) {
  return [[r[1][1],r[1][2],-r[1][0]],[r[2][1],r[2][2],-r[2][0]],[-r[0][1],-r[0][2],r[0][0]]];
}
// Unsigned 32-bit state; zero is rejected rather than silently reseeded.
export function nextRandomUint32(seedUint32) {
  if (!Number.isInteger(seedUint32)||seedUint32<=0||seedUint32>0xffffffff) throw new RangeError('nonzero uint32 seed required');
  let s=seedUint32>>>0; s^=s<<13; s^=s>>>17; s^=s<<5; return s>>>0;
}
// Numeric uint32 IDs; reject ambiguous duplicate keys.
export function sortCommands(commands) {
  const keys=['tickIndex','actorId','actionCode'];
  for(const c of commands) for(const k of keys) if(!Number.isInteger(c[k])||c[k]<0||c[k]>0xffffffff) throw new RangeError(k);
  const cmp=(a,b)=>a.tickIndex-b.tickIndex||a.actorId-b.actorId||a.actionCode-b.actionCode;
  const out=[...commands].sort(cmp);
  for(let i=1;i<out.length;i++) if(cmp(out[i-1],out[i])===0) throw new Error('duplicate command key');
  return out;
}
