// Night meets and arcade races take place in fictional closed courses.
// Currency, cars and results are local career data, never real wagers.
import { protectRivalCareer, readRivalBackup } from './act2-rival-race.js';
import { GARAGE_CAP } from './dealership.js';
import { createVehicleState, stepVehicle, vehicleSpec } from './driving.js';
import { activeVehicleId, DEFAULT_VEHICLE_ID, garageVehicles } from './garage.js';
import { vehicleConfig, isVehicleType } from './game/vehicle-config.js';
import { validateSave } from './save.js';
import { CHESTER_MOTORS_YARD } from './life/chester-motors-yard-layout.js';

const frozen = Object.freeze;
export const CREW_MEETS = frozen([
  frozen({ id: 'chester-yard', label: 'Chester Motors Yard', scene: 'chester',
    ...CHESTER_MOTORS_YARD.meet, radius: 3.8, heading: 0, theme: '#fdaa69' }),
  frozen({ id: 'uptown-deck', label: 'Uptown Parking Deck', scene: 'scene-district',
    x: 37, z: -126, radius: 3.5, heading: Math.PI, theme: '#85cfff' }),
]);
export const crewMeetOpen = hour => Number.isFinite(hour) && hour >= 0 && hour < 24 && (hour >= 20 || hour < 5);
export function crewMeetLocation(scene, info) {
  if (!['scene-family-home', 'scene-neighborhood'].includes(scene) || !info?.connectedChester) return null;
  return { ...CREW_MEETS[0], z: CREW_MEETS[0].z + (info.street?.root?.position.z || 0) };
}

const first = ['Ari','Blair','Cleo','Dev','Elia','Faye','Gia','Hollis','Ira','Jules','Kai','Lex','Mika','Nico','Ollie','Pax'];
const calls = ['Afterglow','Ballast','Comet','Dusk','Ember','Flux','Glass','Hush','Ink','Jolt','Kite','Lumen','Mica','Obsidian','Pulse','Quartz'];
const last = ['Arden','Banks','Cobb','Dunn','Ellis','Frost','Grove','Hale','Irving','Jett','Knox','Lane','Monroe','Nash','Owens','Price'];
const bodies = ['sports-coupe','muscle-car','performance-sedan','luxury-sedan','electric-sedan','pickup'];
const paints = ['#9955df','#e3a850','#6fbb59','#d44970','#479eca','#aeb6cc','#c64a43','#59bcae'];
const tunes = ['Sprint gearing','Grip alignment','Quick spool','Balanced chassis','Launch grip','Final-drive tune'];
const positive = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
const read = save => save?.world?.crewNightMeets || {};
const serial = save => positive(read(save).serial);
const limit = 24;
const mix = x => {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
};
export function crewMeetRival(meetId, index) {
  if (!CREW_MEETS.some(spot => spot.id === meetId) || !Number.isSafeInteger(index) || index < 0) return null;
  const u = mix((index ^ (Math.floor(index / 0x100000000) * 0x9e3779b1)) ^ (meetId === 'chester-yard' ? 0x238af7 : 0x9bf720));
  const no = index.toString(36).toUpperCase().padStart(2, '0');
  const vehicle = bodies[u % bodies.length];
  return frozen({ id: meetId + ':' + no, name: first[u & 15] + ' “' + calls[(u >>> 4) & 15] + '” ' + last[(u >>> 8) & 15],
    plate: 'NR ' + no, vehicle, carName: vehicleConfig(vehicle).name, paint: paints[(u >>> 14) & 7],
    tune: tunes[(u >>> 17) % tunes.length], rank: 1 + ((u >>> 21) % 80),
    stake: 80 + 20 * ((u >>> 25) % 13), skill: (u >>> 12) & 15 });
}
function stakesFor(save, rival, protectedRide) {
  const cars = garageVehicles(save);
  // Never risk a starter, the car parked outside, a career ride or the last
  // working car. Using class IDs is consistent with the existing garage.
  if (cars.length >= GARAGE_CAP || cars.some(car => car.id === rival.vehicle)) return [];
  const protectedIds = new Set([DEFAULT_VEHICLE_ID, 'cargo-van', 'motorcycle',
    activeVehicleId(save), save?.world?.entry?.vehicleId, protectedRide]);
  return cars.filter(car => isVehicleType(car.id) && !protectedIds.has(car.id) &&
    Number(car.condition) > 0).map(car => ({ id: car.id, name: car.name || vehicleConfig(car.id).name }));
}
export function crewMeetOffers(save, meetId, page = 0, protectedRide) {
  if (!Number.isSafeInteger(page) || page < 0) return [];
  const start = serial(save) + page * 3;
  const cash = Number(save?.profile?.cash);
  return Array.from({ length: 3 }, (_, offset) => crewMeetRival(meetId, start + offset)).filter(Boolean)
    .map(rival => ({ ...rival, cashAvailable: Number.isFinite(cash) && cash >= rival.stake,
      pinkStakes: stakesFor(save, rival, protectedRide) }));
}
export function crewMeetBoard(save) {
  const rows = Array.isArray(read(save).results) ? read(save).results : [];
  return [...rows].reverse().slice(0, 6);
}

