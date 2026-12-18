import * as T from 'three';
import { box, material, objectiveRing } from './meshes.js';
import { CHESTER_ACTION_POINT } from '../action-opening.js';

const CAR_END=-7.5;
const CAR_START=-12.4;
const CAR_Z=12.3;
const duration=1.9;

/** Off-road pull-up. Nothing adds a traffic agent, changes Jordan's motion or blocks his way. */
export function buildChesterActionScene(root, {offsetZ=0, arriving=false, reduced=false}={}) {
  const group=new T.Group();
  group.name='chester-static-order-arrival';
  group.position.z=offsetZ;
  root.add(group);
  const car=new T.Group();
  // Cinematic exterior prop: no interior, headlight shadows, drive rig or extra renderer.
  const purple=material('#592f68',{metalness:.32,roughness:.42});
  const charcoal=material('#171520',{roughness:.43});
  const glass=material('#635773',{metalness:.28,roughness:.36});
  const lamp=new T.MeshBasicMaterial({color:'#fae2bd'});
  const tail=new T.MeshBasicMaterial({color:'#cf4c77'});
  car.add(box(1.75,.48,3.78,purple,[0,.55,0]),box(1.60,.31,1.72,glass,[0,.929,-.25]),
    box(1.46,.11,1.40,purple,[0,1.07,-.25]));
  const wheels=new T.CylinderGeometry(.29,.29,.18,10);
  for(const side of [-1,1]){
    car.add(box(.50,.12,.055,lamp,[side*.57,.52,1.90]),box(.47,.10,.055,tail,[side*.58,.51,-1.90]));
    for(const z of [-1.19,1.28]){
      const wheel=new T.Mesh(wheels,charcoal);wheel.rotation.z=Math.PI/2;
      wheel.position.set(side*.905,.285,z);car.add(wheel);
    }
  }
  car.name='static-order-sedan';
  car.position.set(CAR_END,0,CAR_Z);
  car.rotation.y=Math.PI/2;
  group.add(car);
  const crew=new T.Group();
  crew.name='static-order-runner';
  crew.position.set(CHESTER_ACTION_POINT.x+.36,0,CHESTER_ACTION_POINT.z+.49);
  group.add(crew);
  const skin=material('#8e543b');
  const coat=material('#855c93');
  const denim=material('#28283a');
  const rubber=material('#402f46');
  const groupPart=(w,h,d,mat,x,y,z)=>crew.add(box(w,h,d,mat,[x,y,z]));
  groupPart(.33,.29,.25,skin,0,1.58,0);
  groupPart(.36,.08,.28,rubber,0,1.74,0);
  groupPart(.44,.55,.27,coat,0,1.12,0);
  for(const side of [-1,1]){
    groupPart(.16,.59,.17,denim,side*.112,.49,0);
    groupPart(.21,.14,.28,rubber,side*.113,.11,.065);
  }
  const arm=new T.Group();arm.position.set(.27,1.35,0);crew.add(arm);
  arm.add(box(.12,.40,.14,coat,[0,-.16,0]),box(.11,.13,.13,skin,[0,-.41,.015]));
  groupPart(.12,.50,.14,coat,-.27,1.12,0);
  const ring=objectiveRing(.62);
  ring.name='static-order-act-marker';
  ring.position.set(CHESTER_ACTION_POINT.x,.021,CHESTER_ACTION_POINT.z);
  group.add(ring);
  let age=arriving&&!reduced?0:duration;
  function update(delta=0){
    age=Math.min(duration+3,age+Math.max(0,Math.min(.10,delta||0)));
    const ratio=Math.min(1,age/duration);
    car.position.x=CAR_START+(CAR_END-CAR_START)*(ratio*ratio*(3-2*ratio));
    crew.visible=ring.visible=ratio>=1;
    if(!reduced)arm.rotation.x=ratio===1?-Math.sin(Math.min(1,(age-duration)/.9)*Math.PI)*.46:0;
  }
  update();
  return {group,update,ready:()=>age>=duration,
    snapshot:()=>({x:car.position.x,z:car.position.z+offsetZ,actor:crew.visible,ready:age>=duration}),
  };
}
