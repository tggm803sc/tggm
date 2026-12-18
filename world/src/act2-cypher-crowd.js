import { Group } from 'three';
import { createCrowd } from './world/game/crowd-figures.js';

const bounded=(n,a,b)=>Math.max(a,Math.min(b,Number(n)||0));

/** Physical street actors run on the same renderer as the city, never a second GPU context. */
export function cypherCrowdPose(index,seconds,hype,{reduced=false,opponent=false}={}) {
  if(reduced)return {step:0,turn:0,bounce:0};
  const response=bounded(hype/100,0,1);
  const phase=seconds*(opponent?5:8)+index*1.04;
  return {
    step:Math.sin(phase*.52)*(.012+.032*response),
    turn:Math.sin(phase*.75)*(.016+.09*response),
    bounce:Math.pow(Math.max(0,Math.sin(phase)),1.6)*(.008+.19*response**2),
  };
}

export function mountCypherCrowd({root,spot,mobile=false,reduced=false,ground,dispose}) {
  if(!root?.isObject3D||![spot?.x,spot?.z].every(Number.isFinite))return null;
  // Leave the ring in place but get its close-up radio sign out of the
  // crowd shot. The original affordance is restored on every exit.
  const sign=root.getObjectByName('act2-cypher-'+(spot.markerId||spot.id))?.getObjectByName('act2-cypher-sign');
  const signWasVisible=sign?.visible;
  if(sign)sign.visible=false;
  const group=new Group();
  group.name='cypher-street-plaza-live-crowd';
  const count=mobile?4:7;
  const crowd=createCrowd({count,seed:spot.id==='charlotte'?84:91,
    coats:['#dab260','#583e65','#466767','#77584e','#85465b','#3a5769','#405738']});
  crowd.addTo(group);
  root.add(group);
  crowd.setVisible(count);
  const east=spot.id==='charlotte';
  const custom=Number.isFinite(spot.azimuth);
  const F=custom?{x:Math.sin(spot.azimuth),z:Math.cos(spot.azimuth)}:east?{x:1,z:0}:{x:0,z:1};
  const R=custom?{x:F.z,z:-F.x}:east?{x:0,z:1}:{x:1,z:0};
  const points=(mobile?[[.35,1.35],[-.98,2.19],[0,2.57],[1.05,2.18]]
    :[[.35,1.35],[-1.78,2.05],[-.98,2.55],[-.14,2.78],[.71,2.65],[1.51,2.27],[2.02,1.7]])
    .map(([side,ahead])=>({x:spot.x+R.x*side+F.x*ahead,z:spot.z+R.z*side+F.z*ahead}));
  const groundY=(x,z)=>ground?.(x,z)??(spot.groundY??(east ? .03 : .08));
  const floor=groundY(spot.x,spot.z);
  const floors=points.map(p=>groundY(p.x,p.z));
  let time=0, level=0, target=0, playing=false, open=true, lastBounce=0;
  function draw(){
    let peak=0;
    for(let i=0;i<points.length;i++){
      const p=points[i];
      const pose=cypherCrowdPose(i,time,i===0&&playing?Math.max(44,level):level,{reduced,opponent:i===0});
      const x=p.x+R.x*pose.step,z=p.z+R.z*pose.step;
      peak=Math.max(peak,pose.bounce);
      crowd.place(i,{x,z,heading:Math.atan2(spot.x-x,spot.z-z)+pose.turn,lift:floors[i]+pose.bounce});
    }
    crowd.flush();
    lastBounce=peak;
  }
  draw();
  return {
    react({playerMeters,opponentMeters,stage}={}){
      playing=stage==='opponent';
      target=bounded((playing?opponentMeters:playerMeters)?.crowd,0,100);
    },
    update(camera,dt){
      if(!open||!camera)return false;
      const step=bounded(dt,0,.12);
      time+=step;
      level+=(target-level)*Math.min(1,step*8);
      if(!reduced)draw();
      // Frame the freestanding city actors above the lower live controls.
      const portrait=camera.aspect<1;
      const distance=portrait?3.85:3.4;
      camera.position.set(spot.x-F.x*distance+R.x*.22,floor+2.25,spot.z-F.z*distance+R.z*.22);
      camera.lookAt(spot.x+F.x*1.4,floor+(portrait?-.14:.38),spot.z+F.z*1.4);
      return true;
    },
    snapshot(){return {count,meshCount:crowd.meshes.length,target,level,moving:!reduced,bounce:lastBounce};},
    close(){
      if(!open)return;
      open=false;
      group.removeFromParent();
      if(sign)sign.visible=signWasVisible;
      if(dispose)dispose(group);
      else for(const mesh of crowd.meshes){mesh.geometry.dispose();mesh.material.dispose();mesh.dispose?.();}
    },
  };
}
