/**
 * Act III: Chester Legacy. A new save slot, not a reset or a copy of the
 * Mogul wallet. Only property, garage and studio ownership cross the handoff.
 * The label, payouts, release catalogue, story and lesson progression do not.
 */
import { createPlayerProfile, defaultAvatarConfig } from './avatar-config.js';
import { applyCareerRewards } from './careers.js';
import { ORIGIN_DEFAULT, catalogVehicle } from './entry.js';
import { garageVehicles } from './garage.js';
import { readApartment, unitById } from './life/apartments.js';
import { readSlice } from './life/life-save.js';
import { defaultProducer, GEAR, readProducer } from './life/producer.js';
import { readMogul } from './mogul-empire.js';
import { createCareerSave, defaultStorage, readSaveSlots, SAVE_KEY, SLOT_LIMIT, writeSave } from './save.js';
import { readStorefronts } from './storefront-empire.js';

export const DYNASTY_LOCATION = 'Chester, SC 29706';
export const DYNASTY_MOGUL_REPUTATION = 18;
export const DYNASTY_ACTIVE_KEY = `${SAVE_KEY}:dynasty-active:v1`;
const SLOT_IDS = Object.freeze(Array.from({ length: SLOT_LIMIT }, (_, n) => `slot-${n + 1}`));

export const DYNASTY_PROTEGES = Object.freeze([
  Object.freeze({ id: 'sol-rivers', name: 'Sol Rivers', track: 'producer', sound: 'Dusty keys and soul chops', hair: 'locs', outfit: 'chester-varsity' }),
  Object.freeze({ id: 'imani-cross', name: 'Imani Cross', track: 'artist', sound: 'Harmony stacks and night-drive verses', hair: 'braids', outfit: 'stage-cream' }),
  Object.freeze({ id: 'miles-ward', name: 'Miles Ward', track: 'dj', sound: 'Club edits and basement radio', hair: 'cornrows', outfit: 'studio-slate' }),
]);

export const DYNASTY_LESSONS = Object.freeze([
  Object.freeze({
    id: 'the-demo', title: 'First demo', mentor: 'Let the hook breathe. Before you stack another take, listen to the one you already have.',
    choices: Object.freeze([['rush', 'Book a show before the song is ready'], ['listen', 'Play the dry take and tighten the hook']]),
    answer: 'listen', result: 'The hook lands with room to breathe.',
  }),
  Object.freeze({
    id: 'the-credits', title: 'Know the credits', mentor: 'The records that last are the ones everybody can put their name on.',
    choices: Object.freeze([['credit', 'Write the performer and producer credits together'], ['skip', 'Leave credits until after the release']]),
    answer: 'credit', result: 'The demo has a clean credit sheet.',
  }),
  Object.freeze({
    id: 'the-room', title: 'The hometown set', mentor: 'Play Chester like it’s the biggest room in the world. Give people one thing to remember.',
    choices: Object.freeze([['headline', 'Set one clear chorus and rehearse the closer'], ['freestyle', 'Change the whole set at the door']]),
    answer: 'headline', result: 'The 29706 set is yours. Your own story starts here.',
  }),
].map(lesson => Object.freeze({ ...lesson, choices: Object.freeze(lesson.choices.map(Object.freeze)) })));

const protegeById = id => DYNASTY_PROTEGES.find(row => row.id === id);
const safeNumber = (value, fallback = 0) => Number.isSafeInteger(value) && value >= 0 ? value : fallback;
const copy = value => value == null ? value : structuredClone(value);
const revision = save => safeNumber(save?.revision);
const identity = save => ({ slot: save.slot, profileId: save.profile.id, createdAt: save.createdAt });

function isIdentity(ref, save) {
  return !!ref && typeof save?.profile?.id === 'string' && ref.slot === save.slot &&
    ref.profileId === save.profile.id && ref.createdAt === save.createdAt;
}

/** The label system is the source of truth; a display title or claimed badge cannot unlock this. */
export function dynastyMogulStatus(save) {
  const label = readMogul(save);
  const signed = new Set(label.roster.filter(entry => entry.status === 'signed').map(entry => entry.id));
  const mastered = label.releases.some(entry => entry.source === 'label' && signed.has(entry.id));
  const arena = label.agenda.some(entry => entry.kind === 'tour' && entry.space === 'the-crown' &&
    entry.status === 'settled' && signed.has(entry.artistId) && typeof entry.id === 'string' &&
    entry.paid?.id === entry.id && Number.isSafeInteger(entry.paid?.cash) && entry.paid.cash > 0);
  const reputation = safeNumber(save?.profile?.reputation);
  return { earned: mastered && arena && reputation >= DYNASTY_MOGUL_REPUTATION, mastered, arena, reputation };
}

