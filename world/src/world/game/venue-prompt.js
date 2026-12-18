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
    // An accepted support bill is the one thing that opens a closed room: the
    // bill plays outside ordinary hours, and nothing else about the room does.
    if (support) {
      const money = Number.isFinite(Number(support.guarantee)) ? ` · $${Number(support.guarantee)} guarantee` : '';
      const late = open ? '' : ' · late door';
      return { action: 'activity', label: `Press E to open for ${support.artistName}${money}${late}`, support };
    }
    if (!open) return closed;
    if (worked) return { action: 'worked', label: `${venue.activity.prompt} done today · back tomorrow` };
    return { action: 'activity', label: `Press E to ${venue.activity.prompt}` };
  }
  if (ring !== 'shift' || !venue.shift) return { action: 'none', label: '' };
  if (!open) return closed;
  if (career?.available && career.venue?.id === venue.id) {
    const pay = career.track.id === 'entrepreneur' && venue.id === 'the-vault'
      ? `Earn $${career.pay} · No shift fee`
      : `$${career.pay}`;
    return {
      action: 'career',
      label: `Press E to ${career.track.verb} · ${pay} · ${career.rank?.name || ''}`,
      career,
    };
  }
  if (side?.available) {
    return { action: 'side', label: `Press E to ${side.verb} · $${side.pay}`, side };
  }
  if (shiftDone) return { action: 'shift-done', label: 'Shift done today · back tomorrow' };
  return { action: 'shift', label: `Press E to ${venue.shift.prompt} · $${venue.shift.pay}` };
}
