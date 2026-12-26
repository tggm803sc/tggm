/** Camera-only geometry for the two existing physical Chester storefronts.
 * Unlike the vehicle resolver, a 3D lens ray must respect the underside of a
 * horizontal awning and roof; it must not treat these as floor-to-sky walls.
 * No foot collider, door state, building mesh or world position is written.
 */
const supported=new Set(['chester-counter','eastside-hardware']);
const CAP=2.08, PAD=.035;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const finite=p=>p&&['x','y','z'].every(k=>Number.isFinite(p[k]));
export function shopCameraSite(sites=[],player){
 if(!finite(player)||player.y>=2.1)return null;
 return sites.find(s=>supported.has(s.id)&&player.x>=s.minX-2.5&&player.x<=s.maxX+2.5&&
    player.z>=s.minZ-3.9&&player.z<=s.maxZ+1.2)??null;
}
const box=(tag,minX,maxX,minY,maxY,minZ,maxZ)=>({tag,minX,maxX,minY,maxY,minZ,maxZ});
/** Actual authored envelope of unregistered upper render meshes. The sloped
 * diner awning uses its conservative world-space AABB, not a new solid. */
export function shopCameraShell(site){
 if(!site||!supported.has(site.id))return [];
 const {minX,maxX,minZ:front,maxZ:back}=site,mid=(minX+maxX)/2;
 const x=site.door.x,opening=1.85,left=x-opening/2,right=x+opening/2;
 const t=site.id+'-camera-';
 const list=[
  box(t+'roof',minX-.15,maxX+.15,3.07,3.25,front-.16,back+.16),
  box(t+'fascia',minX,maxX,2.38,3.06,front-.09,front+.09),
  box(t+'header',left,right,2.50,2.67,front-.095,front+.095),
  box(t+'left-jamb',left-.10,left-.001,0,2.49,front-.085,front+.085),
  box(t+'right-jamb',right+.001,right+.10,0,2.49,front-.085,front+.085),
 ];
 if(site.id==='chester-counter'){
   list.push(box(t+'awning',minX+.30,maxX-.30,2.39,2.71,front-1.56,front-.04));
   list.push(box(t+'sign',minX+1.10,maxX-1.10,2.51,2.945,front-1.61,front-1.44));
 }else list.push(box(t+'sign',mid-3.65,mid+3.65,2.62,3.20,front-.26,front-.22));
 return list;
}
/** Camera-local solids reuse the original physical walls/fixtures and leaf.
 * The leaf's real oriented rectangle avoids blocking the open diagonal's
 * empty broad-phase corners. */
export function shopCameraSolids(site,solids=[]){
 if(!site)return [];
 return [...shopCameraShell(site),...solids.filter(b=>typeof b.tag==='string'&&
   (b.tag.startsWith(site.id+'-')||b.tag==='door:'+site.doorId))];
}
function entry(a,b,rect,pad=PAD){
 let lo=0,hi=1;
 for(const [key,min,max] of [['x','minX','maxX'],['y','minY','maxY'],['z','minZ','maxZ']]){
  const minimum=(Number.isFinite(rect[min])?rect[min]:0)-pad;
  const maximum=(Number.isFinite(rect[max])?rect[max]:key==='y'?Number(rect.top??8):0)+pad;
  const start=a[key],d=b[key]-start;
  if(Math.abs(d)<1e-7){if(start<minimum||start>maximum)return null;continue;}
  let t1=(minimum-start)/d,t2=(maximum-start)/d;if(t1>t2)[t1,t2]=[t2,t1];
  lo=Math.max(lo,t1);hi=Math.min(hi,t2);if(lo>hi)return null;
 }
 return lo;
}
export function shopLensBlocked(target,lens,solids){
 if(!finite(target)||!finite(lens))return 'invalid';
 let best=Infinity,tag=null;
 for(const b of solids){
  let t;
  if(b.footLeaf){
   const leaf=b.footLeaf,local=p=>({x:(p.x-leaf.x)*leaf.dirX+(p.z-leaf.z)*leaf.dirZ,
     y:p.y,z:-(p.x-leaf.x)*leaf.dirZ+(p.z-leaf.z)*leaf.dirX});
   t=entry(local(target),local(lens),{minX:0,maxX:leaf.width,minY:0,maxY:2.47,minZ:-leaf.pad,maxZ:leaf.pad});
  }else t=entry(target,lens,b);
  if(t!==null&&t<best){best=t;tag=b.tag;}
 }
 return tag;
}
export function constrainShopCamera(site,target,desired){
 if(!site)return {target,desired};
 const focus={...target,y:Math.min(target.y,1.47)};
 const distance=Math.hypot(desired.x-focus.x,desired.z-focus.z);
 const interior=focus.z>=site.minZ&&focus.z<=site.maxZ&&focus.x>=site.minX&&focus.x<=site.maxX;
 const k=Math.min(1,(interior?2.6:3.25)/Math.max(.001,distance));
 return {target:focus,desired:{x:focus.x+(desired.x-focus.x)*k,y:clamp(desired.y,.9,CAP),z:focus.z+(desired.z-focus.z)*k}};
}
/** Verify the actual interpolated lens, not only the ideal boom. Preserve the
 * existing orbit as preference. If that frame crosses opaque geometry, choose
 * a checked short view. There is no player teleport, world hide or fade. */
export function guardShopCamera({site,target,interpolated,solved,heading,solids}){
 if(!site||!finite(target)||!finite(solved)||!finite(interpolated))return null;
 const focus={...target,y:Math.min(target.y,1.47)};
 const obstacles=shopCameraSolids(site,solids);
 const bounded=p=>({x:p.x,y:clamp(p.y,.85,CAP),z:p.z});
 const separation=p=>Math.hypot(p.x-focus.x,p.z-focus.z);
 const safe=p=>separation(p)>=.7&&!shopLensBlocked(focus,p,obstacles);
 const current=bounded(interpolated),preferred=bounded(solved);
 let selected=current,reason=null;
 if(!safe(current)){
  reason=shopLensBlocked(focus,current,obstacles)||'short-boom';
  if(safe(preferred))selected=preferred;
  else{
   const options=[];
   for(const d of [1.65,1.05,.75])for(const offset of [0,.65,-.65,Math.PI/2,-Math.PI/2,2.4,-2.4,Math.PI]){
    const angle=heading+offset;
    options.push({x:focus.x-Math.sin(angle)*d,y:Math.min(CAP,focus.y+.55),z:focus.z-Math.cos(angle)*d});
   }
   selected=options.find(safe)??null;
  }
 }
 if(!selected){
  // Eye is only for a genuinely trapped lens. Keep the player at the same
  // location and never send a camera through a door/wall to satisfy boom.
  const eye={x:focus.x,y:Math.min(CAP,focus.y+.2),z:focus.z};
  return {position:eye,aim:{x:focus.x+Math.sin(heading)*2,y:focus.y+.05,z:focus.z+Math.cos(heading)*2},
    hideBody:true,corrected:true,reason:'eye:'+reason,occlusion:shopLensBlocked(focus,eye,obstacles)};
 }
 return {position:selected,aim:focus,hideBody:false,
   corrected:!!reason||interpolated.y>CAP,reason,occlusion:shopLensBlocked(focus,selected,obstacles)};
}
