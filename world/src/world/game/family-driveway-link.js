/**
 * The east garage apron meets Main Street, which shares the same metre
 * axes as the family property, with the setback separating the two origins.
 * Transfer only as a driver actually
 * crosses the marked driveway mouth; never snap a car to a prefab spawn.
 */
import { GARAGE_BAY, GARAGE_DRIVE } from './home-garage.js';

import { CHESTER_HOUSE_SETBACK, familyToChester, chesterToFamily } from '../life/chester-property-layout.js';

export const FAMILY_DRIVEWAY = Object.freeze({
  x: GARAGE_DRIVE.entry.x, z: 11.85, homeZ:11.85+CHESTER_HOUSE_SETBACK, width: GARAGE_DRIVE.gate.maxX-GARAGE_DRIVE.gate.minX, centreClearance: 0.82,
  home: 'scene-family-home', street: 'scene-neighborhood',
});

export function crossFamilyDriveway(scene, from, to) {
  const {x,z:streetZ,homeZ,centreClearance,home,street} = FAMILY_DRIVEWAY;
  if (scene !== home && scene !== street) return null;
  if (![from?.x,from?.z,to?.x,to?.z,to?.heading,to?.speed].every(Number.isFinite)) return null;
  const dz = to.z-from.z;
  const dx = to.x-from.x;
  const outward = scene === home;
  const z=outward?homeZ:streetZ;
  if (outward ? !(from.z <= z && to.z > z) : !(from.z >= z && to.z < z)) return null;
  // Turning along Main Street or clipping the mouth at a steep angle does not
  // enter the property. Reversing through the opening is supported.
  if (Math.abs(dx) > Math.abs(dz)*1.08 || Math.abs(to.speed)<0.12) return null;
  const at = from.x + dx*((z-from.z)/dz);
  if (Math.abs(at-x)>centreClearance || Math.abs(to.x-x)>centreClearance) return null;
  return { scene:outward ? street : home, vehicle:(outward?familyToChester:chesterToFamily)({x:to.x,z:to.z,heading:to.heading,speed:to.speed}) };
}

/** A chase boom sweeps through the garage roof; use the vehicle-mounted lens
 * near the bay without taking away the player's explicit camera picks. */
export function familyGarageCamera(scene, selected, vehicle, prior = null) {
  if (scene !== FAMILY_DRIVEWAY.home || !vehicle || vehicle.x < 9.45 ||
      vehicle.x > 14.55 || vehicle.z < -1.2 || vehicle.z > (prior ? 8.75 : 8.2) ||
      ['hood','rear','cockpit'].includes(selected)) return null;
  return vehicle.speed < -0.22 || (prior === 'rear' && vehicle.speed < 0.22) ? 'rear' : 'hood';
}

// The street and property share the same coordinates. Keep the blue route
// on the authored approach/apron, rather than ending at the Chester ramp.
export const FAMILY_GARAGE_PASSAGE = Object.freeze({ x:9.15, z:2.4, width:1.7 });
// Nose south toward the carriage doors; the same straight line reaches Main.
export const FAMILY_GARAGE_START = Object.freeze({ x:GARAGE_DRIVE.entry.x, z:2.2, heading:0 });
const mark = (x,z) => Object.freeze({ x,z });
export const FAMILY_RETURN_POINTS = Object.freeze({
  turn: mark(FAMILY_DRIVEWAY.x+8,16.15),
  mouth: mark(FAMILY_DRIVEWAY.x,FAMILY_DRIVEWAY.z),
  apron: mark(GARAGE_DRIVE.entry.x,GARAGE_DRIVE.entry.z),
  bay: mark(GARAGE_DRIVE.entry.x,3.15),
  sideDoor: mark(FAMILY_GARAGE_PASSAGE.x,FAMILY_GARAGE_PASSAGE.z + FAMILY_GARAGE_PASSAGE.width/2),
});

