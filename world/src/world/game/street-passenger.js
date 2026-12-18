import { blockedByCapsule } from './foot-physics.js';

const MARKET = Object.freeze({ label:'Chester Market lot', x:15.4, z:32.6, stand:{x:19.3,z:31.9}, radius:2.25 });
const PARK = Object.freeze({ label:'Chester Park south lot', x:54, z:42, stand:{x:57,z:43.8}, radius:2.1 });
const AIRPORT = Object.freeze({ label:'Airport staff turnout', x:4, z:-26.5, stand:{x:1.5,z:-24}, radius:2.15 });

// Use only NPCs actually present in these scenes. The contacts' existing IDs,
// bodies, dialogue, schedules and locations remain the scene's authority.
const CONTACTS = Object.freeze({
  'rowan-parent': {scene:'scene-neighborhood',destination:MARKET, curb: true,
    welcome:'Thank you. Can you let me out at the market lot?', easy:'Plenty of time. No need to rush.', rough:'Easy on the brakes, Jordan.'},
  'marsh-man': {scene:'scene-neighborhood',destination:PARK, curb:true,
    welcome:'The south lot at Chester Park, if you’re going that way.', easy:'Now that’s a smooth ride.', rough:'Save that speed for the highway.'},
  'denise-stackhouse': {scene:'scene-family-home', name:'Denise',destination:MARKET,
    approach:[{x:4.56,z:3.55},{x:4.40,z:5.68},{x:2.43,z:5.73},{x:.10,z:5.86},{x:.10,z:8.62}],
    welcome:'Chester Market. Pull right into the lot so I can step out on the safe side.',easy:'Thank you for taking it slow.',rough:'Jordan. Slow down, please.'},
  'ray-stackhouse': {scene:'scene-family-home',name:'Ray',destination:PARK,
    approach:[{x:-2.21,z:5.50},{x:.10,z:5.86},{x:.10,z:8.62}],
    welcome:'Drop me at the south lot by the park.',easy:'That’s good. Keep it steady.',rough:'Give yourself a little more room to stop.'},
  'tariq-vaughn': {scene:'scene-airport',destination:AIRPORT,
    welcome:'I’m off the clock. Let me out by the terminal staff turnout when we’re done.',easy:'Smooth. Just like a cargo run.',rough:'Easy. It’s not a timed delivery.'},
});

export const PASSENGER_STOP_SPEED = .30;
export const PASSENGER_FOOT = Object.freeze({ radius:.29,height:1.58,stepHeight:.25 });
export const PASSENGER_TIMING = Object.freeze({ door:.34, enter:.49, belt:.43, exit:.49, doorClose:.40 });
export function passengerContact(id,scene,chester){
  const contact=CONTACTS[id];
  if(!contact||contact.scene!==scene&&!(chester&&contact.scene!=='scene-airport'))return null;
  return contact;
}
export const streetRideBusy = phase => ['approach','door','enter','belt','unbelt','exit-door','exit','retreat'].includes(phase);
export const streetRideCarried = phase => ['belt','riding','unbelt'].includes(phase);

export function streetRideDoor(car, seat, config) {
  const side = Math.sign(seat.x) || 1;
  const local = { x:side*(config.dimensions.width/2+.52), y:0, z:seat.z };
  const s=Math.sin(car.heading||0), c=Math.cos(car.heading||0);
  return {...local,local, x:car.x+local.x*c+local.z*s, z:car.z-local.x*s+local.z*c};
}

export function walkClear(from, to, solids, restriction = null) {
  const steps=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.z-from.z)/.16));
  for(let i=0;i<=steps;i++){
    const p=i/steps,x=from.x+(to.x-from.x)*p,z=from.z+(to.z-from.z)*p;
    if((restriction&&!restriction(x,z))||blockedByCapsule(solids,x,z,0,PASSENGER_FOOT))return false;
  }
  return true;
}

export function streetRidePath(from,to,solids,restriction=null,waypoints=[]) {
  if(waypoints.length){
    const route=[...waypoints,to];
    return route.every((point,i)=>walkClear(i===0?from:route[i-1],point,solids,restriction)) ? route : null;
  }
  if(walkClear(from,to,solids,restriction))return [to];
  for (const bend of [{x:from.x,z:to.z},{x:to.x,z:from.z}]) {
    if(walkClear(from,bend,solids,restriction)&&walkClear(bend,to,solids,restriction))return [bend,to];
  }
  return null;
}

