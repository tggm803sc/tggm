/**
 * Deterministic dice for Mystic Realms.
 *
 * Everything in an adventure is replayed from one seed: two players who share a
 * seed share the run, a saved seed restores the exact next roll, and the QC pass
 * can prove a realm is winnable without touching a browser. No Math.random()
 * anywhere in the adventure stack.
 */

/** FNV-1a over text, so a run can be named by a phrase instead of a number. */
export function seedFrom(text) {
  const value = String(text ?? '');
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** xorshift32: tiny, fast and identical in every JS engine. */
export function nextSeed(seed) {
  let x = seed >>> 0;
  if (x === 0) x = 0x9e3779b9;
  x ^= x << 13;
  x >>>= 0;
  x ^= x >>> 17;
  x ^= x << 5;
  x >>>= 0;
  return x;
}

/** One six-sided die plus the seed that follows it. */
export function rollDie(seed) {
  const next = nextSeed(seed);
  return { seed: next, value: (next % 6) + 1 };
}

/**
 * Roll a handful of dice. Doubles are an "echo": the realm answers the roll with
 * a bonus step, which is the board's only luck amplifier and is fully replayable.
 */
export function rollDice(seed, count = 2) {
  let cursor = seed >>> 0;
  const dice = [];
  for (let i = 0; i < count; i += 1) {
    const rolled = rollDie(cursor);
    cursor = rolled.seed;
    dice.push(rolled.value);
  }
  const total = dice.reduce((sum, value) => sum + value, 0);
  const echo = dice.length > 1 && dice.every((value) => value === dice[0]);
  return { seed: cursor, dice, total, echo, bonus: echo ? 2 : 0 };
}

/** A deterministic 0..1 stream for map and creature generation. */
export function stream(seed) {
  let cursor = seed >>> 0;
  return {
    next() {
      cursor = nextSeed(cursor);
      return cursor / 4294967296;
    },
    int(max) {
      cursor = nextSeed(cursor);
      return cursor % Math.max(1, Math.floor(max));
    },
    get seed() {
      return cursor;
    },
  };
}