export function familyReturnStage({ scene, mode, position, vehicle, inside, frontDoor }) {
  if (!position || ![position.x,position.z].every(Number.isFinite)) return null;
  const p = FAMILY_RETURN_POINTS;
  const gap = point => Math.hypot(position.x-point.x,position.z-point.z);
  const branch = (phase, label, instruction, route = []) => {
    let distance = gap(route[0] || position);
    for (let i=1;i<route.length;i++) distance += Math.hypot(route[i].x-route[i-1].x,route[i].z-route[i-1].z);
    const remaining = Math.round(distance);
    return { phase, label, instruction, remaining, remainingLabel: `${remaining} m`, arrived: phase === 'inside', route };
  };
  if (inside&&mode==='foot')return branch('inside','Stackhouse family home','Welcome home.');
  if (scene === FAMILY_DRIVEWAY.street) {
    if (mode !== 'vehicle') {
      const door = frontDoor || familyToChester(mark(0,7.4));
      return branch('street-foot','Family front door','Walk through the family front door as it swings open.',[door]);
    }
    const onApproach = Math.abs(position.x-p.mouth.x)<13 && position.z>p.mouth.z;
    // The sedan can't turn tightly at the threshold. Start from the wide
    // side of Main St and curve into the mouth once the westbound lane is clear.
    const guide = [mark(p.mouth.x+18.8,14.8),mark(p.mouth.x+11.8,16.15),p.turn,
      mark(p.mouth.x+4.35,15.51),mark(p.mouth.x+1.53,13.62)];
    const roads = [...guide.filter(point=>point.x<position.x+0.45),p.mouth];
    return branch('street-drive','Family garage entrance',
      onApproach ? 'Let traffic clear, then take the wide turn into the signed Family Garage driveway.'
                 : 'Follow Main Street to the signed Family Garage driveway.',roads);
  }
  if (scene !== FAMILY_DRIVEWAY.home) return null;
  if (mode !== 'vehicle') {
    if (inside) return branch('inside','Stackhouse family home','Welcome home.');
    const walkway = familyGarageFootRoute(position, vehicle);
    return branch('side-door','Garage side door',
      walkway.length > 1 ? 'Walk around the parked car, then through the side door into the kitchen.'
                         : 'Walk through the side door into the kitchen.',walkway);
  }
  const parked = vehicle && Math.abs(vehicle.speed)<0.2 &&
    vehicle.x>=GARAGE_BAY.minX && vehicle.x<=GARAGE_BAY.maxX &&
    vehicle.z>=GARAGE_BAY.minZ && vehicle.z<=GARAGE_BAY.maxZ;
  if (parked) return branch('parked','Family garage','Parked · Get out and take the side door into the kitchen.');
  return branch('park','Family garage bay','Drive slowly into the garage bay and stop on the floor markings.',
    position.z>p.apron.z?[p.apron,p.bay]:[p.bay]);
}


// The side door is west of the bay. A driver landing on the east side must
// go around an end, not follow a straight route through shut vehicle doors.
// Plan with the vehicle's projected footprint and leave capsule clearance.
export function familyGarageFootRoute(position,vehicle) {
  const door=FAMILY_RETURN_POINTS.sideDoor;
  if (!vehicle ||
      vehicle.x<GARAGE_BAY.minX || vehicle.x>GARAGE_BAY.maxX ||
      vehicle.z<GARAGE_BAY.minZ || vehicle.z>GARAGE_BAY.maxZ) return [door];
  const yaw=vehicle.heading || 0;
  const radius=vehicle.radius ?? 0.98;
  const halfLength=(vehicle.halfLength ?? 1.3)+radius;
  const end=Math.abs(Math.cos(yaw))*halfLength+Math.abs(Math.sin(yaw))*radius;
  const side=Math.abs(Math.sin(yaw))*halfLength+Math.abs(Math.cos(yaw))*radius;
  const rear=vehicle.z+end+0.55, front=vehicle.z-end-0.55;
  const aroundZ=rear<=5.0?rear:front>=-1.1?front:5.0;
  const east=Math.min(13.57,vehicle.x+side+0.55);
  const west=Math.max(9.84,vehicle.x-side-0.55);
  if (position.x<=west+0.28) return [door];
  const cross=[mark(east,aroundZ),mark(west,aroundZ)];
  if (Math.abs(position.z-aroundZ)<0.29) cross.shift();
  return [...cross,door];
}
