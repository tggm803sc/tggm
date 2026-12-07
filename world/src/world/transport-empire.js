/**
 * TGG TRANSPORTATION EMPIRE — fleet, drivers, expenses and contracts.
 *
 * The business half of the transportation career. A player buys cars, services
 * them, hires drivers, assigns cars to drivers, settles a daily payroll and
 * takes corporate contracts off the strength of their company reputation.
 *
 * Everything is local and deterministic. Nothing here spends money the player
 * does not have, and `runPayroll` can only pay a given city day once, so a
 * reload or a second midnight cannot bill the company twice.
 */
import { TRANSPORT_CONTRACTS, contractById, vehicleClassById } from './transport-data.js';
import { careerUnlocks, classUnlocked, readTransport } from './transportation.js';

export const COMPANY_FOUNDING_COST = 2500;
export const DRIVER_SIGNING_FEE = 900;
export const DRIVER_DAILY_WAGE = 180;
export const GARAGE_DAILY_RENT = 90;
// A skilled driver in a clean, charged car earns roughly twice their wage, so a
// one-car company is barely profitable and a garage of them is not.
export const DRIVER_REVENUE_PER_SKILL = 420;
export const GARAGE_IDS = ['midtown', 'waterfront', 'industrial'];

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const round = (value) => Math.round(Number(value) || 0);

const DRIVER_NAMES = [
  'Andre Whitlock',
  'Priya Raman',
  'Marco Deleon',
  'Yusuf Adeyemi',
  'Tessa Kowalski',
  'Owen Baptiste',
  'Lena Ortiz',
  'Curtis Vann',
];

export function empireDefaults() {
  return {
    companyName: null,
    founded: false,
    reputation: 0,
    fleet: [],
    drivers: [],
    garages: [],
    contracts: [],
    ledger: [],
    lastPayrollDay: null,
    lifetimeRevenue: 0,
    lifetimeCosts: 0,
  };
}

export function readEmpire(save) {
  const raw = save?.world?.empire || {};
  return {
    ...empireDefaults(),
    ...raw,
    fleet: Array.isArray(raw.fleet) ? raw.fleet : [],
    drivers: Array.isArray(raw.drivers) ? raw.drivers : [],
    garages: Array.isArray(raw.garages) ? raw.garages : [],
    contracts: Array.isArray(raw.contracts) ? raw.contracts : [],
    ledger: Array.isArray(raw.ledger) ? raw.ledger : [],
    reputation: Math.max(0, Number(raw.reputation) || 0),
    lifetimeRevenue: Math.max(0, Number(raw.lifetimeRevenue) || 0),
    lifetimeCosts: Math.max(0, Number(raw.lifetimeCosts) || 0),
  };
}

function withEmpire(save, empire, at = Date.now()) {
  return { ...save, world: { ...(save.world || {}), empire }, modified: at };
}

function spend(save, amount) {
  const cash = Number(save.profile?.cash) || 0;
  return { ...save, profile: { ...save.profile, cash: round(cash - amount) } };
}

/** Open the company. Gated on Business Owner (career level 40). */
export function foundCompany(save, { name = 'TGG Transportation', at = Date.now() } = {}) {
  const empire = readEmpire(save);
  if (empire.founded) return { ok: false, reason: 'The company is already registered.' };
  if (!careerUnlocks(save).has('garages')) {
    return { ok: false, reason: 'A dispatch office opens at Business Owner (career level 40).' };
  }
  const cash = Number(save.profile?.cash) || 0;
  if (cash < COMPANY_FOUNDING_COST) {
    return { ok: false, reason: `Registering the company costs $${COMPANY_FOUNDING_COST}. You have $${round(cash)}.` };
  }
  const clean = String(name || 'TGG Transportation').trim().slice(0, 40) || 'TGG Transportation';
  const next = {
    ...empire,
    founded: true,
    companyName: clean,
    garages: ['midtown'],
  };
  const out = withEmpire(spend(save, COMPANY_FOUNDING_COST), next, at);
  return {
    ok: true,
    save: out,
    company: clean,
    line: `${clean} is registered · midtown garage leased · -$${COMPANY_FOUNDING_COST}`,
  };
}

