/**
 * TGG World — staging-only asset mounts.
 *
 * Delivered assets mounted for inspection, each in its own container that exists
 * only while a QA run asks for it. Additive by construction: its own group in the
 * scene, no district asset, mission state or save touched, and remounting one
 * asset replaces that asset instead of stacking a second copy.
 *
 * The read-back is the point. `record()` reports what the renderer actually
 * holds — meshes, materials with their map slots, textures with real pixel
 * sizes, UV channels, bounds, draw calls and the active LOD level — so "it
 * loaded" is a measurement. Materials and textures are reported once per
 * distinct material/texture, not once per LOD level that references them.
 */
import * as THREE from 'three';
import { inspectObject } from '../../graphics/inspect.js';
import { disposeLoaded, loadAssetChain } from './asset-loader.js';

export const STAGING_ASSET = 'tgg.studio-monolith';
export const STAGING_BLOCK = 'tgg.textured-block';

/** Put an asset a few metres ahead of the player, optionally offset sideways. */
export function placementFromPlayer(player, heading, { distance = 6, side = 0, scale = 1 } = {}) {
  return {
    x: Number((Number(player?.x || 0) + Math.sin(heading) * distance + Math.cos(heading) * side).toFixed(3)),
    z: Number((Number(player?.z || 0) + Math.cos(heading) * distance - Math.sin(heading) * side).toFixed(3)),
    heading: heading + Math.PI,
    scale,
  };
}

/**
 * One entry per distinct material. Three gives every parsed LOD its own material
 * instances, so a four-level chain would otherwise report the same material four
 * times; the identity that matters is the finish, not the instance.
 */
