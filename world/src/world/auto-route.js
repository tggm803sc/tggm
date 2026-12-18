/**
 * Auto-Route Director.
 *
 * Builds playable destinations from the career's actual state instead of a
 * single next-mission pointer. Missions carry a mission id; jobs, businesses
 * and activities carry a real venue id, so a card never promises a place the
 * game cannot enter.
 */
import { isVenueOpen } from './venues.js';
import { missionAvailable, orderedMissions } from './progression.js';
import { launchMissionId } from './launch.js';

export function buildAutoRoute({ save, missions = [], venues = [], career = null, hour = 23 } = {}) {
  const completedIds = save?.progress?.missionsCompleted || [];
  const completed = new Set(completedIds);
  const implemented = orderedMissions(missions.filter((mission) => mission.status === 'implemented'));

  // Same rule as the menu's Continue: the next startable mission, or the last
  // cleared one when Act 4 career alternatives are still gated.
  const resume = implemented.length
    ? implemented.find((mission) => mission.id === launchMissionId(save, missions)) || null
    : null;

  const options = implemented.map((mission) => {
    const access = missionAvailable(save, mission, implemented);
    return {
      id: `mission:${mission.id}`,
      category: 'mission',
      categoryLabel: 'MISSION',
      title: mission.title,
      subtitle: `${mission.chapterId} · ${mission.missionType || 'mission'}`,
      missionId: mission.id,
      available: access.available,
      completed: completed.has(mission.id),
      current: mission.id === resume?.id,
      reason: access.reason,
    };
  });

  if (career?.venue) {
    const careerVenue = venues.find((entry) => entry.id === career.venue.id) || career.venue;
    const open = isVenueOpen(careerVenue, hour);
    options.push({
      id: `job:${career.venue.id}`,
      category: 'job',
      categoryLabel: 'JOB',
      title: career.track?.work || 'Career shift',
      subtitle: `${career.venue.name}${career.pay ? ` · $${career.pay}` : ''} · staff ring`,
      missionId: null,
      venueId: career.venue.id,
      focus: 'shift',
      available: !!career.available && open,
      reason: !open
        ? `Closed · doors ${String(careerVenue.schedule?.open ?? 0).padStart(2, '0')}:00`
        : !career.available
          ? career.reason || 'Not available now.'
          : '',
    });
  }

  for (const venue of venues) {
    const open = isVenueOpen(venue, hour);
    options.push({
      id: `business:${venue.id}`,
      category: 'business',
      categoryLabel: 'BUSINESS',
      title: venue.name,
      subtitle: `${venue.kind} · enter the venue`,
      missionId: null,
      venueId: venue.id,
      available: open,
      reason: open ? '' : `Closed · doors ${String(venue.schedule?.open ?? 0).padStart(2, '0')}:00`,
    });
    if (venue.activity) {
      options.push({
        id: `activity:${venue.id}`,
        category: 'activity',
        categoryLabel: 'ACTIVITY',
        title: venue.activity.prompt,
        subtitle: `${venue.name} · walk to the ring`,
        missionId: null,
        venueId: venue.id,
        focus: 'activity',
        available: open,
        reason: open ? '' : 'The venue is closed.',
      });
    }
  }

  const explore = {
    id: 'explore:midtown',
    category: 'explore',
    categoryLabel: 'EXPLORE',
    title: 'Explore Midtown',
    subtitle: 'No mission · street, venues and van',
    missionId: 'free-roam',
    available: true,
    reason: '',
  };
  options.push(explore);

  return { resumeId: resume?.id || null, resume: resume || null, options, explore };
}
