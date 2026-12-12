/**
 * Presentation-only bed exit for the articulated Studio 2026 fallback.
 * The rig is made of pivot groups (not skinned bones). Anchor the pelvis,
 * not the feet-origin, so hips and knees can actually bend as the torso rises.
 * Metres and radians; +z points toward the foot of the family-home bed.
 * This does not change collision, objective or save state.
 */
export const FAMILY_BED_EXIT = Object.freeze({
  mattressTop: 0.79, footEdge: -4.35, clearZ: -3.94,
  seatEnd: 0.46, riseStart: 0.62, upright: 0.82,
});
const clamp01 = n => Math.max(0, Math.min(1, n));
const smooth = n => { const t = clamp01(n); return t*t*(3-2*t); };
const mix = (a,b,t) => a+(b-a)*t;
const phase = (t,a,b) => smooth((t-a)/(b-a));

/** Read actual dimensions from the existing procedural joint hierarchy. */
export function proceduralBedRig(mesh) {
  const rig = mesh?.userData?.rig;
  const hips = rig?.legs;
  const knees = rig?.knees;
  if (hips?.length !== 2 || knees?.length !== 2) return null;
  // buildLeg attaches the ankle directly to the knee. Find the group at the
  // lower-leg endpoint, rather than relying on the default avatar's height.
  const ankle = knees[0].children.find(child => child.isGroup && child.position.y < 0);
  const length = hips[0].position.y;
  const thigh = -knees[0].position.y;
  const shin = ankle ? -ankle.position.y : NaN;
  if (![length,thigh,shin].every(n => Number.isFinite(n) && n > 0) ||
      length < thigh+shin || thigh < 0.15 || shin < 0.15) return null;
  return { hips, knees, length, thigh, shin };
}

/**
 * Deterministic pose from a measured lying root and rig lengths. In the first
 * phase the thigh stays horizontal while the torso hinges up; the shin only
 * folds once the knee has cleared the mattress edge. Sit, move to the clear
 * edge, straighten, then take the final step. Reduced motion ends immediately.
 * The root y can be below zero while seated: it is not the feet position once
 * the knees fold. The analytically computed sole height is the floor guard.
 */
export function proceduralBedExitPose(progress, rig, start, reduced = false) {
  const t = reduced ? 1 : clamp01(Number(progress) || 0);
  const { length, thigh, shin } = rig;
  const { mattressTop, footEdge, clearZ, seatEnd, riseStart, upright } = FAMILY_BED_EXIT;
  const seatZ = footEdge - Math.min(0.28, thigh * 0.58);
  const seatY = Math.max(mattressTop + 0.10, start.y);
  const hinge = phase(t,0,seatEnd);
  const pitch = mix(-Math.PI/2,0,hinge);
  const slide = phase(t,0,0.35);
  const move = phase(t,seatEnd,riseStart);
  const rise = phase(t,riseStart,upright);
  const walk = phase(t,upright,1);
  const hipZ = mix(mix(mix(start.z-length,seatZ,slide),clearZ,move),-3,walk);
  let hipY = mix(mix(start.y,seatY,hinge),length,rise);
  const thighPitch = mix(-Math.PI/2,0,rise);
  // Delay the fold until the knee clears the edge with a small margin.
  // This is evaluated from the geometry, not a guessed timing alone.
  const kneeClear = hipZ + thigh > footEdge + 0.06;
  const fold = kneeClear ? phase(t,0.35,seatEnd) : 0;
  const shinPitch = mix(-Math.PI/2,0,Math.max(fold,rise));
  const soleOffset = length-thigh-shin;
  const floorNeed = thigh*Math.cos(thighPitch)+shin*Math.cos(shinPitch)+soleOffset;
  if (t >= seatEnd) hipY = Math.max(hipY,floorNeed);
  return {
    t, x: mix(start.x,-5.6,walk), y: hipY-length*Math.cos(pitch),
    z: hipZ-length*Math.sin(pitch), heading: walk*Math.PI/2, pitch,
    hip: thighPitch-pitch, knee: shinPitch-thighPitch,
    hipZ, hipY, soleY: hipY-floorNeed,
  };
}
