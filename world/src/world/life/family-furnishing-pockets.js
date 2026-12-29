/** Fixed authored local pockets. No imports: safe for furniture-room.js. */
const pick=(room,label,catalogId,x,z,rotation,pocket,pocketId='ai-furnish-'+room)=>Object.freeze({
 room,label,catalogId,x,z,rotation,pocket:Object.freeze({id:pocketId,label,
 minX:pocket[0],maxX:pocket[1],minZ:pocket[2],maxZ:pocket[3]})});
export const FAMILY_AI_FURNISH_PICKS=Object.freeze([
 pick('bedroom','Jordan’s record crate','tgg-night-record-crate',-8.45,-4.95,90,[-8.75,-8.15,-5.32,-4.58]),
 pick('bathroom','Bathroom linen shelf','kit-classic-shelf-2',-6.65,2.82,180,[-7.07,-6.23,2.59,3.05]),
 pick('hall','Hall shoe organizer','tgg-pro-tgg-arch-shoe-tower-chester-classic-heritage',2.40,2.90,180,[2.02,2.78,2.64,3.16]),
 pick('living','Living room side table','side-table',-2.2,6.45,0,[-2.52,-1.88,6.13,6.77]),
 pick('kitchen','Kitchen open storage shelf','kit-classic-shelf-1',7.65,.40,0,[7.22,8.08,.19,.61]),
 pick('parents-bedroom','Parents’ reading lamp','warm-floor-lamp',4.30,-4.05,0,[4.04,4.56,-4.32,-3.79]),
 pick('parents-ensuite','Ensuite bath mat','woven-area-rug',5.15,-9.22,90,[4.72,5.58,-9.90,-8.54]),
 pick('utility','Laundry hamper sorter','tgg-pro-tgg-arch-hamper-sorter-chester-classic-heritage',7.25,-3.02,0,[6.77,7.73,-3.29,-2.75]),
]);
export const FAMILY_AI_FURNISH_POCKETS=Object.freeze(FAMILY_AI_FURNISH_PICKS.map(p=>p.pocket));

// This table replaces the entry-side suggestion, not a ninth purchase. Its
// footprint crosses the medium-width cut, so room shrink must validate it.
export const FAMILY_AI_FURNISH_WIDE_LIVING_PICK=pick('living','West wing reading side table','side-table',-10.28,4.10,0,[-10.60,-9.96,3.78,4.42],'ai-furnish-living-wide');
export const FAMILY_AI_FURNISH_WIDE_LIVING_POCKET=FAMILY_AI_FURNISH_WIDE_LIVING_PICK.pocket;
export const familyAiFurnishPockets=(livingMinX)=>Number.isFinite(livingMinX)&&livingMinX<=-12+.001
 ? [...FAMILY_AI_FURNISH_POCKETS,FAMILY_AI_FURNISH_WIDE_LIVING_POCKET]:FAMILY_AI_FURNISH_POCKETS;
