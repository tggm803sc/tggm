import { careerLoopView } from './career-loops.js';
import { movingDayState } from './entry.js';
import { readApartment } from './life/apartments.js';

/**
 * The prologue makes room for a real first gig without replacing Continue
 * Story or inventing a new reward. The same career ledger is read after a
 * reload, on an old career, or after changing tracks.
 */
export function openingCareerGig(save, { hour, day, loop = null } = {}) {
  if (!save || !movingDayState(save).complete) return null;
  const apartment = readApartment(save);
  if (!apartment.keys || !apartment.studio) return null;
  const career = loop || careerLoopView(save, { hour, day });
  const gig = career?.activities?.find(entry => entry.unlockAt === 0);
  if (!gig?.venue?.entrance || !gig.action) return null;
  return {
    id: gig.id,
    role: career.label,
    title: gig.title,
    brief: gig.brief,
    venueId: gig.venue.id,
    venueName: gig.venue.name,
    host: gig.npc?.name || null,
    opens: gig.venue.schedule?.open ?? null,
    closes: gig.venue.schedule?.close ?? null,
    state: gig.completed ? 'complete' : gig.workedToday ? 'retry' : gig.open ? 'open' : 'closed',
    receipt: gig.completed ? gig.success : null,
    marker: `venue:${gig.venue.id}`,
    navigation: `opening-gig:${gig.id}`,
  };
}