/**
 * Buy one vehicle for the fleet. The starter taxi is free and is the car the
 * player already drives, so a new company always has something to assign.
 */
export function buyVehicle(save, classId, { garageId = 'midtown', at = Date.now() } = {}) {
  const empire = readEmpire(save);
  const spec = vehicleClassById(classId);
  if (!spec) return { ok: false, reason: 'Unknown vehicle.' };
  if (!classUnlocked(save, spec.id)) {
    return { ok: false, reason: `${spec.name} unlocks at career level ${spec.unlockLevel}.` };
  }
  if (spec.price > 0 && !empire.founded) {
    return { ok: false, reason: 'Register the company before buying fleet vehicles.' };
  }
  const cash = Number(save.profile?.cash) || 0;
  if (cash < spec.price) {
    return { ok: false, reason: `${spec.name} costs $${spec.price.toLocaleString('en-US')}. You have $${round(cash).toLocaleString('en-US')}.` };
  }
  const index = empire.fleet.filter((entry) => entry.classId === spec.id).length + 1;
  const vehicle = {
    id: `fleet-${spec.id}-${index}-${at.toString(36)}`,
    classId: spec.id,
    name: `${spec.name} ${String(index).padStart(2, '0')}`,
    plate: `TGG ${String(100 + empire.fleet.length * 7).slice(-3)}`,
    condition: 100,
    charge: 100,
    odometer: 0,
    garageId: GARAGE_IDS.includes(garageId) ? garageId : 'midtown',
    driverId: null,
    boughtAt: at,
  };
  const next = {
    ...empire,
    fleet: [...empire.fleet, vehicle],
    garages: Array.from(new Set([...(empire.garages.length ? empire.garages : ['midtown']), vehicle.garageId])),
  };
  const out = withEmpire(spend(save, spec.price), next, at);
  return {
    ok: true,
    save: out,
    vehicle,
    cost: spec.price,
    line: spec.price
      ? `${vehicle.name} added to the fleet · -$${spec.price.toLocaleString('en-US')}`
      : `${vehicle.name} added to the fleet · no charge`,
  };
}

/** Service one fleet vehicle back to full condition. */
export function serviceVehicle(save, vehicleId, at = Date.now()) {
  const empire = readEmpire(save);
  const vehicle = empire.fleet.find((entry) => entry.id === vehicleId);
  if (!vehicle) return { ok: false, reason: 'That vehicle is not in the fleet.' };
  const spec = vehicleClassById(vehicle.classId);
  const missing = Math.max(0, 100 - (Number(vehicle.condition) || 0));
  if (!missing) return { ok: false, reason: 'That vehicle needs no service.' };
  const cost = Math.ceil(missing * (spec.klass === 'luxury' ? 11 : 7));
  const cash = Number(save.profile?.cash) || 0;
  if (cash < cost) return { ok: false, reason: `Service costs $${cost}. You have $${round(cash)}.` };
  const fleet = empire.fleet.map((entry) => (entry.id === vehicleId ? { ...entry, condition: 100 } : entry));
  const out = withEmpire(spend(save, cost), { ...empire, fleet }, at);
  return { ok: true, save: out, cost, line: `${vehicle.name} serviced · -$${cost}` };
}

/** Fuel or charge one fleet vehicle. */
export function chargeVehicle(save, vehicleId, at = Date.now()) {
  const empire = readEmpire(save);
  const vehicle = empire.fleet.find((entry) => entry.id === vehicleId);
  if (!vehicle) return { ok: false, reason: 'That vehicle is not in the fleet.' };
  const spec = vehicleClassById(vehicle.classId);
  const missing = Math.max(0, 100 - (Number(vehicle.charge) || 0));
  if (!missing) return { ok: false, reason: 'That vehicle is already full.' };
  const unit = spec.powertrain === 'charge' ? 0.45 : 0.9;
  const cost = Math.ceil(missing * unit);
  const cash = Number(save.profile?.cash) || 0;
  if (cash < cost) return { ok: false, reason: `Fuel costs $${cost}. You have $${round(cash)}.` };
  const fleet = empire.fleet.map((entry) => (entry.id === vehicleId ? { ...entry, charge: 100 } : entry));
  const out = withEmpire(spend(save, cost), { ...empire, fleet }, at);
  return {
    ok: true,
    save: out,
    cost,
    line: `${vehicle.name} ${spec.powertrain === 'charge' ? 'charged' : 'refuelled'} · -$${cost}`,
  };
}

