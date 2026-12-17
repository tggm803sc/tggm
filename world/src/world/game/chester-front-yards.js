/** Shared front-yard dressing in surveyed gameplay metres, not duplicated
 * house-local transforms. Visual and walking footprints use the same plan. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { box } from './meshes.js';
import { batchStaticScene } from './static-batch.js';
import { HOUSES, chesterResidentialLot } from '../life/neighborhood.js';
import { buildChesterNpcVehicle, CHESTER_FLEET_SPECS } from './chester-traffic-fleet.js';

const paint=(color,roughness=.65,metalness=.08)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
const dark=paint('#3f4440'), bin=paint('#324741'), steel=paint('#87918c',.37,.65);
const board=paint('#c4d6d7',.28,.14), rim=paint('#aa5033',.46,.28), white=paint('#ece0ca');
const glass=new THREE.MeshStandardMaterial({color:'#ffe8c2',emissive:'#ffbc70',emissiveIntensity:1.15,roughness:.52});
const solidBox=(id,x,z,w,d,maxY)=>({minX:x-w*.5,maxX:x+w*.5,minZ:z-d*.5,maxZ:z+d*.5,minY:0,maxY,tag:'chester-yard:'+id});

export function chesterFrontYardPlan() {
  return HOUSES.flatMap((row,index)=>{
    const {front,facesNorth,roadEdge,drive}=chesterResidentialLot(row);
    const toward=facesNorth?-1:1, streetGap=Math.abs(roadEdge-front);
    const porch=[{id:'porch-'+row.id,kind:'porch',x:row.x-1.40*toward,z:front+toward*(row.player?.34:.24),toward}];
    if(row.player) return [...porch,
      {id:'mailbox-stackhouse',kind:'mailbox',x:-9.22,z:roadEdge-4.35,toward},
      {id:'cart-stackhouse',kind:'cart',x:15.34,z:-3.88,toward},
      {id:'hoop-stackhouse',kind:'hoop',x:9.81,z:-7.82,toward,face:1,backset:.44}];
    const side=Math.sign(drive.x-row.x)||1;
    // Park deep into private paving, before any porch apron. The remaining
    // driveway is clear from the curb; fleet envelopes describe real tyres.
    const kind=['sedan','suv','pickup','sedan','pickup','suv'][index-1];
    const z=front+toward*Math.min(8.7,streetGap-7.0);
    const accents=[{id:'parked-'+row.id,kind:'parked',vehicle:kind,
      x:drive.x+(drive.width*.5+1.35)*side,driveEdge:drive.x+drive.width*.5*side,z,toward,color:['#847262','#395466','#855242','#6c7661','#797d83','#456875'][index-1]},
      {id:'cart-'+row.id,kind:'cart',x:drive.x+(drive.width*.5+.65)*side,z:front+toward*4.38,toward}];
    if ([1,2,4].includes(index)) accents.push({id:'hoop-'+row.id,kind:'hoop',
      x:drive.x-(drive.width*.5+.81)*side,z:front+toward*12.45,toward,face:side});
    return [...porch,...accents];
  });
}
const stand=(group,material,w,h,d,x,y,z,r=.04)=>{
  const m=new THREE.Mesh(new RoundedBoxGeometry(w,h,d,1,r),material);
  m.position.set(x,y,z);group.add(m);return m;
};

export function buildChesterFrontYards({batch=true}={}){
  const root=new THREE.Group();root.name='chester-front-yard-details';
  const colliders=[];
  const padMat=paint('#b1aea3',.89,.01);
  for(const item of chesterFrontYardPlan()){
    const {x,z,toward,id,kind}=item;
    if (kind==='parked') {
      const v=CHESTER_FLEET_SPECS[item.vehicle];
      const car=buildChesterNpcVehicle({id:'chester-yard-'+id,kind:item.vehicle,color:item.color});
      car.position.set(x,.063,z);car.rotation.y=toward===1?0:Math.PI;
      const span=Math.abs(x-item.driveEdge)+1.36,side=Math.sign(x-item.driveEdge);
      const pad=box(span,.062,v.halfLength*2+.91,padMat,[item.driveEdge+side*(span*.5-.037),.031,z]);
      pad.name='chester-yard-pad-'+id;
      root.add(pad,car);
      colliders.push(solidBox(id,x,z,v.halfWidth*2+.10,v.halfLength*2+.13,v.height+.07));
      continue;
    }
    const g=new THREE.Group();g.name='chester-yard-'+id;g.position.set(x,0,z);root.add(g);
    if (kind==='porch'){
      g.rotation.y=toward<0?Math.PI:0;
      stand(g,dark,.15,.36,.071,0,1.91,0,.018);
      g.add(box(.26,.041,.24,dark,[0,2.071,.12]),box(.23,.036,.23,dark,[0,1.747,.12]));
      g.add(box(.177,.254,.168,glass,[0,1.90,.12]));
      for(const a of [-1,1]) for(const b of [-1,1]) g.add(box(.021,.283,.023,dark,[a*.095,1.902,.12+b*.087]));
    } else if(kind==='cart'){
      stand(g,bin,.58,.79,.61,0,.466,0,.054);
      stand(g,dark,.64,.087,.64,0,.892,-.006,.025);
      g.add(box(.43,.044,.068,bin,[0,.929,-.26]));
      for(const a of [-1,1]){
        const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.104,.104,.061,9),dark);
        wheel.rotation.z=Math.PI*.5;wheel.position.set(a*.285,.105,-.208);g.add(wheel);
      }
      colliders.push(solidBox(id,x,z,.69,.68,.96));
    } else if(kind==='mailbox'){
      g.add(box(.122,.94,.122,paint('#8b7460'),[0,.47,0]));
      stand(g,dark,.36,.25,.55,0,1.064,0,.082);
      g.add(box(.026,.168,.055,rim,[.188,1.176,0]),box(.028,.048,.132,rim,[.188,1.257,.05]));
      colliders.push(solidBox(id,x,z,.40,.61,1.28));
    } else {
      g.rotation.y=item.face*Math.PI*.5;
      const arm=item.backset??0;
      g.add(box(.40,.095,.39,steel,[0,.047,0]),box(.097,2.85,.097,dark,[0,1.44,0]),
        box(.082,.082,.57+arm,dark,[0,2.78,.23+arm*.5]),box(.97,.56,.058,board,[0,2.92,.47+arm]),
        box(.36,.025,.014,white,[0,2.91,.507+arm]),box(.024,.19,.014,white,[-.18,2.81,.507+arm]),
        box(.024,.19,.014,white,[.18,2.81,.507+arm]));
      const ring=new THREE.Mesh(new THREE.TorusGeometry(.213,.017,7,18),rim);
      ring.name=id+'-rim';ring.rotation.x=Math.PI*.5;ring.position.set(0,2.75,.71+arm);g.add(ring);
      const net=[];
      for(let n=0;n<10;n++){
        const a=n*Math.PI*.2,b=a+Math.PI*.21;
        net.push(Math.cos(a)*.211,2.74,.71+arm+Math.sin(a)*.211,Math.cos(b)*.134,2.50,.71+arm+Math.sin(b)*.134);
        net.push(Math.cos(a)*.211,2.74,.71+arm+Math.sin(a)*.211,Math.cos(b-.42)*.134,2.50,.71+arm+Math.sin(b-.42)*.134);
      }
      g.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(net,3)),
        new THREE.LineBasicMaterial({color:'#f0e6d0'})));
      colliders.push(solidBox(id,x,z,.42,.42,2.4));
    }
  }
  const budget=batch?batchStaticScene(root,{mergeNamed:true}):null;
  return {root,colliders,budget};
}
