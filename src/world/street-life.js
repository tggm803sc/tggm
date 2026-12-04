import { DISTRICT_LANDMARKS } from './data/district.js';

/**
 * TGG World — street life.
 *
 * Who is out on the block, at what hour, in what weather. Pure data + pure
 * maths so the city layer can render it and the tests can inspect it without a
 * renderer: the mesh layer reads this plan, it never invents its own crowd.
 *
 * Hotspots are anchored to the landmark entrances in `data/district.js`, and
 * every placement uses the same outward-normal rule as the booking queues, so
 * a vendor cannot end up inside a wall or standing in the road.
 */

/** Per-profile ceilings. A phone draws a quieter street than a desktop. */
export const STREET_LIFE_QUALITY = {
  pc: { actors: 36, props: 28, practicals: 5 },
  mobile: { actors: 16, props: 14, practicals: 2 },
};

/**
 * Authored roles. `hours` may wrap midnight (`start > end` means overnight).
 * `prop` is street furniture that belongs to the worker, not to the corner.
 */
export const STREET_ROLES = {
  vendor: {
    label: 'Night-market vendor',
    hours: { start: 17, end: 3 },
    prop: 'cart',
    propLit: true,
    coat: '#4a2a20',
  },
  busker: {
    label: 'Busker',
    hours: { start: 16, end: 2 },
    prop: 'amp',
    propLit: false,
    coat: '#3a2d50',
  },
  bouncer: {
    label: 'Door staff',
    hours: { start: 19, end: 3 },
    prop: 'rope',
    propLit: false,
    coat: '#1a1d24',
  },
  promoter: {
    label: 'Flyer crew',
    hours: { start: 15, end: 23 },
    prop: 'flyers',
    propLit: false,
    coat: '#5a2c39',
  },
  courier: {
    label: 'Courier',
    hours: { start: 7, end: 22 },
    prop: 'bike',
    propLit: false,
    coat: '#283b35',
  },
  barista: {
    label: 'Barista on break',
    hours: { start: 7, end: 16 },
    prop: 'cup',
    propLit: false,
    coat: '#6a4a2c',
  },
  cleaner: {
    label: 'Street sweeper',
    hours: { start: 4, end: 8 },
    prop: 'broom',
    propLit: false,
    coat: '#3d3f4a',
  },
  flower: {
    label: 'Flower seller',
    hours: { start: 8, end: 19 },
    prop: 'buckets',
    propLit: false,
    coat: '#4a2424',
  },
  news: {
    label: 'Newsstand',
    hours: { start: 6, end: 20 },
    prop: 'stand',
    propLit: true,
    coat: '#2c3b4a',
  },
  taxi: {
    label: 'Waiting on a cab',
    hours: { start: 18, end: 2 },
    prop: 'none',
    propLit: false,
    coat: '#22252d',
  },
};

/**
 * Corners the street is authored around. `slots` are worker groups; `fittings`
 * are furniture that stays whether or not anyone is working.
 */
