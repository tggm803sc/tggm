/** Fictional in-game assets only. All dates use the authoritative game day. */
import { readApartment } from './life/apartments.js';
import { writeSlice } from './life/life-save.js';
import { PROPERTY_SLICE, HARBOR_LOFT_UNIT, propertyDay, propertyCash, readPropertyDeed } from './life/property-deeds.js';
import { applyStorefrontAction, readStorefronts, UPTOWN_PENTHOUSE } from './storefront-empire.js';

export const PROPERTY_RENT_DAYS = 7;
export const MAX_RENT_WEEKS = 8;
export const PROPERTY_OFFERS = Object.freeze([
  {id:'chester-family-house',name:'Chester Family House',district:'Chester',unit:'family-living',sceneId:'scene-family-home',price:1400,weeklyRent:110},
  {id:'apartment-2b',name:'Apartment 2B',district:'Charlotte',unit:'2b',sceneId:'scene-apartments',price:2200,weeklyRent:160},
  {id:'harbor-row-loft',name:'Harbor Row Loft',district:'Rock Hill',unit:HARBOR_LOFT_UNIT,sceneId:'scene-property-harbor-row-loft',price:2800,weeklyRent:210},
  {id:'studio-808-flagship',name:'Studio 808 Flagship',district:'Studio Row',unit:'808',sceneId:'scene-venue-studio-808',price:3900,weeklyRent:260},
  {id:UPTOWN_PENTHOUSE.id,name:UPTOWN_PENTHOUSE.name,district:'Uptown',unit:'storefront-uptown-penthouse',sceneId:'scene-storefront-uptown-penthouse',price:UPTOWN_PENTHOUSE.price,weeklyRent:245},
].map(Object.freeze));

const offerById = id => PROPERTY_OFFERS.find(o=>o.id===id) || null;
export const propertyForUnit = unit => PROPERTY_OFFERS.find(o=>o.unit===unit) ||
  (unit==='family-yard' ? PROPERTY_OFFERS[0] : null);
const apartmentAccess = save => {
  const a=readApartment(save);
  return a.lease?.unitId==='2b' && a.keys===true;
};
function deed(save, offer) {
  const current=readPropertyDeed(save,offer.id);
  if (current) return current;
  if (offer.id!==UPTOWN_PENTHOUSE.id) return null;
  const existing=readStorefronts(save)[offer.id];
  // A penthouse bought from the existing Storefront tab remains owned. A
  // purchase never increases the balance twice and does not reset furnishing.
  return existing ? {mode:'vacant',purchaseDay:existing.purchaseDay,lastActionDay:existing.purchaseDay,
    paidThrough:existing.purchaseDay,lifetime:0} : null;
}

export function propertyAccess(save,id) {
  const offer=offerById(id);
  if (!offer) return {owned:false,mode:null,canVisit:false,canBuild:false};
  const entry=deed(save,offer);
  const legacyAccess=id==='chester-family-house'||id==='studio-808-flagship'||
    (id==='apartment-2b'&&apartmentAccess(save));
  const canUse=entry ? entry.mode!=='rent' : legacyAccess;
  return {owned:!!entry,mode:entry?.mode ?? null,canVisit:canUse,canBuild:canUse};
}

function due(entry,offer,day) {
  if (entry?.mode!=='rent' || !propertyDay(day) || day<entry.lastActionDay) return {through:entry?.paidThrough,amount:0};
  const weeks=Math.floor((day-entry.paidThrough)/PROPERTY_RENT_DAYS);
  return {through:entry.paidThrough+weeks*PROPERTY_RENT_DAYS,amount:Math.min(weeks,MAX_RENT_WEEKS)*offer.weeklyRent};
}

export function propertyEmpireView(save,day) {
  return {day,cash:save?.profile?.cash,properties:PROPERTY_OFFERS.map(offer=>{
    const entry=deed(save,offer), access=propertyAccess(save,offer.id);
    return {...offer,...access,pending:due(entry,offer,day).amount,lifetime:entry?.lifetime ?? 0,
      locked:!entry && (offer.id==='apartment-2b'||offer.id===UPTOWN_PENTHOUSE.id) && !apartmentAccess(save),
      nextRentDay:entry?.mode==='rent'?entry.paidThrough+PROPERTY_RENT_DAYS:null};
  })};
}

