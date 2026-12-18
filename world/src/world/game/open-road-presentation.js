import * as THREE from 'three';
import { OPEN_ROAD_PULLS, OPEN_ROAD_STUNTS, pullPoint } from '../adrenaline-open-road.js';
import { buildChesterNpcVehicle, syncChesterNpcLamps } from './chester-traffic-fleet.js';
import { mountDarkDaysUndertow } from './dark-days-undertow.js';

export function mountOpenRoadPresentation(sceneRoot, sceneId, { reducedMotion=false,mobile=false } = {}) {
  const route=OPEN_ROAD_PULLS.find(r=>r.scene===sceneId);
  const zone=OPEN_ROAD_STUNTS.find(p=>p.scene===sceneId);
  if(!route&&!zone&&sceneId!=='scene-family-home')return null;
  const group=new THREE.Group();group.name='tgg-open-road-dynamic';sceneRoot.add(group);
  const materials=new Set(),geometries=new Set();
  const mat=(color,opts={})=>{
    const next=new THREE.MeshBasicMaterial({color,toneMapped:false,...opts});
    materials.add(next);return next;
  };
  const own=g=>{geometries.add(g);return g;};
  const mesh=(p,g,m,x=0,y=0,z=0)=>{const v=new THREE.Mesh(g,m);v.position.set(x,y,z);p.add(v);return v;};
  const set=(o,p)=>{o.position.set(p.x,0,p.z);o.rotation.y=p.heading||0;};
  const cyan=mat('#52f6e5'),sand=mat('#ffc664'),asphalt=mat('#344852'),sign=mat('#ac65ff');
  const glow=mat('#61ddff',{transparent:true,opacity:.26,depthWrite:false});
  const gate3d=new THREE.Group();gate3d.name='open-road-checkpoint-flares';group.add(gate3d);gate3d.visible=false;
  const flare=own(new THREE.CylinderGeometry(.065,.22,2.2,7,1,true));
  const flareMark=own(new THREE.CircleGeometry(.36,9));
  for(const x of [-3.2,3.2]){
    mesh(gate3d,flare,glow,x,1.1,0);
    mesh(gate3d,flareMark,sand,x,.039,0).rotation.x=-Math.PI/2;
  }
  const pad=new THREE.Group();pad.name='open-road-nitro-pad';group.add(pad);pad.visible=false;
  const chevron=own(new THREE.BoxGeometry(.12,.035,1.35));
  for(let j=-1;j<=1;j++)for(const side of [-1,1]){
    mesh(pad,chevron,cyan,side*.45,.047,j*.65).rotation.y=side*.72;
  }
  const rig=(kind,id,color)=>{
    const car=buildChesterNpcVehicle({kind,id,color});
    car.traverse(node=>{
      if(node.geometry)geometries.add(node.geometry);
      // Shared stock palette belongs to the fleet, not this scene.
      if(node.material&&(node.name==='chester-fleet-coachwork'||Object.values(car.userData.chesterFleetLenses||{}).includes(node))){
        materials.add(node.material);
      }
      if(node.isMesh)node.castShadow=false;
    });
    car.visible=false;group.add(car);return car;
  };
  let rival=null,patrol=null,pursuitRival=null,undertow=null;
  const roof=own(new THREE.BoxGeometry(.32,.075,.12));
  const lampLeft=mat('#5b79a5'),lampRight=mat('#803c47');
  const barrier=new THREE.Group();
  barrier.name='open-road-telegraphed-barrier';
  barrier.visible=false;
  group.add(barrier);
  mesh(barrier,own(new THREE.BoxGeometry(2,.17,.16)),sand,0,.82,0);
  const post=own(new THREE.BoxGeometry(.13,.90,.42));
  for(const x of [-.9,.9])mesh(barrier,post,asphalt,x,.45,0);
  const board=new THREE.Group(),ramp=new THREE.Group(),drift=new THREE.Group();
  board.name='open-road-breakaway-board';ramp.name='open-road-stunt-ramp';drift.name='open-road-drift-zone';
  group.add(board,ramp,drift);board.visible=ramp.visible=drift.visible=!!zone;
  let panel=null, stripe=null;
  const shards=[];let age=0,time=0;
  if(zone){
    set(ramp,zone.ramp);set(board,zone.board);set(drift,zone.drift);
    const wedge=own(new THREE.BufferGeometry());
    wedge.setAttribute('position',new THREE.Float32BufferAttribute([-1.45,.01,-2,1.45,.01,-2,-1.45,.63,0,1.45,.63,0,-1.45,.01,0,1.45,.01,0],3));
    wedge.setIndex([0,2,1,1,2,3,0,4,2,1,3,5,2,4,3,3,4,5]);wedge.computeVertexNormals();
    mesh(ramp,wedge,asphalt);
    const edge=own(new THREE.BoxGeometry(.09,.04,1.95));
    for(const side of [-1,1])mesh(ramp,edge,cyan,side*1.37,.335,-1).rotation.x=.30;
    panel=mesh(board,own(new THREE.BoxGeometry(3.15,.85,.065)),sign,0,2.12,0);
    stripe=mesh(board,own(new THREE.BoxGeometry(2.42,.085,.079)),sand,0,2.12,0);
    const postBoard=own(new THREE.BoxGeometry(.10,1.8,.09));
    for(const side of [-1,1])mesh(board,postBoard,asphalt,side*1.58,.9,0);
    const piece=own(new THREE.BoxGeometry(.42,.23,.074));
    for(let i=0;i<8;i++){
      const chip=mesh(board,piece,i%2===0?sign:sand,0,2.1,0);chip.visible=false;shards.push(chip);
    }
    const marking=own(new THREE.BoxGeometry(.19,.025,1.7));
    for(let i=0;i<5;i++)for(const side of [-1,1])mesh(drift,marking,sign,side*2.05,.048,i*1.65-3.3);
  }
  function update(pull,stunt,delta=0,{night=false,vehicle=null,pursuit=null,tunnelAlreadyMounted=false}={}){
    const frame=Math.max(0,Math.min(.12,delta));time+=frame;
    const nearby=p=>p&&vehicle&&Math.hypot(vehicle.x-p.x,vehicle.z-p.z)<92;
    if(nearby(pull?.rival)){
      rival??=rig('sedan','tgg-open-road-rival','#7647cc');
      set(rival,pull.rival);rival.visible=true;syncChesterNpcLamps(rival,{night});
    }else if(rival)rival.visible=false;
    if(route){
      const gate=pull?.phase==='running'?route.gates[pull.gate]:null;
      gate3d.visible=Number.isFinite(gate);
      if(gate3d.visible){set(gate3d,pullPoint(route,gate));glow.opacity=reducedMotion?.26:.24+.07*Math.sin(time*8);}
      pad.visible=pull?.phase==='running'&&!pull.pad;
      if(pad.visible)set(pad,pullPoint(route,route.pad));
    }
    if(panel){
      panel.visible=!stunt?.broken;stripe.visible=panel.visible;
      age=panel.visible?0:age+frame;
      shards.forEach((chip,i)=>{
        chip.visible=Boolean(stunt?.broken&&!reducedMotion&&age<.68&&(!mobile||i<4));
        if(!chip.visible)return;
        chip.position.set((i-3.5)*(.28+age*.72),2.12+age*(1.7+(i%3)*.22)-4.9*age*age,age*(1.4+(i%4)*.19));
        chip.rotation.set(age*(i+2),age*(4-i),age*3);
      });
    }
    for(const key of ['patrol','rival']){
      const point=pursuit?.vehicles?.find(v=>v.kind===key);
      let car=key==='patrol'?patrol:pursuitRival;
      if(nearby(point)&&!car){
        if(key==='patrol'){
          patrol=car=rig('cruiser','tgg-heat-patrol','#283547');
          mesh(car,roof,lampLeft,-.18,1.47,.12);mesh(car,roof,lampRight,.18,1.47,.12);
        }else pursuitRival=car=rig('suv','tgg-heat-rival','#483d5e');
      }
      if(!car)continue;
      car.visible=Boolean(nearby(point));
      if(car.visible){set(car,point);syncChesterNpcLamps(car,{night,brake:point.speed<1});}
    }
    const flash=reducedMotion||Math.floor(time*2.6)%2===0;
    lampLeft.color.set(flash?'#83c7ff':'#345274');
    lampRight.color.set(flash&&!reducedMotion?'#743849':'#ff8d97');
    barrier.visible=Boolean(pursuit?.barrier&&nearby(pursuit.barrier));
    if(barrier.visible){
      set(barrier,pursuit.barrier);
      barrier.scale.x=pursuit.barrier.halfWidth;
    }
    const wantsTunnel=sceneId==='scene-corridor'&&pursuit?.active&&!tunnelAlreadyMounted;
    if(wantsTunnel&&!undertow)undertow=mountDarkDaysUndertow(group,{mobile});
    if(!wantsTunnel&&undertow){undertow.dispose();undertow=null;}
  }
  function dispose(){
    undertow?.dispose();
    group.removeFromParent();
    geometries.forEach(g=>g.dispose());
    materials.forEach(m=>m.dispose());
  }
  return {update,dispose};
}
