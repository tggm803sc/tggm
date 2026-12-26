/** Two localized Chester auto-foot-camera corrections. Existing authored
 * roof, porch post and scoreboard volumes only; no movement colliders, modes,
 * world geometry or save writes. Do not use the generic top-only vehicle ray
 * for raised visual geometry. */
const finite=p=>p&&['x','y','z'].every(k=>Number.isFinite(p[k]));
const d=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
export function segment3d(a,b,box,pad=.035){
 if(!finite(a)||!finite(b)||!box)return null;
 let lo=0,hi=1;
 for(const [k,min,max] of [['x','minX','maxX'],['y','minY','maxY'],['z','minZ','maxZ']]){
  const lower=(Number.isFinite(box[min])?box[min]:k==='y'?0:NaN)-pad;
  const upper=(Number.isFinite(box[max])?box[max]:k==='y'?(Number.isFinite(box.top)?box.top:8):NaN)+pad;
  if(!Number.isFinite(lower)||!Number.isFinite(upper))return null;
  const s=a[k],delta=b[k]-s;
  if(Math.abs(delta)<1e-8){if(s<lower||s>upper)return null;continue;}
  let t1=(lower-s)/delta,t2=(upper-s)/delta;if(t1>t2)[t1,t2]=[t2,t1];
  lo=Math.max(lo,t1);hi=Math.min(hi,t2);if(lo>hi)return null;
 }
 return lo;
}
const blocked=(a,b,boxes)=>boxes.some(box=>segment3d(a,b,box)!==null);
const box=(tag,minX,maxX,minY,maxY,minZ,maxZ)=>({tag,minX,maxX,minY,maxY,minZ,maxZ});
/** Local porch columns modeled from exact family-frontage.js plinth/cap/shaft
 * envelopes. This camera-only metadata never enters movement colliders.
 * The roof uses the existing family-home.js camera blocker, translated once.
 */
export function porchVisualBoxes(offset=0){
 const shift=z=>z+offset;
 return [box('porch-roof',-9.6,9.6,2.32,2.48,shift(8),shift(10.4)),
  ...[-2.6,2.6].map(x=>box('porch-column',x-.165,x+.165,.12,2.53,shift(9.03),shift(9.371)))];
}
export const localPorch=(player,homeOffset)=>Math.abs(player.x)>2.2&&Math.abs(player.x)<=3.2&&player.z-homeOffset>=8&&player.z-homeOffset<=9.4&&player.y<.35;
const baseAim=p=>({x:p.x,y:p.y+1.25,z:p.z});
export function porchLensSafe({player,lens,physical=[],roofAndPosts=[]}){
 if(!finite(player)||!finite(lens)||d(player,lens)<1.02)return false;
 const focus=baseAim(player),aim={...focus,y:Math.max(.8,focus.y-.24)},head={...focus,y:focus.y+.35},solids=[...physical,...roofAndPosts];
 return !blocked(focus,lens,solids)&&!blocked(aim,lens,solids)&&!blocked(head,lens,solids);
}
/** Only when generic auto rig falsely returned eye at outer apron.
 * Central foyer/bedroom, explicit first-person, and genuine eye fallback unchanged.
 * Try the existing shoulder/quarter geometry under actual roof, keep a safe
 * candidate only when all 3D body-to-lens segments clear nearby visible solids.
 */
export function porchOuterCorrection({player,homeOffset,heading,autoRig,explicitFirstPerson=false,physical=[],roofAndPosts=porchVisualBoxes(homeOffset)}={}){
 if(explicitFirstPerson||!finite(player)||!localPorch(player,homeOffset)||autoRig?.fallback!=='eye'||autoRig?.fraction!==0)return null;
 const focus=baseAim(player),aim={...focus,y:Math.max(.8,focus.y-.24)};
 if(!Number.isFinite(heading))return null;
 const candidates=[];
 // Prefer existing rear shoulder direction; then normal quarter side views.
 for(const [dist,offset] of [[1.35,0],[2.05,Math.PI/2],[2.05,-Math.PI/2],[1.05,0],[1.48,Math.PI/2],[1.48,-Math.PI/2]]){
  const a=heading+offset;
  const lens={x:focus.x-Math.sin(a)*dist,y:Math.min(2.10,focus.y+.55),z:focus.z-Math.cos(a)*dist};
  candidates.push({lens,dist,offset});
 }
 const safe=candidates.find(({lens})=>porchLensSafe({player,lens,physical,roofAndPosts}));
 return safe?{position:safe.lens,aim,hideBody:false,mode:safe.offset===0?'shoulder':'quarter',fov:safe.offset===0?67:70,reason:'outer-porch-false-eye'}:null;
}
/** Authored scoreboard frame box from court plan and actual mounted board:
 * center (54, .08+2.68, 30+12/2+.75), size 4.13,1.45,.22.
 * Normalize the existing street offset exactly once.
 */
export function chesterScoreboardBox(streetOffset=0){
 return box('chester-court-scoreboard-camera',54-4.13/2,54+4.13/2,.08+2.68-1.45/2,.08+2.68+1.45/2,36.75-.22/2+streetOffset,36.75+.22/2+streetOffset);
}
/** Final eased-lens guard, not generic solver. Test real 3D segment
 * against scoreboard; above/below/clear-side rays stay untouched. Shorten along
 * preferred chase line before opaque surface, if still outside player capsule
 * and physical solids. Do not override existing genuine eye/explicit POV.
 */
export function courtScoreboardCorrection({player,streetOffset=0,aim,lens,explicitFirstPerson=false,autoRig={},physical=[],board=chesterScoreboardBox(streetOffset)}={}){
 if(explicitFirstPerson||autoRig.fallback==='eye'||!finite(player)||!finite(lens)||!finite(aim))return null;
 const z=player.z-streetOffset;
 if(player.x<43||player.x>65||z<24||z>38||player.y>.35)return null;
 const hit=segment3d(aim,lens,board);
 if(hit===null)return null;
 const solids=[...physical,board];
 // 6 cm fraction breathing room mirrors existing trailing boom but only for
 // real opaque board intersection. Further candidates only shorten same ray.
 for(const t of [hit-.06,hit-.12,hit-.20]){
  if(t<=0)continue;const candidate=lerp(aim,lens,t);
  if(d(candidate,player)<1.9||blocked(aim,candidate,solids))continue;
  return {position:candidate,aim,hideBody:false,mode:'existing-chase-shortened',reason:'scoreboard-opaque-3d'};
 }
 // If this line has no safe candidate, leave incumbent behavior intact; never force a new mode.
 return null;
}
