/** Review-only estimates for the existing TGG World career. No writers,
 * clock advancement, movement, local storage, network or alternate wallet. */
import { normalizeNeeds } from './needs.js';
import { catalogFurniture, furnitureSlots, footprint, furnitureIsSolid, validateRoom } from './furniture-room.js';
import { nearestFurnitureApproach } from '../game/furniture-seating.js';
import { readStorefronts, storefrontUnit } from '../storefront-empire.js';
import { dailyGross, readMusic } from '../releases.js';
import { readVenueState } from '../venues.js';
import { STUDIO_BOOKING_VENUE } from '../studio-booking.js';

export const LIVE_REVIEW = 'review-only';
const dayOK = n => Number.isSafeInteger(n) && n >= 1;
const moneyOK = n => Number.isSafeInteger(n) && n >= 0 && n <= 1000000;
const fail = reason => ({ok:false, mode:LIVE_REVIEW, reason});
const scoreNeeds = (needs, seat) => {
 const desire = key => Math.max(0, 35-needs[key]);
 const stress = Math.max(0, needs.stress-65);
 return (seat.kind==='sleep'?desire('energy')*2:desire('energy')*(seat.needs.energy??.2)) +
  desire('comfort')*(seat.needs.comfort??1) + stress*Math.abs(seat.needs.stress??-.3);
};

/** Select only a short, already collision-checked furniture approach. The
 * character must still walk there using the actual solver; this is not AI
 * pathfinding or an interaction credit. Caller supplies live scene colliders,
 * including walls, doors and other existing props. */
export function reviewSeatChoice({room, player, colliders, occupiedSeatIds=[], needs}={}) {
 if(!Array.isArray(colliders)||!colliders.length||![player?.x,player?.z,player?.y].every(Number.isFinite)||
    !Array.isArray(occupiedSeatIds))return fail('Scene collision data and a live stand position are required.');
 const checked=validateRoom(room);
 if(!checked.ok)return fail(checked.reason);
 const obstacles=[...colliders,...checked.room.items.filter(furnitureIsSolid).map(footprint)];
 const normalized=normalizeNeeds(needs);
 const choices=furnitureSlots(checked.room).flatMap(seat=>{
  const reachable=nearestFurnitureApproach([seat],player,obstacles,{occupiedSeatIds:new Set(occupiedSeatIds)});
  const score=scoreNeeds(normalized,seat);
  if(!reachable||score<=0)return [];
  return [{seatId:seat.id,itemId:seat.itemId,catalogId:seat.catalogId,kind:seat.kind,
   approach:{x:reachable.approachX,y:reachable.approachY,z:reachable.approachZ},score,
   distance:Math.hypot(player.x-reachable.approachX,player.z-reachable.approachZ)}];
 }).sort((a,b)=>b.score-a.score||a.distance-b.distance||a.seatId.localeCompare(b.seatId));
 return {ok:true,mode:LIVE_REVIEW,recommendation:choices[0]??null,interactionCredited:false};
}

const displayForms=new Set(['sneaker-vitrine','clothes-rack','shoe-tower']);
const displayIds=new Set(['tgg-night-sneaker-vitrine']);
const validDisplay=def=>def&&(displayForms.has(def.form)||displayIds.has(def.id));
const hash = text => {
 let n=2166136261;
 for(const c of text)n=Math.imul(n^c.charCodeAt(0),16777619);
 return n>>>0;
};
/** Quote a hypothetical one-day boutique stock movement. Never treats
 * fixtures as sellable stock and does not pay the existing storefront income.
 * Quote ID is stable for the same property/day; repeated calls are not sales. */
