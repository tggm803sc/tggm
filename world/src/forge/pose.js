/**
 * Serialized rest-pose helpers.
 *
 * A loaded glTF stores its bind/rest transforms in the nodes. The live viewport
 * immediately starts an animation, so exporting the live object captures an
 * arbitrary animation frame. These helpers snapshot the rest transforms as
 * plain JSON, apply them to a clone and leave the live scene and mixer alone.
 */
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';

export function authoredRoot(parsedScene) {
  if (!parsedScene) return parsedScene;
  if (parsedScene.children?.length !== 1) return parsedScene;
  const root = parsedScene.children[0];
  // GLTFLoader disambiguates duplicate names by suffixing the child while
  // keeping the authored name in userData. Restore it so a round trip does not
  // grow the JSON with "_1" and a duplicate extras.name field.
  if (parsedScene.name && root.userData?.name === parsedScene.name && root.name !== parsedScene.name) {
    root.name = parsedScene.name;
    const extras = { ...root.userData };
    delete extras.name;
    root.userData = extras;
  }
  return root;
}

function nodesOf(root) {
  const nodes = [];
  root.traverse((node) => nodes.push(node));
  return nodes;
}

function copyTransform(node) {
  return {
    position: node.position.toArray(),
    quaternion: node.quaternion.toArray(),
    scale: node.scale.toArray(),
  };
}

function restoreTransform(node, saved) {
  node.position.fromArray(saved.position);
  node.quaternion.fromArray(saved.quaternion);
  node.scale.fromArray(saved.scale);
}

export function captureRestPose(root) {
  if (!root?.isObject3D) return null;
  const nodes = nodesOf(root);
  return {
    version: 1,
    nodeCount: nodes.length,
    nodes: nodes.map(copyTransform),
  };
}

export function applyRestPose(root, pose) {
  if (!root?.isObject3D || !Array.isArray(pose?.nodes)) return false;
  const nodes = nodesOf(root);
  if (nodes.length !== pose.nodes.length) return false;
  nodes.forEach((node, index) => restoreTransform(node, pose.nodes[index]));
  root.updateMatrixWorld(true);
  return true;
}

const SKIN_WEIGHT_SCALE = 2 ** 20;

function canonicalizeSkinWeights(root) {
  root.traverse((node) => {
    if (!node.isSkinnedMesh || !node.geometry?.attributes?.skinWeight) return;
    const source = node.geometry.attributes.skinWeight;
    if (source.itemSize !== 4) return;
    // GLTFLoader normalizes weights on every load. Float32 rounding makes that
    // transform drift by a few ULPs each round trip, so make one export-only
    // copy whose four weights sum exactly to 1 on a 20-bit grid. Reloading it
    // then normalizes by 1.0 and leaves the values unchanged.
    const geometry = node.geometry.clone();
    const weights = geometry.attributes.skinWeight;
    for (let index = 0; index < weights.count; index += 1) {
      const values = [weights.getX(index), weights.getY(index), weights.getZ(index), weights.getW(index)];
      const sum = values[0] + values[1] + values[2] + values[3];
      if (!Number.isFinite(sum) || sum <= 0 || values.some((value) => value < 0)) continue;
      const counts = values.map((value) => Math.round((value / sum) * SKIN_WEIGHT_SCALE));
      let largest = 0;
      for (let part = 1; part < 4; part += 1) {
        if (counts[part] > counts[largest]) largest = part;
      }
      counts[largest] += SKIN_WEIGHT_SCALE - counts.reduce((total, count) => total + count, 0);
      if (counts.some((count) => count < 0) || counts.reduce((total, count) => total + count, 0) !== SKIN_WEIGHT_SCALE) continue;
      weights.setXYZW(
        index,
        counts[0] / SKIN_WEIGHT_SCALE,
        counts[1] / SKIN_WEIGHT_SCALE,
        counts[2] / SKIN_WEIGHT_SCALE,
        counts[3] / SKIN_WEIGHT_SCALE,
      );
    }
    node.geometry = geometry;
  });
}

function stripVolatileUserData(root) {
  root.traverse((node) => {
    if (!node.userData) return;
    const extras = { ...node.userData };
    let changed = false;
    // The clips are exported through GLTFExporter's animations option. Keeping
    // the same AnimationClip objects in userData also writes their random UUIDs
    // into extras, making otherwise identical recipes hash differently.
    if (Object.prototype.hasOwnProperty.call(extras, 'clips')) {
      delete extras.clips;
      changed = true;
    }
    // GLTFLoader copies every node name into userData.name; re-exporting that
    // duplicates the name in extras on every round trip.
    if (extras.name === node.name) {
      delete extras.name;
      changed = true;
    }
    if (changed) node.userData = extras;
  });
}

export function createRestPoseExportRoot(root, pose) {
  if (!root?.isObject3D) throw new Error('There is no scene root to export.');
  const exportRoot = cloneSkeleton(root);
  canonicalizeSkinWeights(exportRoot);
  stripVolatileUserData(exportRoot);
  if (pose && !applyRestPose(exportRoot, pose)) {
    throw new Error('The saved rest pose does not match this scene hierarchy.');
  }
  // The uniform scale control is the one supported root edit; keep it while
  // restoring the authored origin and orientation from the rest pose.
  exportRoot.scale.copy(root.scale);
  exportRoot.updateMatrixWorld(true);
  return exportRoot;
}
