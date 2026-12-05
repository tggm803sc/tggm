/**
 * TGG AVATAR STUDIO — in-game launcher.
 *
 * The studio is a standalone workspace, so mounting it must not reach into the
 * game's session code. This module adds one entry point to the menu chrome,
 * reads the career slot with the game's own save layer, and writes an applied
 * appearance back through `applyAvatarToSave` — the same guard the in-game
 * creator uses. Cash, missions and progression are never part of the payload.
 *
 * It subscribes to nothing and wraps nothing: removing the element and the
 * observer returns the menu to exactly what it was.
 */
import { h } from '../../ui/dom.js';
import { applyAvatarToSave } from '../avatar-config.js';
import { loadSave, writeSave } from '../save.js';
import { openAvatarStudioPlatform } from '../ui/avatar-studio-platform.js';

const LAUNCHER_ID = 'tgg-avatar-studio-launcher';
const SLOT = 'slot-1';

function applyToCareer(avatar) {
  const current = loadSave(SLOT);
  if (!current) return false;
  const applied = applyAvatarToSave(current, avatar);
  if (!applied.ok) {
    console.warn('[avatar-studio]', applied.errors);
    return false;
  }
  const written = writeSave(applied.save);
  if (!written.ok) {
    console.warn('[avatar-studio] save refused', written.message);
    return false;
  }
  // The running session picks the look up from the save on its next load; this
  // launcher deliberately does not mutate live game state.
  window.dispatchEvent(new CustomEvent('tgg:avatar-updated', { detail: { avatar: applied.save.profile.avatar } }));
  return true;
}

function addLauncherButton() {
  if (typeof document === 'undefined') return null;
  const host = document.querySelector('.w-menu-top-actions');
  if (!host || host.querySelector(`#${LAUNCHER_ID}`)) return null;
  const button = h('button', {
    id: LAUNCHER_ID,
    class: 'w-btn ghost',
    type: 'button',
    text: 'Avatar Studio',
    title: 'Open TGG Avatar Studio — local-first, no API keys',
    onclick: () => {
      const save = loadSave(SLOT);
      openAvatarStudioPlatform({
        avatar: save?.profile?.avatar,
        save,
        // Only offer the career action when there is a career to write to.
        onApply: save ? applyToCareer : null,
      });
    },
  });
  host.appendChild(button);
  return button;
}

/** Mount the menu entry. Safe to call before the menu exists. */
export function mountStudioLauncher() {
  if (typeof document === 'undefined') return { destroy() {} };
  if (document.querySelector(`#${LAUNCHER_ID}`)) return { destroy() {} };
  const observer = new MutationObserver(() => addLauncherButton());
  observer.observe(document.body, { childList: true, subtree: true });
  addLauncherButton();
  return {
    destroy() {
      observer.disconnect();
      document.querySelector(`#${LAUNCHER_ID}`)?.remove();
    },
  };
}

// Only mount inside the world shell; importing this module in a test or another
// page must not add a button to that page.
if (typeof document !== 'undefined' && document.querySelector('#world-root')) {
  mountStudioLauncher();
}