/** Hire a driver. Gated on Fleet Manager (career level 30). */
export function recruitDriver(save, { name = null, at = Date.now() } = {}) {
  const empire = readEmpire(save);
  if (!careerUnlocks(save).has('drivers')) {
    return { ok: false, reason: 'Hiring opens at Fleet Manager (career level 30).' };
  }
  const cash = Number(save.profile?.cash) || 0;
  if (cash < DRIVER_SIGNING_FEE) {
    return { ok: false, reason: `Signing a driver costs $${DRIVER_SIGNING_FEE}. You have $${round(cash)}.` };
  }
  const taken = new Set(empire.drivers.map((entry) => entry.name));
  const pool = DRIVER_NAMES.filter((entry) => !taken.has(entry));
  if (!pool.length) return { ok: false, reason: 'Every available driver is already on the books.' };
  const pick = name && !taken.has(name) ? String(name).slice(0, 40) : pool[0];
  // Skill is deterministic on the payroll position, so the same save hires the
  // same roster in the same order.
  const skill = 55 + ((empire.drivers.length * 13 + pick.length * 7) % 40);
  const driver = {
    id: `driver-${empire.drivers.length + 1}-${at.toString(36)}`,
    name: pick,
    skill: clamp(skill, 45, 96),
    wage: DRIVER_DAILY_WAGE,
    vehicleId: null,
    hiredAt: at,
    rides: 0,
  };
  const out = withEmpire(spend(save, DRIVER_SIGNING_FEE), { ...empire, drivers: [...empire.drivers, driver] }, at);
  return {
    ok: true,
    save: out,
    driver,
    cost: DRIVER_SIGNING_FEE,
    line: `${driver.name} signed · skill ${driver.skill} · -$${DRIVER_SIGNING_FEE}`,
  };
}

/** Put a driver in a car, or take them out with `vehicleId: null`. */
export function assignDriver(save, driverId, vehicleId, at = Date.now()) {
  const empire = readEmpire(save);
  const driver = empire.drivers.find((entry) => entry.id === driverId);
  if (!driver) return { ok: false, reason: 'That driver is not on the books.' };
  if (vehicleId) {
    const vehicle = empire.fleet.find((entry) => entry.id === vehicleId);
    if (!vehicle) return { ok: false, reason: 'That vehicle is not in the fleet.' };
    const busy = empire.drivers.find((entry) => entry.vehicleId === vehicleId && entry.id !== driverId);
    if (busy) return { ok: false, reason: `${vehicle.name} is already assigned to ${busy.name}.` };
  }
  const fleet = empire.fleet.map((entry) => {
    if (entry.id === vehicleId) return { ...entry, driverId };
    if (entry.driverId === driverId) return { ...entry, driverId: null };
    return entry;
  });
  const drivers = empire.drivers.map((entry) => (entry.id === driverId ? { ...entry, vehicleId: vehicleId || null } : entry));
  const out = withEmpire(save, { ...empire, fleet, drivers }, at);
  const vehicle = fleet.find((entry) => entry.id === vehicleId);
  return {
    ok: true,
    save: out,
    line: vehicle ? `${driver.name} assigned to ${vehicle.name}.` : `${driver.name} taken off the roster for today.`,
  };
}

/**
 * Settle one city day of company money: wages, garage rent, maintenance and the
 * revenue the assigned drivers brought in. Refused when the day is already
 * settled, so it is safe to call from a reload or a duplicated midnight.
 */
