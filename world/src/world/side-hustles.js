import { levelForXp } from './avatar-config.js';

/** Optional road jobs. Only a completed, in-person handoff pays a receipt. */
const stop = (sceneId, x, z, label, place, radius = 2.5) => Object.freeze({sceneId,x,z,label,place,radius});
const contract = (id, title, pickupAction, deliveryAction, pay, reputation, xp, pickup, destination) =>
  Object.freeze({id,title,pickupAction,deliveryAction,pay,reputation,xp,pickup,destination});

export const SIDE_HUSTLES = Object.freeze([
  contract('vip-chauffeur', 'VIP Chauffeur Ride', 'pick up the VIP', 'drop off the VIP', 340, 2, 36,
    stop('scene-neighborhood', 15.3, 34, 'Chester Market pickup bay', 'Chester'),
    stop('scene-corridor', -46, 613, 'Rock Hill Fuel & Go guest bay', 'Rock Hill')),
  contract('studio-equipment', 'Studio Equipment Run', 'load the studio equipment', 'unload the studio equipment', 420, 2, 44,
    stop('scene-corridor', -47, 619.5, 'Rock Hill Fuel & Go courier bay', 'Rock Hill'),
    stop('scene-district', -125, -107.4, 'Studio 808 load-in', 'Charlotte')),
  contract('record-crate', 'Record Crate Delivery', 'load the record crates', 'deliver the record crates', 480, 3, 52,
    stop('scene-district', -76, -107.4, 'Vinyl & Tape pickup bay', 'Charlotte'),
    stop('scene-neighborhood', 15.3, 30, 'Chester Market delivery bay', 'Chester', 1.7)),
]);

const byId = new Map(SIDE_HUSTLES.map(job => [job.id, job]));
const boundedInt = (n, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) ? Math.max(0, Math.min(n,max)) : 0;
const balance = n => Number.isFinite(n) ? Math.max(0,n) : 0;
const inBay = (point, scene, x, z) => scene === point.sceneId && Number.isFinite(x) && Number.isFinite(z) &&
  (x-point.x)**2+(z-point.z)**2 <= point.radius**2;
const occupied = (point, context) => inBay(point,context.sceneId,context.x,context.z);
const ready = c => c.onDriverSeat === true && c.freeRoam === true && !c.otherFare &&
  typeof c.vehicleId === 'string' && c.vehicleId.length > 0 && c.vehicleId.length <= 64 &&
  Number.isFinite(c.speed) && Math.abs(c.speed) <= .75;
const money = n => '$' + n.toLocaleString('en-US');

export function readSideHustles(save) {
  const data = save?.world?.sideHustles || {};
  const sequence = boundedInt(data.sequence);
  const active = data.active;
  const settled = boundedInt(data.settled, sequence);
  const valid = active && byId.has(active.id) && sequence > 0 && active.receipt === sequence &&
    typeof active.vehicleId === 'string' && active.vehicleId.length > 0 && active.vehicleId.length <= 64;
  return {
    sequence, settled,
    active: valid ? {id:active.id, receipt:sequence, vehicleId:active.vehicleId} : null,
    completed: Object.fromEntries(SIDE_HUSTLES.map(job=>[job.id,boundedInt(data.completed?.[job.id],settled)])),
  };
}

export function sideHustleMarkers(save, sceneId) {
  const ledger = readSideHustles(save);
  if (!ledger.active) return SIDE_HUSTLES.filter(job => job.pickup.sceneId===sceneId).map(job => ({
    ...job.pickup, label: job.title + ' · ' + money(job.pay), id: job.id + ':pickup', kind:'location',
  }));
  const job = byId.get(ledger.active.id);
  return [job.destination, job.pickup].filter(stop=>stop.sceneId===sceneId).map(point=>({
    ...point,
    id:job.id+(point===job.destination?':delivery':':return'),
    label:point===job.destination?job.title+' · '+job.destination.label:'Return '+job.title+' · no payout',
    kind:'location',
  }));
}

/** Exact physical berth is required; passing near it at speed can't auto-accept. */
export function nearSideHustleBay(sceneId, x, z) {
  // A fixed six-berth broad phase avoids creating a ledger/interaction
  // payload on driving frames away from a contract.
  return SIDE_HUSTLES.some(job =>
    inBay(job.pickup,sceneId,x,z) || inBay(job.destination,sceneId,x,z));
}

export function sideHustlePrompt(save, context) {
  if (context.onDriverSeat !== true || context.freeRoam !== true || context.otherFare) return null;
  const active = readSideHustles(save).active;
  const job = active ? byId.get(active.id) : SIDE_HUSTLES.find(entry=>occupied(entry.pickup,context));
  if (!job) return null;
  const delivering = Boolean(active && occupied(job.destination,context));
  if (active && !delivering && !occupied(job.pickup,context)) return null;
  const action = active ? delivering ? 'deliver' : 'return' : 'accept';
  const verb = action==='accept' ? job.pickupAction : action==='deliver' ? job.deliveryAction : 'return the job without pay';
  const due = action==='return' ? '' : ' · '+money(job.pay);
  if (!ready(context)) return { label:'Stop in the bay to '+verb+due };
  if (delivering && context.vehicleId!==active.vehicleId)
    return { label:'Bring the original vehicle to '+job.destination.label };
  return { action, id:job.id, receipt:active?.receipt ?? null, label:action==='return' ? 'Press E for the dispatch desk · get out or return the job' : 'Press E to '+verb+due };
}

export function activeSideHustle(save) {
  const active = readSideHustles(save).active;
  return active ? { ...active, job:byId.get(active.id) } : null;
}

export function transactSideHustle(save, request, context) {
  const reject = reason => ({ ok:false, save, reason });
  const offer = sideHustlePrompt(save,context);
  if (!save?.profile || !offer?.action || offer.id!==request?.id || offer.action!==request.action || offer.receipt!==request.receipt)
    return reject('Stop in the signed bay as the driver to use the current contract.');
  const ledger = readSideHustles(save);
  const job = byId.get(offer.id);
  const paid = offer.action==='deliver';
  const started = offer.action==='accept';
  if (started) {
    if (ledger.sequence >= Number.MAX_SAFE_INTEGER) return reject('The contract ledger is full.');
    ledger.sequence++;
    ledger.active = {id:job.id, receipt:ledger.sequence, vehicleId:context.vehicleId};
  } else {
    ledger.active = null;
    if (paid) {
      ledger.settled++;
      ledger.completed[job.id]++;
    }
  }
  const xp=balance(save.profile.xp)+job.xp;
  return {ok:true, action:offer.action, job, reward:paid?job.pay:0,
    line:started ? job.title+' · drive to '+job.destination.label+' ('+job.destination.place+')'
      : paid ? job.title+' complete · '+money(job.pay)+' paid' : job.title+' returned · no payout',
    save:{
      ...save, world:{...save.world,sideHustles:ledger},
      profile:paid ? {...save.profile, cash:balance(save.profile?.cash)+job.pay,
        reputation:balance(save.profile?.reputation)+job.reputation,
        xp} : save.profile,
      progress: paid ? {...save.progress,xp,level:levelForXp(xp).level} : save.progress,
    },
  };
}
