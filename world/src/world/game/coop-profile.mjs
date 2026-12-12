/** Private room presentation only. This never reads a solo or account profile. */
export const COOP_OUTFITS = Object.freeze([
  Object.freeze({ id: 'street', label: 'Street Layer' }),
  Object.freeze({ id: 'studio', label: 'Studio Fit' }),
  Object.freeze({ id: 'workwear', label: 'Workwear' }),
]);
const MAX_ALIAS = 24;
const SAFE_ALIAS = /^[A-Za-z0-9][A-Za-z0-9 _-]{0,23}$/;
export const DEFAULT_COOP_PROFILE = Object.freeze({ alias: 'Guest', outfit: 'street' });

export function sanitizeCoopProfile(value) {
  if (value === undefined) return makeDefault();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { alias = '', outfit = 'street' } = value;
  if (typeof alias !== 'string' || alias.length > MAX_ALIAS || !COOP_OUTFITS.some(choice => choice.id === outfit)) return null;
  const typed = alias.trim().replace(/ +/g, ' ');
  if (typed && !SAFE_ALIAS.test(typed)) return null;
  return { alias: typed || DEFAULT_COOP_PROFILE.alias, outfit };
}
function makeDefault() { return { ...DEFAULT_COOP_PROFILE }; }
