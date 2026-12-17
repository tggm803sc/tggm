/** TGG Boutique. Court and music progress use existing career records; the shop
 * stores only equipped item IDs. No second wallet, purchase, or reward claim. */
import { readMusic } from './releases.js';
import { readVideoDrops, VIDEO_OUTFIT_SCORE } from './surreal-video.js';

const item = (id, name, slot, color, trim, rep, clout, description, video = null) =>
  Object.freeze({ id, name, slot, color, trim, rep, clout, description, ...(video ? { video } : {}) });

export const TGG_BOUTIQUE_CATALOG = Object.freeze([
  item('chester-court-lows', 'Chester Court Lows', 'sneakers', '#087d73', '#dbff98', 2, 0, 'Teal leather with a bright lime sole. Earned on the blacktop.'),
  item('west-end-crew-jacket', 'West End Crew Jacket', 'apparel', '#ad3621', '#ffd39a', 3, 0, 'Clay red with warm gold crew trim.'),
  item('eighty-eight-ones', '808 Headliner Ones', 'sneakers', '#6037af', '#ffdb66', 6, 1, 'Deep violet and studio gold. A crossover drop for players with a record out.'),
  item('tgg-headliner-jacket', 'TGG Headliner Jacket', 'apparel', '#1a355b', '#78d8ff', 8, 2, 'Midnight blue with icy trim. Two releases make this one a label exclusive.'),
  item('neon-highway-bomber', 'Neon Highway Bomber', 'apparel', '#6d1b71', '#ffd98d', 0, 0,
    'Berry-purple satin with sunlit gold piping. From the floating highway shoot.', 'Floating Neon Highway'),
  item('zero-gravity-high-tops', 'Zero-Gravity High Tops', 'sneakers', '#29729c', '#e1f8ff', 0, 0,
    'Orbital-blue uppers with an ice-white sole. Pulled from the turntable set.', 'Zero-Gravity Turntable Arena'),
]);

const SLOTS = Object.freeze(['sneakers', 'apparel']);
const itemWithId = (id) => TGG_BOUTIQUE_CATALOG.find((drop) => drop.id === id);
const qualifies = (drop, rep, clout, videoDrops) =>
  drop.video ? videoDrops.has(drop.id) : rep >= drop.rep && clout >= drop.clout;
const nonNegative = (n) => typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;

/** Only distinct public masters count as label clout. A session, demo, or deal
 * signature alone is not a release; independent releases count too. */
export function streetballLabelClout(save) {
  return new Set(readMusic(save).tracks
    .filter((track) => track.status === 'released' && track.release)
    .map((track) => track.id)).size;
}

export function readStreetballMerch(save) {
  const rep = nonNegative(save?.world?.streetball?.rep);
  const clout = streetballLabelClout(save);
  const videoDrops = readVideoDrops(save);
  const equipped = { sneakers: null, apparel: null };
  for (const slot of SLOTS) {
    const drop = itemWithId(save?.world?.streetballMerch?.equipped?.[slot]);
    if (drop?.slot === slot && qualifies(drop, rep, clout, videoDrops)) equipped[slot] = drop.id;
  }
  const items = TGG_BOUTIQUE_CATALOG.map((drop) => ({
    ...drop,
    unlocked: qualifies(drop, rep, clout, videoDrops),
    equipped: equipped[drop.slot] === drop.id,
    ...(drop.video ? { unlockHint: `Keep the ${drop.video} music video with a score of ${VIDEO_OUTFIT_SCORE}% or better.` } : {}),
  }));
  return { rep, clout, items, equipped };
}

function setEquipment(save, equipped) {
  return { ...save, world: { ...save.world, streetballMerch: { equipped } } };
}

export function equipStreetballGear(save, id) {
  const state = readStreetballMerch(save);
  const drop = state.items.find((entry) => entry.id === id);
  if (!drop) return { ok: false, save, message: 'That drop is not in the TGG Boutique.' };
  if (!drop.unlocked) return { ok: false, save, message: drop.unlockHint || 'Earn more court rep or label clout for that drop.' };
  return {
    ok: true,
    save: drop.equipped ? save : setEquipment(save, { ...state.equipped, [drop.slot]: id }),
    message: drop.equipped ? `${drop.name} is already equipped.` : `Equipped ${drop.name}.`,
  };
}

export function unequipStreetballGear(save, slot) {
  if (!SLOTS.includes(slot)) return { ok: false, save, message: 'That is not a boutique equipment slot.' };
  const state = readStreetballMerch(save);
  return {
    ok: true,
    save: state.equipped[slot] ? setEquipment(save, { ...state.equipped, [slot]: null }) : save,
    message: `Restored your original ${slot === 'sneakers' ? 'sneakers' : 'outfit'}.`,
  };
}

/** Runtime wardrobe only. Never overwrite profile.avatar or an Avatar Studio look. */
export function withStreetballGearAppearance(avatar, save) {
  const { equipped } = readStreetballMerch(save);
  const sneaker = itemWithId(equipped.sneakers);
  const apparel = itemWithId(equipped.apparel);
  const { streetballGear: _ignored, ...look } = avatar || {};
  if (!sneaker && !apparel) return look;
  return {
    ...look,
    streetballGear: {
      sneakerColor: sneaker?.color,
      soleColor: sneaker?.trim,
      jacketColor: apparel?.color,
      jacketTrim: apparel?.trim,
    },
  };
}
