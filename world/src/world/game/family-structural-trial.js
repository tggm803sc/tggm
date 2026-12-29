/** Bounded, scene-only construction trial on the existing approved front-lawn
 * furnishing pocket. The authored house/yard/studio and save remain untouched.
 * The portable 1m lot is only used inside this deliberately local envelope. */
import { compileLot, emptyLot } from '../builder/lot-construction.js';
import { createLotPreview } from '../builder/lot-preview.js';
import { FOOT, blockedByCapsule, moveCapsule, buildSurfaceIndex, groundAt } from './foot-physics.js';

export const TRIAL_ORIGIN = Object.freeze({ x:4,z:16 });
export const DEFAULT_TRIAL = Object.freeze({ width:3,depth:3,wall:'paint-ivory',floor:'wood-oak',door:'north',window:true });
const fail=reason=>({ok:false,reason});
const overlap=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;
const rectangle=(minX,maxX,minZ,maxZ)=>({minX,maxX,minZ,maxZ});
// These broad corridors are deliberately outside the trial envelope. They
// preserve the existing house, backyard, front-door approach and east garage.
const PROTECTED=Object.freeze([
 rectangle(-9.4,14.9,-12.5,7.5), rectangle(-3.5,3.5,7.5,30),
 rectangle(-9, -2.8,7.4,13.0), rectangle(9,14.9,5.6,30),
]);
const FLOOR_LIFT=.008; // prevents coplanar lawn/preview flicker; below foot snap depth

export function compileFamilyConstructionTrial(config, {offsetZ=0,colliders=[],grounds=[],player}={}) {
 if(!config||typeof config!=='object'||Object.keys(config).sort().join(',')!=='depth,door,floor,wall,width,window'||
    !Number.isInteger(config.width)||config.width<2||config.width>3||
    !Number.isInteger(config.depth)||config.depth<2||config.depth>4||
    !['north','south'].includes(config.door)||typeof config.window!=='boolean'||
    !Number.isFinite(offsetZ)) return fail('Choose a 2–3 m wide and 2–4 m deep room inside the front-lawn trial.');
 const {width:w,depth:d,wall,floor,door,window}=config;
 const lot=emptyLot(w,d);
 for(let x=0;x<w;x++)for(let z=0;z<d;z++)lot.floors.push({x,z,finish:floor});
 for(let x=0;x<w;x++)for(const z of [0,d])
   lot.walls.push({id:'h-'+z+'-'+x,a:{x,z},b:{x:x+1,z},finish:wall});
 for(let z=0;z<d;z++)for(const x of [0,w])
   lot.walls.push({id:'v-'+x+'-'+z,a:{x,z},b:{x,z:z+1},finish:wall});
 const doorX=Math.floor((w-1)/2);
 const near=door==='north'?0:d,far=near===0?d:0;
 lot.openings.push({id:'door',wallId:'h-'+near+'-'+doorX,kind:'door'});
 if(window)lot.openings.push({id:'window',wallId:'h-'+far+'-'+doorX,kind:'window'});
 const compiled=compileLot(lot);if(!compiled.ok)return compiled;
 const x=TRIAL_ORIGIN.x,z=TRIAL_ORIGIN.z+offsetZ,world={x,z};
 const bounds=rectangle(x,x+w,z,z+d);
 // Half-metre buffer includes the actual wall thickness and full capsule
 // diameter margin at every external side; existing property never moves.
 const clearance=rectangle(bounds.minX-.5,bounds.maxX+.5,bounds.minZ-.5,bounds.maxZ+.5);
 if(PROTECTED.some(b=>overlap(clearance,{...b,minZ:b.minZ+offsetZ,maxZ:b.maxZ+offsetZ})))return fail('Protected house or access corridor.');
 if(colliders.some(b=>b.solid!==false&&(b.maxY??Infinity)>0&&(b.minY??-Infinity)<2.8&&overlap(clearance,b)))
   return fail('Existing furniture, wall, vehicle or object overlaps the construction trial.');
 const translate=b=>({...b,minX:b.minX+x,maxX:b.maxX+x,minZ:b.minZ+z,maxZ:b.maxZ+z,
  minY:b.minY+FLOOR_LIFT,maxY:b.maxY+FLOOR_LIFT,tag:'family-construction-trial:'+b.tag});
 const solids=compiled.colliders.map(translate);
 if(player&&blockedByCapsule(solids,player.x,player.z,player.y||0))return fail('Your character is in the wall footprint; step away first.');
 const surfaces=compiled.floors.map(b=>({...translate({...b,tag:'floor'}),top:FLOOR_LIFT,y:FLOOR_LIFT}));
 const baseGround=buildSurfaceIndex(grounds);
 // Sample every tile and both approaches, not just the centre. This is a
 // reversible addition only on the existing flat, ground-supported lawn.
 const groundSamples=[];
 for(let gx=0;gx<=w;gx+=.5)for(let gz=0;gz<=d;gz+=.5)groundSamples.push([x+gx,z+gz]);
 const entryX=x+doorX+.5,edgeZ=z+near,dir=near===0?1:-1;
 const start={x:entryX,z:edgeZ-dir*1.2,y:0};
 groundSamples.push([start.x,start.z],[entryX,edgeZ]);
 if(groundSamples.some(([gx,gz])=>{
   const hit=groundAt(baseGround,gx,gz,{feetY:0});
   return hit?.surface?.tag!=='front-lawn'||Math.abs(hit.top)>.012;
 }))return fail('Trial no longer sits on the existing flat front lawn.');
 const all=[...colliders,...solids];
 if(blockedByCapsule(all,start.x,start.z,0))return fail('Door approach is blocked.');
 const travel=1.2+d/2;
 const into=moveCapsule(start,0,dir*travel,all);
 if(into.blocked||Math.abs(into.z-(edgeZ+dir*d/2))>.01)return fail('The actual walking capsule cannot enter this room.');
 const out=moveCapsule({...into,y:0},0,-dir*travel,all);
 if(out.blocked||Math.abs(out.z-start.z)>.01)return fail('The actual walking capsule cannot exit this room.');
 if(window&&!blockedByCapsule(all,entryX,z+far,0))return fail('Window must remain solid.');
 return {ok:true,lot:compiled.lot,origin:world,bounds,colliders:solids,grounds:surfaces,
   route:{entry:start,inside:{x:into.x,z:into.z},exit:{x:out.x,z:out.z},substeps:into.steps+out.steps},
   area:w*d,doorWidth:.9,footWidth:2*FOOT.radius};
}

export function createFamilyConstructionTrial({root,getContext}={}) {
 let current=null;
 const clear=()=>{current?.preview.dispose();current=null;};
 return {
  stage(config){
   if(!root?.isObject3D)return fail('Construction preview scene unavailable.');
   const checked=compileFamilyConstructionTrial(config,getContext());
   if(!checked.ok)return checked;
   const preview=createLotPreview(checked.lot);
   if(!preview.ok)return preview;
   preview.group.name='family-construction-trial';
   preview.group.position.set(checked.origin.x,FLOOR_LIFT,checked.origin.z);
   // Atomic: no preview mutation before full validation and mesh compilation.
   clear();root.add(preview.group);
   current={config:{...config},preview,checked};
   return checked;
  },
  revalidate(){
   if(!current)return fail('Stage a construction trial first.');
   return compileFamilyConstructionTrial(current.config,getContext());
  },
  get staged(){return current?.checked||null;},
  get visible(){return Boolean(current?.preview.group.parent);},
  dispose:clear,
 };
}
