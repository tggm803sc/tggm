import { ACTIVITIES, isOpen } from './city-activities.js';
import { STORES } from './neighborhood.js';

const offers=Object.freeze({
  'second-spin':Object.freeze({activity:'record-store',action:'Browse the record crates',title:'Second Spin Records'}),
  'eastside-hardware':Object.freeze({activity:'hardware-store',action:'Pick up supplies at the hardware counter',title:'Eastside Hardware'}),
  'chester-counter':Object.freeze({activity:'diner-breakfast',action:'Order at the Chester Counter',title:'The Chester Counter'}),
});
const shopActivityIds = new Set(Object.values(offers).map(offer=>offer.activity));
export const isChesterWalkInOrder = id => shopActivityIds.has(id);

export function chesterShopSite(storeId) {
  const offer=Object.hasOwn(offers,storeId)?offers[storeId]:null;
  const row=offer&&STORES.find(candidate=>candidate.id===storeId);
  if(!row)return null;
  const front=row.z-row.d/2,back=row.z+row.d/2;
  return { id:row.id, doorId:'walk-in-'+row.id, ...offer,
    door:{x:row.door.x,z:front,radius:2.0},service:{x:row.x,z:back-2.85,radius:1.2},
    minX:row.x-row.w/2,maxX:row.x+row.w/2,minZ:front,maxZ:back,
  };
}
export function chesterShopInfo(site, clock) {
  const activity=ACTIVITIES.find(row=>row.id===site?.activity);
  if(!activity)return null;
  return {open:isOpen(activity,clock),cost:activity.cost,minutes:activity.minutes,detail:activity.detail,
    hours:activity.open.map(hour=>String(hour).padStart(2,'0')+':00').join('–')};
}
export const insideChesterShop = (site,point) =>
  !!site&&!!point&&point.x>site.minX+.22&&point.x<site.maxX-.22&&point.z>site.minZ+.08&&point.z<site.maxZ-.20;
