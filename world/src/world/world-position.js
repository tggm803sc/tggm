/** Optional free-roam checkpoint within the existing career slot.
 * Older saves remain readable. Never interpret a malformed location as a
 * mission unlock, and never store transient velocity or half-completed doors.
 */
export const POSITION_SCENES = Object.freeze([
  'scene-family-home','scene-neighborhood','scene-corridor','scene-apartments','scene-district','scene-airport','scene-clt-tour','scene-tour-hub',
  'scene-property-harbor-row-loft','scene-storefront-uptown-penthouse','scene-venue-studio-808'
]);
export const PRIVATE_PROPERTY_POSITIONS = Object.freeze({
  'scene-property-harbor-row-loft':'harbor-row-loft',
  'scene-storefront-uptown-penthouse':'uptown-penthouse',
  'scene-venue-studio-808':'studio-808-flagship',
});
const finite = value => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 100000;
const pose = value => value && [value.x,value.z,value.heading].every(finite);
export function normalizeWorldPosition(value) {
  if (!value || value.version !== 1 || !POSITION_SCENES.includes(value.sceneId) ||
      !pose(value.player) || !finite(value.player.y) || !['foot','vehicle'].includes(value.mode)) return null;
  const vehicle = value.vehicle;
  if (Object.hasOwn(PRIVATE_PROPERTY_POSITIONS,value.sceneId) && (value.mode!=='foot'||vehicle!==null)) return null;
  if (vehicle !== null && (!pose(vehicle) || typeof vehicle.id !== 'string' || !vehicle.id)) return null;
  if (value.mode === 'vehicle' && (!vehicle || typeof value.seatId !== 'string' || !value.seatId)) return null;
  return {
    version:1, sceneId:value.sceneId, mode:value.mode,
    player:{x:value.player.x,y:value.player.y,z:value.player.z,heading:value.player.heading},
    vehicle:vehicle ? {id:vehicle.id,x:vehicle.x,z:vehicle.z,heading:vehicle.heading} : null,
    seatId:value.mode === 'vehicle' ? value.seatId : null,
  };
}
export function readWorldPosition(save) {
  if (save?.world?.entry?.mode === 'mission') return null;
  return normalizeWorldPosition(save?.world?.position);
}
export function withWorldPosition(save, position) {
  if (!save) return save;
  return {...save,world:{...save.world,position:normalizeWorldPosition(position)}};
}
