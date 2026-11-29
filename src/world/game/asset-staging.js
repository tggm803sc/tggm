/**
 * TGG World — staging-only asset mount.
 *
 * One delivered asset, mounted in a container that exists only while a QA run
 * asks for it. It is additive by construction: it adds its own group to the
 * scene, touches no district asset, mission state or save, and a second mount
 * replaces the first instead of stacking one.
 *
 * The read-back is the point. `record()` reports what the renderer actually
 * holds — meshes, materials, textures with their real pixel sizes, bounds, draw
 * calls and the active LOD level — so "it loaded" is a measurement rather than
 * a claim, and `distanceProbe(meters)` moves the container in front of the
 * camera to show the chain switching.
 */
import * as THREE from 'three';
import { inspectObject } from '../../graphics/inspect.js';
import { chainForQuality, disposeLoaded, loadAssetChain } from './asset-loader.js';

export const STAGING_ASSET = 'tgg.studio-monolith';

/** Put it a few metres ahead of the player rather than inside a wall. */
export function placementFromPlayer(player, heading, { distance = 6, scale = 1 } = {}) {
  return {
    x: Number((Number(player?.x || 0) + Math.sin(heading) * distance).toFixed(3)),
    z: Number((Number(player?.z || 0) + Math.cos(heading) * distance).toFixed(3)),
    heading: heading + Math.PI,
    scale,
  };
}

/**
 * Mount one delivered asset. Resolves to a handle, or `{ ok: false, errors }`
 * when the ledger, the chain or a level cannot be trusted.
 */
export async function mountStagingAsset({
  root,
  camera,
  qualityProfile,
  assetId = STAGING_ASSET,
  chain = null,
  placement = { x: 0, z: 0, heading: 0, scale: 1 },
  ledgerUrl = null,
  base,
  baseUri,
  fetchImpl,
  parse,
} = {}) {
  if (!root) return { ok: false, errors: [{ id: 'no_root', message: 'A staging container needs a scene root.' }] };

  const loaded = await loadAssetChain({ assetId, qualityProfile, chain, ledgerUrl, base, baseUri, fetchImpl, parse });
  if (!loaded.ok) return loaded;

  const { reference, entry } = loaded;
  const container = new THREE.Group();
  container.name = `staging ${assetId}@${reference.version}`;
  container.userData.stagingKey = `${assetId}@${reference.version}`;
  container.userData.chain = loaded.chain;
  container.position.set(placement.x, 0, placement.z);
  container.rotation.y = placement.heading || 0;
  container.scale.setScalar(placement.scale || 1);
  container.add(loaded.lod);
  root.add(container);
  container.updateMatrixWorld(true);
  // The render loop calls this every frame; doing it once here means the record
  // reports the level the first frame will actually draw, not the default one.
  if (camera) loaded.lod.update(camera);

  let disposed = false;

  function chainReason() {
    return chain
      ? `explicit ${chain} request`
      : `quality profile ${qualityProfile} → ${chainForQuality(qualityProfile)}`;
  }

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
    const cameraDistance = camera ? Number(camera.position.distanceTo(world).toFixed(2)) : null;
    return {
      mounted: true,
      assetId,
      version: reference.version,
      qualityProfile: qualityProfile ?? null,
      chain: loaded.chain,
      chainSelectedBy: chainReason(),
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
      materials: stats.materials.map((material) => ({
        name: material.name,
        type: material.type,
        maps: material.maps.map((map) => `${map.slot} ${map.width}×${map.height}`),
      })),
      textures: {
        count: stats.textures.count,
        maxSize: stats.textures.maxSize,
        list: stats.textures.list.map((texture) => `${texture.slot} ${texture.width}×${texture.height}`),
      },
      triangles: drawn.triangles,
      drawCalls: drawn.drawCalls,
      bounds: stats.bounds,
      lod: {
        active: level.index,
        activePath: level.path,
        activeTriangles: level.triangles,
        distances: loaded.levels.map((entry) => entry.distance),
        cameraDistance,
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
    container.position.set(
      camera.position.x + direction.x * distance,
      0,
      camera.position.z + direction.z * distance,
    );
    container.updateMatrixWorld(true);
    loaded.lod.update(camera);
    const level = activeLevel();
    const world = new THREE.Vector3().setFromMatrixPosition(loaded.lod.matrixWorld);
    return {
      mounted: true,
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
    container,
    lod: loaded.lod,
    chain: loaded.chain,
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
