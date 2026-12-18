/**
 * TGG World — the way into the game.
 *
 * The entry used to be a mission: a new career was created and handed straight
 * to Deadline at Gate 9, so the world, the district and the personal car were
 * only ever reachable *after* a cargo run. This module separates the two.
 *
 * `world.entry` records where the player is: a new life at the family home, free
 * roam in the city, or the original Meridian campaign. A save with no entry
 * block is a career from before this existed — those players were in the
 * campaign, so that is what they are read as, and the recovery menu can lift
 * them out of it without touching their money or progress.
 *
 * Everything here is pure save math: no DOM, no THREE, no storage.
 */

import { canPurchase, purchaseVehicle, vehiclePrice, MOTORS_GARAGE_CAP } from './dealership.js';
import { MOTORS_CLASSES, MOTORS_ID, MOTORS_IDS } from './game/motors-archetypes.js';

/** The signature origin. Every field can be overridden in the creator. */
export const ORIGIN_DEFAULT = Object.freeze({
  country: 'United States',
  state: 'South Carolina',
  county: 'Chester County',
  hometown: 'Chester',
  neighborhood: 'Downtown Chester',
  destination: 'Charlotte',
  destinationState: 'North Carolina',
  background: 'leaving-home',
  careerId: 'music-producer',
});

/** Where a new life can begin. Only the city is built; the rest are named. */
export const STARTING_STAGES = Object.freeze([
  { id: 'family-home', label: 'Family home · Chester', blurb: 'Moving day, with everything you own in two bags.', built: true },
  { id: 'first-apartment', label: 'First apartment · Charlotte', blurb: 'The keys are yours and the room is empty.', built: false },
  { id: 'college', label: 'College dormitory', blurb: 'A shared room and a borrowed desk.', built: false },
  { id: 'established', label: 'Established household', blurb: 'You already have a place and a routine.', built: false },
  { id: 'school', label: 'Still in school', blurb: 'Elementary, middle or high school.', built: false },
]);

/**
 * The personal vehicle catalogue.
 *
 * `id` doubles as the runtime vehicle id, so a chosen car is the car that
 * spawns. All ten classes are drivable, including the motorcycle, which has its
 * own two-wheel body rather than borrowing a car silhouette.
 */
export const VEHICLE_CATALOG = Object.freeze([
  {
    id: 'family-sedan',
    name: 'Meridian Horizon',
    klass: 'Family sedan',
    price: 0,
    included: true,
    blurb: 'Your mother’s car, one dent in the door. Borrowed, not owned.',
  },
  {
    id: 'compact-sedan',
    name: 'Meridian Metro',
    klass: 'Compact sedan',
    price: 450,
    blurb: 'Used, small, cheap on fuel. The first car most people can afford.',
  },
  {
    id: 'sports-coupe',
    name: 'Vortex GT',
    klass: 'Sports coupe',
    price: 1250,
    blurb: 'Two seats, low roof, loud. Bad for moving, good for everywhere else.',
  },
  {
    id: 'muscle-car',
    name: 'Ironcrest Rumble',
    klass: 'Muscle car',
    price: 1600,
    blurb: 'Old, heavy and fast in a straight line. Cornering is a rumour.',
  },
  {
    id: 'pickup',
    name: 'Ironcrest Ranger',
    klass: 'Pickup truck',
    price: 2200,
    blurb: 'A bed for the crates and the speakers. Rides like a truck.',
  },
  {
    id: 'suv',
    name: 'Crown Summit',
    klass: 'SUV',
    price: 2800,
    blurb: 'Six seats, high roof, does not care about a kerb.',
  },
  {
    id: 'luxury-sedan',
    name: 'Crown Regent',
    klass: 'Luxury sedan',
    price: 4200,
    blurb: 'Quiet cabin and a long bonnet. People move out of the way.',
  },
  {
    id: 'electric-sedan',
    name: 'Voltaris Lumen',
    klass: 'Electric sedan',
    price: 6500,
    blurb: 'Silent, instant, and cheap to run if you can charge it.',
  },
  {
    id: 'cargo-van',
    name: 'Meridian Cargo Van',
    klass: 'Cargo van',
    price: 0,
    fleet: true,
    blurb: 'The hauler. Comes with the transportation business, not with a new life.',
  },
  {
    id: 'motorcycle',
    name: 'Velocity Cycle',
    klass: 'Motorcycle',
    price: 1900,
    blurb: 'Light, quick to turn and exposed. Two wheels, one headlight, no roof.',
  },
  ...MOTORS_CLASSES.map(row=>Object.freeze({
    id:row.id,name:row.name,klass:row.motors.label,
    price:vehiclePrice(row.id),motors:true,
    blurb:`TGG Motors · ${row.motors.role}${row.motors.cargo?' · room for the full crew':''}`,
  })),
]);

