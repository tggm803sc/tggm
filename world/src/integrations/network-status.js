/**
 * Connection status indicator (W1-40).
 *
 * The studio works offline; this only tells the artist which state they are in.
 * `initNetworkStatus` reads the current state and follows browser events.
 */
export function networkState(online) {
  const isOnline = Boolean(online);
  return {
    online: isOnline,
    label: isOnline ? 'Online' : 'Offline',
    detail: isOnline ? 'Cloud exchanges available' : 'Local editing only — saves stay on this device',
    className: `net-status ${isOnline ? 'online' : 'offline'}`,
  };
}

export function initNetworkStatus(element) {
  if (!element || typeof window === 'undefined') return () => {};
  const apply = (online) => {
    const state = networkState(online);
    element.textContent = state.label;
    element.title = state.detail;
    element.className = state.className;
    return state;
  };
  const online = () => apply(true);
  const offline = () => apply(false);
  window.addEventListener('online', online);
  window.addEventListener('offline', offline);
  apply(typeof navigator === 'undefined' || navigator.onLine !== false);
  return () => {
    window.removeEventListener('online', online);
    window.removeEventListener('offline', offline);
  };
}
