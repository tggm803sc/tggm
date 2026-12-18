import { sc9PointAt } from './life/chester-sc9-route.js';
import { createRushDrivingCombo } from './rush-driving-combo.js';

const STAKE=25, LIMIT=42, MAX_FRAME=.12;
const fit=Number.isFinite;
const pose=p=>fit(p?.x)&&fit(p?.z)&&fit(p?.heading)&&fit(p?.speed);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const angle=(p,q)=>Math.atan2(q.x-p.x,q.z-p.z);
const headingDot=(a,b)=>Math.cos(a-b);
const makeRoute=(id,scene,label,points,rivalOffset)=>{
  let s=0;
  const road=points.map(([x,z],i)=>{
    if(i)s+=Math.hypot(x-points[i-1][0],z-points[i-1][1]);
    return Object.freeze({x,z,s});
  });
  return Object.freeze({id,scene,label,road:Object.freeze(road),length:s,rivalOffset,stake:STAKE,
    gates:Object.freeze([.25,.52,.79,1].map(f=>s*f)),pad:s*.39});
};
const sc9=[296,318,365,418,469,513,556,625,681,743].map(x=>{
  const p=sc9PointAt(x);return [p.x-Math.cos(p.heading)*1.65,p.z+Math.sin(p.heading)*1.65];
});
export const OPEN_ROAD_PULLS=Object.freeze([
  makeRoute('sc9','scene-neighborhood','Lancaster Pull',sc9,2.15),
  makeRoute('i77','scene-corridor','Interstate Pull',[[6.6,246],[6.6,440]],-4),
  makeRoute('uptown','scene-district','Studio Row Pull',[[-58,-100],[78,-100]],2.3),
]);
const findRoute=id=>OPEN_ROAD_PULLS.find(r=>r.id===id);

export function pullPoint(route,s,offset=0){
  const road=route.road;
  const value=clamp(s,0,route.length);
  const i=Math.max(1,road.findIndex(p=>p.s>=value));
  const a=road[i-1],b=road[i],t=clamp((value-a.s)/(b.s-a.s),0,1),heading=angle(a,b);
  return {x:mix(a.x,b.x,t)-Math.cos(heading)*offset,z:mix(a.z,b.z,t)+Math.sin(heading)*offset,heading};
}

export function pullProjection(route,v){
  let best=null;
  for(let i=1;i<route.road.length;i++){
    const a=route.road[i-1],b=route.road[i],dx=b.x-a.x,dz=b.z-a.z,l2=dx*dx+dz*dz;
    const raw=((v.x-a.x)*dx+(v.z-a.z)*dz)/l2,t=clamp(raw,0,1),errX=v.x-a.x-t*dx,errZ=v.z-a.z-t*dz;
    const gap=Math.hypot(errX,errZ);
    if(!best||gap<best.gap) best={gap,progress:mix(a.s,b.s,(i===1&&raw<0)||(i===route.road.length-1&&raw>1)?raw:t)};
  }
  return best;
}

export function pullOffer({scene,vehicle,blocked=false,cash=0}={}){
  if(blocked||!pose(vehicle)||Math.abs(vehicle.speed)>2.6)return null;
  for(const route of OPEN_ROAD_PULLS){
    if(scene!==route.scene)continue;
    const line=pullPoint(route,0),rival=pullPoint(route,0,route.rivalOffset);
    if(headingDot(line.heading,vehicle.heading)<.72||Math.hypot(vehicle.x-line.x,vehicle.z-line.z)>5||
      Math.hypot(vehicle.x-rival.x,vehicle.z-rival.z)>6.5)continue;
    return {route,line,rival,canStake:fit(cash)&&cash>=STAKE};
  }
  return null;
}

// Game-cash escrow. Persist before starting a pull. A replayed settlement is
// idempotent, a refund returns the stake and a win pays the predetermined pot.
export function applyAdrenalineWallet(save,action,at=Date.now()){
  const money=save?.profile?.cash,id=action?.id,old=save?.world?.openRoadPulls||{};
  const fail=reason=>({ok:false,reason,save});
  if(!fit(money)||money<0||!fit(at)||typeof id!=='string'||!id||id.length>120)return fail('No valid career stake');
  const recent=Array.isArray(old.recent)?old.recent.slice(-30):[];
  if(recent.some(x=>x?.id===id))return {ok:true,already:true,save};
  const active=old.active&&typeof old.active==='object'?old.active:null;
  const update=(balance,ticket,receipts)=>({ok:true,save:{...save,modified:at,
    profile:{...save.profile,cash:balance},world:{...save.world,openRoadPulls:{active:ticket,recent:receipts.slice(-30)}}}});
  if(action.kind==='stake'){
    if(active||money<STAKE||!findRoute(action.route))return fail('Game cash or route unavailable');
    return update(money-STAKE,{id,route:action.route,at},recent);
  }
  if(active?.id!==id||!findRoute(active.route)||!['win','loss','tie','refund'].includes(action.kind))return fail('No matching open pull');
  const award=action.kind==='win'?STAKE*2:action.kind==='tie'||action.kind==='refund'?STAKE:0;
  return update(money+award,null,[...recent,{id,route:active.route,result:action.kind,at}]);
}

