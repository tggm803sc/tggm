/**
 * TV launch routing.
 *
 * `play.html` and `?launch=full` skip the menu. Pure helpers so the route and
 * mission choice can be tested without a browser.
 */

export function isFullscreenLaunch(pathname = '', search = '') {
  if (String(pathname).replace(/\/+$/, '').endsWith('/play.html')) return true;
  const params = new URLSearchParams(String(search).replace(/^\?/, ''));
  return params.get('launch') === 'full' || params.get('play') === '1';
}

/**
 * Continue forward from the furthest completed mission. This deliberately does
 * not walk backward to an older unfinished mission: a career that skipped the
 * opening should resume its latest chapter, not replay the opening.
 */
export function launchMissionId(save, missions = []) {
  const done = new Set(save?.progress?.missionsCompleted || []);
  const implemented = missions
    .filter((mission) => mission.status === 'implemented')
    .sort((a, b) => {
      const chapter = String(a.chapterId).localeCompare(String(b.chapterId), undefined, { numeric: true });
      return chapter || a.order - b.order;
    });
  if (!implemented.length) return 'm1-01-deadline-gate-9';

  let latest = -1;
  implemented.forEach((mission, index) => {
    if (done.has(mission.id)) latest = index;
  });
  if (latest < 0) return implemented[0].id;

  const next = implemented.slice(latest + 1).find((mission) => !done.has(mission.id));
  return next?.id || implemented[latest].id;
}
