/** The phone operates one live player vehicle. Other owned cars may be checked
 * into a named garage, not cloned into inactive districts. Only location IDs,
 * never arbitrary destination coordinates supplied by the phone, are saved. */
import { readApartment } from './life/apartments.js';
import { ownsStorefront } from './storefront-empire.js';
import { CHESTER_MOTORS_YARD } from './life/chester-motors-yard-layout.js';
import { familyToChester } from './life/chester-property-layout.js';
import { isVehicleType } from './game/vehicle-config.js';

const chester = Object.freeze({ x: -5.6, z: 16.5, heading: 0 });
const spot = (id, label, sceneId, bay, journey) => Object.freeze({
  id,label,sceneId,bay:Object.freeze(bay),journey,
});
export const VALET_SITES = Object.freeze([
  spot('chester-driveway','Chester Driveway','scene-neighborhood',familyToChester(chester),'chester'),
  spot('2b-garage','Apartment 2B Garage','scene-apartments',{ x: 8.8, z: 22.5, heading: 0 },'charlotte'),
  spot('uptown-valet','Uptown Penthouse Valet','scene-district',{ x: 111, z: -114.35, heading: Math.PI/2 },'meridian'),
  spot('motors-yard','TGG Motors Yard','scene-neighborhood',CHESTER_MOTORS_YARD.valet,'chester'),
]);

export const ownedValetVehicles = save => Array.isArray(save?.world?.garage?.vehicles)
  ? save.world.garage.vehicles.filter(vehicle => isVehicleType(vehicle?.id)) : [];

export function garageSiteAccess(save, id) {
  if (id === '2b-garage') {
    const a = readApartment(save);
    if (a.lease?.unitId !== '2b' || !a.keys) return 'Collect your Apartment 2B keys first.';
  } else if (id === 'uptown-valet' && !ownsStorefront(save,'uptown-penthouse')) {
    return 'Purchase the Uptown Penthouse first.';
  }
  return '';
}

export function valetSitesForScene(sceneId, sceneInfo) {
  return VALET_SITES.flatMap(site => {
    if (site.id === 'chester-driveway' && sceneInfo?.home && sceneInfo?.street) {
      return [{ ...site, bay: { ...chester, z: chester.z + (sceneInfo.familyPlotOffsetZ ?? 0) } }];
    }
    if (site.id==='motors-yard' && sceneInfo?.connectedChester) {
      return [{ ...site,bay:{ ...site.bay,z:site.bay.z+(sceneInfo.street?.root?.position.z??0) } }];
    }
    return site.sceneId === sceneId ? [site] : [];
  });
}

export function readValet(save) {
  const raw = save?.world?.garage?.valet;
  const owned = new Set(ownedValetVehicles(save).map(row => row.id));
  const isSite = id => VALET_SITES.some(site => site.id === id);
  const isOwned = id => typeof id === 'string' && owned.has(id);
  const stored = Object.fromEntries(Object.entries(raw?.stored || {}).filter(([id,site]) => isOwned(id) && isSite(site)));
  // Refuse inconsistent imports rather than declaring a parked vehicle live.
  const checkedOut = isOwned(raw?.checkedOut) && !Object.hasOwn(stored,raw.checkedOut) ? raw.checkedOut : null;
  const prior = raw?.lastReceipt;
  const lastReceipt = prior && isOwned(prior.vehicleId) && isSite(prior.siteId)
    && (prior.from == null || isSite(prior.from)) && ['store','summon'].includes(prior.kind)
    ? { kind:prior.kind, vehicleId:prior.vehicleId, siteId:prior.siteId, from:prior.from ?? null } : null;
  return { stored, checkedOut, lastReceipt };
}

export function transactValet(save, { kind, vehicleId, siteId }) {
  const vehicle = ownedValetVehicles(save).find(({id}) => id === vehicleId);
  const site = VALET_SITES.find(({id}) => id === siteId);
  const fail = reason => ({ ok:false, reason, save });
  if (!vehicle) return fail('That vehicle is not in your collection.');
  if (!site) return fail('Unknown garage.');
  const locked = garageSiteAccess(save,siteId);
  if (locked) return fail(locked);
  const valet = readValet(save);
  const from = valet.stored[vehicleId] ?? null;
  if (kind === 'store') {
    if (from) return fail('That vehicle is already stored.');
    if (valet.checkedOut && valet.checkedOut !== vehicleId) return fail('Another vehicle is checked out.');
    valet.stored[vehicleId] = siteId;
    valet.checkedOut = null;
  } else if (kind === 'summon') {
    if (valet.checkedOut) return fail('Store the checked-out vehicle first.');
    delete valet.stored[vehicleId];
    valet.checkedOut = vehicleId;
  } else return fail('Unknown garage action.');
  valet.lastReceipt = { kind,vehicleId,siteId,from };
  const line = kind === 'store' ? `${vehicle.name} stored · ${site.label}`
    : `${vehicle.name} ready · ${site.label}${from && from !== siteId ? ' · from ' + VALET_SITES.find(row=>row.id===from).label : ''}`;
  return { ok:true, line, save:{ ...save, world:{ ...save.world,
    garage:{ ...save.world.garage, valet, activeVehicleId:vehicleId },
  } } };
}
