/** Small, versionless cosmetic data. No URLs, custom scripts or image payloads. */
export const LIVERY_PATTERNS = Object.freeze({
  'duo-stripe':'Twin stripes',
  sweep:'Carolina sweep',
  'two-tone':'Split two-tone',
  numbered:'Track number',
});
const hex = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
export function normalizeVehicleLivery(value) {
  if (!value || typeof value !== 'object' || typeof value.pattern !== 'string' || !Object.hasOwn(LIVERY_PATTERNS,value.pattern) ||
      !hex(value.primary) || !hex(value.accent) || !Number.isInteger(value.number) ||
      value.number < 0 || value.number > 99) return null;
  return {pattern:value.pattern,primary:value.primary.toLowerCase(),accent:value.accent.toLowerCase(),number:value.number};
}

export function saveVehicleLivery(save, id, requested, at=Date.now()) {
  const garage=save?.world?.garage;
  const vehicles=garage?.vehicles;
  if(!Array.isArray(vehicles)||!vehicles.some(car=>car?.id===id)){
    return {ok:false,reason:'Wraps can only be fitted to a car you own.',save};
  }
  const livery=requested===null?null:normalizeVehicleLivery(requested);
  if(requested!==null&&!livery)return {ok:false,reason:'Use a catalog pattern, two hex colors and a number from 0 to 99.',save};
  return {ok:true,livery,save:{...save,modified:at,world:{...save.world,garage:{...garage,vehicles:vehicles.map(car=>{
    if(car.id!==id)return car;
    const {livery:previous,...rest}=car;
    return livery ? {...rest,livery} : rest;
  })}}}};
}
