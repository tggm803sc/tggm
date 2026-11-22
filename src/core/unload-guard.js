/**
 * Dirty-project unload guard (W1-05).
 *
 * While the project has unsaved changes, leaving the page asks the browser to
 * confirm. Browsers show their own wording; the returned message is only a
 * hint. Installing is idempotent per window because callers keep the cleanup.
 */
export const UNSAVED_MESSAGE = 'This project has unsaved changes. Leave without saving?';

export function beforeUnloadMessage(dirty) {
  return dirty ? UNSAVED_MESSAGE : null;
}

export function installUnloadGuard(target, { isDirty = () => false } = {}) {
  if (!target?.addEventListener) return () => {};
  const handler = (event) => {
    const message = beforeUnloadMessage(Boolean(isDirty()));
    if (!message) return undefined;
    event.preventDefault();
    event.returnValue = message;
    return message;
  };
  target.addEventListener('beforeunload', handler);
  return () => target.removeEventListener('beforeunload', handler);
}
