import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { nightFactor } from '../lighting.js';

export const STUDIO_ROW_WALK = Object.freeze([
  { id:'row-walker', type:'walk', from:[-143,-112.2], to:[-126,-112.2], speed:1.13, phase:4.5 },
  { id:'row-dog', type:'dog', from:[-111,-112.1], to:[-102,-112.1], speed:1.0, phase:1.2 },
  { id:'row-jogger', type:'jog', from:[-82,-111.1], to:[-68,-111.1], speed:2.45, phase:3.9 },
]);
export const ROCK_HILL_WALK = Object.freeze([
  { id:'rock-walker', type:'walk', from:[-53,610.8], to:[-42,610.8], speed:1.15, phase:2, y:.109 },
  { id:'rock-dog', type:'dog', from:[-56,617.7], to:[-43,617.7], speed:1.02, phase:4, y:.109 },
  { id:'rock-jogger', type:'jog', from:[-60.4,588], to:[-60.4,596], speed:2.3, phase:4.1, y:.109 },
]);
const colors=['#526d78','#995a46','#647750','#745883'];
const clamp = THREE.MathUtils.clamp;
const wrap = (n,d)=>((n%d)+d)%d;
const sin = Math.sin;
export function sampleRoadsideActor(route,time) {
  const [x,z]=route.from, [endX,endZ]=route.to;
  const dx=endX-x,dz=endZ-z,len=Math.hypot(dx,dz);
  const leg=len/(route.speed||1);
  const q=wrap(time+(route.phase||0),2*(leg+.55));
  const back=q>=leg+.55;
  const step=q%(leg+.55);
  const f=clamp(step/leg,0,1);
  const along=back?1-f:f;
  const turn=clamp((step-leg)/.55,0,1);
  return {x:x+dx*along,z:z+dz*along,y:route.y??.12,
    yaw:Math.atan2(dx,dz)+(back?Math.PI:0)+Math.PI*turn,
    gait:step<leg?sin(time*(route.type==='jog'?15:8))*1.0:0};
}
const boxGeo=(w,h,d,x=0,y=0,z=0)=>new THREE.BoxGeometry(w,h,d).translate(x,y,z);
function merged(parts) {
  const result=mergeGeometries(parts);
  parts.forEach(p=>p.dispose());return result;
}
export function mountRoadsideLife(root,routes,{mobile=false,rate=mobile?12:22}={}) {
  const group=new THREE.Group(); group.name='regional-roadside-life';
  root.add(group);
  const bodyGeo=merged([boxGeo(.36,.58,.19,0,1.16),boxGeo(.11,.5,.14,-.225,1.13),boxGeo(.11,.5,.14,.225,1.13)]);
  const headGeo=new THREE.SphereGeometry(.11,mobile?6:8,6).translate(0,1.56,0);
  const legGeo=boxGeo(.13,.64,.15,0,-.29);
  const dogs=routes.filter(r=>r.type==='dog');
  const dogGeo=dogs.length?merged([boxGeo(.24,.27,.47,0,.25),boxGeo(.20,.22,.19,0,.37,.25),
    boxGeo(.07,.33,.07,-.08,.167,-.16),boxGeo(.07,.33,.07,.08,.167,-.16),
    boxGeo(.07,.33,.07,-.08,.167,.16),boxGeo(.07,.33,.07,.08,.167,.16),
    boxGeo(.07,.07,.27,0,.34,-.30)]):null;
  const add=(geo,count,name,color)=>{
    const out=new THREE.InstancedMesh(geo,new THREE.MeshStandardMaterial({color,roughness:.86}),count);
    out.name=name;out.frustumCulled=false;out.instanceMatrix.setUsage(THREE.DynamicDrawUsage);group.add(out);return out;
  };
  const body=add(bodyGeo,routes.length,'living-sidewalk-coats',0xffffff);
  const heads=add(headGeo,routes.length,'living-sidewalk-faces',0xffffff);
  const legs=add(legGeo,routes.length*2,'living-sidewalk-gait',0x28323d);
  const dog=dogGeo?add(dogGeo,dogs.length,'living-sidewalk-dogs',0xa07150):null;
  routes.forEach((_,i)=>{
    body.setColorAt(i,new THREE.Color(colors[i%colors.length]));
    heads.setColorAt(i,new THREE.Color(['#8d5841','#b38362','#d1a47c'][i%3]));
  });
  const actor=new THREE.Object3D(), step=new THREE.Object3D(), m=new THREE.Matrix4();
  let now=0,last=-Infinity;
  function flush() {
    let d=0;
    routes.forEach((route,i)=>{
      const p=sampleRoadsideActor(route,now);
      actor.position.set(p.x,p.y+Math.abs(p.gait)*.028,p.z);actor.rotation.set(0,p.yaw,0);actor.updateMatrix();
      body.setMatrixAt(i,actor.matrix);heads.setMatrixAt(i,actor.matrix);
      for(let k=0;k<2;k++){
        step.position.set((k?1:-1)*.10,.87,0);step.rotation.set((k?1:-1)*p.gait*.57,0,0);step.updateMatrix();
        legs.setMatrixAt(i*2+k,m.multiplyMatrices(actor.matrix,step.matrix));
      }
      if(route.type==='dog'){
        step.position.set(.62,-.02,.29);step.rotation.set(Math.abs(p.gait)*.08,0,0);step.updateMatrix();
        dog.setMatrixAt(d++,m.multiplyMatrices(actor.matrix,step.matrix));
      }
    });
    for(const mesh of group.children)mesh.instanceMatrix.needsUpdate=true;
  }
  flush();
  return {group,update(delta,{ambientTime,focus,maxDistance=70}={}) {
    now=Number.isFinite(ambientTime)?ambientTime:now+Math.max(0,Math.min(.25,delta||0));
    group.visible=!focus || routes.some(route=>{
      const cx=(route.from[0]+route.to[0])*.5,cz=(route.from[1]+route.to[1])*.5;
      return (cx-focus.x)**2+(cz-focus.z)**2 < maxDistance*maxDistance;
    });
    if(group.visible && (now-last>=1/rate || now<last)){last=now;flush();}
  }, snapshot:()=>routes.map(route=>({id:route.id,type:route.type,...sampleRoadsideActor(route,now)}))};
}