export function applyPropertyEmpireAction(save,action,options={}, {day,now=Date.now()}={}) {
  const fail=reason=>({ok:false,save,reason});
  const cash=save?.profile?.cash;
  if(!propertyDay(day)||!propertyCash(cash))return fail('Property management needs an active career and city clock.');
  const offer=offerById(options.id);
  let working=save;
  const deeds=Object.fromEntries(PROPERTY_OFFERS.flatMap(row=>{
    const current=deed(save,row);
    return current?[[row.id,current]]:[];
  }));
  const stamp=(balance,line,amount)=>({ok:true,amount,line,save:writeSlice(
    {...working,profile:{...working.profile,cash:balance}},PROPERTY_SLICE,{deeds},'property-'+action,now)});
  if(action==='purchase'){
    if(!offer||deeds[offer.id])return fail('Choose a property you do not already own.');
    if((offer.id==='apartment-2b'||offer.id===UPTOWN_PENTHOUSE.id)&&!apartmentAccess(save))return fail('Collect the Apartment 2B keys to unlock the purchase.');
    if(options.confirm!==true||options.total!==offer.price)return fail('Confirm the displayed in-game price first.');
    if(cash<offer.price)return fail('Not enough TGG credits for this property.');
    if(offer.id===UPTOWN_PENTHOUSE.id){
      const old=applyStorefrontAction(save,'purchase',{id:offer.id,business:'residence',confirm:true,total:offer.price},{day,now});
      if(!old.ok)return old;
      working=old.save;
    }
    deeds[offer.id]={mode:'vacant',purchaseDay:day,lastActionDay:day,paidThrough:day,lifetime:0};
    return stamp(cash-offer.price,offer.name+' is yours.',-offer.price);
  }
  const collect=rows=>{
    let amount=0;
    for(const row of rows){
      const entry=deeds[row.id];
      const payment=due(entry,row,day);
      if(!payment.amount)continue;
      if(!propertyCash(entry.lifetime+payment.amount)||!propertyCash(cash+amount+payment.amount))return null;
      deeds[row.id]={...entry,paidThrough:payment.through,lastActionDay:day,lifetime:entry.lifetime+payment.amount};
      amount+=payment.amount;
    }
    return amount;
  };
  if(action==='collect'){
    if(options.id!=null&&!offer)return fail('Choose a known property.');
    const amount=collect(offer?[offer]:PROPERTY_OFFERS);
    if(amount===null)return fail('The property ledger reached its balance limit.');
    if(!amount)return fail('No weekly property rent is due.');
    return stamp(cash+amount,'Weekly property rent · +$'+amount,amount);
  }
  const mode=action==='occupy'?'home':action==='lease'?'rent':action==='vacate'?'vacant':null;
  if(!mode||!offer||!deeds[offer.id])return fail('Purchase this property before changing its use.');
  const entry=deeds[offer.id];
  if(entry.mode===mode||day<entry.lastActionDay)return fail('This use is already active or the date moved backward.');
  if(mode==='home'&&Object.values(deeds).some(other=>other.mode==='home'&&other.lastActionDay>day))return fail('The city clock moved backward.');
  const amount=collect([offer]);
  if(amount===null)return fail('The property ledger reached its balance limit.');
  if(mode==='home'){
    for(const other of Object.keys(deeds)){
      if(other!==offer.id&&deeds[other].mode==='home')deeds[other]={...deeds[other],mode:'vacant',lastActionDay:day};
    }
  }
  deeds[offer.id]={...deeds[offer.id],mode,lastActionDay:day,paidThrough:day};
  const label=mode==='home'?' is now your primary home.':mode==='rent'?' is now leased; rent starts after seven game days.':' is now vacant.';
  return stamp(cash+amount,offer.name+label,amount);
}
