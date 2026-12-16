/**
 * 721 East Apartments, Charlotte.
 *
 * A lease is real money and a real date: the deposit and first month leave the
 * player's cash, the rent falls due on a day the save can name, and moving in is
 * a checklist of things the apartment scene can actually do. None of it blocks
 * the rest of the world — a player who never signs a lease keeps free roam.
 */
import { readSlice, writeSlice } from './life-save.js';
import { readEntry } from '../entry.js';

export const BUILDING = Object.freeze({
  id: '721-east',
  name: '721 East Apartments',
  address: '721 East 7th Street',
  city: 'Charlotte',
  state: 'North Carolina',
  floors: 4,
  units: 12,
  built: 1962,
  renovated: 2024,
  blurb: 'Brick walk-up on the east side. Laundry in the basement, roof you are not supposed to use.',
  amenities: ['Leasing office', 'Courtyard', 'Laundry room', 'Parking lot', 'Bike rack', 'Rooftop access', 'Stairs and lift'],
});

/**
 * The twelve units. `available` is what the leasing office can sign today;
 * the rest are occupied, which is why the neighbours exist.
 */
export const UNITS = Object.freeze([
  { id: '1a', number: '1A', floor: 1, beds: 1, baths: 1, rent: 780, deposit: 780, size: 520, view: 'Courtyard', available: true, blurb: 'Ground floor, courtyard door, thin ceiling.' },
  { id: '1b', number: '1B', floor: 1, beds: 1, baths: 1, rent: 820, deposit: 820, size: 560, view: 'Street', available: false, occupiedBy: 'mr-henderson' },
  { id: '1c', number: '1C', floor: 1, beds: 2, baths: 1, rent: 980, deposit: 980, size: 690, view: 'Street', available: true, blurb: 'Two bedrooms and a kitchen with a window that opens.' },
  { id: '2a', number: '2A', floor: 2, beds: 1, baths: 1, rent: 840, deposit: 840, size: 540, view: 'Courtyard', available: true, blurb: 'One bedroom, one wall you could record against.' },
  { id: '2b', number: '2B', floor: 2, beds: 1, baths: 1, rent: 860, deposit: 860, size: 575, view: 'Courtyard', available: true, blurb: 'The corner unit. Bedroom away from the street, room for a desk.' },
  { id: '2c', number: '2C', floor: 2, beds: 2, baths: 1, rent: 1020, deposit: 1020, size: 710, view: 'Parking', available: false, occupiedBy: 'darius-cole' },
  { id: '3a', number: '3A', floor: 3, beds: 1, baths: 1, rent: 880, deposit: 880, size: 545, view: 'Street', available: true, blurb: 'Third floor, street noise, good light in the morning.' },
  { id: '3b', number: '3B', floor: 3, beds: 2, baths: 2, rent: 1180, deposit: 1180, size: 810, view: 'Courtyard', available: false, occupiedBy: 'tasha-monroe' },
  { id: '3c', number: '3C', floor: 3, beds: 1, baths: 1, rent: 900, deposit: 900, size: 555, view: 'Parking', available: true, blurb: 'Small, quiet, above the laundry vents.' },
  { id: '4a', number: '4A', floor: 4, beds: 2, baths: 2, rent: 1250, deposit: 1250, size: 860, view: 'Courtyard', available: false, occupiedBy: 'marcus-vance' },
  { id: '4b', number: '4B', floor: 4, beds: 1, baths: 1, rent: 940, deposit: 940, size: 570, view: 'Skyline', available: true, blurb: 'Top floor. The roof door is at the end of the hall.' },
  { id: '4c', number: '4C', floor: 4, beds: 1, baths: 1, rent: 960, deposit: 960, size: 580, view: 'Skyline', available: false, occupiedBy: 'nia-brooks' },
]);

/** Twelve-month and six-month terms. A shorter term costs more each month. */
export const LEASE_TERMS = Object.freeze([
  { months: 12, label: '12 months', surcharge: 0, note: 'Deposit and first month due at signing.' },
  { months: 6, label: '6 months', surcharge: 60, note: 'Same deposit, $60 more a month.' },
]);