export function runPayroll(save, { day = 1, at = Date.now() } = {}) {
  const empire = readEmpire(save);
  if (!empire.founded) return { ok: false, reason: 'No company to run payroll for.' };
  if (empire.lastPayrollDay === day) return { ok: false, reason: `Day ${day} is already settled.` };
  const lines = [];
  let revenue = 0;
  let costs = 0;
  const assigned = empire.drivers.filter((driver) => driver.vehicleId);
  assigned.forEach((driver) => {
    const vehicle = empire.fleet.find((entry) => entry.id === driver.vehicleId);
    const spec = vehicleClassById(vehicle?.classId);
    // A tired, dirty car earns less: condition and charge scale the day's take.
    const wear = clamp((Number(vehicle?.condition) || 0) / 100, 0.25, 1);
    const juice = clamp((Number(vehicle?.charge) || 0) / 100, 0.2, 1);
    const take = Math.round((driver.skill * DRIVER_REVENUE_PER_SKILL * wear * juice) / 100);
    revenue += take;
    lines.push({ driverId: driver.id, driver: driver.name, vehicleId: vehicle?.id, amount: take, kind: 'revenue', note: spec?.name || 'Fleet vehicle' });
  });
  empire.drivers.forEach((driver) => {
    costs += driver.wage;
    lines.push({ driverId: driver.id, driver: driver.name, amount: -driver.wage, kind: 'wage' });
  });
  const garages = empire.garages.length ? empire.garages : ['midtown'];
  garages.forEach((garageId) => {
    costs += GARAGE_DAILY_RENT;
    lines.push({ garageId, amount: -GARAGE_DAILY_RENT, kind: 'rent', note: `${garageId} garage` });
  });
  empire.fleet.forEach((vehicle) => {
    const spec = vehicleClassById(vehicle.classId);
    costs += spec.upkeep;
    lines.push({ vehicleId: vehicle.id, vehicle: vehicle.name, amount: -spec.upkeep, kind: 'upkeep' });
  });
  const net = revenue - costs;
  const cash = Number(save.profile?.cash) || 0;
  const paid = Math.min(cash, Math.max(0, costs));
  const next = {
    ...empire,
    lastPayrollDay: day,
    reputation: Math.max(0, empire.reputation + (net > 0 ? 1 : 0)),
    lifetimeRevenue: empire.lifetimeRevenue + revenue,
    lifetimeCosts: empire.lifetimeCosts + costs,
    ledger: [{ day, revenue, costs, net, at }, ...empire.ledger].slice(0, 20),
  };
  const out = withEmpire(
    { ...save, profile: { ...save.profile, cash: round(cash + revenue - paid) } },
    next,
    at,
  );
  return {
    ok: true,
    save: out,
    day,
    revenue,
    costs,
    net,
    shortfall: Math.max(0, costs - paid),
    lines,
    line: `Day ${day} settled · +$${revenue} revenue · -$${costs} costs · net ${net >= 0 ? '+' : '-'}$${Math.abs(net)}`,
  };
}

/** Company reputation rises with delivered work, not with time. */
export function awardCompanyReputation(save, points, at = Date.now()) {
  const empire = readEmpire(save);
  const amount = Math.max(0, Math.round(Number(points) || 0));
  if (!amount) return save;
  return withEmpire(save, { ...empire, reputation: empire.reputation + amount }, at);
}

/** Contracts the company can take today, with the blockers named. */
export function availableContracts(save) {
  const empire = readEmpire(save);
  const taken = new Set(empire.contracts.filter((entry) => entry.status === 'active').map((entry) => entry.id));
  const classes = new Set(empire.fleet.map((entry) => vehicleClassById(entry.classId).klass));
  return TRANSPORT_CONTRACTS.map((contract) => {
    const hasCar = classes.has(contract.requiresClass);
    const reputationOk = empire.reputation >= contract.minReputation;
    const active = taken.has(contract.id);
    const done = empire.contracts.some((entry) => entry.id === contract.id && entry.status === 'complete');
    return {
      ...contract,
      active,
      complete: done,
      available: !active && !done && empire.founded && hasCar && reputationOk,
      reason: !empire.founded
        ? 'Register the company first.'
        : !hasCar
          ? `Needs a ${vehicleClassById(classFor(contract.requiresClass)).name.toLowerCase()} in the fleet.`
          : !reputationOk
            ? `Company reputation ${empire.reputation}/${contract.minReputation}.`
            : active
              ? 'Signed and running.'
              : done
                ? 'Contract delivered.'
                : '',
    };
  });
}

/** Map a contract's required class to a representative vehicle class id. */
function classFor(klass) {
  const map = {
    taxi: 'city-taxi',
    executive: 'executive-sedan',
    vip: 'vip-suv',
    luxury: 'limousine',
    van: 'tour-van',
  };
  return map[klass] || 'city-taxi';
}