export function catalogVehicle(id) {
  return VEHICLE_CATALOG.find((entry) => entry.id === id) || null;
}

/** Drivable classes in this build. */
export function drivableVehicles() {
  return VEHICLE_CATALOG.filter((entry) => entry.available !== false);
}

/**
 * The empty entry block for a new life.
 *
 * No `missionId`: a new life does not have one. The campaign is something the
 * player chooses later from the menu, and Gate 9 is a mission inside it.
 */
export function newLifeState({
  origin = ORIGIN_DEFAULT,
  vehicleId = 'family-sedan',
  stage = 'family-home',
  starterGaragePending = false,
  at = Date.now(),
} = {}) {
  return {
    mode: 'new-life',
    stage,
    origin: { ...ORIGIN_DEFAULT, ...(origin || {}) },
    vehicleId,
    missionId: null,
    suspendedMission: null,
    movingDay: { done: [], startedAt: at },
    ...(starterGaragePending && stage === 'family-home' ? { starterGaragePending: true } : {}),
    startedAt: at,
  };
}

/**
 * Read the entry block, migrating a career that predates it.
 *
 * A save with no entry was created before this split: its player is in the
 * original campaign, so it reads as `campaign` with Gate 9 as the mission. That
 * is a *label*, not a decision — nothing here starts anything.
 */
export function readEntry(save) {
  const raw = save?.world?.entry;
  if (raw && typeof raw === 'object' && raw.mode) {
    return {
      mode: raw.mode,
      stage: raw.stage || 'first-apartment',
      origin: { ...ORIGIN_DEFAULT, ...(raw.origin || {}) },
      vehicleId: raw.vehicleId || defaultVehicleId(save),
      missionId: raw.missionId || null,
      suspendedMission: raw.suspendedMission || null,
      ...(raw.starterGaragePending === true ? { starterGaragePending: true } : {}),
      ...(raw.chapterOneKit === true ? { chapterOneKit: true } : {}),
      movingDay: {
        done: Array.isArray(raw.movingDay?.done) ? raw.movingDay.done : [],
        startedAt: Number(raw.movingDay?.startedAt) || 0,
        ...(raw.movingDay?.firstNightClosed === true ? { firstNightClosed: true } : {}),
      },
      startedAt: Number(raw.startedAt) || 0,
      legacy: false,
    };
  }
  return {
    mode: 'campaign',
    stage: 'meridian',
    origin: { ...ORIGIN_DEFAULT },
    vehicleId: defaultVehicleId(save),
    missionId: 'm1-01-deadline-gate-9',
    suspendedMission: null,
    movingDay: { done: [], startedAt: 0 },
    startedAt: 0,
    legacy: true,
  };
}

function defaultVehicleId(save) {
  const garage = save?.world?.garage;
  return garage?.activeVehicleId || 'family-sedan';
}

function withEntry(save, entry, at = Date.now()) {
  return { ...save, world: { ...(save.world || {}), entry }, modified: at };
}

export function isNewLife(save) {
  return readEntry(save).mode === 'new-life';
}

