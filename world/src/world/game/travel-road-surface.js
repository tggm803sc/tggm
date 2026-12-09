import * as THREE from 'three';
import { pbr } from './street-kit.js';

/** One shared material per scene; all road top UVs tile in local metres.
 * Existing CC0 maps, no additional asset downloads or reflection pass.
 */
export function travelRoadMaterial(settings = {}) {
  const mat = pbr('asphalt', [1, 1], { roughness: 0.96, metalness: 0.02,
    anisotropy: settings.anisotropy || 2, ao: false, normalScale: 0.55 });
  mat.color.set(mat.map ? '#c8c8c8' : '#34383d');
  mat.userData.tggTravelRoad = true;
  return mat;
}
export function tileTravelRoad(mesh, metres = 4) {
  const uv = mesh.geometry.attributes.uv;
  const pos = mesh.geometry.attributes.position;
  const normal = mesh.geometry.attributes.normal;
  for (let i=0; i<pos.count; i+=1) {
    if (Math.abs(normal.getY(i)) > 0.9) {
      uv.setXY(i, pos.getX(i)/metres, pos.getZ(i)/metres);
    }
  }
  uv.needsUpdate = true;
  return mesh;
}
