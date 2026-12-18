import * as THREE from 'three';
import { crewMeetOpen, crewMeetRival } from '../crew-night-meets.js';
import { buildChesterNpcVehicle, syncChesterNpcLamps } from './chester-traffic-fleet.js';
import { readableSignMaterial } from './meshes.js';
import { buildVehicle } from './vehicle-factory.js';
import { createCrowd } from './crowd-figures.js';
import { batchStaticScene } from './static-batch.js';
import { openVehicleDoor, updateVehicleDoors } from './vehicle-doors.js';

const dot = (x,y,z) => new THREE.Vector3(x,y,z);
const mat = (color, roughness=.72) => new THREE.MeshStandardMaterial({color,roughness});
const lowGlow = color => new THREE.MeshBasicMaterial({color,toneMapped:false});
const neon = ['#c272ff','#41d8f8','#ff9070','#6ef4ba','#cdd86b'];
function box(root, name, w, h, d, x, y, z, material) {
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
  mesh.name=name;mesh.position.set(x,y,z);root.add(mesh);return mesh;
}
export function mountCrewMeet(info, spot, {mobile=false,reduced=false,initialHour}={}) {
  if (!info?.root || !spot) return null;
  const holder=new THREE.Group();
  holder.name='crew-meet-'+spot.id;
  holder.position.set(spot.x,0,spot.z);
  holder.rotation.y=spot.heading;
  info.root.add(holder);
  const speakerPoint=dot(-8.2,.08,-3.7).applyAxisAngle(dot(0,1,0),spot.heading).add(holder.position);
  const crowdGuests=[];
  let crowd=null;
  const glowMeshes=[];
  let beds=null, built=false, visible=false, clock=0, nod=0, lit=false, activeHood=null;
  const source={id:spot.id+'-speaker',label:'Night meet speakers',zone:'court',radius:1.45,range:16,
    x:speakerPoint.x,z:speakerPoint.z,setPlaying(v){lit=visible&&!!v;}};
  function build() {
    const deck=spot.id==='uptown-deck';
    const metal=mat('#282838'), brush=mat('#8b9199',.36), black=mat('#161522'), asphalt=mat('#292735');
    const strip=lowGlow(spot.theme);
    const deckY=.04;
    if (!deck) {
      box(holder,'chester-yard asphalt',23,.085,13.4,0,-.003,.6,asphalt);
      box(holder,'chester-yard access',4.6,.068,9,-8.4,-.014,11.4,asphalt);
    }
    // The existing Park & Ride apron is the in-world Uptown deck location;
    // keep its live access and opposite row of parked NPC cars untouched.
    for(const sign of [-1,1]){
      box(holder,'meet bollard',.16,1.2,.16,sign*10.1,.6,-5.9,metal);
      box(holder,'bollard light',.21,.12,.21,sign*10.1,1.17,-5.9,strip);
    }
    const board=new THREE.Mesh(new THREE.PlaneGeometry(6,1.03),readableSignMaterial(spot.label.toUpperCase()+'\nAFTER DARK · MOTOR CLUB',
      {bg:'#211b30',fg:spot.theme,width:640,height:110}));
    board.name='meet entry sign';
    board.position.set(0,2.75,-5.9);holder.add(board);
    box(holder,'meet sign header',6,.07,.08,0,3.35,-5.94,strip);
    const parking=deck ? [-2.8,2.2,7.5] : [-8.4,-4.2,0,4.2,8.4];
    const slots=mobile && !deck ? parking.filter((_,i)=>i!==1 && i!==3) : parking;
    for(const [i,x] of slots.entries()) {
      const rival=crewMeetRival(spot.id,i);
      const material=lowGlow(neon[i % neon.length]);
      const whereZ=deck?-.3:-3.65;
      let car;
      const hero=i===Math.floor(slots.length/2);
      if (hero && !mobile) {
        car=buildVehicle((i%2)?'muscle-car':'sports-coupe',{paint:rival.paint,rim:'bright-machined'});
        openVehicleDoor(car,'hood');
        activeHood=car;
        // Engine top is owned by the bay, not the hinged lid.
        box(car,'meet open-hood engine',.77,.21,.59,0,.69,1.63,brush);
        box(car,'meet open-hood manifold',.49,.12,.48,0,.84,1.60,metal);
      } else {
        car=buildChesterNpcVehicle({kind:['sedan','pickup','cruiser','suv'][i%4],color:rival.paint,halfLength:2.06});
        syncChesterNpcLamps(car,{night:true});
      }
      car.position.set(x,deckY,whereZ);holder.add(car);
      for(const sign of [-1,1]){
        const glow=box(holder,'meet neon',.09,.025,3.15,x+sign*.91,.19,whereZ,material);
        glowMeshes.push(glow);
      }
      box(holder,'exhibition bay stripe',.06,.016,4.3,x-1.55,.057,whereZ,strip);
    }
    const tower=mat('#20222c'), speakerLight=lowGlow('#3f4555');
    box(holder,'meet speaker cabinet',.75,1.46,.57,-8.2,.8,-3.7,tower);
    box(holder,'meet speaker cabinet',.75,1.46,.57,-7.33,.8,-3.7,tower);
    beds=new THREE.InstancedMesh(new THREE.CylinderGeometry(.22,.22,.08,12),black,8);
    const stamp=new THREE.Object3D();
    for(let i=0;i<8;i++) {
      stamp.rotation.x=Math.PI/2;
      stamp.position.set(-8.2+Math.floor(i/4)*.87,.29+(i%4)*.34,-3.382);
      stamp.updateMatrix();beds.setMatrixAt(i,stamp.matrix);
    }
    beds.name='3D speaker woofers';holder.add(beds);
    box(holder,'speaker status LED',1.64,.025,.038,-7.78,1.49,-3.39,speakerLight);
    const crowdCount=mobile?6:12;
    // Existing sculpted 3D crowd LOD, including shoes, clothed arms, facial
    // features and distinct hairstyles. One batch per material, not sprites.
    crowd=createCrowd({ count:crowdCount, seed:deck?17:28 }).addTo(holder);
    for(let i=0;i<crowdCount;i++){
      const side=i%2?-1:1;
      const x=side*(6.5+(i%3)*.74), z=1.5+Math.floor(i/3)*1.03;
      crowdGuests.push({ x,z,heading:Math.atan2(-x,-4-z),lift:.03 });
      crowd.place(i,crowdGuests.at(-1));
    }
    crowd.setVisible(crowdCount);crowd.flush();
    holder.userData.speakerLight=speakerLight;
    if(mobile) batchStaticScene(holder,{mergeNamed:true,
      keepNames:['meet neon','3D speaker woofers','speaker status LED','meet entry sign']});
  }
  function update(delta,{hour,focus}={}) {
    visible=crewMeetOpen(hour)&&(!focus||Math.hypot(focus.x-spot.x,focus.z-spot.z)<(mobile?33:52));
    if(visible&&!built){build();built=true;updateVehicleDoors(activeHood,.25);}
    holder.visible=visible;
    if(!built||!visible)return;
    updateVehicleDoors(activeHood,delta);
    clock+=Math.max(0,Math.min(.1,delta||0));
    const pulse=reduced||mobile?0:.006*Math.sin(clock*4);
    for(const [i,light] of glowMeshes.entries()) light.position.y=.19+pulse*(i%2?1:-1);
    if(!reduced&&!mobile&&clock-nod>.13&&crowd){
      nod=clock;
      for(const [i,guest] of crowdGuests.entries()) crowd.place(i,{...guest,
        heading:guest.heading+.11*Math.sin(clock*2.3+i),lift:guest.lift});
      crowd.flush();
    }
    if(beds) beds.scale.z=lit&&!reduced ? 1+.004*Math.sin(clock*12):1;
    holder.userData.speakerLight.color.set(lit?'#8affc8':'#3f4555');
  }
  const zones=info.map?.zones;
  if(Array.isArray(zones)) info.map={...info.map,zones:[...zones,{x:spot.x,z:spot.z,r:2.4,label:spot.label+' · Opens 8 PM'}]};
  holder.visible=false;
  if(Number.isFinite(initialHour))update(0,{hour:initialHour,focus:{x:Infinity,z:Infinity}});
  return { spot,root:holder,source,update,get open(){return visible;} };
}