const point = (x,z) => frozen({ x,z });
const linear = [point(0,-4), point(0,32), point(0,74), point(0,128), point(0,178)];
const cornered = [point(-25,-39), point(-25,-7), point(-25,24), point(-14,39),
  point(15,39), point(27,26), point(27,-20), point(16,-39), point(-8,-44), point(-25,-39)];
export const CREW_MEET_TRACKS = frozen({
  drag: frozen({ id:'drag', title:'Closed-Course Drag', points:frozen(linear), seconds:40, width:4.3 }),
  circuit: frozen({ id:'circuit', title:'Closed-Course Circuit', points:frozen(cornered), seconds:75, width:7.2 }),
});
const runs = new WeakMap();
const profiles = new WeakMap();
const fail = (save, reason) => ({ ok:false, save, reason });
const separateBackup = storage => storage && ({
  getItem:key=>storage.getItem(key+':crew-meet'),setItem:(key,value)=>storage.setItem(key+':crew-meet',value),
});
export const readCrewMeetBackup = (save, storage) => readRivalBackup(save,separateBackup(storage));
export function stageCrewMeetRace(save, request, { storage, protectedRide, at = Date.now() } = {}) {
  if (!validateSave(save).ok || !save.profile?.id || save.session || !Number.isFinite(at))
    return fail(save, 'Finish the current mission before staging.');
  const { meetId, mode, page, rivalId, stakeKind, stakeId, confirmed } = request || {};
  const track = Object.hasOwn(CREW_MEET_TRACKS, mode) && CREW_MEET_TRACKS[mode];
  const rival = crewMeetOffers(save, meetId, page, protectedRide).find(row => row.id === rivalId);
  if (!track || !rival || confirmed !== true || !['cash','pink','exhibition'].includes(stakeKind))
    return fail(save, 'Review and confirm this exact fictional stake first.');
  const stake = stakeKind === 'pink' ? rival.pinkStakes.find(car => car.id === stakeId) : null;
  if ((stakeKind === 'cash' && !rival.cashAvailable) || (stakeKind === 'pink' && !stake))
    return fail(save, 'The stake or rival prize is no longer available.');
  const round = serial(save);
  if (round >= Number.MAX_SAFE_INTEGER - 1) return fail(save, 'This career has no round slots left.');
  const key = 'crew-meet:' + round;
  if (stakeKind!=='exhibition'&&!protectRivalCareer(save, separateBackup(storage), key, at).ok)
    return fail(save, 'Career backup could not be verified. No stake was placed.');
  const ticket = frozen({ key, track, rival, meetId, stakeKind, stakeId: stake?.id, stakeName: stake?.name,
    vehicle: stake?.id || activeVehicleId(save), protectedRide, rivalSeconds: (mode === 'drag' ? 11 : 34) + (15-rival.skill)*.25 });
  profiles.set(ticket, { slot:save.slot, id:save.profile.id, serial: round,
    revision:positive(save.revision) });
  return { ok:true, ticket };
}

