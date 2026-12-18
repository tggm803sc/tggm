import * as THREE from 'three';
import { box, material, mergeGroupByMaterial, readableSignMaterial } from './meshes.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';

// A compressed fictional exhibit based on the city's public Fire Museum:
// https://www.cityofrockhill.com/departments/fire/museum-kids-learning-center
// Not a reconstruction of the operational headquarters or a statement of hours.
export const ROCK_HILL_FIRE_MUSEUM = Object.freeze({
  id: 'rock-hill-fire-museum', label: 'Rock Hill Fire Museum',
  x: -101.6, z: 613.2, w: 17, d: 11.6,
  approach: Object.freeze({x:-79.5,z:630.8}),
  walkTurn: Object.freeze({x:-101.6,z:630.8}),
  entry: Object.freeze({x:-101.6,z:619}),
  visitor: Object.freeze({x:-101.6,z:610.8}),
});

const rect=(x,z,w,d)=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});

export function buildRockHillFireMuseum({mobile=false}={}) {
  const site=ROCK_HILL_FIRE_MUSEUM,{id,x,z,w,d}=site;
  const face=site.entry.z;
  const root=new THREE.Group(), batch=new THREE.Group();
  const colliders=[],grounds=[];
  root.name=id;
  const brick=material('#a66851',{map:chesterFinish('brick'),roughness:.94});
  const stone=material('#e0cba5',{map:chesterFinish('limestone'),roughness:.90});
  const paving=material('#cbc2ad',{map:chesterFinish('concrete'),roughness:.94});
  const trim=material('#3a4143',{roughness:.7});
  const window=material('#799aa3',{metalness:.36,roughness:.25});
  const red=material('#b62320',{metalness:.30,roughness:.40});
  const stripe=material('#e6bf67',{roughness:.55});
  const metal=material('#a8adb0',{metalness:.66,roughness:.39});
  const rubber=material('#222527',{roughness:.92});
  const glow=material('#fff1c2',{emissive:'#e1b368',emissiveIntensity:.8});
  function part(name,X,Y,Z,W,H,D,m) {
    const mesh=box(W,H,D,m,[X,Y,Z]);mesh.name=id+'-'+name;
    if(m.map)projectChesterUV(mesh.geometry,2.25);
    batch.add(mesh);return mesh;
  }
  function solid(name,X,Y,Z,W,H,D,m) {
    part(name,X,Y,Z,W,H,D,m);
    colliders.push({...rect(X,Z,W,D),minY:Y-H/2,maxY:Y+H/2,tag:id+'-'+name});
  }
  function floor(name,X,Z,W,D,top,m) {
    part(name,X,top-.04,Z,W,.08,D,m);
    grounds.push({...rect(X,Z,W,D),y:top,top,tag:id+'-'+name});
  }
  function sign(name,label,X,Y,Z,W,H) {
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(W,H),readableSignMaterial(label,{bg:'#462927',fg:'#fff0d0',width:768,height:192}));
    mesh.name=id+'-'+name;mesh.userData.tggSignText=label;mesh.position.set(X,Y,Z);root.add(mesh);
  }

  // A new northward branch off the existing Fountain Park–library walk.
  floor('elizabeth-lane-public-walk',x,625.2,2.65,12.2,.115,paving);
  floor('museum-plaza',x,619.8,15.5,3.0,.117,stone);
  floor('exhibit-floor',x,z,w,d,.14,paving);
  solid('rear',x,2.52,z-d/2,w,4.76,.30,brick);
  for(const s of [-1,1]) {
    solid('side-wall',x+s*(w/2-.14),2.52,z,.28,4.76,d,brick);
    const X=x+s*4.91;
    solid('front-plinth',X,.58,face,7.17,.88,.28,stone);
    solid('display-window',X,2.11,face,7.17,2.20,.19,window);
    solid('front-brickwork',X,4.03,face,7.17,1.65,.34,brick);
    for(const span of [1.35,3.60,5.93,8.32])part('facade-pier',x+s*span,2.55,face+.13,.24,4.82,.34,brick);
    part('sill',X,1.04,face+.18,7.19,.10,.35,stone);
    part('wall-fixture',x+s*1.66,2.87,face+.26,.15,.31,.12,glow);
    part('exhibit-light',x+s*4.22,4.52,z,2.9,.07,.24,glow);
    solid('planter',x+s*6.66,.39,620.68,1.55,.55,.67,brick);
    part('planter-foliage',x+s*6.66,.76,620.68,1.41,.24,.55,material('#496346',{roughness:1}));
  }
  part('lintel',x,3.89,face,2.72,1.89,.4,trim);
  part('cornice',x,4.89,face+.08,w+.35,.20,.59,stone);
  part('roof',x,5.01,z,w+.38,.25,d+.36,trim);
  part('front-awning',x,3.13,face+1,4.4,.16,2.3,trim);
  part('canopy-light',x,3.02,face+.8,2.3,.05,.18,glow);
  sign('public-facade','ROCK HILL\nFIRE MUSEUM',x,4.03,face+.326,4.96,1.08);
  sign('elizabeth-lane-wayfinding','S. ELIZABETH LN\nFIRE MUSEUM',x+2.35,1.15,627.37,1.76,.69);
  solid('wayfinder-post',x+2.35,.52,627.34,.11,1.04,.11,trim);

  function wheel(X,Z) {
    for(const [r,len,m] of [[.43,.24,rubber],[.24,.27,metal],[.091,.31,trim]]) {
      const mesh=new THREE.Mesh(new THREE.CylinderGeometry(r,r,len,mobile?12:20),m);
      mesh.rotation.z=Math.PI/2;mesh.position.set(X,.68,Z);batch.add(mesh);
    }
  }
  function apparatus(name,X,ladder) {
    const Z=z-.45;
    solid(name+'-display-platform',X,.205,Z,2.95,.13,6.5,trim);
    part(name+'-chassis',X,.78,Z,2.11,.35,5.72,trim);
    part(name+'-cab',X,1.48,Z+1.88,1.94,1.48,1.73,red);
    part(name+'-windscreen',X,1.89,Z+2.75,1.66,.55,.035,window);
    part(name+'-windscreen-post',X,1.89,Z+2.78,.074,.58,.04,red);
    part(name+'-grille',X,1.27,Z+2.79,.94,.36,.09,metal);
    part(name+'-bumper',X,.89,Z+2.79,2.1,.14,.22,metal);
    part(name+'-rear-body',X,1.33,Z-1.04,2.03,1.22,3.55,red);
    for(const s of [-1,1]) {
      part(name+'-side-glass',X+s*.978,1.88,Z+1.84,.024,.49,.83,window);
      part(name+'-headlamp',X+s*.69,1.28,Z+2.84,.28,.22,.09,glow);
      part(name+'-stripe',X+s*1.024,1.42,Z-1.05,.016,.12,3.46,stripe);
      wheel(X+s*.96,Z+1.65);wheel(X+s*.96,Z-1.54);
    }
    if(ladder) {
      for(const s of [-1,1])part('display-ladder-rail',X+s*.39,2.11,Z-.38,.08,.12,4.14,metal);
      for(let i=0;i<9;i++)part('display-ladder-rung',X,2.12,Z-2.19+i*.44,.76,.075,.065,metal);
    } else {
      part('display-hose-bed',X,2.04,Z-1.3,1.64,.20,2.52,trim);
      for(let i=0;i<5;i++)part('display-hose',X-.54+i*.27,2.17,Z-1.3,.16,.12,2.33,stripe);
    }
    sign(name+'-label',ladder?'LADDER TRUCK':'PUMPER ENGINE',X,.70,Z+3.04,1.85,.36);
  }
  apparatus('pumper',x-4.63,false);
  apparatus('ladder',x+4.63,true);
  solid('exhibit-board-stand',x,1.06,609.7,2.13,1.84,.28,trim);
  sign('exhibit-board','FIREFIGHTING HISTORY\nENGINE  ·  LADDER',x,1.48,609.86,1.97,.52);
  mergeGroupByMaterial(batch);root.add(batch);
  return {root,grounds,colliders,
    clearings:[rect(x,z,18.1,12.7),rect(x,625.1,7.6,12.3)],
    rooms:[{...rect(x,z,w-.58,d-.44),ceiling:4.71}],
    building:{x,z,w,d,label:site.label},zone:{x,z,r:5.1,label:site.label},
    places:[{id,...site.visitor,radius:1.2,action:'Read the fire museum exhibit board',
      text:'Rock Hill Fire Museum · 214 S. Elizabeth Lane. Pumpers carry water and hose; ladder trucks help crews reach high places.'}]};
}
