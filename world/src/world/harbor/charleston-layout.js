/**
 * Original TGG Charleston Harbor vertical-slice design. Meter-space local
 * blockout, NOT geodata, live world registration, or an unlock.
 */
export const HARBOR = Object.freeze({
  id: 'charleston-harbor-review',
  status: 'planned',
  bounds: Object.freeze({ minX:-76,maxX:76,minZ:-43,maxZ:67 }),
  shoreZ:14,
  road: Object.freeze({ x:0,z:-27,width:136,depth:8 }),
  promenade: Object.freeze({x:0,z:7,width:132,depth:10}),
  pier: Object.freeze({x:30,z:32,width:12,depth:40}),
  parking: Object.freeze({x:-31,z:-16,width:30,depth:9,bayWidth:3.0,bayDepth:5.5}),
  spawn: Object.freeze({x:-64,z:-27,heading:Math.PI/2}),
  contact: Object.freeze({x:30,z:43}),
  footRoute: Object.freeze([{x:-31,z:-11},{x:-31,z:7},{x:24,z:7},{x:30,z:14},{x:30,z:43}].map(Object.freeze)),
  blocked: Object.freeze([
    {id:'market-brick',x:-44,z:-5,width:21,depth:9},
    {id:'market-stucco',x:-16,z:-5,width:20,depth:9},
    {id:'warehouse',x:48,z:-7,width:24,depth:13},
    {id:'pavilion',x:30,z:49,width:9,depth:6},
  ].map(Object.freeze)),
  atlasPolicy: 'Preserve existing landmark IDs, coordinates, route locks; no registry integration.',
});
export const contains=(r,x,z,margin=0)=>Math.abs(x-r.x)<=r.width/2-margin&&Math.abs(z-r.z)<=r.depth/2-margin;
export function harborSurface(x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z)||x<HARBOR.bounds.minX||x>HARBOR.bounds.maxX||z<HARBOR.bounds.minZ||z>HARBOR.bounds.maxZ)return 'outside';
  if(contains(HARBOR.pier,x,z))return 'pier';
  if(z>=HARBOR.shoreZ)return 'water';
  if(contains(HARBOR.road,x,z))return 'road';
  if(contains(HARBOR.parking,x,z))return 'parking';
  if(contains(HARBOR.promenade,x,z))return 'promenade';
  return 'land';
}
export function footRouteClear(route=HARBOR.footRoute,radius=.45){
  if(!Array.isArray(route)||route.length<2||!Number.isFinite(radius)||radius<=0)return false;
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i]; if(![a?.x,a?.z,b?.x,b?.z].every(Number.isFinite))return false;
    const distance=Math.hypot(b.x-a.x,b.z-a.z);
    const samples=Math.max(1,Math.ceil(distance/.25));
    for(let j=0;j<=samples;j++){
      const t=j/samples,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;
      if(['water','outside'].includes(harborSurface(x,z)))return false;
      if(z>=HARBOR.shoreZ && !contains(HARBOR.pier,x,z,radius))return false;
      if(HARBOR.blocked.some(r=>contains(r,x,z,-radius)))return false;
    }
  }
  return true;
}
