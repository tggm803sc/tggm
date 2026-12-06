// Small deterministic turn-signal oscillator shared by the vehicle renderer and tests.
export function sampleTurnSignal(elapsedSeconds, active, frequencyHz = 1.25) {
  if (!active || !Number.isFinite(elapsedSeconds) || elapsedSeconds < 0) return false;
  const frequency = Number.isFinite(frequencyHz) ? Math.max(0.25, Math.min(3, frequencyHz)) : 1.25;
  const phase = (elapsedSeconds * frequency) % 1;
  return phase < 0.52;
}
