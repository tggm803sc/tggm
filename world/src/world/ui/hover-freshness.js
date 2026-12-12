/**
 * Hover freshness gate.
 *
 * A list that scrolls itself (the showroom rail centres the selected card) can
 * slide a different card under a pointer that never moved. The browser then
 * fires `pointerenter`/`mouseenter` on it, and a naive hover-preview handler
 * treats that as the player choosing that car. The panel, the highlighted card
 * and the 3D stage then describe three different vehicles.
 *
 * This gate only accepts a hover that follows real pointer movement, which is
 * what a player actually does, and it is pure so the rule can be tested without
 * a browser.
 */
export const HOVER_FRESHNESS_MS = 250;

export function createHoverGate({ freshnessMs = HOVER_FRESHNESS_MS } = {}) {
  let movedAt = -Infinity;
  return {
    /** Call from a real pointermove handler. */
    notePointerMove(now = Date.now()) {
      movedAt = Number.isFinite(now) ? now : Date.now();
    },
    /** True when the hover should be allowed to change the selection. */
    accepts(now = Date.now()) {
      const at = Number.isFinite(now) ? now : Date.now();
      return at - movedAt <= freshnessMs;
    },
    /** Forget any movement (a new screen, a blur). */
    reset() {
      movedAt = -Infinity;
    },
    get movedAt() {
      return movedAt;
    },
  };
}
