import * as THREE from 'three';

const radius=.33;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,Number.isFinite(n)?n:0));
const material=(color,roughness=.65)=>new THREE.MeshStandardMaterial({color,roughness});
const paint=material('#239b88'), rubber=material('#1e2528',.98), steel=material('#a0bac1',.36), saddle=material('#252e33',.9);
const pipe=new THREE.CylinderGeometry(1,1,1,6);
const shape=new THREE.BoxGeometry(1,1,1);
const tyre=new THREE.TorusGeometry(.3,.032,6,20);
const rim=new THREE.TorusGeometry(.276,.012,4,16);
const axis=new THREE.Vector3(0,1,0);
function tube(parent,a,b,r,finish=paint){
  a=new THREE.Vector3(...a);b=new THREE.Vector3(...b);
  const delta=b.clone().sub(a);
  const m=new THREE.Mesh(pipe,finish);
  m.position.copy(a).addScaledVector(delta,.5);m.scale.set(r,delta.length(),r);
  m.quaternion.setFromUnitVectors(axis,delta.normalize());
  parent.add(m);return m;
}
function wheel(parent,z,name){
  const steering=new THREE.Group();steering.position.set(0,radius,z);steering.name=name;
  parent.add(steering);
  const roll=new THREE.Group();steering.add(roll);
  for(const [geometry,finish] of [[tyre,rubber],[rim,steel]]){
    const m=new THREE.Mesh(geometry,finish);m.rotation.y=Math.PI/2;roll.add(m);
  }
  for(let i=0;i<4;i++){
    const a=i*Math.PI/4,y=Math.cos(a)*.274,z=Math.sin(a)*.274;
    tube(roll,[0,-y,-z],[0,y,z],.004,steel);
  }
  return {steering,roll};
}
export function createActiveFitBike(){
  const root=new THREE.Group();root.name='active-fit-rental-bicycle';
  const rear=wheel(root,-.61,'bike-rear-wheel'), front=wheel(root,.64,'bike-front-wheel');
  const crank=[0,.34,-.13], seat=[0,.86,-.27], head=[0,.78,.45], axle=[0,.33,-.61];
  for(const [a,b,r] of [[crank,seat,.032],[seat,head,.026],[crank,head,.035],[seat,axle,.023],[crank,axle,.025]])
    tube(root,a,b,r);
  const headset=front.steering;
  for(const x of [-.055,.055])tube(headset,[x,0,0],[x,.54,-.15],.025);
  tube(headset,[0,.48,-.13],[0,.7,-.10],.027,steel);
  tube(headset,[-.28,.7,-.10],[.28,.7,-.10],.023,steel);
  for(const x of [-.235,.235])tube(headset,[x-.04,.70,-.10],[x+.04,.70,-.10],.031,rubber);
  const seatMesh=new THREE.Mesh(shape,saddle);
  seatMesh.position.set(0,.93,-.29);seatMesh.scale.set(.18,.075,.28);root.add(seatMesh);
  let angle=0;
  const pedals=new THREE.Group();pedals.position.set(...crank);root.add(pedals);
  for(const sign of [-1,1]){
    tube(pedals,[0,0,0],[sign*.13,sign*.14,0],.015,steel);
    const p=new THREE.Mesh(shape,rubber);p.position.set(sign*.13,sign*.14,0);p.scale.set(.09,.025,.08);pedals.add(p);
  }
  return {root,update({x,y,z,heading,speed,steer,delta}={}){
    if([x,y,z].every(Number.isFinite))root.position.set(x,y,z);
    if(Number.isFinite(heading))root.rotation.y=heading;
    front.steering.rotation.y=clamp(steer,-.48,.48);
    angle=(angle+clamp(speed,-15,15)*clamp(delta,0,.12)/radius)%(Math.PI*2);
    rear.roll.rotation.x=front.roll.rotation.x=angle;
    pedals.rotation.x=angle*.57;
  }};
}
