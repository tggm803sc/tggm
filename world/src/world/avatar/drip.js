import { BARBER_HAIR, BARBER_TRIM, BARBER_BEARD, INK_OPTIONS } from './grooming.js';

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
    ['808-tee', '808 studio tee', '#6d3033', '#f6d7a7'],
    ['chester-overshirt', 'Chester overshirt', '#48445a', '#abcee4'],
  ]),
  bottom: options([
    ['original', 'Original denim'],
    ['chester-cargo', 'Chester utility cargo', '#5b5844', '#a29a77'],
    ['night-cargo', 'Midnight utility cargo', '#46445a', '#b5aacb'],
    ['uptown-shorts', 'Uptown court shorts', '#324656', '#9dd3d8'],
  ]),
  chain: options([
    ['none', 'No chain'],
    ['gold-rope', 'Gold rope', '#ecc56d'],
    ['silver-link', 'Silver pendant', '#cbd6de'],
    ['gold-cuban', 'Gold Cuban link', '#efa639', '#fff3c6'],
    ['silver-cuban', 'Silver Cuban link', '#bfcbd3', '#f8fbff'],
  ]),
  sneakers: options([
    ['original', 'Original kicks'],
    ['uptown-hi', 'Uptown highs', '#7b3139', '#f5e3c7'],
    ['808-trainers', '808 trainers', '#2e6562', '#b9e7dd'],
    ['court-ivory', 'Court ivory', '#efddad', '#6a4655'],
    ['808-ember', 'TGG 808 Ember', '#a83e28', '#f2e4be'],
    ['808-deep-water', 'TGG 808 Deep Water', '#263b58', '#85dbc5'],
  ]),
  watch: options([
    ['none', 'No watch'],
    ['808-digital', '808 digital watch', '#9ea4a6', '#3abfa8'],
    ['gold-studio-watch', 'Studio gold watch', '#dea743', '#17282b'],
  ]),
  shades: options([
    ['none', 'No shades'],
    ['square-shades', 'Black square shades', '#231f22', '#373b4e'],
    ['amber-shades', 'Amber frame shades', '#b76a37', '#624135'],
  ]),
  headphones: options([
    ['none', 'No headphones'],
    ['808-monitors', 'Studio 808 headphones', '#3e465b', '#53bfb1'],
    ['uptown-headphones', 'Uptown headphones', '#743536', '#edbc71'],
  ]),
  hat: options([
    ['none', 'No hat'],
    ['chester-cap', 'Chester cap', '#2b5143', '#f2d480'],
    ['808-beanie', 'Studio 808 beanie', '#733e52', '#f5d69a'],
  ]),
  hair: BARBER_HAIR,
  hairTrim: BARBER_TRIM,
  beard: BARBER_BEARD,
  ...INK_OPTIONS,
  hairColor: options([
    ['original', 'Original color'],
    ['jet', 'Jet black', '#21191a'],
    ['mahogany', 'Mahogany', '#622c23'],
    ['copper', 'Copper', '#bd693a'],
    ['silver', 'Silver', '#c2bec5'],
  ]),
});

export const DRIP_LABELS = Object.freeze({
  top: 'Tops, hoodies & jackets', bottom: 'Cargo & shorts', chain: 'Chains', sneakers: 'Sneakers',
  watch: 'Watches', shades: 'Shades', headphones: 'Headphones',
  hat: 'Hats', hair: 'Hairstyle', hairColor: 'Hair color',
  hairTrim: 'Hair tip color', beard: 'Barber trims',
  inkLeft: 'Ink · left arm (exposed)', inkRight: 'Ink · right arm (exposed)', inkNeck: 'Ink · neck',
  inkChest: 'Ink · chest (exposed)', inkFit: 'Ink outfit',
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
