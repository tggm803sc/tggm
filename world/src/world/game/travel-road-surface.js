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
/**
 * In a freshly attached scene, Three samples an empty albedo as black until
 * the asynchronously decoded image arrives. Keep the gray fallback material
 * until a texture can actually draw. The ratio preserves the current storm
 * tint even if weather already captured the dry recipe during that first tick.
 */
export function bindTravelRoadTextures(material) {
  const slots = ['map', 'normalMap', 'roughnessMap'];
  const ready = (texture) => Number(texture?.image?.width) > 0;
  const pending = slots.filter(slot => material[slot] && !ready(material[slot]))
    .map(slot => [slot, material[slot]]);
  if (!pending.length) return material;
  const firstDraw = material.onBeforeRender;
  const textured = new THREE.Color('#c8c8c8');
  const untextured = new THREE.Color('#34383d');
  if (pending.some(([slot]) => slot === 'map')) material.color.copy(untextured);
  pending.forEach(([slot]) => { material[slot] = null; });
  material.onBeforeRender = function (...args) {
    firstDraw.call(this, ...args);
    for (let i = pending.length - 1; i >= 0; i -= 1) {
      const [slot, texture] = pending[i];
      if (!ready(texture)) continue;
      this[slot] = texture;
      if (slot === 'map') {
        const dry = this.userData.__dry?.color;
        this.color.r *= textured.r / untextured.r;
        this.color.g *= textured.g / untextured.g;
        this.color.b *= textured.b / untextured.b;
        dry?.copy(textured);
      }
      this.needsUpdate = true;
      pending.splice(i, 1);
    }
    if (!pending.length) this.onBeforeRender = firstDraw;
  };
  return material;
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
