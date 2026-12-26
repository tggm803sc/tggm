/** Boardable city shuttle on the existing Chester Main Street pavement. Local
 * coordinates are shared across the Family House and neighbourhood frames. */
const stop = (id, name, x, laneZ, curbZ) => Object.freeze({ id, name, x, z: laneZ, curb: Object.freeze({ x, z: curbZ }) });
export const CHESTER_BUS_FARE = 2;
export const CHESTER_BUS_DRIVER_PAY = 12;
export const CHESTER_BUS_STOPS = Object.freeze([
  // Board west of Seventh instead of dwelling across the family garage
  // throat. Leave space behind this stop for the separate ambient 77X coach.
  stop('main-seventh', 'Main & 7th', -6.8, 14.7, 17.6),
  stop('chester-counter', 'Chester Counter', -26, 14.7, 18),
  stop('west-main', 'West Main', -70, 14.7, 18),
  Object.freeze({id:'springsteen-transfer',name:'Springsteen · Chester Rail',x:-171.5,z:74.4,curb:Object.freeze({x:-175.65,z:74.4})}),
  stop('north-main', 'North Main', -48, 9.3, 5.6),
  stop('family-block', 'Family Block', -13, 9.3, 5.6),
]);
const DWELL = 9;
const CRUISE = 8;
const ACCEL = 3;
const BRAKE = 4;
// Look ahead along the authored route, not a straight ray across a sidewalk.
// A stopped bus needs room for an already committed turning chassis to clear.
const CHESTER_HEADWAY = 1.8;
const CHESTER_PROBE_STEP = .35;
const LANE_CENTER = 12;
const TURN_RADIUS = 2.7;
// Keep the eastern turn west of the private drive, even while the bus is
// sweeping both lanes. The 77X still has a separate east-side berth.
const RIGHT = -5.6;

function line(from, to) {
  const dx=to.x-from.x, dz=(to.z??from.z)-from.z;
  return {length:Math.hypot(dx,dz),at:p=>({x:from.x+dx*p,z:from.z+dz*p,heading:Math.atan2(dx,dz)})};
}
function arc(x,z,r,a,b) {
  return {length:r*Math.abs(b-a),at:p=>{
    const t=a+(b-a)*p, d=Math.sign(b-a);
    return {x:x+r*Math.cos(t),z:z+r*Math.sin(t),heading:Math.atan2(-d*Math.sin(t),d*Math.cos(t))};
  }};
}
function turn(x, direction) {
  return { length: Math.PI * TURN_RADIUS, at: (p) => {
    const angle = p * Math.PI;
    return {
      x: x + direction * TURN_RADIUS * Math.sin(angle),
      z: LANE_CENTER - direction * TURN_RADIUS * Math.cos(angle),
      heading: direction * Math.PI / 2 - angle,
    };
  } };
}
const path = [
  [line(CHESTER_BUS_STOPS[0], CHESTER_BUS_STOPS[1])],
  [line(CHESTER_BUS_STOPS[1], CHESTER_BUS_STOPS[2])],
  // West Main -> existing Saluda collector -> Springsteen sidewalk.
  [line(CHESTER_BUS_STOPS[2],{x:-166.5,z:14.7}),
    arc(-166.5,19.7,5,-Math.PI/2,-Math.PI),
    line({x:-171.5,z:19.7}, CHESTER_BUS_STOPS[3])],
  // Continue south, turn east on the collector and north on Pine Avenue.
  [line(CHESTER_BUS_STOPS[3],{x:-171.5,z:88.6}),
    arc(-167.9,88.6,3.6,Math.PI,Math.PI/2),
    line({x:-167.9,z:92.2},{x:-101.75,z:92.2}),
    arc(-101.75,88.6,3.6,Math.PI/2,0),
    line({x:-98.15,z:88.6},{x:-98.15,z:13.5}),
    arc(-94.15,13.5,4,Math.PI,Math.PI*1.5),
    line({x:-94.15,z:9.5},CHESTER_BUS_STOPS[4])],
  [line(CHESTER_BUS_STOPS[4],CHESTER_BUS_STOPS[5])],
  [line(CHESTER_BUS_STOPS[5],{x:RIGHT}),turn(RIGHT,1),line({x:RIGHT,z:14.7},CHESTER_BUS_STOPS[0])],
];