/** True while the player is in the original campaign and could be lifted out. */
export function isInCampaign(save) {
  const entry = readEntry(save);
  return entry.mode === 'campaign' || entry.mode === 'mission';
}

/** The player's ride, as the menu and the world both name it. */
export function activeVehicle(save) {
  const entry = readEntry(save);
  const garage = Array.isArray(save?.world?.garage?.vehicles) ? save.world.garage.vehicles : [];
  const id = save?.world?.garage?.activeVehicleId || entry.vehicleId;
  const owned = garage.find((vehicle) => vehicle.id === id) || garage[0] || null;
  return {
    id: owned?.id || id,
    name: owned?.name || catalogVehicle(id)?.name || 'Personal car',
    price: catalogVehicle(id)?.price ?? 0,
    catalog: catalogVehicle(id) || null,
    garageVehicle: owned,
  };
}

export function motorsCollectionOffer(save,id){
  if(!MOTORS_IDS.includes(id))return null;
  const garage=save?.world?.garage;
  const records=Array.isArray(garage?.vehicles)?garage.vehicles:[];
  if(records.some(vehicle=>vehicle.id===id))return {ok:true,owned:true,price:0};
  const entry=readEntry(save);
  const untouchedOpening=entry.stage==='family-home'&&entry.mode==='new-life'&&!entry.movingDay?.done?.length;
  const starter=untouchedOpening&&id===MOTORS_ID.COUPE&&!garage?.motorsStarterAwarded
    && records.filter(vehicle=>MOTORS_IDS.includes(vehicle.id)).length<MOTORS_GARAGE_CAP;
  if(starter)return {ok:true,starter:true,price:0};
  return {...canPurchase(save,id),price:vehiclePrice(id)};
}

/**
 * Choose the car that spawns with the player.
 *
 * A catalogue class that is not in the garage is bought at its price; one that
 * is already owned is free to select. A class with no body is refused by name
 * instead of silently becoming a sedan.
 */
export function chooseVehicle(save, id, { purchase = false, at = Date.now() } = {}) {
  const spec = catalogVehicle(id);
  if (!spec) return { ok: false, reason: 'That is not a vehicle in the collection.' };
  if (spec.available === false) return { ok: false, reason: `${spec.name} has no drivable body yet.` };
  const garage = Array.isArray(save?.world?.garage?.vehicles) ? save.world.garage.vehicles : [];
  const owned = garage.find((vehicle) => vehicle.id === id);
  if(spec.motors&&!owned){
    const offer=motorsCollectionOffer(save,id);
    if(!offer.ok)return {ok:false,reason:offer.reason};
    if(!purchase)return {ok:false,reason:`Get the ${spec.name} from Vehicle Collection first.`};
    const result=offer.starter?{
      save:{...save,world:{...save.world,garage:{...(save.world.garage||{}),motorsStarterAwarded:true,vehicles:[
        ...garage,{id,name:spec.name,plate:'TGG 808S',condition:100,fuel:92,klass:spec.klass,starterGrant:true},
      ]}}},
    }:purchaseVehicle(save,id,at);
    if(!result?.save)return {ok:false,reason:'This TGG Motors vehicle is unavailable.'};
    const selected=chooseVehicle(result.save,id,{at});
    if(!selected.ok)return selected;
    return {...selected,cost:offer.price,line:offer.starter?`${spec.name} selected · Starter car`:
      `${spec.name} bought and selected · -$${offer.price.toLocaleString('en-US')}`};
  }
  const cash = Math.max(0, Number(save?.profile?.cash) || 0);
  const price = owned || spec.included ? 0 : Math.max(0, Number(spec.price) || 0);
  if (price > 0 && !purchase) {
    return { ok: false, reason: `${spec.name} costs $${price.toLocaleString('en-US')}. Buy it from Vehicle Collection.` };
  }
  if (price > cash) {
    return { ok: false, reason: `${spec.name} costs $${price.toLocaleString('en-US')}. You have $${Math.round(cash).toLocaleString('en-US')}.` };
  }
  const config = spec.fleet ? 'cargo-van' : id;
  const vehicles = owned
    ? garage
    : [
        ...garage,
        {
          id: config,
          name: spec.name,
          plate: spec.fleet ? 'TGG 808' : 'TGG 0' + String(10 + garage.length),
          condition: 100,
          fuel: 92,
          paint: null,
          klass: spec.klass,
        },
      ];
  const entry = readEntry(save);
  const next = {
    ...save,
    profile: { ...save.profile, cash: Math.round(cash - price) },
    world: {
      ...save.world,
      garage: { ...(save.world.garage || {}), vehicles, activeVehicleId: config },
      entry: { ...entry, vehicleId: config },
    },
    modified: at,
  };
  return {
    ok: true,
    save: next,
    vehicle: spec,
    cost: price,
    line: price ? `${spec.name} bought and selected · -$${price.toLocaleString('en-US')}` : `${spec.name} selected`,
  };
}

