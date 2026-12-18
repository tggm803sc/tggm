// I-77 is compressed for play; these are lane conventions and visual cues, not
// a surveyed traffic plan. All coordinates must fit the authored road decks.
export const CORRIDOR_WHITE = '#eee9dc';
export const CORRIDOR_YELLOW = '#e8b85f';
export const SC9_DECK = Object.freeze({ minX: -5, maxX: 5, minZ: -3, maxZ: 83 });
export const SC9_NORTH_APRON = Object.freeze({ minX: -2.6, maxX: 13.8, minZ: 77, maxZ: 117 });
export const SC9_FORK_APRON = Object.freeze({ minX: -.9, maxX: 8.1, minZ: 41, maxZ: 67 });
const APPROACH_INSET=.26;
const p=(x,z)=>({x,z});
const mix=(a,b,t)=>a+(b-a)*t;

export function edgePointAtZ(from,to,width,z,side) {
  const dx=to.x-from.x, dz=to.z-from.z;
  const length=Math.hypot(dx,dz);
  const offset=side*(width / 2 - APPROACH_INSET);
  const shiftX=Math.abs(dz)/length*offset;
  const shiftZ=-dx*Math.sign(dz)/length*offset;
  return p(from.x + dx/dz*(z-from.z-shiftZ) + shiftX,z);
}

// Clip an oriented paint rectangle to the outside of a carriageway. Include
// the width's projected X extent so the visible corners cannot enter a lane.
export function clipCorridorPaintOutsideX(mark, outsideX) {
  const dx = Math.sin(mark.rotation);
  const dz = Math.cos(mark.rotation);
  const limit = outsideX + Math.abs(dz) * mark.w / 2;
  if (Math.abs(dx) < 1e-9) return mark.x >= limit ? mark : null;

  const half = mark.d / 2;
  const crossing = (limit - mark.x) / dx;
  const from = dx > 0 ? Math.max(-half, crossing) : -half;
  const to = dx > 0 ? half : Math.min(half, crossing);
  if (to - from <= 1e-9) return null;
  if (from === -half && to === half) return mark;
  const center = (from + to) / 2;
  return { ...mark, x: mark.x + dx * center, z: mark.z + dz * center, d: to - from };
}

export function planI77Markings({north,south,lanesNorth,lanesSouth,length,exitRamp}) {
  const plan=[];
  const add=(kind,from,to,color,width=.17)=>plan.push({kind,from,to,color,width});
  const line=(kind,x,a,b,color,width)=>add(kind,p(x,a),p(x,b),color,width);
  const breaks=(kind,from,to,color,dash,gap,width)=> {
    const length=Math.hypot(to.x-from.x,to.z-from.z);
    const at=f=>p(mix(from.x,to.x,f),mix(from.z,to.z,f));
    for(let d=0; d+dash<=length+.00001; d+=dash+gap) add(kind,at(d/length),at((d+dash)/length),color,width);
  };
  const broken=(kind,x,a,b,color,dash=3,gap=8)=>breaks(kind,p(x,a),p(x,b),color,dash,gap,.16);
  const xWest=SC9_DECK.minX+APPROACH_INSET, xEast=SC9_DECK.maxX-APPROACH_INSET;
  const mergeWest=SC9_NORTH_APRON.minX+APPROACH_INSET;
  const northOutside=north.minX+APPROACH_INSET, northInside=north.maxX-APPROACH_INSET;
  const southInside=south.minX+APPROACH_INSET, southOutside=south.maxX-APPROACH_INSET;
  const sharedTaperZ=116;

  line('sc9-west-edge',xWest,4,78,CORRIDOR_WHITE);
  line('sc9-east-edge',xEast,4,51,CORRIDOR_WHITE);
  broken('sc9-two-way-centre',0,6,58,CORRIDOR_YELLOW,3,7);
  add('north-apron-outside-edge',p(xWest,78),p(mergeWest,SC9_DECK.maxZ),CORRIDOR_WHITE);
  line('north-apron-outside-edge',mergeWest,SC9_DECK.maxZ,sharedTaperZ,CORRIDOR_WHITE);
  const taperStart=p(mergeWest,93), taperEnd=p(northOutside,sharedTaperZ);
  add('north-taper-line',taperStart,taperEnd,CORRIDOR_WHITE);
  // Neutral wedge inside the apron shoulder, not a cross-stripe in a lane.
  for(let z=99; z<=111; z+=4) {
    const endZ=z+1.5;
    const taperX=mix(taperStart.x,taperEnd.x,(endZ-taperStart.z)/(taperEnd.z-taperStart.z));
    add('north-gore-chevron',p(mergeWest+.18,z),p(taperX-.22,endZ),CORRIDOR_WHITE,.13);
  }

  // The old off-ramp and the return ramp share pavement. Stripe only the
  // *outside* edge of their shared exit and stop before it crosses the through
  // lanes. An independent pair of diagonal outlines put an X on the ramp.
  const outer=(z)=>edgePointAtZ(exitRamp.diverge,exitRamp.join,exitRamp.width,z,1);
  const startExit=outer(64);
  add('exit-shared-fork-edge',p(xEast,51),startExit,CORRIDOR_WHITE);
  const edgeStopZ=102;
  add('exit-shared-ramp-edge',startExit,outer(edgeStopZ),CORRIDOR_WHITE);
  breaks('exit-shared-ramp-taper',outer(edgeStopZ),outer(109),CORRIDOR_WHITE,.7,1.2,.15);

  const outerWithOpenings=(kind,x,a,b,gaps) => {
    let z=a;
    for(const [start,end] of gaps){
      line(kind,x,z,start,CORRIDOR_WHITE);
      broken(kind+'-opening',x,start,end,CORRIDOR_WHITE,1,2.6);
      z=end;
    }
    line(kind,x,z,b,CORRIDOR_WHITE);
  };
  outerWithOpenings('i77-north-edge-white',northOutside,sharedTaperZ,length-2,[[217,266],[408,510],[691,760]]);
  outerWithOpenings('i77-south-edge-white',southOutside,82,length-2,[[217,270],[425,464]]);
  line('i77-north-edge-yellow',northInside,125,842,CORRIDOR_YELLOW);
  line('i77-north-edge-yellow',northInside,878,length-2,CORRIDOR_YELLOW);
  line('i77-south-edge-yellow',southInside,153,842,CORRIDOR_YELLOW);
  line('i77-south-edge-yellow',southInside,878,length-2,CORRIDOR_YELLOW);
  broken('i77-south-exit-dotted',southInside,108,152,CORRIDOR_WHITE,1,2.6);
  // Striping runs midway between the actual traffic lane centers.
  for(const [key,lanes,starts] of [
    ['north',lanesNorth,[96,112]],
    ['south',lanesSouth,[145,134]],
  ]) {
    for(let i=1;i<lanes.length;i++) broken('i77-'+key+'-lane-dash',(lanes[i-1]+lanes[i])/2,starts[i-1],length-1,CORRIDOR_WHITE);
  }
  return plan;
}
