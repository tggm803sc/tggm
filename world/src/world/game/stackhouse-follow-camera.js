// Stackhouse walking-camera math. These are camera-only copies of the world
// obstacles; nothing in this module can alter the player, doors or physics.
const PAD = [0.12, 0.08, 0.12];
const axes = ['x','y','z'];
const range = (box, i) => i===0 ? [box.minX,box.maxX] :
  i===2 ? [box.minZ,box.maxZ] :
    [Number.isFinite(box.minY) ? box.minY : 0,
      Number.isFinite(box.maxY) ? box.maxY : Number.isFinite(box.top) ? box.top : Infinity];
const lerp = (a,b,t) => ({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);

/** Sweep the lens against actual height intervals, including raised roofs. */
export function traceStackhouseLens(from,to,boxes=[]) {
  let t=1;
  for (const box of boxes) {
    if (!box || ![box.minX,box.maxX,box.minZ,box.maxZ].every(Number.isFinite)) continue;
    let lo=0,hi=t;
    for (let i=0;i<3;i++) {
      const k=axes[i], [min,max]=range(box,i), lower=min-PAD[i], upper=max+PAD[i];
      const start=from[k], d=to[k]-start;
      if (Math.abs(d)<1e-8) {
        if (start<lower || start>upper) {lo=1;hi=0;break;}
        continue;
      }
      const a=(lower-start)/d,b=(upper-start)/d;
      lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
      if (lo>hi) break;
    }
    if (lo<=hi && lo<t) t=lo;
  }
  const length=Math.hypot(to.x-from.x,to.y-from.y,to.z-from.z);
  const fraction=t===1?1:Math.max(0,t-0.045/Math.max(length,0.045));
  return {position:lerp(from,to,fraction), fraction, collided:t<1};
}

/** Prefer a clear, modest offset in place of a sudden close shoulder view. */
export function resolveStackhouseFollow({anchor,desired,heading,colliders,lead={x:0,z:0},side=0,ceiling=null}) {
  const minReadable=0.9;
  const height=Number.isFinite(ceiling) ? Math.min(desired.y,ceiling-0.3) : desired.y;
  const boom=Math.min(2.65,Math.hypot(desired.x-anchor.x,desired.z-anchor.z));
  const direct=traceStackhouseLens(anchor,{x:desired.x,y:height,z:desired.z},colliders);
  let best={...direct,side:0,boom:distance(anchor,direct.position),score:distance(anchor,direct.position)};
  if(best.boom<1.6 || (side && best.boom<1.9)) {
    for(const angle of [0.58,1.04,1.48,1.93,2.48]) for(const sign of [side||1,-(side||1)]) {
      const yaw=heading+angle*sign;
      const ray=traceStackhouseLens(anchor,{
        x:anchor.x-Math.sin(yaw)*boom,
        y:Math.min(height,anchor.y+0.97),
        z:anchor.z-Math.cos(yaw)*boom,
      },colliders);
      const reach=distance(anchor,ray.position);
      const score=reach-angle*.23+(sign===side?.21:0);
      if(reach>=minReadable && score>best.score) best={...ray,boom:reach,side:sign,score};
    }
  }
  const eye=best.boom<minReadable;
  const leadSize=Math.hypot(lead.x,lead.z);
  const aimWanted={x:anchor.x+lead.x,y:anchor.y-(best.boom<1.6?.18:.1),z:anchor.z+lead.z};
  // A closed door must not capture the look target on its other side.
  const freeAim=traceStackhouseLens(anchor,aimWanted,colliders).position;
  const safeEye=traceStackhouseLens(anchor,{x:anchor.x,y:Math.min(height,anchor.y+.28),z:anchor.z},colliders).position;
  return {
    position:eye?safeEye:best.position,
    aim:eye ? {x:anchor.x+Math.sin(heading)*3+lead.x,y:safeEye.y-.14,z:anchor.z+Math.cos(heading)*3+lead.z} : freeAim,
    side:best.side,
    hideBody:eye,
    fov:eye?68:best.boom<1.6?68:best.side?65:null,
    collision:{
      collided:direct.collided, fraction:Number(direct.fraction.toFixed(3)),
      fallback:eye?'eye':best.side?'compact':best.boom<1.6?'shoulder':null,
      boom:Number(best.boom.toFixed(2)), lead:Number(leadSize.toFixed(2)),
    },
  };
}

/** Check the interpolated render position, not just the selected end point.
 * If a lerp crosses the corner of a wall, retract to its near side, or use the
 * already safe destination when interpolation would trap the lens at the head. */
export function clampStackhouseEasing(anchor,interpolated,destination,colliders) {
  const candidate=traceStackhouseLens(anchor,interpolated,colliders);
  if(candidate.collided && distance(anchor,candidate.position)<.8) {
    const finish=traceStackhouseLens(anchor,destination,colliders);
    if(distance(anchor,finish.position)>distance(anchor,candidate.position)+.28) return finish.position;
  }
  return candidate.position;
}