/** Who is already in the building, and where. */
export const NEIGHBORS = Object.freeze([
  {
    id: 'darius-cole',
    name: 'Darius Cole',
    unit: '2C',
    role: 'Producer, two doors down',
    tag: 'DARIUS',
    lines: {
      first: 'You make beats? I heard the bass through the wall. That was a compliment.',
      studio: 'Bring the laptop to 2C. I have a keyboard and one very loud opinion.',
      idle: 'Keep the door cracked. I like hearing what the building is working on.',
    },
    offers: ['collab-session', 'drum-borrow'],
  },
  {
    id: 'marcus-vance',
    name: 'Marcus Vance',
    unit: '4A',
    role: 'Building maintenance, unofficial superintendent',
    tag: 'MARCUS',
    lines: {
      first: 'Heat is included. Hot water is a rumour after nine. Anything breaks, knock twice.',
      studio: 'You want the laundry room at night? It is empty and it is ugly. Take it.',
      idle: 'Radiator knocking is normal. The building is talking, not breaking.',
    },
    offers: ['fix-radiator', 'laundry-key'],
  },
  {
    id: 'tasha-monroe',
    name: 'Tasha Monroe',
    unit: '3B',
    role: 'Singer, works the late set at the Blue Hour',
    tag: 'TASHA',
    lines: {
      first: 'I sleep until noon. If you record before noon, we are going to have a conversation.',
      studio: 'I can sing a hook. I will not sing it twice for free.',
      idle: 'The courtyard at night is the best room in this building.',
    },
    offers: ['vocal-hook', 'blue-hour-gig'],
  },
  {
    id: 'nia-brooks',
    name: 'Nia Brooks',
    unit: '4C',
    role: 'Student, night shifts, draws flyers for money',
    tag: 'NIA',
    lines: {
      first: 'You just moved in. The elevator does not work. Welcome.',
      studio: 'I do covers and I do them cheap. Also I can make your flyer not look like a flyer.',
      idle: 'If the fire alarm goes off at two, it is the toaster in 3C.',
    },
    offers: ['flyer-design', 'cover-art'],
  },
  {
    id: 'mr-henderson',
    name: 'Mr. Henderson',
    unit: '1B',
    role: 'Retired, forty years in this building',
    tag: 'MR. HENDERSON',
    lines: {
      first: 'You are the new one on the second floor. I hear everything. That is not a threat, it is a fact.',
      studio: 'The man in 2C played piano for money once. Ask him about it.',
      idle: 'The courtyard used to have a fountain. Now it has a bench and me.',
    },
    offers: ['building-history', 'sweet-potato-pie'],
  },
]);

/** The move-in chapter, in the order the apartment can actually do it. */
export const MOVE_IN = Object.freeze([
  { id: 'lease', label: 'Sign the lease', hint: 'The leasing office in the lobby.' },
  { id: 'keys', label: 'Collect the keys', hint: 'The leasing office, after the lease.' },
  { id: 'boxes', label: 'Carry the boxes up', hint: 'The boxes in the hallway by your door.' },
  { id: 'bed', label: 'Set up the bed', hint: 'The bedroom.' },
  { id: 'kitchen', label: 'Stock the kitchen', hint: 'The kitchen counter.' },
  { id: 'studio', label: 'Set up the recording corner', hint: 'The desk under the window.' },
  { id: 'neighbors', label: 'Meet the neighbours', hint: 'Two of the five, at least.' },
]);

/**
 * Unit 2B's two lived-in interaction points that are not move-in chores.
 *
 * They live here as pure data because they describe the apartment, not the
 * renderer. The scene imports and merges them with its existing anchors; the
 * move-in checklist and save shape stay unchanged.
 */
export const UNIT_2B_DETAIL_ANCHORS = Object.freeze([
  { id: 'living', label: 'Living room', prompt: 'Sit down in the living room', x: 10.5, z: 4.2, radius: 1.8 },
  { id: 'bathroom', label: 'Bathroom', prompt: 'Use the bathroom', x: 8.25, z: 0.35, radius: 1.6 },
]);

