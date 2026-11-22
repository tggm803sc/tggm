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

/** First implemented mission still missing from the career, else the opening. */
export function launchMissionId(save, missions = []) {
  const completed = new Set(save?.progress?.missionsCompleted || []);
  const next = missions
    .filter((mission) => mission.status === 'implemented' && !completed.has(mission.id))
    .sort((a, b) => (a.chapterId === b.chapterId ? a.order - b.order : String(a.chapterId).localeCompare(String(b.chapterId))))[0];
  return next?.id || 'm1-01-deadline-gate-9';
}
