/**
 * Static scene batching.
 *
 * An authored interior is hundreds of loose one-metre boxes that each cost a
 * draw call: a house is 405 of them, the I-77 corridor nearly a thousand. Most
 * of those boxes are decoration with no children and no runtime owner, and many
 * share the same appearance. They can be merged into one geometry per
 * appearance, turning hundreds of calls into a few dozen without moving a
 * single vertex.
 *
 * What is never merged:
 *
 * - instanced, skinned and batched meshes, whose geometry is bound to per-
 *   instance or per-bone data;
 * - transparent surfaces, where merging changes the draw order;
 * - anything with children (a group's own transform matters);
 * - meshes marked `userData.dynamic` or `userData.keep`;
 * - meshes inside a door group, whose parts must rotate with the leaf;
 * - materials the caller protects, such as the corridor's weather-reactive
 *   asphalt, which the session drives through its material handle.
 *
 * Named props are kept separate by default, because names are how tests, doors
 * and the session find the props they animate (`door-leaf-*`, `rune-*`). A
 * scene may pass `mergeNamed: true` when its named detail is pure set dressing:
 * every merged name is then kept as an empty anchor at the prop's own world
 * position, so `getObjectByName(name)` still resolves and the batch records the
 * prop's world bounds under `userData.mergedBounds`. Pass `keepNames` to hold
 * back the names another system looks up by hand.
 *
 * The input root is modified in place. Merged sources are detached from their
 * parent; their geometry is left alive so a shared buffer can never be freed
 * while another object still draws it.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const KEPT_ATTRIBUTES = ['position', 'normal', 'uv'];

function prepare(geometry) {
  const next = geometry.clone();
  Object.keys(next.attributes).forEach((name) => {
    if (!KEPT_ATTRIBUTES.includes(name)) next.deleteAttribute(name);
  });
  if (!next.getAttribute('normal')) next.computeVertexNormals();
  if (!next.getAttribute('uv')) {
    const count = next.getAttribute('position').count;
    next.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  next.morphAttributes = {};
  if (next.getIndex()) return next.toNonIndexed();
  return next;
}

/** The visual identity two materials must share before their meshes can merge. */
export function materialSignature(material) {
  if (!material) return 'none';
  return [
    material.type,
    material.color?.getHexString?.() || '',
    material.roughness ?? '',
    material.metalness ?? '',
    material.map?.uuid || '',
    material.emissive?.getHexString?.() || '',
    material.emissiveIntensity ?? '',
    material.vertexColors ? 'vc' : '',
    material.side ?? '',
    material.alphaTest ?? '',
  ].join('|');
}

function insideDoor(mesh) {
  for (let node = mesh.parent; node; node = node.parent) {
    if (typeof node.name === 'string' && node.name.startsWith('door-')) return true;
    if (node.userData?.door) return true;
  }
  return false;
}

function keepMatcher(keepNames) {
  if (!keepNames.length) return () => false;
  return (name) => keepNames.some((rule) => (rule instanceof RegExp ? rule.test(name) : rule === name));
}

/**
 * Merge the mergeable static meshes under `root`, one mesh per appearance.
 *
 * @param {THREE.Object3D} root
 * @param {object} [options]
 * @param {number} [options.minGroup] merge a bucket only when it holds this many
 * @param {Array<THREE.Material>} [options.protectMaterials] never merge meshes that draw with these
 * @param {boolean} [options.mergeNamed] fold named props in, keeping a named anchor
 * @param {Array<string|RegExp>} [options.keepNames] names that must stay real meshes
 * @returns {{before:number, after:number, merged:number, named:number, batches:number, geometryBytes:number, anchors:number}}
 */
