/**
 * Shot transition preview (W3-46). The preview is a deterministic overlay:
 * fade dips through black, whip slides horizontally, cut stays clean.
 */
export const TRANSITIONS = Object.freeze([
  { id: 'cut', label: 'Cut' },
  { id: 'fade', label: 'Fade' },
  { id: 'whip', label: 'Whip' },
]);

export function transitionState(shot, nextShot, progress = 0) {
  const kind = TRANSITIONS.some((entry) => entry.id === shot?.transition) ? shot.transition : 'cut';
  const p = Math.min(1, Math.max(0, Number(progress) || 0));
  if (kind === 'fade') {
    const opacity = p < 0.5 ? p * 2 : (1 - p) * 2;
    return { kind, opacity: Math.min(1, opacity), offsetX: 0, label: `Fade to ${nextShot?.name || 'next shot'}` };
  }
  if (kind === 'whip') {
    return { kind, opacity: 0.18, offsetX: (p - 0.5) * 80, label: `Whip to ${nextShot?.name || 'next shot'}` };
  }
  return { kind: 'cut', opacity: 0, offsetX: 0, label: `Cut to ${nextShot?.name || 'next shot'}` };
}
