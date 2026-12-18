/** Ambient pedestrians and parked scenery, separate from conversational cast,
 * driving AI, and career state. Positions are in the authored Chester metres.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SIDEWALKS, HOUSES, chesterResidentialLot } from '../life/neighborhood.js';
import { buildChesterNpcVehicle } from './chester-traffic-fleet.js';

import { MAIN_CROSSING, crossingOccupied, pedestrianDriverCue } from './street-right-of-way.js';

const walkways=Object.fromEntries(SIDEWALKS.filter(x=>x.along==='main').map(x=>[x.id,x]));
const WALK_HEIGHT=.121;
const TURN_TIME=.92;
const TAU=Math.PI*2;
const clamp=THREE.MathUtils.clamp;
const ease=t=>t*t*(3-2*t);

function route(id,label,side,x0,x1,speed,phase,style,bias=0){
  const sidewalk=walkways['main-'+side];
  const z=sidewalk.z+bias;
  return Object.freeze({id,label,sidewalk:sidewalk.id,from:Object.freeze({x:x0,z}),to:Object.freeze({x:x1,z}),
    speed,phase,style});
}
// Each line lies on one UNBROKEN stretch. Empty gaps are intentional: family
// apron/gate, public doors, bus stop, posted crossings, and private drive cuts.
export const CHESTER_SIDEWALK_WALKERS=Object.freeze([
  route('chester-walker-rowan','Rowan block pavement','north',-34.5,-26.0,1.15,.24,0,-.06),
  route('chester-walker-hardware','Hardware block pavement','south',-36.9,-26.4,1.02,.72,1,.34),
  route('chester-walker-market','Market east pavement','south',25.7,36.8,1.24,.36,2,.25),
  route('chester-walker-northside','North Main pavement','north',19.1,31.2,.98,.53,3,-.26),
  route('chester-walker-records','Records-to-park pavement','south',45.35,50.4,1.11,.09,4,.08),
  route('chester-walker-pierre','School-side pavement','north',65.4,74.8,1.18,.44,5,.16),
  route('chester-walker-marsh','Marsh block approach','north',-126.5,-113.3,1.03,.26,6,.23),
  route('chester-walker-doyle','Doyle block approach','south',68.1,77.25,1.19,.62,7,-.22),
]);
const parked=(id,label,kind,color,x,z,y,heading,halfWidth,halfLength)=>
  Object.freeze({id,label,kind,color,x,z,y,heading,halfWidth,halfLength});
function privatePark(id,house,kind,color) {
  const row=HOUSES.find(h=>h.id===house);
  const {drive}=chesterResidentialLot(row);
  return parked(id,row.label+' drive bay',kind,color,drive.x,drive.z,.052,Math.PI,kind==='pickup'?.94:.88,kind==='pickup'?2.20:2.03);
}
export const CHESTER_PARKED_CARS=Object.freeze([
  parked('chester-parked-market-sedan','Market lot west marked bay','sedan','#788c97',11.70,29.42,.061,Math.PI,.87,1.99),
  parked('chester-parked-market-suv','Market lot east marked bay','suv','#463c52',19.02,29.42,.061,Math.PI,.94,1.99),
  privatePark('chester-parked-rowan-pickup','rowan','pickup','#584333'),
  privatePark('chester-parked-pierre-sedan','pierre','sedan','#4f675d'),
]);

const finishProfiles=[
  {top:'#9a573b',bottom:'#263742',skin:'#ac724f',hair:'#28231d',shoe:'#392922',scale:.99,girth:1.06,hairTall:1.05},
  {top:'#466977',bottom:'#342c44',skin:'#b78165',hair:'#221512',shoe:'#ddd3bd',scale:.94,girth:.96,hairTall:1.22},
  {top:'#b06443',bottom:'#252d39',skin:'#764a3b',hair:'#251c17',shoe:'#272029',scale:1.04,girth:1.04,hairTall:.91},
  {top:'#52694b',bottom:'#67533e',skin:'#d0a478',hair:'#514132',shoe:'#392a20',scale:1.03,girth:1.14,hairTall:.86},
  {top:'#a78958',bottom:'#303f50',skin:'#966245',hair:'#37281c',shoe:'#664930',scale:.96,girth:.91,hairTall:1.15},
  {top:'#665569',bottom:'#272635',skin:'#d6a484',hair:'#735038',shoe:'#b2aa96',scale:1.00,girth:1.02,hairTall:1.29},
  {top:'#50716f',bottom:'#6e624e',skin:'#87563a',hair:'#312822',shoe:'#322b2c',scale:.92,girth:1.08,hairTall:1.11},
  {top:'#a68c69',bottom:'#333f47',skin:'#c19375',hair:'#46362c',shoe:'#49464a',scale:.97,girth:.94,hairTall:1.04},
];
function travelAt(t,walkTime){
  const ramp=Math.min(.54,walkTime*.16);
  const vmax=1/(walkTime-ramp);
  if(t<ramp)return {u:t*t*vmax/(2*ramp),speed:t/ramp};
  if(t>walkTime-ramp){
    const left=walkTime-t;
    return {u:1-left*left*vmax/(2*ramp),speed:left/ramp};
  }
  return {u:(t-ramp*.5)*vmax,speed:1};
}
export function sampleChesterWalker(spec,seconds=0){
  const dx=spec.to.x-spec.from.x,dz=spec.to.z-spec.from.z;
  const distance=Math.hypot(dx,dz),walk=distance/spec.speed, on=walk+TURN_TIME, period=2*on;
  const tau=(((Number.isFinite(seconds)?seconds:0)+on*spec.phase)%period+period)%period;
  const back=tau>=on,t=tau%on,initial=Math.atan2(dx,dz),heading=initial+(back?Math.PI:0);
  const move=t<walk;
  const step=move?travelAt(t,walk):{u:1,speed:0};
  const along=back?1-step.u:step.u;
  return {
    x:spec.from.x+dx*along,z:spec.from.z+dz*along,
    heading:heading+(move?0:Math.PI*ease(clamp((t-walk)/TURN_TIME,0,1))),
    walking:step.speed>0.01,pace:step.speed,
    gait:(step.u*distance/.97)*TAU+(back?1.5:0),turning:!move,
  };
}

// Play patches are deliberately off the driveways and porch paths, on the
// private side of the mown front lawn. These are ambient, not mission actors.
export const CHESTER_YARD_PLAY=Object.freeze([
  Object.freeze({id:'rowan-lawn',house:'rowan',x:-44.5,z:-18.1,phase:0,styles:[1,4]}),
  Object.freeze({id:'pierre-lawn',house:'pierre',x:45.5,z:-17.1,phase:1.2,styles:[2,6]}),
]);
const DOG_WALKERS=Object.freeze({
  'chester-walker-rowan':{id:'rowan-dog',fur:'#a47045',trim:'#45342a',collar:'#ab4741'},
  'chester-walker-pierre':{id:'pierre-dog',fur:'#332f2c',trim:'#e0c4a0',collar:'#4d877e'},
});
export function sampleChesterDog(spec,seconds=0){
  const pose=sampleChesterWalker(spec,seconds);
  return {...pose,x:pose.x-Math.sin(pose.heading)*.17,z:pose.z+.57};
}
export function sampleChesterYardPlay(spec,seconds=0){
  const t=seconds*1.08+spec.phase;
  const ball={x:spec.x+.72*Math.sin(t),z:spec.z+.49*Math.sin(t*2),y:.12+.25*Math.pow(Math.sin(t*2),2)};
  const kids=spec.styles.map((style,i)=>{
    const a=t+i*Math.PI;
    const x=spec.x+1.48*Math.cos(a),z=spec.z+1.15*Math.sin(a);
    return {id:spec.id+'-kid-'+i,style,scale:i===0?.68:.73,x,z,height:.015,
      heading:Math.atan2(ball.x-x,ball.z-z),gait:a*5,pace:.87};
  });
  return {ball,kids};
}

function merged(...geometries){
  const g=mergeGeometries(geometries,false);
  for(const geo of geometries)geo.dispose();
  return g;
}
function oval(x,y,z,sx,sy,sz){
  return new THREE.SphereGeometry(1,8,6).scale(sx,sy,sz).translate(x,y,z);
}
function taper(top,bottom,height,depth=1,y=0){
  return new THREE.CylinderGeometry(top,bottom,height,8).scale(1,1,depth).translate(0,y,0);
}
function shiftedBox(w,h,d,x,y,z){
  return new THREE.BoxGeometry(w,h,d).translate(x,y,z);
}
function createGeometry(){
  // Broad shoulders and open collar, sculpted profiles and bent limb joints
  // instead of one extruded doll. Each part is shared by all walkers.
  const torso=merged(taper(.188,.133,.396,.62,1.18),oval(0,1.372,-.012,.210,.089,.117),
    taper(.142,.146,.064,.74,.965),taper(.082,.119,.067,.82,1.434));
  const faceParts=[oval(0,1.596,.006,.094,.117,.096),oval(0,1.538,.022,.084,.061,.077),
    oval(0,1.584,.093,.021,.032,.027),oval(-.093,1.584,.004,.018,.028,.021),
    oval(.093,1.584,.004,.018,.028,.021),taper(.048,.056,.117,.89,1.439)];
  const tint=(geometry,r,g,b)=>{
    const color=new Float32Array(geometry.attributes.position.count*3);
    for(let i=0;i<color.length;i+=3){color[i]=r;color[i+1]=g;color[i+2]=b;}
    geometry.setAttribute('color',new THREE.BufferAttribute(color,3));
    return geometry;
  };
  const head=merged(...faceParts.map(g=>tint(g,1,1,1)),...[-1,1].flatMap(side=>[
    tint(oval(side*.037,1.601,.084,.015,.007,.012),.76,.73,.68),
    tint(oval(side*.037,1.601,.095,.006,.006,.004),.13,.11,.10),
    tint(oval(side*.036,1.603,.098,.0025,.0025,.0018),1,.96,.91),
  ]));
  const hair=merged(new THREE.SphereGeometry(1,9,6,0,TAU,0,Math.PI*.59).scale(.101,.116,.101).translate(0,1.602,-.016),
    oval(0,1.593,-.043,.095,.095,.072),oval(-.045,1.699,-.005,.066,.026,.074));
  // Two connected sections share each dynamic instanced draw. Each section
  // includes its own rounded joint cap so a bend never pulls a limb apart.
  const sleeve=merged(taper(.054,.039,.239,.87,-.12),oval(0,0,0,.053,.036,.05));
  const mitt=oval(0,0,.004,.031,.045,.034);
  const leg=merged(taper(.082,.053,.39,.86,-.195),oval(0,0,0,.071,.045,.057));
  const shoe=merged(oval(0,0,.048,.057,.045,.124),oval(0,-.027,.04,.054,.015,.111));
  return {torso,head,hair,sleeve,mitt,leg,shoe};
}
function outfitBatch(root,walkers){
  const bodies=createGeometry();
  const mats={
    cloth:new THREE.MeshStandardMaterial({roughness:.88,metalness:0}),
    skin:new THREE.MeshStandardMaterial({roughness:.69,metalness:0}),
    face:new THREE.MeshStandardMaterial({roughness:.68,metalness:0,vertexColors:true}),
    hair:new THREE.MeshStandardMaterial({roughness:.76,metalness:0}),
    shoe:new THREE.MeshStandardMaterial({roughness:.74,metalness:0}),
  };
  const make=(name,mat,parts=1)=>{
    const m=new THREE.InstancedMesh(bodies[name],mats[mat],walkers.length*parts);
    m.name='chester-sidewalk-'+name;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.receiveShadow=true;
    m.frustumCulled=false;
    root.add(m);return m;
  };
  const torso=make('torso','cloth'),head=make('head','face'),hair=make('hair','hair');
  const sleeves=make('sleeve','cloth',4),hands=make('mitt','skin',2);
  const legs=make('leg','cloth',4),shoes=make('shoe','shoe',2);
  const meshes=[torso,head,hair,sleeves,hands,legs,shoes];
  const part=new THREE.Object3D(), base=new THREE.Object3D(), matrix=new THREE.Matrix4();
  walkers.forEach((w,i)=>{
    const t=finishProfiles[w.style];
    [[torso,t.top],[head,t.skin],[hair,t.hair]].forEach(([mesh,color])=>mesh.setColorAt(i,new THREE.Color(color)));
    for(let k=0;k<2;k++){
      for(const [mesh,color] of [[sleeves,t.top],[legs,t.bottom]]) {
        mesh.setColorAt(i*4+k*2,new THREE.Color(color));
        mesh.setColorAt(i*4+k*2+1,new THREE.Color(color));
      }
      hands.setColorAt(i*2+k,new THREE.Color(t.skin));shoes.setColorAt(i*2+k,new THREE.Color(t.shoe));
    }
  });
  for(const mesh of meshes)mesh.instanceColor.needsUpdate=true;

  function local(mesh,index,x,y,z,swing=0,xz=1,sy=1){
    part.position.set(x,y,z);part.rotation.set(swing,0,0);part.scale.set(xz,sy,xz);
    part.updateMatrix();matrix.multiplyMatrices(base.matrix,part.matrix);
    mesh.setMatrixAt(index,matrix);
  }
  return {
    meshes,
    lay(spec,i,pose){
      const t=finishProfiles[spec.style], stride=Math.sin(pose.gait)*pose.pace;
      const bounce=(1-Math.cos(pose.gait*2))*.013*pose.pace;
      base.position.set(pose.x,(pose.height??WALK_HEIGHT)+bounce,pose.z);
      base.rotation.y=pose.heading;
      const height=t.scale*(spec.scale??1);
      base.scale.set(height*t.girth,height,height*t.girth);
      base.updateMatrix();
      [[torso,0,1],[head,.004,1],[hair,1.60*(1-t.hairTall),t.hairTall]].forEach(([mesh,y,sy])=>
        local(mesh,i,0,y,0,0,1,sy));
      for(let k=0;k<2;k++){
        const side=k===0?-1:1,index=i*2+k,bone=i*4+k*2;
        const arm=side*stride*.34,hip=-side*stride*.34;
        const transfer=Math.max(0,-side*Math.cos(pose.gait))*pose.pace;
        const knee=hip+transfer*.42;
        const elbow=arm-.16-transfer*.18;
        const elbowY=1.367-.239*Math.cos(arm),elbowZ=-.005-.239*Math.sin(arm);
        local(sleeves,bone,side*.205,1.367,-.005,arm);
        local(sleeves,bone+1,side*.205,elbowY,elbowZ,elbow,.81,.86);
        local(hands,index,side*.205,elbowY-.224*Math.cos(elbow),elbowZ-.224*Math.sin(elbow),elbow);
        const kneeY=.831-.39*Math.cos(hip),kneeZ=-.39*Math.sin(hip);
        local(legs,bone,side*.084,.831,0,hip);
        local(legs,bone+1,side*.084,kneeY,kneeZ,knee,.72,.95);
        const footY=kneeY-.392*Math.cos(knee)-bounce;
        const footZ=kneeZ-.392*Math.sin(knee);
        local(shoes,index,side*.084,Math.max(.042,footY),footZ,-transfer*.19);
      }
    },
    flush(){for(const mesh of meshes)mesh.instanceMatrix.needsUpdate=true;},
  };
}

function dogActor(root,style){
  const group=new THREE.Group();
  group.name='chester-sidewalk-dog-'+style.id;
  const paint=(color)=>new THREE.MeshStandardMaterial({color,roughness:.87});
  const fur=paint(style.fur),trim=paint(style.trim),collar=paint(style.collar);
  const add=(g,mat,host=group)=>{
    const mesh=new THREE.Mesh(g,mat);mesh.receiveShadow=true;host.add(mesh);return mesh;
  };
  add(merged(oval(0,.32,0,.148,.137,.29),oval(0,.342,.157,.146,.143,.14),
    oval(0,.425,.251,.106,.113,.116),oval(0,.405,.329,.086,.064,.109)),fur);
  add(merged(oval(-.084,.433,.233,.042,.104,.055),oval(.084,.433,.233,.042,.104,.055),
    oval(0,.418,.421,.043,.032,.026),oval(-.058,.456,.329,.013,.014,.015),oval(.058,.456,.329,.013,.014,.015),
    oval(0,.289,.182,.087,.084,.053)),trim);
  add(new THREE.TorusGeometry(.083,.018,5,12).rotateX(-.37).translate(0,.364,.213),collar);
  const tail=new THREE.Group();tail.position.set(0,.351,-.243);group.add(tail);
  add(taper(.039,.014,.208,.9).rotateX(-.91).translate(0,.06,-.084),fur,tail);
  const legs=[];
  for(const side of [-1,1])for(const end of [-1,1]){
    const leg=new THREE.Group();leg.position.set(side*.10,.262,end*.179);group.add(leg);
    add(merged(taper(.040,.023,.215,.94,-.103),oval(0,-.226,.025,.041,.029,.058)),fur,leg);
    legs.push({leg,sign:side*end});
  }
  const rope=new THREE.BufferGeometry();
  const points=new THREE.BufferAttribute(new Float32Array(9),3).setUsage(THREE.DynamicDrawUsage);
  rope.setAttribute('position',points);
  const leash=new THREE.Line(rope,new THREE.LineBasicMaterial({color:0x463932}));
  leash.name=group.name+'-leash';leash.frustumCulled=false;root.add(group,leash);
  return {
    lay(p,d){
      group.position.set(d.x,WALK_HEIGHT+.025*Math.abs(Math.sin(d.gait*1.9))*d.pace,d.z);
      group.rotation.y=d.heading;
      tail.rotation.y=Math.sin(d.gait*1.95)*.55;
      for(const {leg,sign} of legs)leg.rotation.x=sign*Math.sin(d.gait*1.85)*.42*d.pace;
      const leadX=d.x+Math.sin(d.heading)*.213,leadZ=d.z+Math.cos(d.heading)*.213;
      points.setXYZ(0,p.x,WALK_HEIGHT+.91,p.z+.21);
      points.setXYZ(1,(p.x+leadX)*.5,WALK_HEIGHT+.51,(p.z+.21+leadZ)*.5);
      points.setXYZ(2,leadX,group.position.y+.375,leadZ);
      points.needsUpdate=true;
    },
  };
}
function yardPlayBatch(root,patches){
  const ballShape=new THREE.IcosahedronGeometry(.12,1);
  const balls=patches.map(p=>{
    const mat=new THREE.MeshStandardMaterial({color:'#d2aa54',roughness:.68,flatShading:true});
    const ball=new THREE.Mesh(ballShape,mat);
    ball.name='chester-yard-ball-'+p.id;root.add(ball);return ball;
  });
  const kids=outfitBatch(root,patches.flatMap(p=>sampleChesterYardPlay(p).kids));
  return {
    update(seconds){
      patches.forEach((patch,i)=>{
        const {ball,kids:players}=sampleChesterYardPlay(patch,seconds);
        balls[i].position.set(ball.x,ball.y,ball.z);
        balls[i].rotation.set(seconds*2.1,seconds*3.5,0);
        players.forEach((pose,j)=>kids.lay(pose,i*2+j,pose));
      });
      kids.flush();
    },
  };
}

function parkedFleet(root,specs,build){
  const group=new THREE.Group();group.name='chester-parked-vehicles';
  for(const spec of specs){
    const c=build(spec);
    c.name=spec.id;c.position.set(spec.x,spec.y,spec.z);c.rotation.y=spec.heading;
    c.userData.ambientParking={bay:spec.label,kind:spec.kind,interactive:false};
    group.add(c);
  }
  root.add(group);
  return group;
}

/**
 * Streets only: no mission actor, world collision, save, audio, or HUD hook.
 * Frame matrices are updated at 24/15 Hz without skipping simulation time.
 */