// State and receipts are tied to an issued ticket, not a panel-supplied time.
export function startCrewMeetRun(ticket) {
  if (!profiles.has(ticket) || profiles.get(ticket).latest) return null;
  const start = ticket.track.points[0];
  const state = frozen({ ticket, vehicle:frozen(createVehicleState(start)), next:1,
    time:0, countdown:3, phase:'countdown', offCourse:false });
  profiles.get(ticket).latest = state;
  runs.set(state,ticket);
  return state;
}
const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
const length = (a,b) => Math.hypot(b.x-a.x,b.z-a.z);
const project = (p,a,b) => {
  const dx=b.x-a.x,dz=b.z-a.z;
  return clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz),0,1);
};
function gateCrossed(before,after,from,to,width) {
  const l=length(from,to), ux=(to.x-from.x)/l, uz=(to.z-from.z)/l;
  const p=(before.x-to.x)*ux+(before.z-to.z)*uz, q=(after.x-to.x)*ux+(after.z-to.z)*uz;
  if (p >= 0 || q < 0) return false;
  const f=-p/(q-p), x=before.x+(after.x-before.x)*f, z=before.z+(after.z-before.z)*f;
  return Math.abs((x-to.x)*uz-(z-to.z)*ux)<=width;
}
const courseLengths=new WeakMap();
export function crewMeetCoursePose(track, progress, shift = 0) {
  if(!courseLengths.has(track)){
    const pieces=track.points.slice(1).map((to,i)=>({from:track.points[i],to,length:length(track.points[i],to)}));
    courseLengths.set(track,{pieces,total:pieces.reduce((sum,part)=>sum+part.length,0)});
  }
  const {pieces,total}=courseLengths.get(track);
  let distance=clamp(progress,0,1)*total;
  for (const [i,p] of pieces.entries()) {
    if (distance > p.length && i < pieces.length-1) { distance-=p.length; continue; }
    const f=clamp(distance/p.length,0,1), dx=p.to.x-p.from.x,dz=p.to.z-p.from.z;
    return { x:p.from.x+dx*f+shift*dz/p.length,z:p.from.z+dz*f-shift*dx/p.length,heading:Math.atan2(dx,dz) };
  }
  return { ...track.points[0],heading:0 };
}
export function tickCrewMeetRun(run, input, dt) {
  const ticket=runs.get(run), owner=profiles.get(ticket);
  if (!owner || owner.latest!==run || !['countdown','driving'].includes(run.phase) ||
    !Number.isFinite(dt) || dt<=0 || dt>.1) return run;
  const freeze = values => {
    const next=frozen({ ...run,...values });
    owner.latest=next;
    runs.set(next,ticket);
    return next;
  };
  if (run.phase==='countdown') {
    const countdown=Math.max(0,run.countdown-dt);
    return freeze({ countdown,phase:countdown?'countdown':'driving' });
  }
  const time=run.time+dt;
  if (time>=ticket.track.seconds) return freeze({ time:ticket.track.seconds,phase:'timed-out' });
  const spec=vehicleSpec(ticket.vehicle);
  const drag=ticket.track.id==='drag';
  const speed=Math.min(spec.maxSpeed,drag?43:24);
  let car=stepVehicle(run.vehicle,input,dt,{...spec,acceleration:spec.acceleration*1.16,maxSpeed:speed});
  const points=ticket.track.points;
  const a=points[run.next-1], b=points[run.next], u=project(car,a,b);
  let diff=Math.hypot(car.x-(a.x+(b.x-a.x)*u),car.z-(a.z+(b.z-a.z)*u));
  if (run.next+1<points.length) {
    const c=points[run.next+1], v=project(car,b,c);
    diff=Math.min(diff,Math.hypot(car.x-(b.x+(c.x-b.x)*v),car.z-(b.z+(c.z-b.z)*v)));
  }
  const offCourse=diff>ticket.track.width+1;
  if (offCourse) car={...car,speed:car.speed*Math.pow(.45,dt*7)};
  const next=run.next+(gateCrossed(run.vehicle,car,a,b,ticket.track.width)?1:0);
  return freeze({ vehicle:frozen(car),time,next,offCourse,
    phase:next===points.length?'finished':'driving' });
}
export function settleCrewMeetRace(save, run, at = Date.now()) {
  const ticket=runs.get(run), owner=profiles.get(ticket);
  if (!owner || owner.latest!==run || !['finished','timed-out'].includes(run.phase) || !Number.isFinite(at)
      || save?.session || save?.slot!==owner.slot || save?.profile?.id!==owner.id)
    return fail(save, 'This result does not belong to this career.');
  if (serial(save)!==owner.serial || positive(save?.revision)!==owner.revision)
    return fail(save, 'The career changed or the round has already been settled.');
  const margin=Math.round((run.time-ticket.rivalSeconds)*1000);
  const outcome=run.phase!=='finished' || margin>0 ? 'lost' : margin<0 ? 'won' : 'tied';
  const world={...save.world};
  let cash=save.profile.cash, cashDelta=0;
  if (ticket.stakeKind==='cash') {
    if (!Number.isFinite(cash) || cash<ticket.rival.stake) return fail(save,'Cash changed. No stake was transferred.');
    cashDelta=outcome==='won'?ticket.rival.stake:outcome==='lost'?-ticket.rival.stake:0;
    cash+=cashDelta;
  } else if (ticket.stakeKind==='pink' && outcome!=='tied') {
    if (!stakesFor(save,ticket.rival,ticket.protectedRide).some(car=>car.id===ticket.stakeId))
      return fail(save,'The car or prize changed. No stake was transferred.');
    const cars=garageVehicles(save);
    const vehicles=outcome==='won' ? [...cars,{ id:ticket.rival.vehicle,
      name:ticket.rival.name+'’s '+ticket.rival.carName,plate:ticket.rival.plate,paint:ticket.rival.paint,
      condition:100,fuel:92,midnightPrize:true }] : cars.filter(car=>car.id!==ticket.stakeId);
    world.garage={...world.garage,vehicles};
  }
  const result={ key:ticket.key, meetId:ticket.meetId, rivalId:ticket.rival.id,rival:ticket.rival.name,
    rank:ticket.rival.rank, mode:ticket.track.id, outcome, cashDelta, time:Math.round(run.time*1000), at };
  const results=Array.isArray(read(save).results)?read(save).results:[];
  world.crewNightMeets={serial:owner.serial+1,results:[...results,result].slice(-limit)};
  // The caller must durably write the returned save before adopting the result.
  // A repeated receipt against a written save cannot pay again.
  return { ok:true,result,save:{...save,world,profile:{...save.profile,cash},modified:at} };
}
