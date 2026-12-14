import { FOOT, blockedByCapsule } from './foot-physics.js';

export const STACKHOUSE_PORCH_SUPPORTS = Object.freeze({
  x: Object.freeze([-2.6,2.6]), z:9.2, w:.32, d:.31, bottom:.12, top:2.53,
});

export function stackhousePorchFootFixtures() {
  const {x,z,w,d,bottom,top}=STACKHOUSE_PORCH_SUPPORTS;
  return x.map((cx,i)=>({ minX:cx-w/2, maxX:cx+w/2, minZ:z-d/2, maxZ:z+d/2,
    minY:bottom, maxY:top, tag:i===0?'stackhouse-porch-west-support':'stackhouse-porch-east-support' }));
}

/** Only eligible for a legacy foot checkpoint that intersects an individually
 * authored fixture. Stay on the nearest safe side without changing the save. */
export function resolveLegacyPorchFootPose(player,fixtures,allSolids,ground) {
  if(!player || !fixtures?.length) return null;
  const y=player.y ?? 0;
  const overlapping=fixtures.filter(box=>blockedByCapsule([box],player.x,player.z,y));
  if(!overlapping.length) return null;
  const clearance=FOOT.radius+.015;
  const candidates=overlapping.flatMap(box=>[
    {...player,x:box.minX-clearance},{...player,x:box.maxX+clearance},
    {...player,z:box.minZ-clearance},{...player,z:box.maxZ+clearance},
  ]).sort((a,b)=>Math.hypot(a.x-player.x,a.z-player.z)-Math.hypot(b.x-player.x,b.z-player.z));
  for(const point of candidates){
    const top=ground(point);
    if(!Number.isFinite(top) || Math.abs(top-y)>.30 || blockedByCapsule(allSolids,point.x,point.z,top)) continue;
    return {...point,y:top};
  }
  return null;
}
