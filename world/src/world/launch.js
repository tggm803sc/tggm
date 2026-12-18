/**
 * TV launch routing.
 *
 * `play.html` and `?launch=full` skip the menu. Pure helpers so the route and
 * mission choice can be tested without a browser.
 */
import { MISSIONS } from './data/story.js';
import { missionAvailable, orderedMissions } from './progression.js';
import { isFreightLane, pendingStoryFreight } from './story-journey.js';

export function isFullscreenLaunch(pathname = '', search = '') {
  if (String(pathname).replace(/\/+$/, '').endsWith('/play.html')) return true;
  const params = new URLSearchParams(String(search).replace(/^\?/, ''));
  return params.get('launch') === 'full' || params.get('play') === '1';
}

/**
 * The mission a menu Continue (or TV Enter) should open.
 *
 * Forward-only: the career resumes its furthest chapter, never the opening it
 * already cleared. Act 4 career rooms are alternatives inside one chapter, so
 * an uncompleted row is not automatically startable — a room belonging to
 * another career, or one still behind its career-XP gate, is skipped. When
 * nothing ahead is available (a festival save below the gate, for example) the
 * last cleared mission is replayed, which re-enters that place instead of
 * dropping the player back at Gate 9. A replay is only a place to resume:
 * first-clear rewards and decisions stay first-clear.
 */
export function launchMissionId(save, missions = MISSIONS) {
  const done = new Set(save?.progress?.missionsCompleted || []);
  const implemented = orderedMissions(missions.filter((mission) => mission.status === 'implemented'));
  if (!implemented.length) return 'm1-01-deadline-gate-9';
  const freight = pendingStoryFreight(save, missions);
  if (freight) return freight.id;

  let latest = -1;
  implemented.forEach((mission, index) => {
    if (done.has(mission.id) && !isFreightLane(mission.id) && missionAvailable(save, mission, missions).available) latest = index;
  });
  if (latest < 0) {
    const first = implemented.find((mission) => missionAvailable(save, mission, missions).available);
    return first?.id || implemented[0].id;
  }

  const next = implemented
    .slice(latest + 1)
    .find((mission) => !done.has(mission.id) && missionAvailable(save, mission, missions).available);
  return next?.id || implemented[latest].id;
}
