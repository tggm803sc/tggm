/** Pure read-only candidate geometry. No gameplay writes. */
export const CHURCH_EAST_POINTS=Object.freeze([{"x":-154.9,"z":-54},{"x":-154.9,"z":-55.2},{"x":-152.25,"z":-57},{"x":-134.25,"z":-72.5},{"x":-115.25,"z":-86.75},{"x":-101,"z":-98},{"x":-96.75,"z":-103.5},{"x":-95.25,"z":-108.25},{"x":-95.5,"z":-120},{"x":-100.291,"z":-137.549}].map(Object.freeze));
const dist=(p,a,b)=>{const dx=b.x-a.x,dz=b.z-a.z,d=dx*dx+dz*dz,t=d?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/d)):0;return Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t)};
export function churchEastSamples(points,spacing=.15){
 const result=[];for(let i=1;i<points.length;i++){
 const a=points[i-1],b=points[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz),n=Math.ceil(len/spacing);
 for(let j=0;j<=n;j++)for(const u of [-.749,-.375,0,.375,.749])result.push({x:a.x+dx*j/n-dz*u/len,z:a.z+dz*j/n+dx*u/len});
 // Sample full round joins, excluding initial end-cap.
 if(i<points.length-1)for(let j=0;j<24;j++){const t=j*Math.PI/12;result.push({x:b.x+.749*Math.cos(t),z:b.z+.749*Math.sin(t)});}
 }
 return result;
}
export function churchEastRoadMargin(points,roads){
 const segments=roads.flatMap(r=>{const p=[r.from,...(r.via||[]),r.to];return p.slice(1).map((b,i)=>({a:p[i],b,width:r.width})).filter(s=>s.a&&s.b&&Number.isFinite(s.width))});
 let margin=Infinity;
 for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.02);
 for(let j=0;j<=n;j++){const p={x:a.x+(b.x-a.x)*j/n,z:a.z+(b.z-a.z)*j/n};for(const s of segments)margin=Math.min(margin,dist(p,s.a,s.b)-s.width/2);}}
 return margin-.01; // Lipschitz guard between <=2cm samples.
}
