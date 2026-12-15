export const EXPECTED = Object.freeze({
  commit: 'd38862da98ea79ccdaed9345aa053ce4d988abdb',
  run: '49600509215',
  files: Object.freeze({
    'world.html': '05196636da08493a7af39410fd02ebf4f5b90909468cb06a82a97358431f9a03',
    'assets/world-3oojsjvk.js': '2e5687b0b17621a9ca2e484235f2d7912819622fcffd695b8b5c62e917882bdd'
  })
});
export function snapshot(game) {
  const s = game?.save, w = s?.world;
  if (!s?.profile || !Number.isFinite(s.profile.cash) || !Number.isSafeInteger(w?.day)) return null;
  return { career: s.profile.id, cash: s.profile.cash, day: w.day,
    meal: w.life?.family?.mealDay ?? null, objective: w.entry?.movingDay?.done?.includes('breakfast') === true,
    scene: game.session?.debugPose?.().scene ?? null };
}
export function validMeal(before, after) {
  return Boolean(before?.career && after?.career === before.career && after.day === before.day &&
    before.meal !== before.day && !before.objective && after.meal === after.day && after.objective &&
    after.cash === before.cash && before.scene === 'scene-family-home' && after.scene === 'scene-family-home');
}
export function validContinue(after, resumed) {
  return Boolean(after?.career && resumed?.career === after.career && resumed.day === after.day &&
    resumed.meal === after.meal && resumed.objective && resumed.cash === after.cash);
}
export function receipt({before, after, resumed, touch, reloaded, hashes}) {
  if (!validMeal(before, after) || !validContinue(after, resumed) || !touch || !reloaded ||
      !Object.entries(EXPECTED.files).every(([name, hash]) => hashes?.[name] === hash)) return null;
  return { version: 1, verification: 'browser-touch-evidence-not-hardware-attestation',
    build: EXPECTED.commit, artifactRun: EXPECTED.run, verifiedFiles: hashes,
    checks: { sessionReloaded: true, touchObserved: true, breakfastRecorded: true, cashUnchanged: true },
    recordedAt: new Date().toISOString() };
}
