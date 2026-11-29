/**
 * TGG World — what each ring inside a venue offers.
 *
 * The room's activity owns its own ring: the set, the pitch, the audition, the
 * segment. The work station is where the player earns, in this order: their own
 * career at its home room, flag-unlocked side work in this room, then the
 * ordinary door/load-in shift. Keeping the decision here, away from the
 * session's input loop, is what the prompt-priority tests exercise.
 */
export function ringPrompt({
  ring,
  venue,
  open,
  career = null,
  side = null,
  shiftDone = false,
  hoursLabel = '',
  support = null,
  worked = false,
}) {
  if (!venue) return { action: 'none', label: '' };
  if (ring === 'exit') return { action: 'leave', label: `Press E to leave ${venue.name}` };
  const closed = { action: 'closed', label: `${venue.name} is closed · doors ${hoursLabel}` };
  if (ring === 'activity') {
    if (!open) return closed;
    // A support bill owns the ring: the player walks in to open for a named
    // headliner, even if this room's own activity already ran earlier tonight.
    if (support) {
      const money = Number.isFinite(Number(support.guarantee)) ? ` · $${Number(support.guarantee)} guarantee` : '';
      return { action: 'activity', label: `Press E to open for ${support.artistName}${money}`, support };
    }
    if (worked) return { action: 'worked', label: `${venue.activity.prompt} done today · back tomorrow` };
    return { action: 'activity', label: `Press E to ${venue.activity.prompt}` };
  }
  if (ring !== 'shift') return { action: 'none', label: '' };
  if (!open) return closed;
  if (career?.available && career.venue?.id === venue.id) {
    return {
      action: 'career',
      label: `Press E to ${career.track.verb} · $${career.pay} · ${career.rank?.name || ''}`,
      career,
    };
  }
  if (side?.available) {
    return { action: 'side', label: `Press E to ${side.verb} · $${side.pay}`, side };
  }
  if (shiftDone) return { action: 'shift-done', label: 'Shift done today · back tomorrow' };
  return { action: 'shift', label: `Press E to ${venue.shift.prompt} · $${venue.shift.pay}` };
}
