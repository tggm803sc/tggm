/**
 * TGG World — the physical dealership.
 *
 * `dealership.js` owns the money and the ownership record; this module owns the
 * place: the plot, the plinths, the signage, the car on each plinth, the
 * approach trigger and the test-drive loop. It returns plain descriptors (no
 * three.js) so the runtime can build meshes from them and the layout can be
 * tested headless.
 *
 * One ownership ledger only: the displayed car reads the same
 * `world.garage.vehicles` record the garage and the phone read, and a purchase
 * goes through `dealershipAction` in `dealer-actions.js`. Nothing here keeps a
 * second list of what the player owns.
 */
import {
  SHOWROOM,
  approachSlot,
  garageSlots,
  paintOptions,
  showroomFloor,
  testDrivePlan,
} from '../dealership.js';
import { garageVehicles, activeVehicleId } from '../garage.js';

/** Plot and building, in district-local metres. */
export const DEALERSHIP_PLOT = Object.freeze({
  width: 42,
  depth: 30,
  buildingHeight: 8.6,
  glazingHeight: 6.2,
  forecourtDepth: 8,
  kerbHeight: 0.16,
});

/** Signage lines the renderer puts on the fascia. */
export function dealershipSignage() {
  return {
    text: SHOWROOM.label,
    subtitle: 'Meridian · motors & ownership',
    height: SHOWROOM.signHeight,
    lines: ['TGG MOTOR GROUP', 'SHOWROOM OPEN', 'TEST DRIVES FROM THE FORECOURT'],
  };
}

/**
 * The car standing on one plinth.
 *
 * Owned classes show the paint the player actually chose; showroom classes show
 * the class paint from `vehicle-config`. `reg` is the saved plate when the
 * player owns the car, so the model on the floor matches the one in the garage.
 */
export function vehicleDisplay(save, slot) {
  if (!slot) return null;
  const owned = garageVehicles(save).find((vehicle) => vehicle.id === slot.id) || null;
  return {
    vehicleId: slot.id,
    name: owned?.name || slot.name,
    plate: owned?.plate || 'SHOWROOM',
    owned: Boolean(owned),
    paint: owned?.paint || slot.paint,
    condition: owned?.condition ?? 100,
    fuel: owned?.fuel ?? 100,
    price: slot.price,
    resale: owned ? slot.resale : null,
    pose: { ...slot.plinth },
    plinth: { radius: slot.plinth.radius, height: 0.22, ring: SHOWROOM.plinthRadius },
  };
}

/** The trigger a player standing at `player` can use, in priority order. */
export function sceneInteractions(save, player) {
  const floor = showroomFloor(save);
  const near = approachSlot(floor, player);
  if (!near) return { atSlot: null, actions: [] };
  const slot = near.slot;
  const owned = garageVehicles(save).some((vehicle) => vehicle.id === slot.id);
  const active = activeVehicleId(save) === slot.id;
  const actions = [{ id: 'inspect', label: `Inspect ${slot.name}`, radius: slot.inspectRadius }];
  actions.push({ id: 'interior', label: 'Sit inside', radius: slot.inspectRadius });
  if (!owned) {
    actions.push({ id: 'testDrive', label: `Test drive ${slot.name}`, requires: 'licence' });
    actions.push({ id: 'buyVehicle', label: `Buy for $${slot.price.toLocaleString('en-US')}`, price: slot.price });
  } else if (!active) {
    actions.push({ id: 'retrieve', label: 'Make this my active vehicle' });
    actions.push({ id: 'sellVehicle', label: `Sell for $${slot.resale.toLocaleString('en-US')}`, price: slot.resale });
  }
  actions.push({ id: 'paint', label: 'Choose paint', options: paintOptions() });
  return { atSlot: slot, distance: near.distance, actions, owned, active };
}

