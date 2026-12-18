/** Cheap, original ambient traffic shells. No controls, physics, AI, pursuit
 * equipment or remote assets. Local +Z is the nose; y=0 is tyre contact. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { vehiclePaint } from './vehicle-finish.js';

const immutable=Object.freeze;
export const CHESTER_FLEET_SPECS=immutable({
 sedan:immutable({kind:'sedan',color:'#415a71',halfLength:2.16,halfWidth:.94,height:1.42}),
 pickup:immutable({kind:'pickup',color:'#784c37',halfLength:2.47,halfWidth:1.01,height:1.75}),
 suv:immutable({kind:'suv',color:'#566453',halfLength:2.29,halfWidth:1.00,height:1.72}),
 cruiser:immutable({kind:'cruiser',color:'#354351',halfLength:2.26,halfWidth:.96,height:1.51}),
 van:immutable({kind:'van',color:'#bbac91',halfLength:2.55,halfWidth:1.02,height:2.25}),
});
const ALIASES=immutable({saloon:'sedan',estate:'suv',patrol:'cruiser',delivery:'van'});
const FAMILY=Object.keys(CHESTER_FLEET_SPECS);
const resolve=k=>FAMILY.includes(k)?k:Object.hasOwn(ALIASES,k)?ALIASES[k]:'sedan';
const standard=(color,roughness=.67,metalness=.08)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
const paint=(hex,detail)=>detail==='low' ? standard(hex,.40,.32) :
 vehiclePaint(hex,{roughness:.34,metalness:.40,clearcoat:.65,clearcoatRoughness:.12,envMapIntensity:1.24});
const COMMON=immutable({
 glass:standard('#314753',.31,.18),
 rubber:standard('#171c1e',.95,0),
 rim:standard('#879194',.40,.52),
 graphite:standard('#2b3438',.78,.08),
 tint:standard('#44545f',.64,.17),
 cream:standard('#c2bfb0',.63,.15),
 taxiAmber:standard('#946a3e',.60,.14),
 patrolSlate:standard('#667482',.58,.17),
});
const SHAPES=immutable({
 sedan:immutable({belt:.675,wheelbase:.655,tyre:.322,hood:.45,boot:-.52,cabWidth:.87,cabRear:-.57,roofRear:-.37,roofFront:.18,cabFront:.49}),
 cruiser:immutable({belt:.676,wheelbase:.67,tyre:.330,hood:.49,boot:-.55,cabWidth:.86,cabRear:-.55,roofRear:-.31,roofFront:.16,cabFront:.49}),
 pickup:immutable({belt:.628,wheelbase:.655,tyre:.36,hood:.40,boot:-.34,cabWidth:.89,cabRear:-.34,roofRear:-.29,roofFront:.18,cabFront:.43}),
 suv:immutable({belt:.633,wheelbase:.665,tyre:.351,hood:.58,boot:-.87,cabWidth:.90,cabRear:-.91,roofRear:-.85,roofFront:.322,cabFront:.617}),
 van:immutable({belt:.478,wheelbase:.638,tyre:.36,hood:.54,boot:-.90,cabWidth:.93,cabRear:-.93,roofRear:-.91,roofFront:.43,cabFront:.70}),
});

// Sleek faceted coachwork instead of stacking boxes. Stations from rear to
// nose specify [z, half-width, bottom, shoulder], in scaled shape coordinates.
function loft(stations,w,h,l){
 const pos=[],uv=[],indices=[];
 const R=[
  [-.81,0],[.81,0],[.992,.16],[1,.69],[.89,.94],[.70,1],[-.70,1],[-.89,.94],[-1,.69],[-.992,.16],
 ];
 for(const [j,[z,width,lo,hi]] of stations.entries()){
  for(const [i,[x,y]] of R.entries()){
   pos.push(x*width*w,(lo+y*(hi-lo))*h,z*l);
   uv.push(i/(R.length-1),j/(stations.length-1));
   if(j){
    const edge=(i+1)%R.length, a=(j-1)*R.length+i, b=(j-1)*R.length+edge;
    const c=j*R.length+i,d=j*R.length+edge;
    indices.push(a,b,d,a,d,c);
   }
  }
 }
 for(let i=1;i<R.length-1;i++){
  const last=(stations.length-1)*R.length;
  indices.push(0,i+1,i,last,last+i,last+i+1);
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
 g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 g.setIndex(indices);g.computeVertexNormals();return g;
}

function shop(group,w,h,l,paintMaterial,detail='high'){
 const batches=new Map();
 const bakedTrim=detail==='low'?new THREE.MeshStandardMaterial({roughness:.59,metalness:.13,vertexColors:true}):null;
 function part(g,m,x=0,y=0,z=0,rx=0,ry=0,rz=0){
  g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
  if(g.index){const before=g;g=g.toNonIndexed();before.dispose();}
  // Mobile fleet keeps a separate coachwork material so every body can
  // still be resprayed. Opaque glass/trim/tyres share one baked-color draw.
  const key=bakedTrim&&m!==paintMaterial?bakedTrim:m;
  if(key===bakedTrim){
   const colors=new Float32Array(g.attributes.position.count*3);
   for(let i=0;i<colors.length;i+=3)m.color.toArray(colors,i);
   g.setAttribute('color',new THREE.BufferAttribute(colors,3));
  }
  if(!batches.has(key))batches.set(key,[]);
  batches.get(key).push(g);
 }
 const box=(width,height,length,m,x,y,z,ry=0,rz=0)=>
  part(new THREE.BoxGeometry(width,height,length),m,x,y,z,0,ry,rz);
 const tint=(stations,m=paintMaterial)=>part(loft(stations,w,h,l),m);
 function commit(){
  for(const [m,list] of batches){
   const g=list.length===1?list[0]:mergeGeometries(list);
   if(list.length>1)list.forEach(p=>p.dispose());
   const mesh=new THREE.Mesh(g,m);
   mesh.receiveShadow=true;mesh.castShadow=m===paintMaterial;
   mesh.name=m===paintMaterial?'chester-fleet-coachwork':'chester-fleet-fixed-trim';
   group.add(mesh);
  }
 }
 return {part,box,tint,commit};
}
function cabin(f,kind,shape,w,h,l,finish){
 const {glass,graphite,rim,tint,cream,taxiAmber,patrolSlate}=COMMON;
 const {box,tint:body}=f;
 const belt=shape.belt, rounded=kind==='sedan'||kind==='cruiser';
 const roof=kind==='cruiser'?.915:.965, glassRoof=roof-.044;
 const front=shape.cabFront,rear=shape.cabRear,rf=shape.roofFront,rr=shape.roofRear;
 body([[rear,shape.cabWidth,belt-.019,belt+.016],[rr,shape.cabWidth*.90,belt,glassRoof],
  [rf,shape.cabWidth*.90,belt,glassRoof],[front,shape.cabWidth,belt-.019,belt+.015]],glass);
 body([[rr-.006,.72,glassRoof-.003,roof-.019],[rr+.08,.784,glassRoof-.003,roof],
  [rf-.06,.77,glassRoof-.003,roof],[rf+.025,.66,glassRoof-.003,roof-.021]]);
 for(const side of [-1,1]){
  // Slender door seams and posts are modelled rather than painted on windows.
  for(const q of kind==='van'?[.09,.51]:(rounded?[-.20,.01]:[-.47,-.11,.23])){
   if(q<rr||q>rf)continue;
   box(.039,(glassRoof-belt)*h*.91,.060,graphite,w*shape.cabWidth*.903*side,(belt+glassRoof)*h/2,q*l);
  }
  const z=(front-.027)*l;
  box(.133,.042,.101,graphite,side*w*.906,(belt+.016)*h,z);
  box(.157,.090,.128,finish,side*(w-.081),(belt+.047)*h,z);
  for(const q of rounded?[-.42,.18]:kind==='pickup'?[-.16,.20]:[-.51,.15]){
   box(.025,.039,.133,rim,side*w*.971,(belt-.100)*h,q*l);
  }
  if(kind==='suv'){
   box(.060,.054,l*1.04,graphite,side*w*.585,roof*h,(rr+rf)*l/2);
   for(const q of [-.57,.31])box(.044,.080,.11,rim,side*w*.585,(roof-.02)*h,q*l);
  }
  if(kind==='cruiser'){
   // No real department insignia or emergency behavior: neutral livery and
   // an unlit amber-tinted roof pod like a parked patrol/road-service shell.
   box(.021,h*.202,l*.92,cream,side*w*.974,h*.474,-l*.085);
   box(.032,h*.020,l*1.03,patrolSlate,side*w*.985,h*.483,-l*.08);
   box(.024,h*.102,l*.075,graphite,side*w*.985,h*.470,-l*.20);
  }
 }
 if(kind==='cruiser'){
  box(w*1.30,h*.037,l*.16,graphite,0,h*.931,-l*.074);
  box(w*1.15,h*.041,l*.126,taxiAmber,0,h*.970,-l*.070);
  box(w*.14,h*.045,l*.128,patrolSlate,0,h*.973,-l*.070);
 }
 if(kind==='van'){
  // Painted cargo roof and cargo doors behind the glazed seats. Side windows
  // are not stretched through the cargo area.
  body([[-.925,.874,belt-.04,roof-.07],[-.83,.94,belt-.04,roof],
   [-.16,.934,belt-.04,roof],[.048,.87,belt-.04,roof-.01]]);
  for(const side of [-1,1]){
   box(.027,h*.323,l*.73,finish,w*.939*side,h*.635,-l*.42);
   box(.026,h*.041,l*.74,tint,w*.959*side,h*.543,-l*.425);
   box(.027,h*.212,l*.013,graphite,w*.963*side,h*.669,-l*.047);
  }
  box(w*.025,h*.470,.021,graphite,0,h*.686,-l*.930);
  for(const side of [-1,1])box(w*.118,h*.016,.039,rim,side*w*.128,h*.653,-l*.943);
 }
}
function shell(f,kind,s,w,h,l,finish,detail){
 const {box,tint,part}=f;
 const {graphite,rim,rubber,tint:darkTrim}=COMMON;
 const isPickup=kind==='pickup', isVan=kind==='van', isBox=isPickup||kind==='suv'||isVan;
 const bodyLow=Math.max(.31/h,.226);
 const nose=s.belt-(isBox?.077:.124);
 const rearHeight=isPickup?s.belt-.234:s.belt-.014;
 tint([[-.982,.866,bodyLow+.062,rearHeight-.017],[-.892,.966,bodyLow+.014,rearHeight],
  [isPickup?-.40:-.56,.987,bodyLow,isPickup?rearHeight:s.belt],[isPickup?-.31:-.35,1,bodyLow,s.belt],
  [.35,.997,bodyLow,s.belt],[.67,.98,bodyLow+.012,s.belt-(isBox?.027:.046)], [.862,.955,bodyLow+.025,nose+.012],
  [.975,.853,bodyLow+.066,nose]]);
 // A shallow correctly bounded grille, name-free bumpers, roof geometry,
 // sill seams. Cargo bed rails go above a recessed deck instead of adding a
 // third solid cabin-sized paint box.
 box(w*1.21,h*.087,.041,graphite,0,h*(nose-.105),l*.977);
 box(w*1.13,h*.018,.031,rim,0,h*(nose-.080),l*.984);
 box(w*1.529,h*.055,.040,graphite,0,h*(rearHeight-.107),-l*.978);
 box(w*1.25,h*.031,.038,darkTrim,0,h*(nose-.160),l*.979);
 // Exposed grille blades, swept lower intakes and rear diffuser links share
 // the existing trim batches even when Mobile Low strips the micro geometry.
 for(const side of [-1,1]){
  box(w*.247,h*.041,.032,graphite,w*.674*side,h*(nose-.147),l*.962,-side*.11);
  box(w*.207,h*.012,.029,rim,w*.674*side,h*(nose-.136),l*.969,-side*.11);
  box(w*.375,h*.014,.030,darkTrim,w*.619*side,h*(rearHeight-.142),-l*.977,side*.06);
 }
 if(detail!=='low'){
  for(const offset of [-.022,.003,.028])box(w*1.06,h*.009,.023,rim,0,h*(nose-.105+offset),l*.986);
  for(const side of [-1,1]){
   box(.022,h*.055,l*.91,darkTrim,side*w*.970,h*(s.belt-.272),-l*.044);
   box(.020,h*.010,l*.94,rim,side*w*.978,h*(s.belt-.238),-l*.047);
  }
 }

 if(isPickup){
  const bedLen=l*.49, y=h*(s.belt-.098), bedZ=-l*.649;
  for(const side of [-1,1]){
   box(w*.211,h*.217,bedLen,finish,side*w*.856,y,bedZ,0,-side*.016);
   box(w*.172,h*.022,bedLen*.96,graphite,side*w*.86,y+h*.118,bedZ);
  }
  box(w*1.690,h*.187,.157,finish,0,y,-l*.932);
  box(w*1.51,h*.031,.116,graphite,0,y+h*.103,-l*.926);
  box(w*1.43,h*.050,bedLen,graphite,0,h*(s.belt-.208),bedZ);
  for(const side of [-.52,-.29,0,.29,.52])box(.049,.024,bedLen*.92,darkTrim,w*side,h*(s.belt-.172),bedZ);
 }
 cabin(f,kind,s,w,h,l,finish);
 for(const side of [-1,1]){
  const axle=isVan?.617:s.wheelbase;
  for(const z of [-axle*l,axle*l]){
   // Wheel contact exactly at zero. Silver hub cap remains outside the tire
   // but within the same declared width. All four tires use one submission.
   const r=s.tyre,tx=side*(w-.115);
   part(new THREE.CylinderGeometry(r,r,.204,16),rubber,tx,r,z,0,0,Math.PI/2);
   part(new THREE.CylinderGeometry(r*.57,r*.57,.022,12),rim,side*(w-.014),r,z,0,0,Math.PI/2);
   part(new THREE.CylinderGeometry(r*.21,r*.21,.027,9),darkTrim,side*(w-.014),r,z,0,0,Math.PI/2);
   if(detail!=='low')for(let i=0;i<5;i++){
    const a=i*Math.PI*2/5;
    part(new THREE.BoxGeometry(.007,r*.37,r*.077),darkTrim,side*(w-.0005),
     r+Math.cos(a)*r*.375,z+Math.sin(a)*r*.375,a);
   }
  }
 }
 return {nose,rearHeight};
}

const LIGHT={ headOff:'#88918d',headOn:'#fff1d5',tailOff:'#592b2a',tailOn:'#b24135',brake:'#ff4c3c',
 amberOff:'#916027',amberOn:'#ffc266' };
function addLenses(group,w,h,l,nose,rear,kind,{reverse=false}={}){
 const mk=(name,color,items,sequence=false)=>{
  const bands=[];
  let start=0;
  const parts=items.map(([x,y,z,wide,hi,depth,turn=0,step=0])=>{
   const geometry=new THREE.BoxGeometry(wide,hi,depth).rotateY(turn).translate(x,y,z);
   if(sequence){
    const count=geometry.attributes.position.count;
    geometry.setAttribute('color',new THREE.BufferAttribute(new Float32Array(count*3).fill(1),3));
    bands.push({start,count,step});start+=count;
   }
   return geometry;
  });
  const geometry=mergeGeometries(parts);parts.forEach(p=>p.dispose());
  const obj=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color,toneMapped:false,vertexColors:sequence}));
  if(sequence)obj.userData.sweepBands=bands;
  obj.name='chester-npc-'+name;group.add(obj);return obj;
 };
 const led=kind==='van'?.118:.082;
 const lampData={
  headlights:mk('headlight-lenses',LIGHT.headOff,[-1,1].flatMap(side=>[
   [side*w*.655,h*(nose-.035),l*.978,w*.320,led*.76,.042,-side*.085],
   [side*w*.777,h*(nose+.003),l*.979,w*.131,led*.32,.034,-side*.13]])),
  taillights:mk('taillight-lenses',LIGHT.tailOff,[-1,1].flatMap(side=>[
   [side*w*.689,h*(rear-.050),-l*.980,w*.252,kind==='van'?.171:.099,.042,side*.085],
   [side*w*.516,h*(rear-.077),-l*.979,w*.120,led*.22,.040,side*.07]])),
 };
 for(const [key,side] of [['left',-1],['right',1]]){
  const sections=[0,1,2].flatMap(step=>{
   const shift=(step-1)*.032*side;
   return [[side*w*.817+shift,h*(nose-.119),l*.979,.031,.055,.041,-side*.095,step],
    [side*w*.802+shift,h*(rear-.12),-l*.980,.031,.056,.039,side*.095,step]];
  });
  sections.push([side*(w-.012),h*(nose-.020),l*.530,.018,.045,.086,0,0]);
  lampData[key]=mk(key+'-indicator-lenses',LIGHT.amberOff,sections,true);
 }
 if(reverse)group.userData.fleetReverse=mk('reverse-lenses','#3b4246',[-1,1].map(side=>
  [side*w*.398,h*(rear-.09),-l*.982,w*.115,.037,.035,side*.05]));
 group.userData.fleetReversing=false;
 group.userData.chesterFleetLenses=lampData;
 group.userData.chesterFleetLampState={night:false,brake:false,left:false,right:false};
}

/** Only the appearance changes. Blink timing/lane controls live in the caller. */
export function syncChesterNpcLamps(group,{night=false,brake=false,reverse=false,signal=null,blinkOn=false,sweep=1}={}){
 const lenses=group?.userData?.chesterFleetLenses;
 if(!lenses)return false;
 const left=Boolean(blinkOn&&(signal==='left'||signal==='hazard'));
 const right=Boolean(blinkOn&&(signal==='right'||signal==='hazard'));
 const state=group.userData.chesterFleetLampState;
 const reversing=!!reverse;
 const step=Math.min(3,1+Math.floor(Math.max(0,Number(sweep)||0)*5));
 const leftStep=left?step:0,rightStep=right?step:0;
 const sweepKey=leftStep+':'+rightStep;
 if(state.night===!!night&&state.brake===!!brake&&state.left===left&&state.right===right&&
    group.userData.fleetReversing===reversing&&group.userData.fleetSweep===sweepKey)return true;
 group.userData.fleetSweep=sweepKey;
 group.userData.fleetReversing=reversing;
 if(group.userData.fleetReverse) group.userData.fleetReverse.material.color.set(reversing?'#edf5ff':'#3b4246');
 lenses.headlights.material.color.set(night?LIGHT.headOn:LIGHT.headOff);
 lenses.taillights.material.color.set(brake?LIGHT.brake:night?LIGHT.tailOn:LIGHT.tailOff);
 lenses.left.material.color.set(left?LIGHT.amberOn:LIGHT.amberOff);
 lenses.right.material.color.set(right?LIGHT.amberOn:LIGHT.amberOff);
 for(const [lamp,amount] of [[lenses.left,leftStep],[lenses.right,rightStep]]){
  const attribute=lamp.geometry.attributes.color;
  for(const {start,count,step} of lamp.userData.sweepBands){
   const value=amount===0||step<amount?1:.22;
   for(let i=start;i<start+count;i++)attribute.setXYZ(i,value,value,value);
  }
  attribute.needsUpdate=true;
 }
 state.night=!!night;state.brake=!!brake;state.left=left;state.right=right;
 return true;
}

