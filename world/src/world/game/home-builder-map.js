import * as THREE from 'three';
import { HOME_ROOMS } from './family-home.js';

// Independent preview: never mutate the live scene or career save.
export function createHomeBuilderMap(rooms = HOME_ROOMS) {
  const group = new THREE.Group();
  group.name = 'TGG Home Builder Map';
  const floors = new Map();
  const walls = new THREE.Group();
  group.add(walls);
  let selected = null;
  for (const room of rooms) {
    const w = room.maxX - room.minX, d = room.maxZ - room.minZ;
    if (!(w > 0 && d > 0)) throw new Error('Invalid room footprint');
    const x = (room.minX + room.maxX)/2, z = (room.minZ + room.maxZ)/2;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w,.12,d), new THREE.MeshStandardMaterial({color:room.floor}));
    floor.position.set(x,-.06,z);
    floor.userData.roomId = room.id;
    group.add(floor);
    floors.set(room.id,{floor,color:floor.material.color.clone()});
    // Low perimeter outlines are map guides, not physical collision walls.
    const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w,.3,d)),new THREE.LineBasicMaterial({color:0xc9a45b}));
    outline.position.set(x,.15,z);
    walls.add(outline);
  }
  function select(id) {
    if (id !== null && !floors.has(id)) return false;
    selected = id;
    for (const [key, entry] of floors) {
      entry.floor.material.color.copy(entry.color);
      entry.floor.material.emissive.setHex(key === id ? 0x66501c : 0);
    }
    return true;
  }
  function pick(raycaster) {
    const hit = raycaster.intersectObjects([...floors.values()].map(e=>e.floor),false)[0];
    select(hit?.object.userData.roomId ?? null);
    return selected;
  }
  function dispose() {
    group.removeFromParent();
    group.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
    floors.clear();
  }
  return {group,select,pick,setCutaway: enabled=>{walls.visible=Boolean(enabled);},get selected(){return selected;},dispose};
}
