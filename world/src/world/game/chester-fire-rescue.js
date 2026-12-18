import { CylinderGeometry, Group, Mesh, PlaneGeometry } from 'three';
import { box, material, mergeGroupByMaterial, readableSignMaterial } from './meshes.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';

const rect = (x, z, w, d) => ({ minX: x-w/2, maxX: x+w/2, minZ: z-d/2, maxZ: z+d/2 });
export const CHESTER_FIRE_RESCUE = Object.freeze({
  id: 'chester-fire-rescue-station-one',
  label: 'Chester Fire & Rescue · Station One',
  x: -207, z: -94,
  approach: Object.freeze({ x: -191, z: -87.9 }),
  visitor: Object.freeze({ x: -203.5, z: -87.9 }),
  road: Object.freeze({ from: { x:-190.3,z:-94.6 }, to: { x:-199.7,z:-94.6 }, width:6.4,
    label: 'Station One apparatus apron' }),
});

export function buildChesterFireRescue() {
  const s = CHESTER_FIRE_RESCUE, x = s.x, z = s.z;
  const root = new Group(), batch = new Group(), colliders = [], grounds = [];
  root.name = s.id;
  const brick = material('#8c5142', { map: chesterFinish('brick'), roughness: .90 });
  const paving = material('#ada596', { roughness: .90 });
  const asphalt = material('#474950', { roughness: .95 });
  const rail = material('#52606d', { roughness: .60, metalness: .33 });
  const glass = material('#558193', { roughness: .25, metalness: .27 });
  const black = material('#23262b', { roughness: .94 });
  const red = material('#b92d32', { roughness: .46, metalness: .24 });
  const cream = material('#ffe5b6', { roughness: .73 });
  const white = material('#f4ebdf', { roughness: .68 });
  const warm = material('#ffe1a6', { emissive:'#ffd580', emissiveIntensity:.65 });
  const tag = label => 'chester-fire-rescue-' + label;
  function piece(label, X,Y,Z,W,H,D,m) {
    const obj=box(W,H,D,m,[X,Y,Z]); obj.name=tag(label);
    if(m.map) projectChesterUV(obj.geometry,2.1);
    batch.add(obj);
  }
  function solid(label,X,Y,Z,W,H,D,m) {
    piece(label,X,Y,Z,W,H,D,m);
    colliders.push({...rect(X,Z,W,D),minY:Y-H/2,maxY:Y+H/2,tag:tag(label)});
  }
  function floor(label,X,Z,W,D,y,m) {
    piece(label,X,y-.023,Z,W,.046,D,m);
    grounds.push({...rect(X,Z,W,D),top:y,y,tag:tag(label)});
  }
  function sign(label,text,X,Y,Z,W,H,inward=false) {
    const obj=new Mesh(new PlaneGeometry(W,H),readableSignMaterial(text,{bg:'#54262b',fg:'#fff2d4'}));
    obj.name=tag(label); obj.position.set(X,Y,Z);obj.rotation.y=inward? -Math.PI/2 : Math.PI/2;
    root.add(obj);
  }
  floor('apron',-195.5,-94.8,10.8,11,.079,asphalt);
  floor('visitor-walk',-195.5,-87.9,12.3,2.4,.098,paving);
  floor('visitor-vestibule',x,-87.9,12,3.5,.136,paving);
  floor('apparatus-floor',x,-96.1,12,12.4,.11,paving);
  for(const Z of [-99.2,-95.3,-91.4])piece('apron-divider',-196,.087,Z,8.4,.01,.10,cream);
  const facade=x+6, sideW=12;
  solid('back',x-6,2.34,z,.28,4.48,16.4,brick);
  for(const Z of [z-8.2,z+8.2])solid('side',x,2.34,Z,sideW,4.48,.28,brick);
  solid('public-divider',x,2.29,-90.1,sideW,4.40,.22,brick);
  for(const Z of [-102.1,-97.5,-92.9,-85.9])solid('facade-pier',facade,2.2,Z,.33,4.1,.60,brick);
  piece('header',facade,4.13,z,.8,.9,16.5,brick);
  piece('roof',x,4.78,z,12.85,.38,17.0,rail);
  piece('cornice',facade+.27,4.84,z,.57,.30,17.03,cream);
  for(const Z of [-99.8,-95.2]){
    piece('raised-bay-door',facade-1.55,3.89,Z,3.2,.13,3.95,rail);
    for(const side of [-1,1])piece('bay-track',facade-2.25,3.9,Z+side*1.95,4.4,.10,.07,black);
    piece('bay-light',facade-3.6,4.20,Z,3.05,.07,.20,warm);
  }
  piece('visitor-canopy',facade+.67,2.82,-87.9,1.8,.16,3.0,rail);
  piece('visitor-light',facade+.66,2.70,-87.9,1.2,.09,.24,warm);
  solid('visitor-bench',x-3.8,.43,-87.85,.75,.56,2.2,rail);
  sign('front-sign','CHESTER FIRE & RESCUE',facade+.73,4.3,z,9,.80);
  sign('visitor-sign','STATION ONE',facade+1.61,2.72,-87.9,2.35,.34);
  sign('visitor-board','COLUMBIA ST · STATION ONE',x-5.82,2.25,-87.9,2.52,.47);
  function truck(name,Z,ladder) {
    const X= x+1.0;
    solid(name+'-body',X,1.53,Z,7.25,1.58,2.55,red);
    piece(name+'-cab',X+1.9,2.45,Z,2.71,.69,2.49,red);
    piece(name+'-windscreen',X+3.28,2.47,Z,.067,.57,2.05,glass);
    piece(name+'-grille',X+3.65,1.26,Z,.11,.55,1.42,rail);
    for(const side of [-1,1]) {
      piece(name+'-headlight',X+3.68,1.45,Z+side*.91,.09,.26,.37,cream);
      piece(name+'-reflective-stripe',X,1.25,Z+side*1.29,6.7,.13,.035,white);
      for(const axle of [-2.12,1.9]) {
        const wheel=new Mesh(new CylinderGeometry(.43,.43,.26,12),black);
        wheel.rotation.x=Math.PI/2;wheel.position.set(X+axle,.53,Z+side*1.25);batch.add(wheel);
        const hub=new Mesh(new CylinderGeometry(.20,.20,.035,10),rail);
        hub.rotation.x=Math.PI/2;hub.position.set(X+axle,.53,Z+side*1.39);batch.add(hub);
      }
    }
    piece(name+'-lightbar',X+1.9,2.89,Z,.24,.18,1.77,cream);
    if(ladder){
      for(const side of [-1,1])piece(name+'-ladder-rail',X-1.45,2.75,Z+side*.55,4.1,.10,.08,rail);
      for(let i=0;i<8;i++)piece(name+'-rung',X-3.3+i*.50,2.75,Z,.085,.06,1.1,rail);
    }else{
      piece(name+'-pump-panel',X-.6,1.94,Z+1.292,1.65,.60,.045,rail);
      for(let i=0;i<3;i++)piece(name+'-valve',X-1.02+i*.41,1.91,Z+1.325,.13,.14,.055,cream);
    }
  }
  truck('engine',-99.8,false);
  truck('ladder',-95.2,true);
  mergeGroupByMaterial(batch);root.add(batch);
  return { root, colliders, grounds, roads:[s.road], buildings:[{x,z,w:12,d:16.4,label:s.label}],
    clearings:[rect(-200.5,-94.8,25.5,17.7)], rooms:[{ ...rect(x,-87.9,12,3.5),ceiling:4.45 }],
    places:[{id:s.id,...s.visitor,radius:1.5,action:'Read the Station One visitor board',
      text:'Station One · Columbia Street. View the engine and ladder truck from the public apron. The apparatus bays are reserved for crew.'}] };
}
