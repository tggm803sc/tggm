/** Buyable TGG pieces; dimensions are in metres and include all geometry.
 * Wall and ceiling samples are freestanding decor, not structural edits. */
export const TGG_BUILD_CATEGORIES = Object.freeze([
  'Comfort', 'Surfaces', 'Electronics & Studio 808', 'Appliances', 'Decor & Plants', 'Walls & Floors',
]);
export const SPECTRUM_ROUTER = 'tgg-build-spectrum-fiber-router';
const C = TGG_BUILD_CATEGORIES;
const item = (key, label, group, w, d, h, price, color, seatY) => Object.freeze({
  id: 'tgg-build-' + key, shape: 'tgg-' + key, label, category: C[group], w, d, h, price, color,
  ...(seatY === undefined ? {} : { seatY }),
});
export const TGG_BUILD_CATALOG = Object.freeze([
  item('sectional', 'Left-chaise sectional', 0, 1.78, 1.10, .89, 420, 0x527372, .46),
  item('recliner', 'Leather-style recliner', 0, .82, .94, 1.02, 250, 0x72513c, .47),
  item('bed', 'Twin platform bed', 0, 1.02, 1.89, .98, 315, 0x617d92),
  item('dining-chair', 'Spindle-back dining chair', 0, .49, .52, .87, 75, 0x986b46, .45),
  item('patio-chair', 'Slatted patio chair', 0, .58, .64, .81, 70, 0x758688, .43),
  item('coffee-table', 'Oval coffee table', 1, 1.04, .58, .43, 110, 0xa67952),
  item('dining-table', 'Drop-leaf dining table', 1, 1.24, .74, .75, 165, 0x8a5d41),
  item('counter', 'Kitchen base counter', 1, .72, .61, .90, 145, 0xa19382),
  item('island', 'Stone-top kitchen island', 1, 1.33, .72, .92, 260, 0x616c70),
  item('desk', 'Producer desk', 1, 1.28, .62, .79, 155, 0x775949),
  item('shelves', 'Display shelves', 1, .83, .37, 1.63, 120, 0x966a4f),
  item('console', 'Studio 808 mixing console', 2, 1.36, .69, .94, 410, 0x4c505b),
  item('pads', 'MPC-style sampler station', 2, .58, .46, .86, 175, 0x69706e),
  item('booth', 'Two-panel vocal booth', 2, .93, .72, 1.97, 410, 0x4b566d),
  item('turntable', 'Vinyl player console', 2, .74, .50, .87, 180, 0x7f5641),
  item('spectrum-fiber-router', 'TGG Spectrum Fiber Router & Modem', 2, .42, .35, .89, 128, 0x263d55),
  item('speakers', 'Pair of floor speakers', 2, .83, .35, .87, 170, 0x444951),
  item('fridge', 'Full-size brushed fridge', 3, .67, .67, 1.72, 310, 0xb8bdc2),
  item('stove', 'Four-burner oven range', 3, .61, .63, .94, 230, 0x535b61),
  item('microwave', 'Microwave trolley', 3, .58, .46, 1.04, 115, 0x6a727b),
  item('sink', 'Sink and vanity', 3, .68, .51, 1.10, 170, 0x7a9191),
  item('shower', 'Corner shower enclosure', 3, .86, .86, 1.98, 295, 0x92aea9),
  item('toilet', 'Ceramic toilet', 3, .47, .69, .80, 120, 0xe1ded1),
  item('plaque', 'Gold record display stand', 4, .48, .30, .82, 90, 0xae874f),
  item('neon', 'Neon waveform stand', 4, .74, .31, 1.08, 108, 0x72d4e8),
  item('fan', 'Ceiling fan display stand', 4, 1.02, 1.02, 1.93, 95, 0x847364),
  item('plant', 'Rubber plant in ceramic planter', 4, .53, .53, .96, 70, 0xab7154),
  item('curtains', 'Pleated linen curtain stand', 4, 1.02, .30, 1.85, 76, 0xa45f4c),
  item('door', 'Panel door preview frame', 5, .89, .27, 1.98, 94, 0xa47448),
  item('window', 'Sash window preview frame', 5, .86, .27, 1.48, 105, 0xc4b793),
]);
