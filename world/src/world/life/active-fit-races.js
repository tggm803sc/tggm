const mile=1609.344;
const sceneChester='scene-neighborhood', sceneRockHill='scene-corridor', sceneCharlotte='scene-district';
const route=(id,name,sceneId,sport,meters,points,hours=null)=>{
  const course=points.map(([x,z])=>Object.freeze({x,z}));
  const segments=course.map((from,i)=>{
    const to=course[(i+1)%course.length], length=Math.hypot(to.x-from.x,to.z-from.z);
    return Object.freeze({from,to,length});
  });
  return Object.freeze({id,name,sceneId,sport,meters,hours,start:course[0],course:Object.freeze(course),
    segments:Object.freeze(segments),lapMeters:segments.reduce((sum,s)=>sum+s.length,0)});
};
// Authored game-world courses, not surveyed real-world pedestrian or bike routes.
export const ACTIVE_FIT_RACES=Object.freeze([
  route('chester-5k','Chester 5K Fun Run',sceneChester,'run',5000,[[-76,5.58],[77,5.58],[77,18.42],[-76,18.42]]),
  route('catawba-half','Catawba River Half-Marathon',sceneRockHill,'run',21097.5,[[-84,526],[-84,753],[-76,753],[-76,526]]),
  route('uptown-marathon','Charlotte Uptown Night Marathon',sceneCharlotte,'run',42195,[[-81.8,-85.8],[81.8,-85.8],[81.8,53.8],[-81.8,53.8]],[18,5]),
  route('uptown-cycle','Charlotte City Cycling 10K',sceneCharlotte,'cycle',10000,[[-92,-96],[92,-96],[92,64],[-92,64]]),
]);
const courses=new Map(ACTIVE_FIT_RACES.map(c=>[c.id,c]));
const near=(a,b,r=2.2)=>Number.isFinite(a?.x)&&Number.isFinite(a?.z)&&Math.hypot(a.x-b.x,a.z-b.z)<=r;
const wrap=n=>((n%24)+24)%24;
const integer=n=>Number.isSafeInteger(n)&&n>=0?n:0;
const status=(save)=>save?.world?.activeFitRaces||{};
function notify(race) {
  const course=courses.get(race.id);
  return {...race,km:race.distance/1000,mile:Math.floor(race.distance/mile),paceSecondsPerKm:race.distance>=20 ? race.elapsed/(race.distance/1000) : null,
    next:course.segments[race.segment].to,hydrationStop:course.start};
}
export function activeFitRaceView(save,id) {
  const c=courses.get(id);if(!c)return null;
  const data=status(save), personal=data.records?.[id] || null, active=data.registration?.id===id;
  return {...c,active,personal,bib:active?data.registration.bib:null};
}
export function registerActiveFitRace(save,id,where={}) {
  const course=courses.get(id), previous=status(save);
  if(!save?.world||!course||where.sceneId!==course.sceneId||!near(where,course.start))
    return {ok:false,save,reason:'Register at the course start.'};
  if(course.hours){
    const hour=wrap(where.hour);
    if(!(hour>=course.hours[0]||hour<course.hours[1]))return {ok:false,save,reason:'This race starts after 6 p.m.'};
  }
  const number=integer(previous.serial)+1;
  if(!Number.isSafeInteger(number))return {ok:false,save,reason:'Race ledger is full.'};
  if(previous.registration && previous.registration.id!==id)return {ok:false,save,reason:'Cancel or finish the active race first.'};
  const bib=previous.registration?.bib??number;
  const race=resumeActiveFitRace(save) ?? notify({id,bib,segment:0,offset:0,distance:0,elapsed:0,hydration:100,offCourse:false,
    finish:false,last:course.start,laps:0,waterUsed:0,waterAt:-Infinity});
  return {ok:true,race,save:{...save,world:{...save.world,activeFitRaces:{...previous,serial:Math.max(bib,integer(previous.serial)),registration:{...previous.registration,id,bib}}}}};
}
/** Use with the ordinary career save; no extra storage key or payout. */
export function checkpointActiveFitRace(save,race) {
  const data=status(save), course=courses.get(race?.id);
  if(!course||race.finish||data.registration?.id!==race.id||data.registration.bib!==race.bib)
    return {ok:false,save,reason:'No active bib to checkpoint.'};
  const {id,bib,segment,offset,distance,elapsed,hydration,last,laps,waterUsed,waterAt}=race;
  if(!course.segments[segment]||!Number.isFinite(offset)||offset<0||offset>course.segments[segment].length||
      !Number.isFinite(distance)||distance<0||distance>=course.meters||!Number.isFinite(elapsed)||elapsed<0||
      !Number.isFinite(hydration)||hydration<0||hydration>100||!near(last,last,0)||
      !Number.isSafeInteger(laps)||laps<0)return {ok:false,save,reason:'Invalid course checkpoint.'};
  const measured=laps*course.lapMeters+course.segments.slice(0,segment).reduce((sum,p)=>sum+p.length,0)+offset;
  if(Math.abs(distance-measured)>.25 || elapsed<distance/(course.sport==='cycle'?15:7))
    return {ok:false,save,reason:'Checkpoint was not reached in order.'};
  const checkpoint={id,bib,segment,offset,distance,elapsed,hydration,last:{...last},laps,
    waterUsed:integer(waterUsed),waterAt:Number.isFinite(waterAt)?waterAt:null,finish:false,offCourse:false};
  return {ok:true,save:{...save,world:{...save.world,activeFitRaces:{...data,registration:{...data.registration,checkpoint}}}}};
}
export function resumeActiveFitRace(save){
  const registration=status(save).registration, cp=registration?.checkpoint;
  if(!cp||!courses.has(cp.id)||cp.finish||cp.bib!==registration.bib||cp.id!==registration.id)return null;
  return checkpointActiveFitRace(save,cp).ok?notify({...cp,last:{...cp.last},waterAt:cp.waterAt??-Infinity}):null;
}
export function cancelActiveFitRace(save) {
  const data=status(save);
  return {...save,world:{...save.world,activeFitRaces:{...data,registration:null}}};
}
export function stepActiveFitRace(race,pose,dt,{water=false}={}) {
  const course=courses.get(race?.id);
  if(!course||race.finish||!Number.isFinite(dt)||dt<=0)return race;
  dt=Math.min(.2,dt);
  const maxSpeed=course.sport==='cycle'?15:7;
  const acceptedSport=course.sport==='cycle' ? ['cycle','bicycle'].includes(pose?.mode) : pose?.mode==='foot';
  const next={...race,elapsed:race.elapsed+dt};
  if(pose?.sceneId!==course.sceneId||!acceptedSport||!Number.isFinite(pose.x)||!Number.isFinite(pose.z)){
    return notify({...next,offCourse:true});
  }
  const seg=course.segments[race.segment];
  const dx=(seg.to.x-seg.from.x)/seg.length,dz=(seg.to.z-seg.from.z)/seg.length;
  const relativeX=pose.x-seg.from.x,relativeZ=pose.z-seg.from.z;
  const along=relativeX*dx+relativeZ*dz;
  const across=Math.abs(relativeX*dz-relativeZ*dx);
  const travel=Math.hypot(pose.x-race.last.x,pose.z-race.last.z);
  const window=maxSpeed*dt+.12;
  next.last={x:pose.x,z:pose.z};
  next.offCourse=across>2.2 || along< -2.2 || along>seg.length+2.2 || along>race.offset+window || travel>window;
  if(!next.offCourse){
    const progress=Math.min(seg.length,Math.max(0,along));
    const gained=Math.max(0,progress-race.offset);
    next.offset=Math.max(race.offset,progress);
    next.distance=Math.min(course.meters,race.distance+gained);
    next.hydration=Math.max(0,race.hydration-gained*.022);
    if(next.offset>=seg.length-.12&&near(pose,seg.to,.25)){
      next.distance=Math.min(course.meters,next.distance+seg.length-next.offset);
      next.segment=(race.segment+1)%course.segments.length;
      next.offset=0;
      next.laps+=Number(next.segment===0);
    }
  }
  if(water&&near(pose,course.start,2)&&next.hydration<95&&next.elapsed-(race.waterAt??-Infinity)>=6){
    next.hydration=Math.min(100,next.hydration+30);next.waterUsed++;next.waterAt=next.elapsed;
  }
  next.finish=next.distance>=course.meters&&next.elapsed>=course.meters/maxSpeed;
  return notify(next);
}
export function settleActiveFitRace(save,race) {
  const data=status(save), course=courses.get(race?.id);
  if(!course||!race.finish||race.distance<course.meters||!Number.isFinite(race.elapsed)||data.registration?.bib!==race.bib||
      data.registration.id!==race.id||race.elapsed<course.meters/(course.sport==='cycle'?15:7))
    return {ok:false,save,reason:'No completed race for this bib.'};
  const speed=course.meters/race.elapsed;
  const pace=course.sport==='cycle'?[8,6]:[3.65,2.45];
  const medal=speed>=pace[0]?'Gold':speed>=pace[1]?'Silver':'Bronze';
  const prior=data.records?.[race.id];
  const best=!prior||race.elapsed<prior.bestSeconds;
  const record={finishes:integer(prior?.finishes)+1,bestSeconds:best?race.elapsed:prior.bestSeconds,
    medal:best?medal:prior.medal,lastBib:race.bib};
  const next={...data,registration:null,records:{...data.records,[race.id]:record}};
  return {ok:true,medal,bib:race.bib,best,record,
    save:{...save,world:{...save.world,activeFitRaces:next}}};
}

