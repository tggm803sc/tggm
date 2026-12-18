import { box, material } from './meshes.js';

// The Royal Box already has a solid, brass-topped table. Author a real chair
// on the main-floor side of the table, with a clear route from the VIP opening.
const SEAT = Object.freeze({
  id:'crown-royal-box-dining-chair',label:'Royal Box dining chair',kind:'sit',context:'dining',
  x:-14.1,y:.46,z:2.4,heading:-Math.PI/2,approachX:-13.30,approachZ:2.4,
  colliderTag:'crown-royal-box-dining-chair',
});
const ORDER = Object.freeze({x:-13.2,z:2.4,radius:.24});
const SERVING = Object.freeze({x:-15.02,y:.805,z:2.4});
export const CROWN_ROYAL_BOX_DINING = Object.freeze({
  venueId:'the-crown',offerIds:Object.freeze(['crown-royal-box-supper']),
  seat:SEAT,order:ORDER,serving:SERVING,tableTag:'vip-table',
});

export function buildCrownDiningSpot(root,colliders){
  const frame=material('#382525',{roughness:.7});
  const velvet=material('#621b32',{roughness:.92});
  const chair=box(.48,.08,.46,velvet,[SEAT.x,SEAT.y-.04,SEAT.z]);
  chair.name=SEAT.id;
  root.add(chair);
  root.add(box(.07,.43,.45,velvet,[SEAT.x+.21,.72,SEAT.z]));
  for (const x of [-.18,.18]) for (const z of [-.17,.17]) {
    root.add(box(.05,.39,.05,frame,[SEAT.x+x,.195,SEAT.z+z]));
  }
  colliders.push({minX:SEAT.x-.24,maxX:SEAT.x+.24,minZ:SEAT.z-.23,maxZ:SEAT.z+.23,tag:SEAT.colliderTag});
  return CROWN_ROYAL_BOX_DINING;
}
