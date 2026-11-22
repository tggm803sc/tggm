/**
 * Auto-Route Director.
 *
 * Builds playable destinations from the career's actual state instead of a
 * single next-mission pointer. Missions carry a mission id; jobs, businesses
 * and activities carry a real venue id, so a card never promises a place the
 * game cannot enter.
 */
import { isVenueOpen } from './venues.js';

const byProgress = (a, b) => {
  const chapter = String(a.chapterId).localeCompare(String(b.chapterId), undefined, { numeric: true });
  return chapter || a.order - b.order;
};

export function missionVenueId(mission) {
  if (mission?.implementation?.venue) return mission.implementation.venue;
  const scene = mission?.playableSceneId || mission?.implementation?.sceneId || '';
  return scene.startsWith('scene-venue-') ? scene.slice('scene-venue-'.length) : null;
}

function prerequisitesMet(mission, implemented, completed) {
  if (completed.has(mission.id)) return true;
  const chapter = implemented.filter((entry) => entry.chapterId === mission.chapterId).sort(byProgress);
  const index = chapter.findIndex((entry) => entry.id === mission.id);
  if (index > 0) return completed.has(chapter[index - 1].id);
  const chapters = [...new Set(implemented.map((entry) => entry.chapterId))];
  const chapterIndex = chapters.indexOf(mission.chapterId);
  if (chapterIndex <= 0) return true;
  const previousChapter = implemented.filter((entry) => entry.chapterId === chapters[chapterIndex - 1]);
  return completed.has(previousChapter[previousChapter.length - 1]?.id);
}

export function buildAutoRoute({ save, missions = [], venues = [], career = null, hour = 23 } = {}) {
  const completedIds = save?.progress?.missionsCompleted || [];
  const completed = new Set(completedIds);
  const implemented = missions.filter((mission) => mission.status === 'implemented').sort(byProgress);

  let latest = -1;
  implemented.forEach((mission, index) => {
    if (completed.has(mission.id)) latest = index;
  });
  const next = latest >= 0 ? implemented.slice(latest + 1).find((mission) => !completed.has(mission.id)) : null;
  const resume = next || (latest >= 0 ? implemented[latest] : implemented[0]);

  const options = implemented.map((mission) => ({
    id: `mission:${mission.id}`,
    category: 'mission',
    categoryLabel: 'MISSION',
    title: mission.title,
    subtitle: `${mission.chapterId} · ${mission.missionType || 'mission'}`,
    missionId: mission.id,
    available: prerequisitesMet(mission, implemented, completed),
    completed: completed.has(mission.id),
    current: mission.id === resume?.id,
    reason: prerequisitesMet(mission, implemented, completed) ? '' : 'Finish the previous mission first.',
  }));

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
        activityId: venue.activity.id,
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
