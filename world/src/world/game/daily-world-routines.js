/** Ambient shift changes follow the career's in-game clock, not wall time.
 * These residents are never quest actors. The Chester household keeps its
 * existing real chair/cooktop routes, and the pickup match keeps its own players.
 */
import * as THREE from 'three';
import { createCrowd } from './crowd-figures.js';
import { ROOF_HEIGHT } from '../life/uptown-plaza.js';
import { venueById, isVenueOpen } from '../venues.js';

const site=(id,scene,area,points,window,activity,y=0)=>Object.freeze({
  id,scene,area,points:Object.freeze(points.map(([x,z])=>Object.freeze({x,z,y}))),
  window:Object.freeze(window),activity,
});

export const DAILY_ROUTINE_SITES=Object.freeze([
  site('chester-after-school','scene-neighborhood','Chester Park',
    [[59,23.8],[60.8,23.8],[61.2,25]], [14,20], 'pickup'),
  site('rock-hill-early-shift','scene-corridor','Rock Hill',
    [[-63,591],[-61,591],[-63,592.6]], [6,12], 'work',.06),
  site('rock-hill-break','scene-corridor','Rock Hill',
    [[-63,591],[-61,591],[-63,592.6]], [12,20], 'social',.06),
  site('meridian-breakfast','scene-venue-meridian-diner','Meridian Diner',
    [[-4.5,-2.9],[-3.7,-2.5],[-5.2,-1.9]], [7,11], 'coffee'),
  site('meridian-lunch','scene-venue-meridian-diner','Meridian Diner',
    [[-4.5,-2.9],[-3.7,-2.5],[-5.2,-1.9]], [11,15], 'meal'),
  site('meridian-supper','scene-venue-meridian-diner','Meridian Diner',
    [[-4.5,-2.9],[-3.7,-2.5],[-5.2,-1.9]], [17,22], 'meal'),
  site('uptown-rooftop-night','scene-venue-uptown-arena','Uptown Rooftop',
    [[27.5,1.4],[28.5,2.2],[28.7,.5]], [20,2], 'dance',ROOF_HEIGHT),
]);

const wrap=(value,range)=>((value%range)+range)%range;
const validHour=hour=>wrap(Number.isFinite(hour)?hour:12,24);
const inRange=(hour,[from,to])=>from<to?hour>=from&&hour<to:hour>=from||hour<to;
const copySnapshot=({id,area,activity})=>({id,area,activity});

export function dailyRoutinePlan(scene,hour){
  const h=validHour(hour);
  const venue=scene?.startsWith('scene-venue-')?venueById(scene.slice(12)):null;
  if(venue && !isVenueOpen(venue,h))return [];
  return DAILY_ROUTINE_SITES.filter(row=>scene===row.scene && inRange(h,row.window));
}

function freePoint(point, scene={}){
  const {x,y,z}=point;
  const colliders=scene.colliders||[];
  return !colliders.some(box=>
    [box.minX,box.maxX,box.minZ,box.maxZ].every(Number.isFinite)&&
    (box.minY??0)<y+1.65&&(box.maxY??Infinity)>y+.04&&
    x+.36>box.minX&&x-.36<box.maxX&&z+.36>box.minZ&&z-.36<box.maxZ);
}

const palette=['#804d55','#38556d','#66503d'];
const propColors={coffee:'#dbb17e',meal:'#decead',work:'#bf9b51',pickup:'#b96d30'};
const countFor=(type,low)=>low?(type==='coffee'||type==='work'?1:2):3;
const facing=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);

export function routinePose(site,point,index,elapsed,{reducedMotion=false}={}){
  const t=reducedMotion?0:elapsed+iPhase(index);
  let x=point.x,z=point.z,y=point.y;
  const centre=site.points[1]||point;
  let heading=facing(point,centre);
  if(site.activity==='work'){
    x+=Math.sin(t*.52)*.16;
    z+=Math.sin(t*.26)*.13;
    heading=Math.PI*.5+Math.sin(t*.5)*.30;
    y+=Math.abs(Math.sin(t*2.1))*.025;
  }else if(site.activity==='dance'){
    x+=Math.sin(t*2.1)*.14;
    z+=Math.cos(t*2)*.10;
    y+=Math.max(0,Math.sin(t*4.2))*.10;
    heading+=Math.sin(t)*.38;
  }else if(site.activity==='pickup'){
    const bounce=Math.max(0,Math.sin(t*2));
    y+=bounce*.025;
    heading=-.4+Math.sin(t*.6)*.26;
  }else {
    heading+=Math.sin(t*.51)*.19;
  }
  return {x,z,heading,lift:y};
}
function iPhase(index){return index*.173;}

