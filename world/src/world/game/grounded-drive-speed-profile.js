import { CHESTER_BLOCK } from '../life/neighborhood.js';
import { EXIT65_THROUGH_LANES } from './exit65-interchange.js';

const MPH = 0.44704;
const CITY = 50 * MPH;
const HIGHWAY = 88 * MPH;
const STOCK = new Set(['family-sedan', 'cargo-van', 'pickup']);

function mainStreet(v) {
  const a=Math.abs(v.x);
  if (!(a>=33 && a<=75 || a>=125 && a<=149)) return false;
  const direction=Math.sign(Math.sin(v.heading));
  return Math.abs(Math.cos(v.heading))<=.12 && direction!==0 &&
    Math.abs(v.z-(CHESTER_BLOCK.mainZ-direction*2.45))<=.95;
}

function interstateLane(v) {
  // Past Richburg's southbound rejoin and well before the Charlotte exits.
  if (v.z<550 || v.z>770) return 0;
  const forward=Math.cos(v.heading);
  if (Math.abs(forward)<.995) return 0;
  const sign=Math.sign(forward);
  const lanes=EXIT65_THROUGH_LANES[sign===1?0:1];
  return lanes.some(x=>Math.abs(v.x-x)<=.80)?sign:0;
}

function hasLeadRoom(v, direction, boxes, footprint) {
  if (!Array.isArray(boxes) ||
      ![footprint?.radius,footprint?.halfLength].every(n=>Number.isFinite(n)&&n>0)) return false;
  // Own footprint and a conservative reserve, not a substitute for normal
  // simulation collisions or a request to ignore slower traffic.
  const band=footprint.radius+.35;
  const ahead=Math.max(32,v.speed*v.speed/(2*7)+15)+footprint.halfLength;
  const z0=direction>0?v.z-footprint.halfLength:v.z-ahead;
  const z1=direction>0?v.z+ahead:v.z+footprint.halfLength;
  return !boxes.some(b=>![b?.minX,b?.maxX,b?.minZ,b?.maxZ].every(Number.isFinite) ||
    (b.maxX>v.x-band&&b.minX<v.x+band&&b.maxZ>z0&&b.minZ<z1));
}

/** Per-frame player input only; never route AI, traffic law or collision data. */
export function groundedDriveSpeedProfile(spec,{sceneId,vehicle,vehicleId,driveInput,
  keyboardForward,shift,eligible,obstacles,footprint}={}) {
  if (eligible!==true || keyboardForward!==true || !STOCK.has(vehicleId) ||
      ![vehicle?.x,vehicle?.z,vehicle?.heading,vehicle?.speed,driveInput?.throttle,driveInput?.steer,driveInput?.brake].every(Number.isFinite) ||
      driveInput.throttle<=0 || driveInput.brake>0 || vehicle.speed<0 || Math.abs(driveInput.steer)>.055) return spec;
  if (sceneId==='scene-neighborhood' && mainStreet(vehicle) && spec.maxSpeed>CITY) {
    const direction=Math.sign(Math.sin(vehicle.heading));
    const rotated=Array.isArray(obstacles)?obstacles.map(b=>({
      minX:b?.minZ,maxX:b?.maxZ,minZ:b?.minX,maxZ:b?.maxX,
    })):null;
    const clear=hasLeadRoom({...vehicle,x:vehicle.z,z:vehicle.x},direction,rotated,footprint);
    const maxSpeed=Math.max(CITY,Math.min(spec.maxSpeed,vehicle.speed));
    // stepVehicle tapers torque against maxSpeed. Offset that extra taper so
    // a lower ceiling does not accidentally soften the intended response.
    const taper=speedCap=>1-.8*Math.min(1,vehicle.speed/speedCap);
    const response=clear&&vehicle.speed<CITY?Math.min(1.6,1.12*taper(spec.maxSpeed)/taper(maxSpeed)):1;
    return {...spec,acceleration:spec.acceleration*response,maxSpeed};
  }
  if (sceneId!=='scene-corridor' || shift!==true || spec.maxSpeed>=HIGHWAY) return spec;
  const direction=interstateLane(vehicle);
  if (!direction || !hasLeadRoom(vehicle,direction,obstacles,footprint)) return spec;
  return {...spec,maxSpeed:HIGHWAY,acceleration:spec.acceleration*1.12,maxSteer:Math.min(spec.maxSteer,.35)};
}