export function buildChesterSidewalkLife({settings={},makeParkedVehicle=buildChesterNpcVehicle}={}){
  const low=settings.mobile||settings.detail==='low'||settings.quality==='low';
  const walkers=CHESTER_SIDEWALK_WALKERS.slice(0,low?5:8);
  const parkedCars=CHESTER_PARKED_CARS.slice(0,low?2:4);
  const root=new THREE.Group(),walk=new THREE.Group();
  root.name='chester-sidewalk-life';walk.name='chester-sidewalk-ambient-walkers';root.add(walk);
  const parkedRoot=parkedFleet(root,parkedCars,makeParkedVehicle);
  const crossSpec={id:'chester-main-crossing-walker',style:3};
  const actor=outfitBatch(walk,[...walkers,crossSpec]);
  const crossing={phase:'curb',pause:5.5,z:MAIN_CROSSING.nearZ,dir:1,request:false};
  const reactions=new Map();
  function driverReaction(id,pose,context,dt,inRoad=false){
    const cue=pedestrianDriverCue(pose,context.vehicle,context.horn);
    if(cue)reactions.set(id,{...cue,left:cue.reason==='horn'?1.4:.18});
    const response=reactions.get(id);
    if(!response)return pose;
    response.left-=dt;
    if(response.left<=0){reactions.delete(id);return pose;}
    // A pedestrian already on the zebra keeps moving out of the carriageway.
    return inRoad?{...pose,reaction:response.reason}:
      {...pose,heading:response.heading,pace:0,walking:false,reaction:response.reason};
  }
  function stepCrossing(dt,context){
    crossing.pause=Math.max(0,crossing.pause-dt);
    const {nearZ,farZ,x,halfWidth}=MAIN_CROSSING;
    const vehicle=context.vehicle;
    const cue=pedestrianDriverCue({x,z:crossing.z},vehicle,context.horn);
    const playerInZebra=vehicle && Math.abs(vehicle.x-x)<halfWidth+2.65 &&
      vehicle.z>nearZ-1.2&&vehicle.z<farZ+1.2;
    if(crossing.phase==='curb'){
      crossing.request=crossing.pause<=0;
      if(crossing.request&&!cue&&!playerInZebra&&!crossingOccupied(context.trafficBoxes??[]))
        crossing.phase='crossing';
    }else{
      const finish=crossing.dir>0?farZ:nearZ;
      crossing.z+=crossing.dir*Math.min(Math.abs(finish-crossing.z),dt*1.58);
      if(Math.abs(finish-crossing.z)<1e-5){
        crossing.dir*=-1;crossing.phase='curb';crossing.pause=12;crossing.request=false;
      }
    }
    const moving=crossing.phase==='crossing';
    return driverReaction(crossSpec.id,{x,z:crossing.z,heading:crossing.dir>0?0:Math.PI,
      gait:(crossing.z-nearZ)*TAU/.97,pace:moving?1:0,walking:moving,phase:crossing.phase,
      height:moving?.077:WALK_HEIGHT},context,dt,moving);
  }

  const life=new THREE.Group();life.name='chester-yard-ambient-life';root.add(life);
  const dogs=walkers.filter(w=>DOG_WALKERS[w.id]).map(w=>({w,...dogActor(life,DOG_WALKERS[w.id])}));
  const patches=CHESTER_YARD_PLAY.slice(0,low?1:2);
  const yard=yardPlayBatch(life,patches);
  let elapsed=0,updates=0,pending=0;
  const threshold=1/(low?15:24);
  let crossPose=stepCrossing(0,{}), poses=walkers.map(spec=>sampleChesterWalker(spec,0));
  const pathTime=walkers.map(()=>0);
  function flush(){
    walkers.forEach((spec,i)=>actor.lay(spec,i,poses[i]));
    actor.lay(crossSpec,walkers.length,crossPose);
    actor.flush();
    dogs.forEach(d=>{const i=walkers.indexOf(d.w);d.lay(poses[i],sampleChesterDog(d.w,pathTime[i]));});
    yard.update(elapsed);
    updates++;
  }
  flush();
  return {
    root,walkers,parkedCars,parkedRoot,
    crossingTraffic:()=>({crossing:crossing.request,
      pedestrians:crossing.phase==='crossing'?[crossPose]:[]}),
    update(delta,context={}){
      if(!Number.isFinite(delta)||delta<=0)return;
      const dt=Math.min(delta,.25);
      pending+=dt;elapsed+=dt;
      crossPose=stepCrossing(dt,context);
      poses=walkers.map((spec,i)=>{
        const pose=driverReaction(spec.id,sampleChesterWalker(spec,pathTime[i]),context,dt);
        if(!pose.reaction)pathTime[i]+=dt;
        return pose;
      });
      if(pending<threshold)return;
      pending%=threshold;flush();
    },
    snapshot:()=>({elapsed,updates,walkers:walkers.map((w,i)=>({id:w.id,label:w.label,...poses[i]})),
      crossing:{...crossPose,request:crossing.request},
      dogs:dogs.map(d=>({id:DOG_WALKERS[d.w.id].id,...sampleChesterDog(d.w,pathTime[walkers.indexOf(d.w)])})),
      yardPlay:patches.map(p=>({id:p.id,...sampleChesterYardPlay(p,elapsed)}))}),
  };
}