export function buildChesterNpcVehicle(spec={}){
 const kind=resolve(spec.kind), base=CHESTER_FLEET_SPECS[kind];
 const dimension=(key,minimum)=>Number.isFinite(spec[key])&&spec[key]>=minimum?spec[key]:base[key];
 const w=dimension('halfWidth',.70),l=dimension('halfLength',1.6),h=dimension('height',1.2);
 const detail=spec.detail==='low'?'low':'high';
 const finish=paint(spec.color??base.color,detail);
 const group=new THREE.Group();
 group.name=spec.id||'chester-npc-'+kind;
 group.userData.chesterFleetKind=kind;
 group.userData.chesterFleetDimensions={halfWidth:w,halfLength:l,height:h};
 const f=shop(group,w,h,l,finish,detail);
 const {nose,rearHeight}=shell(f,kind,SHAPES[kind],w,h,l,finish,detail);
 if(spec.taxi){
  f.box(w*.57,h*.066,.24,COMMON.graphite,0,h*.97,l*.075);
  f.box(w*.51,h*.079,.18,COMMON.taxiAmber,0,h*1.01,l*.075);
 }
 f.commit();addLenses(group,w,h,l,nose,rearHeight,kind);
 return group;
}

/** I-77 vocational truck: sculpted separate CAB and loadbox on the original
 * controller's 6.8 × 2.6 m envelope. It reuses the same budgeted lamp controls. */
