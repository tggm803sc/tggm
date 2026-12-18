/**
 * Fictional pursuit presentation. Cruisers follow recent paved driving line
 * rather than steering directly through buildings or straying onto a sidewalk.
 * Heat remains authoritative in the district system; no fines or save writes.
 */
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const between=(from,to,t)=>({x:from.x+(to.x-from.x)*t,z:from.z+(to.z-from.z)*t});
const valid=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.z);
const GAP=12;

export function createHeatPatrol() {
  let region=null,trail=[],cars=[],serial=0,travel=0;
  function clear(){region=null;trail=[];cars=[];travel=0;}
  function snapshot(){return cars.map(car=>({...car}));}
  function update(dt,{district,stars,driver,paved=()=>false,blocked=()=>false,mobile=false}={}){
    const seconds=Number.isFinite(dt)?clamp(dt,0,.1):0;
    if (!district){clear();return [];}
    if (region!==district){clear();region=district;}
    if (valid(driver)&&paved(driver)){
      const tail=trail.at(-1),hop=tail?distance(tail,driver):0;
      if(hop>12){trail=[];cars=[];travel=0;}
      if(!trail.length||hop>=1.2){
        if(trail.length) travel+=hop;
        trail.push({x:driver.x,z:driver.z,m:travel});
      }
    }
    if(stars<3||!Number.isFinite(stars)){cars=[];}
    const limit=stars>=4.5&&!mobile?2:1;
    cars=cars.slice(0,limit);
    if(stars>=3&&valid(driver)&&paved(driver)&&trail.length>1&&cars.length<limit){
      const min=24+cars.length*18,max=min+24;
      for(let i=trail.length-2;i>=0;i--){
        const point=trail[i],gap=travel-point.m;
        if(gap>max)break;
        if(gap<min||distance(point,driver)<min||blocked(point)||cars.some(c=>distance(c,point)<GAP))continue;
        const next=trail[i+1];
        cars.push({id:++serial,x:point.x,z:point.z,m:point.m,speed:0,heading:Math.atan2(next.x-point.x,next.z-point.z)});
        break;
      }
    }
    for(const car of cars){
      const index=trail.findIndex(p=>p.m>car.m+1e-5);
      const target=index<0?null:trail[index];
      const gap=valid(driver)?distance(car,driver):Infinity;
      const budget=travel-car.m;
      const lead=cars.find(other=>other.m>car.m&&other.m-car.m<GAP);
      const goal=target&&gap>GAP&&budget>GAP&&!lead?clamp((budget-GAP)*.9,0,24):0;
      car.speed=clamp(goal,car.speed-22*seconds,car.speed+6*seconds);
      if(!target||goal===0||seconds===0)continue;
      const length=distance(car,target);
      const fraction=Math.min(1,(car.speed*seconds)/Math.max(length,1e-6));
      const next=between(car,target,fraction);
      if(!paved(next)||blocked(next)||valid(driver)&&distance(next,driver)<GAP){car.speed=0;continue;}
      car.heading=Math.atan2(target.x-car.x,target.z-car.z);
      car.x=next.x;car.z=next.z;car.m+=(target.m-car.m)*fraction;
    }
    cars=cars.filter(car=>travel-car.m<100);
    while(trail.length>2&&travel-trail[1].m>105)trail.shift();
    return snapshot();
  }
  return { update,snapshot,clear };
}

/** Preserve the real width of diagonal road segments; never fill an AABB corner. */
export function patrolRoadContains(roads,point) {
  if(!valid(point))return false;
  return roads.some(road=>{
    if(valid(road.from)&&valid(road.to)&&Number.isFinite(road.width)){
      const dx=road.to.x-road.from.x,dz=road.to.z-road.from.z;
      const den=dx*dx+dz*dz;
      if(den<1e-8)return false;
      const t=clamp(((point.x-road.from.x)*dx+(point.z-road.from.z)*dz)/den,0,1);
      return distance(point,between(road.from,road.to,t))<=Math.max(0,road.width/2-.9);
    }
    return valid(road)&&Number.isFinite(road.w)&&Number.isFinite(road.d)&&
      Math.abs(point.x-road.x)<=road.w/2-.9&&Math.abs(point.z-road.z)<=road.d/2-.9;
  });
}
