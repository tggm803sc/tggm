/** Playable, compressed J.A. Cochran Bypass business loop. Existing SC‑9
 * pavement, story waypoints and Palmetto forecourt remain the source of truth. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, material, readableSignMaterial, mergeGroupByMaterial } from './meshes.js';
import { sc9PointAt, SC9_WIDTH } from '../life/chester-sc9-route.js';
import { chesterFinish, projectChesterUV } from './chester-residential-materials.js';
import { DINER_DRIVE_THRU } from '../life/roadside-food.js';
import { buildChesterNpcVehicle, syncChesterNpcLamps } from './chester-traffic-fleet.js';
import { chesterSignalPhase } from './chester-traffic.js';

const WEST = 750, EAST = 874, NORTH = 36, SOUTH = 57, WIDTH = 13.6;
const westEnd = sc9PointAt(WEST).z - SC9_WIDTH/2 + .7;
const eastEnd = sc9PointAt(EAST).z - SC9_WIDTH/2 + .7;
const rect = (minX,maxX,minZ,maxZ) => ({minX,maxX,minZ,maxZ});
export const CHESTER_BYPASS_CLEARING = Object.freeze(rect(738,887,1,67));
export const CHESTER_WASH_CLEARING = Object.freeze(rect(816,842,79,109));
export const CHESTER_BYPASS_SIGNAL = Object.freeze({ x:796,z:NORTH, stopX:791 });
const loop = [[755,33.9],[869,33.9],[876.1,41],[876.1,52],[869,59.1],
  [755,59.1],[747.9,52],[747.9,41],[755,33.9]];
const segments = loop.slice(1).map(([x,z],i)=>({ x:loop[i][0],z:loop[i][1],dx:x-loop[i][0],dz:z-loop[i][1] }))
  .map(s=>({...s,n:Math.hypot(s.dx,s.dz)}));
const lotCars=Object.freeze([
  {kind:'saloon',color:'#7e4c38',x:862.0,z:20.0},
  {kind:'pickup',color:'#294747',x:862.0,z:16.0},
]);
const lotCrew=Object.freeze([
  {x:857.8,z:19.4,heading:1.1,coat:'#956043',skin:'#b67954'},
  {x:865.4,z:18.3,heading:-1.1,coat:'#526e77',skin:'#986143'},
  {x:860.3,z:23.5,heading:1.8,coat:'#687050',skin:'#714a3c'},
]);

function buildMotorsMeet(root, mobile) {
  const group=new THREE.Group(), crew=new THREE.Group();
  group.name='chester-motors-car-meet';crew.name='chester-motors-car-meet-crew';
  root.add(group);group.add(crew);
  const people=lotCrew.slice(0,mobile?2:3);
  const cars=lotCars.slice(0,mobile?1:2);
  cars.forEach((spec,i)=>{
    const car=buildChesterNpcVehicle(spec);car.name='chester-motors-parked-'+i;
    car.position.set(spec.x,.084,spec.z);car.rotation.y=Math.PI/2;
    group.add(car);
  });
  const collision=cars.map(({x,z,kind},i)=>{
    const half=kind==='pickup'?2.56:2.15;
    return {...rect(x-half,x+half,z-1.03,z+1.03),minY:0,maxY:kind==='pickup'?1.85:1.58,tag:'chester-motors-parked-'+i};
  });
  const mat=(color)=>new THREE.MeshStandardMaterial({color,roughness:.88});
  const sphere=new THREE.SphereGeometry(1,8,6);
  const capsule=new THREE.CapsuleGeometry(1,1,3,7);
  const make=(name,g,m,n=1)=>{
    const mesh=new THREE.InstancedMesh(g,m,n*people.length);mesh.name='chester-meet-'+name;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled=false;
    crew.add(mesh);return mesh;
  };
  const heads=make('heads',sphere,mat('#ffffff')), tops=make('jackets',capsule,mat('#ffffff'));
  const arms=make('arms',capsule,mat('#ffffff'),2), legs=make('legs',capsule,mat('#303843'),2);
  const phaseObject=new THREE.Object3D(),sub=new THREE.Object3D(),matrix=new THREE.Matrix4();
  for(const [i,spec] of people.entries()){
    heads.setColorAt(i,new THREE.Color(spec.skin));tops.setColorAt(i,new THREE.Color(spec.coat));
    for(const k of [0,1])arms.setColorAt(i*2+k,new THREE.Color(spec.coat));
  }
  function pose(mesh,index,x,y,z,sx,sy,sz,rx=0,rz=0){
    sub.position.set(x,y,z);sub.scale.set(sx,sy,sz);sub.rotation.set(rx,0,rz);sub.updateMatrix();
    matrix.multiplyMatrices(phaseObject.matrix,sub.matrix);mesh.setMatrixAt(index,matrix);
  }
  let elapsed=0,pending=Infinity;
  function update(dt,hour){
    crew.visible=hour>=16.5&&hour<23.25;
    if(!crew.visible){pending=Infinity;return;}
    elapsed+=dt;pending+=dt;
    if(pending<1/(mobile?12:20))return;
    pending=0;
    for(const [i,spec] of people.entries()){
      const t=elapsed*(1.25+i*.17)+i*2.18,sway=Math.sin(t);
      phaseObject.position.set(spec.x+sway*.042,.084,spec.z);phaseObject.rotation.y=spec.heading+sway*.14;phaseObject.updateMatrix();
      pose(heads,i,0,1.57,0,.108,.144,.116);
      pose(tops,i,0,1.185,.005,.186,.145,.104,0,sway*.032);
      for(const k of [0,1]){
        const side=k*2-1,index=i*2+k;
        const gesturing=k===i%2;
        pose(arms,index,side*.211,1.11,gesturing?.11:0,.059,.175,.063,
          gesturing?-.58+.26*Math.sin(t*2.3):-.06,sway*.11);
        pose(legs,index,side*.074,.478,side*.022,.068,.28,.076,side*.04,side*.055);
      }
    }
    for(const m of [heads,tops,arms,legs])m.instanceMatrix.needsUpdate=true;
  }
  return {cars,people,group,crew,update,collision};
}

const length = segments.reduce((sum,s)=>sum+s.n,0);
const stop = CHESTER_BYPASS_SIGNAL.stopX-loop[0][0];

export function sampleBypassTraffic(distance) {
  let remaining=((distance%length)+length)%length;
  for(const s of segments){
    if(remaining<=s.n)return { x:s.x+s.dx*remaining/s.n,z:s.z+s.dz*remaining/s.n,heading:Math.atan2(s.dx,s.dz) };
    remaining-=s.n;
  }
  return sampleBypassTraffic(0);
}

export function nextBypassTraffic(distance, advance, phase) {
  const delta=Math.max(0,Number.isFinite(advance)?advance:0);
  const toLine=((stop-distance)%length+length)%length;
  return distance+(phase==='green'?delta:Math.min(delta,toLine));
}

export function buildChesterBypass(roadMat,{mobile=false}={}) {
  const root=new THREE.Group(), stage=new THREE.Group();
  root.name='chester-ja-cochran-bypass';
  const grounds=[],colliders=[],roads=[],buildings=[],landmarks=[];
  const sidewalk=material('#b8aa94',{map:chesterFinish('concrete'),roughness:.94});
  const paint=new THREE.MeshBasicMaterial({color:'#dcb557'});
  const white=new THREE.MeshBasicMaterial({color:'#e1dbcf'});
  const brick=material('#a46651',{map:chesterFinish('brick'),roughness:.86});
  const masonry=material('#b2a089',{map:chesterFinish('brick'),roughness:.92});
  const siding=material('#ded3b9',{map:chesterFinish('clapboard'),roughness:.92});
  const trim=material('#384b46',{roughness:.77});
  const glass=material('#586c5e',{roughness:.27,metalness:.09});
  const yellow=material('#bc8037',{roughness:.64});
  const dark=material('#314038',{roughness:.7});
  const pane=new THREE.MeshBasicMaterial({color:'#f2d89c'});
  function piece(name,w,h,d,m,x,y,z){
    const mesh=box(w,h,d,m,[x,y,z]);
    if(m.map)projectChesterUV(mesh.geometry,m===sidewalk?2.4:1.8);
    mesh.name=name;stage.add(mesh);return mesh;
  }
  function solid(name,w,h,d,m,x,y,z){
    piece(name,w,h,d,m,x,y,z);
    colliders.push({...rect(x-w/2,x+w/2,z-d/2,z+d/2),minY:y-h/2,maxY:y+h/2,tag:name});
  }
  function surface(name,x,z,w,d,m=roadMat,top=.058){
    piece(name,w,.05,d,m,x,top-.025,z);
    grounds.push({...rect(x-w/2,x+w/2,z-d/2,z+d/2),y:top,top,tag:name});
  }
  function street(id,from,to,width=WIDTH) {
    const ew=from.z===to.z;
    surface(id,(from.x+to.x)/2,(from.z+to.z)/2,ew?Math.abs(to.x-from.x)+width:width,
      ew?width:Math.abs(to.z-from.z)+width/2);
    roads.push({from,to,width,label:'J.A. Cochran Bypass · US-321 / SC-9 / SC-72'});
    const count=Math.floor(Math.hypot(to.x-from.x,to.z-from.z)/8);
    for(let i=1;i<count;i++){
      const t=i/count,x=from.x+(to.x-from.x)*t,z=from.z+(to.z-from.z)*t;
      if(ew&&z===NORTH&&Math.abs(x-796)<7)continue; // no center dashes under crosswalk
      for(const offset of [-.13,.13])
        piece('bypass-center-line',ew?3.2:.10,.010,ew?.10:3.2,paint,x+(ew?0:offset),.064,z+(ew?offset:0));
      for(const offset of [-3.25,3.25])
        piece('bypass-lane-line',ew?3.0:.09,.010,ew?.09:3.0,white,x+(ew?0:offset),.064,z+(ew?offset:0));
    }
  }
  function sign(name,text,w,h,x,y,z,yaw=0,bg='#294b40'){
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),readableSignMaterial(text,{fg:'#fff1c9',bg,width:768,height:144}));
    mesh.name=name;mesh.position.set(x,y,z);mesh.rotation.y=yaw;root.add(mesh);return mesh;
  }
  street('bypass-north',{x:WEST,z:NORTH},{x:EAST,z:NORTH});
  street('bypass-south',{x:WEST,z:SOUTH},{x:EAST,z:SOUTH});
  // Preserve the existing through-lane height and paint at both junctions.
  for(const [x,end] of [[WEST,westEnd],[EAST,eastEnd]]){
    surface('bypass-sc9-apron',x,(NORTH+end)/2,WIDTH,end-NORTH,roadMat,.054);
    roads.push({from:{x,z:NORTH},to:{x,z:sc9PointAt(x).z},width:WIDTH,label:'J.A. Cochran Bypass / SC-9 connection'});
  }
  surface('bypass-north-sidewalk',812,28.2,100,1.8,sidewalk,.081);
  surface('bypass-south-sidewalk',812,64.9,100,1.8,sidewalk,.081);
  // Existing Palmetto remains south of SC‑9: add a connected two-way wash apron
  // east of the market, with an open pass-through bay rather than a solid box.
  const fuel=sc9PointAt(806);
  const wash={x:829,z:fuel.z+24};
  const washRoad=sc9PointAt(wash.x).z+SC9_WIDTH/2-.8;
  surface('palmetto-wash-apron',wash.x,(washRoad+wash.z+7)/2,7.2,wash.z+7-washRoad,sidewalk,.080);
  surface('palmetto-wash-link',823,fuel.z+12.1,13.5,4.4,sidewalk,.078);
  for(const side of [-1,1])solid('palmetto-wash-side',.24,3.1,7.8,trim,wash.x+side*2.85,1.59,wash.z);
  piece('palmetto-wash-roof',6.1,.22,8.17,dark,wash.x,3.24,wash.z);
  piece('palmetto-wash-bay-light',1.75,.028,.39,pane,wash.x,3.115,wash.z);
  sign('palmetto-wash-fascia','PALMETTO CAR WASH',5.7,.56,wash.x,2.92,wash.z-4.02,Math.PI,'#63332f');
  const washDoor={x:wash.x,z:wash.z-5.6,radius:1.55};
  landmarks.push({id:'palmetto-wash',name:'Palmetto Car Wash',entrance:washDoor,opportunity:'Drive through the covered Palmetto wash bay.'});
  buildings.push({x:wash.x,z:wash.z,w:6,d:8,label:'Palmetto Car Wash'});
  const business=[
    {id:'chester-meridian-diner',label:'Meridian Diner',x:772,z:17,service:'SANDWICH  ·  COFFEE  ·  DRIVE-THRU',color:'#673c31'},
    {id:'chester-barbershop',label:'Chester Barbershop',x:803,z:17,service:'FADES  ·  CUTS  ·  WALK-INS',color:'#394a44'},
    {id:'chester-kicks',label:'808 Kicks',x:823,z:17,service:'SNEAKERS  ·  STREETWEAR',color:'#43384c'},
    {id:'chester-motors-yard',label:'TGG Motors Yard',x:848,z:17,service:'REPAIRS  ·  RIMS',color:'#353f48'},
  ];
  for(const {id,label,x,z,service,color} of business){
    const w=15,d=6; const front=z+4.5;
    // Keep the rear through-clearance without moving the storefront/threshold.
    const buildingZ=front-d/2;
    solid(id+'-building',w,3.7,d,id.includes('barber')?masonry:id.includes('diner')?siding:brick,x,1.85,buildingZ);
    piece(id+'-parapet',w+.25,.29,d+.24,dark,x,3.82,buildingZ);
    piece(id+'-cornice',w+.31,.10,d+.34,masonry,x,3.56,buildingZ);
    for(const post of [-w/2+.16,w/2-.16])piece(id+'-pilaster',.32,2.26,.25,masonry,x+post,1.13,front+.04);
    piece(id+'-canopy',w+.05,.16,1.26,trim,x,2.5,front+.53);
    for(const offset of [-4.5,4.5]) {
      piece(id+'-window-frame',3.3,1.45,.07,trim,x+offset,1.47,front+.052);
      piece(id+'-window',3.08,1.25,.05,glass,x+offset,1.47,front+.088);
    }
    piece(id+'-door',1.32,2,.09,glass,x,1,front+.07);
    piece(id+'-door-handle',.094,.12,.1,yellow,x+.38,1.05,front+.15);
    // One original, static wall-mounted barber pole. Every colored face is
    // procedural vertex data; its wall brackets and caps share the same mesh.
    if(id==='chester-barbershop'){
      const bodySource=new THREE.CylinderGeometry(.14,.14,.92,12,10);
      const body=bodySource.toNonIndexed();bodySource.dispose();
      const positions=body.getAttribute('position'),normals=body.getAttribute('normal');
      const colors=new Float32Array(positions.count*3);
      const stripe=['#a34b4a','#f0e8d2','#345b80'].map(value=>new THREE.Color(value));
      const cap=trim.color;
      for(let i=0;i<positions.count;i+=3){
        const cx=(positions.getX(i)+positions.getX(i+1)+positions.getX(i+2))/3;
        const cy=(positions.getY(i)+positions.getY(i+1)+positions.getY(i+2))/3;
        const cz=(positions.getZ(i)+positions.getZ(i+1)+positions.getZ(i+2))/3;
        const stripePhase=Math.atan2(cx,cz)/(2*Math.PI)-cy/.76*1.5;
        const hue=(stripePhase%1+1)%1;
        const color=Math.abs(cy)>.368||Math.abs(normals.getY(i))>.7?cap:stripe[Math.floor(hue*3)];
        for(let j=0;j<3;j++)color.toArray(colors,(i+j)*3);
      }
      body.setAttribute('color',new THREE.BufferAttribute(colors,3));
      const brackets=[-.36,.36].map(y=>{
        const indexed=new THREE.BoxGeometry(.12,.07,.14);
        const g=indexed.toNonIndexed();indexed.dispose();g.translate(0,y,-.11);
        const c=new Float32Array(g.getAttribute('position').count*3);
        for(let i=0;i<c.length;i+=3)cap.toArray(c,i);
        g.setAttribute('color',new THREE.BufferAttribute(c,3));return g;
      });
      const geometry=mergeGeometries([body,...brackets]);body.dispose();brackets.forEach(g=>g.dispose());
      const pole=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.68,metalness:.12}));
      pole.name='chester-barbershop-original-pole';pole.position.set(x-1.75,1.80,front+.18);
      root.add(pole);
    }
    // Original dimensional sneaker plaque on the existing Kicks masonry.
    // No branded marks, external textures, animation, or changes to the door.
    if(id==='chester-kicks'){
      const paintGeometry=(geometry,color)=>{
        const shade=new THREE.Color(color);
        const rgb=new Float32Array(geometry.getAttribute('position').count*3);
        for(let i=0;i<rgb.length;i+=3)shade.toArray(rgb,i);
        geometry.setAttribute('color',new THREE.BufferAttribute(rgb,3));return geometry;
      };
      const profile=(points,depth,color,z=0)=>{
        const shape=new THREE.Shape();points.forEach(([px,py],i)=>i?shape.lineTo(px,py):shape.moveTo(px,py));shape.closePath();
        const geometry=new THREE.ExtrudeGeometry(shape,{depth,steps:1,bevelEnabled:false,curveSegments:1});
        geometry.translate(0,0,z);return paintGeometry(geometry,color);
      };
      const upper=profile([[-.65,-.25],[-.65,.04],[-.52,.29],[-.28,.29],[-.15,.17],[-.01,.08],[.19,.01],[.36,-.035],[.56,-.07],[.65,-.17],[.61,-.24],[-.55,-.26]],.045,'#d9c7a8');
      const outsole=profile([[-.65,-.19],[.65,-.19],[.65,-.24],[.58,-.29],[-.58,-.29],[-.65,-.25]],.02,'#39464d',.045);
      const laces=[[-.20,.105],[-.035,.035],[.13,-.025]].map(([px,py])=>{
        const indexed=new THREE.BoxGeometry(.13,.026,.016);
        const geometry=indexed.toNonIndexed();indexed.dispose();
        geometry.rotateZ(-.38);geometry.translate(px,py,.062);
        return paintGeometry(geometry,'#514965');
      });
      const geometry=mergeGeometries([upper,outsole,...laces]);
      upper.dispose();outsole.dispose();laces.forEach(g=>g.dispose());
      const plaque=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.79,metalness:.05}));
      plaque.name='chester-kicks-original-sneaker-plaque';plaque.position.set(x-1.80,1.72,front);
      root.add(plaque);
    }
    sign(id+'-fascia',label.toUpperCase()+'\n'+service,13,1.03,x,3.12,front+.073,0,color);
    surface(id+'-frontage',x,(front+29.1)/2,w+.6,29.1-front,sidewalk,.082);
    buildings.push({x,z:buildingZ,w,d,label});
    landmarks.push({id,name:label,entrance:{x,z:front+1.15,radius:1.28},opportunity:service});
  }
  surface('chester-motors-meet-pad',861.2,16.9,10.8,18.1,sidewalk,.084);
  surface('chester-motors-meet-apron',866.0,27.35,2.7,4.1,sidewalk,.080);
  for(const z of [14.4,18.0,21.9,24.7])piece('chester-motors-stall-stripe',5.5,.007,.072,white,862,.091,z);
  const meet=buildMotorsMeet(root,mobile);
  colliders.push(...meet.collision);
  // Chester branch uses the same pickup offer and save transaction as
  // Meridian. No duplicated wallet/needs logic and no pre-existing lane moved.
  const pickup={offerId:DINER_DRIVE_THRU.id,x:759,z:18,radius:1.85};
  surface('chester-diner-drive-thru',759,(18+29.5)/2,5.0,29.5-18,roadMat,.082);
  surface('chester-diner-queue-pad',759,17.9,7.0,11.3,roadMat,.083);
  surface('chester-diner-back-lane',772,7.4,29.8,5.2,roadMat,.083);
  surface('chester-diner-exit-lane',786,(7.4+29.5)/2,5.2,29.5-7.4,roadMat,.082);
  surface('chester-diner-turn-lane',759,(7.4+18)/2,5.0,18-7.4,roadMat,.083);
  piece('chester-diner-stop',4,.012,.15,paint,759,.09,16);
  piece('chester-diner-serve-window',.056,.81,1.4,pane,764.45,1.42,pickup.z);
  sign('chester-diner-drive-thru-sign','DRIVE-THRU  ·  $9',3.6,.52,764.4,2.18,pickup.z,-Math.PI/2,'#673c31');
  sign('bypass-direction','J.A. COCHRAN BYPASS\nUS-321 / SC-9 / SC-72',4.5,.94,752,2.6,63.2);
  sign('bypass-palmetto-guide','PALMETTO FUEL & GO\nSC-9 EAST  ·  FUEL / MARKET / WASH',5.5,.94,850,2.6,63.2);
  for(const x of [752,850])solid('bypass-wayfinding-post',.12,2.15,.12,trim,x,1.07,63.2);
  for(const x of [795.2,796,796.8])
    for(let i=0;i<12;i++)piece('bypass-crosswalk',.46,.008,.44,white,x,.066,30.1+i*1.06);
  piece('bypass-stop-line',.12,.01,6.0,white,793.4,.068,32.85);
  piece('bypass-stop-line',.12,.01,6.0,white,798.6,.068,39.15);
  const lights=[];
  for(const [x,z,side] of [[791,28.15,1],[801,43.85,-1]]) {
    solid('bypass-signal-pole',.12,4,.12,dark,x,2,z);
    piece('bypass-signal-case',.32,.8,.27,dark,x,3.69,z);
    for(const [i,[key,color]] of [['red','#ff4a3c'],['yellow','#ffc942'],['green','#39ef79']].entries()){
      const glow=new THREE.MeshStandardMaterial({color:'#343834',emissive:color,emissiveIntensity:0});
      const lens=box(.063,.158,.174,glow,[x-side*.17,3.96-i*.24,z]);
      root.add(lens);lights.push({key,glow});
    }
  }
  mergeGroupByMaterial(stage);root.add(stage);
  const actors=(mobile?
    [{kind:'saloon',color:'#827855',at:8,v:7.1}]:
    [{kind:'saloon',color:'#827855',at:8,v:7.1},{kind:'van',color:'#c2b7a1',at:155,v:7.1}])
    .map((row,i)=>{const mesh=buildChesterNpcVehicle(row);mesh.name='bypass-traffic-'+i;
      root.add(mesh);return {...row,id:mesh.name,mesh,distance:row.at};});
  const trafficBox = actor => {
    const p=sampleBypassTraffic(actor.distance),wide=actor.kind==='van'?1.08:.96,half=actor.kind==='van'?2.65:2.1;
    const dx=Math.abs(Math.sin(p.heading))*half+Math.abs(Math.cos(p.heading))*wide;
    const dz=Math.abs(Math.cos(p.heading))*half+Math.abs(Math.sin(p.heading))*wide;
    return {...rect(p.x-dx,p.x+dx,p.z-dz,p.z+dz),minY:0,maxY:actor.kind==='van'?2.2:1.63,tag:actor.id};
  };
  let clock=0,phase='green';
  function update(delta,{player,vehicle,hour=12}={}) {
    const dt=Math.max(0,Math.min(.12,Number.isFinite(delta)?delta:0));clock+=dt;
    phase=chesterSignalPhase(clock).main;meet.update(dt,hour);
    for(const {key,glow} of lights)glow.emissiveIntensity=phase===key?2.5:0;
    for(const actor of actors){
      const target=vehicle??player;
      const candidate=nextBypassTraffic(actor.distance,actor.v*dt,phase);
      const now=sampleBypassTraffic(actor.distance);
      const future=sampleBypassTraffic(candidate+4.2);
      const reach=vehicle?3.5:1.85;
      const blocked=target&&Math.hypot(target.x-future.x,target.z-future.z)<reach&&
        Math.hypot(target.x-now.x,target.z-now.z)<(vehicle?7.5:6);
      const previous=actor.distance;
      if(!blocked)actor.distance=candidate;
      const p=sampleBypassTraffic(actor.distance);
      actor.mesh.position.set(p.x,.059,p.z);actor.mesh.rotation.y=p.heading;
      syncChesterNpcLamps(actor.mesh,{night:hour<6.75||hour>=19.25,brake:dt>0&&actor.distance-previous<actor.v*dt-.001});
    }
  }
  update(0);
  return {root,grounds,colliders,roads,buildings,landmarks,roadsideFood:[pickup],update,
    snapshot:()=>({phase,meet:{cars:meet.cars,people:meet.people,active:meet.crew.visible},cars:actors.map(actor=>({id:actor.id,...sampleBypassTraffic(actor.distance)}))}),
    obstacleBoxes:()=>actors.map(trafficBox)};
}
