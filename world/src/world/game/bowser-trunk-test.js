// Original synth reference tones and a parked demo, not the career vehicle.
import * as THREE from 'three';
import { buildVehicle } from './vehicle-factory.js';
import { material, box } from './meshes.js';
import { blockedByCapsule, groundAt } from './foot-physics.js';

export const BOWSER_BAY=Object.freeze({
  car:Object.freeze({x:-161,z:-121.5}),mark:Object.freeze({x:-161,z:-124.7}),
  radius:1.15,groundTag:'chester-us321-motors-yard-apron',
});
export const BOWSER_TONES=Object.freeze([
  Object.freeze({label:'A',hz:48,checkpoint:'measure-demo-a'}),
  Object.freeze({label:'B',hz:32,checkpoint:'measure-demo-b'}),
]);
export const BOWSER_TONE_SECONDS=.78;

export function bowserDemoSite(surfaces,colliders,playerVehicle){
  const {car,mark,groundTag}=BOWSER_BAY;
  if(playerVehicle&&Math.hypot(playerVehicle.x-car.x,playerVehicle.z-car.z)<5)return null;
  const deck=groundAt(surfaces,car.x,car.z,{feetY:0}),walk=groundAt(surfaces,mark.x,mark.z,{feetY:0});
  if(deck?.surface.tag!==groundTag||walk?.surface.tag!==groundTag||
    blockedByCapsule(colliders,car.x,car.z,deck.top,{radius:2.25,height:1.6})||
    blockedByCapsule(colliders,mark.x,mark.z,walk.top,{radius:.48,height:1.85}))return null;
  return {...car,y:deck.top,markY:walk.top};
}

export function buildBowserTrunkDemo(site) {
  const root=new THREE.Group();
  root.name='bowser-parked-demo-coupe';
  const coupe=buildVehicle('sports-coupe',{paint:'#4c6885'});
  const lid=coupe.getObjectByName('coupe-trunk');
  const bounds=new THREE.Box3().setFromObject(lid),parent=lid.parent,joint=new THREE.Group();
  joint.name='bowser-demo-trunk-hinge';
  joint.position.copy(parent.worldToLocal(new THREE.Vector3(0,bounds.max.y,bounds.max.z)));
  parent.add(joint);
  joint.attach(lid);
  const enclosure=box(1.03,.28,.44,material('#15191e',{roughness:.88}),[0,.94,-1.97]);
  enclosure.name='bowser-32hz-demo-enclosure';
  coupe.add(enclosure);
  const grille=material('#394758',{roughness:.62,metalness:.16});
  for(const x of [-.26,.26]){
    const driver=new THREE.Mesh(new THREE.CylinderGeometry(.14,.14,.05,12),grille);
    driver.position.set(x,1.09,-1.97);coupe.add(driver);
  }
  root.position.set(site.x,site.y,site.z);root.add(coupe);
  const marker=new THREE.Mesh(new THREE.RingGeometry(.36,.43,18),
    new THREE.MeshBasicMaterial({color:0xf8c474,side:THREE.DoubleSide,toneMapped:false}));
  marker.rotation.x=-Math.PI/2;
  marker.position.set(BOWSER_BAY.mark.x-site.x,site.markY-site.y+.025,BOWSER_BAY.mark.z-site.z);
  root.add(marker);
  const collider={tag:root.name,minX:site.x-1,maxX:site.x+1,minZ:site.z-2.21,maxZ:site.z+2.21,minY:site.y,maxY:site.y+1.5};
  let lift=0;
  return {root,collider,meter:null,wantsOpen:false,
    get open(){return lift;},
    tick(dt){
      const goal=this.wantsOpen?1:0, rate=Math.min(.1,Math.max(0,dt))*2.8;
      lift=goal>lift?Math.min(goal,lift+rate):Math.max(goal,lift-rate);
      joint.rotation.x=lift*.83;
    },
  };
}
