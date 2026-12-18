// Fictional closed-course time trial. Ordinary I-77 traffic and saves are untouched.
export const EXIT78_TRIAL = Object.freeze({
  id: 'exit78-closed-trial', scene: 'scene-corridor',
  start: Object.freeze({ x: 25, z: 190, radius: 5 }),
  gates: Object.freeze([172, 150, 116]), laneX: 25, halfWidth: 5,
  maxSeconds: 55, nitrousSeconds: 2.5,
});

export function armExit78({ scene, closedCourse, seated, storyActive, x, z } = {}) {
  const start = EXIT78_TRIAL.start;
  if (scene !== EXIT78_TRIAL.scene || closedCourse !== true || seated !== true
      || storyActive !== false || !Number.isFinite(x) || !Number.isFinite(z)
      || Math.hypot(x-start.x,z-start.z)>start.radius) return null;
  return { route: EXIT78_TRIAL.id, phase: 'armed', gate: 0, seconds: 0,
    remaining: EXIT78_TRIAL.nitrousSeconds, previous: { x, z }, boosting: false };
}

export function tickExit78(race, frame = {}) {
  if (!race || race.route !== EXIT78_TRIAL.id || !['armed','running'].includes(race.phase)) return race;
  const { scene, seated, closedCourse, flash, x, z, dt, nitrous, paused } = frame;
  if (scene !== EXIT78_TRIAL.scene || seated !== true || closedCourse !== true)
    return { ...race, phase: 'aborted', boosting: false };
  if (paused === true) return race.boosting ? { ...race, boosting: false } : race;
  if (!Number.isFinite(dt) || dt<=0 || dt>0.25 || !Number.isFinite(x) || !Number.isFinite(z)) return race;
  if (Math.hypot(x-race.previous.x,z-race.previous.z)>20)
    return { ...race, phase:'aborted', boosting:false };
  if (race.phase==='armed') {
    const approach=EXIT78_TRIAL.start;
    if (Math.hypot(x-approach.x,z-approach.z)>approach.radius)
      return { ...race, phase:'aborted', boosting:false };
    return { ...race, phase:flash===true?'running':'armed', previous:{x,z} };
  }
  const seconds=race.seconds+dt;
  if (seconds>=EXIT78_TRIAL.maxSeconds)
    return { ...race, seconds:EXIT78_TRIAL.maxSeconds, phase:'timed-out', boosting:false };
  const limit=EXIT78_TRIAL.gates[race.gate];
  let gate=race.gate;
  // Swept checkpoint, in the southbound direction and within the event lane.
  if (race.previous.z>limit && z<=limit) {
    const f=(race.previous.z-limit)/(race.previous.z-z);
    const throughX=race.previous.x+(x-race.previous.x)*f;
    if (Math.abs(throughX-EXIT78_TRIAL.laneX)<=EXIT78_TRIAL.halfWidth) gate++;
  }
  if (gate===EXIT78_TRIAL.gates.length) return { ...race, gate, seconds, phase:'finished',
    boosting:false, previous:{x,z} };
  const boost=nitrous===true&&race.remaining>0 ? Math.min(dt,race.remaining) : 0;
  return { ...race, gate, seconds, previous:{x,z}, boosting:boost>0,
    remaining:Math.max(0,race.remaining-boost) };
}

export function exit78Receipt(race) {
  if (race?.route!==EXIT78_TRIAL.id || race.phase!=='finished'
      || race.gate!==EXIT78_TRIAL.gates.length || !(race.seconds>0&&race.seconds<EXIT78_TRIAL.maxSeconds)) return null;
  return { event: race.route, milliseconds: Math.round(race.seconds*1000),
    checkpointCount: race.gate, cashAward: 0 };
}
