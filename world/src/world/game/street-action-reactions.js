/**
 * Scene-local presentation events only. No save, scoring, media capture, or
 * changes to vehicle handling. A continuous effect owns one bounded pulse.
 */
const SUPPORTED = new Set(['drift', 'dunk', 'spar', 'performance']);
const COOLDOWN = Object.freeze({ drift: 3.5, dunk: 1.2, spar: 1.4, performance: 2.8 });
const finite = (p) => Number.isFinite(p?.x) && Number.isFinite(p?.z);
const moving = p => finite(p) && Number.isFinite(p.heading) && Number.isFinite(p.speed);
const limit = (value, max) => Math.max(0, Math.min(max, Number.isFinite(value) ? value : 0));

export function createStreetActionReactions(onPulse) {
  let clock = 0, arc = null, scope = null;
  const until = new Map();
  function enter(sceneId) {
    if (scope === sceneId) return false;
    scope = sceneId;
    arc = null;
    until.clear();
    return true;
  }
  function pulse(kind, point, strength = 1) {
    if (!scope || !SUPPORTED.has(kind) || !finite(point) || (until.get(kind) ?? -Infinity) > clock) return false;
    const power = limit(strength, 1);
    if (power <= 0 || onPulse?.({kind, x:point.x, z:point.z, strength:power}) !== true) return false;
    until.set(kind, clock + COOLDOWN[kind]);
    return true;
  }
  function tick(delta) { clock += limit(delta, .2); }
  function observeDriving({ before, after, delta, braking, steering, impact = 0 } = {}) {
    // A reset, collision, spawn, expired sample, or walking is never an
    // audience reaction. Only a completed sustained in-game turn can pulse.
    if (!scope || !moving(before) || !moving(after) || delta <= 0 || delta > .20 || !Number.isFinite(delta) ||
      !Number.isFinite(impact) || impact > .10 || after.speed < 6) {
      arc = null; return false;
    }
    const distance = Math.hypot(after.x - before.x, after.z - before.z);
    if (distance < .02 || distance > Math.max(3, Math.abs(before.speed) * .25)) {
      arc = null; return false;
    }
    if (braking && Number.isFinite(steering) && Math.abs(steering) > .35) {
      const sign = Math.sign(steering);
      const turn = after.heading - before.heading;
      if (arc?.sign !== sign) arc = {sign, seconds:0, turn:0, distance:0};
      arc.seconds += delta;
      arc.turn += Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn)));
      arc.distance += distance;
      return false;
    }
    const completed = arc;
    arc = null;
    return !!completed && completed.seconds >= .24 && completed.turn >= .16 &&
      completed.distance >= 2.4 && pulse('drift',after,.84);
  }
  return { enter, pulse, tick, observeDriving };
}
