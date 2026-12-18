/** Art-only short hinge paths and radio-reactive components. Motion, controls
 * and ownership stay in the game's existing vehicle/session layers. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const mat=(color,roughness=.55,metalness=.08)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
function piece(parent,geometry,material,x,y,z,name){
 const mesh=new THREE.Mesh(geometry,material);
 mesh.position.set(x,y,z);
 if(name)mesh.name=name;
 parent.add(mesh);
 return mesh;
}
const shell=(parent,w,h,d,x,y,z,m,name)=>piece(parent,new RoundedBoxGeometry(w,h,d,1,Math.min(.024,w/4,h/4,d/4)),m,x,y,z,name);

export function hingePanel(parent,parts,{id,y,z,sign,openAngle=.85,axis='x'}){
 const pivot=new THREE.Group();pivot.name='vehicle-panel-'+id;pivot.position.set(0,y,z);
 parent.add(pivot);
 // Existing geometry is built in parent coordinates. Keep the same closed
 // surface and UVs by reparenting without altering its world-space pose.
 for(const part of parts){
  pivot.add(part);part.position.y-=y;part.position.z-=z;
 }
 return {group:pivot,sign,openAngle,axis};
}

/** A fixed engine bay never rotates with its lid. Dimensions are base-body
 * metres before class scaling, so these parts stay inside their own hull. */
export function buildVehicleEngineBay(parent,{z,y,width,depth}){
 const group=new THREE.Group();group.name='vehicle-engine-bay';group.position.set(0,y,z);group.visible=false;
 const metal=mat('#606b74',.43,.65), black=mat('#191d22',.78), warm=mat('#a04630',.49,.33);
 shell(group,width,.028,depth,0,.008,0,black,'engine-undertray');
 shell(group,width*.56,.125,depth*.61,-width*.08,.084,-depth*.035,metal,'engine-short-block');
 shell(group,width*.41,.042,depth*.54,-width*.08,.163,-depth*.035,black,'engine-cam-cover');
 const ribs=[];
 for(let i=0;i<5;i++)ribs.push(new THREE.BoxGeometry(width*.027,.012,depth*.44).translate(width*(-.23+i*.075),.191,-depth*.035));
 const fins=mergeGeometries(ribs);
 ribs.forEach(g=>g.dispose());
 piece(group,fins,metal,0,0,0,'engine-cover-ribs');
 shell(group,width*.29,.11,depth*.33,width*.307,.066,-depth*.23,black,'engine-battery');
 shell(group,width*.075,.028,depth*.07,width*.36,.133,-depth*.27,warm,'engine-positive-terminal');
 shell(group,width*.84,.072,.040,0,.055,depth*.435,metal,'engine-radiator');
 const hose=new THREE.CatmullRomCurve3([[.14,.112,.03],[.238,.134,.022],[.31,.108,.29],[.39,.072,.36]]
  .map(([x,y,z])=>new THREE.Vector3(x*width,y,z*depth)));
 piece(group,new THREE.TubeGeometry(hose,12,.019,6,false),black,0,0,0,'engine-coolant-hose');
 parent.add(group);return group;
}

export function buildVehicleSubwooferBay(parent,{z,y,width,radius,depth,towardUp=false}){
 const group=new THREE.Group();group.name='vehicle-subwoofer-bay';group.position.set(0,y,z);group.visible=false;
 const angle=towardUp?Math.PI/2:0;
 group.rotation.x=angle;
 const carpet=mat('#25242d',.94),rubber=mat('#10141a',.83),carbon=mat('#303946',.65,.25);
 const metal=mat('#778892',.39,.55);
 const light=mat('#704327',.45,.35);
 light.emissive.set('#db8d44');light.emissiveIntensity=.15;
 shell(group,width,radius*2.3,depth,0,0,-depth*.14,carpet,'subwoofer-carpet-enclosure');
 const cones=[];
 for(const x of [-width*.255,width*.255]){
  piece(group,new THREE.TorusGeometry(radius,.014,6,24),metal,x,0,-depth*.67,'subwoofer-basket');
  piece(group,new THREE.TorusGeometry(radius*.83,.015,6,24),rubber,x,0,-depth*.685,'subwoofer-surround');
  const moving=new THREE.Group();moving.name='subwoofer-moving-cone';moving.position.set(x,0,-depth*.69);group.add(moving);
  const cone=piece(moving,new THREE.CylinderGeometry(radius*.49,radius*.81,.044,24),carbon,0,0,.014);
  cone.rotation.x=-Math.PI/2;
  const cap=piece(moving,new THREE.SphereGeometry(radius*.42,12,6),blackCap(),0,0,-.007);
  cap.scale.set(1,1,.38);
  cones.push(moving);
 }
 shell(group,width*.36,.017,.017,0,-radius*.91,-depth*.69,light,'subwoofer-signal-strip');
 parent.add(group);return {group,cones,light};
}
const blackCap=()=>mat('#141923',.53,.14);

/** Expose the whole effect without audio feedback or visual-loudness fraud:
 * an absent/paused source supplies zero. Mobile/reduced-motion can disable
 * cone pulses while keeping the parked compartments viewable. */
export function updateVehicleShowcase(mesh,{dt=0,bass=0,enabled=true}={}){
 const data=mesh?.userData;
 const rig=data?.showcase;
 if(!rig)return false;
 const records=data.doorController?.states;
 if(rig.engine)rig.engine.visible=(records?.get('hood')?.open??0)>.035;
 if(!rig.subwoofer)return true;
 const {group,cones,light}=rig.subwoofer;
 group.visible=(records?.get('trunk')?.open??0)>.035;
 const sample=Number.isFinite(bass)?Math.min(1,Math.max(0,bass)):0;
 const seconds=Number.isFinite(dt)?Math.min(.1,Math.max(0,dt)):0;
 const target=enabled&&group.visible?sample:0;
 rig.bass=enabled&&group.visible?THREE.MathUtils.lerp(rig.bass??0,target,1-Math.exp(-28*seconds)):0;
 for(const cone of cones)cone.position.z=rig.coneRest-rig.bass*.024;
 light.emissiveIntensity=.15+.78*rig.bass;
 return true;
}
export function installVehicleShowcase(mesh,engine,subwoofer){
 mesh.userData.showcase={engine,subwoofer,bass:0,coneRest:subwoofer?.cones[0].position.z??0};
}

/** A stitched rim seam plus two tactile spoke-mounted controls, kept local
 * to the true wheel pivot and facing the driver, not the windscreen. */
export function addCockpitWheelDetails(wheel,radius,{color='#c49159'}={}){
 const thread=mat(color,.76,.14),switchMat=mat('#161b22',.61),mark=mat('#bcc6cc',.42,.22);
 const stitch=piece(wheel,new THREE.TorusGeometry(radius*.964,.0025,4,34),thread,0,0,-.018,'cockpit-rim-stitch');
 stitch.castShadow=false;
 const blanks=[];
 for(const side of [-1,1]){
  shell(wheel,.056,.030,.012,side*radius*.52,0,-.025,switchMat,'cockpit-spoke-controls');
  for(let n=0;n<3;n++)blanks.push(new THREE.BoxGeometry(.009,.003,.003).translate(side*radius*.52+(n-1)*.014,.002,-.0325));
 }
 const symbols=mergeGeometries(blanks);blanks.forEach(g=>g.dispose());
 piece(wheel,symbols,mark,0,0,0,'cockpit-spoke-markings');
}
