/**
 * Responsive layout audit.
 *
 * The rails and the mode navigation change at fixed widths. Keeping the numbers
 * in one module lets the shell tag the document with the active size and lets
 * the CSS breakpoints be checked against the same table instead of drifting.
 */

export const RAIL_BREAKPOINTS = Object.freeze({
  wide: 1320,
  medium: 1160,
  narrow: 980,
  compact: 820,
  phone: 560,
});

/** Rail widths per size, matching the `--left`/`--right` values in styles.css. */
export const RAIL_WIDTHS = Object.freeze({
  full: Object.freeze({ left: 254, right: 356 }),
  wide: Object.freeze({ left: 236, right: 330 }),
  medium: Object.freeze({ left: 220, right: 306 }),
  narrow: Object.freeze({ left: 0, right: 0 }),
  compact: Object.freeze({ left: 0, right: 0 }),
  phone: Object.freeze({ left: 0, right: 0 }),
});

/** The layout size for a viewport width. */
export function layoutSize(width) {
  const px = Number(width);
  if (!Number.isFinite(px) || px <= RAIL_BREAKPOINTS.phone) return 'phone';
  if (px <= RAIL_BREAKPOINTS.compact) return 'compact';
  if (px <= RAIL_BREAKPOINTS.narrow) return 'narrow';
  if (px <= RAIL_BREAKPOINTS.medium) return 'medium';
  if (px <= RAIL_BREAKPOINTS.wide) return 'wide';
  return 'full';
}

/** Everything the shell needs to know about a width: rails, docks and the mode sheet. */
export function railLayout(width) {
  const px = Number.isFinite(Number(width)) ? Number(width) : 0;
  const size = layoutSize(px);
  const rails = RAIL_WIDTHS[size];
  return {
    width: px,
    size,
    left: rails.left,
    right: rails.right,
    overlayDocks: size === 'narrow' || size === 'compact' || size === 'phone',
    sheetNav: px <= RAIL_BREAKPOINTS.compact,
  };
}