const round = (value) => Math.round(Number(value) || 0);

export function defaultApartment() {
  return {
    lease: null,
    movedIn: [],
    met: [],
    studio: false,
    studioSetupAt: null,
    rentPaid: [],
    rentReceipts: [],
    keys: false,
    lastRentDay: null,
  };
}

export function readApartment(save) {
  return readSlice(save, 'apartment', defaultApartment);
}

/** Read-only lobby status. A different unit's key never authorizes 2B. */
export function mailbox2BStatus(save) {
  const { lease, keys } = readApartment(save);
  if (lease?.unitId !== '2b') return 'Mailbox 2B · Reserved for the 2B leaseholder.';
  if (keys !== true) return 'Mailbox 2B · Collect your keys at the leasing office.';
  return 'Mailbox 2B · You have the mailbox key.';
}

export function writeApartment(save, patch, action = null, at = Date.now()) {
  return writeSlice(save, 'apartment', { ...readApartment(save), ...patch }, action, at);
}

export function listUnits({ includeOccupied = true } = {}) {
  return UNITS.filter((unit) => includeOccupied || unit.available).map((unit) => ({ ...unit }));
}

export function unitById(id) {
  return UNITS.find((unit) => unit.id === id) || null;
}

export function tourUnit(id) {
  const unit = unitById(id);
  if (!unit) return null;
  return {
    ...unit,
    terms: LEASE_TERMS.map((term) => ({
      ...term,
      monthly: unit.rent + term.surcharge,
      dueAtSigning: unit.deposit + unit.rent + term.surcharge,
    })),
  };
}

export function leaseQuote(unitId, termMonths = 12) {
  const unit = unitById(unitId);
  const term = LEASE_TERMS.find((row) => row.months === termMonths) || LEASE_TERMS[0];
  if (!unit) return { ok: false, reason: 'That unit does not exist.' };
  if (!unit.available) return { ok: false, reason: `${unit.number} is occupied.` };
  const monthly = unit.rent + term.surcharge;
  return {
    ok: true,
    unit,
    term,
    monthly,
    deposit: unit.deposit,
    dueAtSigning: unit.deposit + monthly,
  };
}

/**
 * Sign a lease.
 *
 * `firstKey` is the building's move-in programme for a first Charlotte lease:
 * the deposit and first month are waived, and the first rent day is still
 * thirty days out. Without it a new producer who bought a car could not rent a
 * single available unit, which left 2B's recording corner unreachable.
 */
export function signLease(save, { unitId, termMonths = 12, at = Date.now(), day = null, firstKey = false } = {}) {
  const quote = leaseQuote(unitId, termMonths);
  if (!quote.ok) return { ok: false, reason: quote.reason, save };
  const deposit = firstKey ? 0 : quote.deposit;
  const dueAtSigning = firstKey ? 0 : deposit + quote.monthly;
  const cash = round(save?.profile?.cash);
  if (cash < dueAtSigning) {
    return {
      ok: false,
      reason: `Signing needs $${dueAtSigning.toLocaleString('en-US')}. You have $${cash.toLocaleString('en-US')}.`,
      save,
    };
  }
  const currentDay = Number.isFinite(day) ? day : Number(save?.world?.day) || 1;
  const lease = {
    unitId: quote.unit.id,
    number: quote.unit.number,
    floor: quote.unit.floor,
    termMonths: quote.term.months,
    monthly: quote.monthly,
    deposit,
    firstKey,
    signedAt: at,
    signedDay: currentDay,
    nextDueDay: currentDay + 30,
    paidTotal: dueAtSigning,
  };
  const next = writeApartment(
    {
      ...save,
      profile: { ...save.profile, cash: cash - dueAtSigning },
      world: {
        ...save.world,
        entry: { ...readEntry(save), stage: 'first-apartment' },
      },
    },
    { lease, movedIn: [], met: [], studio: false, keys: false, rentPaid: [currentDay] },
    'lease-signed',
    at,
  );
  return {
    ok: true,
    save: next,
    lease,
    line: firstKey
      ? `Lease signed · ${quote.unit.number} · deposit and first month waived · rent due day ${currentDay + 30}`
      : `Lease signed · ${quote.unit.number} · $${dueAtSigning.toLocaleString('en-US')} at signing`,
  };
}

