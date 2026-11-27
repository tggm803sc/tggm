/**
 * Serialized rest-pose helpers.
 *
 * A loaded glTF stores its bind/rest transforms in the nodes. The live viewport
 * immediately starts an animation, so exporting the live object captures an
 * arbitrary animation frame. These helpers snapshot the rest transforms as
 * plain JSON, apply them to a clone and leave the live scene and mixer alone.
 */
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';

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

function transform(node) {
  return {
    position: node.position.toArray(),
    quaternion: node.quaternion.toArray(),
    scale: node.scale.toArray(),
  };
}

export function captureRestPose(root) {
  if (!root?.isObject3D) return null;
  const nodes = [];
  root.traverse((node) => nodes.push(transform(node)));
  return {
    version: 1,
    nodeCount: nodes.length,
    nodes,
  };
}

export function applyRestPose(root, pose) {
  if (!root?.isObject3D || !Array.isArray(pose?.nodes)) return false;
  const nodes = [];
  root.traverse((node) => nodes.push(node));
  if (nodes.length !== pose.nodes.length) return false;
  pose.nodes.forEach((saved, index) => {
    const node = nodes[index];
    node.position.fromArray(saved.position);
    node.quaternion.fromArray(saved.quaternion);
    node.scale.fromArray(saved.scale);
  });
  root.updateMatrixWorld(true);
  return true;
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
