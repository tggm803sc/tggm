/**
 * Keyboard focus helpers for modal dialogs. Deliberately free of UI imports so
 * the trap can be unit-tested without a browser DOM.
 */
export const FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Tabbable descendants of `root`, in document order. */
export function focusableElements(root) {
  if (!root?.querySelectorAll) return [];
  return [...root.querySelectorAll(FOCUSABLE_SELECTOR)].filter(
    (el) => el.tabIndex !== -1 && !el.hasAttribute('disabled'),
  );
}

/** Move focus into a freshly opened dialog, falling back to the dialog itself. */
export function focusFirst(container) {
  if (!container) return null;
  const target = focusableElements(container)[0] || container;
  target.focus?.({ preventScroll: true });
  return target;
}

/**
 * Keep Tab inside an open dialog. Middle tabs are left to the browser so the
 * natural order applies; only the edges (and focus that escaped the dialog)
 * are redirected.
 */
export function trapFocus(event, container, { doc = document } = {}) {
  const items = focusableElements(container);
  if (!items.length) {
    event.preventDefault();
    container?.focus?.({ preventScroll: true });
    return true;
  }
  const index = items.indexOf(doc.activeElement);
  const last = items.length - 1;
  const backwards = !!event.shiftKey;
  let next = null;
  if (index === -1) next = backwards ? last : 0;
  else if (backwards && index === 0) next = last;
  else if (!backwards && index === last) next = 0;
  if (next == null) return false;
  event.preventDefault();
  items[next].focus?.({ preventScroll: true });
  return true;
}
