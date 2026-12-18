/** Routing for playable TGG Ride: only paved, scene-local curb runs. */
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const MAX_WALK = 10;
export const RIDESHARE_CLASSES = Object.freeze({
  sedan: { label: 'TGG Ride Sedan', vehicle: 'family-sedan', paint: '#2e857e', base: 4 },
  suv: { label: 'TGG Ride XL', vehicle: 'suv', paint: '#414269', base: 7 },
});

function segments(roads) {
  return roads.flatMap((road) => {
    let points;
    let width;
    if (road.from && road.to) {
      points = [road.from, ...(road.via || []), road.to];
      width = road.width;
    } else if ([road.x, road.z, road.w, road.d].every(Number.isFinite)) {
      const alongX = road.w > road.d;
      const dx = alongX ? road.w / 2 : 0;
      const dz = alongX ? 0 : road.d / 2;
      points = [{x:road.x-dx,z:road.z-dz},{x:road.x+dx,z:road.z+dz}];
      width = Math.min(road.w, road.d);
    } else return [];
    return points.slice(1).flatMap((b,i) => {
      const a = points[i];
      const length = distance(a,b);
      return width >= 6.5 && length >= 23
        ? [{ a, b, width, length, dx:(b.x-a.x)/length, dz:(b.z-a.z)/length, name:road.label || '' }] : [];
    });
  });
}

function curb(s, along, direction) {
  const x = s.a.x + s.dx * along, z = s.a.z + s.dz * along;
  // Positive local X is the passenger side of our vehicle rig. The taxi
  // remains one full half-width inside the pavement; Jordan waits beyond it.
  const rx = s.dz * direction, rz = -s.dx * direction;
  const offset = s.width / 2 - 1.45;
  const yaw = Math.atan2(s.dx * direction, s.dz * direction);
  return {
    car:{ x:x+rx*offset, z:z+rz*offset, heading:yaw },
    walk:{ x:x+rx*(s.width/2+.65), z:z+rz*(s.width/2+.65) },
  };
}

export function rideshareFare(metres, type) {
  const car = Object.hasOwn(RIDESHARE_CLASSES, type) ? RIDESHARE_CLASSES[type] : null;
  return car && Number.isFinite(metres) && metres >= 0 ? car.base + Math.ceil(metres / 35) : null;
}

/** At most three physically reachable drop-offs. A failed sweep is never bookable. */
export function planCurbTrips({ origin, roads = [], places = [], canStand, canDrive }) {
  const candidates = [];
  for (const s of segments(roads)) {
    const projection = (p) => (p.x-s.a.x)*s.dx + (p.z-s.a.z)*s.dz;
    if (Math.abs((origin.x-s.a.x)*s.dz-(origin.z-s.a.z)*s.dx) > s.width/2+MAX_WALK) continue;
    for (const direction of [1,-1]) {
      const along = clamp(projection(origin), 5, s.length-5);
      const pickup = curb(s, along, direction);
      if (distance(origin,pickup.walk) > MAX_WALK || !canStand(pickup.walk)) continue;
      const start = curb(s, along-direction*3.5, direction).car;
      if (!canDrive(start) || !canDrive(pickup.car)) continue;
      const named = places
        .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.z) && typeof p.label === 'string')
        .map((p) => ({ label:p.label, along:clamp(projection(p),5,s.length-5),p }))
        .filter(({along:a,p}) => (a-along)*direction >= 14 && distance(p,curb(s,a,direction).walk) <= 16);
      // A paved local block remains playable even where venues were not mapped.
      const far = direction > 0 ? s.length-5 : 5;
      const fallback = along+direction*Math.min(75,Math.abs(far-along));
      if (Math.abs(fallback-along)>=14) named.push({along:fallback,label:s.name ? s.name+' · next block' : 'Next paved block'});
      for (const {label,along:end} of named) {
        const dropoff = curb(s,end,direction);
        if (!canStand(dropoff.walk)) continue;
        const metres = Math.round(Math.abs(end-along));
        const stops = [];
        let pass = true;
        const steps = Math.ceil((metres+3.5)/3);
        for(let i=0;i<=steps;i++){
          const a = along-direction*3.5+(end-(along-direction*3.5))*i/steps;
          if(!canDrive(curb(s,a,direction).car)){pass=false;break;}
        }
        if(!pass)continue;
        for(let travelled=8;travelled<metres-4;travelled+=7){
          const point = curb(s,along+travelled*direction,direction);
          if(canStand(point.walk))stops.push({ ...point, travelled });
        }
        candidates.push({ label, start, pickup, dropoff, metres, stops, walkDistance:distance(origin,pickup.walk) });
      }
    }
  }
  const labels = new Set(), endpoints = new Set();
  return candidates.sort((a,b)=>a.walkDistance-b.walkDistance || Number(a.label.includes('block'))-Number(b.label.includes('block')) || a.metres-b.metres)
    .filter((trip)=>{
      const {x,z}=trip.dropoff.walk;
      const endpoint=Math.round(x/2)+':'+Math.round(z/2);
      if(labels.has(trip.label)||endpoints.has(endpoint))return false;
      labels.add(trip.label);
      endpoints.add(endpoint);
      return true;
    })
    .slice(0,3)
    .map((trip,i)=>({...trip,id:'curb-'+i}));
}

/** Split elapsed rendering time from progress: traffic holds at the current position. */
export function advanceCurbDistance(travelled, goal, delta, speed, blocked) {
  if(blocked)return travelled;
  return Math.min(goal,travelled+Math.max(0,Math.min(.1,delta))*speed);
}
