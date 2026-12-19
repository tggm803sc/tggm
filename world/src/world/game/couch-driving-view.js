import { Group,PerspectiveCamera } from 'three';
import { box,material } from './meshes.js';
import { buildVehicle,disposeVehicle } from './vehicle-factory.js';
import { syncVehicleContactSurface,updateVehicleLighting } from './vehicle-lighting.js';
import { mountChesterMotorsYard } from './chester-motors-yard.js';
import { buildSurfaceIndex,groundAt } from './foot-physics.js';
import { couchInputFrame,sampleCouchDriveSeat } from './couch-controls.js';
import { COUCH_DRIVE_LANES,couchLaneWalls,makeCouchCar,tickCouchCar } from './couch-driving.js';

const LANE_COLORS=['#f5a96b','#88cce9'];
function rails(root,bounds,c){
  const mat=material(c,{roughness:.72});
  const {minX,maxX,minZ,maxZ}=bounds, w=maxX-minX, d=maxZ-minZ;
  for(const x of [minX,maxX])root.add(box(.11,.14,d,mat,[x,.08,(minZ+maxZ)/2]));
  for(const z of [minZ,maxZ])root.add(box(w,.14,.11,mat,[(minX+maxX)/2,.08,z]));
}

function collidersNear(world,lane){
  const b=lane.bounds;
  return [...(world.colliders||[]).filter(box=>box.maxX>=b.minX-5&&box.minX<=b.maxX+5&&
    box.maxZ>=b.minZ-5&&box.minZ<=b.maxZ+5&&(box.maxY??3)>.04&&(box.minY??0)<2),
    ...couchLaneWalls(b)];
}

export function mountCouchDriving({engine,world,seats,playerLine}){
  if(seats.length!==2)throw new Error('The driving pilot has two reserved lanes.');
  if(!mountChesterMotorsYard(world))throw new Error('Chester Motors Yard is unavailable.');
  const surfaces=buildSurfaceIndex(world.grounds),root=new Group();
  root.name='couch-two-seat-practice';
  engine.scene.add(root);
  const cars=[];
  function destroy(){
    for(const row of cars)disposeVehicle(engine,row.mesh);
    cars.length=0;
    root.removeFromParent();
    engine.disposeScene(root);
  }
  try{
    for(const [index,lane] of COUCH_DRIVE_LANES.entries()){
      const car=makeCouchCar(lane);
      const deck=groundAt(surfaces,car.state.x,car.state.z);
      if(!deck)throw new Error('The reserved driving lane has no authored ground surface.');
      const mesh=buildVehicle(lane.id,{paint:lane.paint});
      const camera=index===0?engine.camera:new PerspectiveCamera(58,1,.1,engine.camera.far);
      const source=seats[index];
      const names=[];
      mesh.traverse(node=>{
        if(node.name==='horizon-vented-brake-rotor'||node.name.endsWith('-disc'))names.push(node.name);
      });
      rails(root,lane.bounds,LANE_COLORS[index]);
      root.add(mesh);
      mesh.position.set(car.state.x,deck.top,car.state.z);
      mesh.rotation.y=car.state.heading;
      cars.push({...car,source,mesh,camera,names,latch:{armed:false,held:false},
        colliders:collidersNear(world,lane),controls:{},lastStatus:null});
    }
  }catch(error){
    destroy();throw error;
  }
  return {
    destroy,
    disarm(){cars.forEach(car=>{car.latch={armed:false,held:false};});},
    view:()=>cars.map(car=>car.camera),
    tick(delta,pads,keys,allowed){
      for(const [index,car] of cars.entries()){
        const raw=sampleCouchDriveSeat(car.source,pads,keys);
        car.latch=couchInputFrame(car.latch,raw,allowed);
        const next=tickCouchCar(car,car.latch.input,car.latch.armed,delta,car.colliders);
        const {state,controls}=next, deck=groundAt(surfaces,state.x,state.z);
        if(deck){
          car.state=state;
          car.mesh.position.set(state.x,deck.top,state.z);
          car.mesh.rotation.y=state.heading;
          syncVehicleContactSurface(car.mesh,deck.top);
        }else{
          car.state={...car.state,speed:0};
        }
        car.controls=controls;
        const {camera}=car, angle=car.state.heading;
        const lookDist=1.35, trail=6.7, side=index===0?2.5:-2.5;
        camera.position.set(car.state.x-Math.sin(angle)*trail+Math.cos(angle)*side,car.mesh.position.y+3.1,
          car.state.z-Math.cos(angle)*trail-Math.sin(angle)*side);
        camera.lookAt(car.state.x+Math.sin(angle)*lookDist,car.mesh.position.y+.85,car.state.z+Math.cos(angle)*lookDist);
        car.mesh.userData.updateInstruments?.(car.mesh,{dt:delta,speed:car.state.speed,
          steer:car.state.steer/.6,throttle:Math.max(0,controls.throttle),brake:controls.brake,engine:'running',
          direction:car.state.speed<-.03?'R':car.state.speed>.03?'D':'N',fuel:100});
        updateVehicleLighting(car.mesh,{dt:delta,brake:controls.brake,speed:car.state.speed,
          shadows:false,dynamicLights:0,detail:engine.settings.detail,engineOn:true});
        const direction=car.state.speed<-.04?'R':car.state.speed>.04?'D':'N';
        const line=!raw.connected?'Reconnect original controller':!car.latch.armed?'Release controls to resume':
          direction+' · '+Math.round(Math.abs(car.state.speed)*3.6)+' km/h';
        if(line!==car.lastStatus){car.lastStatus=line;playerLine(index,line);}
      }
    },
    snapshot:()=>cars.map(({state,lane,camera,names,mesh,source,latch,controls})=>({
      ...state,model:lane.id,label:lane.title,slot:source.kind,index:source.index,camera:camera.position.toArray(),
      view:camera.uuid,mesh:mesh.uuid,brakeDiscs:names,armed:latch.armed,brake:controls.brake??0,
      wheelSpin:mesh.userData.motionState?.read?.().spin??0,
    })),
  };
}
