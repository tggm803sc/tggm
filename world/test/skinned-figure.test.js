import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createAuthoredFigure } from '../src/world/game/characters.js';
import { createPlayerIdentityFigure } from '../src/world/game/player-identity.js';

for (const [name, createFigure] of [
  ['district and ride figure', createAuthoredFigure],
  ['player figure', createPlayerIdentityFigure],
]) {
  test(`${name} releases owned GPU resources once and preserves its cached source`, () => {
    const scene = new THREE.Group();
    const source = new THREE.SkinnedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
    const bone = new THREE.Bone();
    source.add(bone);
    scene.add(source);
    source.bind(new THREE.Skeleton([bone]));
    const resource = { scene };
    const figure = createFigure({ resource });
    const next = createFigure({ resource });
    const stand = new THREE.Group();
    stand.add(figure.lod, next.lod);
    // The mobile creator attaches the model directly to its turntable.
    if (name === 'player figure') stand.add(figure.model);

    const skinned = figure.model.children[0];
    const texture = skinned.skeleton.computeBoneTexture().boneTexture;
    const owned = [texture];
    for (const mesh of figure.lod.levels[1].object.children) {
      owned.push(mesh, mesh.geometry, mesh.material);
    }
    const disposed = new Map(owned.map((asset) => [asset, 0]));
    for (const asset of owned) {
      asset.addEventListener('dispose', () => disposed.set(asset, disposed.get(asset) + 1));
    }
    source.geometry.addEventListener('dispose', () => assert.fail('source geometry must survive'));
    source.material.addEventListener('dispose', () => assert.fail('source material must survive'));

    figure.dispose();
    figure.dispose();

    assert.equal(figure.lod.parent, null);
    assert.equal(figure.model.parent, null);
    assert.equal(skinned.skeleton.boneTexture, null);
    assert.ok([...disposed.values()].every((count) => count === 1));
    assert.equal(next.lod.parent, stand);
    assert.equal(next.model.children[0].geometry, source.geometry);
    assert.equal(next.model.children[0].material, source.material);
    next.dispose();
  });
}
