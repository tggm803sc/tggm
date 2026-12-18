import * as THREE from 'three';
import { buildChesterNpcVehicle, CHESTER_FLEET_SPECS } from './chester-traffic-fleet.js';
import { readableSignMaterial } from './meshes.js';

export const MOTORS_CAR_MEET=Object.freeze({x:122.8,z:76.9,radius:11});
const display=[
  {kind:'sedan',color:'#963c47',x:122.4,z:79.6},
  {kind:'suv',color:'#315164',x:128.3,z:79.6},
];
const overlap=(a,b)=>!(a.maxX<=b.minX||a.minX>=b.maxX||a.maxZ<=b.minZ||a.minZ>=b.maxZ);

/** A small live display just beyond Ninth Street's sidewalk, not in a travel lane. */
export function addMotorsCarMeet(info,{mobile=false}={}){
  if(!info?.root)return null;
  const old=info.root.getObjectByName('motors-car-meet');
  if(old)return MOTORS_CAR_MEET;
  const root=new THREE.Group();root.name='motors-car-meet';info.root.add(root);
  const yAt=(x,z)=>Math.max(.02,...(info.grounds||[]).filter(g=>{
    return x>=g.minX&&x<=g.maxX&&z>=g.minZ&&z<=g.maxZ&&g.top<=.4;
  }).map(g=>g.top).filter(Number.isFinite));
  const active=display.slice(0,mobile?1:2);
  for(const car of active){
    const {halfLength,halfWidth,height}=CHESTER_FLEET_SPECS[car.kind];
    const y=yAt(car.x,car.z);
    const body={tag:'motors-meet-display',minX:car.x-halfLength,maxX:car.x+halfLength,
      minZ:car.z-halfWidth,maxZ:car.z+halfWidth,minY:y,maxY:y+height};
    if((info.colliders||[]).some(box=>overlap(box,body)))continue;
    const mesh=buildChesterNpcVehicle(car);
    mesh.position.set(car.x,y,car.z);mesh.rotation.y=-Math.PI/2;
    mesh.traverse(node=>{node.castShadow=false;});
    root.add(mesh);
    (info.colliders??=[]).push(body);
  }
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(1.8,.53),
    readableSignMaterial('TGG MOTORS\nCAR MEET',{bg:'#233041',fg:'#ffc375',width:384,height:128}));
  sign.name='car-meet-placard';
  sign.position.set(132.1,yAt(132.1,79.3)+1.24,79.3);
  sign.rotation.y=Math.PI;
  root.add(sign);
  return MOTORS_CAR_MEET;
}