/** Enter the city with no mission running. */
export function enterFreeRoam(save, at = Date.now()) {
  const entry = readEntry(save);
  return withEntry(
    save,
    {
      ...entry,
      mode: 'free-roam',
      stage: entry.stage === 'meridian' ? 'city' : entry.stage,
      missionId: null,
      suspendedMission: entry.missionId || entry.suspendedMission || null,
    },
    at,
  );
}

/** Enter the original campaign at a mission, deliberately. */
export function enterCampaign(save, missionId = 'm1-01-deadline-gate-9', at = Date.now()) {
  const entry = readEntry(save);
  return withEntry(
    save,
    { ...entry, mode: 'campaign', missionId, suspendedMission: entry.missionId || null },
    at,
  );
}

/**
 * Moving Day — the first chapter, and the smallest complete one.
 *
 * Every objective is wired to a real action. The optional porch departure
 * shares the same checklist and never resets the established garage route.
 */
export const MOVING_DAY = Object.freeze([
  { id: 'wake', label: 'Wake up', hint: 'Stand up in your bedroom.' },
  { id: 'dress', label: 'Get dressed', hint: 'The wardrobe in your room.' },
  { id: 'phone', label: 'Check your phone', hint: 'Open the phone and pick a tab.' },
  { id: 'pack', label: 'Pack your belongings', hint: 'The boxes stacked by the bedroom door.' },
  { id: 'gear', label: 'Pack the music equipment', hint: 'Unplug the desk in your room.' },
  { id: 'family', label: 'Talk to your family', hint: 'Your mother is in the kitchen.' },
  { id: 'breakfast', label: 'Eat breakfast', hint: 'The kitchen table.' },
  { id: 'ride', label: 'Choose your ride', hint: 'Vehicle Collection, or the garage in the phone.' },
  { id: 'load', label: 'Load the car', hint: 'Nothing to load until the boxes and the gear are packed.' },
  { id: 'leave', label: 'Leave home', hint: 'The front door, then the road toward Charlotte.' },
]);

/**
 * Where Continue Your Story goes.
 *
 * One owner for the decision. The menu renders it and `main.js` starts it, so a
 * label and a destination cannot drift apart again. A life in the house resumes
 * in the house; a life on the road resumes in the city; a career that is inside
 * the campaign resumes at the mission it had reached. None of those paths starts
 * Deadline at Gate 9 by accident.
 */
