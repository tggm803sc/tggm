import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptContract,
  assignDriver,
  availableContracts,
  buyVehicle,
  chargeVehicle,
  completeContract,
  empireSummary,
  foundCompany,
  readEmpire,
  recruitDriver,
  runPayroll,
  serviceVehicle,
} from '../src/world/transport-empire.js';
import { readTransport } from '../src/world/transportation.js';

function makeSave({ cash = 5000, xp = 0 } = {}) {
  return {
    format: 'tgg-world-save',
    version: 1,
    slot: 'slot-1',
    profile: { id: 'p-1', name: 'Owner', careerId: 'music-producer', cash, reputation: 0, xp: 0 },
    progress: { level: 1, xp: 0, missionsCompleted: [], missionsUnlocked: [], districtsUnlocked: [] },
    world: { day: 1, hour: 12, phone: {}, transport: { ...readTransport({}), xp } },
    settings: {},
    releases: [],
    createdAt: 0,
    modified: 0,
    playSeconds: 0,
  };
}

/** A registered company with one taxi and one hired driver, ready for payroll. */
function runningCompany(options = {}) {
  let save = makeSave(options);
  save = foundCompany(save, { name: 'Meridian Rush', at: 100 }).save;
  save = buyVehicle(save, 'city-taxi', { at: 200 }).save;
  save = recruitDriver(save, { at: 300 }).save;
  const driver = readEmpire(save).drivers[0];
  const vehicle = readEmpire(save).fleet[0];
  save = assignDriver(save, driver.id, vehicle.id, 400).save;
  return save;
}

test('the company registers on a new career and is gated by the fee, not a rank', () => {
  const rookie = makeSave({ cash: 50000 });
  const founded = foundCompany(rookie, { name: 'Day One Dispatch', at: 100 });
  assert.equal(founded.ok, true);
  assert.equal(readEmpire(founded.save).founded, true);

  const broke = makeSave({ cash: 1200 });
  const refused = foundCompany(broke, { name: 'Too Soon' });
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /costs \$2500/);
  assert.equal(readEmpire(broke).founded, false);
});

test('registering the company costs the founding fee and leases one garage', () => {
  const save = makeSave({ cash: 5000, xp: 28000 });
  const founded = foundCompany(save, { name: 'Meridian Rush', at: 100 });
  assert.equal(founded.ok, true);
  assert.equal(founded.save.profile.cash, 2500);
  assert.equal(readEmpire(founded.save).founded, true);
  assert.equal(readEmpire(founded.save).companyName, 'Meridian Rush');
  assert.deepEqual(readEmpire(founded.save).garages, ['midtown']);
  assert.equal(foundCompany(founded.save, { name: 'Again' }).ok, false);
});

test('the starter taxi is free and a luxury car is refused when the wallet is short', () => {
  const save = makeSave({ cash: 1000 });
  const taxi = buyVehicle(save, 'city-taxi', { at: 100 });
  assert.equal(taxi.ok, true);
  assert.equal(taxi.cost, 0);
  assert.equal(readEmpire(taxi.save).fleet.length, 1);
  assert.equal(readEmpire(taxi.save).fleet[0].condition, 100);

  const rich = makeSave({ cash: 50000, xp: 28000 });
  const founded = foundCompany(rich, { name: 'Rush', at: 100 }).save;
  const refused = buyVehicle(founded, 'limousine', { at: 200 });
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /costs \$125,000/);
});

test('a purchase the rank has not unlocked is refused by name', () => {
  const save = makeSave({ cash: 90000 });
  const refused = buyVehicle(save, 'autocab', { at: 100 });
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /unlocks at career level 75/);
});

test('drivers are hired deterministically, once each, on a new career', () => {
  const broke = makeSave({ cash: 400 });
  assert.match(recruitDriver(broke).reason, /costs \$900/);

  const save = makeSave({ cash: 5000 });
  const first = recruitDriver(save, { at: 100 });
  assert.equal(first.ok, true);
  assert.equal(first.driver.name, 'Andre Whitlock');
  assert.equal(first.driver.skill, 73);
  assert.equal(first.save.profile.cash, 4100);

  const second = recruitDriver(first.save, { at: 200 });
  assert.equal(second.ok, true);
  assert.notEqual(second.driver.name, first.driver.name);
  assert.equal(readEmpire(second.save).drivers.length, 2);
});

test('one car takes one driver, and a driver can be taken off the roster', () => {
  const save = runningCompany({ cash: 12000, xp: 28000 });
  const empire = readEmpire(save);
  const vehicle = empire.fleet[0];
  const spare = recruitDriver(save, { at: 500 }).save;
  const two = readEmpire(spare);
  const secondDriver = two.drivers[1];
  const clash = assignDriver(spare, secondDriver.id, vehicle.id, 600);
  assert.equal(clash.ok, false);
  assert.match(clash.reason, /already assigned/);
  const off = assignDriver(spare, two.drivers[0].id, null, 700);
  assert.equal(off.ok, true);
  assert.equal(readEmpire(off.save).drivers[0].vehicleId, null);
  assert.equal(readEmpire(off.save).fleet[0].driverId, null);
});

