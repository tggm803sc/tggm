/** Fictional authored game parcel adjoining the existing US 321 Business
 * Columbia Street segment. The imported road and legacy Meridian Yard stay put. */
import { box, material, readableSignMaterial } from './meshes.js';
import { addMotorsYard } from './motors-yard.js';
import { BoxGeometry, Color, Group, IcosahedronGeometry, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry } from 'three';
import { infillOverlapsRoad } from '../geo/chester-downtown-infill.js';
import { planChesterDowntown } from '../geo/chester-downtown.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';

import { CHESTER_MOTORS_YARD } from '../life/chester-motors-yard-layout.js';

const BORDER_NAME='chester-motors-yard-east-verge';
const rect=(x,z,w,d)=>({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2});
const intersects=(a,b,p=.05)=>a.minX<b.maxX+p&&a.maxX>b.minX-p&&a.minZ<b.maxZ+p&&a.maxZ>b.minZ-p;

// Dress only the open outer edge of the Columbia parcel. All dimensions are
// authored in the street frame; preserve the saved family-home offset.
function addEastVerge(info,dz) {
  const roads=planChesterDowntown();
  const exclusions=[
    rect(-155,-115.5,8.8,7), // valet and its turning space
    rect(-170,-110,11,7), // meet and apron mouth
    rect(-181.725,-104,19,15), // whole angled driveway corridor
  ];
  const conflict=(row)=>{
    const b=rect(row.x,row.z,row.w,row.d);
    const shifted={...b,minZ:b.minZ+dz,maxZ:b.maxZ+dz};
    return exclusions.some(lot=>intersects(b,lot)) ||
      roads.some(road=>infillOverlapsRoad(b,road)) ||
      (info.colliders??[]).some(solid=>intersects(shifted,solid));
  };
  const piece=(x,y,z,w,h,d,color)=>({x,y,z,w,h,d,color});
  const walk=piece(-149.3,.045,-112.5,1.40,.078,12,'#ded1b4');
  if(conflict(walk))return;
  const curb=piece(-148.50,.066,-112.5,.18,.127,12,'#bdac91');
  const parking=[-107.7,-110.1].map(z=>piece(-151.83,.014,z,3.1,.015,.075,'#e8ddaf'));
  const lamp=piece(-147.92,1.17,-107.85,.13,2.33,.13,'#423e32');
  const lens=piece(-147.98,2.38,-107.85,.32,.12,.35,'#ffd28b');
  const shrubs=[-111.8,-114.3,-117.3].flatMap((z,i)=>[
    piece(-147.46,.30,z,.64,.60,.74,i%2?'#52663e':'#647447'),
    piece(-147.21,.24,z+.26,.47,.48,.52,'#4d6544'),
    ...(i===1?[]:[piece(-147.71,.23,z-.18,.48,.46,.43,'#708053')]),
  ]);
  const verge=new Group();verge.name=BORDER_NAME;
  const pose=new Object3D(),color=new Color();
  function batch(name,geom,mat,rows){
    if(!rows.length){geom.dispose();mat.dispose();return;}
    const m=new InstancedMesh(geom,mat,rows.length);m.name=name;
    for(const [i,p] of rows.entries()){
      pose.position.set(p.x,p.y,p.z+dz);
      pose.scale.set(p.w,p.h,p.d);pose.updateMatrix();
      m.setMatrixAt(i,pose.matrix);m.setColorAt(i,color.set(p.color));
    }
    m.computeBoundingSphere();verge.add(m);
  }
  const lawn=shrubs.filter(p=>!conflict(p)), hasLamp=!conflict(lamp)&&!conflict(lens);
  // Keep parking/curb/pole in one existing-style shallow details batch.
  batch('chester-motors-verge-structure',new BoxGeometry(1,1,1),new MeshStandardMaterial({roughness:.94}),
    [curb,...parking].filter(p=>!conflict(p)).concat(hasLamp?[lamp]:[]));
  const walkMesh=new BoxGeometry(walk.w,walk.h,walk.d);
  projectChesterUV(walkMesh,1.4);
  batch('chester-motors-verge-walk',walkMesh,new MeshStandardMaterial({map:chesterFinish('concrete'),roughness:.94}),[{...walk,w:1,h:1,d:1}]);
  batch('chester-motors-verge-shrubs',new IcosahedronGeometry(.5,1),new MeshStandardMaterial({roughness:1}),lawn);
  if(hasLamp)batch('chester-motors-verge-lamp-cap',new BoxGeometry(1,1,1),new MeshBasicMaterial({toneMapped:false}),[lens]);
  const top=walk.y+walk.h/2;
  info.grounds.push({tag:BORDER_NAME,...rect(walk.x,walk.z+dz,walk.w,walk.d),top,y:top});
  if(hasLamp)info.colliders.push({tag:'chester-motors-verge-lamp',...rect(lamp.x,lamp.z+dz,lamp.w,lamp.d),minY:0,maxY:lamp.y+lamp.h/2});
  info.root.add(verge);
}

export function mountChesterMotorsYard(info) {
  const dz=Number(info?.street?.root?.position.z)||0;
  const base=CHESTER_MOTORS_YARD;
  const bay={...base,z:base.z+dz};
  const deck=material('#393d42',{roughness:.95});
  const pad=box(32,.09,25,deck,[-166,-.039,-117.5+dz]);
  pad.name='chester-us321-motors-yard-apron';
  info.root.add(pad);
  info.grounds.push({tag:pad.name,minX:-182,maxX:-150,minZ:-130+dz,maxZ:-105+dz,top:.006,y:.006});
  // Connect to Columbia without replacing the road or disrupting its race gates.
  const road={x:-188.45,z:-99}, apron={x:-175,z:-109};
  const approach=box(6,.085,Math.hypot(apron.x-road.x,apron.z-road.z)+2,deck,
    [(apron.x+road.x)/2,-.023,(apron.z+road.z)/2+dz]);
  approach.rotation.y=Math.atan2(apron.x-road.x,apron.z-road.z);
  approach.name='chester-us321-motors-yard-driveway';
  info.root.add(approach);
  const marker=new Mesh(new PlaneGeometry(3.6,.86),readableSignMaterial('TGG MOTORS YARD\nUS 321 BUSINESS',
    {bg:'#1c252e',fg:'#ffcb77',width:512,height:130}));
  marker.position.set(-178,1.7,-108+dz);
  marker.rotation.y=-.58;
  info.root.add(marker);
  const shop=addMotorsYard(info,bay);
  if(shop&&!info.root.getObjectByName(BORDER_NAME))addEastVerge(info,dz);
  if (shop) info.map={...info.map,zones:[...(info.map?.zones||[]),
    {x:shop.x,z:shop.z,r:3,label:shop.label+' · US 321 Business'}]};
  return shop;
}
