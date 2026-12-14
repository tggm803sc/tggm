/**
 * Chester-only static grass optimization.
 *
 * 18 decorative grass clumps × 12 individual 4-sided cylinder blades = 216
 * draw submissions in the neighborhood. Keep the original random blade
 * heights, offsets, exact material, rotation, shadow flags and world position.
 *
 * Other plants, traffic, physics and interactive objects are not touched.
 * If the authored clump layout or cylinder contract changes, fail safe by
 * leaving the source geometry unbatched for further review.
 */
import * as THREE from 'three';

const CLUMPS = 18;
const BLADES_PER_CLUMP = 12;
const TOP = 0.012;
const BOTTOM = 0.006;
const SEGMENTS = 4;

export function batchChesterGrassBlades(root) {
  if (!root?.isObject3D) return { applied:false, reason:'invalid-scene-root' };
  const clumps = [];
  root.traverse(node => {
    if (node.isGroup && node.name === 'grass-clump') clumps.push(node);
  });
  if (clumps.length !== CLUMPS) {
    return { applied:false, reason:'clump-count-drift', clumps:clumps.length };
  }
  const blades = [];
  let material = null;
  for (const clump of clumps) {
    if (clump.children.length !== BLADES_PER_CLUMP) {
      return { applied:false, reason:'blade-count-drift', clumps:clumps.length };
    }
    for (const blade of clump.children) {
      const geo = blade.geometry;
      const spec = geo?.parameters;
      if (!blade.isMesh || blade.isInstancedMesh || blade.children.length > 0 ||
          blade.userData?.dynamic || geo?.type !== 'CylinderGeometry' ||
          !Number.isFinite(spec?.height) || spec.height <= 0 ||
          spec.radiusTop !== TOP || spec.radiusBottom !== BOTTOM ||
          spec.radialSegments !== SEGMENTS || spec.heightSegments !== 1 ||
          spec.openEnded === true || !blade.castShadow || !blade.receiveShadow ||
          blade.visible === false || blade.renderOrder !== 0 ||
          blade.material?.transparent) {
        return { applied:false, reason:'unsafe-blade-geometry' };
      }
      if (material && blade.material !== material) {
        return { applied:false, reason:'material-mismatch' };
      }
      material = blade.material;
      blades.push({ blade, height:spec.height });
    }
  }
  if (blades.length !== CLUMPS * BLADES_PER_CLUMP || !material) {
    return { applied:false, reason:'incomplete-group' };
  }

  // Original cylinders differ only by height: scale a single height-1
  // cylinder per instance. Geometry vertices/normals then reproduce the
  // original primitive without re-randomizing the authored grass.
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const geo = new THREE.CylinderGeometry(TOP, BOTTOM, 1, SEGMENTS);
  const batch = new THREE.InstancedMesh(geo, material, blades.length);
  batch.name = 'chester-instanced-grass-blades';
  batch.castShadow = true;
  batch.receiveShadow = true;
  batch.userData.chesterGrassBatch = Object.freeze({
    clumps:clumps.length, blades:blades.length, sourceTriangles:blades.length*16,
  });
  const heightScale = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  for (let i = 0; i < blades.length; i++) {
    const { blade, height } = blades[i];
    heightScale.makeScale(1,height,1);
    local.copy(toRoot).multiply(blade.matrixWorld).multiply(heightScale);
    batch.setMatrixAt(i,local);
  }
  batch.instanceMatrix.needsUpdate = true;
  batch.computeBoundingSphere();
  root.add(batch);

  // No collision or lifecycle information is stored on the decorative blades.
  // Keep the empty grass-clump parent markers for debugging; free only their
  // unique geometry. The shared PBR material stays owned by the scene.
  for (const {blade} of blades) {
    blade.parent.remove(blade);
    blade.geometry.dispose();
  }
  return {
    applied:true, clumps:clumps.length, blades:blades.length,
    drawCallsAvoided:blades.length-1, instancedDraws:1,
  };
}
