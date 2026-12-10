import * as THREE from 'three';
import {apartmentLayout,validateRoomRoutes} from '../../../../tgg-studios/layout.mjs';
// Explicit opt-in asset factory; does not replace the existing apartment.
export function createStudiosBlockout(layout=apartmentLayout){
 const errors=Object.values(validateRoomRoutes(layout)).flat();
 if(errors.length)throw Error(errors.join(', '));
 const group=new THREE.Group();group.name='TGG Studios apartment prototype';
 const materials={floor:new THREE.MeshStandardMaterial({color:0x73502e}),wall:new THREE.MeshStandardMaterial({color:0xd4cfc2}),furniture:new THREE.MeshStandardMaterial({color:0x466579})};
 const colliders=[];
 function add(id,x,y,z,w,h,d,material,solid=true){
 const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),materials[material]);mesh.name=id;mesh.position.set(x+w/2,y+h/2,z+d/2);group.add(mesh);
 if(solid)colliders.push({id,minX:x,maxX:x+w,minZ:z,maxZ:z+d});
 }
 add('floor',0,-.12,0,layout.width,.12,layout.depth,'floor',false);
 const half=(layout.width-1.2)/2;
 add('north',-.12,0,-.12,layout.width+.24,2.7,.12,'wall');
 add('west',-.12,0,0,.12,2.7,layout.depth,'wall');
 add('east',layout.width,0,0,.12,2.7,layout.depth,'wall');
 add('south-left',0,0,layout.depth,half,2.7,.12,'wall');
 add('south-right',half+1.2,0,layout.depth,half,2.7,.12,'wall');
 for(const a of [...layout.items,...(layout.partitions??[])])add(a.id,a.x,0,a.z,a.w,a.h,a.d,a.id.startsWith('wall-')?'wall':'furniture');
 return {group,colliders,dispose(){group.removeFromParent();for(const mesh of group.children)mesh.geometry.dispose();group.clear();for(const material of Object.values(materials))material.dispose()}};
}
