/** Apply settings to the currently running renderer, not just the saved menu. */
export function applyLiveSetting({ session, audio, hud } = {}, key, value) {
  switch (key) {
    case 'sound': audio?.setMuted?.(!value); break;
    case 'profile': session?.applyProfile?.(value); break;
    case 'displayProfile': session?.applyDisplayProfile?.(value); break;
    case 'timeOfDay': session?.setTimeOfDay?.(value); break;
    case 'skyPreview': session?.setSkyPreview?.(value); break;
    case 'weatherFx': session?.setWeatherFx?.(value); break;
    case 'realisticLighting': session?.setRealisticLighting?.(value === true); break;
    case 'touchControls': hud?.setTouchVisible?.(value); break;
    case 'reducedMotion':
      if (session) hud?.showToast?.('Reduced motion applies to the next launch.', 3);
      break;
    default: break; // Other controls are read from the session save or CSS.
  }
}
/** Immutable menu actions must re-seat the game session before its next write. */
export function syncInterfaceSave(session, save) {
  if (!session || !save) return;
  session.syncSave?.(save);
  session.syncPhone?.();
}