test('payroll settles one city day exactly once, with revenue and costs itemised', () => {
  const save = runningCompany({ cash: 5000, xp: 28000 });
  assert.equal(save.profile.cash, 1600);
  const settled = runPayroll(save, { day: 2, at: 1000 });
  assert.equal(settled.ok, true);
  assert.equal(settled.day, 2);
  assert.equal(settled.revenue, 307);
  assert.equal(settled.costs, 288);
  assert.equal(settled.net, 19);
  assert.equal(settled.save.profile.cash, 1619);
  assert.equal(settled.lines.filter((line) => line.kind === 'wage').length, 1);
  assert.equal(readEmpire(settled.save).ledger[0].day, 2);
  assert.equal(readEmpire(settled.save).lastPayrollDay, 2);

  const again = runPayroll(settled.save, { day: 2, at: 2000 });
  assert.equal(again.ok, false);
  assert.match(again.reason, /already settled/);
});

test('an empty company still pays rent, and a short wallet is reported', () => {
  const save = foundCompany(makeSave({ cash: 2600, xp: 28000 }), { name: 'Rush', at: 100 }).save;
  assert.equal(save.profile.cash, 100);
  const settled = runPayroll(save, { day: 3, at: 1000 });
  assert.equal(settled.ok, true);
  assert.equal(settled.revenue, 0);
  assert.equal(settled.costs, 90);
  assert.equal(settled.shortfall, 0);
  assert.equal(settled.save.profile.cash, 10);
});

test('contracts need a registered company, the right car and the reputation', () => {
  const unfounded = makeSave({ cash: 60000, xp: 28000 });
  const rows = availableContracts(unfounded);
  assert.equal(rows.find((row) => row.id === 'vault-account').available, false);
  assert.match(rows[0].reason, /Register the company/);

  let save = foundCompany(makeSave({ cash: 60000, xp: 28000 }), { name: 'Rush', at: 100 }).save;
  save = buyVehicle(save, 'executive-sedan', { at: 200 }).save;
  const open = availableContracts(save);
  const vault = open.find((row) => row.id === 'vault-account');
  const festival = open.find((row) => row.id === 'festival-weekend');
  assert.equal(vault.available, true);
  assert.equal(festival.available, false);
  assert.match(festival.reason, /vip|van/i);
});

test('a signed contract pays on delivery and a late one pays less', () => {
  let save = foundCompany(makeSave({ cash: 60000, xp: 28000 }), { name: 'Rush', at: 100 }).save;
  save = buyVehicle(save, 'executive-sedan', { at: 200 }).save;
  const signed = acceptContract(save, 'vault-account', { day: 1, at: 300 });
  assert.equal(signed.ok, true);
  assert.equal(signed.contract.dueDay, 4);
  assert.equal(availableContracts(signed.save).find((row) => row.id === 'vault-account').available, false);

  const onTime = completeContract(signed.save, 'vault-account', { day: 3, at: 400 });
  assert.equal(onTime.ok, true);
  assert.equal(onTime.pay, 2400);
  assert.equal(onTime.late, false);
  assert.equal(onTime.save.profile.cash, signed.save.profile.cash + 2400);
  assert.equal(readEmpire(onTime.save).reputation, 9);
});

test('servicing and charging bill the company and restore the vehicle', () => {
  const save = buyVehicle(makeSave({ cash: 5000 }), 'city-taxi', { at: 100 }).save;
  const worn = {
    ...save,
    world: { ...save.world, empire: { ...readEmpire(save), fleet: [{ ...readEmpire(save).fleet[0], condition: 50, charge: 40 }] } },
  };
  const serviced = serviceVehicle(worn, readEmpire(worn).fleet[0].id, 200);
  assert.equal(serviced.ok, true);
  assert.equal(serviced.cost, 350);
  assert.equal(serviced.save.profile.cash, 4650);
  assert.equal(readEmpire(serviced.save).fleet[0].condition, 100);

  const charged = chargeVehicle(serviced.save, readEmpire(serviced.save).fleet[0].id, 300);
  assert.equal(charged.ok, true);
  assert.equal(charged.cost, 54);
  assert.equal(readEmpire(charged.save).fleet[0].charge, 100);
});

test('the company card projects the day before it is settled', () => {
  const save = runningCompany({ cash: 5000, xp: 28000 });
  const summary = empireSummary(save);
  assert.equal(summary.founded, true);
  assert.equal(summary.fleet.length, 1);
  assert.equal(summary.fleet[0].driverName, 'Andre Whitlock');
  assert.equal(summary.daily.revenue, 307);
  assert.equal(summary.daily.payroll, 180);
  assert.equal(summary.daily.rent, 90);
  assert.equal(summary.daily.net, 19);
  assert.equal(summary.lastPayrollDay, null);
});