// Main/Pine turn conflict zones are in Chester's local street frame. They
// reserve entry only; all real vehicle/pedestrian collider boxes stay intact.
export const CHESTER_BUS_TURN_RESERVATIONS = Object.freeze({
  pine:Object.freeze({minX:-106,maxX:-89,minZ:7,maxZ:25,tag:'chester-local-turn-reservation'}),
  seventh:Object.freeze({minX:-11,maxX:5,minZ:6,maxZ:18,tag:'chester-local-turn-reservation'}),
});

function turnReservation(routeId,stopId,{x,z}) {
  if(routeId!=='chester-local')return null;
  if(stopId==='springsteen-transfer'&&x>=-100.5&&x<=-89&&z>=7&&z<=44)return 'pine';
  if(stopId==='family-block')return 'seventh';
  return null;
}

const CHESTER_ROUTE = Object.freeze({ id:'chester-local',label:'Chester Local',stops:CHESTER_BUS_STOPS,legs:path });

function routeBusPose({ parts, length }, distance = 0, offset = 0) {
  let remaining = Math.min(length, Math.max(0, distance));
  for (let i=0;i<parts.length;i++) {
    const part=parts[i];
    // A long loop plus several fractional arcs can sum to a point a few
    // ulps beyond its last segment. Treat that as the closed endpoint.
    if (remaining <= part.length || i===parts.length-1) {
      const pose = part.at(Math.max(0,Math.min(1,remaining / part.length)));
      return { ...pose, z: pose.z + offset };
    }
    remaining -= part.length;
  }
  throw new RangeError('Bus leg has no segments');
}

const packLeg = parts => ({ parts, length:parts.reduce((sum,p)=>sum+p.length,0) });

export function chesterBusPose(index, distance = 0, offset = 0) {
  return routeBusPose(packLeg(path[index]),distance,offset);
}

export function chesterBusBody({ x, z, heading, routeId = 'chester-local', turnReservation = null }) {
  const dx = Math.abs(Math.sin(heading)) * 3.1 + Math.abs(Math.cos(heading)) * 1.1;
  const dz = Math.abs(Math.cos(heading)) * 3.1 + Math.abs(Math.sin(heading)) * 1.1;
  return { minX: x - dx, maxX: x + dx, minZ: z - dz, maxZ: z + dz, minY: 0, maxY: 3.05, tag: routeId+'-bus',...(turnReservation?{turnReservation}:{}) };
}

const clamp = n => Math.min(1, Math.max(0, Number(n) || 0));

export function makeChesterBusService(offset = 0) {
  return makeGroundBusService(CHESTER_ROUTE,offset);
}

