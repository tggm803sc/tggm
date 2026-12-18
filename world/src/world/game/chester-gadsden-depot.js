import * as THREE from 'three';
import { readableSignMaterial } from './meshes.js';

// SHPO survey site 093 0259, ca. 1855, Gadsden Street beside the railroad.
// Original game architecture, drawn from the long shed and visible rafters
// documented in figs. 7–8; not a surveyed footprint or a photograph copy.
// https://nationalregister.sc.gov/SurveyReports/HC12001.pdf#page=37
export const GADSDEN_DEPOT=Object.freeze({
  id:'chester-gadsden-depot',label:'Southern Railway Freight Depot',
  x:-225,z:43.8,
  footprint:Object.freeze({minX:-235.5,maxX:-214.5,minZ:40,maxZ:47.6}),
  approach:Object.freeze({x:-175,z:43.4,y:.096}),
  entry:Object.freeze({x:-213.6,z:43.4,y:.096,heading:-Math.PI/2,radius:1.35}),
  overlook:Object.freeze({x:-225,z:37.2,y:.096,heading:Math.PI,radius:1.18}),
  exhibit:Object.freeze({x:-230.9,z:44.1,y:.096,heading:-Math.PI/2,radius:1.55}),
  historicalNote:'The survey dates this freight depot to about 1855. The original roof core retains hand-hewn rafters. This game interpretation shares the Walnut rail line rather than simulating a second railroad.',
});
const D=GADSDEN_DEPOT;
const g=new THREE.BoxGeometry(1,1,1);
const mat=(color,options={})=>new THREE.MeshStandardMaterial({color,roughness:.9,...options});
const OBJECT_BLOCKER='gadsden-depot-';
function board(parent,id,copy,position,orientation,width,height,theme='#292c2b'){
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,height),readableSignMaterial(copy,{
    width:768,height:196,bg:theme,fg:'#f7e9c3',
  }));
  mesh.name=id;mesh.position.set(...position);mesh.rotation.y=orientation;parent.add(mesh);return mesh;
}

/** Physical walk-in hall and track-view deck, all in Chester's existing world.
 * Hosts add clearings to the vegetation system and append walk grounds/walls
 * to local gameplay without relocating the Walnut rail/crossing geometry. */
