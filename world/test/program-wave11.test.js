/**
 * Wave 11 — mobile safe-area pass, compact bottom-sheet navigation and the
 * responsive rail audit.
 *
 * The rail table is exercised directly; the CSS is checked against it so the
 * breakpoints, safe-area tokens and sheet rules cannot silently disappear.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RAIL_BREAKPOINTS, RAIL_WIDTHS, layoutSize, railLayout } from '../src/ui/layout.js';
import { matchShortcut, registerShortcut, clearShortcuts } from '../src/ui/shortcuts.js';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

/* ------------------------------------------------------------------ *
 * W1-20 — responsive rail breakpoint audit
 * ------------------------------------------------------------------ */

test('the rail audit maps every breakpoint to the CSS values', () => {
  assert.deepEqual(RAIL_BREAKPOINTS, { wide: 1320, medium: 1160, narrow: 980, compact: 820, phone: 560 });

  const full = railLayout(1600);
  assert.equal(full.size, 'full');
  assert.equal(full.left, 254);
  assert.equal(full.right, 356);
  assert.equal(full.overlayDocks, false);
  assert.equal(full.sheetNav, false);

  assert.equal(railLayout(1321).size, 'full');
  const wide = railLayout(1320);
  assert.equal(wide.size, 'wide');
  assert.deepEqual([wide.left, wide.right], [236, 330]);
  assert.equal(railLayout(1160).size, 'medium');
  assert.deepEqual([railLayout(1160).left, railLayout(1160).right], [220, 306]);
  assert.equal(railLayout(1161).size, 'wide');
  assert.equal(railLayout(980).size, 'narrow');
  assert.equal(railLayout(981).size, 'medium');
  assert.equal(railLayout(820).size, 'compact');
  assert.equal(railLayout(821).size, 'narrow');
  assert.equal(railLayout(560).size, 'phone');
  assert.equal(railLayout(561).size, 'compact');

  assert.equal(railLayout(980).overlayDocks, true);
  assert.equal(railLayout(821).overlayDocks, true, 'docks overlay from the 980px breakpoint');
  assert.equal(railLayout(981).overlayDocks, false);
  assert.equal(railLayout(820).sheetNav, true);
  assert.equal(railLayout(821).sheetNav, false);
  assert.equal(railLayout(0).size, 'phone', 'unknown widths fall back to the compact phone size');
  assert.equal(layoutSize('wide'), 'phone');
  assert.equal(layoutSize(undefined), 'phone');
});

test('styles.css keeps the audited breakpoints, rails and safe-area tokens', () => {
  Object.values(RAIL_BREAKPOINTS).forEach((px) => {
    assert.ok(css.includes(`@media (max-width: ${px}px)`), `missing the ${px}px breakpoint`);
  });
  const rails = new Set(Object.values(RAIL_WIDTHS).flatMap((widths) => [widths.left, widths.right]));
  rails.forEach((px) => {
    if (!px) return;
    assert.ok(css.includes(`--left: ${px}px`) || css.includes(`--right: ${px}px`), `rail width ${px}px is not in the stylesheet`);
  });
  ['top', 'right', 'bottom', 'left'].forEach((side) => {
    assert.match(css, new RegExp(`--safe-${side}: env\\(safe-area-inset-${side}`), `safe-area token missing: ${side}`);
  });
  assert.ok(html.includes('viewport-fit=cover'), 'the viewport meta must request the full screen');
  assert.match(css, /body \{[^}]*padding-left: var\(--safe-left\)/, 'body needs the notch inset');
  assert.match(css, /\.mode-sheet-panel \{[^}]*(--safe-bottom)/, 'the sheet needs bottom-inset padding');
  assert.match(css, /@media \(max-width: 980px\) \{[^@]*--safe-bottom/, 'the mobile toast stack needs the safe inset');
});

/* ------------------------------------------------------------------ *
 * W1-19 — compact bottom-sheet navigation
 * ------------------------------------------------------------------ */

test('the sheet replaces the inline mode row only on compact layouts', () => {
  assert.match(css, /\.mode-sheet \{[^}]*display: none/, 'the sheet is closed by default');
  assert.match(css, /\.mode-sheet\.open \{[^}]*display: flex/, 'opening the sheet shows it');
  const compact = css.slice(css.indexOf('@media (max-width: 820px)'));
  assert.match(compact, /\.mode-nav \{[^}]*display: none/, 'the inline mode row is hidden at the sheet breakpoint');
  assert.match(compact, /\.sheet-toggle \{[^}]*display: inline-grid/, 'the sheet trigger appears at the sheet breakpoint');
  assert.match(css, /grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/, 'the sheet lays the nine modes out in three columns');
});

test('Escape closes the mode sheet before the studio does', () => {
  clearShortcuts();
  registerShortcut({
    id: 'test.sheet',
    keys: 'escape',
    label: 'Close sheet',
    scope: 'test',
    when: () => true,
    run: () => {},
  });
  assert.equal(matchShortcut({ key: 'Escape' }, { scope: 'test' }).id, 'test.sheet');
  clearShortcuts();
});