// Charlotte-inspired silhouettes: stepped crowns, the Hearst-style spire,
// foreground trees and far ridges all cost three batch draws, no texture load.
const SKYLINE=[
  [-128,24,60],[-102,19,81],[-76,23,72],[-51,25,106],[-26,19,91],
  [1,32,145,1],[32,26,116,2],[65,28,92],[95,20,71],[123,18,56],[150,35,55],
];
export function skylineProjection(focus,{depth=84,centerX=80,worldZ=1175}={}) {
  const distance=Math.max(170,worldZ-focus.z);
  return {scale:depth/distance, x:focus.x+(centerX-focus.x)*depth/distance,z:focus.z+depth,distance};
}
export function mountCharlotteSkyline(root,{mobile=false}={}) {
  const group=new THREE.Group();group.name='i77-charlotte-uptown-horizon';root.add(group);
  const towers=[],lights=[],ridges=[];
  for(const [i,[x,w,h,spire]] of SKYLINE.entries()){
    const z=(i*17)%42;
    towers.push(boxGeo(w,h,17,x,h/2,z),boxGeo(w*.75,7,13,x,h+3,z));
    if(spire)towers.push(boxGeo(w*.40,13,9,x,h+12,z),boxGeo(1.8,17,1.8,x,h+26,z));
    for(let row=2;row<h/9;row+=mobile?3:2)for(let c=-1;c<=1;c++)if((row*3+c+i)%4)
      lights.push(boxGeo(w*.16,1.9,.10,x+c*w*.26,row*9,z-8.56));
  }
  for(let i=-6;i<=6;i++){
    const width=92+(i*i%3)*21,height=17+(Math.cos(i*.78)+1)*11;
    ridges.push(new THREE.SphereGeometry(1,10,6).scale(width,height,12).translate(i*74,4,50+(i*i%4)*12));
    const foot=new THREE.ConeGeometry(18,23,6).translate(i*64+23,7,-16+(i*i%7));
    ridges.push(foot);
  }
  // Convert just ridges into a consistent indexed attribute set.
  const cleanRidges=ridges.map(g=>{g.deleteAttribute('uv');return g;});
  const mb=color=>new THREE.MeshBasicMaterial({color,fog:false,toneMapped:false});
  const skyline=new THREE.Mesh(merged(towers),mb('#687a94'));skyline.name='uptown-distant-towers';
  const windows=new THREE.Mesh(merged(lights),mb('#c5b18c'));windows.name='uptown-horizon-lights';
  const ridge=new THREE.Mesh(merged(cleanRidges),mb('#576e75'));ridge.name='piedmont-horizon';
  group.add(ridge,skyline,windows);
  const colors={day:new THREE.Color('#70849c'),night:new THREE.Color('#1c2a47'),
    dayHill:new THREE.Color('#698383'),nightHill:new THREE.Color('#182e3b')};
  function update(focus,hour=14) {
    if(!focus || !Number.isFinite(focus.z))return;
    const p=skylineProjection(focus);
    group.position.set(p.x,-2,p.z);group.scale.setScalar(p.scale);
    const night=nightFactor(hour);
    skyline.material.color.copy(colors.day).lerp(colors.night,night);
    ridge.material.color.copy(colors.dayHill).lerp(colors.nightHill,night);
    windows.visible=night>.10;
    windows.material.color.setRGB(.48+night*.32,.35+night*.29,.24+night*.17);
  }
  update({x:2.6,z:20},14);
  return {group,update};
}

