/** Original, stable appearance IDs consumed by both the creator and wardrobe. */
const cat = rows => Object.freeze(rows.map(([id,label,color,trim]) => Object.freeze({id,label,color,trim})));
export const BARBER_HAIR = cat([
  ['original','Original hair'],['temp-fade','Temple fade'],['taper-fade','Taper fade'],
  ['high-top-locs','High-top locs'],['shoulder-twists','Shoulder-length twists'],
  ['cornrows','Cornrows'],['box-braids','Box braids'],['sponge-curls','Sponge curls'],
  ['wave-fade','360 waves'],['afro','Afro'],['ponytail','Layered ponytail'],
  ['textured-crop','Textured coils'],['short-locs','Short locs'],
]);
export const CREATOR_HAIR = Object.freeze([
  ['temp-fade','Temple Fade','fade'],['taper-fade','Taper Fade','fade'],['high-top-locs','High-top Locs','locs'],
  ['shoulder-twists','Shoulder Twists','twist'],['sponge-curls','Sponge Curls','curls'],['afro','Afro','curls'],
].map(([id,label,shape])=>Object.freeze({id,label,shape})));
export const BARBER_TRIM = cat([
  ['none','No accent'],['copper-tips','Copper tips','#b97849'],['honey-tips','Honey tips','#d7a368'],
  ['ash-tips','Ash tips','#acafb5'],['deep-plum-tips','Plum tips','#6b3758'],
]);
export const BARBER_BEARD = cat([
  ['original','Use face setting'],['clean','Clean shave'],['stubble','Stubble'],['goatee','Tight goatee'],
  ['mustache','Mustache'],['chin-strap','Chin strap'],['short-beard','Lined short beard'],
  ['full-beard','Full shaped beard'],['designer-stubble','Designer stubble'],
]);
const inkNone = ['none','None'];
export const INK_OPTIONS = Object.freeze({
  inkLeft: cat([inkNone,['signal-band','Signal band'],['stackhouse-rays','Stackhouse rays']]),
  inkRight: cat([inkNone,['signal-band','Signal band'],['laurel-line','Laurel line']]),
  inkNeck: cat([inkNone,['north-star','North star'],['signal-band','Signal band']]),
  inkChest: cat([inkNone,['uptown-crown','Uptown crown'],['laurel-line','Laurel line']]),
  inkFit: cat([['covered','Current outfit'],['ink-tank','Open-collar tank (Studio 2026 only)']]),
});

const STYLE_ALIASES = Object.freeze({
  'wave-fade':'waves',braids:'box-braids','textured-crop':'sponge-curls','short-locs':'short-locs',
});
const ENHANCED = new Set(['temp-fade','taper-fade','high-top-locs','shoulder-twists','cornrows','box-braids','sponge-curls','waves','afro','short-locs','ponytail']);
export function enhancedHairId(id) {
  const mapped=Object.hasOwn(STYLE_ALIASES,id)?STYLE_ALIASES[id]:id;
  return ENHANCED.has(mapped)?mapped:null;
}