export function reviewBoutiqueDay({save,propertyId,day,stock,wholesale,markup=25,visitors=20}={}) {
 const property=readStorefronts(save)[propertyId];
 if(!property||property.business!=='boutique'||!dayOK(day)||day<=property.purchaseDay)return fail('An owned boutique and a later city day are required.');
 if(!Number.isSafeInteger(stock)||stock<0||stock>1000||!moneyOK(wholesale)||wholesale===0||
    ![5,15,25,50,100].includes(markup)||!Number.isSafeInteger(visitors)||visitors<0||visitors>200)
  return fail('Invalid review quote assumptions.');
 const room=validateRoom(property.room,{unit:storefrontUnit(propertyId)});
 if(!room.ok||!room.room.items.some(i=>validDisplay(catalogFurniture(i.catalogId))))return fail('Place a real boutique display from the TGG catalog first.');
 const chance={5:35,15:29,25:25,50:17,100:10}[markup];
 let sold=0;
 for(let i=0;i<visitors&&sold<stock;i++)if(hash(propertyId+':'+day+':'+i)%100<chance)sold++;
 const price=Math.round(wholesale*(100+markup)/100);
 const costOfGoods=sold*wholesale;
 return {ok:true,mode:LIVE_REVIEW,id:'boutique:'+propertyId+':d'+day,day,stockBefore:stock,
  stockAfter:stock-sold,sold,unitPrice:price,revenue:sold*price,costOfGoods,
  grossProfit:sold*price-costOfGoods,cashDelta:0,stockCommitted:false};
}

/** One statement per released track and day, reusing the real release formula.
 * Existing ledger entries are reported as settled, never projected twice.
 * Bounded historical ledger may omit older settlements; quotes aren't debts.
 */
export function reviewRoyaltyDay(save,day) {
 if(!dayOK(day))return fail('Expected a positive city day.');
 const music=readMusic(save), following=readVenueState(save,STUDIO_BOOKING_VENUE).following||0;
 const ledger=new Map(music.ledger.map(e=>[e.id,e]));
 const seen=new Set();
 const entries=[];
 for(const track of music.tracks){
  if(track.status!=='released'||!track.release||!dayOK(track.release.day)||day<=track.release.day||
     !['northside','independent'].includes(track.release.channel)||!Number.isFinite(track.release.rate)||
     track.release.rate<0||track.release.rate>100)continue;
  const id=track.id+':d'+day;
  if(seen.has(id))continue;
  seen.add(id);
  const entry=ledger.get(id);
  if(entry){entries.push({id,trackId:track.id,status:'recorded-in-ledger',gross:entry.gross,payout:entry.payout});continue;}
  const gross=dailyGross(track,{day,following});
  if(!Number.isSafeInteger(gross)||gross<0)continue;
  entries.push({id,trackId:track.id,status:'estimate-only',gross,payout:Math.round(gross*track.release.rate/100)});
 }
 return {ok:true,mode:LIVE_REVIEW,day,entries,estimatedTotal:entries.filter(e=>e.status==='estimate-only').reduce((n,e)=>n+e.payout,0),cashDelta:0};
}

/** Explicit hypothetical energy model; real catalog fixture uses only. Not a
 * utility account or career charge. No production or utility API. */
const wattByUse=Object.freeze({watch:90,play:120,lights:12,record:35,mix:60,listen:25,cook:750,drink:110,wash:30});
export function reviewLotPower({room,hoursPerWeek=14,centsPerKwh=16}={}) {
 const checked=validateRoom(room);
 if(!checked.ok)return fail(checked.reason);
 if(!Number.isFinite(hoursPerWeek)||hoursPerWeek<0||hoursPerWeek>168||
    !Number.isSafeInteger(centsPerKwh)||centsPerKwh<0||centsPerKwh>500)return fail('Invalid energy assumptions.');
 const items=checked.room.items.map(i=>({itemId:i.id,catalogId:i.catalogId,watts:wattByUse[catalogFurniture(i.catalogId).use]??null}));
 const estimatedKwh=items.reduce((n,i)=>n+(i.watts??0),0)*hoursPerWeek/1000;
 return {ok:true,mode:LIVE_REVIEW,assumptions:{hoursPerWeek,centsPerKwh},items,
  estimatedKwh,estimatedUtilityCents:Math.round(estimatedKwh*centsPerKwh),
  unestimatedItems:items.filter(i=>i.watts===null).length,cashDelta:0};
}