export function buildGadsdenFreightDepot({mobile=false}={}){
  const root=new THREE.Group();root.name=D.id;root.userData.historicalSource='HC12001 pp.37,74 · 093 0259';
  const colliders=[],grounds=[];
  const rows=new Map(),parts={siding:mat('#696056'),trim:mat('#d1c0a0'),
    rafter:mat('#5d4537'), roof:mat('#645956',{metalness:.35,roughness:.77}),
    seams:mat('#82726b',{metalness:.42}),post:mat('#57554a'),
    brick:mat('#82746a'),mortar:mat('#a59682'), boards:mat('#8a6b4c'),
    joint:mat('#66513d'),gravel:mat('#a7a18c'),glass:mat('#6d8e91',{metalness:.2,roughness:.43}),
    metal:mat('#3e4545',{metalness:.36}),light:mat('#ffe3a1',{emissive:'#ffc36a',emissiveIntensity:1.12}),
    barrel:mat('#736550'),crate:mat('#967454'),print:mat('#333730')};
  const b=(material,x,y,z,w,h,d,rx=0,ry=0,rz=0)=>{
    if(!rows.has(material))rows.set(material,[]);
    rows.get(material).push({x,y,z,w,h,d,rx,ry,rz});
  };
  const solid=(tag,material,x,y,z,w,h,d)=>{
    b(material,x,y,z,w,h,d);
    colliders.push({tag:OBJECT_BLOCKER+tag,minX:x-w/2,maxX:x+w/2,minY:y-h/2,maxY:y+h/2,minZ:z-d/2,maxZ:z+d/2});
  };
  const walk=(tag,material,x,z,w,d,top=.096)=>{
    b(material,x,top-.034,z,w,.068,d);
    grounds.push({tag:OBJECT_BLOCKER+tag,minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,y:top,top});
  };
  walk('internal-timber-floor','boards',D.x,D.z,21.0,7.6);
  walk('east-yard-path','gravel',-194.55,43.4,39.1,2.65);
  walk('track-viewing-platform','boards',-225,38.1,21.65,3.85);
  // A short eastern apron joins the hall route and platform without entering
  // the adjacent Walnut track's footprint. No loading door is a fake portal.
  walk('deck-return-path','gravel',-213.7,40.8,2.25,5.30);
  b('brick',D.x,.005,D.z,21.10,.105,7.69);
  for(let z=40.18;z<47.51;z+=mobile?.52:.34)b('joint',D.x,.0965,z,20.85,.006,.022);
  for(let z=36.45;z<39.94;z+=mobile?.46:.28)b('joint',D.x,.0965,z,21.55,.005,.019);
  // Wall panels are generated only where genuinely solid. East entry and
  // rail-loading bay remain open with headroom underneath their lintels.
  function wallX(id,a,c,z){
    solid(id,'siding',(a+c)/2,1.435,z,c-a,2.68,.185);
    b('trim',(a+c)/2,.228,z,c-a,.17,.24);
    for(let y=.46;y<2.67;y+=mobile?.37:.235)b('joint',(a+c)/2,y,z,c-a,.022,.205);
  }
  function wallZ(id,a,c,x){
    solid(id,'siding',x,1.435,(a+c)/2,.185,2.68,c-a);
    b('trim',x,.228,(a+c)/2,.24,.17,c-a);
    for(let y=.46;y<2.67;y+=mobile?.37:.235)b('joint',x,y,(a+c)/2,.205,.022,c-a);
  }
  wallX('south-shed-wall',-235.5,-214.5,47.6);
  wallX('north-long-wall-west',-235.5,-226.68,40);
  wallX('north-long-wall-east',-223.32,-214.5,40);
  wallZ('west-shed-wall',40,47.6,-235.5);
  wallZ('east-entry-north',40,42.18,-214.5);
  wallZ('east-entry-south',44.64,47.6,-214.5);
  solid('north-lintel','rafter',-225,2.62,40,3.36,.30,.275);
  solid('east-lintel','rafter',-214.50,2.64,43.41,.27,.26,2.46);
  for(const x of [-226.68,-223.32]){
    b('trim',x,1.24,39.88,.17,2.26,.09);
    b('metal',x,2.40,39.827,.41,.095,.061);
  }
  b('metal',-225,2.47,39.755,4.6,.055,.065);
  // Open sliding shed panel adjacent to (never across) the cargo bay.
  b('boards',-228.28,1.37,39.76,2.60,2.39,.10);
  b('rafter',-228.28,1.36,39.685,2.75,.11,.09,0,0,.64);
  for(const z of [42.16,44.66])b('trim',-214.38,1.25,z,.10,2.32,.16);
  // Dim clerestory windows and shaped mullions from both street and interior.
  for(const x of [-232.35,-228.44,-221.56,-217.65]){
    for(const [z,side] of [[39.885,-1],[47.715,1]]){
      b('trim',x,2.017,z,1.32,.68,.062);
      b('glass',x,2.017,z+side*.043,1.14,.51,.027);
      b('trim',x,2.017,z+side*.075,.055,.51,.036);
      b('trim',x,1.675,z+side*.091,1.42,.084,.102);
    }
  }
  const roofAngle=.313;
  for(const side of [-1,1]){
    b('roof',-225,3.42,43.8+side*2.225,22.6,.12,4.75,side*roofAngle);
    for(let x=-236.0;x<-213.8;x+=mobile?1.62:1.06){
      b('seams',x,3.484,43.8+side*2.225,.042,.051,4.68,side*roofAngle);
    }
  }
  b('metal',-225,4.16,43.8,22.61,.11,.19);
  // High triangle endcaps protect the roof without closing the accessible
  // rectangular entrances: one procedural extruded prism per gable.
  const shape=new THREE.Shape();
  shape.moveTo(-3.79,0);shape.lineTo(3.79,0);shape.lineTo(0,1.20);shape.closePath();
  const gableGeo=new THREE.ExtrudeGeometry(shape,{depth:.14,bevelEnabled:false});
  for(const x of [-235.48,-214.52]){
    const m=new THREE.Mesh(gableGeo,parts.siding);m.name='gadsden-depot-timber-gable';
    m.position.set(x,2.773,43.8);m.rotation.y=Math.PI/2;root.add(m);
  }
  // Exposed hand-hewn style ties and diagonal braces, clear of the walking
  // capsule. These are visible from both doors rather than a flat ceiling.
  for(const x of [-234.0,-230.42,-226.81,-223.19,-219.58,-216.0]){
    b('rafter',x,2.79,43.8,.22,.23,7.35);
    for(const s of [-1,1]){
      b('rafter',x,3.38,43.8+s*1.85,.19,.21,3.9,s*.315);
      b('rafter',x,3.09,43.8+s*.85,.125,.123,1.88,-s*.61);
      b('rafter',x,1.435,43.8+s*3.56,.16,2.69,.18);
    }
  }
  // Independent loading awning with its outer supports on the viewing deck,
  // not on the active rail. Rail side safety fence remains below eye height.
  b('roof',-225,2.62,38.44,20.95,.107,3.50,-.08);
  for(const x of [-234.52,-230.9,-219.1,-215.48]){
    solid('track-awning-post','post',x,1.33,36.66,.16,2.47,.17);
    b('metal',x,.21,36.66,.22,.25,.22);
  }
  for(const x of [-235,-231.67,-228.33,-225,-221.67,-218.33,-215]){
    b('metal',x,.537,36.33,.11,.87,.12);
  }
  solid('track-overlook-fence','metal',-225,.543,36.33,20.2,.89,.09);
  // A sparse iron fence is a visible view barrier while the collision slab is
  // conceptually continuous. Replace the drawn solid above with narrow rails.
  rows.get('metal').pop();
  for(const y of [.30,.94])b('metal',-225,y,36.33,20.2,.083,.085);
  for(let x=-235.03;x<-214.91;x+=mobile?.55:.37)b('metal',x,.62,36.33,.033,.58,.034);
  // Inland cargo furnishings leave an open aisle from the east entrance to
  // the real north loading doorway and onto the track overlook.
  const cargo=[
    [-233.35,46.18,.9,.75,.68],[-232.28,46.23,.8,.60,.66],[-231.31,46.25,.75,.51,.64],
    [-223.15,46.65,1.22,.80,.66],[-221.70,46.65,1.03,.73,.65],[-218.27,46.50,1.1,.47,.65],
  ];
  cargo.forEach(([x,z,w,h,d],i)=>{
    solid('freight-crate',i%3===0?'barrel':'crate',x,.096+h/2,z,w,h,d);
    for(const s of [-1,1])b('rafter',x+s*w*.32,.096+h/2,z-d/2-.014,.066,h+.021,.046);
  });
  solid('ticket-ledger-counter','rafter',-233.79,.56,42.5,.92,.93,1.65);
  b('print',-233.72,1.05,42.47,.44,.032,.32);
  for(const x of [-230.5,-225,-219.4]){
    b('metal',x,2.449,43.65,.032,.55,.032);
    b('metal',x,2.274,43.65,.38,.095,.24);
    b('light',x,2.206,43.65,.24,.071,.13);
  }
  for(const [key,placements] of rows){
    const batch=new THREE.InstancedMesh(g,parts[key],placements.length);
    batch.name=OBJECT_BLOCKER+key+'-instances';
    const pose=new THREE.Object3D();
    for(const [i,p] of placements.entries()){
      pose.position.set(p.x,p.y,p.z);pose.rotation.set(p.rx,p.ry,p.rz);
      pose.scale.set(p.w,p.h,p.d);pose.updateMatrix();batch.setMatrixAt(i,pose.matrix);
    }
    batch.computeBoundingSphere();root.add(batch);
  }
  board(root,'gadsden-freight-depot-east-sign','GADSDEN STREET\nSOUTHERN RAILWAY FREIGHT DEPOT',
    [-214.345,3.00,43.41],Math.PI/2,4.9,.62);
  board(root,'gadsden-freight-depot-track-sign','SOUTHERN RAILWAY FREIGHT DEPOT  ·  c. 1855',
    [-220.51,2.34,39.87],Math.PI,5.28,.46);
  board(root,'gadsden-freight-history-board','CHESTER RAIL HERITAGE\nca. 1855  ·  SURVEY SITE 093 0259',
    [-235.369,1.64,44.27],Math.PI/2,2.36,.76,'#3b473d');
  const clearings=[
    {minX:-237,maxX:-212,minZ:36.2,maxZ:49},
    {minX:-214.2,maxX:-173.8,minZ:41.25,maxZ:45.5},
  ];
  const rooms=[
    {minX:-235.42,maxX:-214.56,minZ:40.06,maxZ:47.52,ceiling:2.63},
    {minX:-235.35,maxX:-214.70,minZ:36.78,maxZ:39.93,ceiling:2.48},
  ];
  return {root,colliders,grounds,clearings,rooms,landmark:D};
}