function activePointer(storage) {
  try { return JSON.parse(storage.getItem(DYNASTY_ACTIVE_KEY) || 'null'); }
  catch { return null; }
}

/** Keep the original save's existing default/fallback order on old installs. */
export function loadDynastyActiveSave(storage = defaultStorage()) {
  const { saves, errors } = readSaveSlots(storage);
  const ref = activePointer(storage);
  const save = saves.find(row => isIdentity(ref, row)) || saves.find(row => row.slot === 'slot-1') || saves[0] || null;
  return { ok: !!save, save, errors };
}

export function clearDynastyActiveSave(storage = defaultStorage()) {
  try {
    storage.removeItem(DYNASTY_ACTIVE_KEY);
    return true;
  } catch { return false; }
}

function selectCareer(save, storage) {
  try {
    storage.setItem(DYNASTY_ACTIVE_KEY, JSON.stringify(identity(save)));
    return true;
  } catch { return false; }
}

function readLegacy(save) {
  const legacy = save?.world?.dynasty;
  if (legacy?.version !== 1 || !legacy.original || !protegeById(legacy.protegeId)) return null;
  const completed = [];
  for (const lesson of DYNASTY_LESSONS) {
    if (legacy.completed?.[completed.length] !== lesson.id) break;
    completed.push(lesson.id);
  }
  return { ...legacy, completed };
}

function linkedCareer(save, saves) {
  const legacy = readLegacy(save);
  if (legacy) {
    const original = saves.find(row => isIdentity(legacy.original, row));
    return original ? { row: original, label: 'Return to original career' } : null;
  }
  const protege = saves.find(row => isIdentity(readLegacy(row)?.original, save));
  return protege ? { row: protege, label: 'Resume protégé career' } : null;
}

function ownedApartment(save) {
  const apartment = readApartment(save);
  return apartment.lease && unitById(apartment.lease.unitId) ? apartment : null;
}

function legacyGear(save) {
  const gear = readProducer(save).gear;
  return Array.isArray(gear) ? [...new Set(gear.filter(id => GEAR.some(row => row.id === id)))] : ['laptop'];
}

function activeInChester(save, sceneId) {
  if (sceneId != null) return ['scene-neighborhood', 'scene-family-home'].includes(sceneId);
  return ['chester', 'family-home'].includes(save?.world?.entry?.stage);
}

export function dynastyView(save, { storage = defaultStorage(), sceneId } = {}) {
  const available = readSaveSlots(storage);
  const legacy = readLegacy(save);
  const link = available.ok && save?.profile ? linkedCareer(save, available.saves) : null;
  const slot = SLOT_IDS.slice(1).find(id => !available.saves.some(row => row.slot === id));
  const mogul = dynastyMogulStatus(save);
  const apartment = ownedApartment(save);
  const storefronts = Object.keys(readStorefronts(save)).length;
  const atHome = activeInChester(save, sceneId);
  return {
    mogul, legacy, link: link ? { name: link.row.profile.name, label: link.label } : null,
    atHome, storageReady: available.ok, slotAvailable: Boolean(slot),
    canStart: Boolean(save?.profile && mogul.earned && !legacy && !link && slot && available.ok),
    nextLesson: legacy ? DYNASTY_LESSONS[legacy.completed.length] || null : null,
    inventory: { properties: storefronts + Number(Boolean(apartment)), vehicles: garageVehicles(save).length, gear: legacyGear(save).length },
  };
}