export const STREET_HOTSPOTS = [
  {
    id: 'neon-forecourt',
    landmarkId: 'neon-room',
    label: 'Neon Room forecourt',
    neon: '#ff5f8f',
    slots: [
      { role: 'bouncer', count: 1, offset: 2.8 },
      { role: 'promoter', count: 2, offset: 3.4 },
      { role: 'taxi', count: 1, offset: 4.0 },
    ],
    fittings: [
      { kind: 'bollard', offset: 3.9, along: -3.4 },
      { kind: 'bollard', offset: 3.9, along: 5.2 },
      { kind: 'sign', offset: 3.6, along: 1.4, lit: true },
    ],
  },
  {
    id: 'current-corner',
    landmarkId: 'the-current',
    label: 'The Current corner',
    neon: '#7cf6c9',
    slots: [
      { role: 'news', count: 1, offset: 3.0 },
      { role: 'courier', count: 1, offset: 3.8 },
    ],
    fittings: [
      { kind: 'bench', offset: 3.7, along: -3.4, rotationY: 0 },
      { kind: 'hydrant', offset: 3.9, along: 4.1 },
    ],
  },
  {
    id: 'vault-steps',
    landmarkId: 'the-vault',
    label: 'The Vault steps',
    neon: '#f0c94a',
    slots: [
      { role: 'bouncer', count: 1, offset: 2.9 },
      { role: 'barista', count: 1, offset: 3.9 },
    ],
    fittings: [
      { kind: 'planter', offset: 3.8, along: -2.6 },
      { kind: 'planter', offset: 3.8, along: 2.6 },
    ],
  },
  {
    id: 'harborline-walk',
    landmarkId: 'harborline',
    label: 'Harborline walk',
    neon: '#ffd7a2',
    slots: [
      { role: 'courier', count: 2, offset: 3.2 },
      { role: 'vendor', count: 1, offset: 3.4 },
    ],
    fittings: [
      { kind: 'bollard', offset: 4.0, along: -4.4 },
      { kind: 'bench', offset: 3.7, along: 3.2 },
    ],
  },
  {
    id: 'depot-gate',
    landmarkId: 'west-depot',
    label: 'West Depot gate',
    neon: '#9db4d4',
    slots: [
      { role: 'cleaner', count: 2, offset: 3.4 },
      { role: 'courier', count: 1, offset: 4.0 },
    ],
    fittings: [
      { kind: 'bollard', offset: 3.9, along: -2.2 },
      { kind: 'bollard', offset: 3.9, along: 2.2 },
    ],
  },
  {
    id: 'vega-marquee',
    landmarkId: 'vega-casting',
    label: 'Vega Casting marquee',
    neon: '#f0a35e',
    slots: [
      { role: 'promoter', count: 1, offset: 3.2 },
      { role: 'barista', count: 1, offset: 3.9 },
      { role: 'taxi', count: 1, offset: 2.6 },
    ],
    fittings: [
      { kind: 'sign', offset: 3.7, along: -2.8, lit: true },
      { kind: 'planter', offset: 3.8, along: 2.4 },
    ],
  },
  {
    id: 'salon-corner',
    landmarkId: 'nadine-salon',
    label: 'Salon corner',
    neon: '#c79a86',
    slots: [
      { role: 'flower', count: 1, offset: 3.1 },
      { role: 'busker', count: 1, offset: 3.9 },
    ],
    fittings: [
      { kind: 'bench', offset: 3.7, along: -2.0 },
      { kind: 'hydrant', offset: 3.9, along: 3.0 },
    ],
  },
  {
    id: 'studio-row-step',
    landmarkId: 'studio-808',
    label: 'Studio Row step',
    neon: '#ffd7a2',
    slots: [
      { role: 'courier', count: 1, offset: 3.0 },
      { role: 'cleaner', count: 1, offset: 3.8 },
    ],
    fittings: [
      { kind: 'planter', offset: 3.8, along: -2.4 },
      { kind: 'bollard', offset: 3.9, along: 2.6 },
    ],
  },
  {
    id: 'festival-gate',
    landmarkId: 'meridian-festival',
    label: 'Festival gate',
    neon: '#ff8fb4',
    slots: [
      { role: 'vendor', count: 2, offset: 3.2 },
      { role: 'promoter', count: 2, offset: 3.9 },
      { role: 'busker', count: 1, offset: 2.8 },
    ],
    fittings: [
      { kind: 'sign', offset: 3.8, along: -5.0, lit: true },
      { kind: 'sign', offset: 3.8, along: 5.0, lit: true },
    ],
  },
  {
    id: 'crown-queue',
    landmarkId: 'the-crown',
    label: 'Crown queue',
    neon: '#ff5f8f',
    slots: [
      { role: 'bouncer', count: 2, offset: 2.9 },
      { role: 'promoter', count: 2, offset: 3.7 },
    ],
    fittings: [
      { kind: 'rope', offset: 3.6, along: -1.2 },
      { kind: 'rope', offset: 3.6, along: 1.2 },
    ],
  },
];

