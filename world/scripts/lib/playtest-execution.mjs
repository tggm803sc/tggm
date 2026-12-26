// CPU-only browser QA policy. Time budgets do not replace gameplay assertions.
export const SWIFTSHADER_ARGS = Object.freeze([
  '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl',
  '--enable-unsafe-swiftshader', '--disable-dev-shm-usage',
]);

export function readinessBudgets(timeout) {
  if (!Number.isInteger(timeout) || timeout < 1000 || timeout > 180000) {
    throw new RangeError('Expected a timeout of 1000–180000 ms.');
  }
  return { frames: Math.min(timeout, 60000), movement: Math.min(timeout, 45000), evidence: Math.min(timeout, 60000) };
}

// A CPU-rendered full-resolution screenshot may exceed the old 20 s cap.
// Keep mandatory evidence and propagate capture errors to the check's gate.
export function capturePlaytestEvidence(page, path, timeout) {
  return page.screenshot({path, animations:'disabled', timeout:readinessBudgets(timeout).evidence});
}

// Only selected checks must complete; intentionally excluded smoke/profile
// rows remain untested. An aborted extended run must never exit successfully.
export function matrixExitCode({ rows, profiles, all, setupError }) {
  if (setupError) return 2;
  const selected = rows.filter(row => profiles.includes(row.profile) &&
    (all || row.tier === 'smoke'));
  return selected.length && selected.every(row => row.status === 'passed')
    && !rows.some(row => row.status === 'failed') ? 0 : 1;
}