export function collectKeys(save, at = Date.now()) {
  const apartment = readApartment(save);
  if (!apartment.lease) return { ok: false, reason: 'There is no lease to collect keys for.', save };
  if (apartment.keys) return { ok: true, save, already: true, line: 'The keys are already yours.' };
  const next = writeApartment(save, { keys: true }, 'keys-collected', at);
  return { ok: true, save: next, line: `Keys to ${apartment.lease.number} · two brass, one mailbox` };
}

/** Tick one move-in step. Idempotent, like Moving Day. */
export function moveInStep(save, id, at = Date.now()) {
  const row = MOVE_IN.find((step) => step.id === id);
  if (!row) return { ok: false, reason: `Unknown move-in step: ${id}`, save };
  const apartment = readApartment(save);
  if (!apartment.lease) return { ok: false, reason: 'Sign a lease first.', save };
  if (id === 'lease') {
    return { ok: true, save, already: true, line: 'The lease is signed.', apartment };
  }
  if (id === 'keys' && !apartment.keys) return { ok: false, reason: 'Collect the keys from the office.', save };
  if (id !== 'keys' && !apartment.keys) return { ok: false, reason: 'Collect the keys from the office first.', save };
  if (id === 'studio' && !apartment.movedIn.includes('boxes')) {
    return { ok: false, reason: 'Carry the boxes up before unpacking the studio.', save };
  }
  if (apartment.movedIn.includes(id)) {
    return { ok: true, save, already: true, line: `${row.label} · already done`, apartment };
  }
  const movedIn = [...apartment.movedIn, id];
  const patch = { movedIn };
  if (id === 'studio') {
    patch.studio = true;
    patch.studioSetupAt = at;
  }
  const next = writeApartment(save, patch, `move-in:${id}`, at);
  const complete = MOVE_IN.every((step) => step.id === 'lease' || movedIn.includes(step.id));
  return {
    ok: true,
    save: next,
    complete,
    line: complete ? `${row.label} · moved in to ${apartment.lease.number}` : `${row.label} · ${movedIn.length}/${MOVE_IN.length - 1}`,
    apartment: readApartment(next),
  };
}

/** Meet one of the five. Two conversations is the objective. */
export function meetNeighbor(save, id, at = Date.now()) {
  const person = NEIGHBORS.find((row) => row.id === id);
  if (!person) return { ok: false, reason: 'Nobody by that name lives here.', save };
  const apartment = readApartment(save);
  if (apartment.met.includes(id)) {
    return { ok: true, save, already: true, person, line: person.lines.idle, apartment };
  }
  const met = [...apartment.met, id];
  const next = writeApartment(save, { met }, `met:${id}`, at);
  return {
    ok: true,
    save: next,
    person,
    line: apartment.met.length === 0 ? person.lines.first : person.lines.studio,
    apartment: readApartment(next),
  };
}

/** Set the recording corner up. Needs the gear packed at home, not a purchase. */
export function setupStudio(save, at = Date.now()) {
  const apartment = readApartment(save);
  if (!apartment.lease) return { ok: false, reason: 'Set the studio up after you have a place.', save };
  if (!apartment.movedIn.includes('boxes')) return { ok: false, reason: 'The gear is still in the boxes.', save };
  if (apartment.studio) return { ok: true, save, already: true, line: 'The recording corner is already live.', apartment };
  const next = writeApartment(save, { studio: true, studioSetupAt: at }, 'studio-setup', at);
  const withStep = moveInStep(next, 'studio', at);
  return {
    ok: true,
    save: withStep.save,
    line: 'Interface on the desk, monitors on the sill, headphones on the hook. 2B has a studio.',
    apartment: readApartment(withStep.save || next),
  };
}

const RENT_PERIOD_DAYS = 30;
const RENT_RECEIPT_LIMIT = 12;

