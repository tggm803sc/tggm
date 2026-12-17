/** Hollywood Hills is an offline property deed, paid from the current career only. */
import { readSlice, writeSlice } from './life/life-save.js';
import { HUB_SCENE, readWorldTour } from './world-tour.js';

export const ESTATE_SCENE = 'scene-hollywood-estate';
export const ESTATE_PRICE = 12000;
export const ESTATE_SPAWN = Object.freeze({x:-5.3,z:6.38,y:0,heading:Math.PI*.78});
export const ESTATE_LAX_STOP = Object.freeze({ x: -8.2, z: 10.8, radius: 1.55 });
export const ESTATE_INTERIOR = 'hollywood-hills-interior';
export const ESTATE_POOLSIDE = 'hollywood-hills-poolside';
const area = (minX,maxX,minZ,maxZ) => Object.freeze({ minX,maxX,minZ,maxZ });
export const ESTATE_ZONES = Object.freeze({
  interior: Object.freeze({ unit:ESTATE_INTERIOR, label:'Hollywood Hills Interior',
    zone:area(1.5,5,-5.5,-2), access:area(-1.5,1.25,-7,1), usable:area(1,7,-6.7,-1.15), anchor:[3.25,-3.75] }),
  poolside: Object.freeze({ unit:ESTATE_POOLSIDE, label:'Hollywood Hills Poolside',
    zone:area(2,5.25,1.5,5), access:area(-1.5,1.25,0,8.6), usable:area(1.4,5.30,.7,5.75), anchor:[3.75,3.25] }),
});
export const estateZoneForUnit = unit => unit === ESTATE_INTERIOR ? ESTATE_ZONES.interior : unit === ESTATE_POOLSIDE ? ESTATE_ZONES.poolside : null;
const validDay = day => Number.isSafeInteger(day) && day >= 1;

export function readHollywoodEstate(save) {
  const state = readSlice(save,'hollywoodEstate');
  if (state.version !== 1 || !validDay(state.purchaseDay)) return null;
  return { version:1, purchaseDay:state.purchaseDay, rooms:{ interior:state.rooms?.interior || null, poolside:state.rooms?.poolside || null } };
}
const roomKey = unit => unit === ESTATE_INTERIOR ? 'interior' : 'poolside';
export const hollywoodEstateRoom = (save, unit) => estateZoneForUnit(unit) ? readHollywoodEstate(save)?.rooms[roomKey(unit)] || null : null;
export function writeHollywoodEstateRoom(save, unit, room) {
  const deed = readHollywoodEstate(save);
  if (!deed || !estateZoneForUnit(unit)) return save;
  return writeSlice(save,'hollywoodEstate',{ ...deed, rooms:{ ...deed.rooms,[roomKey(unit)]:room } },'furnish-hollywood-estate');
}

// The wall credits Jordan's actual released masters, not NPC label rows or
// unshipped takes. The bounded display is a fictional certification milestone.
export function platinumEstateTrophies(save) {
  const tracks = save?.world?.music?.tracks;
  if (!Array.isArray(tracks)) return [];
  const seen = new Set();
  return tracks.filter(track => {
    if (track?.status !== 'released' || !track.release || !['A','S'].includes(track.grade) ||
        !Number.isFinite(track.percent) || track.percent < 90 || track.percent > 100 ||
        !Number.isFinite(track.revenue?.gross) || track.revenue.gross < 250 ||
        typeof track.id !== 'string' || !track.id || typeof track.title !== 'string' || !track.title.trim() || seen.has(track.id)) return false;
    seen.add(track.id);
    return true;
  }).sort((a,b) => b.revenue.gross-a.revenue.gross || a.id.localeCompare(b.id))
    .slice(0,6).map(track => ({ id:track.id, title:track.title.trim().slice(0,64) }));
}

export function estateTourAccess(save) {
  const tour = readWorldTour(save);
  return tour?.hub === 'los-angeles' && ['hub-curb','hub-venue','hub-scheduled','hub-checked'].includes(tour.stage);
}

export function hollywoodEstateView(save, ctx = {}) {
  const deed = readHollywoodEstate(save);
  const active = !ctx.busy && ctx.mode === 'foot';
  const inside = Boolean(deed && ctx.scene === ESTATE_SCENE);
  const nearPad = Boolean(ctx.nearPad);
  return {
    price:ESTATE_PRICE, cash:Number(save?.profile?.cash) || 0, owned:Boolean(deed),
    canBuy:active && !deed && Number.isFinite(save?.profile?.cash) && save.profile.cash >= ESTATE_PRICE,
    canVisit:active && Boolean(deed) && ctx.scene === HUB_SCENE && estateTourAccess(save),
    canReturn:active && inside && nearPad && estateTourAccess(save),
    scene:ctx.scene || null, inside,
    rooms:Object.fromEntries(['interior','poolside'].map(id => [id,Array.isArray(deed?.rooms[id]?.items) ? Math.min(8,deed.rooms[id].items.length) : 0])),
    trophies:platinumEstateTrophies(save),
  };
}

const positionAt = (sceneId,player) => ({version:1,sceneId,mode:'foot',player,vehicle:null,seatId:null});
export function applyHollywoodEstateAction(save, kind, payload = {}, ctx = {}) {
  const { day, now = Date.now(), mode, busy } = ctx;
  const fail = reason => ({ ok:false, save, reason });
  if (kind === 'visit' || kind === 'return') {
    const view = hollywoodEstateView(save,ctx);
    if (kind === 'visit' && view.canVisit) return { ok:true, save:{...save,world:{...save.world}},
      position:positionAt(ESTATE_SCENE,ESTATE_SPAWN), line:'Private transfer complete · Hollywood Hills estate.' };
    if (kind === 'return' && view.canReturn) return { ok:true, save:{...save,world:{...save.world}},
      position:positionAt(HUB_SCENE,{x:ESTATE_LAX_STOP.x,z:ESTATE_LAX_STOP.z+1.65,y:0,heading:Math.PI/4}),
      line:'Private transfer complete · back at the LAX tour hub. Your itinerary is unchanged.' };
    return fail(kind === 'visit' ? 'Visit your owned estate from the Los Angeles tour hub on foot.' : 'Walk to the private helipad to transfer to LAX.');
  }
  if (kind !== 'purchase') return fail('Unknown Hollywood estate transaction.');
  const cash = save?.profile?.cash;
  if (mode !== 'foot' || busy || !validDay(day) || !Number.isFinite(cash) || cash < 0) return fail('Close the active objective before buying the estate.');
  if (readHollywoodEstate(save)) return fail('Your career already owns the Hollywood Hills estate.');
  if (payload.confirm !== true || payload.price !== ESTATE_PRICE) return fail('Confirm the estate’s full purchase price first.');
  if (cash < ESTATE_PRICE) return fail('Not enough career credits to purchase the estate.');
  const deed = { version:1, purchaseDay:day, rooms:{ interior:null, poolside:null } };
  return {
    ok:true, line:'Deed recorded. Visit your estate from the Los Angeles tour hub.',
    save:writeSlice({ ...save, profile:{ ...save.profile, cash:cash-ESTATE_PRICE } },'hollywoodEstate',deed,'buy-hollywood-estate',now),
  };
}
