/** The Uptown showroom only trades spendable TGG career money. */
import { purchaseVehicle, canPurchase } from './dealership.js';
import { activeVehicleId, garageVehicles } from './garage.js';
import { normalizeExoticCarStyle, EXOTIC_STYLE_OPTIONS } from './exotic-style.js';

export const SONATA_GT = 'sonata-gt';
export const EXOTIC_SHOWROOM = Object.freeze({ id:'uptown-exotic-showroom', name:'Uptown Exotic Showroom',
  scene:'scene-district', x:70, z:-2.7, radius:2.5 });

export function exoticShowroomAction(save, action, payload = {}, { missionId = null, at = Date.now() } = {}) {
  const deny = reason => ({ ok:false, save, reason });
  if (!save?.profile?.id || missionId || save.session) return deny('Finish the current mission before using the showroom.');
  if (payload.id !== SONATA_GT) return deny('This showroom currently stocks only the Sonata GT.');
  if (action === 'buyExotic') {
    const quote = canPurchase(save,payload.id);
    if (!quote.ok) return deny(quote.reason);
    const result = purchaseVehicle(save,payload.id,at);
    return result ? {ok:true,...result}:deny('The purchase is no longer available.');
  }
  if (action !== 'styleExotic') return deny('Unknown showroom service.');
  const garage = garageVehicles(save);
  const vehicle = garage.find(item => item.id === payload.id);
  if (!vehicle) return deny('Buy the Sonata GT before applying a style.');
  const style = payload.style;
  if (!style || Object.keys(EXOTIC_STYLE_OPTIONS).some(axis =>
    !EXOTIC_STYLE_OPTIONS[axis].some(option => option.id === style[axis]))) return deny('Choose one showroom option for each style category.');
  const nextStyle = normalizeExoticCarStyle(style);
  const previousStyle = normalizeExoticCarStyle(vehicle.exoticStyle);
  if (Object.keys(nextStyle).every(axis => nextStyle[axis] === previousStyle[axis])) {
    return {ok:true,save,unchanged:true,line:'That Sonata GT style is already fitted.'};
  }
  const vehicles = garage.map(item => item.id===payload.id ? {...item,exoticStyle:nextStyle}:item);
  return {ok:true, line:'Sonata GT · wrap, underglow and camber saved.', save:{...save, modified:at,
    world:{...save.world,garage:{...save.world.garage,vehicles,activeVehicleId:activeVehicleId(save)}} }};
}
