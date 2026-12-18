// Local meter-space tile residency planner. No network or rendering side effects.
export function planGeoTiles({x,z,tileSize=256,radius=2,maxTiles=25,resident=[]}){
 if(![x,z,tileSize].every(Number.isFinite)||tileSize<=0||!Number.isInteger(radius)||radius<0||radius>32||!Number.isInteger(maxTiles)||maxTiles<1||maxTiles>4225)throw new RangeError('Invalid streaming budget');
 const cx=Math.floor(x/tileSize),cz=Math.floor(z/tileSize),candidates=[];
 for(let dz=-radius;dz<=radius;dz++)for(let dx=-radius;dx<=radius;dx++)candidates.push({id:(cx+dx)+':'+(cz+dz),x:cx+dx,z:cz+dz,distance:dx*dx+dz*dz,lod:Math.max(Math.abs(dx),Math.abs(dz))});
 candidates.sort((a,b)=>a.distance-b.distance||a.x-b.x||a.z-b.z);
 const desired=candidates.slice(0,maxTiles),wanted=new Set(desired.map(t=>t.id)),existing=new Set(resident);
 return {center:cx+':'+cz,desired,load:desired.filter(t=>!existing.has(t.id)),unload:[...existing].filter(id=>!wanted.has(id)),retain:desired.filter(t=>existing.has(t.id))};
}
export const GEO_QUALITY=Object.freeze({mobile:Object.freeze({tileSize:256,radius:1,maxTiles:9}),desktop:Object.freeze({tileSize:256,radius:2,maxTiles:25})});