/** Distances are measured along the paved route, including its final partial lap. */
export function pointOnActiveFitCourse(id,meters) {
  const course=courses.get(id);
  if(!course||!Number.isFinite(meters)||meters<0||meters>course.meters)return null;
  let offset=meters%course.lapMeters;
  for(const seg of course.segments){
    if(offset<=seg.length){
      const t=offset/seg.length;
      return {x:seg.from.x+(seg.to.x-seg.from.x)*t,z:seg.from.z+(seg.to.z-seg.from.z)*t,
        lap:Math.floor(meters/course.lapMeters)+1,meters};
    }
    offset-=seg.length;
  }
  return {...course.start,lap:Math.floor(meters/course.lapMeters)+1,meters};
}
export function activeFitCourseMarkers(save,sceneId,race=null){
  const points=ACTIVE_FIT_RACES.filter(c=>c.sceneId===sceneId).map(c=>({...c.start,id:'active-fit:'+c.id,
    label:c.name,kind:'location',radius:2.2}));
  const course=courses.get(race?.id);
  if(course?.sceneId===sceneId && !race.finish){
    const nextMile=(Math.floor(race.distance/mile)+1)*mile;
    const end=nextMile>=course.meters;
    const marker=pointOnActiveFitCourse(course.id,end?course.meters:nextMile);
    points.push({...marker,id:'active-fit:milestone',label:end?'Race finish':'Mile '+Math.round(nextMile/mile),kind:'location',radius:2});
    points.push({...course.start,id:'active-fit:water',label:'Water station',kind:'location',radius:2});
  }
  return points;
}