export function buildRoadCargoTruck({color='#d8a13a',detail='high'}={}){
 const w=1.26,h=2.72,l=3.36,finish=paint(color,detail);
 const group=new THREE.Group();
 group.name='road-cargo-truck';
 const {box,part,tint,commit}=shop(group,w,h,l,finish,detail);
 const {glass,graphite,rim,rubber,tint:trim,cream}=COMMON;
 tint([[-.982,.92,.115,.27],[-.84,.98,.14,.31],[.58,.98,.14,.32],[.89,.96,.16,.39],[.985,.85,.22,.37]]);
 tint([[.19,.91,.27,.82],[.34,.955,.27,.86],[.58,.94,.27,.86],[.82,.90,.30,.70],[.98,.82,.27,.427]]);
 tint([[.31,.9,.60,.778],[.47,.89,.66,.808],[.58,.85,.67,.797],[.807,.876,.61,.660]],glass);
 tint([[-.967,.83,.267,.929],[-.87,.945,.267,.982],[.09,.945,.267,.982],[.232,.85,.267,.925]],cream);
 box(w*1.29,h*.084,.036,graphite,0,h*.36,l*.984);
 for(let i=0;i<4;i++)box(w*1.19,h*.008,.029,rim,0,h*(.326+i*.021),l*.988);
 box(w*1.57,h*.021,.045,trim,0,h*.237,l*.985);
 for(const side of [-1,1]){
  box(.022,h*.011,l*1.13,rim,side*w*.943,h*.350,-l*.346);
  box(.022,h*.024,l*.94,trim,side*w*.947,h*.313,-l*.339);
  box(.027,h*.078,.20,graphite,side*w*.934,h*.612,l*.686);
  box(.036,h*.041,.13,rim,side*w*.950,h*.553,l*.652);
  box(.12,h*.047,.42,graphite,side*w*.898,h*.175,l*.537);
  for(const q of [-.63,-.40,.64]){
   const r=.43,x=side*(w-.146);
   part(new THREE.CylinderGeometry(r,r,.25,detail==='low'?12:16),rubber,x,r,q*l,0,0,Math.PI/2);
   part(new THREE.CylinderGeometry(.236,.236,.049,12),rim,x+side*.108,r,q*l,0,0,Math.PI/2);
   part(new THREE.CylinderGeometry(.102,.102,.052,10),trim,x+side*.112,r,q*l,0,0,Math.PI/2);
  }
 }
 commit();
 addLenses(group,w,h,l,.358,.303,'van',{reverse:true});
 return group;
}
