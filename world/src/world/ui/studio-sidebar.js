/**
 * Character Studio sidebar layout.
 *
 * The sidebar is described here rather than assembled inline so the identity
 * switch cannot go missing again: the picker is built into `sourceRow`, and the
 * only reason a player once saw three dead tabs is that `sourceRow` never
 * reached the sidebar. `buildSidebarSections` refuses to build a sidebar that
 * is missing a section, and `identitySection` refuses to build without a row to
 * mount — both are checked by `test/avatar-studio-identity.test.js` without
 * reading the studio's source.
 */

/** Order of the studio sidebar, top to bottom. */
export const SIDEBAR_SECTIONS = Object.freeze([
  'name',
  'identity',
  'categories',
  'subcategories',
  'controls',
  'actions',
  'lighting',
  'errors',
]);

/**
 * Build the sidebar children in order. Every section is required: a missing one
 * is a broken creator, so it throws instead of rendering a gap.
 */
export function buildSidebarSections(h, parts = {}) {
  const missing = SIDEBAR_SECTIONS.filter((id) => !parts[id]);
  if (missing.length) {
    throw new Error(`studio sidebar is missing: ${missing.join(', ')}`);
  }
  return SIDEBAR_SECTIONS.map((id) => parts[id]);
}

/** The labelled identity switch. Without a mounted row there is nothing to switch. */
export function identitySection(h, { sourceRow, sourceNote } = {}) {
  if (!sourceRow) throw new Error('the identity picker has no row to mount');
  return h(
    'div',
    { class: 'w-studio-source' },
    h('span', { class: 'w-label', text: 'Identity' }),
    sourceRow,
    sourceNote || null,
  );
}

/**
 * Resolve an identity choice into the two fields the studio gates on. Unknown
 * ids are refused rather than silently falling back to another body.
 */
export function applyIdentity(preview, id, options = []) {
  const next = options.find((entry) => entry.id === id);
  if (!next) throw new Error(`unknown identity: ${id}`);
  return {
    ...preview,
    identityId: next.id,
    bodySource: next.kind === 'procedural' ? 'procedural' : 'licensed',
  };
}

/** Face, Body and Hair are editable only on the procedural body. */
export function canEditRig(identity) {
  return identity?.kind === 'procedural';
}
