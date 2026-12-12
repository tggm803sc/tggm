/**
 * Make PLAY reach the game on a phone.
 *
 * The Creative Universe portal opens TGG World with `window.open('./world.html',
 * 'tgg-world')`. Android Chrome blocks that popup unless the user has allowed
 * pop-ups, so the button fell back to the toast "Allow pop-ups to open TGG
 * World" instead of starting the game. The portal is the front door for a game,
 * so the tab goes to the game directly.
 *
 * This wraps `window.open` instead of editing every call site: the hero button
 * and the World card both route through it, and any future caller does too.
 */

const WORLD_TARGET = /(^|[/\\])world\.html(\?|#|$)/i;

export function installWorldPlayRoute(target = typeof window !== 'undefined' ? window : null) {
  if (!target || typeof target.open !== 'function') return false;
  if (target.__tggWorldPlayRoute) return true;
  const nativeOpen = target.open.bind(target);
  const routed = (url, name, features) => {
    const href = String(url ?? '');
    if (WORLD_TARGET.test(href) || String(name ?? '') === 'tgg-world') {
      target.location.assign(href || './world.html');
      return target;
    }
    return nativeOpen(url, name, features);
  };
  try {
    target.open = routed;
    target.__tggWorldPlayRoute = true;
  } catch {
    return false;
  }
  return true;
}

installWorldPlayRoute();
