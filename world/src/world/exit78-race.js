import { EXIT78_CIRCUIT, crossedCircuitGate } from './exit78-circuit.js';

// Fictional closed-course time trial. Ordinary I-77 traffic and saves are untouched.
export const EXIT78_TRIAL = Object.freeze({
  id: 'exit78-closed-trial', scene: 'scene-corridor',
  start: Object.freeze({ x: 25, z: 190, radius: 5 }),
  gates: Object.freeze([172, 150, 116]), laneX: 25, halfWidth: 5,
  maxSeconds: 55, nitrousSeconds: 2.5,
});

export const exit78Route = (id) => id === EXIT78_CIRCUIT.id ? EXIT78_CIRCUIT
  : id === EXIT78_TRIAL.id ? EXIT78_TRIAL : null;

export function armExit78({ route = EXIT78_TRIAL.id, scene, closedCourse, seated, storyActive, x, z } = {}) {
  const event = exit78Route(route);
  if (!event) return null;
  const { start } = event;
  if (scene !== event.scene || closedCourse !== true || seated !== true
      || storyActive !== false || !Number.isFinite(x) || !Number.isFinite(z)
      || Math.hypot(x-start.x,z-start.z)>start.radius) return null;
  return { route, phase: 'armed', gate: 0, seconds: 0,
    remaining: event.nitrousSeconds, previous: { x, z }, boosting: false };
}

export function tickExit78(race, frame = {}) {
  const event = exit78Route(race?.route);
  if (!event || !['armed','running'].includes(race.phase)) return race;
  const { scene, seated, closedCourse, flash, x, z, dt, nitrous, paused } = frame;
  if (scene !== event.scene || seated !== true || closedCourse !== true)
    return { ...race, phase: 'aborted', boosting: false };
  if (paused === true) return race.boosting ? { ...race, boosting: false } : race;
  if (!Number.isFinite(dt) || dt<=0 || dt>0.25 || !Number.isFinite(x) || !Number.isFinite(z)) return race;
  if (Math.hypot(x-race.previous.x,z-race.previous.z)>20)
    return { ...race, phase:'aborted', boosting:false };
  if (race.phase==='armed') {
    const approach=event.start;
    if (Math.hypot(x-approach.x,z-approach.z)>approach.radius)
      return { ...race, phase:'aborted', boosting:false };
    return { ...race, phase:flash===true?'running':'armed', previous:{x,z} };
  }
  const seconds=race.seconds+dt;
  if (seconds>=event.maxSeconds)
    return { ...race, seconds:event.maxSeconds, phase:'timed-out', boosting:false };
  const limit=event.gates[race.gate];
  let gate=race.gate;
  // Swept checkpoint, in the southbound direction and within the event lane.
  if (event === EXIT78_CIRCUIT) {
    if (crossedCircuitGate(race.previous, {x,z}, gate)) gate++;
  } else if (race.previous.z>limit && z<=limit) {
    const f=(race.previous.z-limit)/(race.previous.z-z);
    const throughX=race.previous.x+(x-race.previous.x)*f;
    if (Math.abs(throughX-event.laneX)<=event.halfWidth) gate++;
  }
  if (gate===event.gates.length) return { ...race, gate, seconds, phase:'finished',
    boosting:false, previous:{x,z} };
  const boost=nitrous===true&&race.remaining>0 ? Math.min(dt,race.remaining) : 0;
  return { ...race, gate, seconds, previous:{x,z}, boosting:boost>0,
    remaining:Math.max(0,race.remaining-boost) };
}

export function exit78Receipt(race) {
  const event = exit78Route(race?.route);
  if (!event || race.phase!=='finished'
      || race.gate!==event.gates.length || !(race.seconds>0&&race.seconds<event.maxSeconds)) return null;
  return { event: race.route, milliseconds: Math.round(race.seconds*1000),
    checkpointCount: race.gate, cashAward: 0 };
}
