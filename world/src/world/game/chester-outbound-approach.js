/** Common roadside coordinates across the Chester → SC‑9 handoff. Local +Z
 * points to I‑77. Rotate the same authored verge from +Z into Chester +X. */
import * as THREE from 'three';
import { box } from './meshes.js';
import { batchStaticScene } from './static-batch.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';
import { TOWN_EXIT } from '../life/neighborhood.js';
import { SC9_DECK, SC9_NORTH_APRON } from './corridor-markings.js';

export const SC9_ENTRY_STATION=9;
export const CHESTER_OUTBOUND_ORIGIN=TOWN_EXIT.triggerX-SC9_ENTRY_STATION;
const NEAR_END=TOWN_EXIT.to.x-CHESTER_OUTBOUND_ORIGIN;
const TOWN_END=TOWN_EXIT.from.x-CHESTER_OUTBOUND_ORIGIN;
// Sidewalks are outside the travel lanes but inside the existing guardrails.
// End the east sidewalk before Exit 78's swept return path. The west one
// continues to the beginning of the real ramp, then ends with a curb cut.
export const OUTBOUND_WALKS=Object.freeze([
  Object.freeze({side:-1,x:-6.43,width:2.38,from:-3,to:74}),
  Object.freeze({side:1,x:6.43,width:2.38,from:-3,to:38.5}),
]);

const material=(color,kind=null,roughness=.87,metalness=.01)=>new THREE.MeshStandardMaterial({
  color,map:kind?chesterFinish(kind):null,roughness,metalness,
});
const concrete=material('#c0bdb2','concrete');
const mortar=material('#a99e83','brick');
const siding=material('#e6dbbf','clapboard');
const cap=material('#59605e','shingles');
const sash=material('#c0baa9');
const glass=material('#4b6571',null,.26,.26);
const pole=material('#505650',null,.42,.38);
const amber=new THREE.MeshStandardMaterial({color:'#fff0ce',emissive:'#ffbd6d',emissiveIntensity:.95,roughness:.64});
const white=new THREE.MeshBasicMaterial({color:'#ddd5bf',toneMapped:false});
const yellow=new THREE.MeshBasicMaterial({color:'#dfb856',toneMapped:false});
const grass=material('#68815a','grass');

const LOTS=Object.freeze([
  {id:'cedar-cottage',x:17,z:26,w:9.8,d:12,h:3.2},
  {id:'brick-workshop',x:-18.5,z:42,w:11,d:15,h:3.9},
  {id:'pine-bungalow',x:20,z:49,w:10,d:12,h:3.4},
  {id:'junction-farmhouse',x:-19.8,z:63,w:10.2,d:12.8,h:4.1},
]);

