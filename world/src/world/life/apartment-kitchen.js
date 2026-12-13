import { readApartment } from './apartments.js';
import { eatChesterGrocery } from './chester-market.js';

const INGREDIENTS = 'market-grocery-bag';

export function cookApartmentMeal(save) {
  const apartment = readApartment(save);
  if (apartment.lease?.unitId !== '2b' || !apartment.keys) {
    return { ok: false, save, reason: 'Collect your Unit 2B keys first.' };
  }
  if (!apartment.movedIn.includes('kitchen')) {
    return { ok: false, save, reason: 'Set up the kitchen before cooking.' };
  }
  // The existing inventory transaction checks fullness, consumes one owned
  // bag and writes the resulting needs together. Never debit the wallet here.
  const meal = eatChesterGrocery(save, INGREDIENTS);
  if (!meal.ok) return meal.reason === 'You do not have that item.'
    ? { ...meal, reason: 'Bring a bag of groceries from Chester Market to cook here.' }
    : meal;
  return { ...meal, line: 'Cooked a meal at home · used one grocery bag.' };
}
