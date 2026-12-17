import * as THREE from 'three';
import { box, material, objectiveRing, signBoard } from './meshes.js';
import { ESTATE_SCENE, ESTATE_SPAWN, ESTATE_ZONES } from '../hollywood-estate.js';

export const ESTATE_PAD = Object.freeze({ x:-5.9, z:5.1, radius:1.45 });
const SPOTS = Object.freeze({
  interior:Object.freeze({x:0,z:-3.65,radius:1.35}),
  poolside:Object.freeze({x:0,z:3.75,radius:1.35}),
  trophies:Object.freeze({x:-4.45,z:-5.4,radius:1.45}),
  helipad:ESTATE_PAD,
});
const bounds = Object.freeze({minX:-9.8,maxX:8.9,minZ:-7.35,maxZ:8.65});

/** Authored private lot. Static modest geometry even on high settings:
 * no new lights, mesh streaming, bloom, animated reflections or map requests. */
export function buildHollywoodEstate(trophies = []) {
  const root = new THREE.Group();
  root.name = ESTATE_SCENE;
  const colliders = [], palette = new Map();
  const painted = (color,glow=.12) => {
    const id=color+':'+glow;
    if(!palette.has(id)) palette.set(id,material(color,{roughness:.77,emissive:color,emissiveIntensity:glow}));
    return palette.get(id);
  };
  const slab = (name,x,y,z,w,h,d,color,{solid=false,glow}={}) => {
    const mesh=box(w,h,d,painted(color,glow),[x,y,z]);
    mesh.name=name; root.add(mesh);
    if(solid) colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,minY:Math.min(0,y-h/2),maxY:y+h/2,tag:name});
    return mesh;
  };
  const label = (title,sub,x,y,z,w=4) => {
    const sign=signBoard(title,sub,{width:w,height:.28*w,color:'#f5ce93',background:'#29313f'});
    sign.position.set(x,y,z);root.add(sign);return sign;
  };
  slab('hills-ground',-.45,-.16,.65,18.9,.30,16.1,'#5d574b');
  slab('limestone-terrace',.65,-.055,2.70,16.1,.10,11.65,'#baa990');
  slab('parquet-interior',-.25,-.038,-4.36,15.6,.07,5.8,'#6b4b38');
  slab('estate-back',-.3,1.65,-7.14,15.65,3.3,.32,'#a79a8d',{solid:true});
  slab('estate-west',-8.03,1.65,-4.4,.30,3.3,5.78,'#918275',{solid:true});
  slab('estate-east',7.37,1.65,-4.4,.30,3.3,5.78,'#918275',{solid:true});
  // Open central glass doorway joins the terrace without a load or threshold.
  for (const x of [-4.43,4.43]) {
    slab('estate-window',x,1.17,-1.41,6.1,2.34,.20,'#537889',{solid:true,glow:.19});
    slab('window-base',x,.13,-1.35,6.1,.26,.25,'#b8ae8f');
    for (const dx of [-2.9,0,2.9]) slab('window-mullion',x+dx,1.17,-1.285,.085,2.35,.08,'#bcab91');
  }
  slab('flat-roof',-.32,3.3,-4.32,16.05,.23,6.25,'#cfbda0');
  slab('cantilever-trim',-.32,3.12,-1.28,16,.11,.18,'#e6c28e',{glow:.42});
  slab('entry-rug',0,.004,-3.2,2.20,.011,3.15,'#93816c');
  slab('gallery-console',-5.35,.49,-6.46,3.65,.98,.70,'#372f35',{solid:true});

  // Decorative pool is contained by its coping and a single continuous
  // collider; Build / Buy cannot extend into the pool or over the walking lane.
  slab('pool-limestone-coping',6.94,.04,3.12,3.18,.09,5.93,'#eee1c1',{solid:true});
  slab('pool-water',6.94,.092,3.12,2.88,.045,5.52,'#337d91',{glow:.33});
  for (const z of [1.25,2.5,3.75,5]) slab('pool-surface-line',6.94,.12,z,2.82,.01,.027,'#78bbc8',{glow:.45});
  slab('pool-terrace-rug',3.68,.007,3.21,3.55,.009,3.54,'#928d80');
  // Furnished reception strip away from the two player-owned grid zones.
  for (const z of [1.6,3.35]) {
    slab('terrace-lounger-base',-2.52,.17,z,1.45,.3,.71,'#3b2926',{solid:true});
    slab('terrace-lounger-cushion',-2.52,.34,z,1.41,.19,.68,'#ded0b2');
    const rest=slab('terrace-lounger-back',-2.98,.57,z,.62,.16,.67,'#e9d8b8');
    rest.rotation.z=-.43;
  }
  slab('travertine-side-plinth',-2.50,.26,2.49,.48,.52,.46,'#c4a47f',{solid:true});
  for (const [x,z] of [[-8.3,7.7],[7.9,7.4],[-7.5,-1.91]]) {
    slab('hillside-planter',x,.24,z,.62,.48,.62,'#886c56',{solid:true});
    slab('ornamental-grass',x,.64,z,.42,.58,.44,'#66794c');
  }

  // A small static aircraft silhouette and H markings convey the transfer
  // destination; the actual journey uses the existing safe scene transition.
  // The hillside drive meets the arrival roof at grade above the lower
  // garage wing: passengers do not need a ladder or an extra scene to board.
  slab('lower-garage-wing',-6.7,-1.35,3.2,5.55,2.65,4.95,'#4e4143');
  slab('garage-roof-fascia',-6.7,-.08,3.2,5.63,.15,5.03,'#c59a6e');
  slab('private-helipad',-6.7,.016,3.2,5.55,.04,4.95,'#3f454c');
  for (const x of [-7.85,-5.65]) slab('helipad-H',x,.043,3.24,.16,.01,3.1,'#d4b780',{glow:.38});
  slab('helipad-H',-6.75,.045,3.24,2.15,.013,.16,'#d4b780',{glow:.38});
  slab('parked-helicopter-body',-7.27,.76,2.45,1.05,.78,1.44,'#283645',{solid:true});
  slab('parked-helicopter-cabin',-7.27,.87,3.16,.90,.60,.26,'#6593aa',{glow:.22});
  slab('parked-helicopter-tail',-7.27,.80,1.0,.27,.26,1.86,'#b59b76');
  slab('parked-helicopter-tail-fin',-7.27,1.12,.26,.18,.69,.35,'#cbb18a');
  slab('parked-helicopter-mast',-7.27,1.26,2.40,.14,.30,.16,'#364053');
  slab('parked-helicopter-static-rotor',-7.27,1.43,2.40,3.63,.07,.13,'#38445b').rotation.y=.23;
  for (const x of [-7.66,-6.90]) slab('parked-helicopter-skid',x,.20,2.50,.14,.15,1.84,'#394354');

  // Distant skyline and cypress silhouettes each occupy just one draw call.
  const silhouette = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),painted('#7f6a62',.22),15);
  silhouette.name='hollywood-hills-distant-skyline';
  const dummy=new THREE.Object3D();
  for(let i=0;i<15;i++) {
    const h=2+((i*7)%9)*.64;
    dummy.position.set(-22+i*3.1,h/2-1.3,16+(i%3)*2.3);
    dummy.scale.set(1.45+(i%5)*.26,h,1.6);
    dummy.updateMatrix();
    silhouette.setMatrixAt(i,dummy.matrix); silhouette.setColorAt(i,new THREE.Color(i%2?'#c3a083':'#b19795'));
  }
  root.add(silhouette);
  const cypresses=new THREE.InstancedMesh(new THREE.ConeGeometry(.51,2.8,7),painted('#596656'),8);
  cypresses.name='hills-cypresses';
  for(let i=0;i<8;i++) {
    dummy.position.set(i<4?-9.3:8.7,1.15,-5.9+(i%4)*3.86);
    dummy.scale.set(1,.86+(i%3)*.18,1);dummy.updateMatrix();cypresses.setMatrixAt(i,dummy.matrix);
  }
  root.add(cypresses);

  label('Hollywood Hills','Private estate · Jordan’s career property',0,2.60,-1.23,5.1);
  label('Platinum Wall','Released masters · 90%+ and $250 gross',-4.55,2.52,-6.94,4.7);
  label('Poolside Terrace','Build / Buy Pro · Owner layout',3.4,1.22,6.85,3.4).rotation.y=Math.PI;
  label('Rooftop Helipad','Private transfer back to LAX tour hub',-6.30,1.42,7.49,3.2).rotation.y=Math.PI;
  if (!trophies.length) label('Reserved for your first record','No platinum records earned yet',-5.34,1.5,-6.90,3.40);
  const trophyMats=new THREE.MeshStandardMaterial({color:'#e7eeeb',roughness:.33,metalness:.22,emissive:'#bacacb',emissiveIntensity:.32});
  for (const [i,row] of trophies.entries()) {
    const x=-6.7+(i%3)*1.35,y=1.52+Math.floor(i/3)*.48;
    const disc=new THREE.Mesh(new THREE.CylinderGeometry(.188,.188,.027,16),trophyMats);
    disc.name='platinum-record';disc.rotation.x=Math.PI/2;disc.position.set(x,y,-6.83);
    root.add(disc);
    label(row.title,'Platinum',x+.38,y,-6.87,.85);
  }
  for (const [key,spot] of Object.entries(SPOTS)) {
    const marker=objectiveRing(.58);marker.name='estate-'+key+'-marker';marker.position.set(spot.x,.034,spot.z);
    root.add(marker);
  }

  const map = { roads:[], buildings:[
    { x:-.26,z:-4.36,w:15.7,d:5.8,label:'Estate · Interior' },
    { x:6.94,z:3.12,w:3.18,d:5.93,label:'Pool' },
    { x:-6.70,z:3.20,w:5.55,d:4.95,label:'Private helipad' },
  ] };
  return {
    root,bounds,spawn:ESTATE_SPAWN,colliders,map,npcs:[],furnitureSeats:[],
    grounds:[{...bounds,top:0,tag:'estate-walkable-ground'}], hollywoodEstate:{spots:SPOTS, zones:ESTATE_ZONES},
  };
}
