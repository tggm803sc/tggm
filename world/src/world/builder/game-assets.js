/** Fixed catalogue of read-only samples from the shipped runtime.
 * Factories use original game geometry; photos and imports do not define it. */
export const GAME_ASSETS = Object.freeze([
  Object.freeze({
    id:'chester-hill-storefront-study', title:'Chester Main Street storefront study', kind:'Original procedural architecture',
    source:'Historically inspired by The Hill commercial district; illustrative placement, not a scan or surveyed landmark.',
    async create() {
      const { buildHillStorefrontStudy } = await import('./chester-hill-storefront.js');
      return { object: buildHillStorefrontStudy(), sharedMaterials: false };
    },
  }),
  Object.freeze({
    id:'world-horizon', title:'Meridian Horizon', kind:'Vehicle · procedural',
    source:'Family sedan built with the same vehicle factory TGG World uses to drive it.',
    async create() {
      const {buildVehicle}=await import('../game/vehicle-factory.js');
      return {object:buildVehicle('family-sedan'),sharedMaterials:false};
    },
  }),
  Object.freeze({
    id:'world-street-rack', title:'District bike rack', kind:'Street prop · procedural',
    source:'Runtime district bike rack and its bollards. One sample footway, not a specific map location.',
    async create() {
      const {buildStreetFurniture}=await import('../game/street-furniture.js');
      const {group}=buildStreetFurniture({quality:'mobile',footways:[{x:0,z:0,w:12,d:4.5}]});
      return {object:group,sharedMaterials:true};
    },
  }),
]);
