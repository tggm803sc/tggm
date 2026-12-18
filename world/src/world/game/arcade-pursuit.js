import { DARK_DAYS_UNDERTOW_SPAN } from '../story/dark-days-drive.js';

/** Fictional, session-only arcade Heat. No wallet, save, input or renderer dependencies. */
export const PURSUIT_SCENES=Object.freeze(['scene-family-home','scene-neighborhood','scene-corridor','scene-district']);
export const UNDERTOW_ESCAPE=Object.freeze({x:DARK_DAYS_UNDERTOW_SPAN.x,
  enter:DARK_DAYS_UNDERTOW_SPAN.fromZ,exit:DARK_DAYS_UNDERTOW_SPAN.toZ,width:2.25});
export const PURSUIT_MAX_ACTORS=2;
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const valid=o=>Number.isFinite(o?.x)&&Number.isFinite(o?.z);
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const difference=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const stepTowards=(x,target,amount)=>x+clamp(target-x,-amount,amount);
const along=(v,d,side=0)=>({x:v.x+Math.sin(v.heading)*d+Math.cos(v.heading)*side,z:v.z+Math.cos(v.heading)*d-Math.sin(v.heading)*side});
const overlap=(a,b)=> a.minX<b.maxX && a.maxX>b.minX && a.minZ<b.maxZ && a.maxZ>b.minZ;

export function buildPursuitRoads(rows=[]){
  const segments=[];
  function add(a,b,width){
    if(!valid(a)||!valid(b)||!(width>2.5))return;
    const dx=b.x-a.x,dz=b.z-a.z,span=Math.hypot(dx,dz);
    if(span>.1)segments.push({x:a.x,z:a.z,dx:dx/span,dz:dz/span,span,width});
  }
  for(const row of rows){
    if(valid(row?.from)&&valid(row?.to)){
      const points=[row.from,...(Array.isArray(row.via)?row.via:[]),row.to];
      for(let i=1;i<points.length;i++)add(points[i-1],points[i],row.width||4);
    }else if(valid(row)&&row.w>0&&row.d>0){
      if(row.w>=row.d)add({x:row.x-row.w/2,z:row.z},{x:row.x+row.w/2,z:row.z},row.d);
      else add({x:row.x,z:row.z-row.d/2},{x:row.x,z:row.z+row.d/2},row.w);
    }
  }
  return segments;
}

export function pursuitRoadAt(roads,p,inset=0){
  let best=null;
  for(const r of roads){
    const t=clamp((p.x-r.x)*r.dx+(p.z-r.z)*r.dz,0,r.span);
    const x=r.x+r.dx*t,z=r.z+r.dz*t,d=Math.hypot(p.x-x,p.z-z);
    if(d<=r.width/2-inset&&(!best||d<best.distance))best={x,z,width:r.width,heading:Math.atan2(r.dx,r.dz),distance:d};
  }
  return best;
}

export function pursuitFootprint({x,z,heading=0},w,l){
  const sx=Math.abs(Math.cos(heading))*w+Math.abs(Math.sin(heading))*l;
  const sz=Math.abs(Math.sin(heading))*w+Math.abs(Math.cos(heading))*l;
  return {minX:x-sx,maxX:x+sx,minZ:z-sz,maxZ:z+sz};
}

export function applyPursuitContact(vehicle,contact){
  if(!contact||!Number.isFinite(vehicle?.speed))return vehicle;
  // Arcade bump only: bounded energy/screen-heading change, no teleport or
  // velocity injection. Collision solving still owns the actual position.
  const yaw=clamp(Number(contact.yaw)||0,-.15,.15);
  const keep=clamp(Number(contact.keep)||1,.8,1);
  return {...vehicle,speed:vehicle.speed*keep,heading:vehicle.heading+yaw};
}

function tunnelCross(from,to,z){
  if(!from||!(from.z<z&&to.z>=z))return false;
  const x=from.x+(to.x-from.x)*(z-from.z)/(to.z-from.z);
  return Math.abs(x-UNDERTOW_ESCAPE.x)<=UNDERTOW_ESCAPE.width;
}