/** Composite a small physical frontage beyond actual glazing, not a video
 * texture. The same session clock drives it while a room is active. */
export function mountStreetWindow(root,{wallZ,firstX=3,lastX=10,mobile=false}={}) {
  const group=new THREE.Group(); group.name='living-street-window'; root.add(group);
  const mat=(color,opts={})=>new THREE.MeshStandardMaterial({color,roughness:.90,...opts});
  const asphalt=mat('#444951'),stone=mat('#77786e'),facade=mat('#765950'),roof=mat('#332e35'),crown=mat('#486044');
  const side=firstX+lastX;
  const arrangement=[
    ['window-forefootway', stone,boxGeo(32,.13,4,side*.5,-.04,wallZ+2.2)],
    ['window-street-carside', asphalt,boxGeo(32,.10,7,side*.5,-.03,wallZ+7.7)],
    ['window-street-apron', stone,boxGeo(32,.14,4,side*.5,-.03,wallZ+13.1)],
    ['window-facade-brick',facade,merged([boxGeo(12,7,6,-1,3.5,wallZ+17),boxGeo(9,6.6,5,13,3.3,wallZ+16.5),boxGeo(5.5,7.8,6,21,3.9,wallZ+17)])],
    ['window-facade-roof',roof,merged([boxGeo(12,1.1,6,-1,7,wallZ+17),boxGeo(9,.7,5,13,6.8,wallZ+16.5),boxGeo(5.5,1,6,21,7.8,wallZ+17)])],
    ['window-street-tree',crown,merged([-3,11,17].map((x,i)=>new THREE.SphereGeometry(1,8,5).scale(1.1,1.8,1.1).translate(x,2.65+i*.2,wallZ+12.5)))],
  ];
  for(const [name,material,geometry] of arrangement){
    const mesh=new THREE.Mesh(geometry,material);mesh.name=name;group.add(mesh);
  }
  const walker=(id,type,x0,x1,z,speed,phase)=>({id,type,from:[x0,wallZ+z],to:[x1,wallZ+z],speed,phase,y:.03});
  const actors=mountRoadsideLife(group,[
    walker('window-walker','walk',-3,17,2,1.18,4.9),
    walker('window-jogger','jog',-3,19,2.9,2.4,3.1),
    walker('window-dogwalker','dog',-1,20,3.4,1.1,16.7),
  ],{mobile});
  const movingFleet=new THREE.InstancedMesh(boxGeo(2,.95,4,0,.43),mat('#ffffff'),2);
  movingFleet.name='window-city-bus-and-van';movingFleet.frustumCulled=false;
  const glass=new THREE.InstancedMesh(boxGeo(1.78,.58,2.8,0,1.14),mat('#2b3d4c'),2);
  glass.name='window-moving-traffic-glass';glass.frustumCulled=false;
  const lights=new THREE.InstancedMesh(boxGeo(1.55,.18,.08,0,.57,2.02),new THREE.MeshBasicMaterial({color:'#f8d7a1'}),2);
  lights.name='window-vehicle-position-lights';lights.frustumCulled=false;
  group.add(movingFleet,glass,lights);
  movingFleet.setColorAt(0,new THREE.Color('#e1d2ab'));movingFleet.setColorAt(1,new THREE.Color('#456f84'));
  const car=new THREE.Object3D();
  const base=new THREE.Color('#765950'),nightColor=new THREE.Color('#272f41');
  let now=0,last=-Infinity;
  function update(delta,context={}) {
    now=Number.isFinite(context.ambientTime)?context.ambientTime:now+Math.max(0,Math.min(.25,delta||0));
    actors.update(delta,{ambientTime:now});
    if(now-last<1/(mobile?12:20) && now>=last)return;
    last=now;
    for(let i=0;i<2;i++){
      const direction=i?1:-1;
      car.position.set(direction*(wrap(now*(i?5.5:7.2)+i*18,48)-24)+side*.5,0,wallZ+5.6+i*3);
      car.rotation.y=direction*Math.PI/2;car.scale.set(1,i?.98:1.37,i?1:1.52);car.updateMatrix();
      movingFleet.setMatrixAt(i,car.matrix);glass.setMatrixAt(i,car.matrix);lights.setMatrixAt(i,car.matrix);
    }
    movingFleet.instanceMatrix.needsUpdate=true;glass.instanceMatrix.needsUpdate=true;lights.instanceMatrix.needsUpdate=true;
    const evening=nightFactor(context.hour??12);lights.visible=evening>.18;
    facade.color.copy(base).lerp(nightColor,evening*.70);
  }
  update(0);
  return {group, update,snapshot:actors.snapshot};
}
