// Shared read-only compatibility helper. Keep the apartment and storefront
// modules independent of the property transaction API.
import { readSlice } from './life-save.js';

export const PROPERTY_SLICE = 'propertyEmpire';
export const HARBOR_LOFT_UNIT = 'harbor-row-loft';
export const propertyDay = day => Number.isSafeInteger(day) && day >= 1;
export const propertyCash = cash => Number.isSafeInteger(cash) && cash >= 0;

export function readPropertyDeed(save, id) {
  const deeds = readSlice(save, PROPERTY_SLICE).deeds;
  if (!deeds || Array.isArray(deeds) || !Object.hasOwn(deeds, id)) return null;
  const row = deeds[id];
  if (!row || !['vacant','home','rent'].includes(row.mode) ||
      !propertyDay(row.purchaseDay) || !propertyDay(row.lastActionDay) ||
      !propertyDay(row.paidThrough) || row.lastActionDay < row.purchaseDay ||
      row.paidThrough < row.purchaseDay || row.paidThrough > row.lastActionDay) return null;
  return {
    purchaseDay:row.purchaseDay, lastActionDay:row.lastActionDay,
    mode:row.mode, paidThrough:row.paidThrough,
    lifetime:propertyCash(row.lifetime)?row.lifetime:0,
  };
}