export function mountDailyWorldRoutines({root,sceneId,sceneInfo={},settings={}}={}){
  if(!root?.isObject3D)return null;
  const local=new Map(DAILY_ROUTINE_SITES.filter(row=>row.scene===sceneId)
    .map(row=>[row,row.points.filter(p=>freePoint(p,sceneInfo))]).filter(([,points])=>points.length));
  if(!local.size)return null;
  // Reuse one crowd batch and optional one instance per prop style, regardless
  // of how many shifts reuse the same location. Inactive scenes submit no draw.
  const owner=new THREE.Group();owner.name='daily-world-routines';owner.visible=false;root.add(owner);
  const people=createCrowd({count:3,seed:941,coats:palette});
  people.addTo(owner);
  people.setVisible(0);
  const props=new Map();
  const poseObject=new THREE.Object3D();
  let current=null, activeCount=0, refresh=Infinity, elapsed=0, lastHour=null;
  let lastFocusX=null,lastFocusZ=null,lastLow=null;
  function propFor(type){
    if(!Object.hasOwn(propColors,type))return null;
    if(props.has(type))return props.get(type);
    const geo=type==='pickup'?new THREE.SphereGeometry(.105,8,6)
      : type==='coffee'?new THREE.CylinderGeometry(.055,.04,.115,8)
      : new THREE.BoxGeometry(.14,.075,.105);
    const mat=new THREE.MeshStandardMaterial({color:propColors[type],roughness:.83});
    const mesh=new THREE.InstancedMesh(geo,mat,3);
    mesh.name='routine-prop-'+type;mesh.frustumCulled=false;mesh.visible=false;
    owner.add(mesh);props.set(type,mesh);return mesh;
  }
  function update(dt,{hour=12,x,z,y=0,mobile=settings.mobile,reducedMotion=settings.reducedMotion}={}){
    if(!Number.isFinite(dt)||dt<0)return;
    const low=Boolean(mobile), time=validHour(hour);
    refresh+=Math.min(.20,dt);elapsed+=Math.min(.20,dt);
    if(Math.floor(time)!==Math.floor(lastHour??-1)||low!==lastLow||
        lastFocusX===null||Math.hypot(x-lastFocusX,z-lastFocusZ)>2)refresh=Infinity;
    if(refresh<(low?.125:.065))return;
    refresh=0;lastHour=time;lastFocusX=x;lastFocusZ=z;lastLow=low;
    const radius=low?25:42;
    current=dailyRoutinePlan(sceneId,time).find(row=>local.has(row)&&
      local.get(row).some(p=>Math.abs((y??0)-p.y)<3 &&
        Math.hypot(x-p.x,z-p.z)<radius))||null;
    const points=current ? local.get(current).slice(0,countFor(current.activity,low)) : [];
    activeCount=points.length;owner.visible=activeCount>0;
    for(const mesh of props.values())mesh.visible=false;
    people.setVisible(activeCount);
    if(activeCount===0)return;
    const prop=propFor(current.activity);
    const animTime=elapsed%120;
    points.forEach((point,i)=>{
      const pose=routinePose(current,point,i,animTime,{reducedMotion});
      people.place(i,pose);
      if(prop){
        const bounce=current.activity==='pickup'?(reducedMotion?.52:.28+Math.abs(Math.sin(animTime*3+i))*.54):1.02;
        poseObject.position.set(pose.x+.23*Math.cos(pose.heading)+.29*Math.sin(pose.heading),
          pose.lift+bounce,pose.z-.23*Math.sin(pose.heading)+.29*Math.cos(pose.heading));
        poseObject.rotation.y=pose.heading;poseObject.updateMatrix();prop.setMatrixAt(i,poseObject.matrix);
      }
    });
    people.flush();
    if(prop){prop.count=activeCount;prop.visible=true;prop.instanceMatrix.needsUpdate=true;}
  }
  return {root:owner, update, snapshot:()=>({sceneId,active:current?copySnapshot(current):null,count:activeCount})};
}
