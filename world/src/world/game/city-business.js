/**
 * TGG Living City — city businesses and commerce.
 *
 * Businesses are places NPCs work at and players can visit: offices, shops,
 * restaurants, studios, garages. Each business has a type, open hours, staff
 * count and a position in a district. The schedule system references businesses
 * by id so NPCs commute to real places, not abstract "work" nodes.
 *
 * Pure data: no renderer, no DOM, testable in Node.
 */
export const BUSINESS_TYPES = Object.freeze([
  'office', 'restaurant', 'shop', 'studio', 'garage', 'cafe', 'bar', 'gym', 'clinic',
]);

/** Business registry: id → { label, type, district, openHour, closeHour, staff, position } */
export const BUSINESSES = Object.freeze({
  'meridian-office': { id: 'meridian-office', label: 'Meridian Office Tower', type: 'office', district: 'midtown', openHour: 8, closeHour: 18, staff: 42, position: { x: 124, z: -61 } },
  'cheshire-cafe': { id: 'cheshire-cafe', label: 'Cheshire Cafe', type: 'cafe', district: 'chester', openHour: 7, closeHour: 17, staff: 6, position: { x: -5, z: 12 } },
  'midtown-grill': { id: 'midtown-grill', label: 'Midtown Grill', type: 'restaurant', district: 'midtown', openHour: 11, closeHour: 23, staff: 14, position: { x: 140, z: -50 } },
  'east-lofts-studio': { id: 'east-lofts-studio', label: 'East Lofts Studio', type: 'studio', district: 'east-lofts', openHour: 9, closeHour: 21, staff: 8, position: { x: 130, z: -55 } },
  'chester-garage': { id: 'chester-garage', label: 'Chester Garage', type: 'garage', district: 'chester', openHour: 7, closeHour: 19, staff: 4, position: { x: 10, z: -8 } },
  'lofts-bookshop': { id: 'lofts-bookshop', label: 'Lofts Bookshop', type: 'shop', district: 'east-lofts', openHour: 9, closeHour: 19, staff: 3, position: { x: 128, z: -58 } },
  'harborline-dock-office': { id: 'harborline-dock-office', label: 'Harborline Dock Office', type: 'office', district: 'harborline', openHour: 6, closeHour: 16, staff: 12, position: { x: 300, z: -200 } },
});

/** Find businesses in a district. */
export function businessesInDistrict(districtId) {
  return Object.values(BUSINESSES).filter((b) => b.district === districtId);
}

/** Find a business by id. */
export function findBusiness(id) {
  return BUSINESSES[id] || null;
}

/** Is a business open at a given hour (0..23)? */
export function isOpen(businessId, hour) {
  const b = findBusiness(businessId);
  if (!b) return false;
  const h = Math.max(0, Math.min(23, Math.floor(hour)));
  return h >= b.openHour && h < b.closeHour;
}

/** Businesses open at a given hour. */
export function openBusinesses(hour) {
  return Object.values(BUSINESSES).filter((b) => isOpen(b.id, hour));
}

/** All business ids. */
export function businessIds() {
  return Object.keys(BUSINESSES);
}