// Collision checking doesn't include the driver's own vehicle. Keep an
// oriented cabin footprint for both approach and exit, including its rear.
function clearOfVehicle(car,config,x,z){
  const dx=x-car.x,dz=z-car.z,s=Math.sin(car.heading||0),c=Math.cos(car.heading||0);
  const localX=dx*c-dz*s,localZ=dx*s+dz*c;
  return Math.abs(localX)>config.dimensions.width/2+.25 || Math.abs(localZ)>config.dimensions.length/2+.25;
}

// One side of Main only: don't invite a sidewalk contact across a live lane.
// A fit without a registered physical door is intentionally unsupported.
export function findStreetRide({ scene, contacts, config, car, occupied=[], doors={}, solids=[], chester=null }={}) {
  if(!config?.seats||!car||Math.abs(car.speed||0)>PASSENGER_STOP_SPEED)return null;
  const results=[];
  for(const npc of contacts||[]){
    const contact=passengerContact(npc.data?.id,scene,chester);
    if(!contact||npc.mesh?.visible===false) continue;
    const point=npc.mesh?.position;
    if(!point||Math.hypot(point.x-car.x,point.z-car.z)>(contact.approach?18:7.5))continue;
    const streetOffset=Number(chester?.streetOffset)||0,homeOffset=Number(chester?.homeOffset)||0;
    const restriction=(x,z)=>(!contact.curb||z-streetOffset<8.0)&&clearOfVehicle(car,config,x,z);
    if(contact.curb&&(car.z-streetOffset>8.5||point.z-streetOffset>=8.0))continue;
    if(contact.approach&&(car.x>1||car.z-homeOffset<8.5||car.z-homeOffset>12.25))continue;
    const approach=contact.approach?.map(w=>({x:w.x,z:w.z+homeOffset}))||[];
    for(const seat of config.seats){
      if(!seat.door||!doors[seat.door]||seat.id==='driver'||occupied.includes(seat.id))continue;
      const door=streetRideDoor(car,seat,config);
      // Use the side that opens toward the person; the pedestrian may not
      // approach a rear door by walking through the (moving) cabin.
      const z=Math.sin(car.heading||0),x=Math.cos(car.heading||0);
      const from=approach.at(-1)||point;
      if(((from.x-car.x)*x-(from.z-car.z)*z)*Math.sign(seat.x)<.12)continue;
      const path=streetRidePath(point,door,solids,restriction,approach);
      if(path)results.push({npc,contact,seat,door,path,rank:Math.hypot(door.x-point.x,door.z-point.z)+(seat.id==='passenger'?0:.40)});
    }
  }
  return results.sort((a,b)=>a.rank-b.rank)[0]||null;
}

export function findStreetDrop({ ride, scene, car, config, solids=[], chester=null }={}) {
  if(!ride||!car||Math.abs(car.speed||0)>PASSENGER_STOP_SPEED)return null;
  const destination=ride.contact.destination;
  const isAirport=destination===AIRPORT;
  if(isAirport?scene!=='scene-airport':!chester&&scene!=='scene-neighborhood')return null;
  const streetOffset=isAirport?0:Number(chester?.streetOffset)||0;
  if(Math.hypot(car.x-destination.x,car.z-destination.z-streetOffset)>destination.radius)return null;
  const stand={x:destination.stand.x,z:destination.stand.z+streetOffset};
  const door=streetRideDoor(car,ride.seat,config);
  const safeSide=(x,z)=>clearOfVehicle(car,config,x,z);
  const rear=streetRideDoor(car,{...ride.seat,z:-config.dimensions.length/2-.54},config);
  const nose=streetRideDoor(car,{...ride.seat,z:config.dimensions.length/2+.54},config);
  const path=streetRidePath(door,stand,solids,safeSide)||
    streetRidePath(door,stand,solids,safeSide,[rear])||
    streetRidePath(door,stand,solids,safeSide,[nose]);
  return path&&{door,path};
}
