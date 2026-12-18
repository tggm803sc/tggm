// Deterministic, storm-gated lightning pulses. No timers or random state.
const clamp01 = (value) => Math.min(1, Math.max(0, value));
const smoothstep = (start, end, value) => {
  const t = clamp01((value - start) / (end - start));
  return t * t * (3 - 2 * t);
};
const pulse = (time, center, width) => Math.exp(-(((time - center) / width) ** 2));

function hash01(value) {
  let x = Math.imul(value ^ 0x9e3779b9, 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967295;
}

export function sampleLightningFlash(elapsedSeconds, rainIntensity) {
  const elapsed = Number.isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) : 0;
  const rain = clamp01(Number.isFinite(rainIntensity) ? rainIntensity : 0);
  const stormGate = smoothstep(0.72, 0.94, rain);
  if (stormGate <= 0) return 0;

  const cycleSeconds = 38;
  const cycle = Math.floor(elapsed / cycleSeconds);
  const phase = elapsed - cycle * cycleSeconds;
  const start = 5 + hash01(cycle) * 24;
  const local = phase - start;
  if (local < -0.04 || local > 0.42) return 0;

  // A sharp primary bolt followed by a weaker reflected flicker.
  const primary = pulse(local, 0.045, 0.045);
  const secondary = pulse(local, 0.205, 0.062) * 0.52;
  return clamp01(Math.max(primary, secondary) * stormGate);
}