export function makeGroundBusService(route, offset = 0) {
  const stops=route.stops, path=route.legs.map(packLeg);
  if (stops.length<2 || path.length!==stops.length || path.some(leg=>!(leg.length>0))) {
    throw new RangeError('Bus route needs one nonempty leg per stop');
  }
  const pose=(leg,position=0)=>{
    const raw=routeBusPose(path[leg],position);
    const reservation=turnReservation(route.id,stops[leg].id,raw);
    return {...raw,z:raw.z+offset,routeId:route.id,...(reservation?{turnReservation:reservation}:{})};
  };
  let stopIndex = 0, distance = 0, dwell = DWELL, speed = 0, role = null;
  let request = false, legs = 0, started = false;
  let holdSeconds=0, trafficClearance=null;
  const chester=route.id==='chester-local';
  const curb = (i = stopIndex) => ({ ...stops[i].curb, z: stops[i].curb.z + offset });
  const read = () => ({
    ...pose(stopIndex,distance),
    stop:stops[stopIndex], next:stops[(stopIndex+1)%path.length],
    curb: curb(), atStop: dwell > 0, dwell, speed, role, request, legs, started,
    ...(chester?{trafficHold:holdSeconds>0?{reason:'physical-clearance',seconds:holdSeconds,safeAdvanceM:trafficClearance}:null}:{}),
  });
  const arrive = () => {
    stopIndex = (stopIndex + 1) % path.length;
    distance = speed = 0;
    dwell = DWELL;
    holdSeconds=0;trafficClearance=null;
    if (role) legs++;
  };

  return {
    read, curb, stops, label:route.label, id:route.id,
    board(nextRole = 'passenger') {
      if (role || dwell <= 0 || !['passenger', 'driver'].includes(nextRole)) return false;
      role = nextRole; request = started = false; legs = 0;
      dwell = Math.max(dwell, 2);
      return true;
    },
    requestStop() {
      if (!role) return false;
      request = true;
      return true;
    },
    leave() {
      if (!role || !request || dwell <= 0) return null;
      const receipt = { role, legs, curb: curb(), stop:stops[stopIndex] };
      role = null; request = started = false; legs = 0; dwell = DWELL;
      return receipt;
    },
    step(seconds, { gas = 0, brake = 0, clear = () => true } = {}) {
      const dt = Math.min(.1, Math.max(0, Number(seconds) || 0));
      if (dwell > 0) {
        holdSeconds=0;trafficClearance=null;
        if (request || role === 'driver' && (!gas || dwell > DWELL - 1.3)) {
          // Keep doors open until safe curb exit succeeds. Drivers must dwell
          // long enough for riders before holding the throttle to depart.
          if (!request && dwell > DWELL - 1.3) dwell -= dt;
          return read();
        }
        dwell = Math.max(0, dwell - (role === 'driver' ? dt * 6 : dt));
        if (dwell > 1e-6) return read();
        dwell = 0;
      }
      const remaining = path[stopIndex].length - distance;
      const available = Math.sqrt(2 * BRAKE * remaining);
      // Guided service: throttle/brake are analog; the bus follows road lanes
      // and serves every stop rather than allowing off-route shortcuts.
      const current=read();
      let clearance=Infinity;
      if(chester&&remaining>0&&dt>0){
        // The existing clear() reads one immutable frame of solid traffic,
        // pedestrian, waiting vehicle and railroad boxes. At Pine the old
        // contact-only brake let the bus close up to a turning sedan. Its
        // next arc pose then intersected the bus, while the bus could not
        // move past that same sedan. Keeping braking distance plus a modest
        // headway lets the committed turn clear, without ignoring a body.
        const horizon=Math.min(remaining,Math.max(5,speed*speed/(2*BRAKE)+CHESTER_HEADWAY+1.6));
        const samples=Math.max(1,Math.ceil(horizon/CHESTER_PROBE_STEP));
        const ds=horizon/samples;
        for(let i=1;i<=samples;i++){
          if(!clear(pose(stopIndex,distance+ds*i),current)){
            clearance=Math.max(0,ds*(i-1)-CHESTER_HEADWAY);break;
          }
        }
      }
      const target = Math.min(CRUISE * (role === 'driver' ? clamp(gas) * (1 - clamp(brake)) : 1), available,Math.sqrt(2*BRAKE*clearance));
      const nextSpeed = speed + Math.max(-BRAKE * dt, Math.min(ACCEL * dt, target - speed));
      const change = Math.min(remaining, nextSpeed * dt,clearance);
      // The forward scan is a brake cue, NEVER a replacement for the exact
      // candidate body clearance check. No lateral bypass, teleport or push.
      if (!clear(pose(stopIndex,distance+change), current)) {
        speed = 0;
        if(chester){holdSeconds+=dt;trafficClearance=0;}
        return read();
      }
      speed = chester&&dt>0?Math.min(nextSpeed,change/dt):nextSpeed;
      if(chester){
        const held=Number.isFinite(clearance)&&change<.00001;
        holdSeconds=held?holdSeconds+dt:0;
        trafficClearance=held?Number(clearance.toFixed(3)):null;
      }
      distance += change;
      if (distance > 0) started = true;
      if (remaining - change < .025) arrive();
      return read();
    },
  };
}

export function settleChesterBus(save, { role, legs } = {}) {
  if (!['passenger', 'driver'].includes(role) || (role === 'driver' && !(legs > 0))) return { ok: true, save, amount: 0 };
  const cash = Number(save?.profile?.cash) || 0;
  const amount = role === 'driver' ? CHESTER_BUS_DRIVER_PAY * legs : -CHESTER_BUS_FARE;
  if (cash + amount < 0) return { ok: false, save, amount: 0 };
  return { ok: true, amount, save: { ...save, profile: { ...save.profile, cash: cash + amount } } };
}