/** Chester Main Street business frontage: infill only the existing planted
 * strip, on the pedestrian side of the existing road edge. No new venues. */
import { box, material } from './meshes.js';
import { chesterFinish } from './chester-residential-materials.js';
import { chesterShopSite } from '../life/chester-walk-in-shops.js';

export const CHESTER_SHOP_FRONTAGE=Object.freeze({
  minX:-48.1,maxX:-11.8,minZ:16.64,maxZ:17.24,top:.12,walkZ:16.93,
  shops:Object.freeze(['eastside-hardware','chester-counter']),
});
export function buildChesterShopFrontage(root){
  const f=CHESTER_SHOP_FRONTAGE,grounds=[];
  const concrete=material('#c9bfae',{map:chesterFinish('concrete'),roughness:.94});
  const edging=material('#8c8270',{roughness:.92});
  const slab=(name,minX,maxX,minZ,maxZ,top,mat=concrete)=>{
    const piece=box(maxX-minX,.09,maxZ-minZ,mat,[(minX+maxX)/2,top-.045,(minZ+maxZ)/2]);
    piece.name=name;piece.receiveShadow=true;root.add(piece);
    grounds.push({minX,maxX,minZ,maxZ,top,y:top,tag:'chester-shop-frontage'});
  };
  slab('chester-main-shop-frontage',f.minX,f.maxX,f.minZ,f.maxZ,f.top);
  // Join the east mouth to the existing south sidewalk at the same grade.
  // Stop exactly at the kerb and walk edges; the original narrow frontage stays.
  slab('chester-counter-east-frontage-connector',f.maxX,-10.6,16.84,17.22,f.top);
  for(const id of f.shops){
    const site=chesterShopSite(id);
    // This landing meets the actual centered door, not window glass.
    slab(id+'-front-entry-landing',site.door.x-1.05,site.door.x+1.05,
      f.maxZ-.025,site.door.z+.12,f.top-.002);
    // A shallow contrast inset marks the pedestrian-facing threshold.
    const mark=box(1.58,.008,.19,edging,[site.door.x,f.top+.004,site.door.z-.13]);
    mark.name=id+'-threshold-contrast';root.add(mark);
  }
  return grounds;
}
