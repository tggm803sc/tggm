// Detached authored models: no renderer, HUD, live actors, collision helpers,
// or career writes. glTF uses metres; preserve the model's authored origin.
import { Group, Mesh } from 'three';
import { buildFamilyHome } from '../game/family-home.js';
import { makeFurnitureVisual, refreshApartmentFurniture } from '../game/apartment-furniture.js';
import { finishBuildRoom } from '../game/tgg-room-surfaces.js';
import { buildVehicle } from '../game/vehicle-factory.js';
import { FAMILY_BUILD_UNIT, FAMILY_YARD_UNIT, validateRoom } from '../life/furniture-room.js';
import { describeGLB } from './glb.js';

export const UNREAL_FILENAMES = Object.freeze({
  house: 'chester-family-house.glb',
  car: 'meridian-horizon.glb',
});

// Copy only portable render data, not userData (the live models store joints,
// controls and engine references there). Expand instancing to normal nodes so
// importers don't have to implement a GPU-instancing extension.
export function portableMeshTree(source) {
  if (!source.visible || source.isSkinnedMesh || source.userData?.vehicleGroundEffect ||
      source.name === 'vehicle-contact-shadow' || source.name === 'brake-spill') return null;
  if (source.matrixAutoUpdate) source.updateMatrix();
  const material = source.isMesh && source.geometry?.getAttribute('position') ? source.material : null;
  const copy = material && !source.isInstancedMesh ? new Mesh(source.geometry, material) : new Group();
  copy.name = source.name;
  copy.matrix.copy(source.matrix);
  copy.matrixAutoUpdate = false;
  if (material && source.isInstancedMesh) {
    for (let index = 0; index < source.count; index++) {
      const instance = new Mesh(source.geometry, material);
      instance.name = source.name + '-' + (index + 1);
      source.getMatrixAt(index, instance.matrix);
      instance.matrixAutoUpdate = false;
      copy.add(instance);
    }
  }
  for (const child of source.children) {
    const renderable = portableMeshTree(child);
    if (renderable) copy.add(renderable);
  }
  return copy.isMesh || copy.children.length ? copy : null;
}

function exportHouse(save, draft) {
  const home = buildFamilyHome({ settings: { dynamicLights: 0 }, includeThresholdView: false });
  for (const unit of [FAMILY_BUILD_UNIT, FAMILY_YARD_UNIT]) {
    if (draft?.unit !== unit) {
      refreshApartmentFurniture(home, save, undefined, unit);
      continue;
    }
    const checked = validateRoom(draft.room, { unit, colliders: home.colliders });
    if (!checked.ok) throw new Error(checked.reason || 'Apply a valid furniture layout before exporting.');
    const group = new Group();
    group.name = 'player-furniture-' + unit;
    for (const item of checked.room.items) {
      const model = makeFurnitureVisual(item, unit);
      if (model) group.add(model);
    }
    home.root.add(group);
    if (unit === FAMILY_BUILD_UNIT) finishBuildRoom(home, checked.room.finishes);
  }
  home.root.name = 'Chester Family House';
  return home.root;
}

export function buildUnrealModel(kind, { save, draft } = {}) {
  if (kind === 'house') return portableMeshTree(exportHouse(save, draft));
  if (kind === 'car') {
    const paint = save?.world?.garage?.vehicles?.find(vehicle => vehicle.id === 'family-sedan')?.paint;
    return portableMeshTree(buildVehicle('family-sedan', { paint }));
  }
  throw new Error('Choose either the Chester Family House or the Meridian Horizon.');
}

export async function exportUnrealGlb(kind, source) {
  const model = buildUnrealModel(kind, source);
  if (!model) throw new Error('This model has no exportable geometry.');
  const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
  const buffer = await new GLTFExporter().parseAsync(model, { binary: true, maxTextureSize: 1024 });
  const summary = describeGLB(buffer);
  if (!summary.ok) throw new Error(summary.errors[0] || 'Could not validate the GLB.');
  return {
    filename: UNREAL_FILENAMES[kind],
    blob: new Blob([buffer], { type: 'model/gltf-binary' }),
  };
}
