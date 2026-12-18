/** Read-only, delta-based arcade style evaluation. Cash proposals belong to
 * the session's economy layer, not to this detector or to the renderer. */
export const STREET_STYLE_LIMITS = Object.freeze({
  minimumSpeed:8, relativeSpeed:3.5, minimumGap:.16, maximumGap:1.35,
  driftSeconds:1.15, driftMetres:11, comboSeconds:6, cashPerMinute:180,
  trafficSamples:40, vehicleRepeatSeconds:14,
});
const L=STREET_STYLE_LIMITS;
const finite = (x,fallback=0) => Number.isFinite(x)?x:fallback;
const clamp = (x,a,b)=>Math.max(a,Math.min(b,x));
const length = (x,z)=>Math.hypot(x,z);
const sample = (s,width,length)=>({
  x:s.x,z:s.z,heading:finite(s.heading),speed:finite(s.speed),
  halfW:clamp(finite(width,1.85),.4,4.2)*.5,
  halfL:clamp(finite(length,4.5),1,15)*.5,
});
const angles = angle => ({ c:Math.cos(angle),s:Math.sin(angle) });
const pose = s => s && Number.isFinite(s.x) && Number.isFinite(s.z);
const empty=Object.freeze([]);

/** Signed separation by the four separating axes of the two oriented bodies.
 * Negative means overlap, including corners. The largest separation is enough
 * to distinguish a brush from a crash without counting broad AABB hits. */
export function streetStyleClearance(a,b,dx,dz){
  const p=angles(a.heading),q=angles(b.heading);
  let gap=-Infinity;
  for(const [x,z] of [[p.c,-p.s],[p.s,p.c],[q.c,-q.s],[q.s,q.c]]){
    const ap=Math.abs(x*p.c-z*p.s)*a.halfW + Math.abs(x*p.s+z*p.c)*a.halfL;
    const bp=Math.abs(x*q.c-z*q.s)*b.halfW + Math.abs(x*q.s+z*q.c)*b.halfL;
    gap=Math.max(gap,Math.abs(x*dx+z*dz)-ap-bp);
  }
  return gap;
}

function closestPass(lastCar,car,lastPlayer,player,dt){
  const x=lastCar.x-lastPlayer.x,z=lastCar.z-lastPlayer.z;
  const dx=car.x-player.x-x,dz=car.z-player.z-z;
  const sq=dx*dx+dz*dz;
  if(sq<L.relativeSpeed**2*dt**2) return null; // no reward for matching traffic speed
  const t=-(x*dx+z*dz)/sq;
  if(t<0||t>1) return null;
  const px=x+dx*t,pz=z+dz*t;
  if(length(px,pz)>car.halfL+player.halfL+L.maximumGap+1) return null;
  const gap=streetStyleClearance(player,car,px,pz);
  return gap>=L.minimumGap&&gap<=L.maximumGap ? gap : null;
}

export function createStreetStyle(){
  let elapsed=0, serial=0, remaining=0, metres=0, driftArmed=true, previous=null;
  let chain=0, lastAward=-Infinity, spoiledUntil=0;
  const history=new Map(), candidates=new Map(), cooldowns=new Map(), budget=[];
  function reset(){
    previous=null; remaining=0; metres=0; driftArmed=true;
    lastAward=-Infinity; chain=0; history.clear(); candidates.clear();
    // Keep the budget and per-object cooldown on mode changes; don't reward
    // calling reset on the same vehicle or entering/exiting a garage.
  }
  function award(kind,driftCeiling){
    while(budget.length && budget[0].at<=elapsed-60) budget.shift();
    const spent=budget.reduce((sum,row)=>sum+row.cash,0);
    if(spent>=L.cashPerMinute) return null;
    chain=elapsed-lastAward<=L.comboSeconds?Math.min(3,chain+1):1;
    lastAward=elapsed;
    const cash=Math.min(Math.round((kind==='near-miss'?5:12*clamp(finite(driftCeiling,1),.75,1.6))*chain),L.cashPerMinute-spent);
    budget.push({at:elapsed,cash});
    return {id:`street-style-${++serial}`,kind,label:kind==='near-miss'?'Near Miss':'Insane Drift',cash,multiplier:chain};
  }
  function update({delta=0,enabled=false,state,width,length:bodyLength,traffic=[],drift=0,driftCeiling=1,collided=false}={}){
    const dt=clamp(finite(delta),0,.15);
    elapsed+=dt;
    if(!enabled||!pose(state)||delta>.22){ reset();return empty; }
    if(dt<=0)return empty;
    const player=sample(state,width,bodyLength);
    const advanced=previous?length(player.x-previous.x,player.z-previous.z):0;
    if(advanced>Math.max(7,Math.abs(player.speed)*dt*2+1)){
      reset();previous=player;return empty;
    }
    if(collided){ reset(); spoiledUntil=elapsed+.7; previous=player; return empty; }
    if(elapsed<spoiledUntil){previous=player;return empty;}
    const events=[];
    const emit=kind=>{const event=award(kind,driftCeiling);if(event)events.push(event);};
    if(previous&&player.speed>=L.minimumSpeed){
      for(const [id,pending] of candidates){
        if(elapsed>=pending.at){
          candidates.delete(id);
          cooldowns.set(id,elapsed+L.vehicleRepeatSeconds);
          emit('near-miss');
        }
      }
      for(const row of (Array.isArray(traffic)?traffic:empty)){
        if(history.size>=L.trafficSamples&&!history.has(row?.id)) continue;
        if(!pose(row)||!(typeof row.id==='string'||typeof row.id==='number')) continue;
        const id=row.id;
        if(length(row.x-player.x,row.z-player.z)>22) continue;
        const car=sample(row,row.width,row.length);
        const last=history.get(id);
        if(last&&elapsed-last.at<=dt+.0002 &&
           length(last.car.x-car.x,last.car.z-car.z)<Math.max(5,Math.abs(car.speed)*dt*2+1) &&
           !candidates.has(id) && (!cooldowns.has(id)||cooldowns.get(id)<=elapsed) &&
           closestPass(last.car,car,previous,player,dt)!=null){
          candidates.set(id,{at:elapsed+.26});
        }
        history.set(id,{car,at:elapsed});
      }
      for(const [id,row] of history) if(row.at<elapsed-.24) history.delete(id);
      for(const [id,until] of cooldowns) if(until<elapsed) cooldowns.delete(id);
    } else { candidates.clear();history.clear(); }
    const sliding=(drift===true||finite(drift)>=.52)&&player.speed>=L.minimumSpeed;
    if(sliding&&previous){
      remaining+=dt;
      metres+=advanced;
      if(driftArmed&&remaining>=L.driftSeconds&&metres>=L.driftMetres){
        driftArmed=false;emit('drift');
      }
    }else{
      remaining=metres=0;
      if(drift!==true&&finite(drift)<.25)driftArmed=true;
    }
    previous=player;
    return events.length?events:empty;
  }
  return {update,reset};
}
