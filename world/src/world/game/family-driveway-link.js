/**
 * The east garage apron meets Main Street, which shares the same metre
 * coordinates as the family property. Transfer only as a driver actually
 * crosses the marked driveway mouth; never snap a car to a prefab spawn.
 */
import { GARAGE_DRIVE } from './home-garage.js';

export const FAMILY_DRIVEWAY = Object.freeze({
  x: GARAGE_DRIVE.entry.x, z: 11.85, width: GARAGE_DRIVE.gate.maxX-GARAGE_DRIVE.gate.minX, centreClearance: 0.82,
  home: 'scene-family-home', street: 'scene-neighborhood',
});

export function crossFamilyDriveway(scene, from, to) {
  const {x,z,centreClearance,home,street} = FAMILY_DRIVEWAY;
  if (scene !== home && scene !== street) return null;
  if (![from?.x,from?.z,to?.x,to?.z,to?.heading,to?.speed].every(Number.isFinite)) return null;
  const dz = to.z-from.z;
  const dx = to.x-from.x;
  const outward = scene === home;
  if (outward ? !(from.z <= z && to.z > z) : !(from.z >= z && to.z < z)) return null;
  // Turning along Main Street or clipping the mouth at a steep angle does not
  // enter the property. Reversing through the opening is supported.
  if (Math.abs(dx) > Math.abs(dz)*1.08 || Math.abs(to.speed)<0.12) return null;
  const at = from.x + dx*((z-from.z)/dz);
  if (Math.abs(at-x)>centreClearance || Math.abs(to.x-x)>centreClearance) return null;
  return { scene:outward ? street : home, vehicle:{x:to.x,z:to.z,heading:to.heading,speed:to.speed} };
}

/** A chase boom sweeps through the garage roof; use the vehicle-mounted lens
 * near the bay without taking away the player's explicit camera picks. */
export function familyGarageCamera(scene, selected, vehicle, prior = null) {
  if (scene !== FAMILY_DRIVEWAY.home || !vehicle || vehicle.x < 9.45 ||
      vehicle.x > 14.55 || vehicle.z < -1.2 || vehicle.z > (prior ? 8.75 : 8.2) ||
      ['hood','rear','cockpit'].includes(selected)) return null;
  return vehicle.speed < -0.22 || (prior === 'rear' && vehicle.speed < 0.22) ? 'rear' : 'hood';
}