function wrapHour(hour) {
  const value = Number(hour);
  if (!Number.isFinite(value)) return 0;
  return ((value % 24) + 24) % 24;
}

function round(value, places = 3) {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

/** Overnight shifts wrap past midnight. */
export function roleOnShift(role, hour) {
  if (!role?.hours) return false;
  const { start, end } = role.hours;
  const h = wrapHour(hour);
  return start <= end ? h >= start && h < end : h >= start || h < end;
}

/**
 * Hotspots resolved against the real district landmarks. A hotspot whose
 * landmark is absent is dropped rather than placed by guesswork.
 */
export function streetHotspots() {
  const byId = new Map(DISTRICT_LANDMARKS.map((landmark) => [landmark.id, landmark]));
  return STREET_HOTSPOTS
    .map((hotspot) => {
      const landmark = byId.get(hotspot.landmarkId);
      if (!landmark?.entrance) return null;
      const { entrance } = landmark;
      const onXFace = Math.abs(entrance.x) >= Math.abs(entrance.z);
      const outward = onXFace ? -Math.sign(entrance.x || 1) : -1;
      return { ...hotspot, entrance, onXFace, outward };
    })
    .filter(Boolean);
}

/**
 * A point on the pavement outside a hotspot: `offset` metres out from the door,
 * `along` metres down the facade. Matches the booking-queue geometry.
 */
export function pavementPoint(hotspot, { offset = 3, along = 0 } = {}) {
  const { entrance, onXFace, outward } = hotspot;
  const x = entrance.x + (onXFace ? outward * offset : along);
  const z = entrance.z + (onXFace ? along : outward * offset);
  return {
    x: round(x),
    z: round(z),
    heading: round(Math.atan2(entrance.x - x, entrance.z - z)),
  };
}

/** Stable jitter so a corner looks the same on every reload at the same hour. */
function jitter(key, index) {
  let hash = 2166136261;
  const text = `${key}:${index}`;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 1000) / 1000;
}

/**
 * The street at one moment.
 *
 * @returns {{
 *   districtId: string, hour: number, mode: 'night'|'dusk'|'day', night: boolean,
 *   wetness: number, sheltered: boolean, quality: string,
 *   budget: {actors:number, props:number, practicals:number},
 *   hotspots: object[], actors: object[], props: object[], practicals: object[],
 *   counts: {actors:number, props:number, practicals:number, corners:number},
 *   signature: string,
 * }}
 */
