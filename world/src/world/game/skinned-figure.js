/**
 * Release one figure's private GPU resources, while retaining the cached
 * source model's geometry, materials and textures for other clones.
 */
export function disposeSkinnedFigure({ lod, model, mixer, proxyMeshes }) {
  lod.removeFromParent();
  model.removeFromParent();
  mixer.stopAllAction();
  mixer.uncacheRoot(model);
  const skeletons = new Set();
  model.traverse((object) => {
    if (object.isSkinnedMesh && object.skeleton) skeletons.add(object.skeleton);
  });
  skeletons.forEach((skeleton) => skeleton.dispose());
  for (const mesh of proxyMeshes) {
    mesh.dispose();
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
}
