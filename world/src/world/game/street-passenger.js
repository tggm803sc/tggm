import { blockedByCapsule } from './foot-physics.js';
import { ACT2_CYPHER_SPOTS } from '../../act2-radio-state.js';
import { MIDNIGHT_RIVALS } from '../act2-rival-race.js';

const MARKET = Object.freeze({ label:'Chester Market lot', x:15.4, z:32.6, stand:{x:19.3,z:31.9}, radius:2.25 });
const PARK = Object.freeze({ label:'Chester Park south lot', x:54, z:42, stand:{x:57,z:43.8}, radius:2.1 });
const chesterCypher=ACT2_CYPHER_SPOTS.find(spot=>spot.id==='chester');
const CYPHER=Object.freeze({...PARK,label:'Chester Cypher Plaza · park south lot',
  stand:{x:chesterCypher.x-.45,z:chesterCypher.z},via:[{x:57,z:43.8},{x:57,z:41}]});
export const MERIDIAN_DINER_RIDE_BAY = Object.freeze({x:-124,z:57.16,w:5.95,d:2.26});
const DINER = Object.freeze({ label:'Meridian Diner · curb bay', scene:'scene-district', ...MERIDIAN_DINER_RIDE_BAY,
  stand:{x:-124,z:51.2}, radius:1.1, bay:true });
const STUDIO = Object.freeze({ label:'Studio 808 loading bay', scene:'scene-airport', x:101.9,z:90,
  stand:{x:104.6,z:91.8},radius:1.8 });
const CHESTER_HOME = Object.freeze({ label:'Chester family house driveway', frame:'house', x:-5.6,z:9.6,
  stand:{x:.6,z:9.12},radius:1.55 });

const relay=MIDNIGHT_RIVALS.find(rival=>rival.id==='relay');
const mayaCaller=Object.freeze({
  id:'maya-osei',name:'Maya',label:'Maya Osei',role:'Producer · Studio 808',streetRideOnly:true,
  position:Object.freeze({x:-125.25,z:51.15}),heading:.11,
  lines:{idle:'A quick break before Studio 808 opens.',near:'If you’re driving past 808, I could use a lift.'},
});
const relayCaller=Object.freeze({
  id:relay.id,name:'Dante',label:relay.name,role:'Closed-course racer · Gold Rumble',streetRideOnly:true,
  position:Object.freeze({x:-122.6,z:51.25}),heading:-.10,
  streetCast:Object.freeze({id:relay.id,name:relay.name,pronouns:'he/him',
    look:Object.freeze({skin:'mahogany',hair:'fade',hairColor:'black',outfit:'street',accentColor:relay.paint})}),
  rideLook:Object.freeze({bodyType:'stocky',hair:'fade',facialHair:'goatee',heightScale:1.03,buildScale:1.06}),
  lines:{idle:'Gold Rumble stays parked when I’m off the course.',near:'I’m going to the Chester cypher. I’m not racing tonight.'},
});

// Use only NPCs actually present in these scenes. The contacts' existing IDs,
// bodies, dialogue, schedules and locations remain the scene's authority.
const CONTACTS = Object.freeze({
  'rowan-parent': {scene:'scene-neighborhood',destination:MARKET, curb: true,
    welcome:'Thank you. Can you let me out at the market lot?', easy:'Plenty of time. No need to rush.', rough:'Easy on the brakes, Jordan.'},
  'marsh-man': {scene:'scene-neighborhood',destination:CYPHER, curb:true,
    welcome:'I’m headed to the cypher at Chester Park. The south lot is fine; I can walk from there.', easy:'Now that’s a smooth ride.', rough:'Save that speed for the highway.'},
  'denise-stackhouse': {scene:'scene-family-home', name:'Denise',destination:DINER,
    approach:[{x:4.56,z:3.55},{x:4.40,z:5.68},{x:2.43,z:5.73},{x:.10,z:5.86},{x:.10,z:8.62}],
    welcome:'Drop me at the marked curb bay by Meridian Diner. I’ll get out on the sidewalk side.',easy:'Thank you for taking it slow.',rough:'Jordan. Slow down, please.'},
  'ray-stackhouse': {scene:'scene-family-home',name:'Ray',destination:PARK,
    approach:[{x:-2.21,z:5.50},{x:.10,z:5.86},{x:.10,z:8.62}],
    welcome:'Drop me at the south lot by the park.',easy:'That’s good. Keep it steady.',rough:'Give yourself a little more room to stop.'},
  'tariq-vaughn': {scene:'scene-airport',destination:STUDIO,
    welcome:'I’m off the clock. Let me out at the Studio 808 loading bay.',easy:'Smooth. Just like a cargo run.',rough:'Easy. It’s not a timed delivery.'},
  'cass-rowan': {scene:'scene-district',destination:CHESTER_HOME, pickupBay:MERIDIAN_DINER_RIDE_BAY, window:[23,6],
    welcome:'I’m off shift. Could you drop me at the Stackhouse driveway in Chester?',easy:'I haven’t seen Main Street in a minute.',rough:'I’m holding a coffee here. Give me a little warning next time.'},
  [mayaCaller.id]: {scene:'scene-district',destination:STUDIO,pickupBay:MERIDIAN_DINER_RIDE_BAY,window:[15,17],
    welcome:'Studio 808, please. The loading bay is fine.',easy:'A quiet ride. I could get used to that.',
    rough:'No need to rush. I haven’t opened the room yet.'},
  [relayCaller.id]: {scene:'scene-district',destination:CYPHER,pickupBay:MERIDIAN_DINER_RIDE_BAY,window:[20,22],
    welcome:'I’m headed to the Chester cypher. Park in the south lot and I’ll walk in.',easy:'Smooth. The road isn’t the track.',
    rough:'Save that for a closed course, Jordan.'},
});