export function streetLifeAt({
  hour = 22,
  day = 1,
  weather = null,
  quality = 'pc',
  districtId = 'midtown',
} = {}) {
  const h = wrapHour(hour);
  const budget = STREET_LIFE_QUALITY[quality] || STREET_LIFE_QUALITY.pc;
  const rain = Math.max(0, Math.min(1, Number(weather?.rain) || 0));
  const sheltered = rain >= 0.35;
  const night = h >= 17 || h < 6;
  const mode = h >= 20 || h < 5.5 ? 'night' : h >= 17 ? 'dusk' : 'day';
  const hotspots = streetHotspots();

  const actors = [];
  // Worker-owned props come first: a cart or an amp is what makes a corner
  // readable, and it must survive the profile budget ahead of a spare bollard.
  const roleProps = [];
  const fittings = [];
  const practicals = [];

  hotspots.forEach((hotspot) => {
    if (night) {
      practicals.push({
        hotspotId: hotspot.id,
        label: hotspot.label,
        color: hotspot.neon,
        x: round(hotspot.entrance.x),
        z: round(hotspot.entrance.z),
      });
    }
    (hotspot.fittings || []).forEach((fitting, index) => {
      const point = pavementPoint(hotspot, fitting);
      fittings.push({
        id: `${hotspot.id}-${fitting.kind}-${index}`,
        kind: fitting.kind,
        hotspotId: hotspot.id,
        x: point.x,
        z: point.z,
        rotationY: fitting.rotationY ?? point.heading,
        lit: Boolean(fitting.lit) && night,
      });
    });

    hotspot.slots.forEach((slot, slotIndex) => {
      const role = STREET_ROLES[slot.role];
      if (!role || !roleOnShift(role, h)) return;
      // Rain thins a corner: people stand closer to the door, not in the open.
      const count = sheltered ? Math.max(1, Math.ceil(slot.count / 2)) : slot.count;
      for (let index = 0; index < count; index += 1) {
        const spread = (index - (count - 1) / 2) * 0.9;
        const along = spread + (jitter(`${hotspot.id}:${slotIndex}`, index) - 0.5) * 0.5;
        const point = pavementPoint(hotspot, { offset: sheltered ? 1.7 : slot.offset, along });
        actors.push({
          id: `${hotspot.id}:${slot.role}:${index}`,
          hotspotId: hotspot.id,
          role: slot.role,
          label: role.label,
          coat: role.coat,
          x: point.x,
          z: point.z,
          heading: point.heading,
          shelter: sheltered,
        });
      }
    });
  });

  // A worker's own furniture stands where the worker stands, so it is as safe
  // as the actor and never stacks every cart on one pavement tile.
  actors.forEach((actor) => {
    const role = STREET_ROLES[actor.role];
    if (!role?.prop || role.prop === 'none') return;
    roleProps.push({
      id: `prop:${actor.id}`,
      kind: role.prop,
      hotspotId: actor.hotspotId,
      x: actor.x,
      z: actor.z,
      rotationY: actor.heading,
      lit: Boolean(role.propLit) && night,
    });
  });

  const cappedActors = actors.slice(0, budget.actors);
  const cappedProps = [...roleProps, ...fittings].slice(0, budget.props);
  const cappedPracticals = practicals.slice(0, budget.practicals);

  return {
    districtId,
    day,
    hour: h,
    mode,
    night,
    wetness: round(rain),
    sheltered,
    quality,
    budget,
    hotspots: hotspots.map(({ id, label, neon }) => ({ id, label, neon })),
    actors: cappedActors,
    props: cappedProps,
    practicals: cappedPracticals,
    counts: {
      actors: cappedActors.length,
      props: cappedProps.length,
      practicals: cappedPracticals.length,
      corners: hotspots.length,
    },
    signature: [
      districtId,
      round(h * 4) / 4,
      sheltered ? 'sheltered' : 'open',
      quality,
      cappedActors.map((actor) => actor.id).join(','),
    ].join('|'),
  };
}

/** One line for the HUD or a debug readout. */
export function streetLifeSummary(plan) {
  if (!plan?.counts) return 'No street life.';
  const { actors, props, practicals, corners } = plan.counts;
  const weather = plan.sheltered ? 'sheltering' : 'open street';
  return `${corners} corners · ${actors} out · ${props} props · ${practicals} practicals · ${weather}`;
}



/**
 * Deterministic short sidewalk stroll for an ambient actor. The actor stays
 * within a small frontage-side envelope around its authored pavement point;
 * no road crossing or random per-frame wandering is introduced.
 */
export function streetActorMotion(actor, elapsedSeconds = 0, index = 0) {
  const time = Number.isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) : 0;
  const phase = time * 0.42 + index * 2.399963229728653;
  const offset = Math.sin(phase) * 0.62;
  const direction = Math.cos(phase) >= 0 ? 1 : -1;
  const tangentX = Math.cos(actor.heading || 0);
  const tangentZ = -Math.sin(actor.heading || 0);
  const x = actor.x + tangentX * offset;
  const z = actor.z + tangentZ * offset;
  return {
    x: round(x),
    z: round(z),
    heading: round(Math.atan2(tangentX * direction, tangentZ * direction)),
    lift: round(0.018 + Math.abs(Math.sin(phase * 2)) * 0.018),
  };
}
