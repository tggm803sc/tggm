/**
 * TGG World — cutting a take in Studio 808.
 *
 * The room already had a console and a booked rate; what it did not have was a
 * take. This module is the scoring half of the recording sequence: three beats
 * to start from, one timed pass of twelve hits, and a mix decision that trades
 * consistency for weight on the record.
 *
 * Everything here is pure so the UI, the tests and the payout agree on what a
 * take is worth. The take that comes out is a small record (grade, accuracy,
 * beat, mix, hit counts) that the booking record and the label read — no new
 * currency, no second session list.
 */

/** How many hits one pass of the lane asks for. */
export const TAKE_HITS = 12;

/**
 * The three directions the room offers before a note is played. A tighter
 * tempo pays better and gives less room; a slow one forgives a late hand.
 */
export const RECORDING_BEATS = [
  {
    id: 'half-time',
    label: 'Half-time · 84',
    bpm: 84,
    windowMs: 155,
    line: 'Half-time. The kick gets room to breathe and the hand gets room to be late.',
  },
  {
    id: 'boom-bap',
    label: 'Boom bap · 92',
    bpm: 92,
    windowMs: 120,
    line: 'Boom bap. Snare on the back, voice on the front, no hiding.',
  },
  {
    id: 'room-tempo',
    label: 'Room tempo · 104',
    bpm: 104,
    windowMs: 95,
    line: 'Room tempo. Fast enough that the booth has to keep up with you.',
  },
];

/** The finishing decision. Each one moves the take in a different direction. */
export const RECORDING_MIXES = [
  {
    id: 'dry',
    label: 'Keep it dry',
    consistency: 0.06,
    pay: 0.92,
    line: 'Nothing added. What you played is what the room heard, and it holds up.',
  },
  {
    id: 'low-end',
    label: 'Push the low end',
    consistency: -0.08,
    pay: 1.22,
    line: 'The kick moves furniture. The small mistakes move with it.',
  },
  {
    id: 'ride',
    label: 'Ride the fader',
    consistency: 0.02,
    pay: 1.02,
    line: 'A little air on the vocal. It sounds like a record, and it is still yours.',
  },
];

export function recordingBeat(id) {
  return RECORDING_BEATS.find((beat) => beat.id === id) || RECORDING_BEATS[1];
}

export function recordingMix(id) {
  return RECORDING_MIXES.find((mix) => mix.id === id) || RECORDING_MIXES[2];
}

/** Distance from the grid, in milliseconds, judged against the beat's window. */
export function judgeHit(deltaMs, windowMs) {
  const distance = Math.abs(Number(deltaMs) || 0);
  if (distance <= windowMs * 0.35) return { grade: 'perfect', points: 100, label: 'Locked' };
  if (distance <= windowMs) return { grade: 'good', points: 70, label: 'In the pocket' };
  if (distance <= windowMs * 1.8) return { grade: 'late', points: 30, label: deltaMs > 0 ? 'Late' : 'Early' };
  return { grade: 'miss', points: 0, label: 'Missed' };
}

const GRADE_PAY = { S: 1.15, A: 1, B: 0.8, C: 0.6, D: 0.4 };
const GRADE_LABEL = { S: 'Mastered', A: 'Clean take', B: 'Solid take', C: 'Rough take', D: 'Salvage' };

function gradeFor(accuracy) {
  if (accuracy >= 0.9) return 'S';
  if (accuracy >= 0.78) return 'A';
  if (accuracy >= 0.6) return 'B';
  if (accuracy >= 0.4) return 'C';
  return 'D';
}

/**
 * Score one pass.
 *
 * `hits` is the judged lane in order: `{ delta }` for a press and `null` for a
 * marker that went by. Missing hits count, so leaving the lane early is not a
 * shortcut. The mix moves consistency; the grade moves the money.
 */
export function scoreTake({ beatId = 'boom-bap', mixId = 'ride', hits = [] } = {}) {
  const beat = recordingBeat(beatId);
  const mix = recordingMix(mixId);
  const lane = Array.from({ length: TAKE_HITS }, (_, index) => hits[index] ?? null);
  const judged = lane.map((hit) => (hit ? judgeHit(hit.delta, beat.windowMs) : { grade: 'miss', points: 0, label: 'Missed' }));

  const perfect = judged.filter((hit) => hit.grade === 'perfect').length;
  const good = judged.filter((hit) => hit.grade === 'good').length;
  const late = judged.filter((hit) => hit.grade === 'late').length;
  const miss = judged.filter((hit) => hit.grade === 'miss').length;

  let streak = 0;
  let bestStreak = 0;
  judged.forEach((hit) => {
    streak = hit.grade === 'miss' ? 0 : streak + 1;
    bestStreak = Math.max(bestStreak, streak);
  });

  const raw = judged.reduce((sum, hit) => sum + hit.points, 0) / (TAKE_HITS * 100);
  const streakBonus = Math.min(0.06, bestStreak * 0.008);
  const accuracy = Math.max(0, Math.min(1, raw + mix.consistency + streakBonus));
  const grade = gradeFor(accuracy);
  const payMultiplier = Math.max(0.3, Math.min(1.35, GRADE_PAY[grade] * mix.pay));
  const quality = grade === 'S' || grade === 'A' ? 3 : grade === 'B' ? 2 : 1;

  const lines = [];
  if (perfect >= 6) lines.push('The hand was on the grid for most of the pass.');
  if (miss === 0) lines.push(`Twelve for twelve. Nobody had to punch in.`);
  else if (miss <= 3) lines.push(`${miss} marker${miss === 1 ? '' : 's'} went by. The take survives it.`);
  else lines.push(`Too many markers went by. Maya can hear the gaps.`);
  if (bestStreak >= 6) lines.push(`Longest run: ${bestStreak} in a row.`);
  lines.push(mix.line);

  return {
    beatId: beat.id,
    beatLabel: beat.label,
    bpm: beat.bpm,
    mixId: mix.id,
    mixLabel: mix.label,
    hits: lane.map((hit) => (hit ? Math.round(hit.delta) : null)),
    perfect,
    good,
    late,
    miss,
    bestStreak,
    accuracy: Number(accuracy.toFixed(3)),
    percent: Math.round(accuracy * 100),
    grade,
    gradeLabel: GRADE_LABEL[grade],
    quality,
    payMultiplier: Number(payMultiplier.toFixed(3)),
    lines,
  };
}

/** A clean take is what turns a room into a label's problem. */
export function qualifiesForLabel(score) {
  return !!score && (score.grade === 'S' || score.grade === 'A') && score.accuracy >= 0.72;
}

/** One line for the desk and the phone: the take, in words. */
export function takeSummary(score) {
  if (!score) return '';
  return `${score.gradeLabel} · ${score.percent}% · ${score.beatLabel} · ${score.mixLabel}`;
}
