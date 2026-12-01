// Small deterministic PRNG for repeatable procedural world generation.
// Each caller owns its generator, so creating a second scene cannot perturb the first.
export function createSeededRandom(seed = 1) {
  let state = Number(seed) >>> 0;
  return function random() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