export function createOpenRoadAdrenaline({wallet=()=>({ok:false}),signal=()=>{},id=()=>globalThis.crypto.randomUUID()}={}){
  let run=null,rev=0,latch=false,activeOffer=null,shown=0,lockout=0,pending=null;
  const emit=(label,amount=.28)=>signal({label,amount});
  function flush(){
    if(!pending)return true;
    if(wallet(pending)?.ok!==true)return false;
    pending=null;return true;
  }
  function stop(kind,label){
    if(!run)return;
    pending={kind,id:run.id};
    run=null;shown=0;lockout=6;
    if(flush())emit(label,kind==='win'?.64:.28);
    else emit('Pull result waiting for save',.16);
  }
  function cancel(){stop('refund','Pull interrupted · stake returned');}
  function before({scene,vehicle,cash,blocked=false,delta=0,accelerate=0,brake=0,horn=false}={}){
    const dt=clamp(fit(delta)?delta:0,0,MAX_FRAME);
    lockout=Math.max(0,lockout-dt);
    flush();
    if(run&&(blocked||scene!==run.route.scene||!pose(vehicle)))cancel();
    const current=run||pending||lockout>0?null:pullOffer({scene,vehicle,blocked,cash});
    shown=current?.route.id===activeOffer?.route.id?shown+dt:0;
    activeOffer=current;
    const revving=accelerate>.66&&brake>.66&&current?.canStake;
    if(!revving){rev=0;latch=false;}
    else rev+=dt;
    const ready=Boolean(current?.canStake&&shown>=.24);
    const ignite=Boolean(ready&&(horn||(rev>=.55&&!latch)));
    if(rev>=.55)latch=true;
    let consumed=false;
    if(ignite&&current){
      const ticket=id();
      const receipt=wallet({kind:'stake',route:current.route.id,id:ticket});
      if(receipt?.ok===true&&!receipt.already){
        run={id:ticket,route:current.route,count:3,time:0,gate:0,rival:0,boost:0,pad:false,off:0,phase:'countdown'};
        consumed=horn;
        emit('Heads-up · 3',.34);
      }
    }
    if(run?.phase==='countdown'){
      const last=Math.ceil(run.count);
      run.count=Math.max(0,run.count-dt);
      const next=Math.ceil(run.count);
      if(next<last)emit(next?'Heads-up · '+next:'GO',next?.25:.5);
      if(run.count===0)run.phase='running';
    }
    return {hold:run?.phase==='countdown'||Boolean(revving&&current),consumedHorn:consumed,
      boost:run?.boost>0,offer:activeOffer,canRev:ready};
  }
  function after({before,after,delta=0}={}){
    if(!run||run.phase!=='running'||!pose(before)||!pose(after)||!fit(delta)||delta<=0)return;
    const dt=Math.min(MAX_FRAME,delta),moved=Math.hypot(after.x-before.x,after.z-before.z);
    if(moved>Math.max(7,Math.abs(before.speed)*dt+3)){cancel();return;}
    run.time+=dt;
    const track=run.route,a=pullProjection(track,before),b=pullProjection(track,after);
    run.off=b.gap>8?run.off+dt:Math.max(0,run.off-dt*2);
    if(run.off>1.1||run.time>LIMIT){stop('loss','Pull lost · $25 game cash');return;}
    run.boost=Math.max(0,run.boost-dt);
    run.rival=Math.min(track.length+6,run.rival+Math.min(20,4+run.time*4)*dt);
    const travel=b.progress-a.progress;
    if(!run.pad&&travel>0&&a.progress<track.pad&&b.progress>=track.pad&&b.gap<2.1){
      run.pad=true;run.boost=1.8;emit('Nitro pad',.48);
    }
    if(travel>.02&&b.gap<=4.35&&a.progress<track.gates[run.gate]&&b.progress>=track.gates[run.gate]&&headingDot(after.heading,pullPoint(track,track.gates[run.gate]).heading)>.15){
      run.gate++;
      if(run.gate===track.gates.length){
        const kind=run.rival-track.length>.3?'loss':run.rival>=track.length-.2?'tie':'win';
        stop(kind,kind==='win'?'Pull won · +$25 game cash':kind==='tie'?'Photo finish · stake returned':'Pull lost · $25 game cash');
      }else emit('Gate '+run.gate+' / '+track.gates.length,.20);
    }else if(run.rival>track.length+4){stop('loss','Rival reached the finish');}
  }
  function view(scene){
    if(run?.route.scene===scene)return {route:run.route,rival:pullPoint(run.route,run.rival,run.route.rivalOffset),
      phase:run.phase,count:Math.ceil(run.count),gate:run.gate,boost:run.boost,pad:run.pad};
    const route=OPEN_ROAD_PULLS.find(p=>p.scene===scene);
    return route?{route,rival:pullPoint(route,0,route.rivalOffset),phase:'staging',offer:activeOffer?.route===route&&shown>=.24?activeOffer:null}:null;
  }
  return {before,after,view,cancel,flush,get active(){return !!run;},get owesSave(){return !!pending;}};
}

