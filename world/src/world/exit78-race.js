// Fictional closed-course time trial. Ordinary I-77 traffic and saves are untouched.
export const EXIT78_TRIAL = Object.freeze({
  id: 'exit78-closed-trial', scene: 'scene-corridor',
  start: Object.freeze({ x: 25, z: 190, radius: 5 }),
  gates: Object.freeze([172, 150, 116]), laneX: 25, halfWidth: 5,
  maxSeconds: 55, nitrousSeconds: 2.5,
});

export function armExit78({ scene, closedCourse, seated, storyActive, x, z } = {}, course = EXIT78_TRIAL) {
  const start = course.start;
  if (scene !== course.scene || closedCourse !== true || seated !== true
      || storyActive !== false || !Number.isFinite(x) || !Number.isFinite(z)
      || Math.hypot(x-start.x,z-start.z)>start.radius) return null;
  return { route: course.id, phase: 'armed', gate: 0, seconds: 0,
    remaining: course.nitrousSeconds, previous: { x, z }, boosting: false };
}

export function tickExit78(race, frame = {}, course = EXIT78_TRIAL) {
  if (!race || race.route !== course.id || !['armed','running'].includes(race.phase)) return race;
  const { scene, seated, closedCourse, flash, x, z, dt, nitrous, paused } = frame;
  if (scene !== course.scene || seated !== true || closedCourse !== true)
    return { ...race, phase: 'aborted', boosting: false };
  if (paused === true) return race.boosting ? { ...race, boosting: false } : race;
  if (!Number.isFinite(dt) || dt<=0 || dt>0.25 || !Number.isFinite(x) || !Number.isFinite(z)) return race;
  if (Math.hypot(x-race.previous.x,z-race.previous.z)>20)
    return { ...race, phase:'aborted', boosting:false };
  if (race.phase==='armed') {
    const approach=course.start;
    if (Math.hypot(x-approach.x,z-approach.z)>approach.radius)
      return { ...race, phase:'aborted', boosting:false };
    return { ...race, phase:flash===true?'running':'armed', previous:{x,z} };
  }
  const seconds=race.seconds+dt;
  if (seconds>=course.maxSeconds)
    return { ...race, seconds:course.maxSeconds, phase:'timed-out', boosting:false };
  const limit=course.gates[race.gate];
  let gate=race.gate;
  // Swept checkpoint follows the declared course direction, not traffic.
  const north = course.heading === 0;
  if (north ? race.previous.z<limit && z>=limit : race.previous.z>limit && z<=limit) {
    const f=(race.previous.z-limit)/(race.previous.z-z);
    const throughX=race.previous.x+(x-race.previous.x)*f;
    if (Math.abs(throughX-course.laneX)<=course.halfWidth) gate++;
  }
  if (gate===course.gates.length) return { ...race, gate, seconds, phase:'finished',
    boosting:false, previous:{x,z} };
  const boost=nitrous===true&&race.remaining>0 ? Math.min(dt,race.remaining) : 0;
  return { ...race, gate, seconds, previous:{x,z}, boosting:boost>0,
    remaining:Math.max(0,race.remaining-boost) };
}

export function exit78Receipt(race, course = EXIT78_TRIAL) {
  if (race?.route!==course.id || race.phase!=='finished'
      || race.gate!==course.gates.length || !(race.seconds>0&&race.seconds<course.maxSeconds)) return null;
  return { event: race.route, milliseconds: Math.round(race.seconds*1000),
    checkpointCount: race.gate, cashAward: 0 };
}