/** The test-drive loop around the block, starting on the forecourt. */
export function testDriveRoute(save) {
  const start = { x: SHOWROOM.position.x, z: SHOWROOM.position.z + 6, heading: 0 };
  return {
    start,
    radius: SHOWROOM.testDriveRadius,
    waypoints: [
      { x: start.x, z: start.z, heading: start.heading, kind: 'start' },
      { x: SHOWROOM.position.x + 18, z: SHOWROOM.position.z + 26, kind: 'straight' },
      { x: SHOWROOM.position.x - 10, z: SHOWROOM.position.z + 40, kind: 'turn' },
      { x: SHOWROOM.position.x - 26, z: SHOWROOM.position.z + 14, kind: 'return' },
      { x: start.x, z: start.z, kind: 'finish' },
    ],
    plan: (vehicleId) => testDrivePlan(save, vehicleId),
  };
}

/**
 * Everything the renderer and the interaction system need for this location.
 *
 * `bounds` is the walkable footprint, `entry` is the approach trigger, and each
 * plinth carries its own pose, radius and displayed car.
 */
export function buildDealershipScene(save) {
  const floor = showroomFloor(save);
  return {
    id: SHOWROOM.id,
    sceneId: SHOWROOM.sceneId,
    label: SHOWROOM.label,
    plot: { ...DEALERSHIP_PLOT, position: { ...SHOWROOM.position } },
    signage: dealershipSignage(),
    entry: { ...floor.entry },
    bounds: {
      minX: SHOWROOM.position.x - DEALERSHIP_PLOT.width / 2,
      maxX: SHOWROOM.position.x + DEALERSHIP_PLOT.width / 2,
      minZ: SHOWROOM.position.z - DEALERSHIP_PLOT.depth / 2,
      maxZ: SHOWROOM.position.z + DEALERSHIP_PLOT.forecourtDepth,
    },
    plinths: floor.slots.map((slot) => ({
      slot: slot.slot,
      pose: { ...slot.plinth },
      radius: slot.plinth.radius,
      display: vehicleDisplay(save, slot),
    })),
    triggers: {
      entry: { ...floor.entry },
      testDrive: testDriveRoute(save).start,
    },
    route: testDriveRoute(save),
    lighting: {
      key: { position: { x: SHOWROOM.position.x - 12, y: 9, z: SHOWROOM.position.z + 8 }, intensity: 2.4 },
      fill: { position: { x: SHOWROOM.position.x + 14, y: 7, z: SHOWROOM.position.z - 6 }, intensity: 1.1 },
      plinth: { intensity: 0.7, height: 0.35 },
    },
  };
}

/**
 * Save-time update for a completed purchase at the counter.
 *
 * The scene does not own money: it takes the save the action handler returned
 * and parks the new car in the first free bay so it is there when the player
 * walks back out. No new ownership list is created.
 */
export function parkPurchasedVehicle(save, vehicleId) {
  const garage = save?.world?.garage || {};
  if (!Array.isArray(garage.vehicles) || !garage.vehicles.some((vehicle) => vehicle.id === vehicleId)) {
    return { ok: false, reason: 'That purchase is not in the garage record.' };
  }
  // Start from the bays the garage already derives, so a save that has never
  // written `slots` still parks the new car beside the cars it already owns
  // instead of on top of bay 0.
  const slots = garageSlots(save).map((entry) => entry.vehicleId);
  while (slots.length < 6) slots.push(null);
  const withSlots = (next, slot) => ({
    ok: true,
    slot,
    // Written even when the bay was already derived: the bay has to survive a
    // reload as an assignment, not be re-guessed each session.
    save: { ...save, world: { ...(save.world || {}), garage: { ...garage, slots: next } } },
  });
  if (slots.includes(vehicleId)) return withSlots(slots, slots.indexOf(vehicleId));
  const free = slots.indexOf(null);
  if (free < 0) return { ok: false, reason: 'No free bay.' };
  slots[free] = vehicleId;
  return withSlots(slots, free);
}
