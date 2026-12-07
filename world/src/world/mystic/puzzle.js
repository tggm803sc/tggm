/**
 * Puzzle Intelligence: the cooperative Echo Lock.
 *
 * Four rings, four positions. The player turns rings; the companion reads the
 * lock and, after enough wrong answers, can settle one ring on its own. That is
 * the whole offline co-op contract: the puzzle is solvable alone, but it is
 * faster and friendlier with a partner, and neither path is random.
 */
import { stream } from './dice.js';

export const DIALS = 4;
export const POSITIONS = 4;

export function createPuzzle(seed, { rings = DIALS, positions = POSITIONS } = {}) {
  const rng = stream(seed >>> 0);
  const target = Array.from({ length: rings }, () => rng.int(positions));
  const dials = Array.from({ length: rings }, () => rng.int(positions));
  let aligned = dials.filter((value, index) => value === target[index]).length;
  // Never open already-solved: an adventure must have something to do.
  if (aligned === rings) dials[0] = (dials[0] + 1) % positions;
  return {
    rings,
    positions,
    dials,
    target,
    attempts: 0,
    hints: 0,
    assisted: 0,
    solved: false,
    feedback: 'The rings are cold.',
  };
}

function alignment(puzzle) {
  return puzzle.dials.filter((value, index) => value === puzzle.target[index]).length;
}

/** The companion's read: one ring that is definitely wrong, chosen deterministically. */
export function hint(puzzle) {
  const wrong = puzzle.dials
    .map((value, index) => ({ value, index }))
    .filter(({ value, index }) => value !== puzzle.target[index]);
  if (!wrong.length) return { index: null, text: 'Every ring already sits true. Turn the last one.' };
  const pick = wrong[puzzle.hints % wrong.length];
  return {
    index: pick.index,
    text: `Ring ${pick.index + 1} is not where it thinks it is.`,
  };
}

export function turnDial(puzzle, index, delta = 1) {
  if (puzzle.solved || index < 0 || index >= puzzle.rings) return puzzle;
  const dials = [...puzzle.dials];
  dials[index] = ((dials[index] + delta) % puzzle.positions + puzzle.positions) % puzzle.positions;
  return { ...puzzle, dials, solved: alignment({ ...puzzle, dials }) === puzzle.rings };
}

export function readHint(puzzle) {
  const result = hint(puzzle);
  return { puzzle: { ...puzzle, hints: puzzle.hints + 1, feedback: result.text }, hint: result };
}

/**
 * A failed attempt is a turn spent: the threat rises and the rings settle one
 * step closer to true. Three attempts is the promise — offline solo play should
 * never dead-end because nobody else is holding the other side of the lock.
 */
export function attemptPuzzle(puzzle, { maxAttempts = 3 } = {}) {
  const aligned = alignment(puzzle);
  const solved = aligned === puzzle.rings;
  if (solved) {
    return { puzzle: { ...puzzle, solved: true, feedback: 'The lock opens. Four rings of light.' }, solved: true, aligned };
  }
  const attempts = puzzle.attempts + 1;
  let next = {
    ...puzzle,
    attempts,
    aligned,
    feedback: `${aligned} of ${puzzle.rings} rings true.`,
  };
  if (attempts >= maxAttempts) {
    // Companion assist: settle one ring that is wrong, without telling the
    // player which one was handed to them.
    const wrong = next.dials
      .map((value, index) => ({ value, index }))
      .filter(({ value, index }) => value !== next.target[index]);
    if (wrong.length) {
      const pick = wrong[next.assisted % wrong.length];
      const dials = [...next.dials];
      dials[pick.index] = next.target[pick.index];
      next = {
        ...next,
        dials,
        assisted: next.assisted + 1,
        attempts: 0,
        feedback: `${next.feedback} Your companion steadies a ring.`,
      };
      next.solved = alignment(next) === next.rings;
      next.aligned = alignment(next);
    }
  }
  return { puzzle: next, solved: next.solved, aligned: next.aligned };
}

export function puzzleSummary(puzzle) {
  return {
    rings: puzzle.rings,
    dials: [...puzzle.dials],
    attempts: puzzle.attempts,
    hints: puzzle.hints,
    assisted: puzzle.assisted,
    solved: puzzle.solved,
  };
}