export function buildChesterOutboundApproach({town=false,roadMat}={}){
  const root=new THREE.Group();root.name=town?'chester-outbound-verge':'sc9-chester-approach';
  if(town){
    root.rotation.y=Math.PI/2;
    root.position.set(CHESTER_OUTBOUND_ORIGIN,0,TOWN_EXIT.from.z);
  }
  const grounds=[],colliders=[];
  const position=(x,z)=>town?{x:CHESTER_OUTBOUND_ORIGIN+z,z:TOWN_EXIT.from.z-x}:{x,z};
  function span(x,w,minZ,maxZ,top,tag,ground=grounds){
    const p=position(x,(minZ+maxZ)*.5), dw=town?maxZ-minZ:w,dd=town?w:maxZ-minZ;
    ground.push({minX:p.x-dw*.5,maxX:p.x+dw*.5,minZ:p.z-dd*.5,maxZ:p.z+dd*.5,top,y:top,tag});
  }
  function part(name,w,h,d,x,y,z,mat,tiling){
    const m=box(w,h,d,mat,[x,y,z]);if(name)m.name=name;
    if(tiling)projectChesterUV(m.geometry,tiling,tiling);
    m.receiveShadow=true;root.add(m);return m;
  }
  function strip(name,x,w,start,end,top,mat,tiling=null){
    return part(name,w,.06,end-start,x,top-.03,(start+end)*.5,mat,tiling);
  }
  for(const walk of OUTBOUND_WALKS){
    const start=town?TOWN_END-.025:walk.from;
    strip('chester-ramp-sidewalk-'+walk.side,walk.x,walk.width,start,walk.to,.103,concrete,2.25);
    span(walk.x,walk.width,start,walk.to,.103,'outbound-sidewalk');
    // Flat, faint joint lines provide panel scale without adding a lip.
    const J=[];
    for(let z=Math.ceil(start/2.85)*2.85;z<walk.to-.3;z+=2.85){
      J.push([walk.x,z]);
    }
    for(const [x,z] of J)part(null,walk.width-.045,.002,.024,x,.105,z,mortar);
    part(null,walk.width,.032,.65,walk.x,.074,walk.to+.3,concrete,2.25);
  }
  for(const [z,side] of [[19,-1],[28,1],[43,-1],[63,-1]]){
    const x=side*7.82;
    part(null,.20,6.15,.20,x,3.075,z,pole);
    part(null,1.47,.108,.14,x-side*.63,6.07,z,pole);
    part(null,.50,.112,.28,x-side*1.23,5.99,z,amber);
    part(null,.44,.16,.44,x,.08,z,concrete);
  }
  for(const row of LOTS){
    const {id,x,z,w,d,h}=row;
    const side=Math.sign(x),face=x-side*w*.5;
    const body=id==='brick-workshop'?mortar:siding;
    part('sc9-frontage-'+id,w,h,d,x,h*.5,z,body,2.3);
    // Two sloped shingle panels and wide trim, no rooftop box silhouette.
    const run=w*.5+.32, rise=id==='brick-workshop'?1.18:1.58;
    for(const n of [-1,1]){
      const panel=part(null,Math.hypot(run,rise),.11,d+.62,x+n*run*.5,h+rise*.5,z,cap,1.5);
      panel.rotation.z=-n*Math.atan2(rise,run);
      part(null,.17,.18,d+.59,x+n*run,h+.007,z,sash);
    }
    for(const dz of [-d*.27,d*.26]){
      part(null,.074,1.23,1.70,face-side*.055,1.66,z+dz,sash);
      part(null,.037,1.05,1.49,face-side*.099,1.66,z+dz,glass);
      part(null,.055,1.13,.045,face-side*.115,1.66,z+dz,sash);
    }
    part(null,.115,2.05,1.11,face-side*.04,1.06,z,glass);
    const doorRun=Math.abs(face)-7.42;
    if(doorRun>0)part(null,doorRun,.043,1.32,face-side*doorRun*.5,.023,z,concrete,2.2);
    span(x,w,z-d*.5,z+d*.5,0,'outbound-building',colliders);
  }
  if(town && roadMat){
    // What the driver sees beyond Chester’s fixed transfer gate is the same
    // SC‑9 deck and joining apron shape, not a road ending in grass.
    strip('chester-sc9-visible-continuation',0,SC9_DECK.maxX-SC9_DECK.minX,NEAR_END-.04,SC9_DECK.maxZ,.06,roadMat);
    strip('chester-sc9-visible-north-apron',(SC9_NORTH_APRON.minX+SC9_NORTH_APRON.maxX)*.5,
      SC9_NORTH_APRON.maxX-SC9_NORTH_APRON.minX,SC9_NORTH_APRON.minZ,SC9_NORTH_APRON.maxZ,.07,roadMat);
    span(0,10,NEAR_END-.04,SC9_DECK.maxZ,.06,'sc9-visible-approach');
    span((SC9_NORTH_APRON.minX+SC9_NORTH_APRON.maxX)*.5,SC9_NORTH_APRON.maxX-SC9_NORTH_APRON.minX,
      SC9_NORTH_APRON.minZ,SC9_NORTH_APRON.maxZ,.07,'sc9-visible-ramp');
    const extent=127;
    part('chester-sc9-far-verge',104,.028,48,0,-.051,extent-24,grass,5.6);
    for(const o of [-.14,.14])strip('sc9-extension-centre-'+o,o,.105,NEAR_END-.03,76.2,.079,yellow);
    strip('sc9-extension-west-edge',-4.74,.12,NEAR_END-.2,76,.079,white);
    strip('sc9-extension-east-edge',4.74,.12,NEAR_END-.2,76,.079,white);
    strip('sc9-outbound-ramp-edge',SC9_NORTH_APRON.minX+.15,.135,83,SC9_NORTH_APRON.maxZ,.088,white);
  }
  // Bake before rotation so these batches don't get the town transform twice.
  const translation=root.position.clone(), yaw=root.rotation.y;
  root.position.set(0,0,0);root.rotation.y=0;
  batchStaticScene(root,{protectMaterials:roadMat?[roadMat]:[]});
  root.position.copy(translation);root.rotation.y=yaw;
  return {root,grounds,colliders:colliders.map(c=>({...c,minY:0,maxY:4.3}))};
}
