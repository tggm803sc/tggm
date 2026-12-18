/** Curated, stable wardrobe IDs. Saves store IDs, never colors or meshes. */
const options = rows => Object.freeze(rows.map(([id, label, color, trim]) =>
  Object.freeze({ id, label, color, trim })));

export const DRIP_CATALOG = Object.freeze({
  top: options([
    ['original', 'Original jacket'],
    ['chester-hoodie', 'Chester hoodie', '#606a45', '#e7ddae'],
    ['night-hoodie', 'Midnight hoodie', '#484170', '#e5b7f2'],
    ['808-bomber', 'Studio 808 bomber', '#55283d', '#fa8a57'],
    ['uptown-varsity', 'Uptown varsity', '#274d62', '#e1c88e'],
    ['tgg-active-training', 'TGG Active training top', '#163e46', '#83ffdd'],
    ['tgg-active-finisher', 'TGG Active finisher top', '#211732', '#ffab55'],
  ]),
  chain: options([
    ['none', 'No chain'],
    ['gold-rope', 'Gold rope', '#ecc56d'],
    ['silver-link', 'Silver pendant', '#cbd6de'],
  ]),
  sneakers: options([
    ['original', 'Original kicks'],
    ['uptown-hi', 'Uptown highs', '#7b3139', '#f5e3c7'],
    ['808-trainers', '808 trainers', '#2e6562', '#b9e7dd'],
    ['court-ivory', 'Court ivory', '#efddad', '#6a4655'],
    ['tgg-active-trainers', 'TGG Active trainers', '#54ccb8', '#172a44'],
    ['tgg-active-finisher-shoes', 'TGG Active finisher trainers', '#ed8e52', '#211732'],
  ]),
  hat: options([
    ['none', 'No hat'],
    ['chester-cap', 'Chester cap', '#2b5143', '#f2d480'],
    ['808-beanie', 'Studio 808 beanie', '#733e52', '#f5d69a'],
  ]),
  hair: options([
    ['original', 'Original crop'],
    ['wave-fade', 'Wave fade'],
    ['textured-crop', 'Textured coils'],
    ['short-locs', 'Short locs'],
  ]),
  hairColor: options([
    ['original', 'Original color'],
    ['jet', 'Jet black', '#21191a'],
    ['mahogany', 'Mahogany', '#622c23'],
    ['copper', 'Copper', '#bd693a'],
    ['silver', 'Silver', '#c2bec5'],
  ]),
});

export const DRIP_LABELS = Object.freeze({
  top: 'Hoodies & jackets', chain: 'Chains', sneakers: 'Sneakers',
  hat: 'Hats', hair: 'Hairstyle', hairColor: 'Hair color',
});

export function normalizeDrip(raw) {
  return Object.fromEntries(Object.entries(DRIP_CATALOG).map(([slot, rows]) =>
    [slot, rows.find(row => row.id === raw?.[slot])?.id ?? rows[0].id]));
}

export function resolveDrip(raw) {
  const ids = normalizeDrip(raw);
  return Object.fromEntries(Object.entries(DRIP_CATALOG).map(([slot, rows]) =>
    [slot, rows.find(row => row.id === ids[slot])]));
}