export function acceptContract(save, contractId, { day = 1, at = Date.now() } = {}) {
  const empire = readEmpire(save);
  const contract = contractById(contractId);
  if (!contract) return { ok: false, reason: 'Unknown contract.' };
  const row = availableContracts(save).find((entry) => entry.id === contractId);
  if (!row?.available) return { ok: false, reason: row?.reason || 'That contract is not open.' };
  const entry = {
    id: contract.id,
    title: contract.title,
    status: 'active',
    acceptedDay: day,
    dueDay: day + 3,
    pay: contract.pay,
    vehicles: contract.vehicles,
  };
  const out = withEmpire(save, { ...empire, contracts: [entry, ...empire.contracts] }, at);
  return { ok: true, save: out, contract: entry, line: `${contract.title} signed · due day ${entry.dueDay}` };
}

export function completeContract(save, contractId, { day = 1, at = Date.now() } = {}) {
  const empire = readEmpire(save);
  const contract = empire.contracts.find((entry) => entry.id === contractId && entry.status === 'active');
  if (!contract) return { ok: false, reason: 'No active contract with that id.' };
  const late = day > contract.dueDay;
  const pay = late ? Math.round(contract.pay * 0.7) : contract.pay;
  const contracts = empire.contracts.map((entry) =>
    entry.id === contractId ? { ...entry, status: 'complete', completedDay: day, paid: pay, late } : entry,
  );
  const next = {
    ...empire,
    contracts,
    reputation: empire.reputation + (late ? 3 : 9),
    lifetimeRevenue: empire.lifetimeRevenue + pay,
  };
  const cash = Number(save.profile?.cash) || 0;
  const out = withEmpire(
    {
      ...save,
      profile: {
        ...save.profile,
        cash: round(cash + pay),
        reputation: Math.round((Number(save.profile?.reputation) || 0) + (late ? 2 : 5)),
      },
    },
    next,
    at,
  );
  return {
    ok: true,
    save: out,
    pay,
    late,
    line: `${contract.title} delivered${late ? ' late' : ''} · +$${pay}`,
  };
}

/** The business card: fleet, payroll and what the company is worth to a client. */
export function empireSummary(save) {
  const empire = readEmpire(save);
  const fleet = empire.fleet.map((vehicle) => {
    const spec = vehicleClassById(vehicle.classId);
    const driver = empire.drivers.find((entry) => entry.id === vehicle.driverId) || null;
    return { ...vehicle, className: spec.name, klass: spec.klass, upkeep: spec.upkeep, driverName: driver?.name || null };
  });
  const payroll = empire.drivers.reduce((sum, driver) => sum + driver.wage, 0);
  const upkeep = empire.fleet.reduce((sum, vehicle) => sum + vehicleClassById(vehicle.classId).upkeep, 0);
  const rent = (empire.garages.length ? empire.garages : ['midtown']).length * GARAGE_DAILY_RENT;
  const projected = empire.drivers
    .filter((driver) => driver.vehicleId)
    .reduce((sum, driver) => {
      const vehicle = empire.fleet.find((entry) => entry.id === driver.vehicleId);
      const wear = clamp((Number(vehicle?.condition) || 0) / 100, 0.25, 1);
      const juice = clamp((Number(vehicle?.charge) || 0) / 100, 0.2, 1);
      return sum + Math.round((driver.skill * DRIVER_REVENUE_PER_SKILL * wear * juice) / 100);
    }, 0);
  return {
    founded: empire.founded,
    companyName: empire.companyName,
    reputation: empire.reputation,
    fleet,
    drivers: empire.drivers,
    garages: empire.garages,
    contracts: empire.contracts,
    ledger: empire.ledger,
    daily: { revenue: projected, payroll, upkeep, rent, net: projected - payroll - upkeep - rent },
    lifetime: { revenue: empire.lifetimeRevenue, costs: empire.lifetimeCosts },
    lastPayrollDay: empire.lastPayrollDay,
    canFound: !empire.founded && careerUnlocks(save).has('garages'),
    canHire: careerUnlocks(save).has('drivers'),
    careerXp: readTransport(save).xp,
  };
}
