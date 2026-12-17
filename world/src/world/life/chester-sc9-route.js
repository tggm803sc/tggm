/** 2025 TIGER/Line Chester County roads (US Census Bureau, public domain):
 * Lancaster Street / Lancaster Highway from [-81.204710,34.704770] to
 * its I-77 Exit 65 crossing [-81.035317,34.745433]. The shape is simplified
 * and rotated to fit the game axes. Real distance is 16,942 m; play uses 1:14.
 * https://www2.census.gov/geo/tiger/TIGER2025/ROADS/tl_2025_45023_roads.zip
 */
const trace = [
  [0,0],[37.56,-5.99],[58.17,-11.90],[124.44,-15.59],[252.40,17.97],
  [452.75,41.35],[549.28,59.65],[708.43,62.93],[838.05,97.95],
  [998.75,118.33],[1007.69,117.15],[1017.30,112.35],[1058.70,68.95],[1152.24,0],
];
export const SC9_REAL_METRES=16942;
export const SC9_PLAY_SCALE=14;
export const SC9_ENTRY_X=194;
export const SC9_Z=12;
export const SC9_EXIT_X=SC9_ENTRY_X+1152.24+28;
export const SC9_WIDTH=10.4;

export const CHESTER_SC9_POINTS=Object.freeze([
  ...trace.map(([x,z])=>Object.freeze({x:SC9_ENTRY_X+x,z:SC9_Z+z})),
  Object.freeze({x:SC9_EXIT_X+23,z:SC9_Z}),
]);

/** Offset an entire polyline consistently so roads, verges and QA lane paths
 * use the same join normals instead of gaps at their bends. */
export function sc9LanePoints(offset=0){
  return CHESTER_SC9_POINTS.map((p,i,points)=>{
    const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
    const dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz);
    // Initial and terminal cross sections are perpendicular to the local roads.
    const nx=i===0?0:-dz/l,nz=i===0?1:dx/l;
    return {x:p.x+nx*offset,z:p.z+nz*offset};
  });
}
export function sc9PointAt(x){
  const points=CHESTER_SC9_POINTS;
  const next=points.findIndex(p=>p.x>=x);
  const idx=next<0?points.length-2:Math.max(0,next-1);
  const a=points[idx],b=points[idx+1],t=Math.max(0,Math.min(1,(x-a.x)/(b.x-a.x)));
  return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,heading:Math.atan2(b.x-a.x,b.z-a.z)};
}
