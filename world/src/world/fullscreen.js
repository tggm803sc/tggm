/**
 * Browser Fullscreen API with vendor fallbacks.
 *
 * Requests must run from a real user gesture. Unsupported browsers and rejected
 * requests return a result instead of throwing, so the game stays playable.
 */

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

export async function enterFullscreen(target = document.documentElement) {
  if (isFullscreen()) return { ok: true, active: true };
  return toggleFullscreen(target);
}

export async function toggleFullscreen(target = document.documentElement) {
  if (typeof document === 'undefined') return { ok: false, reason: 'unsupported' };
  if (fullscreenElement()) {
    try {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      await exit?.call(document);
      return { ok: true, active: false };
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
    return { ok: true, active: true };
  } catch (error) {
    return { ok: false, reason: 'rejected', error };
  }
}
