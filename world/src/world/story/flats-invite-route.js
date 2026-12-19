// Chapter 2's Flats crews use the existing Meridian street-course version
// here. The Act IV Route 9 Gate workshop/straight is a different mission.
export const FLATS_INVITE_ID = 'm2-04-flats-invite';
export const FLATS_TERMS_STEP = 'meet-crew';
const TERMS = new Set(['run-clean', 'run-for-the-card']);

export function isFlatsTerms(run) {
  return run?.missionId === FLATS_INVITE_ID
    && run.steps?.[run.stepIndex]?.objectiveId === FLATS_TERMS_STEP;
}

export function flatsTermsAccepted(choiceId) {
  return TERMS.has(choiceId);
}

/** A pin and its actual reach target are derived from the same live scene. */
export function flatsInvitePoint(step, scene, vehicle, driving) {
  if (!['reach-flats', FLATS_TERMS_STEP, 'run-route'].includes(step)) return null;
  if (!driving || step === 'reach-flats') {
    return Number.isFinite(vehicle?.x) && Number.isFinite(vehicle?.z)
      ? { x: vehicle.x, z: vehicle.z, radius: 4.6, label: 'Get in the driver’s seat' }
      : null;
  }
  const key = step === FLATS_TERMS_STEP ? 'venue' : step === 'run-route' ? 'booth' : null;
  const point = key && scene?.triggers?.[key];
  if (!point) return null;
  return { ...point, label: key === 'venue' ? 'Nia · crew check-in' : 'Flats Invite · finish marker' };
}