function distinctMaterials(materials) {
  const seen = new Set();
  return materials.filter((material) => {
    const key = [
      material.name,
      material.type,
      material.color,
      material.emissive,
      material.metalness,
      material.roughness,
      material.transparent,
      material.maps.map((map) => `${map.slot}:${map.width}x${map.height}`).join(','),
    ].join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function distinctTextures(list) {
  const seen = new Set();
  return list.filter((texture) => {
    const key = `${texture.slot}:${texture.width}x${texture.height}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * UV presence per mesh, and whether a mesh that draws a map is missing UVs. A
 * textured delivery with no UV channel would render as a flat colour, which is
 * exactly the failure a texture check has to catch.
 */
function uvReport(root) {
  const channels = new Set();
  const mapped = [];
  let meshes = 0;
  root.traverse((node) => {
    if (!node.isMesh) return;
    meshes += 1;
    const attributes = node.geometry?.attributes || {};
    Object.keys(attributes)
      .filter((name) => /^uv\d*$/.test(name))
      .forEach((name) => channels.add(name));
    const materials = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
    const usesMap = materials.some((material) =>
      ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'].some((slot) => !!material?.[slot]),
    );
    if (usesMap) mapped.push(Boolean(attributes.uv));
  });
  return {
    meshes,
    channels: [...channels].sort(),
    mappedMeshes: mapped.length,
    mappedWithoutUv: mapped.filter((hasUv) => !hasUv).length,
  };
}

/**
 * Mount one delivered asset. Resolves to a handle, or `{ ok: false, errors }`
 * when the ledger, the chain or a level cannot be trusted.
 *
 * `rollback: true` mounts the ledger's `previous` version of that asset instead
 * of `current`, which is the whole rollback: the delivery record decides, and no
 * save slot is involved.
 */
export async function mountStagingAsset({
  root,
  camera,
  qualityProfile,
  assetId = STAGING_ASSET,
  chain = null,
  version = null,
  rollback = false,
  placement = { x: 0, z: 0, heading: 0, scale: 1 },
  // Sit the model on the floor. A box authored around its own origin sinks half
  // of itself into the ground at y = 0, which reads as a broken asset rather
  // than a placed one; measuring the mounted bounds fixes that per asset.
  groundAlign = false,
  ledgerUrl = null,
  base,
  baseUri,
  fetchImpl,
  parse,
} = {}) {
  if (!root) return { ok: false, errors: [{ id: 'no_root', message: 'A staging container needs a scene root.' }] };

  const loaded = await loadAssetChain({
    assetId,
    qualityProfile,
    chain,
    version,
    rollback,
    ledgerUrl,
    base,
    baseUri,
    fetchImpl,
    parse,
  });
  if (!loaded.ok) return loaded;

  const { reference, entry, selection } = loaded;
  const container = new THREE.Group();
  container.name = `staging ${assetId}@${reference.version}`;
  container.userData.stagingKey = `${assetId}@${reference.version}`;
  container.userData.assetId = assetId;
  container.userData.chain = loaded.chain;
  container.userData.selection = selection;
  container.position.set(placement.x, 0, placement.z);
  container.rotation.y = placement.heading || 0;
  container.scale.setScalar(placement.scale || 1);
  container.add(loaded.lod);
  root.add(container);
  container.updateMatrixWorld(true);
  if (groundAlign) {
    const bounds = new THREE.Box3().setFromObject(container);
    // A model with no measurable floor (an empty or points-only graph) keeps
    // y = 0 instead of being nudged by Infinity.
    if (Number.isFinite(bounds.min.y)) {
      container.position.y -= bounds.min.y;
      container.updateMatrixWorld(true);
    }
  }
  // The render loop calls this every frame; doing it once here means the record
  // reports the level the first frame will actually draw, not the default one.
  if (camera) loaded.lod.update(camera);

  let disposed = false;

  function activeLevel() {
    const index = Math.max(0, Math.min(loaded.levels.length - 1, loaded.lod.getCurrentLevel()));
    return { index, ...loaded.levels[index] };
  }

  /** Everything a reviewer needs to check the claim, measured from the graph. */
  function record() {
    if (disposed) return { mounted: false, disposed: true };
    container.updateMatrixWorld(true);
    const stats = inspectObject(container, { bytes: loaded.bytes });
    const level = activeLevel();
    // `inspectObject` counts every mesh in the graph, which is the right answer
    // for what is resident but not for what is drawn: THREE.LOD hides a level by
    // hiding its parent group. Draw calls and triangles are therefore measured
    // on the selected level, and the graph totals stay alongside them.
    const drawn = inspectObject(level.scene);
    const world = new THREE.Vector3().setFromMatrixPosition(container.matrixWorld);
    const materials = distinctMaterials(stats.materials);
    const textures = distinctTextures(stats.textures.list);
    return {
      mounted: true,
      assetId,
      version: reference.version,
      selection,
      qualityProfile: qualityProfile ?? null,
      chain: loaded.chain,
      chainSelectedBy: chain ? `explicit ${chain} request` : `quality profile ${qualityProfile} → ${loaded.chain}`,
      root: reference.scene.root,
      rootSha256: reference.scene.sha256,
      levels: loaded.levels.map((entry) => ({
        index: entry.index,
        distance: entry.distance,
        path: entry.path,
        bytes: entry.bytes,
        sha256: entry.sha256,
        verified: entry.verified,
        triangles: entry.triangles,
        meshes: entry.meshes,
      })),
      bytes: loaded.bytes,
      meshes: stats.meshes,
      meshesDrawn: drawn.meshes,
      materials: materials.map((material) => ({
        name: material.name,
        type: material.type,
        color: material.color,
        emissive: material.emissive,
        metalness: material.metalness,
        roughness: material.roughness,
        maps: material.maps.map((map) => `${map.slot} ${map.width}×${map.height}`),
      })),
      textures: {
        count: textures.length,
        maxSize: textures.reduce((max, texture) => Math.max(max, texture.width, texture.height), 0),
        list: textures.map((texture) => `${texture.slot} ${texture.width}×${texture.height}`),
      },
      uvs: uvReport(container),
      triangles: drawn.triangles,
      drawCalls: drawn.drawCalls,
      bounds: stats.bounds,
      lod: {
        active: level.index,
        activePath: level.path,
        activeTriangles: level.triangles,
        distances: loaded.levels.map((entry) => entry.distance),
        cameraDistance: camera ? Number(camera.position.distanceTo(world).toFixed(2)) : null,
      },
      position: { x: Number(world.x.toFixed(2)), y: Number(world.y.toFixed(2)), z: Number(world.z.toFixed(2)) },
      provenance: {
        packageSha256: reference.provenance.packageSha256,
        manifestSha256: reference.provenance.manifestSha256,
        rootSha256: reference.scene.sha256,
        recordedAt: entry.recordedAt ?? null,
      },
    };
  }

  /**
   * Move the container to `meters` in front of the camera and report which level
   * the renderer selects there. The level is read from `THREE.LOD` after the same
   * `update(camera)` the render loop performs.
   */
  function distanceProbe(meters) {
    if (disposed) return { mounted: false, disposed: true };
    const distance = Math.max(0, Number(meters) || 0);
    if (!camera) return { mounted: true, distance, errors: [{ id: 'no_camera', message: 'A distance probe needs the renderer camera.' }] };
    const direction = new THREE.Vector3();
    camera.getWorldDirection(direction);
    container.position.set(camera.position.x + direction.x * distance, 0, camera.position.z + direction.z * distance);
    container.updateMatrixWorld(true);
    loaded.lod.update(camera);
    const level = activeLevel();
    const world = new THREE.Vector3().setFromMatrixPosition(loaded.lod.matrixWorld);
    return {
      assetId,
      version: reference.version,
      chain: loaded.chain,
      requested: distance,
      measured: Number(camera.position.distanceTo(world).toFixed(2)),
      level: level.index,
      path: level.path,
      triangles: level.triangles,
      drawCalls: inspectObject(level.scene).drawCalls,
    };
  }

  return {
    ok: true,
    assetId,
    container,
    lod: loaded.lod,
    chain: loaded.chain,
    selection,
    reference,
    entry,
    levels: loaded.levels,
    record,
    distanceProbe,
    dispose() {
      if (disposed) return false;
      disposed = true;
      container.removeFromParent();
      disposeLoaded(container);
      return true;
    },
  };
}