const pAt=(x,offset)=>{const p=sc9PointAt(x);return {x:p.x-Math.cos(p.heading)*offset,z:p.z+Math.sin(p.heading)*offset,heading:p.heading};};
export const OPEN_ROAD_STUNTS=Object.freeze([
  {id:'chester-ramp',scene:'scene-neighborhood',ramp:pAt(487,2.2),board:pAt(500,2.2),drift:pAt(375,2.2)},
  {id:'uptown-ramp',scene:'scene-district',ramp:{x:40,z:-101,heading:Math.PI/2},board:{x:53,z:-101,heading:Math.PI/2},drift:{x:-42,z:-101,heading:Math.PI/2}},
].map(Object.freeze));
const swept=(a,b,p,radius)=>{
  const x=b.x-a.x,z=b.z-a.z;
  const t=clamp(((p.x-a.x)*x+(p.z-a.z)*z)/Math.max(1e-8,x*x+z*z),0,1);
  return Math.hypot(a.x+x*t-p.x,a.z+z*t-p.z)<=radius;
};
export function createAdrenalineStunts(signal=()=>{}){
  const combo=createRushDrivingCombo();
  let sceneId=null,generation=0,t=0,cooldown=0,jump=null,broken=false,stretch=0,events=0,lastTrack=0;
  function reset(next){sceneId=next;generation++;t=0;lastTrack=0;cooldown=0;jump=null;broken=false;stretch=0;events=0;}
  function update({scene,before,after,delta=0,enabled=true,impact=0,brake=false,steer=0,traffic=[],footprint}={}){
    if(scene!==sceneId)reset(scene);
    const area=OPEN_ROAD_STUNTS.find(p=>p.scene===scene);
    if(!enabled||!pose(before)||!pose(after)||!fit(delta)||delta<=0){jump=null;stretch=0;return;}
    const dt=Math.min(delta,MAX_FRAME),step=Math.hypot(after.x-before.x,after.z-before.z);
    t+=dt;cooldown=Math.max(0,cooldown-dt);
    if(t-lastTrack>9&&events>0){generation++;events=0;}
    if(step>Math.max(6,Math.abs(before.speed)*dt+2)){jump=null;stretch=0;generation++;events=0;return;}
    const comboId=scene+':arcade:'+generation;
    combo.update({rideId:comboId,before,after,delta:dt,impact,brake,steer,traffic,footprint,trafficGroup:scene});
    const result=combo.summary(comboId),n=result.nearMisses+result.drifts;
    if(n>events){
      const label=result.bestChain>1?'Speed chain ×'+result.bestChain:
        result.nearMisses?'Near miss':'Clean drift';
      signal({label,amount:.18});lastTrack=t;events=n;
    }
    if(!area)return;
    if(impact>.6){jump=null;stretch=0;return;}
    const currentSpeed=Math.max(0,after.speed);
    if(!jump&&cooldown<=0&&currentSpeed>=12&&headingDot(after.heading,area.ramp.heading)>.82&&step>.02&&swept(before,after,area.ramp,1.3)){
      jump={age:0,v:clamp(4+currentSpeed*.09,5.4,7.1)};cooldown=4.5;
      signal({label:'Ramp jump',amount:.53});
    }
    if(jump){
      jump.age+=dt;
      const y=jump.age*jump.v-4.95*jump.age*jump.age;
      if(y<=0){jump=null;signal({label:'Clean landing',amount:.32});}
      else if(!broken&&y>.62&&swept(before,after,area.board,1.28)){
        broken=true;signal({label:'Billboard smash!',amount:.62});
      }
    }
    if(brake&&Math.abs(steer)>.34&&currentSpeed>7&&Math.hypot(after.x-area.drift.x,after.z-area.drift.z)<10){
      stretch+=step;
      if(stretch>=3.1&&stretch-step<3.1)signal({label:'Drift zone clean',amount:.30});
    }else stretch=0;
  }
  function view(){
    const age=jump?.age||0,height=jump?Math.max(0,age*jump.v-4.95*age*age):0;
    return {height,broken,arc:jump?clamp(1-Math.abs(jump.v/9.9-age)*1.9,0,1):0};
  }
  return {update,view,clear:()=>reset(null)};
}
