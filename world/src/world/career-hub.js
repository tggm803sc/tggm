/**
 * Read-only seven-career presentation. Phone job guidance reuses the existing
 * city doors and career ledgers; it never completes or unlocks a story mission.
 */
import { careerRoster, careerSwitchReason } from './careers.js';
import { careerLoopView } from './career-loops.js';
import { venueHoursLabel } from './venues.js';

function routeFor(gig) {
  const point = gig.venue?.entrance;
  if (!Number.isFinite(point?.x) || !Number.isFinite(point?.z) ||
      gig.venue?.activity?.id !== gig.action) return null;
  return `venue:${gig.venue.id}`;
}

export function careerHubView(save, { hour, day, ...context } = {}) {
  const switchReason = careerSwitchReason(context);
  const rows = careerRoster(save).map(track => {
    const loop = careerLoopView(save, { hour, day, careerId: track.id });
    const gigs = (loop?.activities || []).map(gig => {
      const route = routeFor(gig);
      return {
        id: gig.id,
        title: gig.title,
        summary: gig.brief,
        venue: gig.venue?.name ?? null,
        work: gig.venue?.activity?.prompt ?? null,
        isPlayable: !!route,
        route: route && gig.unlocked && !gig.completed ? route : null,
        status: !route && !gig.completed ? 'planned' : gig.status,
        reason: !route && !gig.completed ? 'Planned · no playable venue stop yet'
          : gig.status === 'closed' ? venueHoursLabel(gig.venue)
            : gig.reason,
      };
    });
    const nextGig = gigs.find(gig => !['complete','locked','planned'].includes(gig.status)) ||
      gigs.find(gig => gig.status === 'planned') || null;
    return {
      id: track.id, label: track.label, primary: track.active, started: track.started,
      xp: track.xp, rank: track.rank?.name || 'Unranked',
      availableGigs: gigs.filter(gig => gig.isPlayable).length,
      completedGigs: loop?.completedCount ?? 0,
      objective: loop?.objective || track.detail,
      lastOutcome: loop?.lastOutcome?.line || null,
      nextGig, gigs,
    };
  });
  return { rows, primaryCareerId: rows.find(row => row.primary)?.id ?? null, switchReason };
}
