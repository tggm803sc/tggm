import { box, material, signBoard } from './meshes.js';
import { MERIDIAN_DINER_SPECIAL } from '../life/restaurant-meals.js';

const SERVING = Object.freeze({ x:8.2,y:.786,z:2.91 });
const SEAT = Object.freeze({
  id:'meridian-diner-east-chair',label:'dining chair',kind:'sit',context:'dining',
  x:8.2,y:.46,z:3.6,heading:Math.PI,approachX:8.2,approachZ:4.38,colliderTag:'meridian-diner-east-chair',
});
const ORDER = Object.freeze({x:8.2,z:5.05,radius:.27});
const TABLE = Object.freeze({x:8.2,z:2.81,w:1.36,d:.92,top:.78,tag:'meridian-diner-east-table'});

export function buildMeridianDiningSpot(root,colliders) {
  const walnut=material('#563322',{roughness:.72});
  const chrome=material('#9b9587',{metalness:.62,roughness:.37});
  const dinerRed=material('#74201c',{roughness:.62});
  const part=(w,h,d,mat,x,y,z)=>{
    const mesh=box(w,h,d,mat,[x,y,z]);
    mesh.castShadow=true;mesh.receiveShadow=true;
    root.add(mesh);
    return mesh;
  };
  part(TABLE.w,.08,TABLE.d,walnut,TABLE.x,TABLE.top-.04,TABLE.z).name=TABLE.tag;
  part(.17,.72,.17,chrome,TABLE.x,.39,TABLE.z);
  part(.64,.052,.59,chrome,TABLE.x,.026,TABLE.z);
  colliders.push({minX:TABLE.x-TABLE.w/2,maxX:TABLE.x+TABLE.w/2,
    minZ:TABLE.z-TABLE.d/2,maxZ:TABLE.z+TABLE.d/2,tag:TABLE.tag});
  part(.43,.064,.42,dinerRed,SEAT.x,SEAT.y-.032,SEAT.z).name=SEAT.id;
  part(.40,.40,.063,dinerRed,SEAT.x,.74,SEAT.z+.18);
  for(const x of [-.16,.16])for(const z of [-.16,.16])part(.038,.42,.038,chrome,SEAT.x+x,.21,SEAT.z+z);
  colliders.push({minX:SEAT.x-.215,maxX:SEAT.x+.215,minZ:SEAT.z-.21,maxZ:SEAT.z+.21,tag:SEAT.colliderTag});
  const card=signBoard('MERIDIAN DINER',`${MERIDIAN_DINER_SPECIAL.label.toUpperCase()} · $${MERIDIAN_DINER_SPECIAL.price}`,
    {width:.58,height:.24,color:'#f0d89a',background:'#452318'});
  card.name='meridian-diner-table-menu';card.position.set(8.2,.91,2.52);root.add(card);
  return Object.freeze({offerId:MERIDIAN_DINER_SPECIAL.id,seat:SEAT,order:ORDER,serving:SERVING,tableTag:TABLE.tag});
}