export function continueDecision(save, { nextMissionId = null } = {}) {
  if (!save) {
    return { kind: 'none', target: null, label: 'Continue Your Story', detail: 'No career yet.' };
  }
  const entry = readEntry(save);
  const moving = movingDayState(save);
  if ((entry.mode === 'campaign' || entry.mode === 'mission') && (entry.missionId || nextMissionId)) {
    // A legacy career has no stored mission id that means anything: it is read
    // as Gate 9 so recovery can name it, but Continue goes to the next mission
    // the campaign has actually reached. The caller supplies that id, because
    // the story graph belongs to the story, not to the entry module.
    const target = entry.legacy ? nextMissionId || entry.missionId : entry.missionId;
    return {
      kind: 'mission',
      target,
      label: 'Continue Your Story',
      detail: 'On a mission · the campaign resumes where you left it',
    };
  }
  if (entry.mode === 'new-life' && entry.stage === 'family-home' && !moving.done.includes('leave')) {
    return {
      kind: 'home',
      target: 'family-home',
      label: 'Continue Your Story',
      detail: `At home · Moving Day ${moving.done.length}/${moving.total}`,
    };
  }
  if (['new-life','free-roam'].includes(entry.mode) && entry.stage === 'corridor') {
    return { kind: 'free-roam', target: 'scene-corridor', label: 'Continue Your Story', detail: 'On I-77 · resume the drive toward Charlotte' };
  }
  if (['new-life','free-roam'].includes(entry.mode) && entry.stage === 'first-apartment') {
    return { kind: 'free-roam', target: 'scene-apartments', label: 'Continue Your Story', detail: moving.chapterClosed ? 'At 721 East · Moving Day complete · continue your Charlotte life' : 'At 721 East · continue your Charlotte life' };
  }
  if (['new-life','free-roam'].includes(entry.mode) && entry.stage === 'chester') {
    return { kind: 'free-roam', target: 'scene-neighborhood', label: 'Continue Your Story', detail: 'In Chester · continue Moving Day' };
  }
  return {
    kind: 'free-roam',
    target: 'free-roam',
    label: 'Continue Your Story',
    detail: entry.suspendedMission
      ? 'Free roam · a mission is waiting on the board'
      : 'Free roam · the city is open',
  };
}

/**
 * Walk out of the parents' house without finishing the checklist.
 *
 * Changes the stage only. Cash, career, garage, Moving Day progress, seals and
 * the profile are untouched.
 */
export function leaveParentsHouse(save, at = Date.now()) {
  const entry = readEntry(save);
  if (entry.mode !== 'new-life' || entry.stage !== 'family-home') return { ok: false, reason: 'Not in the parents\' house.', save };
  return {
    ok: true,
    save: withEntry(save, { ...entry, stage: 'chester' }, at),
    line: 'Left the house · your car is in the drive',
  };
}

/**
 * Skip Moving Day. Marks every objective done and moves the stage on, keeping
 * the vehicle, cash, career and profile exactly as they are.
 */
export function skipMovingDay(save, at = Date.now()) {
  const entry = readEntry(save);
  if (entry.mode !== 'new-life') return { ok: false, reason: 'Moving Day belongs to a new life.', save };
  const next = {
    ...entry,
    stage: entry.stage === 'family-home' ? 'chester' : entry.stage,
    movingDay: { ...entry.movingDay, done: MOVING_DAY.map((row) => row.id) },
  };
  return {
    ok: true,
    save: withEntry(save, next, at),
    line: `Moving Day skipped · ${MOVING_DAY.length}/${MOVING_DAY.length} · car, cash and career kept`,
  };
}

// Explicit opt-in on newly created family-home saves. An old career with no
// marker keeps its previous driveway spawn and existing position checkpoints.
export function awaitingStarterGarageDeparture(save) {
  const entry = save?.world?.entry;
  return entry?.mode === 'new-life' && entry.stage === 'family-home' && entry.starterGaragePending === true;
}

/** The notebook and keys are on the entry shelf after the kitchen goodbye. */
export const CHAPTER_ONE_KIT = Object.freeze({
  id: 'chapter-one-kit', x: 1.8, z: 5.92, radius: 0.78,
  label: 'Pick up your studio notebook and car keys',
  prompt: 'Pick up your studio notebook and car keys',
});

