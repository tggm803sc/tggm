/** Passive City Rush arcade scoring. Neither traffic nor handling is changed. */
const MIN_SPEED = 6;
const GAP = 1.2;
const COMBO_SECONDS = 8;
const MAX_EVENTS = 6;
const finitePose = p => Number.isFinite(p?.x) && Number.isFinite(p?.z) &&
  Number.isFinite(p?.heading) && Number.isFinite(p?.speed);

function bodyGap(car, traffic, radius, halfLength) {
  const sin = Math.abs(Math.sin(car.heading)), cos = Math.abs(Math.cos(car.heading));
  const hx = cos*radius+sin*(halfLength+radius), hz = sin*radius+cos*(halfLength+radius);
  const dx = Math.max(traffic.minX-(car.x+hx),(car.x-hx)-traffic.maxX);
  const dz = Math.max(traffic.minZ-(car.z+hz),(car.z-hz)-traffic.maxZ);
  return dx <= 0 && dz <= 0 ? Math.max(dx,dz) : Math.hypot(Math.max(0,dx),Math.max(0,dz));
}

export function createRushDrivingCombo() {
  let lastRide = null, clock = 0, previous = -Infinity, chain = 0, best = 0;
  let nearMisses = 0, drifts = 0, drift = null, contact = false, group = null;
  const near = new Map(), counted = new Set();
  function reset(rideId) {
    lastRide = rideId; clock = 0; previous = -Infinity; chain = 0; best = 0;
    nearMisses = 0; drifts = 0; drift = null; contact = false; group = null; near.clear(); counted.clear();
  }
  function award(kind) {
    if (nearMisses+drifts>=MAX_EVENTS) return;
    if (kind==='near-miss') nearMisses++;
    else drifts++;
    chain = clock-previous<=COMBO_SECONDS ? chain+1 : 1;
    best=Math.max(chain,best); previous=clock;
  }
  function summary(rideId) {
    return rideId && rideId===lastRide
      ? { nearMisses,drifts,bestChain:best, contact } : { nearMisses:0,drifts:0,bestChain:0,contact:false };
  }
  function update({rideId = null,before,after,delta,impact = 0,brake = false,steer = 0,traffic = [],trafficGroup = null,footprint} = {}) {
    if (rideId!==lastRide) reset(rideId);
    if (!rideId || !finitePose(before) || !finitePose(after) || !Number.isFinite(delta) || delta<=0) return;
    const dt=Math.min(.15,delta);
    clock+=dt;
    if (trafficGroup!==group) { group=trafficGroup; near.clear(); drift=null; }
    if (impact>.1) contact=true;
    const metres=Math.hypot(after.x-before.x,after.z-before.z);
    if (impact>.1 || metres>Math.max(4,before.speed*.3) || delta>.3) {
      near.clear(); drift=null; chain=0; previous=-Infinity; return;
    }
    if (after.speed<MIN_SPEED || metres<.02) { near.clear(); drift=null; return; }
    if (brake && Math.abs(steer)>.35) {
      const yaw=after.heading-before.heading;
      const turn=Math.abs(Math.atan2(Math.sin(yaw),Math.cos(yaw)));
      drift??={turn:0,distance:0};
      drift.turn+=turn;
      drift.distance+=metres;
    } else if (drift) {
      if (drift.turn>=.16 && drift.distance>=2.4) award('drift');
      drift=null;
    }
    const radius=footprint?.radius||1, halfLength=footprint?.halfLength||1.4;
    for (const car of traffic) {
      if (typeof car.tag!=='string') continue;
      const id=(group||'')+':'+car.tag;
      if (counted.has(id)) continue;
      if (car.minX>after.x+9 || car.maxX<after.x-9 || car.minZ>after.z+9 || car.maxZ<after.z-9) continue;
      const gap=bodyGap(after,car,radius,halfLength);
      const state=near.get(id);
      if (gap<=0) {
        near.delete(id);
        if (state) counted.add(id);
      } else if (gap<=GAP) {
        if (!state && near.size<16) near.set(id,{x:after.x,z:after.z,at:clock});
      } else if (state && gap>GAP+.6) {
        near.delete(id);
        if (clock-state.at<=3 && Math.hypot(after.x-state.x,after.z-state.z)>=2.8) {
          counted.add(id); award('near-miss');
        }
      }
    }
    for (const [id,entry] of near) if (clock-entry.at>3) near.delete(id);
  }
  return { update, summary };
}

/** No cash per frame. Only a clean, on-time completed fare may bank a combo. */
export function drivingComboCash(combo, { onTime = false, collisions = 0 } = {}) {
  if (!onTime || collisions !== 0 || combo?.contact) return 0;
  const count=n=>Number.isSafeInteger(n) ? Math.max(0,Math.min(MAX_EVENTS,n)) : 0;
  const misses=count(combo?.nearMisses), drifts=count(combo?.drifts);
  const chain=Math.min(count(combo?.bestChain),misses+drifts);
  if (chain<2) return 0;
  return Math.min(40, 4*misses+6*drifts+2*(chain-1));
}
