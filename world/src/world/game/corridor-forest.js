/** Shared scene-free layout for the Carolina Piedmont roadside forest.
 * Every crown and hill is tested with its full horizontal envelope. */
export const FOREST_CELL = 128;
const INKS = ['#29462d','#3b5337','#53673c','#273f33','#4d603a','#3a5a43'];
function rng(seed) {
  let n = seed >>> 0;
  return () => (n = (Math.imul(n,1664525)+1013904223) >>> 0) / 4294967296;
}
export function forestClear(x,z,rx,rz,clearances=[],extra=()=>false) {
  if (clearances.some(b => x+rx+3 >= b.minX && x-rx-3 <= b.maxX &&
      z+rz+3 >= b.minZ && z-rz-3 <= b.maxZ)) return false;
  // Also honor the caller's site-specific exclusion predicate at the center
  // and around the entire object, not only at its trunk/crest.
  return ![[-1,-1],[-1,0],[-1,1],[0,-1],[0,0],[0,1],[1,-1],[1,0],[1,1]]
    .some(([i,j]) => extra(x+i*rx,z+j*rz));
}
export function layeredForestSpots(index,{density=30,axis='z',start=0,end=960,center=()=>0,clearances=[],exclude}={}) {
  const random=rng(71817+index*3001);
  const slots=Math.max(1,Math.floor(density/3));
  const trees=[], hills=[];
  const orient=(along,across) => axis==='x'
    ? {x:along,z:center(along)+across} : {x:across,z:along};
  for (const side of [-1,1]) {
    for (let row=0;row<3;row++) {
      for(let slot=0;slot<slots;slot++) {
        const along = index*FOREST_CELL+(slot+.13+random()*.7)*FOREST_CELL/slots;
        const first = axis==='x' ? 39 : along<77 ? (side<0?44:54) : (side<0?77:99);
        const edge=first+row*38+(slot%4===0?6:0);
        const spot=orient(along,side*(edge+random()*21));
        const height=7+random()*9+row*.65;
        const hardwood=random() < (row===0?.45:.28);
        const angle=random()*Math.PI*2;
        const color=INKS[Math.floor(random()*INKS.length)];
        const silhouette=row!==1 || slot%2===0;
        if(along>=start && along<=end && forestClear(spot.x,spot.z,height*.33,height*.33,clearances,exclude)) {
          trees.push({...spot,height,hardwood,angle,color,silhouette});
        }
      }
    }
    const along=index*FOREST_CELL+FOREST_CELL*.5;
    const spot=orient(along,side*(axis==='x'?116:172));
    const xScale=axis==='x'?57:34,zScale=axis==='x'?34:57;
    if(along>=start && along<=end && forestClear(spot.x,spot.z,xScale,zScale,clearances,exclude)) {
      hills.push({...spot,xScale,zScale,rise:4+random()*3.5,color:side<0?'#4f6842':'#566f45'});
    }
  }
  return {trees,hills};
}
// Broad crests melt down to grade at the edges; no collision/deck is altered.
export function hillBump(dx,dz) {
  return Math.max(0,1-dx*dx-dz*dz)**2;
}

/** Seven-sided irregular whorl profile; flattened needle sprays rather than
 * identical Christmas cones. Base levels are deliberately staggered. */
export function pineWhorlVertices(sides = 7) {
  const tiers=[[-.5,.35],[-.34,.98],[-.10,.75],[.15,.49],[.33,.33],[.5,.035]];
  const vertices=[],indices=[];
  tiers.forEach(([y,r],tier)=>{
    for(let ring=0;ring<sides;ring++){
      const phase=ring/sides*Math.PI*2+(tier%2?.16:0);
      const irregular=1+.10*Math.sin(ring*2.39+tier*.74);
      vertices.push(Math.cos(phase)*r*irregular,y+.038*Math.sin(ring*2.7+tier),Math.sin(phase)*r*irregular);
      if(tier){
        const a=(tier-1)*sides+ring,b=(tier-1)*sides+(ring+1)%sides;
        indices.push(a,a+sides,b,b,a+sides,b+sides);
      }
    }
  });
  // Dark underside is visible from the road looking up into the trees.
  const base=vertices.length/3;
  vertices.push(0,-.48,0);
  for(let ring=0;ring<sides;ring++) indices.push(base,ring,(ring+1)%sides);
  return {vertices,indices};
}
