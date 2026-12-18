import { writeActivities, readActivities } from './city-activities.js';
import { needEffects } from './needs.js';
import { UPTOWN_ARENA } from '../uptown-club-catalog.js';

const point=(id,name,x,z,kind)=>Object.freeze({ id,name,x,z,radius:1.65,kind });
export const UPTOWN_PLAZA=Object.freeze([
  point('night-market','Night Market Grill',61.7,-114.0,'vendor'),
  point('carolina-sips','Carolina Sips',78.3,-114.0,'vendor'),
  point('lena-keys','Lena Keys',64.4,-111.3,'busker'),
  point('cole-brass','Cole Brass',75.6,-111.3,'busker'),
]);
export const ARENA_LIFT=Object.freeze({ x:8.5,z:2.25,radius:1.45 });
export const ROOF_LIFT=Object.freeze({ x:31,z:6.3,radius:1.48 });
export const ROOF_VIEW=Object.freeze({ x:31,z:-4.15,radius:1.4 });
export const ROOF_HEIGHT=UPTOWN_ARENA.height;
export const ARENA_LIFT_LANDINGS=Object.freeze({
  roof:Object.freeze({ x:31,z:4.25,y:ROOF_HEIGHT,heading:Math.PI }),
  arena:Object.freeze({ x:7,z:2.25,y:0,heading:-Math.PI/2 }),
});
export const PLAZA_MENU=Object.freeze({
  'night-market':Object.freeze({ label:'Grilled street wrap',price:11,effects:Object.freeze({hunger:24,energy:4}) }),
  'carolina-sips':Object.freeze({ label:'Peach iced tea',price:6,effects:Object.freeze({hunger:4,energy:13}) }),
});
const TIP=Object.freeze({ label:'Tip the busker',price:3,effects:Object.freeze({mood:5,inspiration:4}) });
export const BUSKER_SEQUENCES=Object.freeze({
  'lena-keys':Object.freeze([329.63,392,440,493.88,392,329.63,293.66,261.63]),
  'cole-brass':Object.freeze([293.66,349.23,392,440,392,349.23,293.66,246.94]),
});

/** Dawn and sunset are symmetric; visual-only state does not touch career data. */
export function uptownLighting(hour) {
  const h = ((Number.isFinite(hour) ? hour : 12) % 24 + 24) % 24;
  const dusk = h >= 16.75 && h < 20.5;
  const night = h >= 20.5 || h < 5.5;
  return night ? {phase:'night',tint:'#ab74ff',glow:1.65} :
    dusk ? {phase:'sunset',tint:'#ff805f',glow:.84} :
    h < 8 ? {phase:'dawn',tint:'#ffbd83',glow:.48} :
    {phase:'day',tint:'#b5f5e9',glow:.12};
}
export function plazaOpen(point,hour) {
  if (!Number.isFinite(hour)) return false;
  const h=((hour%24)+24)%24;
  return point?.kind==='vendor' ? h>=11 || h<1 : point?.kind==='busker' && (h>=17 || h<1);
}

export function plazaOffer(id) {
  return PLAZA_MENU[id] ?? (UPTOWN_PLAZA.some(p=>p.id===id && p.kind==='busker') ? TIP : null);
}

/** Atomic in-game wallet purchase; the host persists this single next save. */
export function buyUptownPlaza(save,id,{hour,at=Date.now()}={}) {
  const point=UPTOWN_PLAZA.find(row=>row.id===id);
  const offer=plazaOffer(id);
  if (!offer || !plazaOpen(point,hour) || !save?.profile)
    return {ok:false,reason:'That plaza stop is closed.',save};
  const cash=Number(save.profile.cash);
  if (!Number.isFinite(cash) || cash<offer.price) return {ok:false,reason:`You need $${offer.price}.`,save};
  const current=readActivities(save);
  const debit={...save,profile:{...save.profile,cash:cash-offer.price}};
  const next=writeActivities(debit,{stats:needEffects(current.stats,offer.effects)},`uptown-plaza:${id}`);
  return {ok:true,save:{...next,updatedAt:at},message:`${offer.label} · −$${offer.price}`};
}