export function rentStatus(save, { day = null } = {}) {
  const apartment = readApartment(save);
  if (!apartment.lease) return { leased: false, due: false, monthly: 0, nextDueDay: null };
  const currentDay = Number.isFinite(day) ? Math.max(1, Math.trunc(day)) : Math.max(1, Math.trunc(Number(save?.world?.day)) || 1);
  const nextDueDay = Math.trunc(Number(apartment.lease.nextDueDay));
  const monthly = apartment.lease.monthly;
  const daysUntilDue = nextDueDay - currentDay;
  const periodsDue = daysUntilDue > 0 ? 0 : 1 + Math.floor(-daysUntilDue / RENT_PERIOD_DAYS);
  return {
    leased: true,
    unit: apartment.lease.number,
    monthly,
    nextDueDay,
    daysUntilDue,
    currentDay,
    due: periodsDue > 0,
    periodsDue,
    balanceDue: periodsDue * monthly,
    paidDays: [...apartment.rentPaid],
    receipts: [...(Array.isArray(apartment.rentReceipts) ? apartment.rentReceipts : [])].reverse(),
  };
}

export function payRent(save, { day = null, at = Date.now(), all = false, expectedDueDay = null } = {}) {
  const status = rentStatus(save, { day });
  if (!status.leased) return { ok: false, reason: 'No lease to pay rent on.', save };
  if (expectedDueDay !== null && expectedDueDay !== status.nextDueDay) {
    return { ok: false, reason: 'The rent schedule changed. Check the current balance before paying.', save };
  }
  if (!status.due) {
    return { ok: false, reason: `Rent is not due until day ${status.nextDueDay}.`, save };
  }
  const periods = all === true ? status.periodsDue : 1;
  const amount = periods * status.monthly;
  if (!Number.isSafeInteger(periods) || !Number.isSafeInteger(amount) || amount <= 0) {
    return { ok: false, reason: 'The rent balance could not be verified.', save };
  }
  const cash = round(save?.profile?.cash);
  if (cash < amount) {
    return { ok: false, reason: `Rent is $${amount.toLocaleString('en-US')}. You have $${cash.toLocaleString('en-US')}.`, save };
  }
  const apartment = readApartment(save);
  const lease = { ...apartment.lease, nextDueDay: status.nextDueDay + periods * RENT_PERIOD_DAYS, paidTotal: (Number(apartment.lease.paidTotal) || 0) + amount };
  const receipt = {
    unit: apartment.lease.number,
    firstDueDay: status.nextDueDay,
    lastDueDay: lease.nextDueDay - RENT_PERIOD_DAYS,
    paidDay: status.currentDay,
    periods,
    amount,
  };
  const next = writeApartment(
    { ...save, profile: { ...save.profile, cash: cash - amount } },
    { lease, rentPaid: [...new Set([...apartment.rentPaid, status.currentDay])], rentReceipts: [...(Array.isArray(apartment.rentReceipts) ? apartment.rentReceipts : []), receipt].slice(-RENT_RECEIPT_LIMIT) },
    'rent-paid',
    at,
  );
  return { ok: true, save: next, receipt, paid: amount, line: `Rent paid · $${amount.toLocaleString('en-US')} · ${receipt.unit} · ${periods} ${periods === 1 ? 'installment' : 'installments'}` };
}

export function apartmentSummary(save, { day = null } = {}) {
  const apartment = readApartment(save);
  const rent = rentStatus(save, { day });
  return {
    building: BUILDING,
    leased: Boolean(apartment.lease),
    lease: apartment.lease,
    movedIn: [...apartment.movedIn],
    moveInTotal: MOVE_IN.length - 1,
    movedInComplete: MOVE_IN.filter((row) => row.id !== 'lease').every((row) => apartment.movedIn.includes(row.id)),
    met: [...apartment.met],
    metTotal: NEIGHBORS.length,
    studio: apartment.studio,
    rent,
    availableUnits: listUnits({ includeOccupied: false }).length,
    rows: MOVE_IN.map((row) => ({
      ...row,
      done: row.id === 'lease' ? Boolean(apartment.lease) : row.id === 'keys' ? apartment.keys : apartment.movedIn.includes(row.id),
    })),
  };
}
