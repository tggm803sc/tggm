// Batch B. Fictional properties and TGG credits only; no online services.
import { readApartment } from './life/apartments.js';
import { readSlice, writeSlice } from './life/life-save.js';

export const STOREFRONT_FORMAT = 'storefront-';
export const UPTOWN_PENTHOUSE = Object.freeze({
  id: 'uptown-penthouse', name: 'Uptown Penthouse', district: 'Uptown', price: 3200, residence: true,
});
const PENTHOUSE_USE = Object.freeze({ id: 'residence', name: 'Private residence', setup: 0, income: 0, tint: '#e7be83' });
export const STOREFRONTS = Object.freeze([
  Object.freeze({ id: 'paper-lantern', name: 'Paper Lantern Corner', district: 'Meridian', price: 600 }),
  Object.freeze({ id: 'cinder-window', name: 'Cinder Window', district: 'Meridian', price: 900 }),
  Object.freeze({ id: 'nightglass', name: 'Nightglass Annex', district: 'Meridian', price: 1200 }),
]);
export const STOREFRONT_BUSINESSES = Object.freeze([
  Object.freeze({ id: 'boutique', name: 'TGG Sneaker Boutique', setup: 150, income: 120, tint: '#c78042' }),
  Object.freeze({ id: 'studio', name: 'TGG Recording Studio', setup: 250, income: 155, tint: '#54988e' }),
  Object.freeze({ id: 'nightclub', name: 'TGG Nightclub', setup: 350, income: 190, tint: '#aa76cd' }),
]);
const OWNABLE_PLACES = Object.freeze([...STOREFRONTS, UPTOWN_PENTHOUSE]);
export const STOREFRONT_MAX_ACCRUAL_DAYS = 7;

export function storefrontDefinition(id) { return OWNABLE_PLACES.find(item => item.id === id); }
export function storefrontBusiness(id) { return id === PENTHOUSE_USE.id ? PENTHOUSE_USE : STOREFRONT_BUSINESSES.find(item => item.id === id); }
export function storefrontUnit(id) {
  return storefrontDefinition(id) ? `${STOREFRONT_FORMAT}${id}` : null;
}
export function storefrontIdFromUnit(unit) {
  if (typeof unit !== 'string' || !unit.startsWith(STOREFRONT_FORMAT)) return null;
  const id = unit.slice(STOREFRONT_FORMAT.length);
  return storefrontDefinition(id) ? id : null;
}
function canBuyResidence(save) {
  const apartment = readApartment(save);
  return String(apartment.lease?.number).toLowerCase() === '2b' && apartment.keys === true;
}
function useMatchesPlace(place, business) {
  return business && Boolean(place.residence) === (business.id === PENTHOUSE_USE.id);
}
const validDay = day => Number.isSafeInteger(day) && day >= 1;
const validCash = cash => Number.isSafeInteger(cash) && cash >= 0;

export function readStorefronts(save) {
  const raw = readSlice(save, 'storefronts').properties;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.fromEntries(OWNABLE_PLACES.flatMap((place) => {
    const { id } = place;
    if (!Object.hasOwn(raw, id)) return [];
    const entry = raw[id];
    if (!entry || !useMatchesPlace(place, storefrontBusiness(entry.business)) || !validDay(entry.purchaseDay) ||
        !validDay(entry.paidThrough) || entry.paidThrough < entry.purchaseDay) return [];
    return [[id, {
      business: entry.business,
      purchaseDay: entry.purchaseDay,
      paidThrough: entry.paidThrough,
      lifetime: validCash(entry.lifetime) ? entry.lifetime : 0,
      room: entry.room || null,
    }]];
  }));
}
export function ownsStorefront(save, id) { return Object.hasOwn(readStorefronts(save), id); }
export function storefrontRoom(save, id) {
  return storefrontDefinition(id) ? readStorefronts(save)[id]?.room ?? null : null;
}
export function writeStorefrontRoom(save, id, room) {
  const properties = readStorefronts(save);
  if (!Object.hasOwn(properties, id)) return save;
  return writeSlice(save, 'storefronts', { properties: { ...properties, [id]: { ...properties[id], room } } }, 'furnish-storefront');
}
function dueDays(property, day) {
  return Math.min(STOREFRONT_MAX_ACCRUAL_DAYS, Math.max(0, day - property.paidThrough));
}
export function storefrontView(save, day) {
  const properties = readStorefronts(save);
  return {
    day,
    cash: save?.profile?.cash,
    properties: OWNABLE_PLACES.map(offer => {
      const owned = properties[offer.id];
      return { ...offer, locked: offer.residence && !canBuyResidence(save), owned: owned ? {
        business: owned.business, purchaseDay: owned.purchaseDay, paidThrough: owned.paidThrough,
        pending: validDay(day) ? dueDays(owned, day) * storefrontBusiness(owned.business).income : 0,
        lifetime: owned.lifetime,
        furnishings: Array.isArray(owned.room?.items) ? owned.room.items.length : 0,
      } : null };
    }),
  };
}

/** The live game clock supplies day. A reload/repeated callback cannot pay the same day twice. */
export function applyStorefrontAction(save, action, options = {}, { day, now = Date.now() } = {}) {
  const fail = reason => ({ ok: false, save, reason });
  const cash = save?.profile?.cash;
  if (!validDay(day) || !validCash(cash)) return fail('Storefronts need an active career and city clock.');
  const properties = readStorefronts(save);
  const update = (next, balance, line, amount) => ({
    ok: true, line, amount, save: writeSlice({ ...save, profile: { ...save.profile, cash: balance } },
      'storefronts', { properties: next }, action === 'purchase' ? 'buy-storefront' : 'storefront-income', now),
  });
  if (action === 'purchase') {
    const offer = storefrontDefinition(options.id);
    const business = storefrontBusiness(options.business);
    if (!offer || !useMatchesPlace(offer, business)) return fail('Choose a vacant property and a compatible use.');
    if (offer.residence && !canBuyResidence(save)) return fail('Collect the Apartment 2B keys before buying the penthouse.');
    if (properties[offer.id]) return fail('This property already belongs to your career.');
    const total = offer.price + business.setup;
    if (options.confirm !== true || options.total !== total) return fail('Confirm the property price and setup cost first.');
    if (cash < total) return fail('Not enough TGG credits to close this purchase.');
    return update({ ...properties, [offer.id]: {
      business: business.id, purchaseDay: day, paidThrough: day, lifetime: 0, room: null,
    } }, cash - total, offer.residence
      ? 'Uptown Penthouse is yours. Visit from the district; Apartment 2B remains on your lease.'
      : `${business.name} opens at ${offer.name}. Income starts next city day.`, -total);
  }
  if (action === 'collect') {
    const next = { ...properties };
    let amount = 0;
    for (const [id, property] of Object.entries(properties)) {
      const pending = dueDays(property, day) * storefrontBusiness(property.business).income;
      if (!pending) continue;
      if (!validCash(property.lifetime + pending) || !validCash(cash + amount + pending)) {
        return fail('The storefront ledger reached its balance limit.');
      }
      next[id] = { ...property, lifetime: property.lifetime + pending, paidThrough: day };
      amount += pending;
    }
    if (!amount) return fail('No new storefront income is due.');
    return update(next, cash + amount, `Storefront income · +$${amount}`, amount);
  }
  return fail('Unknown storefront action.');
}