function forkFrom(source, protege, slot, now) {
  const origin = { ...ORIGIN_DEFAULT, zip: '29706', careerId: protege.track, background: 'hometown-hero' };
  const avatar = defaultAvatarConfig({ name: protege.name, hair: protege.hair, outfit: protege.outfit, bodySource: 'procedural' });
  const { profile } = createPlayerProfile({ avatar, backgroundId: 'hometown-hero', careerId: protege.track, now });
  if (!profile) return null;
  // Isolate both wallet and profile id from the source, even if the two were
  // created in the same millisecond. Starting funds use the normal new career.
  const successor = { ...profile, id: `dynasty-${slot}-${now.toString(36)}-${protege.id}`, origin };
  const vehicles = copy(garageVehicles(source).filter((row, index, all) =>
    row && catalogVehicle(row.id) && all.findIndex(vehicle => vehicle?.id === row.id) === index));
  const selected = vehicles.some(row => row.id === source?.world?.garage?.activeVehicleId)
    ? source.world.garage.activeVehicleId : vehicles[0]?.id || 'family-sedan';
  const { save } = createCareerSave({ profile: successor, now, origin, vehicleId: selected, stage: 'chester' });
  const sourceApartment = ownedApartment(source);
  const sourceDay = Math.max(1, safeNumber(Math.floor(source?.world?.day), 1));
  const apartment = sourceApartment ? {
    lease: { ...copy(sourceApartment.lease), signedAt: now, signedDay: 1,
      nextDueDay: 1 + Math.max(0, safeNumber(sourceApartment.lease.nextDueDay, sourceDay + 30) - sourceDay), paidTotal: 0 },
    keys: Boolean(sourceApartment.keys), studio: Boolean(sourceApartment.studio),
    studioSetupAt: sourceApartment.studio ? now : null,
    movedIn: (Array.isArray(sourceApartment.movedIn) ? sourceApartment.movedIn : []).filter(id => ['boxes','bed','kitchen','studio'].includes(id)),
    furnitureRoom: copy(sourceApartment.furnitureRoom) || null,
    met: [], rentPaid: [], rentReceipts: [], lastRentDay: null,
  } : null;
  const properties = Object.fromEntries(Object.entries(readStorefronts(source)).map(([id, row]) => [id, {
    business: row.business, purchaseDay: 1, paidThrough: 1, lifetime: 0, room: copy(row.room),
  }]));
  const studioRoom = readSlice(source, 'studioFurniture').room;
  const legacy = {
    version: 1, original: { ...identity(source), revision: revision(source), name: source.profile.name },
    protegeId: protege.id, startedAt: now, completed: [], graduatedAt: null,
  };
  return {
    ...save, slot, settings: { ...save.settings, ...copy(source.settings || {}) },
    world: {
      ...save.world,
      garage: { ...save.world.garage, ...(vehicles.length ? { vehicles, activeVehicleId: selected } : {}) },
      life: {
        stage: 'chester', apartment,
        producer: { ...defaultProducer(), gear: [...new Set(['laptop', ...legacyGear(source)])] },
        storefronts: { properties },
        ...(studioRoom ? { studioFurniture: { room: copy(studioRoom) } } : {}),
      },
      dynasty: legacy,
    },
  };
}

export function applyDynastyAction(save, action, options = {}, context = {}) {
  const fail = reason => ({ ok: false, reason, save });
  if (!save?.profile) return fail('Start a career first.');
  const storage = context.storage || defaultStorage();
  const now = safeNumber(context.now ?? context.at, Date.now());
  const legacy = readLegacy(save);
  if (action === 'start' || action === 'switch') {
    const slots = readSaveSlots(storage);
    if (!slots.ok) return fail('Career slots could not be read safely. Nothing was changed.');
    const current = slots.saves.find(row => isIdentity(identity(save), row));
    if (!current || revision(current) !== revision(save)) return fail('Save and reload the current career before continuing.');
    const link = linkedCareer(current, slots.saves);
    if (action === 'switch') {
      if (!link) return fail('The linked career slot is not available.');
      if (!selectCareer(link.row, storage)) return fail('Could not select the career. No save data changed.');
      return { ok: true, save: link.row, switchCareer: true, line: `Now playing ${link.row.profile.name}.` };
    }
    if (legacy || link) return fail('A legacy career already exists for this career.');
    if (!dynastyMogulStatus(current).earned) return fail('Earn TGG Mogul status in the Label app first.');
    const protege = protegeById(options.protegeId);
    if (!protege || options.confirm !== true) return fail('Choose a protégé and confirm the separate career slot.');
    const slot = SLOT_IDS.slice(1).find(id => !slots.saves.some(row => row.slot === id));
    if (!slot || slots.saves.length >= SLOT_LIMIT) return fail('No unused career slot. Existing careers were not changed.');
    const next = forkFrom(current, protege, slot, now);
    if (!next) return fail('The protégé profile could not be created.');
    const written = writeSave(next, storage);
    if (!written.ok) return fail(written.message);
    if (!selectCareer(written.save, storage)) {
      return fail('The separate career was saved, but the game could not select it. Open Dynasty to resume it.');
    }
    return { ok: true, save: written.save, switchCareer: true, line: `${protege.name} starts in ${DYNASTY_LOCATION}. Your original slot is untouched.` };
  }
  if (action !== 'mentor' || !legacy) return fail('Open a protégé career to play mentorship.');
  if (!activeInChester(save, context.sceneId)) return fail('Return to Chester, SC 29706 for the mentorship session.');
  const lesson = DYNASTY_LESSONS[legacy.completed.length];
  if (!lesson || options.lessonId !== lesson.id) return fail('This is not the next mentorship session.');
  if (options.choice !== lesson.answer) return fail('Try another approach. No progress or balance changed.');
  const completed = [...legacy.completed, lesson.id];
  const graduated = completed.length === DYNASTY_LESSONS.length;
  const next = {
    ...save, world: { ...save.world, dynasty: { ...legacy, completed, graduatedAt: graduated ? now : null } }, modified: now,
  };
  return {
    ok: true, save: graduated ? applyCareerRewards(next, { xp: 120, reputation: 2, at: now }) : next,
    line: lesson.result, graduated,
  };
}
