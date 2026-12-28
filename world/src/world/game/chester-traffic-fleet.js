/** Cheap, original ambient traffic shells. No controls, physics, AI, pursuit
 * equipment or remote assets. Local +Z is the nose; y=0 is tyre contact. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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
// Keep the existing inexpensive MeshStandard batches; gently sharpen original coachwork highlights.
const paint=hex=>{const m=standard(hex,.33,.36);m.envMapIntensity=1.05;return m;};
const COMMON=immutable({
 glass:standard('#314753',.21,.16),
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
  [-.81,0],[.81,0],[.929,.04],[.992,.16],[.999,.38],[1,.69],[.963,.835],[.89,.94],[.803,.986],[.70,1],[-.70,1],[-.803,.986],[-.89,.94],[-.963,.835],[-1,.69],[-.999,.38],[-.992,.16],[-.929,.04],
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

function shop(group,w,h,l,paintMaterial){
 const batches=new Map();
 function part(g,m,x=0,y=0,z=0,rx=0,ry=0,rz=0){
  g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
  if(g.index){const before=g;g=g.toNonIndexed();before.dispose();}
  if(!batches.has(m))batches.set(m,[]);
  batches.get(m).push(g);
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
// Original TGG low-detail ring: rounded shoulders and open bead, derived
// from the authored Horizon tyre design principles, not a copied asset.
// Same 16 angular sections, exactly the original .204m width and radius.
function fleetTyre(radius){
 return new THREE.LatheGeometry([
  [.54,-.083],[.88,-.102],[1,-.060],[1,.060],[.88,.102],[.54,.083]
 ].map(([factor,y])=>new THREE.Vector2(radius*factor,y)),16);
}
function shell(f,kind,s,w,h,l,finish){
 const {box,tint,part}=f;
 const {graphite,rim,rubber,tint:darkTrim}=COMMON;
 const isPickup=kind==='pickup', isVan=kind==='van', isBox=isPickup||kind==='suv'||isVan;
 const bodyLow=Math.max(.31/h,.226);
 const nose=s.belt-(isBox?.077:.124);
 const rearHeight=isPickup?s.belt-.234:s.belt-.014;
 const bodyStations=[[-.982,.866,bodyLow+.062,rearHeight-.017],[-.892,.966,bodyLow+.014,rearHeight],
  [isPickup?-.40:-.56,.987,bodyLow,isPickup?rearHeight:s.belt],[isPickup?-.31:-.35,1,bodyLow,s.belt],
  [.35,.997,bodyLow,s.belt],[.67,.98,bodyLow+.012,s.belt-(isBox?.027:.046)], [.862,.955,bodyLow+.025,nose+.012],
  [.975,.853,bodyLow+.066,nose]];
 tint(bodyStations);

 // A shallow correctly bounded grille, name-free bumpers, roof geometry,
 // sill seams. Cargo bed rails go above a recessed deck instead of adding a
 // third solid cabin-sized paint box.
 box(w*1.21,h*.087,.041,graphite,0,h*(nose-.105),l*.977);
 box(w*1.13,h*.018,.031,rim,0,h*(nose-.080),l*.984);
 box(w*1.529,h*.055,.040,graphite,0,h*(rearHeight-.107),-l*.978);
 box(w*1.25,h*.031,.038,darkTrim,0,h*(nose-.160),l*.979);
 if(kind==='sedan'||kind==='cruiser'){
  // An original, flush lower rocker detail bridges the existing stations.
  // Each narrow strip lies just outside the .16 ring contour, never beyond
  // the existing body's full-width envelope; no extra mesh/material batch.
  const lo=.16,hi=.174,offset=.0015;
  const profile=t=>t<.16?.929+(t-.04)*(.992-.929)/(.16-.04):.992+(t-.16)*(.999-.992)/(.38-.16);
  for(const side of [-1,1]){
   const pos=[],uv=[],indices=[];
   for(const [j,[z,width,bottom,top]] of bodyStations.slice(1,7).entries()){
    for(const q of [lo,hi]){pos.push(side*(profile(q)*width+offset)*w,(bottom+q*(top-bottom))*h,z*l);uv.push(j/5,q===lo?0:1);}
    if(j){const a=(j-1)*2,b=a+1,c=j*2,e=c+1;indices.push(...(side===1?[a,b,e,a,e,c]:[a,e,b,a,c,e]));}
   }
   const trim=new THREE.BufferGeometry();trim.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));trim.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));trim.setIndex(indices);trim.computeVertexNormals();part(trim,darkTrim);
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
   // Same deterministic wheel contact and axle; alloy face now recessed
   // behind the rounded tyre shoulder. Keep every existing material batch.
   const r=s.tyre,tx=side*(w-.115);
   part(fleetTyre(r),rubber,tx,r,z,0,0,Math.PI/2);
   part(new THREE.CylinderGeometry(r*.57,r*.57,.022,12),rim,side*(w-.032),r,z,0,0,Math.PI/2);
   part(new THREE.CylinderGeometry(r*.21,r*.21,.027,9),darkTrim,side*(w-.031),r,z,0,0,Math.PI/2);
  }
 }
 return {nose,rearHeight};
}

const LIGHT={ headOff:'#88918d',headOn:'#fff1d5',tailOff:'#592b2a',tailOn:'#b24135',brake:'#ff4c3c',
 amberOff:'#916027',amberOn:'#ffc266' };
function addLenses(group,w,h,l,nose,rear,kind){
 const mk=(name,color,items)=>{
  const parts=items.map(([x,y,z,wide,hi,depth,turn=0])=>
   new THREE.BoxGeometry(wide,hi,depth).rotateY(turn).translate(x,y,z));
  const geometry=mergeGeometries(parts);parts.forEach(p=>p.dispose());
  const obj=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color,toneMapped:false}));
  obj.name='chester-npc-'+name;group.add(obj);return obj;
 };
 const led=kind==='van'?.118:.082;
 const lampData={
  headlights:mk('headlight-lenses',LIGHT.headOff,[-1,1].map(side=>
   [side*w*.655,h*(nose-.035),l*.978,w*.330,led,.042,-side*.085])),
  taillights:mk('taillight-lenses',LIGHT.tailOff,[-1,1].map(side=>
   [side*w*.689,h*(rear-.050),-l*.980,w*.252,kind==='van'?.171:.099,.042,side*.085])),
 };
 for(const [key,side] of [['left',-1],['right',1]]){
  lampData[key]=mk(key+'-indicator-lenses',LIGHT.amberOff,[
   [side*w*.817,h*(nose-.119),l*.979,.095,.055,.041,-side*.095],
   [side*w*.802,h*(rear-.12),-l*.980,.093,.056,.039,side*.095],
   [side*(w-.012),h*(nose-.020),l*.530,.018,.045,.086],
  ]);
 }
 group.userData.chesterFleetLenses=lampData;
}

/** Only the appearance changes. Blink timing/lane controls live in the caller. */
export function syncChesterNpcLamps(group,{night=false,brake=false,signal=null,blinkOn=false}={}){
 const lenses=group?.userData?.chesterFleetLenses;
 if(!lenses)return false;
 const left=Boolean(blinkOn&&(signal==='left'||signal==='hazard'));
 const right=Boolean(blinkOn&&(signal==='right'||signal==='hazard'));
 lenses.headlights.material.color.set(night?LIGHT.headOn:LIGHT.headOff);
 lenses.taillights.material.color.set(brake?LIGHT.brake:night?LIGHT.tailOn:LIGHT.tailOff);
 lenses.left.material.color.set(left?LIGHT.amberOn:LIGHT.amberOff);
 lenses.right.material.color.set(right?LIGHT.amberOn:LIGHT.amberOff);
 const state=group.userData.chesterFleetLampState;
 state.night=!!night;state.brake=!!brake;state.left=left;state.right=right;
 return true;
}

export function buildChesterNpcVehicle(spec={}){
 const kind=resolve(spec.kind), base=CHESTER_FLEET_SPECS[kind];
 const dimension=(key,minimum)=>Number.isFinite(spec[key])&&spec[key]>=minimum?spec[key]:base[key];
 const w=dimension('halfWidth',.70),l=dimension('halfLength',1.6),h=dimension('height',1.2);
 const finish=paint(spec.color??base.color);
 const group=new THREE.Group();
 group.name=spec.id||'chester-npc-'+kind;
 group.userData.chesterFleetKind=kind;
 group.userData.chesterFleetDimensions={halfWidth:w,halfLength:l,height:h};
 group.userData.chesterFleetLampState={night:false,brake:false,left:false,right:false};
 const f=shop(group,w,h,l,finish);
 const {nose,rearHeight}=shell(f,kind,SHAPES[kind],w,h,l,finish);
 f.commit();addLenses(group,w,h,l,nose,rearHeight,kind);
 return group;
}