export function createArcadePursuit(){
  let scene=null,roads=[],actors=[],block=null,blockPlaced=false,trail=[],previous=null,through=false;
  let heat=0,state='calm',quiet=0,evade=0,off=0,cooldown=0,bumpCooldown=0,age=0,over=0,grace=0;
  function clearActors(){actors=[];block=null;blockPlaced=false;trail=[];previous=null;through=false;age=0;evade=0;}
  function reset(){clearActors();heat=0;state='calm';quiet=off=cooldown=bumpCooldown=over=grace=0;}
  function setScene(next,roadRows){
    scene=next;roads=buildPursuitRoads(roadRows);
    clearActors();over=0;grace=.4;
    if(!PURSUIT_SCENES.includes(scene)){heat=0;state='calm';quiet=off=0;}
  }
  function addHeat(amount=1){
    if(!PURSUIT_SCENES.includes(scene)||cooldown>0||!(amount>0)||!Number.isFinite(amount))return false;
    heat=clamp(heat+amount,0,3);quiet=0;
    return true;
  }
  function snapshot(){
    return {tier:Math.floor(heat+1e-6),state,active:state==='pursuit',vehicles:actors.map(a=>({...a})),
      barrier:block?{...block}:null,escapeProgress:clamp(evade/6,0,1),inUndertow:through};
  }
  function finish(event){
    clearActors();heat=0;state='cooldown';quiet=0;off=0;cooldown=12;over=0;
    return {...snapshot(),event,contact:null};
  }
  function update(dt,{vehicle,driving=false,enabled=true,legalSpeed=Infinity,solids=[],traffic=[],allowTunnel=true}={}){
    const elapsed=Number.isFinite(dt)?clamp(dt,0,.12):0;
    if(!enabled||!PURSUIT_SCENES.includes(scene)){reset();return snapshot();}
    if(!elapsed)return snapshot();
    cooldown=Math.max(0,cooldown-elapsed);bumpCooldown=Math.max(0,bumpCooldown-elapsed);
    grace=Math.max(0,grace-elapsed);
    if(cooldown>0)return snapshot();
    if(!driving||!valid(vehicle)||!Number.isFinite(vehicle.heading)){
      off+=elapsed;over=0;
      if(heat>0&&off>8)return finish('stood-down');
      return snapshot();
    }
    off=0;
    const speed=Number.isFinite(vehicle.speed)?vehicle.speed:0;
    const onRoad=pursuitRoadAt(roads,vehicle,.65);
    const point={x:vehicle.x,z:vehicle.z,heading:vehicle.heading};
    if(previous&&gap(previous,point)>Math.max(5,Math.abs(speed)*elapsed*2.5+1.5)){
      // Trail deltas cannot cross a portal, scripted reset or developer warp.
      clearActors();grace=1.2;
    }
    if(onRoad&&speed>legalSpeed+2.5&&speed>0){
      over+=elapsed;
      if(over>=3.75){addHeat(1);over=0;}
    }else over=Math.max(0,over-elapsed*2);
    quiet+=elapsed;
    if(heat<2&&quiet>26){heat=Math.max(0,heat-1);quiet=0;}
    if(heat<2){state=heat>=1?'warning':'calm';previous=point;return snapshot();}
    const event=state!=='pursuit'?'started':null;
    state='pursuit';age+=elapsed;
    if(onRoad&&(!trail.length||gap(trail[trail.length-1],point)>2))trail.push(point);
    if(trail.length>64)trail.shift();
    const clear=(p,w=.84,l=1.85)=> {
      const hit=pursuitFootprint(p,w,l);
      return !solids.some(b=>overlap(hit,b))&&!traffic.some(b=>overlap(hit,b));
    };
    if(allowTunnel&&scene==='scene-corridor'){
      if(tunnelCross(previous,point,UNDERTOW_ESCAPE.enter))through=true;
      if(through&&(Math.abs(point.x-UNDERTOW_ESCAPE.x)>UNDERTOW_ESCAPE.width+.25||speed<-.8))through=false;
      if(through&&tunnelCross(previous,point,UNDERTOW_ESCAPE.exit))return finish('undertow');
    }
    previous=point;
    function spawn(kind,back){
      // Prefer pavement the player actually occupied during this run. Only
      // add a car after checking road clearance and existing simulation bodies.
      const poses=[...trail.filter(p=>gap(p,point)>=back&&gap(p,point)<back+12).reverse(),{...along(point,-back),heading:point.heading}];
      const chosen=poses.find(p=>pursuitRoadAt(roads,p,1)&&clear(p)&&actors.every(a=>gap(a,p)>9));
      if(!chosen)return;
      actors.push({...chosen,kind,speed:0});
    }
    if(grace===0&&!through&&onRoad){
      if(!actors.some(a=>a.kind==='patrol'))spawn('patrol',23);
      if((heat>=3?age>5:age>13)&&actors.length<PURSUIT_MAX_ACTORS&&!actors.some(a=>a.kind==='rival'))spawn('rival',35);
    }
    // One small, telegraphed obstacle per scene. It covers only part of
    // a wide game road; the remaining half never gets a collider from this.
    if(!blockPlaced&&(heat>=3?age>=7:age>=16)&&!through&&onRoad&&speed>5){
      for(const ahead of [42,50,58]){
        const road=pursuitRoadAt(roads,along(point,ahead),1.3);
        if(!road||road.width<6.8)continue;
        const heading=Math.abs(difference(road.heading,point.heading))>Math.PI/2?road.heading+Math.PI:road.heading;
        if(Math.abs(difference(heading,point.heading))>.38)continue;
        const halfWidth=Math.min(1.4,road.width*.16);
        const pose={...along({...road,heading},0,Math.min(road.width*.26,road.width/2-halfWidth-.35)),heading};
        if(clear(pose,halfWidth,.38)){
          block={...pose,halfWidth,age:0,solid:false};blockPlaced=true;break;
        }
      }
    }
    if(block){
      block.age+=elapsed;
      if(!block.solid&&block.age>1.65&&gap(point,block)>5&&clear(block,block.halfWidth,.38))block.solid=true;
      if(block.age>18)block=null;
    }
    let contact=null;
    function stepActor(actor){
      if(through){actor.speed=stepTowards(actor.speed,0,8*elapsed);return actor;}
      const currentGap=gap(actor,point);
      if(currentGap>80){actor.speed=0;return actor;}
      // The nearest visible bit of the player's recent in-game trail keeps
      // chasers on bends; unavailable paths slow the actors rather than warp.
      const target=trail.find(p=>gap(actor,p)>5&&gap(actor,p)<13&&gap(p,point)<currentGap-1)||point;
      const angle=Math.atan2(target.x-actor.x,target.z-actor.z);
      const wanted=Math.abs(difference(angle,actor.heading))>1.1?5:
        clamp(Math.max(0,speed)+Math.max(2,currentGap*.19),7,26);
      const heading=actor.heading+clamp(difference(angle,actor.heading),-1.7*elapsed,1.7*elapsed);
      const rolling=stepTowards(actor.speed,wanted,10*elapsed);
      const next={...along({...actor,heading},rolling*elapsed),heading,kind:actor.kind,speed:rolling};
      if(gap(next,point)<3.6){
        if(currentGap<5&&rolling>2&&bumpCooldown<=0){
          bumpCooldown=1.8;contact={keep:.83,yaw:Math.sin(actor.heading-point.heading)*.12+.025};
        }
        return {...actor,heading,speed:0};
      }
      if(!pursuitRoadAt(roads,next,.72)||!clear(next)||actors.some(other=>other!==actor&&gap(other,next)<3.4))
        return {...actor,heading,speed:stepTowards(actor.speed,0,12*elapsed)};
      return next;
    }
    actors=actors.map(stepActor);
    const near=actors.reduce((best,a)=>Math.min(best,gap(a,point)),Infinity);
    if(age>2&&(actors.length===0||near>44))evade+=elapsed;
    else evade=Math.max(0,evade-elapsed*2);
    if(evade>=6||age>65)return finish('escaped');
    return {...snapshot(),event,contact};
  }
  function obstacleBoxes(){
    // The cars use a rate-limited soft bump instead of a generic hard hit.
    // Only the clearly marked obstacle enters the game's collider solver.
    return block?.solid?[{...pursuitFootprint(block,block.halfWidth,.38),tag:'arcade-pursuit-barrier'}]:[];
  }
  return {setScene,addHeat,update,snapshot,obstacleBoxes,reset};
}
