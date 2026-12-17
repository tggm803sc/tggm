/**
 * TGG Story Reality — cinematic shots.
 *
 * Authored camera shots for story moments: Moving Day arrival, family dinner,
 * first recording session, mission intro/outro. Each shot has a camera path
 * (position/aim over time), a duration, and optional dialogue. The cinematic
 * player interpolates the camera and the HUD shows subtitles.
 *
 * Pure data: positions are in world space. The renderer applies them to the
 * active camera each frame.
 */
export const SHOT_TYPES = Object.freeze([
  'establishing', 'closeup', 'over-shoulder', 'two-shot', 'wide', 'tracking',
]);

/** One camera shot: position and aim at each second of the shot. */
export function shot({ id, duration, type = 'establishing', positions, dialogue } = {}) {
  const posList = positions || [];
  const dur = Number(duration) || 5;
  const dlg = dialogue || [];
  return {
    id: String(id),
    duration: dur,
    type: String(type),
    positions: posList,
    dialogue: dlg,
    /** Interpolated camera pose at elapsed seconds. */
    poseAt(elapsed) {
      if (!posList || posList.length === 0) return { position: { x: 0, y: 0, z: 0 }, aim: { x: 0, y: 0, z: 0 }, t: 0 };
      const t = Math.max(0, Math.min(1, elapsed / dur));
      const len = posList.length;
      let pos = { x: 0, y: 0, z: 0 };
      let aim = { x: 0, y: 0, z: 0 };
      if (len >= 2) {
        const i = Math.min(Math.floor(t * (len - 1)), len - 2);
        const frac = t * (len - 1) - i;
        const a = posList[i];
        const b = posList[i + 1];
        if (!a || !b) return { position: pos, aim, t };
        pos = {
          x: a.x + (b.x - a.x) * frac,
          y: a.y + (b.y - a.y) * frac,
          z: a.z + (b.z - a.z) * frac,
        };
        aim = {
          x: a.aimX + (b.aimX - a.aimX) * frac,
          y: a.aimY + (b.aimY - a.aimY) * frac,
          z: a.aimZ + (b.aimZ - a.aimZ) * frac,
        };
      } else if (len === 1) {
        pos = { x: posList[0].x, y: posList[0].y, z: posList[0].z };
        aim = { x: posList[0].aimX, y: posList[0].aimY, z: posList[0].aimZ };
      }
      return { position: pos, aim, t };
    },
    /** Dialogue lines due at or before elapsed seconds, not yet shown. */
    dialogueDue(elapsed, shown = new Set()) {
      return dlg.filter((d) => d.at <= elapsed && !shown.has(d.id));
    },
  };
}

/** A cinematic sequence: ordered shots that play one after another. */
export function buildCinematicSequence({ shots = [] } = {}) {
  let shotIndex = 0;
  let shotElapsed = 0;
  let completed = false;
  const shownDialogue = new Set();

  function currentShot() {
    if (completed) return null;
    return shots[Math.min(shotIndex, shots.length - 1)];
  }

  function update(delta) {
    if (completed) return false;
    shotElapsed += delta;
    const shot = currentShot();
    if (!shot) return false;
    if (shotElapsed >= shot.duration) {
      shotIndex += 1;
      shotElapsed = 0;
      if (shotIndex >= shots.length) completed = true;
      return true; // shot changed
    }
    return false;
  }

  function skip() {
    shotIndex = shots.length - 1;
    shotElapsed = shots[shots.length - 1]?.duration || 0;
    completed = true;
  }

  return {
    currentShot,
    update,
    skip,
    get completed() { return completed; },
    get shotIndex() { return shotIndex; },
    get shotElapsed() { return shotElapsed; },
    get shownDialogue() { return shownDialogue; },
  };
}

/** Default Moving Day arrival sequence: establishing shot of the apartment, then the unit door. */
export function buildMovingDaySequence() {
  return buildCinematicSequence({
    shots: [
      shot({
        id: 'arrival-establishing',
        duration: 6,
        type: 'establishing',
        positions: [
          { x: 0, y: 12, z: -40, aimX: 0, aimY: 2, aimZ: 0 },
          { x: -10, y: 8, z: -20, aimX: 0, aimY: 2, aimZ: 0 },
        ],
        dialogue: [{ id: 'arrival-1', at: 1, speaker: 'narrator', text: '721 East Apartments. Your new home.' }],
      }),
      shot({
        id: 'unit-door',
        duration: 5,
        type: 'closeup',
        positions: [
          { x: 14, y: 2, z: 2, aimX: 16, aimY: 1.5, aimZ: 2 },
        ],
        dialogue: [{ id: 'arrival-2', at: 1, speaker: 'narrator', text: 'Unit 2B. The boxes are already inside.' }],
      }),
    ],
  });
}
