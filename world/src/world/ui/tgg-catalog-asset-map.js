/** Maps only existing TGG furniture IDs and authored finish choices.
 * No external GLB URLs, generated placeholder SKUs or arbitrary model paths.
 * Current Build/Buy renderer is the authored procedural makeFurnitureVisual,
 * and the existing bounded thumbnail cache supplies lightweight swatch views.
 */
import {catalogFurniture,furnitureFinish,furnitureSwatches,availableInBuildUnit} from '../life/furniture-room.js';
import {furnitureThumbnailUrl} from './furniture-thumbnail.js';
export function resolveCatalogAsset(id,swatch='original',unit){
 const item=catalogFurniture(id);
 if(!item)return {available:false,previewOnly:true,source:'Unavailable: no mapped TGG asset'};
 if(!furnitureSwatches(id).some(v=>v.id===swatch))return {available:false,previewOnly:true,source:'Unavailable: unknown swatch'};
 if(unit&&!availableInBuildUnit(item,unit))return {available:false,previewOnly:true,source:'Unavailable in this furnishing area'};
 return {available:true,previewOnly:false,id,swatch,source:'Existing TGG authored procedural renderer',
  shape:item.form||item.shape||id,finish:furnitureFinish(item,swatch),thumbnail:furnitureThumbnailUrl(item,swatch)};
}
/** Paint/selection changes cannot let a stale asynchronous preview replace a
 * newer selection. The actual UI calls this for its local cached thumbnail;
 * no remote loader or GLB integration is claimed. */
export function createPreviewHydrator({load,present,discard=()=>{}}){
 let generation=0,closed=false;
 return {async select(key){
  const tag=++generation;try{
   const result=await load(key);
   if(closed||tag!==generation){discard(result);return false;}
   present(result);return true;
  }catch{return false;}
 },cancel(){generation++;},dispose(){closed=true;generation++;}};
}
