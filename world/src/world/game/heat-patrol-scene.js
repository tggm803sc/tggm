import { Mesh, MeshBasicMaterial, BoxGeometry } from 'three';
import { buildChesterNpcVehicle, syncChesterNpcLamps } from './chester-traffic-fleet.js';
import { createHeatPatrol } from './heat-patrol.js';

export function mountHeatPatrol(root) {
  const simulation=createHeatPatrol();
  const units=[];
  let time=0;
  function build(index){
    const mesh=buildChesterNpcVehicle({kind:'cruiser',id:'district-heat-patrol-'+index,
      color:index ? '#26384c' : '#253040'});
    const geometry=new BoxGeometry(.25,.075,.18);
    const lamps=['#ff3445','#2b92ff'].map((color,i)=>{
      const lamp=new Mesh(geometry,new MeshBasicMaterial({color}));
      lamp.position.set(i?.159:-.159,1.48,-.14);
      mesh.add(lamp);
      return lamp;
    });
    root.add(mesh);
    mesh.traverse(node=>{node.castShadow=false;});
    return {mesh,lamps};
  }
  function update(delta,{night=false,reduced=false,ground,...state}){
    time+=Number.isFinite(delta)?Math.max(0,Math.min(.1,delta)):0;
    const cars=simulation.update(delta,state);
    for(let i=0;i<Math.max(units.length,cars.length);i++){
      const car=cars[i];
      if(!car){units[i].mesh.visible=false;continue;}
      if(!units[i])units[i]=build(i);
      const {mesh,lamps}=units[i];
      mesh.visible=true;
      mesh.position.set(car.x,ground?.(car)??0,car.z);
      mesh.rotation.y=car.heading;
      const phase=Math.floor(time*3+i)%2;
      for(let j=0;j<2;j++)lamps[j].visible=reduced||phase===j;
      syncChesterNpcLamps(mesh,{night,brake:car.speed<1});
    }
  }
  return { update,snapshot:simulation.snapshot };
}
