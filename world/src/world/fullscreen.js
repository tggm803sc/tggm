/**
 * Browser Fullscreen API with vendor fallbacks.
 *
 * Requests must run from a real user gesture. Unsupported browsers and rejected
 * requests return a result instead of throwing, so the game stays playable.
 */

export const FULLSCREEN_PREFERENCE_KEY = 'tgg-world:display-fullscreen:v1';
// Local display intent only: not stored in a career, not native/OS fullscreen.
// Missing, corrupt or unavailable storage fails closed.
function displayStorage(storage) {
  if (storage !== undefined) return storage;
  try { return globalThis.localStorage; } catch { return null; }
}
export function prefersFullscreen(storage) {
  try { return displayStorage(storage)?.getItem(FULLSCREEN_PREFERENCE_KEY) === 'on'; }
  catch { return false; }
}
export function rememberFullscreen(wanted, storage) {
  try {
    const s = displayStorage(storage);
    if (!s) return false;
    if (wanted) s.setItem(FULLSCREEN_PREFERENCE_KEY, 'on');
    else s.removeItem(FULLSCREEN_PREFERENCE_KEY);
    return true;
  } catch { return false; }
}
export function fullscreenButtonLabel(active, preferred) {
  return active ? 'EXIT FULL SCREEN' : preferred ? 'RESTORE FULL SCREEN' : 'FULL SCREEN';
}

function fullscreenElement() {
  if (typeof document === 'undefined') return null;
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}

export function fullscreenSupported() {
  if (typeof document === 'undefined') return false;
  const element = document.documentElement;
  return !!(
    (document.fullscreenEnabled || document.webkitFullscreenEnabled) &&
    (element.requestFullscreen || element.webkitRequestFullscreen)
  );
}

export function isFullscreen() {
  return !!fullscreenElement();
}

export async function enterFullscreen(target = globalThis.document?.documentElement) {
  if (isFullscreen()) return { ok: true, active: true };
  return toggleFullscreen(target);
}

export async function toggleFullscreen(target = globalThis.document?.documentElement) {
  if (typeof document === 'undefined') return { ok: false, reason: 'unsupported' };
  if (fullscreenElement()) {
    try {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (!exit) return { ok: false, reason: 'unsupported' };
      await exit.call(document);
      rememberFullscreen(false);
      return { ok: true, active: isFullscreen() };
    } catch (error) {
      return { ok: false, reason: 'rejected', error };
    }
  }
  if (!fullscreenSupported()) return { ok: false, reason: 'unsupported' };
  const request = target.requestFullscreen || target.webkitRequestFullscreen;
  try {
    try {
      await request.call(target, { navigationUI: 'hide' });
    } catch (error) {
      // Safari rejects the options bag rather than ignoring it.
      if (error?.name !== 'TypeError') throw error;
      await request.call(target);
    }
    // An explicit successful request remembers intent. Esc, reload and OS
    // chrome never initiate another request or rewrite that intent.
    rememberFullscreen(true);
    return { ok: true, active: isFullscreen() };
  } catch (error) {
    return { ok: false, reason: 'rejected', error };
  }
}
