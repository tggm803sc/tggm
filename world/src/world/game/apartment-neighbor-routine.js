// The existing Tasha actor uses the wide, step-free west courtyard walk.
const X = -10.5;
const COURTYARD_Z = 9.35;
const WEST_WALK_Z = 6.4;
const TRAVEL_HOURS = 0.125;
const CLOCK_SECONDS_PER_HOUR = 24;

export function tashaCourtyardRoutine(cityHour) {
  const hour = Number.isFinite(cityHour) ? ((cityHour % 24) + 24) % 24 : 0;
  const morning = 7;
  const evening = 17;
  if (hour < morning || hour >= evening + TRAVEL_HOURS) {
    return { x: X, z: COURTYARD_Z, heading: 1.1, speed: 0 };
  }
  if (hour >= morning + TRAVEL_HOURS && hour < evening) {
    return { x: X, z: WEST_WALK_Z, heading: 1.1, speed: 0 };
  }
  const returning = hour >= evening;
  const from = returning ? WEST_WALK_Z : COURTYARD_Z;
  const to = returning ? COURTYARD_Z : WEST_WALK_Z;
  const fraction = (hour - (returning ? evening : morning)) / TRAVEL_HOURS;
  return {
    x: X,
    z: from + (to - from) * fraction,
    heading: returning ? 0 : Math.PI,
    speed: Math.abs(to - from) / (TRAVEL_HOURS * CLOCK_SECONDS_PER_HOUR),
  };
}