export function batchStaticScene(root, {
  minGroup = 2,
  protectMaterials = [],
  mergeNamed = false,
  keepNames = [],
} = {}) {
  if (!root || typeof root.traverse !== 'function') {
    return { before: 0, after: 0, merged: 0, named: 0, batches: 0, geometryBytes: 0, anchors: 0 };
  }
  const protectedMaterials = new Set(protectMaterials.filter(Boolean));
  const keep = keepMatcher(keepNames);
  root.updateMatrixWorld(true);

  const buckets = new Map();
  const sources = new Map();
  let before = 0;

  root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    before += 1;
    if (mesh.isInstancedMesh || mesh.isSkinnedMesh || mesh.isBatchedMesh) return;
    if (!mesh.visible || mesh.children.length > 0) return;
    // A mesh parent is a transform owner: pulling its child out would move the
    // child, so the whole chain stays.
    if (mesh.parent?.isMesh) return;
    if (mesh.userData?.dynamic || mesh.userData?.keep || mesh.userData?.fixtureRanges) return;
    if (Array.isArray(mesh.material) || mesh.material?.transparent) return;
    if (protectedMaterials.has(mesh.material)) return;
    if (mesh.name) {
      if (!mergeNamed) return;
      if (keep(mesh.name)) return;
    }
    if (insideDoor(mesh)) return;
    const geometry = mesh.geometry;
    if (!geometry?.getAttribute?.('position')) return;

    const key = materialSignature(mesh.material);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { material: mesh.material, geometries: [], props: [], fixtureRanges: [], structuralRanges: [], vertexCount: 0, castShadow: false, receiveShadow: false };
      buckets.set(key, bucket);
    }
    const prepared = prepare(geometry);
    prepared.applyMatrix4(mesh.matrixWorld);
    prepared.computeBoundingBox?.();
    const count=prepared.getAttribute('position').count;
    if(mesh.userData.fixtureOwner)bucket.fixtureRanges.push({owner:mesh.userData.fixtureOwner,start:bucket.vertexCount,count});
    const owned=mesh.userData.familyLivingRanges??(mesh.userData.familyLivingOwner?
      [{id:mesh.userData.familyLivingOwner,start:0,count}]:[]);
    for(const range of owned)bucket.structuralRanges.push({...range,start:bucket.vertexCount+range.start});
    bucket.vertexCount+=count;
    bucket.geometries.push(prepared);
    bucket.castShadow = bucket.castShadow || mesh.castShadow;
    bucket.receiveShadow = bucket.receiveShadow || mesh.receiveShadow;
    if (mesh.name) {
      bucket.props.push({
        name: mesh.name,
        fixtureOwner:mesh.userData.fixtureOwner,
        position: mesh.getWorldPosition(new THREE.Vector3()),
        quaternion: mesh.getWorldQuaternion(new THREE.Quaternion()),
        scale: mesh.getWorldScale(new THREE.Vector3()),
        bounds: prepared.boundingBox ? prepared.boundingBox.clone() : null,
      });
    }
    sources.set(mesh, bucket);
  });

  const batchRoot = new THREE.Group();
  batchRoot.name = 'static-batches';
  const anchors = new THREE.Group();
  anchors.name = 'static-batch-anchors';
  let batches = 0;
  let merged = 0;
  let named = 0;
  let geometryBytes = 0;

  for (const bucket of buckets.values()) {
    if (bucket.geometries.length < minGroup) {
      bucket.geometries.forEach((geometry) => geometry.dispose?.());
      continue;
    }
    const geometry = bucket.geometries.length === 1
      ? bucket.geometries[0]
      : mergeGeometries(bucket.geometries, false);
    if (!geometry) {
      bucket.geometries.forEach((item) => item.dispose?.());
      continue;
    }
    geometry.computeBoundingBox?.();
    geometry.computeBoundingSphere?.();
    const mesh = new THREE.Mesh(geometry, bucket.material);
    mesh.name = `batch-${bucket.material.name || 'surface'}-${batches}`;
    mesh.castShadow = bucket.castShadow;
    mesh.receiveShadow = bucket.receiveShadow;
    mesh.userData.tggBatch = true;
    if(bucket.fixtureRanges.length)mesh.userData.fixtureRanges=bucket.fixtureRanges;
    if(bucket.structuralRanges.length)mesh.userData.familyLivingRanges=bucket.structuralRanges;
    if (bucket.props.length) {
      mesh.userData.mergedNames = bucket.props.map((prop) => prop.name);
      named += bucket.props.length;
      // A merged prop keeps its name, its transform and the world box its own
      // geometry occupied, so a lookup still finds the prop and a test can still
      // prove the geometry is there.
      for (const prop of bucket.props) {
        const anchor = new THREE.Object3D();
        anchor.name = prop.name;
        anchor.position.copy(root.worldToLocal(prop.position.clone()));
        anchor.quaternion.copy(prop.quaternion);
        anchor.scale.copy(prop.scale);
        anchor.userData.tggMerged = true;
        if(prop.fixtureOwner)anchor.userData.fixtureOwner=prop.fixtureOwner;
        anchor.userData.mergedInto = mesh.name;
        anchor.userData.mergedBounds = prop.bounds
          ? {
            minX: prop.bounds.min.x, maxX: prop.bounds.max.x,
            minY: prop.bounds.min.y, maxY: prop.bounds.max.y,
            minZ: prop.bounds.min.z, maxZ: prop.bounds.max.z,
          }
          : null;
        anchors.add(anchor);
      }
    }
    batchRoot.add(mesh);
    batches += 1;
    merged += bucket.geometries.length;
    geometryBytes += geometry.getAttribute('position')?.array?.byteLength || 0;
  }

  if (batches) {
    for (const [mesh, bucket] of sources) {
      if (bucket.geometries.length < minGroup) continue;
      mesh.parent?.remove(mesh);
    }
    root.add(batchRoot);
    if (anchors.children.length) root.add(anchors);
  }

  let after = 0;
  root.traverse((node) => {
    if (node.isMesh) after += 1;
  });
  return {
    before,
    after,
    merged,
    named,
    batches,
    geometryBytes,
    anchors: anchors.children.length,
  };
}