function contactTime(contact,hour){
  if(!contact.window)return true;
  const [start,end]=contact.window;
  return start<end?hour>=start&&hour<end:hour>=start||hour<end;
}

/** Non-overlapping free-roam appearances. Artwork and movement use the
 * normal native TGG figure and the same real bay as the other rides. */
export function scheduledStreetRideRoster({scene,hour,enabled=true,hasDiner=false}={}){
  if(!enabled||!hasDiner||scene!=='scene-district')return [];
  return [mayaCaller,relayCaller].filter(npc=>contactTime(CONTACTS[npc.id],hour));
}


export const PASSENGER_STOP_SPEED = .30;
export const PASSENGER_FOOT = Object.freeze({ radius:.29,height:1.58,stepHeight:.25 });
export const PASSENGER_TIMING = Object.freeze({ door:.34, enter:.49, belt:.43, exit:.49, doorClose:.40 });
export function passengerContact(id,scene,chester){
  const contact=CONTACTS[id];
  if(!contact||contact.scene!==scene&&!(chester&&['scene-neighborhood','scene-family-home'].includes(contact.scene)))return null;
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
function fitsCurbBay(car,config,bay) {
  const x=Math.abs(car.x-bay.x),z=Math.abs(car.z-bay.z), yaw=car.heading||0;
  const extX=(Math.abs(Math.sin(yaw))*config.dimensions.length+Math.abs(Math.cos(yaw))*config.dimensions.width)/2;
  const extZ=(Math.abs(Math.cos(yaw))*config.dimensions.length+Math.abs(Math.sin(yaw))*config.dimensions.width)/2;
  return x+extX<=bay.w/2 && z+extZ<=bay.d/2;
}

export function findStreetRide({ scene, contacts, config, car, occupied=[], doors={}, solids=[], chester=null,hour=12 }={}) {
  if(!config?.seats||!car||Math.abs(car.speed||0)>PASSENGER_STOP_SPEED)return null;
  const results=[];
  for(const npc of contacts||[]){
    const contact=passengerContact(npc.data?.id,scene,chester);
    if(!contact||npc.mesh?.visible===false||!contactTime(contact,hour))continue;
    if(contact.pickupBay&&!fitsCurbBay(car,config,contact.pickupBay))continue;
    const point=npc.mesh?.position;
    if(!point||Math.hypot(point.x-car.x,point.z-car.z)>(contact.approach?18:7.5))continue;
    const streetOffset=Number(chester?.streetOffset)||0,homeOffset=Number(chester?.homeOffset)||0;
    const restriction=(x,z)=>(!contact.curb||z-streetOffset<8.0)&&
      (!contact.pickupBay||z<56)&&clearOfVehicle(car,config,x,z);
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

export function streetDropPosition(ride,scene,chester){
  const dst=ride?.contact.destination;
  if(!dst)return null;
  if(dst.scene){return scene===dst.scene?dst:null;}
  if(!chester&&scene!=='scene-neighborhood')return null;
  const offset=dst.frame==='house'?(Number(chester?.homeOffset)||0):(Number(chester?.streetOffset)||0);
  return {...dst,z:dst.z+offset,stand:{x:dst.stand.x,z:dst.stand.z+offset},via:dst.via?.map(p=>({x:p.x,z:p.z+offset}))};
}

export function findStreetDrop({ ride, scene, car, config, solids=[], chester=null }={}) {
  if(!ride||!car||Math.abs(car.speed||0)>PASSENGER_STOP_SPEED)return null;
  const destination=streetDropPosition(ride,scene,chester);
  if(!destination||Math.hypot(car.x-destination.x,car.z-destination.z)>destination.radius||
      destination.bay&&!fitsCurbBay(car,config,destination))return null;
  const stand=destination.stand;
  const door=streetRideDoor(car,ride.seat,config);
  const safeSide=(x,z)=>(!destination.bay||z<56)&&clearOfVehicle(car,config,x,z);
  const rear=streetRideDoor(car,{...ride.seat,z:-config.dimensions.length/2-.54},config);
  const nose=streetRideDoor(car,{...ride.seat,z:config.dimensions.length/2+.54},config);
  const via=destination.via||[];
  const path=streetRidePath(door,stand,solids,safeSide,via)||
    streetRidePath(door,stand,solids,safeSide,[rear,...via])||
    streetRidePath(door,stand,solids,safeSide,[nose,...via]);
  return path&&{door,path};
}

// The input comes from the shared radio's car-only, audible analyser, not
// the global music or sound effects. A smoothed envelope does not bob by clock.
export function passengerRadioNod(previous,bass,delta,reduced=false){
  if(reduced)return 0;
  const target=Math.max(0,Math.min(1,Number(bass)||0))*.105;
  return (Number(previous)||0)+(target-(Number(previous)||0))*Math.min(1,Math.max(0,delta)*16);
}
