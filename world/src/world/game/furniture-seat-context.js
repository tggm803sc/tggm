/** A seated affordance is a nearby, real fixture or family member, not a menu
 * that invents meals, story progress or simulation effects. The caller owns
 * domain permissions, interaction commit and appointment/mission policy. */
import { catalogFurniture, footprint, FAMILY_BUILD_UNIT } from '../life/furniture-room.js';
import {isPrivateToiletSeat} from './family-bathroom-routines.js';
import { standOwnsFurnitureUse } from './furniture-loveseat-fit.js';
import { furniturePathClear } from './furniture-seating.js';

const LEGACY_USE=Object.freeze({
 'tgg-compact-fridge':'drink','tgg-build-fridge':'drink',
 'tgg-build-turntable':'listen','tgg-build-speakers':'listen','studio-monitor-stand':'listen',
});
const GEAR=new Set(['mix','listen','record','play','use']);
const isPoint=p=>[p?.x,p?.z].every(Number.isFinite);

function catalogFixture(item,unit){
 const c=catalogFurniture(item?.catalogId);
 if(!c||!isPoint(item))return null;
 const id=item.id;
 const use=c.use??LEGACY_USE[c.id];
 const form=c.form??c.shape??c.id;
 const role=use==='drink'?'drink':GEAR.has(use)?'gear':
  /island|counter/.test(form)?'counter':/desk/.test(form)?'desk':
  /dining-table|banquet|bistro-table|umbrella-table|picnic-bench/.test(form)?'dining':
  /coffee|side-table|hex-side/.test(form)||c.shape==='catalog-table'?'read-surface':null;
 return role?{id,role,x:item.x,z:item.z,label:c.label,tag:'bought:'+id,bounds:footprint(item),
   ...(role==='drink'||role==='gear'?{use:{unit,itemId:id,catalogId:c.id,kind:use}}:{})}:null;
}

const close=(n,min,max)=>Math.max(min,Math.min(max,n));
function targetPoint(seat,fixture){
 const b=fixture.bounds;
 return b?{x:close(seat.x,b.minX,b.maxX),z:close(seat.z,b.minZ,b.maxZ)}:{x:fixture.x,z:fixture.z};
}
const priority={eat:0,drink:1,notebook:2,gear:3,talk:4};
const enabled=(options,key)=>options?.[key]===true;

/** Return one nearest affordance per action. Use the rendered seat centre for
 * reach, while never updating the player's saved standing/collision position.
 * The authored array carries existing positions/tags (e.g. the family table).
 * Permissions all default false: local game state must opt each action in. */
export function seatedFurnitureActions({seat,room,colliders=[],people=[],authored=[],permissions={}}={}){
 if(!isPoint(seat)||standOwnsFurnitureUse(seat)||isPrivateToiletSeat(seat)||seat.kind==='sleep'||!Number.isFinite(seat.y)||!Number.isFinite(seat.heading))return [];
 const unit=room?.unit;
 const fixtures=[...(room?.items||[]).map(item=>catalogFixture(item,unit)).filter(Boolean),...authored];
 const results=new Map();
 const add=(action,gap)=>{
  const before=results.get(action.kind);
  if(!before||gap<before.gap)results.set(action.kind,{action,gap});
 };
 const feetY=Number.isFinite(seat.approachY)?seat.approachY:Math.max(0,seat.y-.52);
 const reach=(fixture,limit,{side=false}={})=>{
  if(!isPoint(fixture))return null;
  const at=targetPoint(seat,fixture);
  const dx=at.x-seat.x,dz=at.z-seat.z,gap=Math.hypot(dx,dz);
  if(gap>limit||(!side&&(dx*Math.sin(seat.heading)+dz*Math.cos(seat.heading))<-.21))return null;
  const others=colliders.filter(box=>!(seat.colliderTag&&box.tag===seat.colliderTag)&&!(fixture.tag&&box.tag===fixture.tag));
  return furniturePathClear(seat,at,others,{feetY:feetY+.37,radius:.12,height:.64})?gap:null;
 };
 for(const fixture of fixtures){
  if(!fixture?.id||(fixture.id===seat.itemId&&fixture.role!=='dining'))continue;
  const {role}=fixture;
  const gap=reach(fixture,role==='drink'?1.50:1.19,{side:role==='drink'});
  if(gap===null)continue;
  if(enabled(permissions,'familyMeal')&&unit===FAMILY_BUILD_UNIT&&['dining','counter'].includes(role))
   add({kind:'eat',label:'Eat something',fixtureId:fixture.id},gap);
  if(enabled(permissions,'drink')&&role==='drink'&&fixture.use?.kind==='drink')
   add({kind:'drink',label:'Get a cold drink',fixtureId:fixture.id,use:fixture.use},gap);
  if(enabled(permissions,'notebook')&&['dining','counter','desk','read-surface'].includes(role))
   add({kind:'notebook',label:'Read your notebook',fixtureId:fixture.id},gap);
  if(enabled(permissions,'gear')&&role==='gear')
   add({kind:'gear',label:fixture.use?.kind==='listen'?'Listen to the mix':('Use '+(fixture.label||'studio gear').toLowerCase()),
    fixtureId:fixture.id,...(fixture.use?{use:fixture.use}:{})},gap);
 }
 if(seat.context==='dining-set'&&enabled(permissions,'familyMeal')&&unit===FAMILY_BUILD_UNIT)
  add({kind:'eat',label:'Eat something',fixtureId:seat.itemId},0);
 if(enabled(permissions,'talk'))for(const person of people){
  if(!person?.id||typeof person.name!=='string'||!person.name.trim()||person.visible===false)continue;
  const gap=reach(person,1.95,{side:true});
  if(gap!==null)add({kind:'talk',label:'Talk to '+person.name,npcId:person.id},gap);
 }
 return [...results.values()].sort((a,b)=>priority[a.action.kind]-priority[b.action.kind]).map(row=>row.action);
}