export function openingKitStatus(save) {
  if (!awaitingStarterGarageDeparture(save)) return 'unavailable';
  if (save.world.entry.chapterOneKit === true) return 'collected';
  const done = save.world.entry.movingDay?.done;
  return done?.includes('wake') && done.includes('family') ? 'ready' : 'waiting';
}

export function collectOpeningKit(save, at = Date.now()) {
  if (openingKitStatus(save) !== 'ready') return { ok: false, save };
  return { ok: true, save: withEntry(save, { ...readEntry(save), chapterOneKit: true }, at) };
}

/** Both the walking and interact-door routes use this same saved transition. */
export function recordStarterPorchDeparture(save, at = Date.now()) {
  return openingKitStatus(save) === 'collected'
    ? recordStarterGarageDeparture(save, at) : { ok: false, save };
}

export function recordStarterGarageDeparture(save, at = Date.now()) {
  if (!awaitingStarterGarageDeparture(save)) return { ok: false, save };
  const completed = completeMovingDay(save, 'leave', at);
  const { starterGaragePending, ...entry } = readEntry(completed.save);
  return { ...completed, save: withEntry(completed.save, { ...entry, stage: 'chester' }, at) };
}

export function movingDayState(save) {
  const entry = readEntry(save);
  const done = new Set(entry.movingDay.done);
  return {
    chapter: 'Moving Day',
    origin: entry.origin,
    done: [...done],
    total: MOVING_DAY.length,
    // The existing departure checklist still drives the same story gates.
    // Finishing the first night is a separate, explicit closing action.
    complete: done.size >= MOVING_DAY.length,
    chapterClosed: entry.movingDay.firstNightClosed === true,
    rows: MOVING_DAY.map((row) => ({
      ...row, done: done.has(row.id),
      ...(awaitingStarterGarageDeparture(save) && row.id === 'load'
        ? { hint: 'After packing, take the kitchen side door to your car in the garage.' } : {}),
      ...(awaitingStarterGarageDeparture(save) && row.id === 'leave'
        ? { hint: 'Pull out of the family garage onto Main Street, then head east.' } : {}),
    })),
  };
}

/**
 * Tick one objective.
 *
 * Idempotent: finishing the same step twice changes nothing and returns
 * `already: true`, so a reload or a repeated callback cannot inflate a chapter.
 */
export function completeMovingDay(save, id, at = Date.now()) {
  if (!MOVING_DAY.some((row) => row.id === id)) {
    return { ok: false, reason: `Unknown Moving Day objective: ${id}`, save };
  }
  const entry = readEntry(save);
  const done = new Set(entry.movingDay.done);
  if (done.has(id)) return { ok: true, save, already: true, state: movingDayState(save) };
  done.add(id);
  const next = withEntry(
    save,
    { ...entry, movingDay: { ...entry.movingDay, done: [...done] } },
    at,
  );
  const state = movingDayState(next);
  const row = MOVING_DAY.find((entryRow) => entryRow.id === id);
  return {
    ok: true,
    save: next,
    already: false,
    state,
    line: state.complete
      ? `Moving Day · home checklist complete · finish your first night at 721 East`
      : `Moving Day · ${row.label} · ${done.size}/${state.total}`,
  };
}

/** The one-line entry summary the menu and the HUD read. */
export function entrySummary(save) {
  const entry = readEntry(save);
  const ride = activeVehicle(save);
  const moving = movingDayState(save);
  return {
    mode: entry.mode,
    stage: entry.stage,
    origin: entry.origin,
    vehicle: ride,
    missionId: entry.missionId,
    suspendedMission: entry.suspendedMission,
    movingDay: moving,
    continue: continueDecision(save),
    label:
      entry.mode === 'new-life'
        ? `New life · ${entry.origin.hometown} → ${entry.origin.destination}`
        : entry.mode === 'free-roam'
          ? 'Free roam · the city is open'
          : entry.mode === 'mission'
            ? 'On a mission'
            : 'Original campaign · Gate 9',
  };
}
